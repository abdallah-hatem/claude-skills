#!/bin/bash
# Daily report to the owner's Telegram: what happened in the app in the last N hours (from the
# database) plus the server's health. Install: /usr/local/sbin/app-daily-report.sh, run by
# app-daily-report.service (Type=oneshot) + app-daily-report.timer
# (OnCalendar=*-*-* <HH>:00:00 <Area/City>, Persistent=true).
# Secrets: /etc/app-report.env (root, 600): TELEGRAM_BOT_TOKEN (from @BotFather `/newbot`) and
# TELEGRAM_CHAT_ID (the owner messages the bot once, then read it from
# https://api.telegram.org/bot<token>/getUpdates). templates/backup.sh reads the same file.
# Usage: app-daily-report.sh                  send it
#        app-daily-report.sh --print          print, never send (failure alerts included)
#        REPORT_HOURS=240 app-daily-report.sh --print   longer window to test against real rows
set -Eeuo pipefail

ENV_FILE=/etc/app-report.env
DB_CONTAINER="<db-container-name-or-coolify-uuid>"
DB_USER="<db-user>"
DB_NAME="<db-name>"
TZ_NAME="<Area/City>"                 # owner's time zone for every time shown
SITE="https://<domain>"
HEALTH_PATH="/api/health?db=1"        # the check that also touches the database
BACKUP_UNIT=app-backup.service
BACKUP_LOG=/var/log/app-backup.log
MODE=${1:-send}

# shellcheck disable=SC1090
. "$ENV_FILE"

send() {
  curl -sS -o /dev/null -w "telegram: %{http_code}\n" --max-time 30 \
    "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" \
    --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" \
    --data-urlencode "disable_web_page_preview=true" \
    --data-urlencode "text=$1"
}
fail_msg() {
  local m="⚠️ Daily report failed at line $1 on $(hostname)"
  if [ "$MODE" = --print ]; then echo "$m" >&2; else send "$m" || true; fi
}
trap 'fail_msg $LINENO' ERR

sql() {
  docker exec -i "$DB_CONTAINER" psql -q -U "$DB_USER" -d "$DB_NAME" -At -v ON_ERROR_STOP=1 \
    -v hours="${REPORT_HOURS:-24}" -v tz="$TZ_NAME"
}

# App section: one line per fact, written for the app's own tables. `w.since` is the window start.
# Timestamps stored as UTC without a time zone are shown with `at time zone 'UTC' at time zone :'tz'`.
# Cover: new leads/orders/sign-ups, NEW ADMIN ACCOUNTS (flag them), admin sign-ins (device from the
# user agent), content added vs edited (created_at vs updated_at; deletions leave no row), counters.
db_part=$(sql <<'SQL'
create temp view w as select now() at time zone 'UTC' - make_interval(hours => :hours) as since;
\set fmt '''Mon DD, HH12:MI AM'''

select '📩 New leads: ' || count(*) from <leads_table>, w where created_at > w.since;
select '• ' || to_char(created_at at time zone 'UTC' at time zone :'tz', :fmt) || ' · ' || <label_columns>
from <leads_table>, w where created_at > w.since order by created_at;

select '';
select '👤 New admin accounts: ' || count(*) || case when count(*) > 0 then '  ⚠️ check these are expected' else '' end
from <admin_users_table>, w where created_at > w.since;
-- … admin sign-ins, content changes, counters for the day before …
SQL
)

# Server health
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$SITE$HEALTH_PATH" || echo "no answer")
[ "$code" = 200 ] && site="✅ Site and database OK" || site="❌ Site/database check answered $code"

last_ok=$(grep 'backup ok' "$BACKUP_LOG" 2>/dev/null | tail -1 | sed -E 's/^== ([^ ]+) backup ok$/\1/' || true)
last_ok_fmt=$( [ -n "$last_ok" ] && date -d "$last_ok" '+%b %d, %I:%M %p' || echo "never")
[ "$(systemctl show "$BACKUP_UNIT" -p Result --value)" = success ] \
  && backup="✅ Last backup OK ($last_ok_fmt)" || backup="❌ Last backup FAILED (last good one: $last_ok_fmt)"

disk_pct=$(df --output=pcent / | tail -1 | tr -dc '0-9')
disk_free=$(df -h --output=avail / | tail -1 | tr -d ' ')
[ "$disk_pct" -lt 80 ] && disk="✅ Disk ${disk_pct}% used ($disk_free free)" || disk="⚠️ Disk ${disk_pct}% used ($disk_free free)"
mem=$(free -m | awk '/^Mem:/ {printf "%d%% used (%.1f GB free)", ($2-$7)*100/$2, $7/1024}')
# A grep that matches nothing exits 1 and would trip set -e / pipefail: keep the `|| true`.
stopped=$(docker ps -a --filter status=exited --filter status=restarting --filter status=dead \
  --format '{{.Names}}' | { grep -v -E '^(coolify-helper|.*-pre-deploy)' || true; } | wc -l)
unhealthy=$(docker ps --filter health=unhealthy --format '{{.Names}}' | wc -l)
[ "$stopped" -eq 0 ] && [ "$unhealthy" -eq 0 ] && containers="✅ All containers running" \
  || containers="⚠️ Containers: $stopped stopped, $unhealthy unhealthy"
restart=""; [ -f /var/run/reboot-required ] && restart=$'\n⚠️ Server restart required (updates waiting)'

report="Daily report · $(date '+%a %b %d, %I:%M %p')
Last ${REPORT_HOURS:-24} hours

$db_part

🖥 Server
$site
$backup
$disk · Memory $mem
$containers$restart"

report=${report:0:4000}   # Telegram's limit is 4096 characters
if [ "$MODE" = --print ]; then printf '%s\n' "$report"; else send "$report"; fi

'use client';

// What narrows a screen lives in its address: the search, each filter, the sort, the days, the open tab, the page.
// Copy to src/lib/address-state.ts. The shared search box, filter, sort, date, tab and page controls take an
// `AddressField` and nothing else, so a value kept in `useState` does not compile.
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

declare const fromTheAddress: unique symbol;

/** One value kept in the address. Only `useAddressState` makes one: the mark is not exported. */
export interface AddressField<T extends string = string> {
  readonly key: string;
  readonly value: T;
  readonly set: (next: T) => void;
  /** It differs from how the screen opens: count these for "Filters · 3". */
  readonly narrows: boolean;
  readonly [fromTheAddress]: true;
}

const isText = (v: string): v is string => v !== '';
const isPage = (v: string): v is string => /^[1-9]\d*$/.test(v);
const isDay = (v: string): v is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/**
 *   const address = useAddressState();
 *   const search = address.text('q');
 *   const status = address.oneOf('status', ['all', 'paid', 'unpaid'], 'all');
 *   <SearchBox field={search} /> <FilterSelect field={status} … />
 *   <Button onClick={() => address.clear(search, status)}>
 *
 * A page with nothing else dynamic in it wraps this in <Suspense>, or `next build` fails on that page.
 */
export function useAddressState() {
  const params = useSearchParams();

  const write = useCallback((changes: Record<string, string>) => {
    // Start from the address bar, not `params`: of two changes made together, the second would drop the first.
    const next = new URLSearchParams(window.location.search);
    if (!('page' in changes)) next.delete('page'); // a different list starts at its first page
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    // Next keeps useSearchParams in step with the History API. It never scrolls, and Back leaves the list.
    window.history.replaceState(null, '', window.location.pathname + (query && `?${query}`) + window.location.hash);
  }, []);

  /** A value the screen does not offer (typed by hand, or from an old link) is no value. */
  function field<T extends string>(key: string, accepts: (v: string) => v is T, byDefault: T) {
    const asked = params.get(key) ?? '';
    const value = accepts(asked) ? asked : byDefault;
    const set = (next: T) => write({ [key]: next === byDefault ? '' : next });
    return { key, value, set, narrows: value !== byDefault } as AddressField<T>;
  }

  return {
    text: (key: string) => field(key, isText, ''),
    day: (key: string) => field(key, isDay, ''),
    page: () => field('page', isPage, '1'),
    oneOf: <const T extends string>(key: string, offered: readonly T[], byDefault: NoInfer<T>) =>
      field(key, (v): v is T => (offered as readonly string[]).includes(v), byDefault),
    /** Everything back to how the screen opens, in one change. */
    clear: (...fields: Pick<AddressField, 'key'>[]) => write(Object.fromEntries(fields.map((f) => [f.key, '']))),
  };
}

/** The shared search box's text: every key shows at once, the address follows when typing rests. */
export function useSearchDraft(field: AddressField, restMs = 300) {
  const [draft, setDraft] = useState(field.value);
  const [sent, setSent] = useState(field.value);
  const [seen, setSeen] = useState(field.value);
  if (field.value !== seen) {
    setSeen(field.value);
    // Changed by Back or Clear, not by this box: show it. Its own change must not undo what was typed since.
    if (field.value !== sent) {
      setSent(field.value);
      setDraft(field.value);
    }
  }

  const set = useRef(field.set);
  useEffect(() => {
    set.current = field.set;
  });

  useEffect(() => {
    if (draft === sent) return;
    const send = () => {
      setSent(draft);
      set.current(draft);
    };
    const timer = setTimeout(send, restMs);
    // A result opened before typing rests: send first, so Back finds the search, and nothing is written after leaving.
    // On the click, not on the press before it: a list that changes between the two moves the row, and the tap is lost.
    const now = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Enter') return;
      clearTimeout(timer);
      send();
    };
    document.addEventListener('click', now, true);
    document.addEventListener('keydown', now, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', now, true);
      document.removeEventListener('keydown', now, true);
    };
  }, [draft, sent, restMs]);

  return [draft, setDraft] as const;
}

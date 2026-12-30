import type { Page } from '@playwright/test';

/** An app's own is in guards.md; this one has no skeletons to wait for. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
}

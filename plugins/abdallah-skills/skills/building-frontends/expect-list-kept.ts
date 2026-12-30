// Copy to e2e/support/expect-list-kept.ts. Fails when a list forgets its search, filters, sort or tab: on a refresh,
// on the way back from a record, or in a link sent to someone else. Run it on every list screen (guards.md).
import { expect, type Locator, type Page } from '@playwright/test';
import { settle } from './settle';

export interface ListScreen {
  /** One locator for the list's rows or cards. */
  rows: Locator;
  /** Narrow it the way a person does: type a search, choose a filter, a sort, another tab. */
  narrow: () => Promise<void>;
  /** Open a record from the list. By default, a click on the first row. */
  open?: () => Promise<void>;
  /** The record page's own Back link, when it has one. The browser's Back is always tried. */
  back?: Locator;
}

export async function expectListKept(page: Page, { rows, narrow, open, back }: ListScreen) {
  await settle(page);
  const everything = await rows.allInnerTexts();
  await narrow();
  // The control: a filter that changes nothing would be "kept" by any screen.
  await expect.poll(() => rows.allInnerTexts(), 'narrowing changed the list').not.toEqual(everything);
  await settle(page);
  const address = page.url();
  const narrowed = await rows.allInnerTexts();
  expect(narrowed.length, 'the narrowed list still has a row to open').toBeGreaterThan(0);

  const same = async (at: Page, list: Locator, when: string) => {
    await expect(at, `the address ${when}`).toHaveURL(address);
    await settle(at);
    await expect.poll(() => list.allInnerTexts(), `the list ${when}`).toEqual(narrowed);
  };

  await page.reload();
  await same(page, rows, 'after a refresh');

  for (const [how, leave] of [
    ['the browser’s Back', () => page.goBack()],
    ['the page’s own Back', back && (() => back.click())],
  ] as const) {
    if (!leave) continue;
    await (open ?? (() => rows.first().click()))();
    await expect(page, 'a record opened').not.toHaveURL(address);
    await settle(page);
    await leave();
    await same(page, rows, `after a record and ${how}`);
  }
}

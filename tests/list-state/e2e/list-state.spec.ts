import { expect, type Page, test } from '@playwright/test';
import { expectListKept } from './support/expect-list-kept';

const row = (page: Page) => page.getByTestId('row');
const open = (page: Page) => () => row(page).first().getByRole('link').click();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first().click();

test('a list that keeps its search, filter and sort in the address passes', async ({ page }) => {
  await page.goto('/kept');
  await expectListKept(page, {
    rows: row(page),
    open: open(page),
    narrow: async () => {
      await page.getByLabel('Search').fill('helmets');
      await press(page, 'unpaid');
      await press(page, 'total');
    },
  });
  expect(new URL(page.url()).search).toBe('?q=helmets&status=unpaid&sort=total');
  await expect(page.getByLabel('Search')).toHaveValue('helmets');
});

test('a list that keeps them in memory fails, on the refresh', async ({ page }) => {
  await page.goto('/lost');
  const checked = expectListKept(page, { rows: row(page), open: open(page), narrow: () => press(page, 'unpaid') });
  await expect(checked).rejects.toThrow(/the list after a refresh/);
});

test('a filter that changes nothing proves nothing, and fails', async ({ page }) => {
  await page.goto('/kept');
  const checked = expectListKept(page, { rows: row(page), open: open(page), narrow: () => press(page, 'all') });
  await expect(checked).rejects.toThrow(/narrowing changed the list/);
});

test('a result opened before typing rests: Back still finds the search', async ({ page }) => {
  await page.goto('/kept');
  await page.getByLabel('Search').pressSequentially('giza');
  await row(page).last().getByRole('link').click();
  await expect(page).toHaveURL(/\/orders\/4$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/kept\?q=giza$/);
  await expect(page.getByLabel('Search')).toHaveValue('giza');
  await expect(row(page)).toHaveCount(2);
});

test('two controls changed at once both land; Clear empties the address in one press', async ({ page }) => {
  await page.goto('/kept?tab=statement&page=3');
  await page.getByTestId('both').click();
  await expect(page).toHaveURL(/\/kept\?tab=statement&status=unpaid&sort=total$/);
  await expect(page.getByTestId('clear')).toHaveText('2');
  await page.getByLabel('Search').fill('cairo');
  await expect(row(page)).toHaveCount(1);
  await page.getByTestId('clear').click();
  await expect(page).toHaveURL(/\/kept\?tab=statement$/);
  await expect(page.getByLabel('Search')).toHaveValue('');
  await expect(row(page)).toHaveCount(4);
});

test('a value nobody offers narrows nothing', async ({ page }) => {
  await page.goto('/kept?status=gone&sort=sideways');
  await expect(row(page)).toHaveCount(4);
  await expect(page.getByTestId('clear')).toHaveText('0');
});

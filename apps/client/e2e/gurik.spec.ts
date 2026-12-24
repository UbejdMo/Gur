import { expect } from '@playwright/test';
import { ACCOUNTS_KEY, ACCOUNTS_PORT } from '../playwright.config';
import { test } from './helpers';

// Gurik's first page: the two games side by side, Pishpirik on the left and Gur on the right,
// whole on every screen size, each opening its own game, and each game finding its way back.

test('the two games side by side, whole on screen, Pishpirik on the left', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Gurik' })).toBeVisible();
  const pishpirik = page.getByRole('button', { name: 'Pishpirik', exact: true });
  const gur = page.getByRole('button', { name: 'Gur', exact: true });
  await expect(pishpirik).toBeInViewport({ ratio: 1 });
  await expect(gur).toBeInViewport({ ratio: 1 });
  const left = (await pishpirik.boundingBox())!;
  const right = (await gur.boundingBox())!;
  expect(left.x + left.width).toBeLessThanOrEqual(right.x);
  expect(Math.abs(left.y - right.y)).toBeLessThan(4);
  await expect(page).toHaveTitle(/Gurik/);
});

test('Pishpirik opens its three ways to play, and the top bar comes home', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Pishpirik', exact: true }).click();
  await expect(page).toHaveURL(/\/pishpirik$/);
  for (const name of ['Play against bots', 'Play with friends', 'Play online']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await expect(page.getByRole('button', { name: 'Pishpirik', exact: true })).toBeVisible();
});

test('Gur opens its three ways to play, and the top bar comes home', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Gur', exact: true }).click();
  await expect(page).toHaveURL(/\/gur$/);
  for (const name of ['Play against bots', 'Play with friends', 'Play online']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await expect(page.getByRole('button', { name: 'Gur', exact: true })).toBeVisible();
});

test('a tap opens the next screen at once: its code came with the first page, nothing is downloaded on the way', async ({
  page,
}) => {
  // With accounts, so that the Rankings button is there too.
  await page.addInitScript((accounts) => Object.assign(window, { __GUR_ACCOUNTS__: accounts }), {
    url: `http://localhost:${ACCOUNTS_PORT}`,
    key: ACCOUNTS_KEY,
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Gurik' })).toBeVisible();
  const downloads: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') downloads.push(request.url());
  });

  await page.getByRole('button', { name: 'Pishpirik', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await page.getByRole('button', { name: 'Gur', exact: true }).click();
  await page.getByRole('button', { name: /How to play/ }).click();
  await expect(page.getByRole('heading', { name: 'How to play Gur' })).toBeVisible();
  await page.getByRole('button', { name: '‹ Gur' }).click();
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await page.getByRole('button', { name: 'Shop', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Rankings' }).click();
  await expect(page).toHaveURL(/\/rankings/);
  await expect(page.getByRole('tab', { name: 'Pishpirik' })).toBeVisible();

  expect(downloads).toEqual([]);
});

test('while the game downloads on a first visit, the room and its name show, never an empty page', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_expo\/static\/js\//, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  const loading = page.getByTestId('loading');
  await expect(loading).toBeVisible();
  await expect(loading).toContainText('Gurik');
  release();
  // The game takes its place.
  await expect(page.getByRole('heading', { name: 'Gurik' })).toBeVisible();
  await expect(loading).toHaveCount(0);
});

test('in Albanian', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ ...testInfo.project.use, locale: 'sq-AL' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByText('Letra e gurë, si në Kosovë')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pishpirik', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Gur', exact: true })).toBeInViewport({ ratio: 1 });
  await context.close();
});

test("the box on Gur's first screen opens Gur's rulebook, and its back button returns", async ({ page }) => {
  await page.goto('/gur');
  await page.getByRole('button', { name: /How to play/ }).click();
  await expect(page).toHaveURL(/\/gur-rules$/);
  await expect(page.getByRole('heading', { name: 'How to play Gur' })).toBeVisible();
  await expect(page.getByTestId('scene-closeOk')).toContainText('You can close');
  await page.getByRole('button', { name: '‹ Gur' }).click();
  await expect(page).toHaveURL(/\/gur$/);
});

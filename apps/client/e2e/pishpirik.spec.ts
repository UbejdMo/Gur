import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Pishpirik against bots, on the three screen sizes. Pishpirik is hidden until launch: the web build
 * only has it with EXPO_PUBLIC_PISHPIRIK=1, and nothing on the first screen links to it yet, so the
 * tests open the home page and move to the Pishpirik address from inside the app. Without the switch
 * the app sends them home, and they are skipped.
 */
async function open(page: Page, address: string): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await page.evaluate((to) => {
    history.pushState(null, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, address);
  await page.waitForTimeout(500);
  const off = await page.getByRole('button', { name: 'Play against bots' }).isVisible();
  test.skip(off, 'Pishpirik is switched off in this build (EXPO_PUBLIC_PISHPIRIK)');
}

test('the setup keeps every button on screen and starts a game', async ({ page }) => {
  await open(page, '/pishpirik');
  const start = page.getByRole('button', { name: 'Start the game' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Back' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('radio', { name: '1 second' }).click();
  await start.click();
  await expect(page).toHaveURL(/\/pishpirik\/play\?mode=1v1.*seconds=1/);
  await expect(page.getByTestId('hand-card')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Leave the game' })).toBeInViewport({ ratio: 1 });
  for (const card of await page.getByTestId('hand-card').all()) await expect(card).toBeInViewport({ ratio: 1 });
});

test('a whole round against bots, then the results with their buttons in view', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, '/pishpirik/play?mode=1v1&bots=fast&timer=0');
  const status = page.getByTestId('status');
  const results = page.getByTestId('results');
  await expect(page.getByTestId('hand-card')).toHaveCount(4);
  while (!(await results.isVisible())) {
    await expect(status.filter({ hasText: /^.*Your turn/ }).or(results)).toBeVisible({ timeout: 15_000 });
    if (await results.isVisible()) break;
    const card = page.getByTestId('hand-card').first();
    await card.click();
    await card.click();
  }
  await expect(results.getByRole('heading', { name: 'Round 1 is over' })).toBeVisible();
  const next = results.getByRole('button', { name: 'Next round' });
  await expect(next).toBeInViewport({ ratio: 1 });
  await expect(results.getByRole('button', { name: 'Home' })).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(results).toBeHidden();
  await expect(page.getByTestId('hand-card')).toHaveCount(4);
});

test('leaving asks first, then goes back to the setup', async ({ page }) => {
  await open(page, '/pishpirik/play?mode=teams&seconds=10&timer=0');
  await page.getByRole('button', { name: 'Leave the game' }).click();
  await expect(page.getByText('Leave this game?')).toBeVisible();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Start the game' })).toBeVisible();
});

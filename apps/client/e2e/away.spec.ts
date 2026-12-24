import { expect } from '@playwright/test';
import type { Browser, BrowserContext } from '@playwright/test';
import { SERVER_PORT } from '../playwright.config';
import { test } from './helpers';

/**
 * A player whose app goes away during a game (here: their page is closed), in both games: their
 * seat waits 20 seconds and they can come straight back; after that, in a 1v1, the other player
 * chooses to end the game and win, or to play on against a bot (Pishpirik's rules 15.3 and 15.4).
 */
async function browserFor(browser: Browser, options: Parameters<Browser['newContext']>[0]): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await context.addInitScript((url) => {
    (window as unknown as { __GUR_SERVER__: string }).__GUR_SERVER__ = url;
  }, `http://localhost:${SERVER_PORT}`);
  return context;
}

/** Ana and Ben at a Gur table with friends, the game started. */
async function gurGame(browser: Browser, options: Parameters<Browser['newContext']>[0]) {
  const [anaContext, benContext] = [await browserFor(browser, options), await browserFor(browser, options)];
  const [ana, ben] = [await anaContext.newPage(), await benContext.newPage()];
  for (const page of [ana, ben]) {
    await page.goto('/gur');
    await page.getByRole('button', { name: 'Play with friends' }).click();
  }
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('button', { name: 'Create a lobby' }).click();
  const code = (await ana.getByTestId('lobby-code').textContent())!;
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByRole('button', { name: 'Join a lobby' }).click();
  await ben.getByLabel('Lobby code').fill(code);
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ana.getByTestId('member')).toHaveCount(2);
  await ana.getByRole('button', { name: 'Start the game' }).click();
  await expect(ana.getByTestId('rack-row')).toHaveCount(2);
  await expect(ben.getByTestId('rack-row')).toHaveCount(2);
  return { ana, ben, benContext };
}

/** Ana and Ben at a Pishpirik table with friends, the game started. */
async function pishpirikGame(browser: Browser, options: Parameters<Browser['newContext']>[0]) {
  const [anaContext, benContext] = [await browserFor(browser, options), await browserFor(browser, options)];
  const [ana, ben] = [await anaContext.newPage(), await benContext.newPage()];
  for (const page of [ana, ben]) await page.goto('/pishpirik/friends');
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByTestId('create-table').click();
  const code = (await ana.getByTestId('pp-lobby-code').textContent())!;
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByLabel('Code').fill(code);
  await ben.getByTestId('join-table').click();
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);
  await ana.getByTestId('pp-start').click();
  await expect(ana.getByTestId('hand-card')).toHaveCount(4);
  await expect(ben.getByTestId('hand-card')).toHaveCount(4);
  return { ana, ben, benContext };
}

test('Gur: Ben closes the app and comes back within 20 seconds: the game goes on as if he never went', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben, benContext } = await gurGame(browser, testInfo.project.use);
  const tiles = await ben.getByTestId('rack-tile').count();
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText(/Ben left the app\. Their seat waits \d+ s for them\./);

  // he opens the app again, on Gur's first screen: it offers the way back, and he chooses to go
  const back = await benContext.newPage();
  await back.goto('/gur');
  // with the seconds his seat still waits, counting down
  const rejoin = back.getByTestId('rejoin');
  await expect(rejoin).toHaveText(/^Go back to your game · \d{1,2}s$/);
  const secondsLeft = async () => Number((await rejoin.textContent())?.match(/(\d+)s$/)?.[1] ?? 99);
  const first = await secondsLeft();
  await expect.poll(secondsLeft).toBeLessThan(first);
  await expect(back).toHaveURL(/\/gur$/);
  await back.getByRole('button', { name: /^Go back to your game, \d+ seconds? left$/ }).click();
  await expect(back.getByTestId('rack-tile')).toHaveCount(tiles);
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);
  await expect(ana.getByTestId('opponent-left')).toHaveCount(0);
});

test('Pishpirik: Ben closes the app and opens it again: the way back is offered, to his seat and cards', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben, benContext } = await pishpirikGame(browser, testInfo.project.use);
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText('Ben left the app');

  const back = await benContext.newPage();
  await back.goto('/pishpirik');
  await expect(back.getByTestId('pp-rejoin')).toHaveText(/^Go back to your game · \d{1,2}s$/);
  await expect(back).toHaveURL(/\/pishpirik$/);
  await back.getByTestId('pp-rejoin').click();
  await expect(back.getByTestId('hand-card').first()).toBeVisible();
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);
});

test('Gur: Ben is gone for 20 seconds: Ana is asked, and plays on against a bot', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await gurGame(browser, testInfo.project.use);
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toBeVisible();
  const asked = ana.getByTestId('opponent-left');
  await expect(asked).toBeVisible({ timeout: 30_000 });
  await expect(asked.getByRole('heading', { name: 'Ben has left the game' })).toBeVisible();
  await expect(asked.getByRole('button', { name: 'End the game and win' })).toBeInViewport();
  await asked.getByRole('button', { name: 'Play on with a bot' }).click();
  await expect(asked).toHaveCount(0);
  // the game goes on: Ana's rack is still there to play
  await expect(ana.getByTestId('rack-row')).toHaveCount(2);
});

test('Pishpirik: Ben is gone for 20 seconds: Ana ends the game, wins, and goes back to the table', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await pishpirikGame(browser, testInfo.project.use);
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText('Ben left the app');
  const asked = ana.getByTestId('opponent-left');
  await expect(asked).toBeVisible({ timeout: 30_000 });
  await asked.getByRole('button', { name: 'End the game and win' }).click();
  await expect(asked.getByRole('heading', { name: 'You win! Ben left the game.' })).toBeVisible();
  await asked.getByRole('button', { name: 'Back to the table' }).click();
  await expect(ana.getByTestId('pp-member')).toHaveCount(1);
});

import { expect } from '@playwright/test';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { SERVER_PORT } from '../playwright.config';
import { test } from './helpers';

/**
 * A player who goes from a game, in both games: their app is closed (here: the page), or they press Leave, or a
 * finger comes in from the edge of the screen (a browser's Back). Their seat waits 30 seconds, and wherever they
 * are then, "Go back to your game" is there with the seconds left. After that, in a 1v1, the other player chooses
 * to end the game and win, or to play on against a bot (Pishpirik's rules 15.3 and 15.4).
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

/** The notice that somebody is away lies over none of the buttons in the table's corners. */
async function expectClear(page: Page) {
  const notice = (await page.getByTestId('away-notice').boundingBox())!;
  for (const button of [
    page.getByRole('button', { name: 'Leave the game' }),
    page.getByTestId('table-chat-button'),
    page.getByTestId('sound'),
  ])
    for (const one of await button.all()) {
      const box = (await one.boundingBox())!;
      const apart =
        box.x >= notice.x + notice.width ||
        notice.x >= box.x + box.width ||
        box.y >= notice.y + notice.height ||
        notice.y >= box.y + box.height;
      expect(apart, `${JSON.stringify(notice)} and ${JSON.stringify(box)}`).toBe(true);
    }
}

/** The way back, on the screen that is showing (screens from before the game are still there under it, hidden). */
const wayBack = (page: Page, testId = 'rejoin') => page.getByTestId(testId).filter({ visible: true });

/** The seconds left on the button "Go back to ... · 27s". */
const secondsOn = async (button: Locator) => Number((await button.textContent())?.match(/(\d+)s$/)?.[1] ?? 99);

test('Gur: Ben closes the app and opens it again: the first page takes him back to his seat', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben, benContext } = await gurGame(browser, testInfo.project.use);
  const tiles = await ben.getByTestId('rack-tile').count();
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText(/Ben is away\. Their seat waits \d+\ss\./);
  await expectClear(ana);

  // the app opens on Gurik's first page: the way back is there, with the seconds his seat still waits
  const back = await benContext.newPage();
  await back.goto('/');
  const rejoin = wayBack(back, 'rejoin-gur');
  await expect(rejoin).toHaveText(/^Go back to Gur\s·\s\d{1,2}s$/);
  await expect(rejoin).toBeInViewport({ ratio: 1 });
  await testInfo.attach('first page', { body: await back.screenshot(), contentType: 'image/png' });
  const first = await secondsOn(rejoin);
  expect(first).toBeLessThanOrEqual(30);
  expect(first).toBeGreaterThan(20);
  await expect.poll(() => secondsOn(rejoin)).toBeLessThan(first);
  // it is offered, not forced on him; and Gur's own first screen offers it too
  await expect(back).toHaveURL(/\/$/);
  await back.getByTestId('game-gur').click();
  await expect(wayBack(back)).toHaveText(/^Go back to your game\s·\s\d{1,2}s$/);
  await back.getByRole('button', { name: /^Go back to your game, \d+ seconds? left$/ }).click();
  await expect(back.getByTestId('rack-tile')).toHaveCount(tiles);
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);
  await expect(ana.getByTestId('opponent-left')).toHaveCount(0);
});

test('Pishpirik: Ben closes the app and opens it again: the first page takes him back to his cards', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben, benContext } = await pishpirikGame(browser, testInfo.project.use);
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText('Ben is away');
  await expectClear(ana);

  const back = await benContext.newPage();
  await back.goto('/pishpirik');
  await expect(wayBack(back, 'pp-rejoin')).toHaveText(/^Go back to your game\s·\s\d{1,2}s$/);
  await back.goto('/');
  await expect(wayBack(back, 'rejoin-pishpirik')).toHaveText(/^Go back to Pishpirik\s·\s\d{1,2}s$/);
  await expect(wayBack(back, 'rejoin-gur')).toHaveCount(0);
  await wayBack(back, 'rejoin-pishpirik').click();
  await expect(back.getByTestId('hand-card').first()).toBeVisible();
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);
});

test('Gur: Ben swipes back and leaves just the game: the way back is on every screen, and he comes back', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await gurGame(browser, testInfo.project.use);
  const tiles = await ben.getByTestId('rack-tile').count();
  // a finger from the edge of the screen asks first, and says that there are 30 seconds
  await ben.goBack();
  const ask = ben.getByTestId('leave-confirm');
  await expect(ask).toContainText('You have 30 seconds to come back to your seat');
  await ask.getByRole('button', { name: 'Leave' }).click();
  await expect(ben).toHaveURL(/\/gur$/);
  await expect(wayBack(ben)).toHaveText(/^Go back to your game\s·\s(30|2\d)s$/);
  await expect(ana.getByTestId('away-notice')).toContainText('Ben is away');
  await expect(ana.getByTestId('opponent-left')).toHaveCount(0);

  // back again he is on Gur's first screen as it was before the game: it offers the way back as well
  await ben.goBack();
  await expect(ben).toHaveURL(/\/gur$/);
  await expect(wayBack(ben)).toHaveText(/^Go back to your game\s·\s\d{1,2}s$/);
  // and so does Gurik's first page
  await ben.getByRole('button', { name: 'Back to the games' }).filter({ visible: true }).click();
  await expect(wayBack(ben, 'rejoin-gur')).toHaveText(/^Go back to Gur\s·\s\d{1,2}s$/);
  await wayBack(ben, 'rejoin-gur').click();
  await expect(ben.getByTestId('rack-tile')).toHaveCount(tiles);
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);

  // he leaves again, and looks for somebody else to play with: Ana does not have to wait for him
  await ben.getByRole('button', { name: 'Leave the game' }).click();
  await ben.getByTestId('leave-confirm').getByRole('button', { name: 'Leave' }).click();
  await expect(ana.getByTestId('away-notice')).toBeVisible();
  await ben.getByRole('button', { name: 'Play with friends' }).click();
  await ben.getByRole('button', { name: 'Create a lobby' }).click();
  await expect(ben.getByTestId('lobby-code')).toBeVisible();
  const asked = ana.getByTestId('opponent-left');
  await expect(asked).toBeVisible({ timeout: 3_000 });
  await expect(asked).not.toContainText('come back');
});

test('Pishpirik: Ben leaves with the X, and comes back within the 30 seconds', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await pishpirikGame(browser, testInfo.project.use);
  await ben.getByRole('button', { name: 'Leave the game' }).click();
  await expect(ben.getByText('You have 30 seconds to come back to your seat', { exact: false })).toBeVisible();
  await ben.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(ben).toHaveURL(/\/pishpirik$/);
  await expect(ana.getByTestId('away-notice')).toContainText('Ben is away');
  await expect(wayBack(ben, 'pp-rejoin')).toHaveText(/^Go back to your game\s·\s(30|2\d)s$/);
  await wayBack(ben, 'pp-rejoin').click();
  await expect(ben.getByTestId('hand-card').first()).toBeVisible();
  await expect(ana.getByTestId('away-notice')).toHaveCount(0);
  await expect(ana.getByTestId('opponent-left')).toHaveCount(0);
});

test('Gur: Ben leaves and does not come back: his button goes, Ana is asked, and plays on against a bot', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await gurGame(browser, testInfo.project.use);
  await ben.getByRole('button', { name: 'Leave the game' }).click();
  await ben.getByTestId('leave-confirm').getByRole('button', { name: 'Leave' }).click();
  await expect(wayBack(ben)).toBeVisible();
  await expect(ana.getByTestId('away-notice')).toBeVisible();
  const asked = ana.getByTestId('opponent-left');
  await expect(asked).toBeVisible({ timeout: 40_000 });
  await expect(wayBack(ben)).toHaveCount(0);
  await expect(asked.getByRole('heading', { name: 'Ben has left the game' })).toBeVisible();
  await expect(asked.getByRole('button', { name: 'End the game and win' })).toBeInViewport();
  await asked.getByRole('button', { name: 'Play on with a bot' }).click();
  await expect(asked).toHaveCount(0);
  // the game goes on: Ana's rack is still there to play
  await expect(ana.getByTestId('rack-row')).toHaveCount(2);
});

test('Pishpirik: Ben closes the app and is gone for 30 seconds: Ana ends the game, wins, and goes back to the table', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const { ana, ben } = await pishpirikGame(browser, testInfo.project.use);
  await ben.close();
  await expect(ana.getByTestId('away-notice')).toContainText('Ben is away');
  const asked = ana.getByTestId('opponent-left');
  await expect(asked).toBeVisible({ timeout: 40_000 });
  await expect(asked).toContainText('If they come back first, the game goes on');
  await asked.getByRole('button', { name: 'End the game and win' }).click();
  await expect(asked.getByRole('heading', { name: 'You win! Ben left the game.' })).toBeVisible();
  await asked.getByRole('button', { name: 'Back to the table' }).click();
  await expect(ana.getByTestId('pp-member')).toHaveCount(1);
});

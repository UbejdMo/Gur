import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { ownGameServer } from './helpers';

// Pishpirik's "Play online", like Gur's (e2e/online.spec.ts): strangers are matched on the
// server, so these tests get a game server of their own (one per worker), and a public table
// waits 3 seconds here instead of 30.
let server: ChildProcess | undefined;
let url = '';

test.beforeAll(async () => {
  const port = 3400 + test.info().parallelIndex;
  url = `http://localhost:${port}`;
  server = spawn('node', ['../server/dist/index.js'], {
    env: { ...process.env, PORT: String(port), MATCH_WAIT_SECONDS: '3', SUPABASE_URL: '', SUPABASE_KEY: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${url}/health`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The game server for these tests did not start');
});

test.afterAll(() => {
  server?.kill();
});

/** A guest in a browser of their own, on Pishpirik's online page, pointed at this file's server (or another one). */
async function guest(
  browser: Browser,
  contextOptions: Parameters<Browser['newContext']>[0],
  server = url,
): Promise<Page> {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript((address) => {
    Object.assign(window, { __GUR_SERVER__: address, __GUR_ACCOUNTS__: null });
  }, server);
  const page = await context.newPage();
  await page.goto('/pishpirik/online');
  return page;
}

async function findPlayers(page: Page, name: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByTestId('find-players').click();
}

test('two strangers looking for a Pishpirik table play 1v1 once the wait is over, then a rematch at the same table', async ({
  browser,
}, testInfo) => {
  // A whole round, card by card, in two browsers: over a minute on a busy machine.
  test.setTimeout(180_000);
  const ana = await guest(browser, testInfo.project.use);
  const ben = await guest(browser, testInfo.project.use);

  await findPlayers(ana, 'Ana');
  await expect(ana.getByRole('heading', { name: 'Looking for players' })).toBeVisible();
  await expect(ana.getByTestId('pp-public-status')).toHaveText('Waiting for another player…');
  await findPlayers(ben, 'Ben');
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);
  await expect(ben.getByTestId('pp-public-status')).toContainText('Starts in');

  // the table starts by itself: 1v1, four cards each
  for (const page of [ana, ben]) await expect(page.getByTestId('hand-card')).toHaveCount(4, { timeout: 15_000 });

  // play the round out: whoever's turn it is plays their first card
  const results = ana.getByTestId('results');
  for (let i = 0; i < 80 && !(await results.isVisible()); i++) {
    for (const page of [ana, ben]) {
      if (
        /Your turn/.test(
          await page
            .getByTestId('status')
            .innerText()
            .catch(() => ''),
        )
      ) {
        const card = page.getByTestId('hand-card').first();
        await card.click().catch(() => {});
        await card.click().catch(() => {});
      }
    }
    await ana.waitForTimeout(150);
  }
  await expect(results).toBeVisible({ timeout: 30_000 });
  await expect(results.getByRole('heading')).toContainText(/win/);
  for (const name of ['Home', 'New table', 'Rematch']) {
    await expect(results.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }

  // a rematch: Ben asks, Ana sees it and asks too, and the two of them play again at the same table
  await ben.getByTestId('results').getByRole('button', { name: 'Rematch' }).click();
  await expect(ben.getByTestId('rematch-status')).toHaveText('Waiting for the others · 1 of 2');
  await expect(results.getByTestId('rematch-status')).toHaveText('A player wants a rematch · 1 of 2');
  await results.getByRole('button', { name: 'Rematch' }).click();
  for (const page of [ana, ben]) {
    await expect(page.getByTestId('results')).toBeHidden();
    await expect(page.getByTestId('hand-card')).toHaveCount(4);
  }
  // both dealt at once: the same table, a new game (Bot-free, as every public table)
  await expect(ana.getByText('Ben', { exact: false }).first()).toBeVisible();
  // gone, so nobody in the next test sits down with them
  for (const page of [ana, ben]) await page.context().close();
});

test('a game to 121 is only matched with players who chose the same, and the waiting room says so', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  const ben = await guest(browser, testInfo.project.use);
  const cen = await guest(browser, testInfo.project.use);

  // a short game unless the player chose otherwise; Find players stays in sight
  await expect(ana.getByRole('radio', { name: 'Short game' })).toBeChecked();
  await ana.getByRole('radio', { name: 'Game to 121' }).click();
  await expect(ana.getByTestId('find-players')).toBeInViewport({ ratio: 1 });
  await findPlayers(ana, 'Ana');
  await expect(ana.getByTestId('pp-public-rules')).toContainText('Game to 121');

  // Ben wants a short game: not at Ana's table
  await findPlayers(ben, 'Ben');
  await expect(ben.getByTestId('pp-public-rules')).toContainText('Short game: one round');
  await expect(ana.getByTestId('pp-member')).toHaveCount(1);

  // Cen wants a game to 121 too: he sits with Ana
  await cen.getByRole('radio', { name: 'Game to 121' }).click();
  await findPlayers(cen, 'Cen');
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);
  await expect(ana.getByTestId('pp-member').filter({ hasText: 'Cen' })).toHaveCount(1);
  for (const page of [ana, ben, cen]) await page.context().close();
});

test('as in Gur, two strangers both press Start now: the game starts without waiting out the clock', async ({
  browser,
}, testInfo) => {
  const slow = await ownGameServer(60);
  try {
    const ana = await guest(browser, testInfo.project.use, slow.url);
    const ben = await guest(browser, testInfo.project.use, slow.url);
    await findPlayers(ana, 'Ana');
    await findPlayers(ben, 'Ben');
    await expect(ana.getByTestId('pp-member')).toHaveCount(2);
    await ana.getByRole('button', { name: 'Start now · 0/2' }).click();
    await expect(ana.getByRole('button', { name: 'Waiting for the others · 1/2' })).toBeVisible();
    await ben.getByRole('button', { name: 'Start now · 1/2' }).click();
    await expect(ana.getByTestId('hand-card')).toHaveCount(4, { timeout: 10_000 });
    await expect(ben.getByTestId('hand-card')).toHaveCount(4);
    for (const page of [ana, ben]) await page.context().close();
  } finally {
    await slow.stop();
  }
});

test('a player who goes back while looking for players is not sat down with the next one', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  await ana.goto('/pishpirik');
  await ana.getByRole('button', { name: 'Play online' }).click();
  await findPlayers(ana, 'Ana');
  await expect(ana.getByTestId('pp-public-status')).toBeVisible();
  await ana.goBack();
  await expect(ana.getByRole('button', { name: 'Play online' })).toBeVisible();
  const ben = await guest(browser, testInfo.project.use);
  await findPlayers(ben, 'Ben');
  await expect(ben.getByTestId('pp-member')).toHaveCount(1);
  await ben.waitForTimeout(4_000);
  await expect(ben.getByTestId('hand-card')).toHaveCount(0);
  await expect(ben.getByTestId('pp-member')).toHaveCount(1);
  for (const page of [ana, ben]) await page.context().close();
});

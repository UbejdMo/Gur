import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { expect, test } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { ownGameServer } from './helpers';

// Strangers are matched on the server, so these tests get a game server of their own (one per
// worker): players from other tests running at the same time must not sit at their tables.
// A table waits 3 seconds here instead of 30.
let server: ChildProcess | undefined;
let url = '';

test.beforeAll(async () => {
  const port = 3300 + test.info().parallelIndex;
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

/** A guest in a browser of their own, pointed at this file's game server (or another one). */
async function guest(browser: Browser, contextOptions: Parameters<Browser['newContext']>[0], server = url) {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript((address) => {
    Object.assign(window, { __GUR_SERVER__: address, __GUR_ACCOUNTS__: null });
  }, server);
  const page = await context.newPage();
  await page.goto('/gur');
  return page;
}

/** Opens Play online, types a name, sets 12-13-1 (and the rounds, if given), and looks for players. */
async function findPlayers(
  page: Awaited<ReturnType<typeof guest>>,
  name: string,
  aceHigh: boolean,
  rounds?: 1 | 3 | 5,
) {
  await page.getByRole('button', { name: 'Play online' }).click();
  const setup = page.getByTestId('online-setup');
  await setup.getByLabel('Your name').fill(name);
  const allow = setup.getByRole('switch', { name: 'Allow 12-13-1' });
  if ((await allow.isChecked()) !== aceHigh) await allow.click();
  if (rounds) await setup.getByRole('radio', { name: rounds === 1 ? '1 round' : `${rounds} rounds` }).click();
  await page.getByRole('button', { name: 'Find players' }).click();
  await expect(page.getByTestId('match-status').or(page.getByTestId('rack-row').first())).toBeVisible();
}

test('players who made the same 12-13-1 choice are seated together, and two can play without bots', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  const ben = await guest(browser, testInfo.project.use);
  const cem = await guest(browser, testInfo.project.use);

  await findPlayers(ana, 'Ana', false);
  await expect(ana.getByRole('heading', { name: 'Finding players' })).toBeVisible();
  await expect(ana.getByTestId('table-rules')).toHaveText('12-13-1 not allowed · One round');
  await findPlayers(cem, 'Cem', true);
  await findPlayers(ben, 'Ben', false);

  // Ana and Ben share a table; Cem, who wants 12-13-1, waits at another
  await expect(ana.getByTestId('member')).toHaveCount(2);
  await expect(ana.getByTestId('members')).toContainText('Ben');
  await expect(ben.getByTestId('match-status')).toContainText('or as soon as four are here');
  await testInfo.attach('waiting', { body: await ben.screenshot(), contentType: 'image/png' });
  await expect(cem.getByTestId('member')).toHaveCount(1);

  // when the wait is over the game starts with the two of them: no bots online
  await expect(ana.getByTestId('rack-row')).toHaveCount(2, { timeout: 10_000 });
  await expect(ben.getByTestId('rack-row')).toHaveCount(2);
  await expect(ana.getByTestId('seat')).toHaveCount(1);
  await expect(ana.getByTestId('seat').filter({ hasText: 'Ben' })).toHaveCount(1);
  await expect(ana.getByText(/Bot \d/)).toHaveCount(0);
  // Cem, alone at his table, is still waiting
  await expect(cem.getByTestId('rack-row')).toHaveCount(0);
  await expect(cem.getByTestId('match-status')).toContainText('at least one more player');
  await testInfo.attach('table', { body: await ana.screenshot(), contentType: 'image/png' });

  for (const page of [ana, ben, cem]) await page.context().close();
});

test('a player alone never starts a game; when somebody comes, the wait starts then; or they stop looking', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  await findPlayers(ana, 'Ana', true);
  await expect(ana.getByTestId('match-status')).toHaveText(
    'Looking for players… The game starts when at least one more player comes.',
  );
  // well past the wait, still nobody to play with: no game, and no bots
  await ana.waitForTimeout(4_500);
  await expect(ana.getByTestId('rack-row')).toHaveCount(0);
  await expect(ana.getByRole('button', { name: 'Play against bots' })).toHaveCount(0);
  await testInfo.attach('alone', { body: await ana.screenshot(), contentType: 'image/png' });

  // Ben comes: the game does not start at once, the wait (3 seconds in these tests) starts now
  const ben = await guest(browser, testInfo.project.use);
  await findPlayers(ben, 'Ben', true);
  await expect(ana.getByTestId('match-status')).toContainText('The game starts in');
  await expect(ana.getByTestId('rack-row')).toHaveCount(0);
  await expect(ana.getByTestId('rack-row')).toHaveCount(2, { timeout: 10_000 });
  await expect(ben.getByTestId('rack-row')).toHaveCount(2);
  await expect(ben.getByTestId('seat')).toHaveCount(1);
  await expect(ben.getByTestId('seat').filter({ hasText: 'Ana' })).toHaveCount(1);
  await ana.context().close();
  await ben.context().close();

  // looking, then giving up, goes back to the first screen; the 12-13-1 choice is remembered
  const cem = await guest(browser, testInfo.project.use);
  await findPlayers(cem, 'Cem', false);
  await cem.getByRole('button', { name: 'Stop looking' }).click();
  await expect(cem.getByRole('heading', { name: 'Gur' })).toBeVisible();
  await cem.getByRole('button', { name: 'Play online' }).click();
  await expect(cem.getByTestId('online-setup').getByRole('switch', { name: 'Allow 12-13-1' })).not.toBeChecked();
  await cem.context().close();
});

test('players choose 1, 3 or 5 rounds, as with friends, and only meet players who chose the same', async ({
  browser,
}, testInfo) => {
  const slow = await ownGameServer(60);
  try {
    const ana = await guest(browser, testInfo.project.use, slow.url);
    const ben = await guest(browser, testInfo.project.use, slow.url);
    const cem = await guest(browser, testInfo.project.use, slow.url);
    await findPlayers(ana, 'Ana', true, 3);
    await expect(ana.getByTestId('table-rules')).toHaveText('12-13-1 allowed · 3 rounds');
    await findPlayers(cem, 'Cem', true, 1);
    await findPlayers(ben, 'Ben', true, 3);
    // Ana and Ben, who both chose three rounds, share a table; Cem waits alone at another
    await expect(ana.getByTestId('member')).toHaveCount(2);
    await expect(ana.getByTestId('members')).toContainText('Ben');
    await expect(cem.getByTestId('member')).toHaveCount(1);
    await expect(cem.getByTestId('table-rules')).toHaveText('12-13-1 allowed · One round');
    await testInfo.attach('three rounds', { body: await ana.screenshot(), contentType: 'image/png' });
    // the choice is remembered for next time
    await ben.getByRole('button', { name: 'Stop looking' }).click();
    await ben.getByRole('button', { name: 'Play online' }).click();
    await expect(ben.getByTestId('online-setup').getByRole('radio', { name: '3 rounds' })).toBeChecked();
    for (const page of [ana, ben, cem]) await page.context().close();
  } finally {
    await slow.stop();
  }
});

test('two strangers both press Start now: the game starts at once, without waiting out the clock', async ({
  browser,
}, testInfo) => {
  // a server whose tables wait a whole minute, so only the two players' Start now can start it
  const slow = await ownGameServer(60);
  try {
    const ana = await guest(browser, testInfo.project.use, slow.url);
    const ben = await guest(browser, testInfo.project.use, slow.url);
    await findPlayers(ana, 'Ana', true);
    await expect(ana.getByTestId('start-now')).toHaveCount(0);
    await findPlayers(ben, 'Ben', true);
    await expect(ana.getByTestId('member')).toHaveCount(2);

    await ana.getByRole('button', { name: 'Start now · 0/2' }).click();
    await expect(ana.getByRole('button', { name: 'Waiting for the others · 1/2' })).toBeVisible();
    await expect(ben.getByRole('button', { name: 'Start now · 1/2' })).toBeVisible();
    await testInfo.attach('asked', { body: await ben.screenshot(), contentType: 'image/png' });
    await expect(ana.getByTestId('rack-row')).toHaveCount(0);
    await ben.getByRole('button', { name: 'Start now · 1/2' }).click();
    await expect(ana.getByTestId('rack-row')).toHaveCount(2, { timeout: 10_000 });
    await expect(ben.getByTestId('rack-row')).toHaveCount(2);
    for (const page of [ana, ben]) await page.context().close();
  } finally {
    await slow.stop();
  }
});

test('opening Gurik starts waking the game server at once, before anyone taps to play online', async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext(testInfo.project.use);
  await context.addInitScript((address) => {
    Object.assign(window, { __GUR_SERVER__: address, __GUR_ACCOUNTS__: null });
  }, url);
  const page = await context.newPage();
  const knock = page.waitForRequest(`${url}/health`);
  await page.goto('/');
  await knock;
  await context.close();
});

test('a player who goes back while looking for players is not sat down with the next one', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  await findPlayers(ana, 'Ana', true);
  await ana.goBack();
  await expect(ana.getByRole('button', { name: 'Play online' })).toBeVisible();
  // Ben comes, and nobody is there: no game starts with an empty chair, however long he waits
  const ben = await guest(browser, testInfo.project.use);
  await findPlayers(ben, 'Ben', true);
  await expect(ben.getByTestId('member')).toHaveCount(1);
  await ben.waitForTimeout(4_000);
  await expect(ben.getByTestId('rack-row')).toHaveCount(0);
  await expect(ben.getByTestId('member')).toHaveCount(1);
  for (const page of [ana, ben]) await page.context().close();
});

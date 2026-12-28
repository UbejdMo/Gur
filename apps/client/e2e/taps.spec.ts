import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SERVER_PORT } from '../playwright.config';
import { signedIn, test } from './helpers';

/**
 * A finger that comes down twice, as many people do on everything: it is one tap. What it asks for is asked once,
 * and the second tap does not press whatever has come up under the finger meanwhile.
 */

/** How often the page asks the accounts' database for something (a function, or a change of the profile). */
function asked(page: Page, what: string) {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(what) && !['GET', 'OPTIONS'].includes(request.method())) calls.push(request.url());
  });
  return calls;
}
/** What the page says to the game server, by name ("create", "find", ...). */
function said(page: Page) {
  const words: string[] = [];
  page.on('websocket', (socket) => {
    if (!socket.url().includes(String(SERVER_PORT))) return;
    socket.on('framesent', ({ payload }) => {
      const word = /^42(?:\/pishpirik,)?\d*\["([a-zA-Z]+)"/.exec(String(payload))?.[1];
      if (word) words.push(word);
    });
  });
  return words;
}

test('on the doors and the ways to play: what opens stays open, and nothing in it is pressed', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('game-gur').dblclick();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('popover-backdrop')).toHaveCount(0);
  await expect(page).toHaveURL(/\/gur$/);

  for (const [way, panel] of [
    ['Play against bots', 'Start the game'],
    ['Play online', 'Find players'],
  ] as const) {
    await page.getByRole('button', { name: way }).dblclick();
    await page.waitForTimeout(500);
    await expect(page.getByRole('button', { name: panel })).toBeVisible();
    // closed the same way, it is closed, and what was under it is not pressed
    await page.getByRole('button', { name: `Close ${way.toLowerCase()}` }).dblclick();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('popover-backdrop')).toHaveCount(0);
    await expect(page).toHaveURL(/\/gur$/);
  }

  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('radio', { name: '10 seconds' }).click();
  await page.getByRole('button', { name: 'Start the game' }).dblclick();
  await expect(page.getByTestId('rack-tile').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('leave-confirm')).toHaveCount(0);
  await expect(page.getByTestId('message')).toHaveCount(0);
  // the question whether to leave stays for an answer, too
  await page.getByRole('button', { name: 'Leave the game' }).dblclick();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('leave-confirm')).toBeVisible();
  // "Keep playing" stands over the middle of the table: tapped twice, it is no tile drawn and no tile picked up
  const tiles = await page.getByTestId('rack-tile').count();
  await page.getByRole('button', { name: 'Keep playing' }).dblclick();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('leave-confirm')).toHaveCount(0);
  await expect(page.getByTestId('rack-tile')).toHaveCount(tiles);
  await expect(page.getByTestId('message')).toHaveCount(0);
});

test('on a table of my own: one lobby, one start, one tile drawn, and no word of complaint', async ({ page }) => {
  const words = said(page);
  await page.goto('/friends');
  await page.getByLabel('Your name').fill('Ana');
  await page.getByRole('button', { name: 'Create a lobby' }).dblclick();
  await expect(page.getByTestId('lobby-code')).toBeVisible();
  await page.getByRole('switch', { name: 'Fill empty seats with bots' }).click();
  await page.getByRole('button', { name: 'Start the game' }).dblclick();
  const status = page.getByTestId('status');
  const yours = status.filter({ hasText: /^Your turn/ });
  const throwing = status.filter({ hasText: /^(Drag a tile|You can close)/ });
  await expect(yours.or(throwing)).toBeVisible({ timeout: 20_000 });
  if (await throwing.isVisible()) {
    // you begin, with 15 tiles: throw one, and wait for the others
    await page.getByTestId('rack-tile').last().click();
    await page.getByRole('button', { name: 'Discard' }).dblclick();
    await expect(page.getByTestId('rack-tile')).toHaveCount(14);
    await expect(page.getByTestId('message')).toHaveCount(0);
    await expect(yours).toBeVisible({ timeout: 25_000 });
  }
  const before = words.filter((word) => word === 'action').length;
  await page.getByTestId('draw-middle').dblclick();
  await expect(page.getByTestId('rack-tile')).toHaveCount(15);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('message')).toHaveCount(0);
  // (telling the server how the rack lies is an action as well)
  expect(words.filter((word) => word === 'action').length - before).toBeLessThanOrEqual(2);
  for (const once of ['create', 'start']) expect(words.filter((word) => word === once)).toHaveLength(1);
});

test('looking for players in both games is looking once', async ({ page }) => {
  const words = said(page);
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play online' }).click();
  await page.getByLabel('Your name').fill('Ana');
  await page.getByRole('button', { name: 'Find players' }).dblclick();
  await expect(page.getByTestId('match-status')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('match-status')).toBeVisible(); // and the way out was not pressed
  await page.getByRole('button', { name: 'Stop looking' }).dblclick();
  await expect(page).toHaveURL(/\/gur$/);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('popover-backdrop')).toHaveCount(0);
  expect(words.filter((word) => word === 'find')).toHaveLength(1);

  await page.goto('/pishpirik/online');
  await page.getByTestId('find-players').dblclick();
  await expect(page.getByTestId('pp-public-status')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('pp-public-status')).toBeVisible();
  expect(words.filter((word) => word === 'find')).toHaveLength(2);
});

test('with an account: the bonus, the name, a request and a message go once', async ({ browser }, testInfo) => {
  const { page } = await signedIn(browser, testInfo.project.use);
  const other = await signedIn(browser, testInfo.project.use);
  await page.goto('/missions');
  const bonus = asked(page, 'claim_daily');
  await expect(page.getByTestId('missions-coins')).toHaveText(/20,000/);
  await page
    .getByRole('button', { name: /^Claim/ })
    .first()
    .dblclick();
  await expect(page.getByTestId('missions-coins')).toHaveText(/20,010/);
  expect(bonus).toHaveLength(1);

  await page.goto('/gur');
  const names = asked(page, '/rest/v1/profiles');
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByRole('button', { name: 'Change name' }).click();
  const name = `Ana_${Date.now() % 1_000_000}_${testInfo.workerIndex}`;
  await page.getByLabel('New name').fill(name);
  await page.getByRole('button', { name: 'Save' }).dblclick();
  await expect(page.getByTestId('account-name')).toHaveText(name);
  expect(names).toHaveLength(1);
  await page.getByRole('button', { name: 'Close profile' }).click();

  await page.getByRole('button', { name: 'Friends', exact: true }).click();
  const requests = asked(page, 'add_friend');
  await page.getByLabel('Username or ID').fill(other.id);
  await page.getByRole('button', { name: 'Send request' }).dblclick();
  await expect(page.getByTestId('people-message')).toHaveText(`Request sent to ${other.name}`);
  expect(requests).toHaveLength(1);
  await page.getByRole('button', { name: 'Close friends' }).click();
  await other.page.reload();
  await other.page.getByRole('button', { name: /^Friends, 1 request/ }).click();
  await other.page.getByRole('button', { name: `Accept ${name}` }).dblclick();
  await expect(other.page.getByTestId('friends-list')).toContainText(name);
  await expect(other.page.getByTestId('people-message')).toHaveCount(0);

  await other.page.getByRole('button', { name: `Message ${name}` }).click();
  const messages = asked(other.page, 'send_message');
  await other.page.getByLabel(`Message to ${name}`).fill('Only once');
  await other.page.getByRole('button', { name: 'Send', exact: true }).dblclick();
  await expect(other.page.getByTestId('mine')).toHaveCount(1);
  await other.page.waitForTimeout(400);
  await expect(other.page.getByTestId('mine')).toHaveCount(1);
  expect(messages).toHaveLength(1);
});

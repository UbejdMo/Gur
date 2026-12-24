import { expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { SERVER_PORT } from '../playwright.config';
import { test } from './helpers';

/**
 * Pishpirik with friends, two players in browsers of their own against the game server the tests
 * started (playwright.config.ts).
 */
async function player(browser: Browser, contextOptions: Parameters<Browser['newContext']>[0]): Promise<Page> {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript((url) => {
    (window as unknown as { __GUR_SERVER__: string }).__GUR_SERVER__ = url;
  }, `http://localhost:${SERVER_PORT}`);
  const page = await context.newPage();
  await page.goto('/pishpirik/friends');
  return page;
}

test('two friends meet at a Pishpirik table by code and play a card each', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const options = testInfo.project.use;
  const ana = await player(browser, options);
  const ben = await player(browser, options);

  // Ana makes a table and gets a code
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByTestId('create-table').click();
  const code = (await ana.getByTestId('pp-lobby-code').textContent())!;
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  await expect(ana.getByTestId('pp-lobby-status')).toHaveText('Waiting for 1 more player');
  await expect(ana.getByTestId('pp-start')).toBeDisabled();

  // Ben joins with the code, typed in lower case
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByLabel('Code').fill(code.toLowerCase());
  await ben.getByTestId('join-table').click();
  await expect(ben.getByTestId('pp-lobby-code')).toHaveText(code);
  await expect(ben.getByTestId('pp-member')).toHaveCount(2);
  await expect(ben.getByTestId('pp-lobby-status')).toHaveText('Waiting for Ana to start');
  await expect(ben.getByTestId('pp-start')).toHaveCount(0);

  // Ana starts: both get four cards, and nobody sees the other's
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);
  await ana.getByTestId('pp-start').click();
  await expect(ana.getByTestId('hand-card')).toHaveCount(4);
  await expect(ben.getByTestId('hand-card')).toHaveCount(4);
  for (const page of [ana, ben]) await expect(page.getByTestId('leave')).toBeInViewport();

  // whoever's turn it is plays their first card; the other sees it
  for (let turn = 0; turn < 2; turn++) {
    const anaTurn = /Your turn/.test(await ana.getByTestId('status').innerText());
    const [mover, other, name] = anaTurn ? [ana, ben, 'Ana'] : [ben, ana, 'Ben'];
    await expect(mover.getByTestId('status')).toContainText('Your turn');
    const card = mover.getByTestId('hand-card').first();
    await card.click();
    await card.click();
    await expect(mover.getByTestId('hand-card')).toHaveCount(3);
    await expect(other.getByTestId('status')).toContainText(`${name} played`);
  }
});

test('in 2v2 two friends pick the same team, and the bots make the other one', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const options = testInfo.project.use;
  const ana = await player(browser, options);
  const ben = await player(browser, options);
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByTestId('create-table').click();
  const code = (await ana.getByTestId('pp-lobby-code').textContent())!;
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByLabel('Code').fill(code);
  await ben.getByTestId('join-table').click();
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);

  // Ana chooses 2v2 with bots: by joining order Ben is on the other team
  await ana.getByRole('radio', { name: '2 v 2' }).click();
  await ana.getByTestId('pp-bots').getByRole('radio', { name: 'On' }).click();
  await expect(ben.getByTestId('pp-team-2')).toContainText('Ben (You)');
  // Ben moves himself to Ana's team
  await ben.getByRole('button', { name: 'Move Ben to Team 1' }).click();
  await expect(ana.getByTestId('pp-team-1')).toContainText('Ben');
  await expect(ana.getByTestId('pp-team-2').getByText('Bot')).toHaveCount(2);

  await ana.getByTestId('pp-start').click();
  // at the table Ben sits opposite Ana as her partner, and the bots are the other team
  await expect(ana.getByTestId('hand-card')).toHaveCount(4);
  await expect(ana.getByText('Ben ★')).toBeVisible();
  await expect(ben.getByText('Ana ★')).toBeVisible();
  await expect(ana.getByText('Bot 1', { exact: true })).toBeVisible();
});

test('a player who reloads during the game is back in their seat, with their cards, as in Gur', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const options = testInfo.project.use;
  const ana = await player(browser, options);
  const ben = await player(browser, options);
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByTestId('create-table').click();
  const code = (await ana.getByTestId('pp-lobby-code').textContent())!;
  await ben.getByLabel('Your name').fill('Ben');
  await ben.getByLabel('Code').fill(code);
  await ben.getByTestId('join-table').click();
  await expect(ana.getByTestId('pp-member')).toHaveCount(2);
  await ana.getByTestId('pp-start').click();
  await expect(ben.getByTestId('hand-card')).toHaveCount(4);
  await expect(ben).toHaveURL(/\/pishpirik\/lobby$/);
  const cards = await ben.getByTestId('hand-card').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));

  /**
   * Back at the table with their own cards. The game goes on while they are away: if their turn
   * ran out on the way back, the server played one of these cards for them, so the hand is the
   * same cards, or the same less one.
   */
  async function backWithTheirCards() {
    await expect(ben.getByTestId('hand-card').first()).toBeVisible();
    const now = await ben.getByTestId('hand-card').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(now.length).toBeGreaterThanOrEqual(cards.length - 1);
    for (const card of now) expect(cards).toContain(card);
  }

  // the page is reloaded: straight back at the table, with the same cards
  await ben.reload();
  await backWithTheirCards();

  // and from Pishpirik's first screen, the way back is offered
  await ben.goto('/pishpirik');
  await ben.getByRole('button', { name: 'Go back to your game' }).click();
  await backWithTheirCards();

  // and the screen of a way to play offers the way back
  await ben.goto('/pishpirik/friends');
  await ben.getByRole('button', { name: 'Go back to your game' }).click();
  await backWithTheirCards();
  await expect(ben.getByText('Ana', { exact: false }).first()).toBeVisible();
});

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { longBuzzes, watchVibration } from './helpers';

/** Pishpirik against bots, on the three screen sizes. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
}

test("Pishpirik's first screen: three ways to play, as in Gur, all on screen", async ({ page }) => {
  await open(page, '/pishpirik');
  for (const name of ['Play against bots', 'Play with friends', 'Play online']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByRole('button', { name: 'Back to the games' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Play with friends' }).click();
  await expect(page).toHaveURL(/\/pishpirik\/friends$/);
  await expect(page.getByTestId('create-table')).toBeVisible();
  await expect(page.getByTestId('find-players')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Play online' }).click();
  await expect(page).toHaveURL(/\/pishpirik\/online$/);
  await expect(page.getByTestId('find-players')).toBeVisible();
  await expect(page.getByTestId('create-table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await expect(page).toHaveURL(/\/pishpirik\/bots$/);
});

test('the setup keeps every button on screen and starts a game', async ({ page }) => {
  await open(page, '/pishpirik/bots');
  const start = page.getByRole('button', { name: 'Start the game' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Back to Pishpirik' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Switch to Shqip' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('radio', { name: '1 second' }).click();
  await start.click();
  await expect(page).toHaveURL(/\/pishpirik\/play\?mode=1v1.*seconds=1/);
  // the deck is shuffled and cut before the cards come (a tap cuts it when it is yours)
  await expect(page.getByTestId('deck-cut')).toBeVisible();
  await expect(page.getByTestId('hand-card')).toHaveCount(4, { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Leave the game' })).toBeInViewport({ ratio: 1 });
  for (const card of await page.getByTestId('hand-card').all()) await expect(card).toBeInViewport({ ratio: 1 });
});

test('a whole round against bots, then the results with their buttons in view', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, '/pishpirik/play?mode=1v1&bots=fast&timer=0&cut=0');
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

test("leaving asks first, then goes back to Pishpirik's first screen", async ({ page }) => {
  await open(page, '/pishpirik/play?mode=teams&seconds=10&timer=0&cut=0');
  await page.getByRole('button', { name: 'Leave the game' }).click();
  await expect(page.getByText('Leave this game?')).toBeVisible();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
});

test('your turn gives one long buzz, also with the sound off; the phone under the speaker stops it, in Gur too', async ({
  page,
}) => {
  await watchVibration(page);
  await open(page, '/pishpirik/play?mode=1v1&bots=fast&timer=0&cut=0');
  const yourTurn = page.getByTestId('status').filter({ hasText: /Your turn/ });
  const hand = page.getByTestId('hand-card');
  /** Plays your first card and waits until the bot has answered and it is your turn again. */
  async function playOnce() {
    const held = await hand.count();
    const card = hand.first();
    await card.click();
    await card.click();
    // Your card is down (or the next deal is in): then the bot plays, and the turn comes back.
    await expect(hand).toHaveCount(held > 1 ? held - 1 : 4);
    await expect(yourTurn).toBeVisible({ timeout: 15_000 });
  }

  await expect(yourTurn).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => longBuzzes(page)).toBe(1);
  // A muted table still vibrates, like a phone on silent.
  const speaker = page.getByRole('switch', { name: 'Sound', exact: true });
  await speaker.click();
  await expect(speaker).toHaveAttribute('aria-checked', 'false');
  await playOnce();
  await expect.poll(() => longBuzzes(page)).toBe(2);

  const phone = page.getByRole('switch', { name: 'Vibration', exact: true });
  await expect(phone).toBeInViewport({ ratio: 1 });
  await phone.click();
  await expect(phone).toHaveAttribute('aria-checked', 'false');
  await playOnce();
  expect(await longBuzzes(page)).toBe(2);

  // One setting for both games: Gur's switch is off too.
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.getByRole('switch', { name: 'Vibrate when your turn comes' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
});

/**
 * Where the card lies once it has stopped moving in the hand. Just after the deal the cards are still
 * flying in from the deck, and on a busy machine one can hang over the table for a moment, as still as
 * one that has landed: let go there, it would be played.
 */
async function settled(card: ReturnType<Page['getByTestId']>) {
  const hand = (await card.page().getByTestId('hand').boundingBox())!;
  let last = (await card.boundingBox())!;
  for (;;) {
    await card.page().waitForTimeout(150);
    const now = (await card.boundingBox())!;
    const still = Math.abs(now.x - last.x) < 0.5 && Math.abs(now.y - last.y) < 0.5;
    if (still && now.y + now.height / 2 > hand.y) return now;
    last = now;
  }
}

/** Picks a card up with the mouse and lets it go at a point, in small steps like a hand would. */
async function drag(page: Page, card: ReturnType<Page['getByTestId']>, to: { x: number; y: number }) {
  const box = await settled(card);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

test('a card dragged onto the table is played; let go off the table, it goes back to the hand', async ({ page }) => {
  // The bots take 10 seconds a turn: time to look before they answer.
  await open(page, '/pishpirik/play?mode=1v1&seconds=10&timer=0&cut=0');
  const status = page.getByTestId('status');
  const hand = page.getByTestId('hand-card');
  await expect(hand).toHaveCount(4);
  await expect(status).toContainText('Your turn', { timeout: 15_000 });
  const deck = (await page.getByTestId('deck').boundingBox())!;

  // let go beside the hand, off the table: nothing is played
  const first = hand.first();
  const box = await settled(first);
  await drag(page, first, { x: box.x + box.width / 2 + 30, y: box.y + box.height / 2 + 5 });
  await expect(hand).toHaveCount(4);
  await expect(status).toContainText('Your turn');

  // onto the table: played, as if tapped twice
  const card = hand.nth(2);
  const name = await card.getAttribute('aria-label');
  await drag(page, card, { x: deck.x + deck.width * 2, y: deck.y + deck.height / 2 });
  await expect(hand).toHaveCount(3);
  await expect(status).toContainText('You played');
  await expect(page.getByTestId('hand-card').filter({ has: page.getByLabel(name!) })).toHaveCount(0);
});

test('with a finger: a card taken out and brought back stays in the hand; dropped on the table it is played', async ({
  browser,
}, testInfo) => {
  // Up to 10 s of it is the bot's turn when it plays first (slow bots keep "You played" on screen to check).
  testInfo.setTimeout(60_000);
  // Real touch events, as a phone sends them: the hand must keep the touch the whole way.
  const context = await browser.newContext({ ...testInfo.project.use, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  /** Moves the finger in small steps and checks the card stays under it. */
  async function slide(card: ReturnType<Page['getByTestId']> | null, from: Point, to: Point) {
    for (let i = 1; i <= 12; i++) {
      const at = { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 };
      await finger('touchMove', at.x, at.y);
      if (card && i % 4 === 0) {
        // The card follows on the next frame or two: a slow machine may look before it has caught up.
        const off = async () => {
          const box = (await card.boundingBox())!;
          return Math.max(
            Math.abs(box.x + box.width / 2 - at.x) / box.width,
            Math.abs(box.y + box.height / 2 - at.y) / box.height,
          );
        };
        await expect.poll(off, { timeout: 2000 }).toBeLessThan(0.6);
      }
    }
  }
  await open(page, '/pishpirik/play?mode=1v1&seconds=10&timer=0&cut=0');
  const status = page.getByTestId('status');
  const hand = page.getByTestId('hand-card');
  await expect(status).toContainText('Your turn', { timeout: 15_000 });
  const deck = (await page.getByTestId('deck').boundingBox())!;
  const table = { x: deck.x + deck.width * 2, y: deck.y + deck.height / 2 };

  // out over the table and back to the hand: nothing is played, nothing is picked
  const first = hand.nth(1);
  const box = await settled(first);
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await finger('touchStart', start.x, start.y);
  await slide(first, start, table);
  await slide(first, table, start);
  await finger('touchEnd', start.x, start.y);
  await expect(hand).toHaveCount(4);
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(status).toContainText('Your turn');

  // onto the table: played
  const card = hand.nth(0);
  const name = await card.getAttribute('aria-label');
  const b = await settled(card);
  const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await finger('touchStart', from.x, from.y);
  await slide(card, from, table);
  await finger('touchEnd', table.x, table.y);
  await expect(hand).toHaveCount(3);
  await expect(status).toContainText('You played');
  await expect(page.getByTestId('hand-card').filter({ has: page.getByLabel(name!) })).toHaveCount(0);
  await context.close();
});

type Point = { x: number; y: number };

test("the box on Pishpirik's first screen opens the rulebook, and its back button returns", async ({ page }) => {
  await page.goto('/pishpirik');
  const box = page.getByRole('button', { name: /How to play/ });
  await expect(box).toBeVisible();
  await box.click();
  await expect(page).toHaveURL(/\/pishpirik\/rules$/);
  await expect(page.getByRole('heading', { name: 'How to play Pishpirik' })).toBeVisible();
  await expect(page.getByTestId('scene-pishpirik')).toContainText('Pishpirik +10');
  await page.getByRole('button', { name: '‹ Pishpirik' }).click();
  await expect(page).toHaveURL(/\/pishpirik$/);
});

test("a browser's Back asks before it leaves the table", async ({ page }) => {
  await page.goto('/pishpirik');
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page).toHaveURL(/\/pishpirik\/play/);
  await page.goBack();
  await expect(page.getByText('Leave this game?')).toBeVisible();
  await expect(page).toHaveURL(/\/pishpirik\/play/);
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await expect(page).toHaveURL(/\/pishpirik$/);
});

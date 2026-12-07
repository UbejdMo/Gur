import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Pishpirik against bots, on the three screen sizes. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
}

test('the setup keeps every button on screen and starts a game', async ({ page }) => {
  await open(page, '/pishpirik');
  const start = page.getByRole('button', { name: 'Start the game' });
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Back to the games' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Switch to Shqip' })).toBeInViewport({ ratio: 1 });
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

/** Picks a card up with the mouse and lets it go at a point, in small steps like a hand would. */
/** Where the card lies once it has stopped moving: just after the deal the cards are still flying in from the deck. */
async function settled(card: ReturnType<Page['getByTestId']>) {
  let last = (await card.boundingBox())!;
  for (;;) {
    await card.page().waitForTimeout(150);
    const now = (await card.boundingBox())!;
    if (Math.abs(now.x - last.x) < 0.5 && Math.abs(now.y - last.y) < 0.5) return now;
    last = now;
  }
}

async function drag(page: Page, card: ReturnType<Page['getByTestId']>, to: { x: number; y: number }) {
  const box = await settled(card);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

test('a card dragged onto the table is played; let go off the table, it goes back to the hand', async ({ page }) => {
  // The bots take 10 seconds a turn: time to look before they answer.
  await open(page, '/pishpirik/play?mode=1v1&seconds=10&timer=0');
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

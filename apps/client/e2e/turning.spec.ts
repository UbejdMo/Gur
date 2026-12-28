import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { drag, test } from './helpers';

/** The phone turned on its side, or back up, at any moment: nothing is lost, and the game goes on. */
test.skip(() => test.info().project.name === 'desktop', 'a computer is not turned');

const turn = async (page: Page) => {
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
  await page.waitForTimeout(150);
};
const onScreen = async (page: Page, testId: string) => {
  for (const one of await page.getByTestId(testId).all()) await expect(one).toBeInViewport({ ratio: 0.9 });
};

test('in the middle of dragging a tile, and with the question whether to leave on the screen', async ({ page }) => {
  await page.goto('/play?aceHigh=0&seconds=1');
  const status = page.getByTestId('status');
  await expect(status.filter({ hasText: /^Your turn|^Drag a tile|^You can close/ })).toBeVisible({ timeout: 15_000 });
  const tiles = page.getByTestId('rack-tile');
  const before = await tiles.count();

  await tiles.first().hover();
  const tile = (await tiles.first().boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(tile.x + 60, tile.y + 20, { steps: 6 });
  await turn(page);
  await page.mouse.move(tile.x + 80, tile.y + 30, { steps: 3 });
  await page.mouse.up();
  // the tile is on the rack, wherever it was let go; and the whole rack is on the screen
  await expect(tiles).toHaveCount(before);
  await onScreen(page, 'rack-tile');
  // and a tile can be dragged as before
  const slot = page.getByTestId('rack-slot-empty').last();
  const name = (await slot.getAttribute('aria-label'))!;
  const to = (await slot.boundingBox())!;
  await drag(page, tiles.first(), { x: to.x + to.width / 2, y: to.y + to.height / 2 });
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(tiles).toHaveCount(before);

  await page.getByRole('button', { name: 'Leave the game' }).click();
  await turn(page);
  await expect(page.getByTestId('leave-confirm')).toBeVisible();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(tiles).toHaveCount(before);
  await onScreen(page, 'rack-tile');
});

test('with a card of Pishpirik picked: it is still picked, and is played', async ({ page }) => {
  await page.goto('/pishpirik/play?mode=1v1&seconds=10&timer=0&cut=0');
  await expect(page.getByTestId('status')).toContainText('Your turn', { timeout: 15_000 });
  const cards = page.getByTestId('hand-card');
  await expect(cards).toHaveCount(4);
  await cards.nth(1).click();
  await expect(page.getByTestId('status')).toContainText('again');
  await turn(page);
  await onScreen(page, 'hand-card');
  await expect(page.getByTestId('status')).toContainText('again');
  await cards.nth(1).click();
  await expect(cards).toHaveCount(3);
});

test('while typing: the names, the codes, the options and a message half written stay', async ({ page }) => {
  await page.goto('/friends');
  await page.getByLabel('Your name').fill('Ana');
  await page.getByRole('button', { name: 'Join a lobby' }).click();
  await page.getByLabel('Lobby code').fill('abc');
  await turn(page);
  await expect(page.getByLabel('Your name')).toHaveValue('Ana');
  await expect(page.getByLabel('Lobby code')).toHaveValue('ABC');

  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play online' }).click();
  await page.getByLabel('Your name').fill('Ben');
  await page.getByRole('radio', { name: '3 rounds' }).click();
  await turn(page);
  await expect(page.getByLabel('Your name')).toHaveValue('Ben');
  await expect(page.getByRole('radio', { name: '3 rounds' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Find players' })).toBeInViewport({ ratio: 1 });

  // at a table, with the chat open
  await page.goto('/friends');
  await page.getByLabel('Your name').fill('Ana');
  await page.getByRole('button', { name: 'Create a lobby' }).click();
  await page.getByRole('switch', { name: 'Fill empty seats with bots' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.getByTestId('rack-tile').first()).toBeVisible();
  await page.getByTestId('table-chat-button').click();
  const box = page.getByLabel('Message to the table');
  await box.fill('One moment, I am turning the phone');
  await turn(page);
  await expect(page.getByTestId('table-chat')).toBeVisible();
  await expect(box).toHaveValue('One moment, I am turning the phone');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('chat-mine')).toContainText('I am turning the phone');
  await expect(box).toHaveValue('');
});

test('on the results of a round: they stay, and the moment of the close is not shown all over again', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.install();
  await page.goto('/play?aceHigh=0&seconds=1&bots=fast');
  const results = page.getByTestId('results');
  const status = page.getByTestId('status');
  const yours = status.filter({ hasText: /^Your turn/ });
  const throwing = status.filter({ hasText: /^(Drag a tile|You can close)/ });
  const next = yours.or(throwing).or(results);
  for (;;) {
    for (let steps = 0; steps < 200 && !(await next.first().isVisible()); steps += 1) await page.clock.runFor(250);
    if (await results.isVisible()) break;
    // (its first tile: when few are left, the indicator lies in the middle of what is left)
    if (await yours.isVisible()) await page.getByTestId('draw-middle').click({ position: { x: 14, y: 24 } });
    await expect(page.getByTestId('rack-tile')).toHaveCount(15);
    await page.getByTestId('rack-tile').last().click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(throwing).toHaveCount(0);
  }
  await turn(page);
  await expect(page.getByTestId('close-moment')).toHaveCount(0);
  await expect(results).toBeVisible();
  await page.clock.runFor(500);
  await expect(page.getByTestId('results-primary')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('results-primary').click();
  await expect(results).toHaveCount(0);
  await onScreen(page, 'rack-tile');
});

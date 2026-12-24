import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { longBuzzes, test, watchVibration } from './helpers';

// The web build is a single-page app: open it from the home page, the way players arrive.
// The tests let the bots take 1 second a turn, the shortest there is.
async function startGame(page: Page) {
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('radio', { name: '1 second' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page).toHaveURL(/seconds=1/);
}

/** Plays your discard and waits for the bots, until it is your turn to draw. Returns false if the round ended. */
async function nextDraw(page: Page): Promise<boolean> {
  const tile = page.getByTestId('rack-tile').first();
  const box = (await tile.boundingBox())!;
  await drag(page, tile, { x: box.x + box.width / 2, y: box.y - 160 });
  const status = page.getByTestId('status');
  const results = page.getByTestId('results');
  await expect(status.filter({ hasText: /^Your turn/ }).or(results)).toBeVisible({ timeout: 15_000 });
  return !(await results.isVisible());
}

/** Waits until it is your turn to discard (drawing from the middle if needed). Returns false if a bot closed first. */
async function readyToDiscard(page: Page): Promise<boolean> {
  const status = page.getByTestId('status');
  const results = page.getByTestId('results');
  await expect(status.filter({ hasText: /^Your turn|^Drag a tile|^You can close/ }).or(results)).toBeVisible({
    timeout: 15_000,
  });
  if (await results.isVisible()) return false;
  if ((await status.textContent())?.startsWith('Your turn')) await page.getByTestId('draw-middle').click();
  await expect(page.getByTestId('rack-tile')).toHaveCount(15);
  return true;
}

/** Drags with the mouse in small steps, like a person would. */
/** Waits until the rack has stopped fitting its slots to the screen (after the deal, or a resize). */
async function rackSettled(page: Page) {
  const slots = page.getByTestId('rack-row').first();
  let last = '';
  await expect
    .poll(
      async () => {
        const box = await slots.boundingBox();
        const count = await page.getByTestId(/^rack-slot/).count();
        const now = box ? `${count}:${Math.round(box.x)}:${Math.round(box.width)}` : '';
        const same = now !== '' && now === last;
        last = now;
        return same;
      },
      { timeout: 5000, intervals: [200] },
    )
    .toBe(true);
}

async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

test('the tiles are as big as the screen allows, and the middle is clear of the rack', async ({ page }, testInfo) => {
  await startGame(page);
  await rackSettled(page);
  const tile = (await page.getByTestId('rack-tile').first().boundingBox())!;
  const rack = (await page.getByTestId('rack').boundingBox())!;
  const middle = (await page.getByTestId('middle').boundingBox())!;
  // Many players are older, and the game is played by the colours, so the tiles come first; but there must
  // be room to spread them too: twelve slots a row, on an upright phone just as many as fit.
  const least = { desktop: 50, phone: 30, 'phone-sideways': 36 }[testInfo.project.name]!;
  expect(tile.width).toBeGreaterThanOrEqual(least);
  const slots = (await page.getByTestId('rack-tile').count()) + (await page.getByLabel(/^Empty slot/).count());
  expect(slots / 2).toBeGreaterThanOrEqual(12);
  // A tile thrown up off the rack is a discard: the middle, where it would close, is not just above it.
  expect(rack.y - (middle.y + middle.height)).toBeGreaterThanOrEqual(30);
});

test('home starts a game against bots, with the options asked first; the game can be left', async ({
  page,
}, testInfo) => {
  await page.goto('/gur');
  await expect(page.getByRole('heading', { name: 'Gur' })).toBeVisible();
  // the three ways to play fit on the first screen without scrolling
  for (const name of ['Play against bots', 'Play with friends', 'Play online']) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  await testInfo.attach('home', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await expect(page.getByRole('radio', { name: '5 seconds' })).toBeChecked();
  await page.getByRole('switch', { name: 'Allow 12-13-1' }).click();
  await page.getByRole('radio', { name: '3 seconds' }).click();
  await testInfo.attach('bots-options', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page).toHaveURL(/\/play\?aceHigh=0&seconds=3/);
  await expect(page.getByTestId('seat')).toHaveCount(3);
  await expect(page.getByTestId('rack-row')).toHaveCount(2);

  // leaving asks first
  await page.getByRole('button', { name: 'Leave the game' }).click();
  await expect(page.getByTestId('leave-confirm')).toBeVisible();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(page.getByTestId('leave-confirm')).toHaveCount(0);
  await page.getByRole('button', { name: 'Leave the game' }).click();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gur' })).toBeVisible();

  // the options are remembered
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await expect(page.getByRole('radio', { name: '3 seconds' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Allow 12-13-1' })).not.toBeChecked();
});

test('can be added to a home screen, where it opens full screen', async ({ page, request }) => {
  await page.goto('/gur');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = (await (await request.get(new URL(href!, page.url()).toString())).json()) as {
    display: string;
    icons: { src: string }[];
  };
  expect(manifest.display).toBe('fullscreen');
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, new URL(href!, page.url())).toString())).ok()).toBe(true);
  }
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
});

test('offers full screen where the browser can do it', async ({ page }) => {
  await page.goto('/gur');
  const supported = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!supported, 'this browser cannot go full screen');
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeVisible();
  await page.getByRole('button', { name: 'Play against bots' }).click();
  const view = page.viewportSize()!;
  // on the sideways table it sits in the corner of the felt
  test.skip(view.width < view.height, 'only the sideways table has the corner button');
  // (the home screen stays underneath, hidden, with a button of its own)
  await expect(page.getByTestId('fullscreen').filter({ visible: true })).toHaveCount(1);
});

test('the table fits the screen: nothing is cut off and nothing scrolls', async ({ page }) => {
  await startGame(page);
  const view = page.viewportSize()!;
  const size = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  expect(size.width).toBeLessThanOrEqual(view.width);
  expect(size.height).toBeLessThanOrEqual(view.height);
  for (const id of ['felt', 'rack', 'seat-you', 'status', 'joker-tile']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.y, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(view.width);
    expect(box.y + box.height, id).toBeLessThanOrEqual(view.height);
  }
  // every player's row of tiles lies inside the felt
  const felt = (await page.getByTestId('felt').boundingBox())!;
  for (const row of await page.getByTestId('discards').all()) {
    const box = (await row.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(felt.x);
    expect(box.y).toBeGreaterThanOrEqual(felt.y);
    expect(box.x + box.width).toBeLessThanOrEqual(felt.x + felt.width);
    expect(box.y + box.height).toBeLessThanOrEqual(felt.y + felt.height);
  }
});

test('the whole rack is usable: slots reach from one end to the other', async ({ page }) => {
  await startGame(page);
  const slots = page
    .getByTestId('rack-row')
    .first()
    .locator('[data-testid="rack-tile"], [data-testid="rack-slot-empty"]');
  // Just after the deal the rack may still be fitting its slots to the screen: measure once it has.
  const gaps = async () => {
    const rack = (await page.getByTestId('rack').boundingBox())!;
    const first = (await slots.first().boundingBox())!;
    const lastSlot = (await slots.last().boundingBox())!;
    return Math.max(first.x - rack.x, rack.x + rack.width - (lastSlot.x + lastSlot.width)) / first.width;
  };
  await expect.poll(gaps, { timeout: 5000 }).toBeLessThan(1);
});

test('a full turn: drag a tile up to discard it, the bots play, and it is your turn again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');

  const tile = page.getByTestId('rack-tile').first();
  const box = (await tile.boundingBox())!;
  await drag(page, tile, { x: box.x + box.width / 2, y: box.y - 160 });
  await expect(page.getByTestId('rack-tile')).toHaveCount(14);
  await expect(page.getByTestId('last-discard')).toBeVisible();

  const status = page.getByTestId('status');
  await expect(status.filter({ hasText: /^Your turn/ }).or(page.getByTestId('results'))).toBeVisible({
    timeout: 15_000,
  });
  expect(errors).toEqual([]);
});

test('your turn buzzes the phone once, for half a second; the switch beside the leave button stops it', async ({
  page,
}) => {
  await watchVibration(page);
  await startGame(page);
  const status = page.getByTestId('status');
  await expect(status.filter({ hasText: /^Your turn|^Drag a tile|^You can close/ })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => longBuzzes(page)).toBe(1);
  const phone = page.getByRole('switch', { name: 'Vibrate when your turn comes' });
  await phone.click();
  await expect(phone).toHaveAttribute('aria-checked', 'false');
  // A whole turn of the bots, and yours comes again: the phone stays still.
  if (await readyToDiscard(page)) await nextDraw(page);
  expect(await longBuzzes(page)).toBe(1);
});

test('drag a tile into an empty slot', async ({ page }) => {
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');

  // The first tile sits in slot 1; drag it into the last empty slot, once the rack has its final size.
  await rackSettled(page);
  const tile = page.getByTestId('rack-tile').first();
  const target = page.getByTestId('rack-slot-empty').last();
  const targetName = (await target.getAttribute('aria-label'))!;
  const slot = (await target.boundingBox())!;
  await drag(page, tile, { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 });

  // Slot 1 is now empty and the target slot is filled. (Tile names can repeat, so check the slots.)
  await expect(page.getByRole('button', { name: 'Empty slot 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: targetName, exact: true })).toHaveCount(0);
  await expect(page.getByTestId('rack-tile')).toHaveCount(15);
});

test('a tile dropped on another slides in beside it', async ({ page }) => {
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');

  // The top row starts with seven tiles side by side. Drop the last tile of the bottom row on
  // the left half of the second tile: it lands between the first two, and nothing is swapped away.
  const top = page.getByTestId('rack-row').nth(0).getByTestId('rack-tile');
  const bottom = page.getByTestId('rack-row').nth(1).getByTestId('rack-tile');
  const label = async (tile: Locator) => (await tile.getAttribute('aria-label'))!;
  const [first, second, moved] = [await label(top.nth(0)), await label(top.nth(1)), await label(bottom.nth(6))];
  const topCount = await top.count();
  const target = (await top.nth(1).boundingBox())!;
  await drag(page, bottom.nth(6), { x: target.x + target.width * 0.25, y: target.y + target.height / 2 });

  await expect(top).toHaveCount(topCount + 1);
  await expect(top.nth(0)).toHaveAttribute('aria-label', first);
  await expect(top.nth(1)).toHaveAttribute('aria-label', moved);
  await expect(top.nth(2)).toHaveAttribute('aria-label', second);
  await expect(bottom).toHaveCount(6);

  // Reorder inside the group: the first tile dropped on the right half of the third goes after it,
  // and letting go doesn't leave the tile selected.
  const third = (await top.nth(2).boundingBox())!;
  await drag(page, top.nth(0), { x: third.x + third.width * 0.75, y: third.y + third.height / 2 });
  await expect(top.nth(0)).toHaveAttribute('aria-label', moved);
  await expect(top.nth(1)).toHaveAttribute('aria-label', second);
  await expect(top.nth(2)).toHaveAttribute('aria-label', first);
  await expect(page.locator('[data-testid="rack-tile"][aria-selected="true"]')).toHaveCount(0);
});

test('discards stay on the table, and the last one can be dragged onto the rack', async ({ page }) => {
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');
  test.skip(!(await nextDraw(page)), 'the round ended before your second turn');

  // In front of every player lie the tiles left for them. The tile you discarded lies in front
  // of Bot 1 (unless Bot 1 picked it up), and the one you may take lies in front of you.
  await expect(page.getByTestId('discards')).toHaveCount(4);
  expect(await page.getByLabel('Tiles left for Bot 1').getByRole('img').count()).toBeLessThanOrEqual(1);
  await expect(page.getByLabel('Tiles left for you').getByTestId('last-discard')).toHaveCount(1);

  // Drag the newest one into the last empty slot of the rack.
  const last = page.getByTestId('last-discard');
  const name = (await last.getAttribute('aria-label'))!;
  const target = page.getByTestId('rack-slot-empty').last();
  const targetName = (await target.getAttribute('aria-label'))!;
  const slot = (await target.boundingBox())!;
  await drag(page, last, { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 });

  await expect(page.getByTestId('rack-tile')).toHaveCount(15);
  await expect(page.getByRole('button', { name: targetName, exact: true })).toHaveCount(0);
  await expect(page.getByTestId('rack-row').nth(1).getByTestId('rack-tile').last()).toHaveAttribute('aria-label', name);
  await expect(page.getByTestId('last-discard')).toHaveCount(0);
});

test('the indicator is not the middle: tapping it never draws a tile', async ({ page }) => {
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');
  test.skip(!(await nextDraw(page)), 'the round ended before your second turn');

  const count = await page.getByTestId('middle-count').textContent();
  await page.getByTestId('indicator').click();
  // It can only be taken when it completes your hand. Either way nothing comes off the middle.
  const refused = page.getByTestId('message').filter({ hasText: /only take the indicator when it lets you close/ });
  await expect(refused.or(page.getByTestId('indicator-taken'))).toBeVisible();
  await expect(page.getByTestId('middle-count')).toHaveText(count!);
  await expect(page.getByTestId('rack-tile')).toHaveCount((await refused.isVisible()) ? 14 : 15);
});

test('tap a tile, then the Discard button', async ({ page }) => {
  await startGame(page);
  test.skip(!(await readyToDiscard(page)), 'a bot closed before your first turn');

  await page.getByTestId('rack-tile').nth(3).click();
  await expect(page.getByTestId('rack-tile').nth(3)).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByTestId('rack-tile')).toHaveCount(14);
});

test("a browser's Back asks before it leaves a game, and the game goes on if you stay", async ({ page }) => {
  await startGame(page);
  await rackSettled(page);
  const rack = () => page.getByTestId('rack-tile').allTextContents();
  const dealt = await rack();
  // On a phone this is a finger coming in from the edge of the screen, as when a tile is dragged from there.
  await page.goBack();
  const ask = page.getByTestId('leave-confirm');
  await expect(ask).toContainText('Leave the game?');
  await expect(page).toHaveURL(/\/play/);
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(ask).toHaveCount(0);
  expect(await rack()).toEqual(dealt);
  // twice in a row: asked again, and going back once more takes the question away
  await page.goBack();
  await expect(ask).toBeVisible();
  await page.goBack();
  await expect(ask).toHaveCount(0);
  await expect(page).toHaveURL(/\/play/);
  // and Leave leaves
  await page.goBack();
  await ask.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gur' })).toBeVisible();
  await expect(page).toHaveURL(/\/gur$/);
});

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { test } from './helpers';

// The guided first game of Gur (src/app/gur-learn.tsx): offered the first time Gur's first screen
// opens, played with a coach at the top of the table, and skippable at any time.

/** Drags with the mouse in small steps, like a person would (as in e2e/play.spec.ts). */
async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

/** The coach never hides what its step asks for: the middle, the tiles in front of you, and your rack. */
async function clearOfTable(page: Page) {
  const coach = (await page.getByTestId('coach').boundingBox())!;
  const mine = page.getByTestId('discards').last();
  for (const part of [page.getByTestId('middle'), mine, page.getByTestId('rack')]) {
    const box = (await part.boundingBox())!;
    const across = Math.min(coach.x + coach.width, box.x + box.width) - Math.max(coach.x, box.x);
    const down = Math.min(coach.y + coach.height, box.y + box.height) - Math.max(coach.y, box.y);
    expect(across <= 1 || down <= 1, `the coach lies over ${await part.getAttribute('data-testid')}`).toBe(true);
  }
}

test('a newcomer is offered the guided game; Skip puts the offer away for good', async ({ browser }, info) => {
  const context = await browser.newContext({ ...info.project.use, storageState: undefined });
  const page = await context.newPage();
  await page.goto('/gur');
  await expect(page.getByTestId('guided-offer')).toContainText('New to Gur?');
  await page.getByRole('button', { name: 'Skip the guided game' }).click();
  await expect(page.getByTestId('guided-offer')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await expect(page.getByTestId('guided-offer')).toHaveCount(0);
  await context.close();
});

test('the guided game: the coach leads from the first words to closing the round', async ({ browser }, info) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ ...info.project.use, storageState: undefined });
  const page = await context.newPage();
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Start the guided game' }).click();
  await expect(page).toHaveURL(/\/gur-learn$/);
  const coach = page.getByTestId('coach');
  await expect(coach).toContainText('1 of 8');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(coach).toContainText('drag the blue 1 up off your rack');
  await clearOfTable(page);

  const tile = (name: string) => page.locator(`[data-testid="rack-tile"][aria-label="${name}"]`);
  // Thrown away: let go above the rack at its right end, well away from the middle.
  const upOff = async (name: string) => {
    const rack = (await page.getByTestId('rack').boundingBox())!;
    await drag(page, tile(name), { x: rack.x + rack.width - 12, y: rack.y - 60 });
  };
  // Laid on the middle: that is how a close is made.
  const onMiddle = async (name: string) => {
    const middle = (await page.getByTestId('middle').boundingBox())!;
    await drag(page, tile(name), { x: middle.x + middle.width / 2, y: middle.y + middle.height / 2 });
  };

  // a tile in a group is kept, with the reason
  await upOff('red 11');
  await expect(page.getByTestId('coach-note')).toContainText('Keep that tile');
  await expect(page.getByTestId('rack-tile')).toHaveCount(15);

  await upOff('blue 1');
  await expect(page.getByTestId('rack-tile')).toHaveCount(14);
  await expect(coach).toContainText('draw a tile from the middle', { timeout: 10_000 });
  await clearOfTable(page);
  await page.getByTestId('draw-middle').click();
  await expect(coach).toContainText('You drew the blue 8');

  // the blue 8 dropped on the right half of the blue 7 goes after it; then close with the black 2
  const seven = (await tile('blue 7').boundingBox())!;
  await drag(page, tile('blue 8'), { x: seven.x + seven.width * 0.75, y: seven.y + seven.height / 2 });
  await expect(coach).toContainText('you can close');
  await clearOfTable(page);
  await expect(page.getByTestId('close-here')).toBeVisible();
  // thrown anywhere but the middle it would only be discarded: the coach says where it goes
  await upOff('black 2');
  await expect(page.getByTestId('coach-note')).toContainText('To close, put the black 2 on the middle');
  await expect(page.getByTestId('rack-tile')).toHaveCount(15);
  await onMiddle('black 2');
  await expect(page.getByTestId('results-note')).toContainText('Now you know how to play!');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page).toHaveURL(/\/gur$/);
  await expect(page.getByTestId('guided-offer')).toHaveCount(0);
  await context.close();
});

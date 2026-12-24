import { expect } from '@playwright/test';
import { test } from './helpers';

// Pishpirik's guided first game (src/app/pishpirik/learn.tsx): offered the first time its first
// screen opens, one deal against one bot with a coach over the table.

test('the guided game: a take, a pishpirik, a card left, the jack, then back to Pishpirik', async ({
  browser,
}, info) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ ...info.project.use, storageState: undefined });
  const page = await context.newPage();
  await page.goto('/pishpirik');
  await expect(page.getByTestId('guided-offer')).toContainText('New to Pishpirik?');
  await page.getByRole('button', { name: 'Start the guided game' }).click();
  await expect(page).toHaveURL(/\/pishpirik\/learn$/);

  const coach = page.getByTestId('coach');
  await expect(coach).toContainText('1 of 10');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(coach).toContainText('Your 7 matches the 7');

  /** Plays a card from your hand: a first tap picks it, a second plays it. */
  const playCard = async (name: string) => {
    const card = page.getByRole('button', { name, exact: true });
    await card.click();
    await card.click();
  };
  await playCard('7 of clubs');
  await expect(coach).toContainText('you have a 9: take it', { timeout: 10_000 });
  await playCard('9 of spades');
  await expect(coach).toContainText('play your 5', { timeout: 10_000 });
  await playCard('5 of diamonds');
  await expect(coach).toContainText('play your jack!', { timeout: 10_000 });
  await playCard('jack of diamonds');
  await expect(coach).toContainText('That is Pishpirik!');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page).toHaveURL(/\/pishpirik$/);
  await expect(page.getByTestId('guided-offer')).toHaveCount(0);
  await context.close();
});

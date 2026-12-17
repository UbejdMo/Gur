import { expect, test } from '@playwright/test';
import { ACCOUNTS_KEY, ACCOUNTS_PORT } from '../playwright.config';
import { becomeFriends, signedIn } from './helpers';

// The leaderboards, from the one Rankings button under both games on Gurik's first page (supabase/migrations/0011_leaderboards.sql;
// the stand-in gives "Taken" 3 Gur wins and 1 Pishpirik win).

test('one Rankings button for both games; the game is chosen there; the friends board asks to sign in', async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext(testInfo.project.use);
  await context.addInitScript((accounts) => Object.assign(window, { __GUR_ACCOUNTS__: accounts }), {
    url: `http://localhost:${ACCOUNTS_PORT}`,
    key: ACCOUNTS_KEY,
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Rankings' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Rankings' }).click();
  await expect(page).toHaveURL(/\/rankings$/);
  await expect(page.getByRole('heading', { name: 'Rankings' })).toBeVisible();
  // the first game, Pishpirik, until another is chosen
  await expect(page.getByRole('tab', { name: 'Pishpirik' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: '1. Taken, 1 win' })).toBeVisible();
  await page.getByRole('tab', { name: 'Gur' }).click();
  await expect(page).toHaveURL(/game=gur/);
  await expect(page.getByRole('button', { name: '1. Taken, 3 wins' })).toBeVisible();
  await page.getByRole('tab', { name: 'All time' }).click();
  await expect(page.getByRole('button', { name: '1. Taken, 3 wins' })).toBeVisible();
  await page.getByRole('tab', { name: 'Friends' }).click();
  await expect(page.getByText('Sign in to see how you rank among your friends.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await expect(page.getByRole('button', { name: 'Rankings' })).toBeVisible();
  // next time, the game looked at last
  await page.getByRole('button', { name: 'Rankings' }).click();
  await expect(page.getByRole('tab', { name: 'Gur' })).toHaveAttribute('aria-selected', 'true');
  await context.close();
});

test('signed in, the friends board shows you and your friends, and a tap opens their stats', async ({
  browser,
}, testInfo) => {
  const ana = await signedIn(browser, testInfo.project.use);
  const ben = await signedIn(browser, testInfo.project.use);
  await becomeFriends(ana, ben);
  await ana.page.goto('/rankings?game=pishpirik');
  await ana.page.getByRole('tab', { name: 'Friends' }).click();
  await expect(ana.page.getByRole('button', { name: `1. ${ana.name} (you), 0 wins` })).toBeVisible();
  const friend = ana.page.getByRole('button', { name: `1. ${ben.name}, 0 wins` });
  await expect(friend).toBeVisible();
  await friend.click();
  await expect(ana.page.getByTestId('player-card')).toContainText(ben.name);
});

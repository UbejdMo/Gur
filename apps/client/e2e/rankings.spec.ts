import { expect, test } from '@playwright/test';
import { ACCOUNTS_KEY, ACCOUNTS_PORT } from '../playwright.config';
import { becomeFriends, signedIn } from './helpers';

// The leaderboards, under each game's door on Gurik's first page (supabase/migrations/0011_leaderboards.sql;
// the stand-in gives "Taken" 3 Gur wins and 1 Pishpirik win).

test('each game has its rankings under its door; the friends board asks to sign in', async ({ browser }, testInfo) => {
  const context = await browser.newContext(testInfo.project.use);
  await context.addInitScript((accounts) => Object.assign(window, { __GUR_ACCOUNTS__: accounts }), {
    url: `http://localhost:${ACCOUNTS_PORT}`,
    key: ACCOUNTS_KEY,
  });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Gur rankings' }).click();
  await expect(page).toHaveURL(/\/rankings\?game=gur$/);
  await expect(page.getByRole('heading', { name: 'Rankings' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Gur' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'This week' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: '1. Taken, 3 wins' })).toBeVisible();
  await page.getByRole('tab', { name: 'All time' }).click();
  await expect(page.getByRole('button', { name: '1. Taken, 3 wins' })).toBeVisible();
  await page.getByRole('tab', { name: 'Pishpirik' }).click();
  await expect(page).toHaveURL(/game=pishpirik/);
  await expect(page.getByRole('button', { name: '1. Taken, 1 win' })).toBeVisible();
  await page.getByRole('tab', { name: 'Friends' }).click();
  await expect(page.getByText('Sign in to see how you rank among your friends.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await expect(page.getByRole('button', { name: 'Pishpirik rankings' })).toBeVisible();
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

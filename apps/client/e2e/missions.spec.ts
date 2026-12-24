import { expect } from '@playwright/test';
import { signedIn, test } from './helpers';

// The missions page (supabase/migrations/0012_missions.sql), opened by the coins in the top bar.
// The stand-in gives every new player 20,000 coins, today's bonus (+10) and three missions.

test('the coins open the missions: the daily bonus is claimed there, the missions and the ads wait', async ({
  browser,
}, info) => {
  const { page } = await signedIn(browser, info.project.use);
  await page.goto('/');
  // something waits: a dot on the coins
  await expect(page.getByTestId('coins-waiting')).toBeVisible();
  await page.getByRole('button', { name: /20,000 coins\. Missions, 1 to claim/ }).click();
  await expect(page).toHaveURL(/\/missions$/);
  await expect(page.getByRole('heading', { name: 'Missions' })).toBeVisible();
  await expect(page.getByTestId('daily-bonus')).toContainText('Day 1 of 7');
  await page.getByRole('button', { name: 'Claim 10 coins: Daily bonus' }).click();
  await expect(page.getByTestId('daily-bonus')).toContainText('Claimed');
  await expect(page.getByTestId('missions-coins')).toContainText('20,010 coins');
  await expect(page.getByTestId('mission-bots3')).toContainText('Finish 3 games against the bots');
  await expect(page.getByTestId('mission-bots3')).toContainText('0 of 3');
  await expect(page.getByTestId('ads')).toContainText('Coming soon');
  // nothing waits now
  await page.goto('/');
  await expect(page.getByTestId('coins')).toContainText('20,010');
  await expect(page.getByTestId('coins-waiting')).toHaveCount(0);
});

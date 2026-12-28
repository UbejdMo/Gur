import { expect } from '@playwright/test';
import { signedIn, test } from './helpers';

/**
 * The shop, at every size. The browser tests play as guests: they can look at every design, kind
 * by kind, with its price, and are asked to sign in to buy. Buying and using designs is tested with
 * a stand-in account in the app's own tests (shop-test, account-test); the database's rules in
 * apps/server/test/migrations-sql.test.ts.
 */

test('the shop opens from the first page; a guest looks at every kind of item', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('game-shop').click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(page.getByText(/Sign in with Google to earn coins/)).toBeVisible();

  // sets first: four for coins, six premium, and all of them together
  const coinSet = page.getByTestId('shop-item-set:emeraldFelt');
  await expect(coinSet).toContainText('16,000');
  await expect(page.getByTestId('shop-item-set:kosovoDiamond')).toContainText('€9.99');
  await expect(page.getByTestId('shop-item-set:allPremium')).toContainText('€39.99');

  for (const [tab, item, price] of [
    ['cards', 'cards:emeraldFelt', '4,000'],
    ['tiles', 'tiles:arcticBlue', '4,000'],
    ['table', 'table:walnutPlus', '5,000'],
    ['rack', 'rack:sunsetCoral', '3,000'],
    ['frame', 'frame:emeraldFelt', '3,000'],
    ['chat', 'chat:arcticBlue', '2,000'],
    ['avatar', 'avatar:jokerSmile', '1,500'],
  ] as const) {
    await page.getByTestId(`shop-tab-${tab}`).click();
    const shown = page.getByTestId(`shop-item-${item}`);
    await shown.scrollIntoViewIfNeeded();
    await expect(shown).toContainText(price);
    await expect(shown).toBeInViewport({ ratio: 0.95 });
  }
  // premium items can be looked at; buying them comes later
  await page.getByTestId('shop-tab-cards').click();
  await expect(page.getByTestId('shop-item-cards:infernoOnyx')).toContainText('Coming soon');
  // a design up close, laid out as on its board: back and court cards (its pictures), number cards,
  // tiles, frame, chat bubble, the table with its emblem and the rack with the same marked in it
  await page.getByRole('button', { name: 'See Kosovo Diamond up close' }).click();
  const showcase = page.getByTestId('showcase-kosovoDiamond');
  await expect(showcase).toBeVisible();
  await expect(showcase.getByTestId('back-kosovoDiamond')).toBeVisible();
  await expect(showcase.getByTestId('court-picture')).toHaveCount(3);
  await expect(showcase.getByTestId('showcase-pips')).toBeVisible();
  await expect(showcase.getByTestId('frame-kosovoDiamond')).toBeVisible();
  await expect(showcase.getByTestId('speech-kosovoDiamond').first()).toBeVisible();
  await expect(showcase.getByTestId('table-emblem')).toBeAttached();
  await expect(showcase.getByTestId('rack-mark')).toBeAttached();
  await expect(showcase.getByTestId('rack-sides')).toBeAttached();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(showcase).toBeHidden();
  // the old designs screen leads here
  await page.goto('/themes?game=gur');
  await expect(page).toHaveURL(/\/shop$/);
});

test('in Albanian too', async ({ page }) => {
  await page.goto('/shop');
  await page.getByTestId('language-switch').click();
  await expect(page.getByRole('heading', { name: 'Dyqani' })).toBeVisible();
  await expect(page.getByTestId('shop-item-set:kosovoDiamond')).toContainText('9,99 €');
  await page.getByTestId('shop-tab-avatar').click();
  await expect(page.getByTestId('shop-item-avatar:queenOfHearts')).toContainText('Mbretëresha kupë');
});

test('a signed-in player buys a whole design with coins, and their tables are in it', async ({ browser }, info) => {
  test.setTimeout(60_000); // signs in, buys, then opens a game of each
  const { page } = await signedIn(browser, info.project.use);
  // the stand-in gives every new player 20,000 coins; they show in the top bar of the first page
  await page.goto('/');
  await expect(page.getByTestId('coins')).toContainText('20,000');
  // the coins open the missions, and the shop is one tap from there
  await page.getByTestId('coins').click();
  await expect(page).toHaveURL(/\/missions$/);
  await page.getByRole('button', { name: 'Open the shop ›' }).click();
  await expect(page).toHaveURL(/\/shop$/);
  // so many coins do not go at one tap: it asks, and a double tap on yes is one purchase
  await page.getByRole('button', { name: 'Buy for 16,000 coins: Emerald Felt' }).dblclick();
  await expect(page.getByTestId('buy-confirm')).toContainText(
    'Buy it for 16,000 coins? You have 4,000 coins left after that.',
  );
  await info.attach('buying', { body: await page.screenshot(), contentType: 'image/png' });
  await expect(page.getByTestId('shop-coins')).toContainText('20,000 coins');
  const purchases: string[] = [];
  page.on('request', (request) => request.url().includes('buy_with_coins') && purchases.push(request.url()));
  await page.getByTestId('buy-yes').dblclick();
  await expect(page.getByTestId('shop-notice')).toHaveText('Emerald Felt is yours, and in use now.');
  expect(purchases).toHaveLength(1);
  await expect(page.getByTestId('shop-coins')).toContainText('4,000 coins');
  await expect(page.getByTestId('shop-item-set:emeraldFelt')).toContainText('In use');
  await page.getByTestId('shop-owned').click();
  await page.getByTestId('shop-tab-table').click();
  await expect(page.getByTestId('shop-item-table:emeraldFelt')).toContainText('In use');
  await expect(page.getByTestId('shop-item-table:classic')).toBeVisible();

  // Gur against bots: your felt, your rack
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('radio', { name: '1 second' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.getByTestId('felt-dress')).toBeVisible();
  await expect(page.getByTestId('seat-you').getByTestId('frame-emeraldFelt')).toBeVisible(); // your seat's frame
  await page.screenshot({ path: info.outputPath('gur-emerald.png') });

  // Pishpirik against bots too
  await page.goto('/pishpirik/bots');
  await page.getByRole('radio', { name: '1 second' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.getByTestId('hand-card')).toHaveCount(4, { timeout: 10_000 });
  await expect(page.getByTestId('felt-dress')).toBeVisible();
  await page.screenshot({ path: info.outputPath('pishpirik-emerald.png') });
});

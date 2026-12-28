import { expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { becomeFriends, signedIn, test } from './helpers';

/**
 * The page closed, left or cut off while something is being saved: it is saved, or it is not, never by halves, and
 * nothing is paid twice. (The same will hold for real money: docs/payments.md.)
 */
const COINS = 'shop-coins';
const buy = (page: Page, what: string) => page.getByRole('button', { name: new RegExp(`^Buy for .*: ${what}$`) });

/** The service does what is asked, but the page never hears of it. `done()` waits until it is done there. */
async function answerLost(page: Page, call: string, then: (route: Route) => Promise<void>) {
  let done: () => void = () => {};
  const happened = new Promise<void>((resolve) => (done = resolve));
  await page.route(new RegExp(`/rest/v1/${call}(\\?|$)`), async (route) => {
    if (!['POST', 'PATCH'].includes(route.request().method())) return route.fallback();
    await route.fetch();
    done();
    await then(route);
  });
  return { done: () => happened };
}

test('closed right after buying: what was bought is there the next time, paid once', async ({ browser }, testInfo) => {
  const { page } = await signedIn(browser, testInfo.project.use);
  await page.goto('/shop');
  await expect(page.getByTestId(COINS)).toContainText('20,000');
  const bought = await answerLost(page, 'rpc/buy_with_coins', () => new Promise(() => {}));
  await buy(page, 'Emerald Felt').click();
  await page.getByTestId('buy-yes').click();
  await bought.done();
  await page.close();

  const again = await page.context().newPage();
  await again.goto('/shop');
  await expect(again.getByTestId(COINS)).toContainText('4,000');
  // it is theirs, to be put to use; it is not for sale any more
  await expect(buy(again, 'Emerald Felt')).toHaveCount(0);
  await again.getByRole('button', { name: 'Use: Emerald Felt' }).click();
  await expect(again.getByTestId('shop-item-set:emeraldFelt')).toContainText('In use');
  await again.reload();
  await expect(again.getByTestId('shop-item-set:emeraldFelt')).toContainText('In use');
});

test('the answer to a purchase gets lost: the shop looks for itself, and says it is bought', async ({
  browser,
}, testInfo) => {
  const { page } = await signedIn(browser, testInfo.project.use);
  await page.goto('/shop');
  await page.getByTestId('shop-tab-avatar').click();
  await answerLost(page, 'rpc/buy_with_coins', (route) => route.abort());
  await buy(page, 'Joker Smile').click();
  await page.getByTestId('buy-yes').click();
  await expect(page.getByTestId('shop-notice')).toHaveText('Joker Smile is yours, and in use now.');
  await expect(page.getByTestId(COINS)).toContainText('18,500');
});

test('Back in the middle of buying, and a set put to use while the page is closed', async ({ browser }, testInfo) => {
  const { page } = await signedIn(browser, testInfo.project.use);
  await page.goto('/gur');
  await page.goto('/shop');
  // asked "Buy it for...?", Back is no
  await buy(page, 'Arctic Blue').click();
  await expect(page.getByTestId('buy-confirm')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/gur$/);
  await page.goForward();
  await expect(page.getByTestId(COINS)).toContainText('20,000');
  await expect(page.getByTestId('buy-confirm')).toHaveCount(0);

  await buy(page, 'Arctic Blue').click();
  await page.getByTestId('buy-yes').click();
  await expect(page.getByTestId('shop-notice')).toHaveText('Arctic Blue is yours, and in use now.');
  await page.getByTestId('shop-owned').click();
  await page.getByTestId('shop-tab-tiles').click();
  await page.getByRole('button', { name: 'Use: Classic' }).click();
  await expect(page.getByTestId('shop-item-tiles:classic')).toContainText('In use');
  // the whole set again, and the page gone before anyone answers
  await page.getByTestId('shop-tab-sets').click();
  const used = await answerLost(page, 'rpc/use_set', () => new Promise(() => {}));
  await page.getByRole('button', { name: 'Use: Arctic Blue' }).click();
  await used.done();
  await page.close();
  const again = await page.context().newPage();
  await again.goto('/shop');
  await expect(again.getByTestId('shop-item-set:arcticBlue')).toContainText('In use');
});

test('a bonus, a name and a message whose answers get lost: done once, and shown as done', async ({
  browser,
}, testInfo) => {
  test.setTimeout(60_000);
  const { page, id } = await signedIn(browser, testInfo.project.use);
  const friend = await signedIn(browser, testInfo.project.use);
  await page.goto('/missions');
  await answerLost(page, 'rpc/claim_daily', (route) => route.abort());
  await page
    .getByRole('button', { name: /^Claim/ })
    .first()
    .click();
  await expect(page.getByTestId('missions-coins')).toHaveText(/20,010/);
  await expect(page.getByTestId('daily-bonus')).toContainText('Claimed');

  await page.goto('/gur');
  await answerLost(page, 'profiles', (route) => route.abort());
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByRole('button', { name: 'Change name' }).click();
  const name = `Lost_${Date.now() % 1_000_000}_${testInfo.workerIndex}`;
  await page.getByLabel('New name').fill(name);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('account-name')).toHaveText(name);
  await expect(page.getByTestId('account-error')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close profile' }).click();

  await becomeFriends({ page, name, id }, friend);
  await page.getByRole('button', { name: 'Friends', exact: true }).click();
  await page.getByRole('button', { name: `Message ${friend.name}` }).click();
  await answerLost(page, 'rpc/send_message', (route) => route.abort());
  await page.getByLabel(`Message to ${friend.name}`).fill('Only once, please');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByTestId('mine')).toHaveText(/Only once, please/);
  await expect(page.getByLabel(`Message to ${friend.name}`)).toHaveValue(''); // sent, not to be sent again
});

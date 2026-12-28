import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { test } from './helpers';

/** Signing in with Google, left halfway: Back from Google's page, "no" there, a tap too many, an old address. */
const signInButton = (page: Page) => page.getByTestId('top-bar').getByRole('button', { name: 'Sign in with Google' });

/** Google's own page, where the player still has to choose; `leads` is where it sends them, if anywhere. */
async function google(page: Page, leads?: (back: URL) => void) {
  const trips: string[] = [];
  await page.route('**/auth/v1/authorize**', async (route) => {
    trips.push(route.request().url());
    const back = new URL(new URL(route.request().url()).searchParams.get('redirect_to')!);
    leads?.(back);
    await route.fulfill({
      contentType: 'text/html',
      body: leads ? `<script>location.replace(${JSON.stringify(back.href)})</script>` : '<h1>Choose an account</h1>',
    });
  });
  return trips;
}

test('Back from the page of Google, without signing in: everything is as it was, and the button works again', async ({
  page,
}) => {
  await page.goto('/gur');
  const trips = await google(page);
  // a double tap is one trip
  await signInButton(page).dblclick();
  await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
  expect(trips).toHaveLength(1);

  await page.goBack();
  await expect(page.getByRole('button', { name: 'Play against bots' })).toBeVisible();
  await expect(page.getByTestId('account-error')).toHaveCount(0);
  await expect(page).toHaveURL(/\/gur$/);
  // still a guest, who can play
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await expect(page.getByRole('button', { name: 'Start the game' })).toBeVisible();
  await page.getByRole('button', { name: 'Close play against bots' }).click();

  // and signs in after all
  await page.unroute('**/auth/v1/authorize**');
  await signInButton(page).click();
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
  // Back now does not undo it
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
});

test('"No" at Google leaves nothing behind; an error there is said in words', async ({ page }) => {
  await page.goto('/gur');
  await google(page, (back) => {
    back.search = '?error=access_denied&error_code=access_denied&error_description=The+user+said+no';
    back.hash = '#error=access_denied&error_description=The+user+said+no';
  });
  await signInButton(page).click();
  await expect(page).toHaveURL(/\/gur$/);
  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByTestId('account-error')).toHaveCount(0);

  await page.unroute('**/auth/v1/authorize**');
  await google(page, (back) => {
    back.search = '?error=server_error&error_description=Database+error+saving+new+user';
  });
  await signInButton(page).click();
  await expect(page.getByTestId('account-error')).toHaveText('Signing in did not work. Please try again');
  await expect(page).toHaveURL(/\/gur$/);
  // it is not said again on the next visit
  await page.reload();
  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByTestId('account-error')).toHaveCount(0);
});

test('an address with an old code: whoever is signed in stays so, and nobody else gets in with it', async ({
  page,
}) => {
  const back = page.waitForRequest(/\/gur\?code=/);
  await page.goto('/gur');
  await signInButton(page).click();
  const used = (await back).url();
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
  await expect(page).toHaveURL(/\/gur$/);

  await page.goto(used);
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
  await expect(page).toHaveURL(/\/gur$/);
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(signInButton(page)).toBeVisible();
  // signing out is nothing that went wrong
  await expect(page.getByTestId('account-error')).toHaveCount(0);

  await page.goto(used);
  await expect(page.getByTestId('account-error')).toHaveText('Signing in did not work. Please try again');
  await expect(signInButton(page)).toBeVisible();
  await expect(page).toHaveURL(/\/gur$/);
});

test('without the internet the button says so, instead of leading to an error page of the browser', async ({
  page,
}) => {
  await page.goto('/gur');
  await expect(signInButton(page)).toBeVisible();
  await page.context().setOffline(true);
  await signInButton(page).click();
  await expect(page.getByTestId('account-error')).toHaveText('No internet. Check your Wi-Fi or mobile data.');
  await expect(page.getByTestId('no-connection')).toBeVisible();
  await expect(page).toHaveURL(/\/gur$/);
  // it is back: the line at the top goes by itself, and the button works
  await page.context().setOffline(false);
  await expect(page.getByTestId('no-connection')).toHaveCount(0);
  await signInButton(page).click();
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
});

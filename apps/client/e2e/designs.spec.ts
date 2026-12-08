import { expect, test } from '@playwright/test';

/**
 * The designs screen, at every size. Designs are chosen in the profile, so they come with an
 * account; the browser tests play as guests, who can look at every design (the preview is whole
 * on screen) and are asked to sign in to choose one. Choosing is tested with a stand-in account
 * in the app's own tests (designs-test, account-test).
 */

test("Gur's tile designs: a guest looks at each, and is asked to sign in to choose", async ({ page }) => {
  await page.goto('/themes?game=gur');
  await expect(page.getByRole('heading', { name: 'Tile designs' })).toBeVisible();
  await expect(page.getByTestId('design-sign-in')).toHaveText('Sign in to choose');
  await expect(page.getByText(/Guests play in Classic/)).toBeVisible();

  await page.getByRole('button', { name: 'Show Royal Gold' }).click();
  const preview = page.getByTestId('design-preview');
  await expect(preview.getByText('Royal Gold')).toBeVisible();
  // the preview's tiles are whole on screen once it is scrolled to
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.getByRole('img', { name: 'red 3' }).first()).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('design-use')).toHaveCount(0);

  await page.getByTestId('designs-pishpirik').click();
  await expect(page.getByRole('heading', { name: 'Card designs' })).toBeVisible();
});

test("Pishpirik's card designs: every design can be looked at", async ({ page }) => {
  await page.goto('/themes?game=pishpirik');
  await expect(page.getByRole('heading', { name: 'Card designs' })).toBeVisible();
  for (const name of ['Classic', 'Obsidian Black', 'Kosovo Heritage', 'Albanian Eagle', 'Black & Gold', 'Royal Gold']) {
    await page.getByRole('button', { name: `Show ${name}` }).click();
    await expect(page.getByTestId('design-preview').getByText(name, { exact: true })).toBeVisible();
  }
  // opened by its address, the way back goes to Pishpirik
  await page.getByRole('button', { name: 'Back' }).first().click();
  await expect(page).toHaveURL(/\/pishpirik$/);
});

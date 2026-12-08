import { expect, test } from '@playwright/test';

/**
 * The designs screen, at every size: the preview is whole on screen, a design is only chosen with
 * "Use this design", and the choice is still there after a reload (it is kept on the device).
 */

test("Gur's tile designs: look first, then choose, and the choice stays", async ({ page }) => {
  await page.goto('/gur');
  await page.getByTestId('open-designs').click();
  await expect(page).toHaveURL(/\/themes\?game=gur$/);
  await expect(page.getByRole('heading', { name: 'Tile designs' })).toBeVisible();
  await expect(page.getByTestId('design-in-use')).toBeVisible();

  await page.getByRole('button', { name: 'Show Royal Gold' }).click();
  const preview = page.getByTestId('design-preview');
  await expect(preview.getByText('Royal Gold')).toBeVisible();
  // the preview's tiles are whole on screen once it is scrolled to
  await preview.scrollIntoViewIfNeeded();
  await expect(preview.getByRole('img', { name: 'red 3' }).first()).toBeInViewport({ ratio: 1 });

  await page.getByTestId('design-use').click();
  await expect(page.getByTestId('design-in-use')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('design-in-use')).toBeVisible();
  await expect(page.getByTestId('design-preview').getByText('Royal Gold')).toBeVisible();

  // Pishpirik keeps its own choice: still Classic
  await page.getByTestId('designs-pishpirik').click();
  await expect(page.getByRole('heading', { name: 'Card designs' })).toBeVisible();
  await expect(page.getByTestId('design-preview').getByText('Classic')).toBeVisible();
});

test("Pishpirik's card designs open from its first screen, with every design to look at", async ({ page }) => {
  await page.goto('/pishpirik');
  await page.getByTestId('open-designs').click();
  await expect(page.getByRole('heading', { name: 'Card designs' })).toBeVisible();
  for (const name of ['Classic', 'Obsidian Black', 'Kosovo Heritage', 'Albanian Eagle', 'Black & Gold', 'Royal Gold']) {
    const choice = page.getByRole('button', { name: `Show ${name}` });
    await choice.click();
    await expect(page.getByTestId('design-preview').getByText(name, { exact: true })).toBeVisible();
  }
  // nothing is chosen by looking
  await page.getByRole('button', { name: 'Back' }).first().click();
  await expect(page).toHaveURL(/\/pishpirik$/);
});

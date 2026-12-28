import { expect } from '@playwright/test';
import type { Browser, Locator } from '@playwright/test';
import { test } from './helpers';

/**
 * Gurik is one room, lit by its own lamp, whether the phone is set to light or to dark. What would spoil it is a
 * browser that darkens every page by itself (Chrome on Android with "Dark theme for websites", Samsung's): the
 * white tiles came out black there, and the four colours, which are what Gur is played by, came out different.
 * The page says that it is dark already (`color-scheme` in public/index.html), and is left as it is.
 */

/** The colour at a place in what is shown (from 0 to 1, across and down), as red, green and blue. */
async function colourAt(browser: Browser, what: Locator, across: number, down: number): Promise<number[]> {
  const picture = (await what.screenshot()).toString('base64');
  const reader = await browser.newPage();
  const got = await reader.evaluate(
    async ([base64, x, y]) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      return [...context.getImageData(Math.round(image.width * x), Math.round(image.height * y), 1, 1).data];
    },
    [picture, across, down] as const,
  );
  await reader.close();
  return got.slice(0, 3);
}

const PHONES = [
  { called: 'set to light', scheme: 'light', darkens: false },
  { called: 'set to dark', scheme: 'dark', darkens: false },
  { called: 'whose browser darkens every page', scheme: 'dark', darkens: true },
] as const;

for (const phone of PHONES) {
  test(`on a phone ${phone.called} the tiles and the cards are white, and what you type can be read`, async ({
    browser,
  }, testInfo) => {
    const context = await browser.newContext({ ...testInfo.project.use, colorScheme: phone.scheme });
    const page = await context.newPage();
    if (phone.darkens) {
      await (await context.newCDPSession(page)).send('Emulation.setAutoDarkModeOverride', { enabled: true });
    }
    await page.goto('/play?aceHigh=0&seconds=10');
    await expect(page.getByTestId('rack-tile').first()).toBeVisible();
    // beside the number
    for (const part of await colourAt(browser, page.getByTestId('rack-tile').first(), 0.12, 0.5)) {
      expect(part).toBeGreaterThan(235);
    }
    await testInfo.attach('gur', { body: await page.screenshot(), contentType: 'image/png' });

    await page.goto('/pishpirik/play?mode=1v1&seconds=10&timer=0&cut=0');
    await expect(page.getByTestId('hand-card')).toHaveCount(4, { timeout: 15_000 });
    await testInfo.attach('pishpirik', { body: await page.screenshot(), contentType: 'image/png' });
    for (const part of await colourAt(browser, page.getByTestId('hand-card').first(), 0.5, 0.06)) {
      expect(part).toBeGreaterThan(225);
    }

    // a field to type in is drawn by the browser: what is typed can be read, whatever the phone is set to
    await page.goto('/friends');
    const field = page.getByLabel('Your name');
    await field.fill('Ana');
    await expect(field).toHaveCSS('color-scheme', 'dark');
    const letters = await field.evaluate((input) => getComputedStyle(input).color.match(/\d+/g)!.map(Number));
    const paper = await colourAt(browser, field, 0.9, 0.5);
    for (const part of [0, 1, 2]) expect(Math.abs(letters[part]! - paper[part]!)).toBeGreaterThan(100);
  });
}

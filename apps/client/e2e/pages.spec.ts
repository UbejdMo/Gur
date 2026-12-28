import { expect } from '@playwright/test';
import { test } from './helpers';

// The privacy policy and the terms are plain pages next to the game (public/*.html):
// they must open by their own address, without the game's code, and be linked from its first screen.

test('the first page says what Gurik is and links to the privacy policy and the terms', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/Two free Kosovo games/)).toBeVisible();

  await page.getByRole('link', { name: 'Privacy policy' }).click();
  await expect(page).toHaveURL(/\/privacy(\.html)?$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();

  // and back to the game
  await page.getByRole('link', { name: '← Gurik' }).click();
  await expect(page.getByRole('button', { name: 'Pishpirik', exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Terms of service' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Terms of service' })).toBeVisible();
  await page.getByRole('link', { name: 'Privacy policy' }).last().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
});

test("Gur's own first screen links to them too", async ({ page }) => {
  await page.goto('/gur');
  await expect(page.getByText(/free tile rummy game for 2 to 4 players/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toBeVisible();
});

test('an address there is nothing at says so, in the room, with the way to the games', async ({ page }) => {
  // (the second is a list of every screen, which the framework adds unless told not to)
  for (const address of ['/nowhere/at-all', '/_sitemap']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'There is nothing here' })).toBeVisible();
    await expect(page.getByRole('link')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Back to the games' }).click();
  await expect(page.getByRole('button', { name: 'Pishpirik', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('the two pages answer by their own address and say what they must', async ({ page, request }) => {
  for (const address of ['/privacy.html', '/terms.html']) {
    const answer = await request.get(address);
    expect(answer.status(), address).toBe(200);
    // plain pages: the words are in the page itself, not put there by a script
    expect(await answer.text()).not.toContain('<script');
  }

  await page.goto('/privacy.html');
  for (const heading of [
    'What Gurik keeps',
    'What other players can see',
    'Who stores it',
    'Your choices',
    'Contact',
  ]) {
    await expect(page.getByRole('heading', { name: new RegExp(heading) })).toBeVisible();
  }
  await expect(page.getByText(/not used for\s+advertising/)).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
  // readable on a phone: nothing sticks out sideways
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.goto('/terms.html');
  await expect(page.getByRole('heading', { name: /Coins and the shop/ })).toBeVisible();
  await expect(page.getByText(/have no money value/)).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
});

test('without JavaScript the address still says what Gur is and where its policies are', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const body = html.slice(html.indexOf('<body>'));
  const fallback = body.slice(body.indexOf('<noscript>'), body.indexOf('</noscript>'));
  expect(fallback).toContain('tile rummy game');
  expect(fallback).toContain('href="privacy.html"');
  expect(fallback).toContain('href="terms.html"');
});

test('without JavaScript there is no loading screen, nothing being on its way: only the words', async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({ ...testInfo.project.use, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByText(/tile rummy game/)).toBeVisible();
  await expect(page.getByTestId('loading')).toBeHidden();
  await context.close();
});

test.describe('somebody trying to break in', () => {
  test.use({ nothingRefused: false });
  test("the game's page runs no script that is not its own, and talks to nobody else", async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('game-gur')).toBeVisible();
    const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(policy).toMatch(/default-src 'none'/);
    expect(policy).not.toMatch(/script-src[^;]*unsafe/);
    const refused = await page.evaluate(async () => {
      const said: string[] = [];
      document.addEventListener('securitypolicyviolation', (event) => said.push(event.effectiveDirective));
      // what somebody would try who got something into the page
      const script = document.createElement('script');
      script.textContent = 'window.__got_in = true';
      document.body.append(script);
      document.body.insertAdjacentHTML('beforeend', '<img src="nothing.png" onerror="window.__got_in = true">');
      await fetch('https://example.com/?taken=everything').catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { said, gotIn: '__got_in' in window };
    });
    expect(refused.gotIn).toBe(false);
    expect(refused.said).toEqual(expect.arrayContaining(['script-src-elem', 'script-src-attr', 'connect-src']));
  });
});

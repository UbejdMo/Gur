import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { ACCOUNTS_PORT } from '../playwright.config';
import { signedIn, test } from './helpers';

/**
 * The web game opened with a bad connection: on the first visit, when nothing of it is here yet, and
 * later, from the copy the browser keeps (public/sw.js).
 */
const DIST = join(__dirname, '..', 'dist');
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html' };

/** The site on an address of its own, which can go away, be slow, or have a newer version. */
class Site {
  private server: Server | null = null;
  port = 0;
  title = 'Gurik';
  /** How long the page itself takes to answer. */
  slowMs = 0;
  /** What was asked for. */
  readonly asked: string[] = [];

  get url() {
    return `http://localhost:${this.port}`;
  }

  async open() {
    this.server = createServer(async (request, response) => {
      const path = new URL(request.url ?? '/', this.url).pathname;
      this.asked.push(path);
      const known = await readFile(join(DIST, path)).catch(() => null);
      if (known) {
        response.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
        return response.end(known);
      }
      if (this.slowMs) await new Promise((resolve) => setTimeout(resolve, this.slowMs));
      // (from the tests' server, whose page may talk to the other servers of the tests: e2e/serve.mjs)
      const page = await (await fetch(test.info().project.use.baseURL!)).text();
      // As on GitHub Pages: any screen's address is the game, with "not found" in front of it.
      response.writeHead(path === '/' ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(page.replace(/<title>[^<]*/, `<title>${this.title}`));
    });
    await new Promise<void>((resolve) => this.server!.listen(this.port, resolve));
    this.port = (this.server.address() as AddressInfo).port;
  }

  async close() {
    const { server } = this;
    this.server = null;
    server?.closeAllConnections();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
}

let site: Site;
test.beforeEach(async () => {
  site = new Site();
  await site.open();
});
test.afterEach(() => site.close());

/** A guest in a browser that keeps the copy, as real ones do (the other tests switch that off). */
async function visitor(browser: Browser, options: Parameters<Browser['newContext']>[0]) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'allow', storageState: undefined });
  await context.addInitScript(() => {
    Object.assign(window, { __GUR_SERVER__: 'http://localhost:9', __GUR_ACCOUNTS__: null });
  });
  return context.newPage();
}
/** The copy is kept, and answers from now on. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
    }
  });
const door = (page: Page) => page.getByTestId('game-gur');

test('a game that does not come says so, in the language of the player, and can be tried again', async ({
  page,
}, testInfo) => {
  await page.route('**/_expo/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('The game could not be loaded. Check your internet connection.');
  await testInfo.attach('not-loaded', { body: await page.screenshot(), contentType: 'image/png' });
  await page.unroute('**/_expo/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(door(page)).toBeVisible();
  // the game is here: nothing of the loading screen is left
  await expect(page.getByTestId('loading')).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem('gur.language', 'sq'));
  await page.route('**/_expo/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('Loja nuk u ngarkua. Kontrollo lidhjen me internetin.');
  await expect(page.getByRole('button', { name: 'Provo përsëri' })).toBeVisible();
});

test('a slow connection says so while the game is on its way', async ({ page }) => {
  await page.clock.install();
  let come: () => void = () => {};
  const held = new Promise<void>((resolve) => (come = resolve));
  await page.route('**/_expo/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  const word = page.getByRole('status');
  await expect(word).toBeAttached();
  await expect(word).toHaveText('');
  await page.clock.fastForward(8_000);
  await expect(word).toHaveText('The connection is slow. The game is on its way…');
  // it is still coming: nothing to press that would start it all over
  await expect(page.getByRole('button')).toHaveCount(0);
  come();
  await expect(door(page)).toBeVisible();
});

test('opened once, the game opens without a connection too, on any of its screens, and plays against bots', async ({
  browser,
}, testInfo) => {
  const page = await visitor(browser, testInfo.project.use);
  await page.goto(`${site.url}/`);
  await expect(door(page)).toBeVisible();
  await kept(page);

  await site.close();
  await page.reload();
  await expect(door(page)).toBeVisible();
  await expect(page.getByTestId('no-connection')).toHaveText(
    'No connection. Check your internet. Games against bots work without it.',
  );
  await testInfo.attach('no-connection', { body: await page.screenshot(), contentType: 'image/png' });
  // the title, which stands between the buttons on a phone held sideways, makes room for that line
  for (const screen of ['/', '/pishpirik', '/gur']) {
    await page.goto(site.url + screen);
    const line = (await page.getByTestId('no-connection').boundingBox())!;
    const title = (await page.getByRole('heading', { level: 1 }).or(page.getByRole('heading')).first().boundingBox())!;
    expect(title.y, screen).toBeGreaterThanOrEqual(line.y + line.height);
  }
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('button', { name: 'Play against bots' }).click();
  await page.getByRole('button', { name: 'Start the game' }).click();
  await expect(page.getByTestId('rack-tile').first()).toBeVisible();
  // a player reloading in the middle of nowhere is not left with the browser's own error page
  await page.reload();
  await expect(page.getByTestId('rack-tile').first()).toBeVisible();
});

test('with a connection the newest version always comes first; a bad one gives the last, and fetches the new', async ({
  browser,
}, testInfo) => {
  const page = await visitor(browser, testInfo.project.use);
  await page.goto(`${site.url}/`);
  await expect(door(page)).toBeVisible();
  await kept(page);

  site.title = 'Gurik, newer';
  await page.reload();
  await expect(page).toHaveTitle('Gurik, newer');

  // the page takes longer than a player should wait: the version from before opens
  site.title = 'Gurik, newest';
  site.slowMs = 6_000;
  await page.reload();
  await expect(door(page)).toBeVisible();
  await expect(page).toHaveTitle('Gurik, newer');
  // it came in the end, and is there the next time, connection or not
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const copy = await (await caches.open('gurik-1')).match('/');
          return /<title>([^<]*)/.exec(await copy!.text())![1];
        }),
      { timeout: 15_000 },
    )
    .toBe('Gurik, newest');
  await site.close();
  await page.reload();
  await expect(door(page)).toBeVisible();
  await expect(page).toHaveTitle('Gurik, newest');
});

test('the copy holds the game and nothing else: not another page, not a sign-in page of a Wi-Fi', async ({
  browser,
}, testInfo) => {
  const page = await visitor(browser, testInfo.project.use);
  await page.goto(`${site.url}/`);
  await expect(door(page)).toBeVisible();
  await kept(page);
  const copy = () =>
    page.evaluate(async () => {
      const cache = await caches.open('gurik-1');
      const files = (await cache.keys()).map((file) => new URL(file.url).pathname);
      return { files, page: await (await cache.match('/'))!.text() };
    });
  const before = await copy();
  expect(before.files.filter((file) => file.startsWith('/_expo/'))).toHaveLength(1);
  expect(before.files.filter((file) => !/^\/(_expo\/static\/|assets\/|$)/.test(file))).toEqual([]);

  // the policies are pages of their own: always from the network
  await page.goto(`${site.url}/privacy.html`);
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
  // a hotel's Wi-Fi answers for the game
  await site.close();
  const hotel = createServer((_, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<title>Hotel</title><h1>Room number?</h1>');
  });
  await new Promise<void>((resolve) => hotel.listen(site.port, resolve));
  try {
    await page.goto(`${site.url}/`);
    await expect(page.getByRole('heading', { name: 'Room number?' })).toBeVisible();
    expect((await copy()).page).toBe(before.page);
  } finally {
    hotel.closeAllConnections();
    await new Promise((resolve) => hotel.close(resolve));
  }
});

test('a signed-in player without a connection stays who they are, is told what is missing, and gets it back', async ({
  browser,
}, testInfo) => {
  const { page, name } = await signedIn(browser, testInfo.project.use);
  const accounts = `http://localhost:${ACCOUNTS_PORT}/**`;
  await page.context().route(accounts, (route) => route.abort());
  await page.goto('/shop');
  // not signed out, and not poor: just not known right now
  await expect(page.getByRole('button', { name: 'Your profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in to buy' })).toHaveCount(0);
  await expect(page.getByTestId('shop-coins')).toHaveCount(0);
  const missing = page.getByTestId('could-not-load');
  await expect(missing).toContainText('Your coins and designs could not be loaded');
  await expect(page.getByRole('button', { name: /^Buy for/ }).first()).toBeDisabled();
  await testInfo.attach('shop-without-a-connection', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Your profile' }).click();
  await expect(page.getByTestId('account-name')).toHaveText(name);
  await page.getByRole('button', { name: 'Close profile' }).click();

  await page.goto('/missions');
  await expect(missing).toContainText('The missions could not be loaded');
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expect(missing).toContainText('Your friends could not be fetched');
  await page.getByRole('button', { name: 'Close friends' }).click();
  await page.getByRole('button', { name: 'Messages', exact: true }).click();
  await expect(missing).toContainText('Your messages could not be fetched');

  // the connection is back: a tap is enough
  await page.context().unroute(accounts);
  await missing.getByRole('button', { name: 'Try again' }).click();
  await expect(missing).toHaveCount(0);
  await expect(page.getByText('No messages yet')).toBeVisible();
});

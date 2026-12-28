import { expect, test as playwright } from '@playwright/test';
import type { Browser, Locator, Page } from '@playwright/test';
import { ACCOUNTS_KEY, ACCOUNTS_PORT, SERVER_PORT } from '../playwright.config';

/**
 * The `test` of every file here: Playwright's, and for every browser a test opens,
 *
 * - it talks to the servers the tests started, never to the real ones, unless the test says otherwise;
 * - the page's own policy (scripts/finish-web.mjs) refuses nothing: what the game asks for here and does not get,
 *   it would not get on the real site either (`nothingRefused`, for the test that tries to break in);
 * - when the test is over it is closed. Left open, the games played on behind the tests that came after: with 18
 *   of them, one of 4 seconds took 32, and now and then one ran out of time.
 */
export const test = playwright.extend<{ nothingRefused: boolean; everyBrowser: void }>({
  nothingRefused: [true, { option: true }],
  everyBrowser: [
    async ({ browser, nothingRefused }, runTest) => {
      const refused: string[] = [];
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await context.addInitScript(
          ({ server, accounts }) => Object.assign(window, { __GUR_SERVER__: server, __GUR_ACCOUNTS__: accounts }),
          {
            server: `http://localhost:${SERVER_PORT}`,
            accounts: { url: `http://localhost:${ACCOUNTS_PORT}`, key: ACCOUNTS_KEY },
          },
        );
        context.on('console', (message) => {
          if (/Content Security Policy/i.test(message.text())) refused.push(message.text());
        });
        return context;
      };
      await runTest();
      browser.newContext = newContext;
      await Promise.all(browser.contexts().map((context) => context.close()));
      if (nothingRefused) expect(refused).toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * A signed-in player in a browser of their own, pointed at the game server and the stand-in
 * for Supabase the tests started (e2e/fake-supabase.mjs). Returns their name and ID.
 */
export async function signedIn(browser: Browser, contextOptions: Parameters<Browser['newContext']>[0]) {
  const context = await browser.newContext(contextOptions);
  await context.addInitScript(
    ({ server, accounts }) => {
      Object.assign(window, { __GUR_SERVER__: server, __GUR_ACCOUNTS__: accounts });
    },
    {
      server: `http://localhost:${SERVER_PORT}`,
      accounts: { url: `http://localhost:${ACCOUNTS_PORT}`, key: ACCOUNTS_KEY },
    },
  );
  await context.route('https://pictures.test/**', (route) => route.abort());
  const page = await context.newPage();
  await page.goto('/gur');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.getByRole('button', { name: 'Your profile' }).click();
  const name = (await page.getByTestId('account-name').textContent())!;
  const id = (await page.getByTestId('account-id').textContent())!.replace('ID ', '');
  await page.getByRole('button', { name: 'Close profile' }).click();
  return { page, name, id };
}

type Player = { page: Page; name: string; id: string };

/** `asker` sends a friend request to `other`, who accepts it. Both end on the first screen. */
export async function becomeFriends(asker: Player, other: Player) {
  await asker.page.getByRole('button', { name: 'Friends', exact: true }).click();
  await asker.page.getByLabel('Username or ID').fill(other.id);
  await asker.page.getByRole('button', { name: 'Send request' }).click();
  await expect(asker.page.getByTestId('people-message')).toHaveText(`Request sent to ${other.name}`);
  await asker.page.getByRole('button', { name: 'Close friends' }).click();

  await other.page.reload();
  await other.page.getByRole('button', { name: /^Friends, 1 request/ }).click();
  await other.page.getByRole('button', { name: `Accept ${asker.name}` }).click();
  await expect(other.page.getByTestId('friends-list')).toContainText(asker.name);
  await other.page.getByRole('button', { name: 'Close friends' }).click();
}

/**
 * Lets a test count the page's vibrations: the browser's own `navigator.vibrate` is replaced
 * before the page loads, and every pattern it is asked for is kept, in order.
 */
export async function watchVibration(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const kept: unknown[] = [];
    Object.assign(window, { __vibrations: kept });
    navigator.vibrate = (pattern: VibratePattern) => {
      kept.push(pattern);
      return true;
    };
  });
}

/** How many times the long buzz of a turn (half a second) was asked for since the page loaded. */
export function longBuzzes(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __vibrations: unknown[] }).__vibrations.filter((pattern) => pattern === 500).length,
  );
}

/**
 * A game server of a test's own (`node ../server/dist/index.js`), on a port nobody else uses,
 * whose public tables wait `waitSeconds` before they start by themselves. `stop()` it at the end
 * of the test: it resolves once the server has gone.
 */
export async function ownGameServer(waitSeconds: number) {
  const { spawn } = await import('node:child_process');
  const { createServer } = await import('node:net');
  // A free port, from the system: never one another test's server is still letting go of.
  const port = await new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
  const url = `http://localhost:${port}`;
  const child = spawn('node', ['../server/dist/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      MATCH_WAIT_SECONDS: String(waitSeconds),
      SUPABASE_URL: '',
      SUPABASE_KEY: '',
    },
    stdio: 'ignore',
  });
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  const stop = async () => {
    child.kill();
    await exited;
  };
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${url}/health`)).ok) return { url, stop };
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await stop();
  throw new Error('The game server for this test did not start');
}

/**
 * Presses on a tile and drags it to a point, in small steps, as a finger or a mouse would. (A screen that has only
 * just come up does not mind the finger yet, `FreshCover`: this waits until the tile can be touched.)
 */
export async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  await from.hover();
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

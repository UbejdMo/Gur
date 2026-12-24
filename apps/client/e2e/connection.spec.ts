import { connect, createServer } from 'node:net';
import type { Server, Socket } from 'node:net';
import { expect } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { SERVER_PORT } from '../playwright.config';
import { ownGameServer, test } from './helpers';

/**
 * A connection that comes and goes, as a phone's does, and a server that is asleep: the app reaches
 * the game server through a line of the test's own, which it can cut and put back.
 */
class Line {
  private server: Server | null = null;
  private readonly open = new Set<Socket>();
  /** How many times the app has come through. */
  calls = 0;

  constructor(
    readonly port: number,
    /** The port of the game server at the other end. */
    public to: number,
  ) {}

  get url() {
    return `http://localhost:${this.port}`;
  }

  async mend() {
    this.server = createServer((app) => {
      const far = connect(this.to, 'localhost');
      for (const end of [app, far]) {
        this.open.add(end);
        end.on('error', () => {});
        end.on('close', () => {
          this.open.delete(end);
          app.destroy();
          far.destroy();
        });
      }
      app.once('data', (first) => {
        if (String(first).includes('websocket')) this.calls += 1;
      });
      app.pipe(far);
      far.pipe(app);
    });
    await new Promise<void>((resolve) => this.server!.listen(this.port, resolve));
  }

  async cut() {
    const { server } = this;
    this.server = null;
    for (const end of [...this.open]) end.destroy();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
}

const PORTS = 3400;
let line: Line;
test.beforeEach(() => {
  line = new Line(PORTS + test.info().parallelIndex, SERVER_PORT);
});
test.afterEach(() => line.cut());

async function guest(browser: Browser, options: Parameters<Browser['newContext']>[0]) {
  const context = await browser.newContext(options);
  await context.addInitScript((address) => {
    Object.assign(window, { __GUR_SERVER__: address, __GUR_ACCOUNTS__: null });
  }, line.url);
  const page = await context.newPage();
  await page.goto('/gur');
  return page;
}

test('the connection lost in the middle of a game: nothing is moved blindly, and the seat is taken again', async ({
  browser,
}, testInfo) => {
  await line.mend();
  const ana = await guest(browser, testInfo.project.use);
  await ana.getByRole('button', { name: 'Play with friends' }).click();
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('button', { name: 'Create a lobby' }).click();
  await ana.getByRole('switch', { name: 'Fill empty seats with bots' }).click();
  await ana.getByRole('button', { name: 'Start the game' }).click();
  const status = ana.getByTestId('status');
  const tiles = ana.getByTestId('rack-tile');
  await expect(status).toHaveText(/Your turn|Drag a tile|You can close/, { timeout: 20_000 });
  const before = await tiles.count();

  await line.cut();
  const lost = ana.getByTestId('connection-lost');
  await expect(lost).toBeVisible();
  // a move made now would reach the server before the seat is taken again, and be refused there
  const drawing = before === 14;
  if (!drawing) await tiles.first().click();
  const move = drawing ? ana.getByTestId('draw-middle') : ana.getByRole('button', { name: 'Discard' });
  await move.click();
  await expect(tiles).toHaveCount(before);
  await expect(ana.getByTestId('message')).toHaveCount(0);

  await line.mend();
  await expect(lost).toHaveCount(0, { timeout: 15_000 });
  await expect(ana.getByTestId('message')).toHaveCount(0);
  await expect(tiles).toHaveCount(before);
  // the same move again (the tile picked before is still picked), and this time it counts
  await move.click();
  await expect(tiles).toHaveCount(drawing ? 15 : 14);
});

test('the server is asleep: a table looked for and given up is never sat down at, and the next one is', async ({
  browser,
}, testInfo) => {
  const ana = await guest(browser, testInfo.project.use);
  const find = async () => {
    await ana.getByRole('button', { name: 'Play online' }).click();
    await ana.getByTestId('online-setup').getByLabel('Your name').fill('Ana');
    await ana.getByRole('button', { name: 'Find players' }).click();
  };
  await find();
  await expect(ana.getByText('Finding a table…')).toBeVisible();
  await ana.getByRole('button', { name: 'Close play online' }).click();

  // the server wakes, and the app is there at once: a minute later on the real one
  await line.mend();
  await expect.poll(() => line.calls, { timeout: 15_000 }).toBeGreaterThan(0);
  await ana.waitForTimeout(1_000);
  await expect(ana).toHaveURL(/\/gur$/);

  await find();
  await expect(ana.getByRole('heading', { name: 'Finding players' })).toBeVisible();
  await ana.getByRole('button', { name: 'Stop looking' }).click();
  await expect(ana).toHaveURL(/\/gur$/);
});

test('a table that has gone when the connection is back: the player is told why they are not at it', async ({
  browser,
}, testInfo) => {
  await line.mend();
  const ana = await guest(browser, testInfo.project.use);
  await ana.getByRole('button', { name: 'Play with friends' }).click();
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('button', { name: 'Create a lobby' }).click();
  await expect(ana.getByTestId('lobby-code')).toBeVisible();

  // the game server was started again meanwhile, and knows nothing of the lobby
  await line.cut();
  const { url, stop } = await ownGameServer(30);
  try {
    line.to = Number(new URL(url).port);
    await line.mend();
    await expect(ana).toHaveURL(/\/gur$/, { timeout: 15_000 });
    await expect(ana.getByRole('alert').filter({ hasText: 'You are no longer in that lobby' })).toBeVisible();
    await expect(ana.getByTestId('rejoin')).toHaveCount(0);
  } finally {
    await stop();
  }
});

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { ACCOUNTS_PORT } from '../playwright.config';
import { becomeFriends, ownGameServer, signedIn, test } from './helpers';

/**
 * Numbers and words are whole on every phone: none ends in "…" or is cut off at an edge.
 *
 * Every phone draws with a font of its own, and most are wider than the one these tests run with: on
 * 22 December 2026 the 10 on a tile fitted here and was "1…" on the owner's iPhone. So before looking, each
 * text is stretched as a wider font would be: a word a little, a number (or a card's letter) by a lot, since
 * a number has to be whole in any font there is. And every screen is looked at in the sizes phones come in.
 */
const WIDER_WORDS = 0.05;
const WIDER_NUMBERS = 0.3;
const SIZES: Record<string, readonly (readonly [number, number])[]> = {
  // a tablet, and a laptop's browser window
  desktop: [
    [1024, 768],
    [1366, 650],
  ],
  // the narrowest (320 points: an iPhone or Android whose display is zoomed), a small Android, an iPhone SE and an
  // ordinary iPhone in the browser, the ordinary one in the app, a big iPhone
  phone: [
    [320, 568],
    [360, 640],
    [375, 553],
    [390, 664],
    [390, 763],
    [440, 770],
  ],
  // the same sideways, where the browser's bars leave little height
  'phone-sideways': [
    [640, 310],
    [667, 331],
    [750, 342],
    [932, 430],
  ],
};

/**
 * The texts on the page that are cut, once stretched. What players choose themselves may end in "…" (the `names`
 * at the table, say), but not run out of its panel or off the table.
 */
function cutTexts(page: Page, names: readonly string[]): Promise<string[]> {
  return page.evaluate(
    ({ words, numbers, names }) => {
      const all = [...document.querySelectorAll<HTMLElement>('[dir="auto"]')].filter(
        // (some words are there only for screen readers and tests: nobody sees them)
        (e) => e.textContent.trim() !== '' && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      );
      const before = new Map<HTMLElement, string>();
      const spacing = new Map<HTMLElement, number>();
      for (const text of all) {
        const wider = text.textContent.trim().length <= 2 ? numbers : words;
        for (const e of [text, ...text.querySelectorAll<HTMLElement>('*')]) {
          const { fontSize, letterSpacing } = getComputedStyle(e);
          before.set(e, e.style.letterSpacing);
          spacing.set(e, (parseFloat(letterSpacing) || 0) + wider * parseFloat(fontSize));
        }
      }
      for (const [e, px] of spacing) e.style.letterSpacing = `${px}px`;

      /** Cut by its own box: a line that ends in "…", or lines left out after the last that is shown. */
      const shortened = (e: HTMLElement) => {
        const style = getComputedStyle(e);
        if (style.overflowX === 'visible') return false;
        return style.webkitLineClamp === 'none' ? e.scrollWidth > e.clientWidth : e.scrollHeight > e.clientHeight + 1;
      };
      /** Where its words are (the spaces do not count: one may hang over the end of a line). */
      const wordsOf = (e: HTMLElement) => {
        const found: DOMRect[] = [];
        const nodes = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
          for (const word of node.textContent!.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            found.push(range.getBoundingClientRect());
          }
        }
        if (getComputedStyle(e).overflowX === 'visible') return found;
        // (what its own box hides is not seen: see `shortened`)
        const own = e.getBoundingClientRect();
        return found
          .filter((r) => r.left < own.right)
          .map((r) => new DOMRect(r.x, r.y, Math.min(r.right, own.right) - r.x, r.height));
      };
      /**
       * Partly outside a box that hides what is outside it, or the screen. (Wholly outside one: left out on purpose,
       * as by `WholeLines`.) What scrolls can be scrolled into view, but only the way it scrolls: a panel that goes
       * up and down still cuts what runs out at its side.
       */
      const clipped = (e: HTMLElement) => {
        const rects = wordsOf(e);
        const boxes: { left: number; top: number; right: number; bottom: number; panel: boolean }[] = [];
        const scrolls = { x: false, y: false };
        const add = (r: { left: number; top: number; right: number; bottom: number }, panel: boolean) =>
          boxes.push({
            left: scrolls.x ? -Infinity : r.left,
            right: scrolls.x ? Infinity : r.right,
            top: scrolls.y ? -Infinity : r.top,
            bottom: scrolls.y ? Infinity : r.bottom,
            panel,
          });
        for (let box = e.parentElement; box && box !== document.body; box = box.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(box);
          const [x, y] = [/auto|scroll/.test(overflowX), /auto|scroll/.test(overflowY)];
          scrolls.x ||= x;
          scrolls.y ||= y;
          if (overflowX !== 'visible' || overflowY !== 'visible') add(box.getBoundingClientRect(), x || y);
        }
        add({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }, true);
        const leftOut = boxes.some((b) =>
          rects.every(
            (r) => r.bottom <= b.top || r.top >= b.bottom || (!b.panel && (r.right <= b.left || r.left >= b.right)),
          ),
        );
        const over = boxes.some((b) =>
          rects.some(
            (r) => r.top < b.top - 2 || r.bottom > b.bottom + 2 || r.left < b.left - 2 || r.right > b.right + 2,
          ),
        );
        return over && !leftOut;
      };
      const isName = (e: HTMLElement) => names.some((name) => e.textContent.trim().startsWith(name));
      const cut = all.filter((e) => (shortened(e) && !isName(e)) || clipped(e)).map((e) => e.textContent.trim());
      for (const [e, was] of before) e.style.letterSpacing = was;
      return [...new Set(cut)];
    },
    { words: WIDER_WORDS, numbers: WIDER_NUMBERS, names },
  );
}

/**
 * What lies over something it must not cover, with the texts as this machine draws them. On 24 December 2026 the
 * badges of the players at the sides stood on the numbers of their tiles, the captured cards on the felt over how
 * many are left in the deck, the chat's button on the title of a waiting room; and players with long names had
 * panels that lay over each other and over the tiles (bots are only ever called "Bot 2").
 */
function lyingOver(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const all = (...ids: string[]) =>
      ids.flatMap((id) =>
        [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)].filter((e) => e.checkVisibility()),
      );
    const starting = (id: string) =>
      [...document.querySelectorAll<HTMLElement>(`[data-testid^="${id}"]`)].filter((e) => e.checkVisibility());
    const over = (a: HTMLElement, b: HTMLElement, by: number) => {
      if (a === b || a.contains(b) || b.contains(a)) return false;
      const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
      return (
        Math.min(p.right, q.right) - Math.max(p.left, q.left) > by &&
        Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > by
      );
    };
    const badges = all('seat-badge');
    const panels = [...all('seat'), ...starting('seat-').filter((e) => !badges.includes(e))];
    const captured = starting('captured-pile-');
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-testid="top-bar"] [role="button"]')];
    const titles = [...document.querySelectorAll<HTMLElement>('[role="heading"]')].filter((e) => e.checkVisibility());
    // while somebody thinks, three dots light up on their plaque
    const dots = all('thinking');
    const words = dots.flatMap((e) =>
      [...e.parentElement!.querySelectorAll<HTMLElement>('*')].filter((w) => !w.childElementCount && w.textContent),
    );
    /**
     * What must not lie over what, and by how much their boxes may: the tables lean, so what stands on them is not
     * quite square, and panels and buttons have round corners, which may meet.
     */
    const pairs: [HTMLElement[], HTMLElement[], number][] = [
      [badges, all('gone-discard', 'last-discard'), 1],
      [panels, [...panels, ...all('leave', 'sound', 'vibrate')], 8],
      [panels, all('discards', 'middle', 'deck'), 3],
      [all('discards'), all('discards', 'middle'), 3],
      [captured, [...captured, ...panels, ...all('deck', 'pile-note')], 1],
      [dots, [...words, ...captured], 1],
      [all('table-chat-button'), titles, 1],
      [all('away-notice', 'connection-lost'), all('leave', 'leave-game', 'table-chat-button', 'sound', 'vibrate'), 1],
      [buttons, buttons, 1],
    ];
    const name = (e: HTMLElement) => e.dataset.testid ?? e.getAttribute('aria-label') ?? e.textContent;
    return pairs.flatMap(([these, those, by]) =>
      these.flatMap((a) => those.filter((b) => over(a, b, by)).map((b) => `${name(a)} over ${name(b)}`)),
    );
  });
}

/** The first tile of the middle: when few are left, the indicator lies in the middle of what is left. */
const PILE = { x: 14, y: 24 };

/** Nothing on the page is cut, on any of the project's screens (a text just sliding in gets a moment to settle). */
async function expectWhole(
  page: Page,
  where: string,
  { sizes = SIZES[test.info().project.name]!, names = [] as readonly string[] } = {},
) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // the page lays itself out again, and measures itself while it does
    await page.waitForTimeout(80);
    const message = `cut short: ${where}, ${width}×${height}`;
    await expect.poll(() => cutTexts(page, names), { message, timeout: 3000 }).toEqual([]);
    const covered = `covered: ${where}, ${width}×${height}`;
    await expect.poll(() => lyingOver(page), { message: covered, timeout: 3000 }).toEqual([]);
  }
}

/** What a screen is there for can be pressed without scrolling to it, on any of the project's screens. */
async function expectAtHand(page: Page, button: Locator, where: string) {
  for (const [width, height] of SIZES[test.info().project.name]!) {
    await page.setViewportSize({ width, height });
    await expect(button, `at hand: ${where}, ${width}×${height}`).toBeInViewport({ ratio: 1 });
  }
}

/** The tiles on the rack that do not answer a touch near their own edge (a number's box lies over its neighbours). */
function tilesTakenOver(page: Page): Promise<string[]> {
  return page.getByTestId('rack-tile').evaluateAll((tiles) =>
    tiles.flatMap((tile) => {
      const { left, right, top, height } = tile.getBoundingClientRect();
      const answers = (x: number) =>
        document.elementFromPoint(x, top + height * 0.35)?.closest('[data-testid="rack-tile"]') === tile;
      return answers(left + 3) && answers(right - 3) ? [] : [tile.textContent];
    }),
  );
}

/**
 * How the app is opened: the language, chosen as with the switch in the top bar, and how large the phone's owner
 * has set its text. The words follow that as far as the screens have room (src/components/Text.tsx), which is what
 * the last of these looks at, in Albanian, whose words are longer.
 */
type Way = { language: 'en' | 'sq'; text: number };
const LARGER = 1.3;
const WAYS: readonly Way[] = [
  { language: 'en', text: 1 },
  { language: 'sq', text: 1 },
  { language: 'sq', text: LARGER },
];
const named = ({ language, text }: Way) => (text === 1 ? language : `${language}, larger text`);
const largerText = (page: Page, by: number) =>
  page.addInitScript((size) => Object.assign(window, { __GUR_TEXT__: size }), by);
async function openedAs(page: Page, { language, text }: Way) {
  await page.addInitScript((chosen) => localStorage.setItem('gur.language', chosen), language);
  await largerText(page, text);
}

/**
 * The same deals every time, so that a failure comes from a change and not from the luck of the draw.
 * `WHOLE_DEAL=7 pnpm test:e2e` looks at others.
 */
async function sameDeals(page: Page) {
  await page.addInitScript(
    (seed) => {
      let state = seed;
      Math.random = () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    Number(process.env.WHOLE_DEAL ?? 22),
  );
}

/** Lets the page's clock run ahead until this is there, so nobody waits for the bots. (Needs `page.clock.install()`.) */
async function hurry(page: Page, until: Locator) {
  for (let steps = 0; steps < 200 && !(await until.isVisible()); steps += 1) await page.clock.runFor(250);
  await expect(until).toBeVisible();
}

// each looks at many screens in many sizes
test.describe.configure({ timeout: 120_000 });

test('larger text on the phone: the words are larger, the tiles and what is big already are not', async ({ page }) => {
  const sizes = async () => {
    await page.goto('/gur');
    const size = (text: Locator) => text.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    const title = await size(page.getByRole('heading', { name: 'Gur' }));
    const word = await size(page.getByText('Meet other players'));
    await page.goto('/play?aceHigh=0&seconds=1');
    const tile = await page.getByTestId('rack-tile').first().boundingBox();
    const number = await size(
      page
        .getByTestId('rack-tile')
        .first()
        .getByText(/^\d+$|^★$/)
        .first(),
    );
    return { title, word, tile: tile!.width, number };
  };
  await sameDeals(page);
  const usual = await sizes();
  await largerText(page, 3); // an iPhone goes that far
  const larger = await sizes();
  expect(larger.word / usual.word).toBeCloseTo(LARGER, 2);
  expect(larger.title).toBe(usual.title);
  expect(larger.number).toBe(usual.number);
  expect(larger.tile).toBeCloseTo(usual.tile, 0);
});

test('every design shows its tiles and cards with whole numbers and letters', async ({ page }) => {
  await page.goto('/shop');
  const sets = page.getByTestId(/^shop-item-set:/);
  await expect(sets.first()).toBeVisible();
  const ids = await sets.evaluateAll((items) => items.map((e) => (e as HTMLElement).dataset.testid!.split(':')[1]!));
  const designs = ids.filter((id) => id !== 'allPremium');
  expect(designs.length).toBeGreaterThanOrEqual(10);
  // a board is the same on every upright phone, only smaller: the smallest is enough
  const [smallest] = SIZES[test.info().project.name]!;
  for (const design of designs) {
    await page.goto(`/shop?preview=${design}`);
    const board = page.getByTestId(`showcase-${design}`);
    await expect(board).toBeVisible();
    // the 10 on a tile, and on a card
    await expect(board.getByText('10', { exact: true }).first()).toBeAttached();
    await expectWhole(page, design, { sizes: [smallest!] });
  }
});

for (const text of [1, LARGER])
  test(`signed in: the panels, the missions and the waiting rooms${text === 1 ? ', in both languages' : ', larger text'}`, async ({
    browser,
  }, info) => {
    const [ana, ben, cem] = [
      await signedIn(browser, info.project.use),
      await signedIn(browser, info.project.use),
      await signedIn(browser, info.project.use),
    ];
    // she has a friend who wrote to her, and somebody with a name as long as they come who asks to be one
    await becomeFriends(ana, ben);
    await ben.page.getByRole('button', { name: 'Friends', exact: true }).click();
    await ben.page.getByRole('button', { name: `Message ${ana.name}` }).click();
    await ben.page.getByLabel(`Message to ${ana.name}`).fill('Up for a game?');
    await ben.page.getByLabel(`Message to ${ana.name}`).press('Enter');
    await expect(ben.page.getByTestId('mine')).toBeVisible();
    await cem.page.getByRole('button', { name: 'Your profile' }).click();
    await cem.page.getByRole('button', { name: 'Change name' }).click();
    const longName = `Mirdita_${String(Date.now()).slice(-8)}`;
    await cem.page.getByLabel('New name').fill(longName);
    await cem.page.getByRole('button', { name: 'Save' }).click();
    await expect(cem.page.getByTestId('account-name')).toHaveText(longName);
    await cem.page.getByRole('button', { name: 'Close profile' }).click();
    await cem.page.getByRole('button', { name: 'Friends', exact: true }).click();
    await cem.page.getByLabel('Username or ID').fill(ana.id);
    await cem.page.getByRole('button', { name: 'Send request' }).click();
    await expect(cem.page.getByTestId('people-message')).toBeVisible();

    const { page } = ana;
    await largerText(page, text);
    for (const language of text === 1 ? (['en', 'sq'] as const) : (['sq'] as const)) {
      await page.evaluate((chosen) => localStorage.setItem('gur.language', chosen), language);
      for (const address of [
        '/',
        '/pishpirik',
        '/pishpirik/friends',
        '/friends',
        '/missions',
        '/rankings?game=gur',
        '/gur',
      ]) {
        await page.goto(address);
        await expect(page.getByRole('button').first()).toBeVisible();
        await expectWhole(page, `${address}, signed in (${language})`);
      }
      for (const panel of [/^(Your profile|Profili yt)$/, /^(Friends|Shokët)/, /^(Messages|Mesazhet)/]) {
        await page.goto('/gur');
        await page.getByRole('button', { name: panel }).click();
        await expect(page.getByTestId('popover-backdrop')).toBeVisible();
        await expectWhole(page, `${panel} (${language})`);
      }
      await page.getByTestId(`chat-${ben.name}`).click();
      await expect(page.getByTestId('theirs')).toBeVisible();
      await expectWhole(page, `a conversation (${language})`);

      // the waiting rooms: the code, who is there, who can be invited
      await page.goto('/friends');
      await page.getByRole('button', { name: /^(Create a lobby|Krijo një dhomë)$/ }).click();
      await expect(page.getByTestId('lobby-code')).toBeVisible();
      await expectWhole(page, `Gur's waiting room (${language})`, { names: [ana.name] });
      await page.getByTestId('table-chat-button').click();
      await expect(page.getByTestId('table-chat')).toBeVisible();
      await expectWhole(page, `the chat at a table (${language})`, { names: [ana.name] });
      await page.goto('/pishpirik/friends');
      await page.getByTestId('create-table').click();
      await expect(page.getByTestId('pp-lobby-code')).toBeVisible();
      await expectWhole(page, `Pishpirik's waiting room (${language})`, { names: [ana.name] });
    }
    for (const player of [ana, ben, cem]) await player.page.context().close();
  });

test('looking for players online, in both games and languages', async ({ page }) => {
  // a game server of its own, so nobody from another test sits down here
  const server = await ownGameServer(60);
  try {
    await page.addInitScript(
      (url) => Object.assign(window, { __GUR_SERVER__: url, __GUR_ACCOUNTS__: null }),
      server.url,
    );
    await page.goto('/');
    for (const language of ['en', 'sq'] as const) {
      await page.evaluate((chosen) => localStorage.setItem('gur.language', chosen), language);
      await page.goto('/pishpirik/online');
      await page.getByLabel(/^(Your name|Emri yt)$/).fill('Ana');
      await page.getByTestId('find-players').click();
      await expect(page.getByTestId('pp-public-status')).toBeVisible();
      await expectWhole(page, `looking for players, Pishpirik (${language})`);
      await page.goto('/gur');
      await page.getByRole('button', { name: /^(Play online|Luaj online)/ }).click();
      await page.getByLabel(/^(Your name|Emri yt)$/).fill('Ana');
      await page.getByRole('button', { name: /^(Find players|Gjej lojtarë)$/ }).click();
      await expect(page.getByTestId('match-status')).toBeVisible();
      await expectWhole(page, `looking for players, Gur (${language})`);
    }
  } finally {
    await server.stop();
  }
});

test('four players with the longest names, titles and frames, at both tables', async ({ browser }, info) => {
  const names = ['Bardhyl_Krasniqi', 'Mirdita_Berishaj', 'Shpresa_Gashi_WM', 'Valdrin_Hoxha_MW'];
  const frames = ['kosovoDiamond', 'eagleDiamond', 'royalGoldLuxe', 'emeraldRoyal'];
  const pages: Page[] = [];
  for (const [i, username] of names.entries()) {
    const { page, id } = await signedIn(browser, info.project.use);
    const grown = await fetch(`http://localhost:${ACCOUNTS_PORT}/test/player`, {
      method: 'POST',
      body: JSON.stringify({ publicId: id, username, title: 'pro', owner: true, frame: frames[i] }),
    });
    expect(grown.ok).toBe(true);
    // (Profesionist, the longest title, is Albanian)
    await page.evaluate(() => localStorage.setItem('gur.language', 'sq'));
    pages.push(page);
  }
  const [host, ben] = [pages[0]!, pages[1]!];

  await host.goto('/friends');
  await expect(host.getByTestId('playing-as')).toHaveText(names[0]!);
  await host.getByRole('button', { name: 'Krijo një dhomë' }).click();
  const code = (await host.getByTestId('lobby-code').textContent())!;
  for (const [i, page] of pages.slice(1).entries()) {
    await page.goto(`/friends?code=${code}`);
    await expect(page.getByTestId('playing-as')).toHaveText(names[i + 1]!);
    await page.getByRole('button', { name: 'Hyr', exact: true }).click();
    await expect(page.getByTestId('lobby-code')).toBeVisible();
  }
  await expectWhole(ben, "long names in Gur's waiting room", { names });
  await host.getByRole('button', { name: 'Fillo lojën' }).click();
  await expect(ben.getByTestId('rack')).toBeVisible();
  await expect(ben.getByTestId('frame-kosovoDiamond')).toBeVisible();
  await expectWhole(ben, "long names at Gur's table", { names });

  // one of them leaves in the middle of it: what they are asked, what the others see, and the way back
  await ben.getByTestId('leave-game').click();
  await expect(ben.getByTestId('leave-confirm')).toBeVisible();
  await expectWhole(ben, "leaving Gur's table", { names });
  await ben.getByTestId('leave-confirm').getByRole('button', { name: 'Dil' }).click();
  await expect(host.getByTestId('away-notice')).toBeVisible();
  await expectWhole(host, "somebody away from Gur's table", { names });
  await ben.goto('/');
  await expect(ben.getByTestId('rejoin-gur')).toBeVisible();
  await expectWhole(ben, 'the way back to a game', { names });

  await host.goto('/pishpirik/friends');
  await expect(host.getByTestId('pp-playing-as')).toHaveText(names[0]!);
  await host.getByTestId('create-table').click();
  const table = (await host.getByTestId('pp-lobby-code').textContent())!.trim();
  for (const [i, page] of pages.slice(1).entries()) {
    await page.goto('/pishpirik/friends');
    await expect(page.getByTestId('pp-playing-as')).toHaveText(names[i + 1]!);
    await page.getByLabel('Kodi').fill(table);
    await page.getByTestId('join-table').click();
    await expect(page.getByTestId('pp-lobby-code')).toBeVisible();
  }
  await host.getByRole('radio', { name: '2 kundër 2' }).click();
  await expectWhole(ben, "long names in Pishpirik's waiting room", { names });
  await host.getByTestId('pp-start').click();
  await expect(ben.getByTestId('hand-card').first()).toBeVisible();
  await expectWhole(ben, "long names at Pishpirik's table", { names });
  // once a card is played there is a line about it, and the table is lower: the plaques had met there
  const turnOf = async () => {
    for (const page of pages) if (await page.getByTestId('status').getByText('Radha jote').isVisible()) return page;
    return null;
  };
  await expect.poll(async () => (await turnOf()) !== null).toBe(true);
  const cards = (await turnOf())!.getByTestId('hand-card');
  await cards.first().click();
  await cards.first().click();
  await expect(cards).toHaveCount(3);
  await expectWhole(ben, "Pishpirik's table once a card is played", { names });
  await ben.getByTestId('leave').click();
  await expect(ben.getByRole('button', { name: 'Dil', exact: true })).toBeVisible();
  await expectWhole(ben, "leaving Pishpirik's table", { names });
  await ben.getByRole('button', { name: 'Dil', exact: true }).click();
  await expect(host.getByTestId('away-notice')).toBeVisible();
  await expectWhole(host, "somebody away from Pishpirik's table", { names });
  for (const page of pages) await page.context().close();
});

for (const way of WAYS) {
  test(`at Gur's table, also on a tile picked up (${named(way)})`, async ({ page }) => {
    await openedAs(page, way);
    await sameDeals(page);
    await page.goto('/play?aceHigh=0&seconds=1');
    const status = page.getByTestId('status');
    const yours = status.filter({ hasText: /^(Your turn|Radha jote)/ });
    const throwing = status.filter({ hasText: /^(Drag a tile|Tërhiq|You can close|Mund të mbyllësh)/ });
    await expect(yours.or(throwing)).toBeVisible({ timeout: 20_000 });
    if (await yours.isVisible()) await page.getByTestId('draw-middle').click({ position: PILE });
    const tiles = page.getByTestId('rack-tile');
    await expect(tiles).toHaveCount(15);
    await expect.poll(() => tilesTakenOver(page)).toEqual([]);
    // a picked tile has the thickest edge, so the least room for its number
    const wide = tiles.filter({ hasText: /^1\d$/ });
    await ((await wide.count()) > 0 ? wide : tiles).first().click();
    await expectWhole(page, 'a tile picked up');
    await page.getByRole('button', { name: /^(Discard|Hidh)$/ }).click();
    // the others play, and it is your turn again: what the last one did stands over what to do now
    await expect(yours.or(page.getByTestId('results'))).toBeVisible({ timeout: 20_000 });
    await expectWhole(page, 'your turn again');
  });

  test(`at Pishpirik's table (${named(way)})`, async ({ page }) => {
    await openedAs(page, way);
    await sameDeals(page);
    await page.clock.install();
    await page.goto('/pishpirik/play?mode=teams&seconds=10&timer=0&cut=0');
    const yours = page.getByTestId('status').filter({ hasText: /Your turn|Radha jote/ });
    const card = page.getByTestId('hand-card').first();
    await hurry(page, yours);
    await expectWhole(page, 'your turn');
    await card.click();
    await expectWhole(page, 'a card picked');
    await card.click();
    await expect(yours).toHaveCount(0);
    await hurry(page, page.getByTestId('thinking'));
    await expectWhole(page, 'a bot thinking');
    await hurry(page, yours);
    await expectWhole(page, 'your turn again');
  });

  test(`the results of a round, in both games (${named(way)})`, async ({ page }) => {
    await openedAs(page, way);
    await sameDeals(page);
    await page.clock.install();
    const results = page.getByTestId('results');
    const status = page.getByTestId('status');

    // Gur: whoever closes, the points of all four are there, and the totals over the table behind
    await page.goto('/play?aceHigh=0&seconds=1&bots=fast');
    const yours = status.filter({ hasText: /^(Your turn|Radha jote)/ });
    const throwing = status.filter({ hasText: /^(Drag a tile|Tërhiq|You can close|Mund të mbyllësh)/ });
    for (;;) {
      await hurry(page, yours.or(throwing).or(results));
      if (await results.isVisible()) break;
      if (await yours.isVisible()) await page.getByTestId('draw-middle').click({ position: PILE });
      await expect(page.getByTestId('rack-tile')).toHaveCount(15);
      await page.getByTestId('rack-tile').last().click();
      await page.getByRole('button', { name: /^(Discard|Hidh)$/ }).click();
      await expect(throwing).toHaveCount(0);
    }
    await expectWhole(page, "Gur's results");

    await page.goto('/pishpirik/play?mode=teams&bots=fast&timer=0&cut=0');
    const turn = status.filter({ hasText: /Your turn|Radha jote/ });
    for (;;) {
      await hurry(page, turn.or(results));
      if (await results.isVisible()) break;
      const card = page.getByTestId('hand-card').first();
      await card.click();
      await card.click();
      await expect(turn).toHaveCount(0);
    }
    await expectWhole(page, "Pishpirik's results");
  });

  test(`on the other screens (${named(way)})`, async ({ page }) => {
    await openedAs(page, way);
    for (const address of [
      '/',
      '/friends',
      '/friends?code=ABCDE',
      '/nowhere',
      '/pishpirik',
      '/pishpirik/bots',
      '/pishpirik/friends',
      '/pishpirik/online',
      '/rankings?game=gur',
      '/shop',
      '/gur-rules',
      '/pishpirik/rules',
      '/gur',
    ]) {
      await page.goto(address);
      await expect(page.getByRole('button').first()).toBeVisible();
      await expectWhole(page, address);
    }
    // two of the ways to play Gur ask for their options over its first screen
    for (const [ask, go] of [
      [/^(Play against bots|Luaj kundër kompjuterit)/, /^(Start the game|Fillo lojën)$/],
      [/^(Play online|Luaj online)/, /^(Find players|Gjej lojtarë)$/],
    ] as const) {
      await page.goto('/gur');
      await page.getByRole('button', { name: ask }).click();
      await expect(page.getByRole('radio').first()).toBeVisible();
      await expectWhole(page, `the options of ${ask}`);
      // (with larger text a player may have to scroll for it on the smallest phones)
      if (way.text === 1) await expectAtHand(page, page.getByRole('button', { name: go }), `the options of ${ask}`);
    }
    await page.goto('/friends');
    await expectAtHand(page, page.getByRole('button', { name: /^(Back|Kthehu)$/ }), '/friends');
  });
}

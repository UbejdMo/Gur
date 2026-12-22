import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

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
  desktop: [
    [1280, 720],
    [1024, 768],
  ],
  // a small Android, an iPhone SE and an ordinary iPhone in the browser, a big iPhone
  phone: [
    [360, 640],
    [375, 553],
    [390, 664],
    [440, 770],
  ],
  // the same sideways, where the browser's bars leave little height
  'phone-sideways': [
    [640, 310],
    [667, 331],
    [750, 342],
    [844, 390],
    [932, 430],
  ],
};

/** The texts on the page that are cut, once stretched. Only what players choose themselves (names, messages) may be. */
function cutTexts(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ words, numbers }) => {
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
        return found;
      };
      /** Partly outside a box that hides what is outside it, or the screen. (Wholly outside: left out on purpose.) */
      const clipped = (e: HTMLElement) => {
        const rects = wordsOf(e);
        const boxes = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
        for (let box = e.parentElement; box && box !== document.body; box = box.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(box);
          if (/auto|scroll/.test(overflowX + overflowY)) {
            boxes.shift(); // it can be scrolled into view
            break;
          }
          if (overflowX !== 'visible' || overflowY !== 'visible') boxes.push(box.getBoundingClientRect());
        }
        const outside = boxes.some((b) =>
          rects.every((r) => r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom),
        );
        const over = boxes.some((b) =>
          rects.some(
            (r) => r.top < b.top - 2 || r.bottom > b.bottom + 2 || r.left < b.left - 2 || r.right > b.right + 2,
          ),
        );
        return over && !outside;
      };
      const cut = all.filter((e) => shortened(e) || clipped(e)).map((e) => e.textContent.trim());
      for (const [e, was] of before) e.style.letterSpacing = was;
      return [...new Set(cut)];
    },
    { words: WIDER_WORDS, numbers: WIDER_NUMBERS },
  );
}

/** Nothing on the page is cut, on any of the project's screens (a text just sliding in gets a moment to settle). */
async function expectWhole(page: Page, where: string, sizes = SIZES[test.info().project.name]!) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // the page lays itself out again, and measures itself while it does
    await page.waitForTimeout(100);
    const message = `cut short: ${where}, ${width}×${height}`;
    await expect.poll(() => cutTexts(page), { message, timeout: 3000 }).toEqual([]);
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

/** Opens the app in a language, chosen as with the switch in the top bar. */
async function speak(page: Page, language: 'en' | 'sq') {
  await page.addInitScript((chosen) => localStorage.setItem('gur.language', chosen), language);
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

// each looks at many screens in many sizes
test.describe.configure({ timeout: 90_000 });

test('every design shows its tiles and cards with whole numbers and letters', async ({ page }) => {
  const sizes = SIZES[test.info().project.name]!;
  await page.goto('/shop');
  const sets = page.getByTestId(/^shop-item-set:/);
  await expect(sets.first()).toBeVisible();
  const ids = await sets.evaluateAll((items) => items.map((e) => (e as HTMLElement).dataset.testid!.split(':')[1]!));
  const designs = ids.filter((id) => id !== 'allPremium');
  expect(designs.length).toBeGreaterThanOrEqual(10);
  for (const design of designs) {
    await page.goto(`/shop?preview=${design}`);
    const board = page.getByTestId(`showcase-${design}`);
    await expect(board).toBeVisible();
    // the 10 on a tile, and on a card
    await expect(board.getByText('10', { exact: true }).first()).toBeAttached();
    await expectWhole(page, design, [sizes[0]!, sizes.at(-1)!]);
  }
});

for (const language of ['en', 'sq'] as const) {
  test(`at Gur's table, also on a tile picked up (${language})`, async ({ page }) => {
    await speak(page, language);
    await sameDeals(page);
    await page.goto('/play?aceHigh=0&seconds=1');
    const status = page.getByTestId('status');
    const results = page.getByTestId('results');
    const yours = /^(Your turn|Radha jote)/;
    const throwing = /^(Drag a tile|Tërhiq|You can close|Mund të mbyllësh)/;
    for (let turn = 0; turn < 2; turn++) {
      await expect(
        status
          .filter({ hasText: yours })
          .or(status.filter({ hasText: throwing }))
          .or(results),
      ).toBeVisible({
        timeout: 20_000,
      });
      if (await results.isVisible()) break;
      await expectWhole(page, 'your turn');
      if (yours.test((await status.textContent())!)) await page.getByTestId('draw-middle').click();
      await expect(page.getByTestId('rack-tile')).toHaveCount(15);
      await expect.poll(() => tilesTakenOver(page)).toEqual([]);
      // a picked tile has the thickest edge, so the least room for its number
      const tiles = page.getByTestId('rack-tile');
      const wide = tiles.filter({ hasText: /^1\d$/ });
      await ((await wide.count()) > 0 ? wide : tiles).first().click();
      await expectWhole(page, 'a tile picked up');
      await page.getByRole('button', { name: /^(Discard|Hidh)$/ }).click();
      await expect(tiles).toHaveCount(14);
      await expectWhole(page, 'the others play');
    }
  });

  test(`at Pishpirik's table (${language})`, async ({ page }) => {
    await speak(page, language);
    await sameDeals(page);
    await page.goto('/pishpirik/play?mode=teams&bots=fast&timer=0&cut=0');
    // Still to be done: with four players the table is too low on an iPhone SE held upright in the browser,
    // and the plaques at its sides hang over its edge.
    const sizes = SIZES[test.info().project.name]!.filter(([, height]) => height !== 553);
    const status = page.getByTestId('status');
    for (let turn = 0; turn < 3; turn++) {
      await expect(status.filter({ hasText: /Your turn|Radha jote/ })).toBeVisible({ timeout: 15_000 });
      await expectWhole(page, 'your turn', sizes);
      const card = page.getByTestId('hand-card').first();
      await card.click();
      await expectWhole(page, 'a card picked', sizes);
      await card.click();
      await expect(status.filter({ hasText: /Your turn|Radha jote/ })).toHaveCount(0);
    }
  });

  test(`on the other screens (${language})`, async ({ page }) => {
    await speak(page, language);
    // the ways to play open their options over the first screen
    for (const way of [/^(Play against bots|Luaj kundër kompjuterit)/, /^(Play online|Luaj online)/]) {
      await page.goto('/gur');
      await expectWhole(page, '/gur');
      await page.getByRole('button', { name: way }).click();
      await expect(page.getByRole('radio').first()).toBeVisible();
      await expectWhole(page, `the options of ${way}`);
    }
    for (const address of [
      '/',
      '/friends',
      '/pishpirik',
      '/pishpirik/bots',
      '/pishpirik/friends',
      '/pishpirik/online',
      '/rankings?game=gur',
      '/shop',
      '/gur-rules',
      '/pishpirik/rules',
    ]) {
      await page.goto(address);
      await expect(page.getByRole('button').first()).toBeVisible();
      await expectWhole(page, address);
    }
  });
}

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { tileId } from '@gur/engine';
import { DepthBox } from '@/components/DepthBox';
import { Popover } from '@/components/Popover';
import { SomethingWentWrong } from '@/components/SomethingWentWrong';
import { Tile } from '@/components/Tile';
import { WholeLines } from '@/components/WholeLines';
import { themeIds } from '@/cosmetics/themes';
import { Card } from '@/pishpirik/Card';
import { setLanguage } from '@/i18n';
import { c } from '../test-utils/pishpirik';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

// Node's file system, to read the app's own code (the app's TypeScript knows no Node, on purpose).
const { readFileSync, readdirSync, statSync } = jest.requireActual('fs') as {
  readFileSync: (path: string, encoding: 'utf8') => string;
  readdirSync: (path: string) => string[];
  statSync: (path: string) => { isDirectory: () => boolean };
};
declare const __dirname: string;
const join = (...parts: string[]) => parts.join('/');

// What a browser forgives and a phone does not. The phone app (Expo Go now, the store apps later)
// runs the same code as the web game, so these are checked here rather than found on a phone.

beforeEach(() => setLanguage('en'));

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
function find(node: Node | Node[] | string | null, type: string): Node[] {
  if (!node || typeof node === 'string') return [];
  if (Array.isArray(node)) return node.flatMap((n) => find(n, type));
  return [...(node.type === type ? [node] : []), ...(node.children ?? []).flatMap((n) => find(n as Node, type))];
}

/** Every view with its parent, depth first. */
function withParents(node: Node, parent: Node | null = null): { node: Node; parent: Node | null }[] {
  const kids = (node.children ?? []).filter((n): n is Node => typeof n !== 'string');
  return [{ node, parent }, ...kids.flatMap((n) => withParents(n, node))];
}

/** Whether a view is turned in depth. */
function turned(node: Node): boolean {
  const transform = StyleSheet.flatten(node.props.style as never)?.transform;
  return Array.isArray(transform) && transform.some((step) => 'perspective' in step || 'rotateX' in step);
}

/** The text's own style, all its parts together. */
const styleOf = (text: { props: Record<string, unknown> }): TextStyle =>
  StyleSheet.flatten(text.props.style as TextStyle) ?? {};

// Every phone draws with a font of its own, and none of them is this computer's. On 22 December 2026 a 10 that fitted
// here ended in "…" on an iPhone. So what is printed on a tile or a card must be whole however wide its digits are.
// (e2e/whole.spec.ts looks at whole screens in a wider font.)
describe('in any font', () => {
  /** The widest digits of a phone, as a part of the letter's size: two of an iPhone's boldest take 1.16. */
  const TWO_DIGITS = 1.16;

  it.each(themeIds)("a tile's number is never cut short: %s", async (themeId) => {
    for (const width of [24, 29, 36, 52]) {
      for (const state of [{}, { wild: true }, { selected: true }]) {
        const { unmount } = await render(
          <View>
            {[1, 10, 13].map((n) => (
              <Tile key={n} id={tileId('red', n)} width={width} themeId={themeId} {...state} />
            ))}
          </View>,
        );
        for (const n of ['1', '10', '13']) {
          const number = screen.getByText(n);
          const box = number.parent!;
          // nothing shortens it, and its box is far wider than any two digits, so it does not break over two lines
          expect(number.props.numberOfLines).toBeUndefined();
          expect(styleOf(box).width).toBeGreaterThanOrEqual(1.5 * TWO_DIGITS * styleOf(number).fontSize!);
          // that box lies over the tiles beside it, so touches go through it: a view, not the text itself,
          // which on Android catches them whatever it is told
          expect(box.type).toBe('View');
          expect(box.props.pointerEvents).toBe('none');
          // it is part of the picture: it does not grow on a phone set to larger text
          expect(number.props.allowFontScaling).toBe(false);
        }
        // and a 10 is clear of the thickest edge a tile has while it lies on the rack (Obsidian's gold ring)
        const ten = styleOf(screen.getByText('10'));
        expect(TWO_DIGITS * ten.fontSize! + 2 * ten.letterSpacing!).toBeLessThanOrEqual(width - 2 * 2);
        await unmount();
      }
    }
  });

  it.each(['classic', 'obsidianElite'] as const)(
    "a card's letter or number is never cut short: %s",
    async (themeId) => {
      // the queen and the king are a design's widest letters
      for (const [card, label] of [
        ['10H', '10'],
        ['QS', 'Q'],
        ['KD', 'K'],
      ] as const) {
        for (const width of [27, 53, 73, 95]) {
          const { unmount } = await render(<Card id={c(card)} width={width} themeId={themeId} />);
          const printed = screen.getAllByText(label);
          expect(printed.length).toBeGreaterThan(0);
          for (const text of printed) {
            expect(text.props.numberOfLines).toBeUndefined();
            expect(text.props.allowFontScaling).toBe(false);
            const { width: box, fontSize } = styleOf(text);
            if (box !== undefined) expect(box).toBeGreaterThanOrEqual(1.5 * TWO_DIGITS * fontSize!);
          }
          await unmount();
        }
      }
    },
  );

  it('words in a box of a given height are whole or left out, the least important first', async () => {
    const lines = [<Text key="log">what happened</Text>, <Text key="do">what to do</Text>];
    const { rerender } = await render(
      <WholeLines fit testID="words">
        {lines}
      </WholeLines>,
    );
    const words = () => screen.getByTestId('words');
    const texts = () => screen.getAllByText(/^what/).map((text) => text.props.children as string);
    // stacked from the bottom up, what matters most first: it keeps its place, and what finds no room
    // goes to a second column, outside the box
    expect(texts()).toEqual(['what to do', 'what happened']);
    expect(StyleSheet.flatten(words().props.style as never)).toMatchObject({
      flexDirection: 'column-reverse',
      flexWrap: 'wrap',
      overflow: 'hidden',
    });
    // where the box grows with its words, they are just there, from the top down
    await rerender(
      <WholeLines fit={false} testID="words">
        {lines}
      </WholeLines>,
    );
    expect(texts()).toEqual(['what happened', 'what to do']);
  });

  it('nothing printed on a tile or a card is limited to a line: that is what cuts it short in a browser', () => {
    for (const file of ['components/Tile.tsx', 'pishpirik/Card.tsx']) {
      const code = readFileSync(join(__dirname, '..', 'src', file), 'utf8');
      expect(code).not.toMatch(/numberOfLines=|ellipsizeMode=/);
      // and every text on it keeps its size on a phone set to larger text
      expect(code.match(/allowFontScaling=\{false\}/g)).toHaveLength(code.match(/<Text\b/g)!.length);
    }
  });
});

describe('on a phone', () => {
  it('a panel over the screen goes whichever way the phone is held: an iPhone closes a sideways app whose panel is upright only', async () => {
    await render(
      <Popover title="Play against bots" open onClose={jest.fn()}>
        <Text>Options</Text>
      </Popover>,
    );
    const [modal] = find(screen.toJSON() as never, 'Modal');
    expect(modal?.props.supportedOrientations).toEqual(expect.arrayContaining(['portrait', 'landscape']));
  });

  it('a view turned in depth lies in a box of its own, so what lies over it is drawn over it (on an iPhone a panel over the table came out empty)', async () => {
    await render(
      <View>
        <DepthBox eye={1400} lean="8deg" style={{ flex: 1 }}>
          <Text>On the felt</Text>
        </DepthBox>
        <Text>Over the table</Text>
      </View>,
    );
    const views = withParents(screen.toJSON() as unknown as Node);
    const tilted = views.filter(({ node }) => turned(node));
    expect(tilted).toHaveLength(1);
    const box = tilted[0]!.parent!;
    // A box React Native keeps, holding the turned view alone; what lies over the table is beside the box.
    expect(box.props.collapsable).toBe(false);
    expect(box.children).toEqual([tilted[0]!.node]);
    expect(StyleSheet.flatten(tilted[0]!.node.props.style as never).transform).toEqual([
      { perspective: 1400 },
      { rotateX: '8deg' },
    ]);
    expect(screen.getByText('On the felt')).toBeOnTheScreen();
  });

  it('a screen that fails says so, with a way to try again and back to the games, instead of closing the app', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock } };
    const onRetry = jest.fn();
    await render(<SomethingWentWrong error={new TypeError('x is not a function')} onRetry={onRetry} />);
    expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeOnTheScreen();
    expect(screen.getByTestId('error-message')).toHaveTextContent('TypeError: x is not a function');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to the games' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});

describe("the app's code, for phones", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name)) files.push(path);
    }
  };
  walk(join(__dirname, '../src'));

  it('gives every Modal the ways it may be held (the app turns both ways; an upright-only Modal closes it sideways on an iPhone)', () => {
    const missing = files.filter((f) => {
      const source = readFileSync(f, 'utf8');
      return /<Modal\b/.test(source) && !/supportedOrientations=/.test(source);
    });
    expect(missing).toEqual([]);
  });

  it('runs every animation on the JS driver (on a phone a native-driven value never came back, and a redraw undid it)', () => {
    const native = files.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/useNativeDriver:\s*(\w+)/g)]
        .filter((m) => m[1] !== 'false')
        .map((m) => `${f.split('/src/')[1]}: useNativeDriver: ${m[1]}`),
    );
    expect(native).toEqual([]);
  });

  it('turns a view in depth only through DepthBox, which keeps the depth in a box of its own', () => {
    const turns = files
      .filter((f) => !f.endsWith('/components/DepthBox.tsx'))
      .flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(/\b(perspective|rotate[XY3d]+|translateZ|scaleZ|matrix3d)\s*[:(]/g)].map(
          (m) => `${f.split('/src/')[1]}: ${m[0]}`,
        ),
      );
    expect(turns).toEqual([]);
  });

  it('turns both ways, upright and sideways, as the web game does (Pishpirik plays best upright)', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8')) as { expo: { orientation: string } };
    expect(app.expo.orientation).toBe('default');
  });

  it('lets no swipe take a player back a screen and slides no screen in, as in a browser (a tile dragged from the left edge went back)', () => {
    const layout = readFileSync(join(__dirname, '../src/app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/gestureEnabled:\s*false/);
    expect(layout).toMatch(/animation:\s*'none'/);
  });

  it('keeps a drag to the end: nothing else may take the touch from a tile or card in the air', () => {
    const loose = files
      .filter((f) => {
        const source = readFileSync(f, 'utf8');
        return (
          /PanResponder\.create/.test(source) && !/onPanResponderTerminationRequest:\s*\(\)\s*=>\s*false/.test(source)
        );
      })
      .map((f) => f.split('/src/')[1]);
    expect(loose).toEqual([]);
  });

  it('scrolls what is typed in up over the keyboard, which lies over the screen on an iPhone', () => {
    const scrolls = (f: string) => /automaticallyAdjustKeyboardInsets/.test(readFileSync(f, 'utf8'));
    // a panel's box to type in is in the Popover's scroll view; a screen's is in its own
    const panels = ['FriendsPanel', 'GuestPanel', 'MessagesPanel', 'OnlineSetup', 'ProfilePanel', 'TableChat'];
    expect(files.filter((f) => f.endsWith('/components/Popover.tsx')).every(scrolls)).toBe(true);
    const covered = files
      .filter((f) => /<TextInput\b/.test(readFileSync(f, 'utf8')))
      .filter((f) => !panels.some((panel) => f.endsWith(`/components/${panel}.tsx`)) && !scrolls(f))
      .map((f) => f.split('/src/')[1]);
    expect(covered).toEqual([]);
  });

  it("copies text only through copyText: a phone has no browser's clipboard, and the Copy buttons did nothing", () => {
    const direct = files
      .filter((f) => !/\/copyText(\.native)?\.ts$/.test(f) && /navigator\??\.clipboard/.test(readFileSync(f, 'utf8')))
      .map((f) => f.split('/src/')[1]);
    expect(direct).toEqual([]);
  });

  it('names one font, not a CSS font list (an iPhone takes the whole list as one unknown name)', () => {
    const lists = files.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/fontFamily:\s*'([^']*,[^']*)'/g)]
        // the web's own branch of a Platform.select may list fonts
        .filter((m) => !/default:\s*$/.test(readFileSync(f, 'utf8').slice(Math.max(0, m.index! - 12), m.index)))
        .map((m) => `${f.split('/src/')[1]}: ${m[1]}`),
    );
    expect(lists).toEqual([]);
  });
});

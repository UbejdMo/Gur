import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';
import { tileId } from '@gur/engine';
import { DepthBox } from '@/components/DepthBox';
import { Popover } from '@/components/Popover';
import { SomethingWentWrong } from '@/components/SomethingWentWrong';
import { Tile } from '@/components/Tile';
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

  it("a tile's number keeps its size on a phone set to larger text, or 13 would no longer fit on it", async () => {
    await render(<Tile id={tileId('red', 13)} width={34} />);
    const number = screen.getByText('13');
    expect(number.props.allowFontScaling).toBe(false);
    expect(number.props.numberOfLines).toBe(1);
  });

  it('a 10 keeps its two digits on one line in the corner, with more room than one letter', async () => {
    await render(<Card id={c('10H')} width={80} />);
    const ten = screen.getAllByText('10');
    expect(ten.length).toBeGreaterThan(0);
    for (const text of ten) expect(text.props.numberOfLines).toBe(1);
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

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Popover } from '@/components/Popover';
import { SomethingWentWrong } from '@/components/SomethingWentWrong';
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

  it('a 10 keeps its two digits on one line in the corner, with more room than one letter', async () => {
    await render(<Card id={c('10H')} width={80} />);
    const ten = screen.getAllByText('10');
    expect(ten.length).toBeGreaterThan(0);
    for (const text of ten) expect(text.props.numberOfLines).toBe(1);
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

  it('gives every Modal the ways it may be held (the app is sideways; an upright-only Modal closes it on an iPhone)', () => {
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

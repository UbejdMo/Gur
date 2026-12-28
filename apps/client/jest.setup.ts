// Screens read the safe-area insets (notch, rounded corners). In the app Expo Router provides
// them; in tests the library's own mock stands in, with no insets.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

// The browser's storage, which the web app uses to remember a few choices. The tests run as a
// phone, which has none: a small one in memory stands in.
class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(i: number) {
    return [...this.items.keys()][i] ?? null;
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  clear() {
    this.items.clear();
  }
}
Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });

// The accounts project: unit tests never reach it either. As in the browser tests, `null` here is
// an app without accounts (src/account/config.ts); tests that need accounts give the screen a
// stand-in for `@/account`.
(globalThis as { __GUR_ACCOUNTS__?: null }).__GUR_ACCOUNTS__ = null;

// The game server: unit tests never reach it (the browser tests play against a real one). A line
// that refuses every request at once stands in, so a screen that asks the server something in a
// test is answered straight away and leaves nothing open: a real line kept Jest from ending, and
// CI waited half an hour. Tests that need particular answers give the screen a connection of their own.
jest.mock('socket.io-client', () => ({
  io: () => ({
    connected: false,
    on: () => {},
    emit: (...args: unknown[]) => {
      const reply = args[args.length - 1];
      if (typeof reply === 'function')
        void Promise.resolve().then(() => reply({ ok: false, error: 'No game server in unit tests' }));
    },
    disconnect: () => {},
  }),
}));

// Nor do they reach anything else: a question asked over the network stays without an answer, and
// leaves no timer behind. Tests that need an answer put their own `fetch` in its place.
globalThis.fetch = (() => new Promise(() => {})) as typeof fetch;

// Sounds and vibration (Pishpirik's table): the tests have no speaker and no motor, so these
// stand-ins do nothing. Tests that check which sound plays watch `feel` in `src/pishpirik/feel.ts`.
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ play: () => {}, seekTo: () => Promise.resolve(), remove: () => {} }),
  setAudioModeAsync: () => Promise.resolve(),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// A table asks before a way back leaves it, which takes the app's navigator; tests draw a table on its own.
// `ask-before-back-test.tsx` tries the real one in a small app of its own.
jest.mock('@/hooks/askBeforeBack', () => ({ useAskBeforeBack: () => {} }));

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

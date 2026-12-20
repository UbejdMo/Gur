// A phone has no browser storage, so what the game remembers on the device (the language, the
// options, the vibration switch, the guided game, the seat to go back to) would last only until
// the app is closed. expo-sqlite's stand-in for the browser's localStorage keeps it on the phone,
// so the same code (`globalThis.localStorage`) remembers it there as on the web. Installed first
// of all, from index.ts. On the web: phoneStorage.ts.
import 'expo-sqlite/localStorage/install';

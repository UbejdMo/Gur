// The app's first file (package.json's "main"). What must be in place before any other code
// runs comes first; Expo Router's own entry comes last, as Expo's docs ask.

// What the game remembers on the device (the language, the options, the seat to go back to) is
// read as soon as the app loads: on phones, the store that keeps it must be there first.
import './src/phoneStorage';
// And the crypto that signing in needs, which a phone's JavaScript lacks.
import './src/phoneCrypto';
import 'expo-router/entry';

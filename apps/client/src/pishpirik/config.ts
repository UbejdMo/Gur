/**
 * The hidden switch: Pishpirik is built inside the live Gur app, but nobody sees it until launch.
 * It is on while developing (`pnpm dev`) and in web builds made with EXPO_PUBLIC_PISHPIRIK=1
 * (the browser tests); the live build has it off, so the Pishpirik screens send players back home.
 */
export const PISHPIRIK_ENABLED: boolean =
  (typeof __DEV__ !== 'undefined' && __DEV__) || process.env.EXPO_PUBLIC_PISHPIRIK === '1';

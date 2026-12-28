import { DarkTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { FreshCover, ScreenCover } from '@/components/FreshCover';
import { Invites } from '@/components/Invites';
import { RewardToast } from '@/components/RewardToast';
import { SomethingWentWrong } from '@/components/SomethingWentWrong';
import { keepOfflineCopy } from '@/offlineCopy';
import { wakeServer } from '@/online/reach';
import { colors } from '@/theme';

/**
 * Behind every screen, the room's own dark: if a screen ever takes a moment to draw, the room
 * shows, never the navigator's light grey. (On the web every screen's code comes with the first
 * page, `asyncRoutes` off in app.json, so a tap never waits for a download.)
 */
const roomTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.backdrop, card: colors.backdrop },
};

/**
 * A screen that fails shows what went wrong, with a way to try again and back to the games,
 * instead of the phone app closing at once (or a browser going blank). Expo Router shows this
 * for an error anywhere under the root layout.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <SomethingWentWrong error={error} onRetry={() => void retry()} />;
}

export default function RootLayout() {
  const here = usePathname();
  // The game server may be asleep: start waking it now, before anyone taps to play online.
  useEffect(wakeServer, []);
  // The web game opens with a bad connection too, from the browser's own copy.
  useEffect(keepOfflineCopy, []);
  return (
    <ThemeProvider value={roomTheme}>
      {/* As in a browser: no swiping back (a tile dragged from the left edge of an iPhone went back
          a screen) and no sliding between screens. Every screen has its own way back. */}
      <Stack screenOptions={{ headerShown: false, gestureEnabled: false, animation: 'none' }} />
      {/* A screen comes up at once, under a finger that may still be tapping: a double tap on a door
          would press whatever is behind it. */}
      <FreshCover key={here} goesByItself />
      {/* Over every screen: invitations from friends reach you wherever you are. */}
      <Invites />
      {/* What a game just paid you: coins, a new title, achievements. */}
      <RewardToast />
      {/* And over whatever a panel lay on, when a tap has just closed it. */}
      <ScreenCover />
      <StatusBar style="light" />
    </ThemeProvider>
  );
}

import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Invites } from '@/components/Invites';
import { RewardToast } from '@/components/RewardToast';
import { useBackToYourTable } from '@/online/backToTable';
import { wakeServer } from '@/online/config';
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

export default function RootLayout() {
  // The game server may be asleep: start waking it now, before anyone taps to play online.
  useEffect(wakeServer, []);
  // The app opened again during a game: back to your seat at that table.
  useBackToYourTable();
  return (
    <ThemeProvider value={roomTheme}>
      <Stack screenOptions={{ headerShown: false }} />
      {/* Over every screen: invitations from friends reach you wherever you are. */}
      <Invites />
      {/* What a game just paid you: coins, a new title, achievements. */}
      <RewardToast />
      <StatusBar style="light" />
    </ThemeProvider>
  );
}

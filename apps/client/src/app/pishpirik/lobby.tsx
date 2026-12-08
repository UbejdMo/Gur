import { useCallback } from 'react';
import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { OnlineLobby } from '@/pishpirik/online/OnlinePishpirik';

/**
 * A Pishpirik table online, as Gur's /lobby: its waiting room, then the game. Reloaded, or opened
 * again after the app was closed, it puts you back in your seat; with no seat to go back to, it
 * goes to Pishpirik's first screen.
 */
export default function PishpirikLobby() {
  const home = useCallback(() => router.replace('/pishpirik'), []);
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return <OnlineLobby onHome={home} />;
}

import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { Setup } from '@/pishpirik/Setup';
import { practiceAddress } from '@/pishpirik/settings';

/** Pishpirik against bots: the options first. */
export default function PishpirikBots() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return <Setup onStart={(s) => router.push(practiceAddress(s))} onBack={() => router.replace('/pishpirik')} />;
}

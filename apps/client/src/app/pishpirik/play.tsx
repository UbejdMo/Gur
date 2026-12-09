import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { PishpirikTable } from '@/pishpirik/PishpirikTable';
import { cleanSettings } from '@/pishpirik/settings';
import { FAST_BOTS, usePishpirikPractice } from '@/pishpirik/usePishpirikPractice';

/**
 * A Pishpirik game against bots. The options come in the address (`?mode=teams&target=121&last=1&rr=1&seconds=5`);
 * `?bots=fast` makes the bots play at once and `?timer=0` stops your clock (for tests).
 */
export default function PishpirikPlay() {
  const params = useLocalSearchParams<Record<string, string>>();
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return <Game params={params} />;
}

function Game({ params }: { params: Record<string, string> }) {
  const { seconds, ...settings } = cleanSettings(params);
  const model = usePishpirikPractice({
    settings,
    botDelayMs: params.bots === 'fast' ? FAST_BOTS : seconds * 1000,
    timer: params.timer !== '0',
    cut: params.cut !== '0',
  });
  return <PishpirikTable model={model} onLeave={() => router.replace('/pishpirik')} />;
}

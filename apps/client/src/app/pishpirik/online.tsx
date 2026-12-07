import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { OnlinePishpirik } from '@/pishpirik/online/OnlinePishpirik';

/** Pishpirik with friends, online. Hidden until launch (the switch in src/pishpirik/config.ts). */
export default function PishpirikOnline() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return <OnlinePishpirik onBack={() => router.replace('/pishpirik')} />;
}

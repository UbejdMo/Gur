import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { OnlineEntry } from '@/pishpirik/online/OnlinePishpirik';

/** Pishpirik online: a table with players from everywhere. */
export default function PishpirikOnline() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return (
    <OnlineEntry
      mode="online"
      onBack={() => router.replace('/pishpirik')}
      onLobby={() => router.replace('/pishpirik/lobby')}
    />
  );
}

import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { OnlineEntry } from '@/pishpirik/online/OnlinePishpirik';

/** Pishpirik with friends: a new table, or a friend's by its code. */
export default function PishpirikFriends() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return (
    <OnlineEntry
      mode="friends"
      onBack={() => router.replace('/pishpirik')}
      onLobby={() => router.replace('/pishpirik/lobby')}
    />
  );
}

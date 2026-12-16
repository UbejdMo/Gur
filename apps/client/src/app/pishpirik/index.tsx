import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { PishpirikHome } from '@/pishpirik/Home';

/** Pishpirik's first screen: against bots, with friends, or online (the switch in src/pishpirik/config.ts). */
export default function PishpirikFirstScreen() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return (
    <PishpirikHome
      onBots={() => router.push('/pishpirik/bots')}
      onFriends={() => router.push('/pishpirik/friends')}
      onOnline={() => router.push('/pishpirik/online')}
      onRejoin={() => router.push('/pishpirik/lobby')}
      onRules={() => router.push('/pishpirik/rules')}
      onLearn={() => router.push('/pishpirik/learn')}
      onBack={() => router.replace('/')}
    />
  );
}

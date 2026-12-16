import { Redirect, router } from 'expo-router';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { PishpirikRulebook } from '@/pishpirik/Rulebook';

/** Pishpirik's short rulebook, opened from the box on its first screen. */
export default function PishpirikRules() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return (
    <PishpirikRulebook
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/pishpirik'))}
      onGuided={() => router.push('/pishpirik/learn')}
    />
  );
}

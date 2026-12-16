import { router } from 'expo-router';
import { GurRulebook } from '@/components/GurRulebook';

/** Gur's short rulebook, opened from the box on Gur's first screen. */
export default function GurRules() {
  return (
    <GurRulebook
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/gur'))}
      onGuided={() => router.push('/gur-learn')}
    />
  );
}

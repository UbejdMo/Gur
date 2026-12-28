import { Redirect, router } from 'expo-router';
import { TextLimit, readingMax } from '@/components/Text';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { PishpirikRulebook } from '@/pishpirik/Rulebook';

/** Pishpirik's short rulebook, opened from the box on its first screen. */
export default function PishpirikRules() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return (
    <TextLimit max={readingMax}>
      <PishpirikRulebook
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/pishpirik'))}
        onGuided={() => router.push('/pishpirik/learn')}
      />
    </TextLimit>
  );
}

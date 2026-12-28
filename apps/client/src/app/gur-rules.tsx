import { router } from 'expo-router';
import { TextLimit, readingMax } from '@/components/Text';
import { GurRulebook } from '@/components/GurRulebook';

/** Gur's short rulebook, opened from the box on Gur's first screen. */
export default function GurRules() {
  return (
    <TextLimit max={readingMax}>
      <GurRulebook
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/gur'))}
        onGuided={() => router.push('/gur-learn')}
      />
    </TextLimit>
  );
}

import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Coach } from '@/components/Coach';
import { guidedDone } from '@/hooks/guided';
import { PISHPIRIK_ENABLED } from '@/pishpirik/config';
import { LESSON_STEPS, stepNumber } from '@/pishpirik/guided';
import { PishpirikTable } from '@/pishpirik/PishpirikTable';
import { usePT } from '@/pishpirik/strings';
import { useGuidedPishpirik } from '@/pishpirik/useGuidedPishpirik';
import { useT } from '@/i18n';

/**
 * Pishpirik's guided first game (`/pishpirik/learn`): one deal against one bot with a coach over
 * the table saying what to play (`useGuidedPishpirik`). Offered on Pishpirik's first screen the
 * first time, and from its rulebook; Skip, or leaving the table, ends it at any time.
 */
export default function PishpirikLearn() {
  if (!PISHPIRIK_ENABLED) return <Redirect href="/" />;
  return <Lesson />;
}

function Lesson() {
  const t = useT();
  const pt = usePT();
  const g = useGuidedPishpirik();
  const words = t.guided.pishpirik;

  const leave = () => {
    guidedDone('pishpirik');
    router.replace('/pishpirik');
  };
  const playBots = () => {
    guidedDone('pishpirik');
    router.replace('/pishpirik/bots');
  };

  const refusal = g.refused
    ? g.refused === 'capture' || g.refused === 'pishpirik' || g.refused === 'leave'
      ? words.refused[g.refused]
      : words.refused.other
    : null;

  return (
    <View style={styles.screen}>
      <PishpirikTable model={g.table} onLeave={leave} />
      <Coach
        step={stepNumber(g.table.moves, g.intro)}
        total={LESSON_STEPS}
        text={g.step === 'done' ? words.done : words[g.step]}
        note={refusal}
        onNext={g.step === 'welcome' || g.step === 'table' ? g.next : undefined}
        onSkip={leave}
        actions={
          g.step === 'done'
            ? [
                { label: t.guided.finish, onPress: leave },
                { label: pt.playBots, onPress: playBots },
              ]
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });

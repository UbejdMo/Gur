import { Platform, StyleSheet, View } from 'react-native';
import type { RoundScore } from '@gur/pishpirik';
import { Text } from '@/components/Text';
import { Appear, useCountUp } from './Motion';
import { SideNames } from './SideNames';
import { usePT } from './strings';

/** Handwriting from the device, the way the score is kept on a scrap of paper at the kafana. */
export const hand = Platform.select({
  ios: 'Noteworthy',
  android: 'casual',
  default: '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive',
});

const pencil = '#2B3550';
const redPen = '#B3261E';

/**
 * The score on paper ("hesapi"): a line per round with what each side made, a rule, and the total
 * underlined twice. At the end of the game the winners' totals are circled in red pen.
 */
export function ScorePaper({
  results,
  sides,
  names,
  totals,
  mine,
  winners,
  target,
  delay,
}: {
  results: readonly RoundScore[];
  sides: readonly number[];
  /** Who plays for each side: they head its column. */
  names: readonly (readonly string[])[];
  /** Each side's score now. */
  totals: readonly number[];
  mine: number;
  /** The sides to circle: only at the end of the game. */
  winners: readonly number[];
  /** The score to reach, or null at a one-round table. */
  target: number | null;
  delay: number;
}) {
  const pt = usePT();
  const last = results.at(-1);
  return (
    <Appear delay={delay} style={styles.paper}>
      <View style={styles.margin} pointerEvents="none" />
      <View testID="score-paper" accessibilityLabel={pt.scoreSheet}>
        <View style={styles.headRow}>
          <Text style={styles.title}>{pt.scoreSheet}</Text>
          {target !== null && <Text style={styles.target}>{pt.upTo(target)}</Text>}
        </View>
        <View style={[styles.row, styles.ruled]}>
          <Text style={styles.no} />
          {sides.map((s) => (
            <SideNames key={s} names={names[s]!} style={[styles.name, s === mine && styles.mine]} />
          ))}
        </View>
        {results.map((round, i) => (
          <View key={i} style={[styles.row, styles.ruled]}>
            <Text style={styles.no}>{i + 1}.</Text>
            {sides.map((s) => (
              <Text
                key={s}
                style={[styles.cell, styles.line, round === last && styles.fresh, round.voided && styles.voided]}
              >
                {round.voided ? '—' : round.sides[s]!.total}
              </Text>
            ))}
          </View>
        ))}
        <View style={[styles.row, styles.totalRow]}>
          <Text style={styles.no}>Σ</Text>
          {sides.map((s) => (
            <View key={s} style={styles.cellBox}>
              <View style={styles.underlined}>
                <Total to={totals[s]!} from={totals[s]! - (last?.sides[s]!.total ?? 0)} delay={delay} />
                <View style={[styles.stroke, styles.strokeOne]} />
                <View style={[styles.stroke, styles.strokeTwo]} />
                {winners.includes(s) && <View style={styles.circle} pointerEvents="none" testID="circled" />}
              </View>
            </View>
          ))}
        </View>
      </View>
    </Appear>
  );
}

function Total({ to, from, delay }: { to: number; from: number; delay: number }) {
  const shown = useCountUp(to, from, delay + 150);
  return (
    <Text style={styles.total} accessibilityLabel={String(to)}>
      {shown}
    </Text>
  );
}

const styles = StyleSheet.create({
  paper: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#F4ECD8',
    backgroundImage:
      'radial-gradient(ellipse at 30% 20%, rgba(255, 255, 255, 0.5) 0%, rgba(0, 0, 0, 0) 60%), linear-gradient(170deg, rgba(120, 90, 40, 0.06), rgba(120, 90, 40, 0.14))',
    borderRadius: 3,
    paddingVertical: 8,
    paddingRight: 12,
    paddingLeft: 30,
    transform: [{ rotate: '-1.2deg' }],
    boxShadow: '2px 6px 14px rgba(0, 0, 0, 0.45)',
  },
  margin: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 22,
    width: 1,
    backgroundColor: 'rgba(179, 38, 30, 0.45)',
  },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: hand, color: pencil, fontSize: 17, fontWeight: '700' },
  target: { fontFamily: hand, color: pencil, fontSize: 13, opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  ruled: { borderBottomWidth: 1, borderBottomColor: 'rgba(70, 110, 170, 0.28)' },
  no: { width: 24, marginLeft: -26, fontFamily: hand, color: pencil, fontSize: 12, opacity: 0.6, textAlign: 'right' },
  cell: { flex: 1, textAlign: 'center', fontFamily: hand, color: pencil },
  cellBox: { flex: 1, alignItems: 'center' },
  name: { fontFamily: hand, color: pencil, fontSize: 13 },
  mine: { color: '#1F4FA0' },
  line: { fontSize: 16 },
  fresh: { fontWeight: '700' },
  voided: { opacity: 0.5 },
  totalRow: { paddingTop: 6, paddingBottom: 2 },
  // Underlined twice, by hand.
  underlined: { paddingHorizontal: 8, paddingBottom: 6 },
  stroke: { position: 'absolute', height: 1.5, borderRadius: 1, backgroundColor: pencil },
  strokeOne: { left: 2, right: 0, bottom: 4, transform: [{ rotate: '-1.5deg' }] },
  strokeTwo: { left: 0, right: 3, bottom: 0, transform: [{ rotate: '1deg' }] },
  total: { fontFamily: hand, color: pencil, fontSize: 21, fontWeight: '700', textAlign: 'center' },
  circle: {
    position: 'absolute',
    top: -5,
    bottom: -7,
    left: -6,
    right: -6,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: redPen,
    transform: [{ rotate: '-8deg' }, { scaleX: 1.08 }],
  },
});

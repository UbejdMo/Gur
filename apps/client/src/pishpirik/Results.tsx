import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { cardId, seatsOf, sideCountOf } from '@gur/pishpirik';
import { Text } from '@/components/Text';
import { FreshCover } from '@/components/FreshCover';
import { isThemeId } from '@/cosmetics/themes';
import { Card } from './Card';
import { brassButton, ink, leatherButton, material, serif } from './look';
import type { PishpirikTableModel } from './model';
import { Appear, GoldLeaf, Pop, useCountUp } from './Motion';
import { ScorePaper } from './ScorePaper';
import { SideNames } from './SideNames';
import { usePT } from './strings';
import { useInsetPadding } from '@/hooks/insets';

/** A headline with more letters than this names a player, or two with long names: smaller, so it keeps to a line or two. */
const LONG_HEADLINE = 18;

/**
 * The results after a round, with card points (rule 16.6), and the winner at the end of the game:
 * a leather scorecard with a brass edge. The rows arrive one by one and the totals count up;
 * winning the game brings down gold leaf.
 */
export function Results({ model, onHome }: { model: PishpirikTableModel; onHome: () => void }) {
  const pt = usePT();
  const clear = useInsetPadding(10);
  // A sideways phone has little height: a smaller title, no crown, closer rows, so the buttons stay on screen.
  const { height, width } = useWindowDimensions();
  const short = height < 560;
  // An upright phone in a browser: without the ornaments the end of a game fits, with its buttons.
  const plain = height < 700;
  // A sideways phone is wide: the paper goes beside the scorecard instead of under it.
  const beside = short && width >= 640;
  const { view, names } = model;
  const result = view.results.at(-1);
  if (!result) return null;
  const sides = Array.from({ length: sideCountOf(view.settings.mode) }, (_, s) => s);
  const sideNames = (s: number) => seatsOf(view.settings.mode, s).map((seat) => names[seat]!);
  const sideLabel = (s: number) => sideNames(s).join(' & ');
  // A public table's one round is the end too, and its winners come with the model.
  const winners = model.tableWinners ?? view.winners;
  const over = view.status === 'over' || !!model.tableWinners;
  const rematch = model.rematch ?? null;
  const youWon = winners.includes(view.side);
  // The game's winner shows off their cards to everyone: yours when you won, theirs otherwise
  // (Classic for guests and bots).
  const winnerSeat = over && winners.length > 0 ? seatsOf(view.settings.mode, winners[0]!)[0]! : null;
  const showcaseRaw =
    winnerSeat === null ? null : youWon ? (model.theme ?? 'classic') : (model.looks?.[winnerSeat]?.cards ?? 'classic');
  const showcase = isThemeId(showcaseRaw) ? showcaseRaw : null;
  const headline = !over
    ? pt.roundOver(view.roundNumber)
    : youWon
      ? winners.length > 1
        ? pt.youShare
        : pt.youWin
      : winners.length > 1
        ? pt.sharedWinners(winners.map(sideLabel).join(', '))
        : pt.winner(sideLabel(winners[0]!));

  const rows: { label: string; value: (s: number) => string }[] = [
    { label: pt.cardsRow, value: (s) => String(result.sides[s]!.cards) },
    { label: pt.cardPoints, value: (s) => String(result.sides[s]!.cardPoints) },
    { label: pt.majority, value: (s) => (result.sides[s]!.majority ? `+${result.sides[s]!.majority}` : '–') },
    {
      label: pt.pishpiriks,
      value: (s) => {
        const x = result.sides[s]!;
        const knocked = x.cancelledPishpiriks + x.cancelledJackPishpiriks;
        const made = x.pishpirikPoints ? `+${x.pishpirikPoints}` : '–';
        return knocked ? `${made} (${pt.knockedDown(knocked)})` : made;
      },
    },
  ];
  const step = 110;

  return (
    <View style={styles.overlay} testID="results">
      {over && youWon && <GoldLeaf />}
      <ScrollView contentContainerStyle={[styles.scroll, clear]} style={styles.scrollBox}>
        <Pop from={0.88} style={[styles.panel, short && styles.panelShort]}>
          <View style={styles.frame} pointerEvents="none" />
          {over && !plain && (
            <Pop from={2.4}>
              <Text style={styles.crown} testID="results-crown">
                ♛
              </Text>
            </Pop>
          )}
          {over && !short && showcase && (
            <Pop from={1.6}>
              <View style={styles.showcase} testID={`showcase-${showcase}`} aria-hidden>
                <Card width={34} rotate={-12} themeId={showcase} />
                <Card id={cardId('spades', 13)} width={34} themeId={showcase} />
                <Card id={cardId('hearts', 1)} width={34} rotate={12} themeId={showcase} />
              </View>
            </Pop>
          )}
          <Text
            style={[
              styles.title,
              over && styles.titleOver,
              headline.length > LONG_HEADLINE && styles.titleLong,
              short && styles.titleShort,
            ]}
            accessibilityRole="header"
          >
            {headline}
          </Text>
          <View style={[styles.rule, (short || (over && plain)) && styles.hidden]}>
            <View style={styles.ruleLine} />
            <Text style={styles.ruleMark}>◆</Text>
            <View style={styles.ruleLine} />
          </View>
          {result.voided && <Text style={styles.note}>{pt.voided}</Text>}
          <View style={[styles.scoreArea, beside && styles.scoreAreaBeside]}>
            <View style={[styles.table, beside && styles.tableBeside]}>
              <View style={[styles.row, styles.headRow]}>
                <Text style={[styles.cell, styles.labelCell]} />
                {sides.map((s) => (
                  <SideNames
                    key={s}
                    names={sideNames(s)}
                    crowned={winners.includes(s)}
                    style={[styles.head, s === view.side && styles.mine]}
                  />
                ))}
              </View>
              {rows.map((row, i) => (
                <Appear key={row.label} delay={150 + i * step} style={[styles.row, short && styles.rowShort]}>
                  <Text style={[styles.cell, styles.labelCell]}>{row.label}</Text>
                  {sides.map((s) => (
                    <Text key={s} style={[styles.cell, styles.value]}>
                      {row.value(s)}
                    </Text>
                  ))}
                </Appear>
              ))}
              <Appear delay={150 + rows.length * step} style={[styles.row, styles.rowStrong, short && styles.rowShort]}>
                <Text style={[styles.cell, styles.labelCell, styles.labelStrong]}>{pt.roundPoints}</Text>
                {sides.map((s) => (
                  <Counted key={s} to={result.sides[s]!.total} from={0} delay={150 + rows.length * step} />
                ))}
              </Appear>
            </View>
            <View style={beside && styles.paperBeside}>
              <ScorePaper
                results={view.results}
                sides={sides}
                names={sides.map(sideNames)}
                totals={sides.map((s) => view.sides[s]!.score)}
                mine={view.side}
                winners={over ? winners : []}
                target={model.tableWinners ? null : view.settings.target}
                delay={150 + (rows.length + 1) * step}
              />
            </View>
          </View>
          {/* Online, the next round also starts by itself; only the host can start it sooner. */}
          {!over && model.nextRoundIn !== undefined && model.nextRoundIn !== null && (
            <Text style={styles.note} testID="next-round-in">
              {pt.nextRoundIn(model.nextRoundIn)}
            </Text>
          )}
          {over && model.canAdvance === false && <Text style={styles.note}>{pt.waitingHostNext}</Text>}
          {over && rematch && (
            <Text style={styles.note} testID="rematch-status" accessibilityLiveRegion="polite">
              {rematch.of < 2
                ? pt.rematchAlone
                : rematch.asked
                  ? pt.rematchWaiting(rematch.count, rematch.of)
                  : rematch.count > 0
                    ? pt.rematchWanted(rematch.count, rematch.of)
                    : ''}
            </Text>
          )}
          <View style={styles.buttons}>
            <Pressable style={[styles.button, leatherButton]} onPress={onHome} accessibilityRole="button">
              <Text style={styles.quietText}>{pt.home}</Text>
            </Pressable>
            {model.canAdvance !== false && (
              <Pressable
                // With a rematch on offer, a new table is the quieter choice beside it.
                style={[styles.button, over && rematch ? leatherButton : brassButton]}
                onPress={over ? model.playAgain : model.nextRound}
                accessibilityRole="button"
                testID={over ? 'play-again' : 'next-round'}
              >
                <Text style={over && rematch ? styles.quietText : styles.goldText}>
                  {over ? (model.playAgainLabel ?? pt.playAgain) : pt.nextRound}
                </Text>
              </Pressable>
            )}
            {over && rematch && (
              <Pressable
                style={[styles.button, brassButton, (rematch.asked || rematch.of < 2) && styles.disabled]}
                onPress={rematch.ask}
                disabled={rematch.asked || rematch.of < 2}
                accessibilityRole="button"
                accessibilityState={{ disabled: rematch.asked || rematch.of < 2 }}
                testID="rematch"
              >
                <Text style={styles.goldText}>{pt.rematch}</Text>
              </Pressable>
            )}
          </View>
        </Pop>
      </ScrollView>
      <FreshCover />
    </View>
  );
}

/** A score in the table that counts up from where it was. */
function Counted({ to, from, delay }: { to: number; from: number; delay: number }) {
  const shown = useCountUp(to, from, delay + 150);
  return (
    <Text style={[styles.cell, styles.value, styles.valueStrong]} accessibilityLabel={String(to)}>
      {shown}
    </Text>
  );
}

const styles = StyleSheet.create({
  showcase: { flexDirection: 'row', alignSelf: 'center', gap: 2, marginBottom: 2 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(5, 4, 3, 0.72)' },
  scrollBox: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 10 },
  panel: {
    backgroundColor: '#1E1712',
    backgroundImage: `radial-gradient(ellipse at 50% 0%, rgba(255, 210, 140, 0.12) 0%, rgba(0, 0, 0, 0) 60%), ${material.panel}`,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 10,
    borderWidth: 1.5,
    borderColor: ink.brass,
    maxWidth: 640,
    width: '100%',
    alignItems: 'center',
    boxShadow: '0px 24px 60px rgba(0, 0, 0, 0.7), 0px 0px 0px 4px rgba(212, 174, 98, 0.15)',
  },
  panelShort: { paddingVertical: 8, gap: 4 },
  titleShort: { fontSize: 18 },
  hidden: { display: 'none' },
  rowShort: { paddingVertical: 2 },
  frame: {
    ...StyleSheet.absoluteFill,
    margin: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 174, 98, 0.25)',
  },
  crown: {
    color: ink.brassLight,
    fontSize: 34,
    lineHeight: 38,
    textShadowColor: 'rgba(255, 214, 120, 0.8)',
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  title: { color: ink.ivory, fontSize: 22, fontWeight: '700', textAlign: 'center', fontFamily: serif },
  titleOver: { fontSize: 28, color: ink.brassLight },
  titleLong: { fontSize: 21 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '60%' },
  ruleLine: { flex: 1, height: 1, backgroundColor: 'rgba(212, 174, 98, 0.4)' },
  ruleMark: { color: ink.brass, fontSize: 8 },
  note: { color: ink.ivoryMuted, fontSize: 13, textAlign: 'center' },
  scoreArea: { width: '100%', gap: 12 },
  scoreAreaBeside: { flexDirection: 'row', alignItems: 'center' },
  table: { width: '100%' },
  tableBeside: { flex: 1.3, width: 'auto' },
  paperBeside: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(212, 174, 98, 0.12)',
    paddingVertical: 5,
  },
  headRow: { alignItems: 'flex-end' },
  rowStrong: { backgroundColor: 'rgba(212, 174, 98, 0.08)' },
  cell: { flex: 1, textAlign: 'center', color: ink.ivory, fontSize: 13 },
  labelCell: { flex: 1.2, textAlign: 'left', color: ink.ivoryMuted, paddingLeft: 6 },
  labelStrong: { color: ink.ivory, fontWeight: '700' },
  head: { color: ink.ivory, fontSize: 13, fontFamily: serif },
  mine: { color: ink.brassLight },
  value: { fontWeight: '600' },
  valueStrong: { fontWeight: '800', fontSize: 15 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6 },
  disabled: { opacity: 0.5 },
  button: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 11 },
  quietText: { color: ink.ivory, fontWeight: '700', fontSize: 15 },
  goldText: { color: '#2A1E05', fontWeight: '800', fontSize: 15, letterSpacing: 0.3 },
});

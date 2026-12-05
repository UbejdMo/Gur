import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { seatsOf, sideCountOf } from '@gur/pishpirik';
import { colors } from '@/theme';
import { cardColors } from './Card';
import type { PishpirikTableModel } from './model';
import { usePT } from './strings';

/** The results after a round, with card points (rule 16.6), and the winner at the end of the game. */
export function Results({ model, onHome }: { model: PishpirikTableModel; onHome: () => void }) {
  const pt = usePT();
  const { view, names } = model;
  const result = view.results.at(-1);
  if (!result) return null;
  const sides = Array.from({ length: sideCountOf(view.settings.mode) }, (_, s) => s);
  const sideLabel = (s: number) =>
    seatsOf(view.settings.mode, s)
      .map((seat) => names[seat]!)
      .join(' & ');
  const over = view.status === 'over';
  const youWon = view.winners.includes(view.side);
  const headline = !over
    ? pt.roundOver(view.roundNumber)
    : youWon
      ? view.winners.length > 1
        ? pt.youShare
        : pt.youWin
      : view.winners.length > 1
        ? pt.sharedWinners(view.winners.map(sideLabel).join(', '))
        : pt.winner(sideLabel(view.winners[0]!));

  const rows: { label: string; value: (s: number) => string; strong?: boolean }[] = [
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
    { label: pt.roundPoints, value: (s) => String(result.sides[s]!.total), strong: true },
    { label: pt.total, value: (s) => String(view.sides[s]!.score), strong: true },
  ];

  return (
    <View style={styles.overlay} testID="results">
      <ScrollView contentContainerStyle={styles.scroll} style={styles.scrollBox}>
        <View style={styles.panel}>
          {over && <Text style={styles.crown}>♛</Text>}
          <Text style={[styles.title, over && styles.titleOver]} accessibilityRole="header">
            {headline}
          </Text>
          {result.voided && <Text style={styles.note}>{pt.voided}</Text>}
          <View style={styles.table}>
            <View style={styles.row}>
              <Text style={[styles.cell, styles.labelCell]} />
              {sides.map((s) => (
                <Text
                  key={s}
                  style={[
                    styles.cell,
                    styles.head,
                    s === view.side && styles.mine,
                    view.winners.includes(s) && styles.winner,
                  ]}
                  numberOfLines={2}
                >
                  {sideLabel(s)}
                </Text>
              ))}
            </View>
            {rows.map((row) => (
              <View key={row.label} style={[styles.row, row.strong && styles.rowStrong]}>
                <Text style={[styles.cell, styles.labelCell]} numberOfLines={1}>
                  {row.label}
                </Text>
                {sides.map((s) => (
                  <Text key={s} style={[styles.cell, styles.value, row.strong && styles.valueStrong]}>
                    {row.value(s)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
          <View style={styles.buttons}>
            <Pressable style={[styles.button, styles.quiet]} onPress={onHome} accessibilityRole="button">
              <Text style={styles.quietText}>{pt.home}</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.gold]}
              onPress={over ? model.playAgain : model.nextRound}
              accessibilityRole="button"
              testID={over ? 'play-again' : 'next-round'}
            >
              <Text style={styles.goldText}>{over ? pt.playAgain : pt.nextRound}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  scrollBox: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 10 },
  panel: {
    backgroundColor: colors.backdropPanel,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 10,
    borderWidth: 2,
    borderColor: cardColors.gold,
    maxWidth: 640,
    width: '100%',
    alignItems: 'center',
    boxShadow: '0px 16px 48px rgba(0, 0, 0, 0.5)',
  },
  crown: { color: cardColors.gold, fontSize: 30, lineHeight: 32 },
  title: { color: colors.text, fontSize: 20, fontWeight: '900', textAlign: 'center' },
  titleOver: { fontSize: 26, color: cardColors.gold },
  note: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  table: { width: '100%' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.07)',
    paddingVertical: 4,
  },
  rowStrong: { backgroundColor: 'rgba(242, 193, 78, 0.08)' },
  cell: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 13 },
  labelCell: { flex: 1.4, textAlign: 'left', color: colors.textMuted, paddingLeft: 6 },
  head: { fontWeight: '800', fontSize: 13 },
  mine: { color: colors.accent },
  winner: { textDecorationLine: 'underline' },
  value: { fontWeight: '600' },
  valueStrong: { fontWeight: '900', fontSize: 15 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  button: { borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10 },
  quiet: { backgroundColor: colors.backdrop, borderWidth: 1, borderColor: colors.panelEdge },
  quietText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  gold: { backgroundColor: cardColors.gold },
  goldText: { color: '#2A1E05', fontWeight: '900', fontSize: 15 },
});

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { PlayerView } from '@gur/engine';
import type { SeatLook } from '@gur/server/protocol';
import { Text } from '@/components/Text';
import { ThemeContext, isThemeId } from '@/cosmetics/themes';
import { CloseMoment } from './CloseMoment';
import { FreshCover } from './FreshCover';
import { useInsetPadding } from '@/hooks/insets';
import { Tile } from './Tile';
import { brassButton, colors, leatherButton, leatherPanel, serif } from '@/theme';
import { strings, useT } from '@/i18n';
import type { Strings } from '@/i18n';

type Props = {
  /** Your view of the game once a round is over. */
  view: PlayerView;
  /** The name shown for each seat. */
  names: readonly string[];
  /**
   * The main button, if you have one: "Play again", "Next round", "Rematch"... `quiet` once
   * you asked and wait for the others: it rests as leather, and pressing it does nothing.
   */
  primary?: { label: string; onPress: () => void; quiet?: boolean } | null;
  /** A second, quieter choice beside it: the leader's "Back to the lobby" after a match. */
  extra?: { label: string; onPress: () => void } | null;
  /** A line under the points: what happens next, or who everyone is waiting for. */
  note?: string | null;
  /** The label of the button that leaves the table. */
  menuLabel?: string;
  onMenu: () => void;
  /** What each seat brings: a closer's hand is shown in their own tiles (a showcase for everyone). */
  looks?: readonly (SeatLook | null)[];
};

export function resultTitle(view: PlayerView, names: readonly string[], t: Strings = strings()): string {
  const result = view.results.at(-1)!;
  const you = view.seat;
  if (result.reason === 'stockOut') {
    if (result.winners.length > 1) return t.results.sharedWin;
    return result.winners[0] === you ? t.results.youWinStock : t.results.winsStock(names[result.winners[0]!]!);
  }
  const who = result.winners[0] === you ? t.results.youClosed : t.results.closed(names[result.winners[0]!]!);
  return result.double ? t.results.double(who) : `${who}!`;
}

/** Who won the whole match, in words, once its last round is over. */
export function matchTitle(view: PlayerView, names: readonly string[], t: Strings = strings()): string | null {
  if (view.status !== 'matchOver' || view.settings.rounds === 1) return null;
  if (view.matchWinners.length > 1) return t.results.matchShared(view.matchWinners.map((s) => names[s]!));
  return view.matchWinners[0] === view.seat
    ? t.results.youWinMatch
    : t.results.winsMatch(names[view.matchWinners[0]!]!);
}

/**
 * End of a round: who won, everyone's points (lowest wins), and the winning hand.
 * In a match of several rounds it also shows the running totals.
 */
/**
 * A closed hand is everyone's to admire in the closer's own tiles: theirs when another player
 * closed (Classic for guests and bots), yours when you did.
 */
export function ResultsOverlay(props: Props) {
  const result = props.view.results.at(-1);
  const closer = result?.reason === 'close' ? result.winners[0] : undefined;
  const showcase =
    closer === undefined || closer === props.view.seat ? null : (props.looks?.[closer]?.tiles ?? 'classic');
  if (showcase === null) return <Results {...props} />;
  return (
    <ThemeContext.Provider value={isThemeId(showcase) ? showcase : 'classic'}>
      <Results {...props} />
    </ThemeContext.Provider>
  );
}

function Results({ view, names, primary, extra, note, menuLabel, onMenu }: Props) {
  const t = useT();
  const result = view.results.at(-1)!;
  const winner = result.winners[0]!;
  const match = view.settings.rounds > 1;
  const order = result.scores
    .map((s, i) => ({ seat: i, score: s, total: view.players[i]!.total }))
    .sort((a, b) => (match ? a.total - b.total : a.score - b.score));
  const overall = matchTitle(view, names, t);
  // A phone on its side has little height: points on the left, the winning hand on the right,
  // and the buttons always in view under both.
  const screen = useWindowDimensions();
  const low = screen.height < 520 && screen.width > screen.height;
  const clear = useInsetPadding(low ? 8 : 16);
  // Someone closed: that moment first (CloseMoment), then the points.
  const [moment, setMoment] = useState(result.reason === 'close');
  if (moment) return <CloseMoment view={view} headline={resultTitle(view, names, t)} onDone={() => setMoment(false)} />;

  return (
    <View style={[styles.overlay, low && styles.overlayLow, clear]} testID="results">
      <View style={[styles.card, low && styles.cardLow]}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.body, low && styles.bodyLow]}
          testID="results-body"
        >
          <View style={[styles.column, low && styles.columnLow]}>
            <Text style={[styles.title, low && styles.titleLow]} accessibilityRole="header">
              {resultTitle(view, names, t)}
            </Text>
            {match && (
              <Text style={[styles.round, low && styles.roundLow]} testID="round-count">
                {overall ?? t.results.roundOf(view.round.number, view.settings.rounds)}
              </Text>
            )}

            <View style={styles.table}>
              {match && (
                <View style={styles.row}>
                  <Text style={[styles.name, styles.head]}>{t.results.player}</Text>
                  <Text style={[styles.score, styles.head]}>{t.results.round}</Text>
                  <Text style={[styles.score, styles.head]}>{t.results.total}</Text>
                </View>
              )}
              {order.map(({ seat, score, total }) => (
                <View key={seat} style={styles.row}>
                  <Text style={[styles.name, result.winners.includes(seat) && styles.winner]} numberOfLines={1}>
                    {result.winners.includes(seat) ? '★ ' : ''}
                    {seat === view.seat && names[seat] !== t.common.you
                      ? `${names[seat]}${t.common.youMark}`
                      : names[seat]}
                  </Text>
                  <Text style={[styles.score, result.winners.includes(seat) && styles.winner]} testID={`score-${seat}`}>
                    {score}
                  </Text>
                  {match && (
                    <Text style={styles.score} testID={`total-${seat}`}>
                      {total}
                    </Text>
                  )}
                </View>
              ))}
            </View>
            <Text style={styles.hint}>{t.results.lowestWins}</Text>
          </View>
          <View style={[styles.column, low && styles.columnLow]}>
            {result.reason === 'close' && (
              <>
                <Text style={[styles.label, low && styles.labelLow]}>
                  {winner === view.seat ? t.results.yourHand : t.results.hand(names[winner]!)}
                </Text>
                <View style={styles.hand}>
                  {(view.players[winner]!.groups ?? []).map((g) => (
                    <View key={g.join('-')} style={styles.group}>
                      {g.map((t) => (
                        <Tile key={t} id={t} width={32} />
                      ))}
                    </View>
                  ))}
                </View>
              </>
            )}

            {note && (
              <Text style={styles.note} testID="results-note">
                {note}
              </Text>
            )}
          </View>
        </ScrollView>

        <View style={[styles.buttons, low && styles.buttonsLow]}>
          {primary && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !!primary.quiet }}
              aria-disabled={!!primary.quiet}
              onPress={primary.quiet ? undefined : primary.onPress}
              style={[styles.button, !primary.quiet && styles.primary]}
              testID="results-primary"
            >
              <Text style={primary.quiet ? styles.secondaryText : styles.primaryText}>{primary.label}</Text>
            </Pressable>
          )}
          {extra && (
            <Pressable accessibilityRole="button" onPress={extra.onPress} style={styles.button}>
              <Text style={styles.secondaryText}>{extra.label}</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={onMenu} style={styles.button}>
            <Text style={styles.secondaryText}>{menuLabel ?? t.results.menu}</Text>
          </Pressable>
        </View>
      </View>
      <FreshCover />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  overlayLow: { padding: 8 },
  card: {
    ...leatherPanel,
    borderRadius: 18,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    gap: 10,
  },
  cardLow: { maxWidth: 820, paddingVertical: 12, paddingHorizontal: 18, gap: 8 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 10 },
  bodyLow: { flexDirection: 'row', gap: 20 },
  column: { gap: 10 },
  columnLow: { flex: 1, gap: 6 },
  titleLow: { fontSize: 18, textAlign: 'left' },
  roundLow: { textAlign: 'left' },
  title: { fontSize: 24, fontWeight: '700', color: colors.accentLight, textAlign: 'center', fontFamily: serif },
  table: { gap: 6, marginTop: 4 },
  round: { fontSize: 14, fontWeight: '700', color: colors.textMuted, textAlign: 'center', marginTop: -4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 16, color: colors.text, fontFamily: serif },
  score: { minWidth: 56, textAlign: 'right', fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  head: { fontSize: 12, color: colors.accent, textTransform: 'uppercase', letterSpacing: 1 },
  note: { fontSize: 14, color: colors.text, textAlign: 'center', marginTop: 4 },
  winner: { fontWeight: '800', color: colors.accentLight },
  hint: { fontSize: 12, color: colors.textMuted },
  label: { fontSize: 13, color: colors.accent, textTransform: 'uppercase', letterSpacing: 1, marginTop: 6 },
  labelLow: { marginTop: 0 },
  hand: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  group: { flexDirection: 'row', gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 8 },
  buttonsLow: { marginTop: 0 },
  button: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 22, ...leatherButton },
  primary: { ...brassButton },
  primaryText: { fontWeight: '900', color: colors.cardText, fontSize: 16 },
  secondaryText: { fontWeight: '700', color: colors.text, fontSize: 16 },
});

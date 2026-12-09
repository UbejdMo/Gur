import { createContext, useContext, useEffect, useId, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { seatsOf } from '@gur/pishpirik';
import type { PlayerView } from '@gur/pishpirik';
import { Card } from './Card';
import { ink, serif } from './look';
import type { PishpirikTableModel } from './model';
import type { PishpirikStrings } from './strings';

/**
 * The touches of a real table in a kafana: the plis on the last winner, the turn clock as a
 * glass of çaj, the deck cut before the deal, "the last cards!", and the bots' lines.
 */

const native = Platform.OS !== 'web';

// ---------- the plis ----------

/** The white felt cap of the last game's winner, sitting on their medallion. */
export function Plis({ size, label }: { size: number; label: string }) {
  const id = useId().replace(/:/g, '');
  const w = size * 0.92;
  const h = w * 0.62;
  return (
    <View
      style={[styles.plis, { width: w, height: h, top: -h * 0.62, left: (size - w) / 2 }]}
      accessible
      accessibilityLabel={label}
      testID="plis"
    >
      <Svg width={w} height={h} viewBox="0 0 40 25">
        <Defs>
          <LinearGradient id={`felt${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.6" stopColor="#EFEADF" />
            <Stop offset="1" stopColor="#D6CDBB" />
          </LinearGradient>
        </Defs>
        {/* the dome, its rim sitting on the head, and the soft seam of the felt */}
        <Path d="M3 22 C3 9 11 2 20 2 C29 2 37 9 37 22 Z" fill={`url(#felt${id})`} stroke="#BFB5A1" strokeWidth={0.8} />
        <Ellipse cx={20} cy={22} rx={17.5} ry={2.6} fill="#CFC6B3" />
        <Path d="M10 8 C14 5 26 5 30 8" stroke="rgba(150, 138, 115, 0.45)" strokeWidth={0.7} fill="none" />
      </Svg>
    </View>
  );
}

// ---------- the turn clock: a glass of çaj ----------

/**
 * Your turn clock as a tulip glass of çaj on its saucer: the tea goes down as the time runs out,
 * and turns red in the last seconds.
 */
export function CajGlass({
  left,
  total,
  label,
  height = 34,
}: {
  left: number;
  total: number;
  label: string;
  height?: number;
}) {
  const id = useId().replace(/:/g, '');
  const low = left <= 5;
  const fraction = Math.max(0, Math.min(1, left / total));
  // The tea fills the glass from its foot (y 35) up to just under the rim (y 7).
  const top = 35 - 28 * fraction;
  const glass =
    'M4 3 C4 10 8 13.5 8 18.5 C8 22 5 24.5 5 29.5 C5 33.5 7 35.5 9.5 35.5 L14.5 35.5 C17 35.5 19 33.5 19 29.5 C19 24.5 16 22 16 18.5 C16 13.5 20 10 20 3 Z';
  return (
    <View accessible accessibilityLabel={label} testID="clock" style={{ height, width: (height * 24) / 40 }}>
      <Svg width={(height * 24) / 40} height={height} viewBox="0 0 24 40">
        <Defs>
          <ClipPath id={`glass${id}`}>
            <Path d={glass} />
          </ClipPath>
          <LinearGradient id={`tea${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={low ? '#E2453A' : '#D9772B'} />
            <Stop offset="1" stopColor={low ? '#8E1712' : '#8A2E0E'} />
          </LinearGradient>
        </Defs>
        <Path d={glass} fill="rgba(255, 255, 255, 0.12)" />
        <Rect x={0} y={top} width={24} height={40 - top} fill={`url(#tea${id})`} clipPath={`url(#glass${id})`} />
        <Path d={glass} fill="none" stroke={low ? '#FF9C8F' : 'rgba(255, 248, 235, 0.85)'} strokeWidth={1.1} />
        {/* the saucer: red, with a thin gold rim, as in every kafana */}
        <Ellipse cx={12} cy={37.6} rx={11} ry={2.2} fill="#B5231E" stroke="#E3B341" strokeWidth={0.6} />
      </Svg>
    </View>
  );
}

// ---------- the bots' lines ----------

export type Speech = { id: number; text: string } | null;

/**
 * Now and then a bot says something over its place: on its own pishpirik, on yours, on a rrëzim,
 * on a big take, and when the game ends. The line follows from what happened, so every player at an
 * online table sees the same one.
 */
export function useBotLines(model: PishpirikTableModel, pt: PishpirikStrings): Record<number, Speech> {
  const { view, moves, bots } = model;
  const [said, setSaid] = useState<{ key: string; seat: number; text: string; id: number } | null>(null);
  const isBot = (seat: number) => bots?.[seat] === true;
  const over = view.status === 'over' || !!model.tableWinners;

  let next: { key: string; seat: number; text: string } | null = null;
  if (bots) {
    const pick = (lines: readonly string[]) => lines[moves % lines.length]!;
    const last = view.lastPlay;
    const otherSideBot = (side: number) => view.players.findIndex((p, seat) => isBot(seat) && p.side !== side);
    if (over) {
      const winners = model.tableWinners ?? view.winners;
      const winner = view.players.findIndex((p, seat) => isBot(seat) && winners.includes(p.side));
      const loser = view.players.findIndex((p, seat) => isBot(seat) && !winners.includes(p.side));
      if (winner >= 0) next = { key: `over:${view.roundNumber}`, seat: winner, text: pick(pt.botLines.won) };
      else if (loser >= 0) next = { key: `over:${view.roundNumber}`, seat: loser, text: pick(pt.botLines.lost) };
    } else if (last) {
      const side = view.players[last.seat]!.side;
      if (last.knockedDown && isBot(last.seat)) {
        next = { key: `m${moves}`, seat: last.seat, text: pick(pt.botLines.knock) };
      } else if (last.knockedDown && otherSideBot(side) >= 0) {
        next = { key: `m${moves}`, seat: otherSideBot(side), text: pick(pt.botLines.knocked) };
      } else if (last.pishpirik && isBot(last.seat)) {
        next = { key: `m${moves}`, seat: last.seat, text: pick(pt.botLines.pishpirik) };
      } else if (last.pishpirik && otherSideBot(side) >= 0) {
        next = { key: `m${moves}`, seat: otherSideBot(side), text: pick(pt.botLines.theirPishpirik) };
      } else if (last.takenCount >= 6 && isBot(last.seat)) {
        next = { key: `m${moves}`, seat: last.seat, text: pick(pt.botLines.bigTake) };
      }
    }
  }
  // A new line: remembered while rendering, so it stays up after the next card is played.
  if (next && next.key !== said?.key) setSaid({ ...next, id: (said?.id ?? 0) + 1 });
  if (!said) return {};
  return { [said.seat]: { id: said.id, text: said.text } };
}

// ---------- the last cards ----------

/** "The last cards!": a few seconds when the last deal of the round comes. */
export function useLastCards(view: PlayerView, ms = 2800): boolean {
  const [before, setBefore] = useState(view.stockCount);
  const [shownFor, setShownFor] = useState<number | null>(null);
  // The deck has just run out: the last deal is in the hands.
  if (before !== view.stockCount) {
    setBefore(view.stockCount);
    if (before > 0 && view.stockCount === 0 && view.status === 'playing') setShownFor(view.roundNumber);
  }
  const active = shownFor === view.roundNumber;
  useEffect(() => {
    if (!active) return;
    const id = setTimeout(() => setShownFor(-1), ms);
    return () => clearTimeout(id);
  }, [active, ms]);
  return active && view.status === 'playing';
}

export function LastCardsPlate({ pt }: { pt: PishpirikStrings }) {
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(rise, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: native,
    }).start();
  }, [rise]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.lastCards,
        {
          opacity: rise,
          transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
        },
      ]}
      testID="last-cards"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.lastCardsTitle}>{pt.lastCards}</Text>
      <Text style={styles.lastCardsHint}>{pt.lastCardsHint}</Text>
    </Animated.View>
  );
}

// ---------- the end of the round ----------

/** How long the last card stays on the table before the results come up. */
export const ROUND_END_PAUSE_MS = 3000;

/**
 * When the last card of a round is played, the results wait a moment so everyone sees it: the last
 * take, a last pishpirik, who gets the cards left on the table. Only for a round watched while it was
 * played: a table opened on the results (a reload) shows them at once.
 */
export function useRoundEndPause(view: PlayerView, ms = ROUND_END_PAUSE_MS): { paused: boolean; reveal: () => void } {
  const ended = view.status !== 'playing';
  const [watched, setWatched] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  if (!ended && (watched !== view.roundNumber || revealed)) {
    setWatched(view.roundNumber);
    setRevealed(false);
  }
  const paused = ended && watched === view.roundNumber && !revealed;
  useEffect(() => {
    if (!paused) return;
    const id = setTimeout(() => setRevealed(true), ms);
    return () => clearTimeout(id);
  }, [paused, ms]);
  return { paused, reveal: () => setRevealed(true) };
}

/** During that moment: the last take, and where the cards left on the table went. A tap goes on to the score. */
export function RoundEndPlate({
  view,
  names,
  pt,
  cardWidth,
  onDone,
}: {
  view: PlayerView;
  names: readonly string[];
  pt: PishpirikStrings;
  cardWidth: number;
  onDone: () => void;
}) {
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(rise, {
      toValue: 1,
      duration: 420,
      delay: 350,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: native,
    }).start();
  }, [rise]);
  const who = (seat: number) => (seat === view.seat ? pt.you : names[seat]!);
  const last = view.lastPlay;
  const left = view.leftovers ?? null;
  const takers = left
    ? seatsOf(view.settings.mode, left.side)
        .map((seat) => (seat === view.seat ? pt.youObject : names[seat]!))
        .join(' & ')
    : '';
  const line = last && last.takenCount > 0 ? pt.lastTake(who(last.seat)) : null;
  return (
    <Animated.View
      style={[
        styles.lastCards,
        styles.roundEnd,
        {
          opacity: rise,
          transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
        },
      ]}
      testID="round-end"
    >
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={pt.toScore}
        style={styles.roundEndPress}
      >
        <Text style={styles.lastCardsTitle} accessibilityLiveRegion="polite">
          {pt.roundEnds}
        </Text>
        {line && <Text style={styles.lastCardsHint}>{line}</Text>}
        {left && (
          <>
            <Text style={styles.lastCardsHint} testID="leftovers">
              {pt.leftoversTo(left.cards.length, takers)}
            </Text>
            <View style={styles.leftoverCards}>
              {left.cards.slice(-6).map((id, i) => (
                <Card key={id} id={id} width={cardWidth} style={{ marginLeft: i === 0 ? 0 : -cardWidth * 0.45 }} />
              ))}
            </View>
          </>
        )}
        <Text style={styles.roundEndTap}>{pt.toScore}</Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------- the cut ----------

export type Ritual = {
  phase: 'shuffle' | 'cut' | 'cutting';
  /** Who cuts: the player before the dealer, as at a real table. */
  cutter: number;
  /** You cut, against the bots: the deck waits for your tap (a moment at most). */
  yours: boolean;
  cut: () => void;
  /** The bots game: the table waits for the cut. Online: a quick picture over the deck. */
  holding: boolean;
};

/** While the bots game waits for the cut, the hands and the pile are not dealt yet. */
export const DealingContext = createContext<Ritual | null>(null);
export const useDealing = () => useContext(DealingContext);

/**
 * At the start of every round the dealer shuffles and the player before them cuts, before a card
 * is dealt. It is only a picture: the deal is already shuffled (online, by the server). Against
 * the bots the table waits, and when you are the one who cuts, you tap the deck (or it cuts
 * itself after a moment); online the game never waits, so it is a quick picture over the deck.
 */
export function useDealRitual(model: PishpirikTableModel): Ritual | null {
  const { view } = model;
  const holding = model.cut === true && model.hold !== undefined;
  const n = view.players.length;
  const cutter = (view.dealer - 1 + n) % n;
  const yours = holding && cutter === view.seat;
  // A round nobody has played in yet: the deck is cut before it.
  // A table that starts from a fixed deal (cut: false) skips it.
  const fresh = model.cut !== false && view.status === 'playing' && view.lastPlay === null;
  const key = `${view.roundNumber}`;
  const [state, setState] = useState<{ key: string; phase: Ritual['phase'] | 'done' } | null>(null);
  const phase = state?.key === key ? state.phase : fresh ? 'shuffle' : 'done';

  const hold = model.hold;
  const speed = holding ? 1 : 0.55;
  useEffect(() => {
    if (phase === 'done') {
      hold?.(false);
      return;
    }
    if (holding) hold?.(true);
    const after = (ms: number, then: Ritual['phase'] | 'done') => {
      const id = setTimeout(() => setState({ key, phase: then }), ms * speed);
      return () => clearTimeout(id);
    };
    if (phase === 'shuffle') return after(950, 'cut');
    // Yours: a tap cuts; after a few seconds the deck cuts itself.
    if (phase === 'cut') return after(yours ? 3500 : 650, 'cutting');
    return after(600, 'done');
  }, [phase, key, holding, yours, speed, hold]);
  // The table closes in the middle of a cut: the bots carry on.
  useEffect(() => () => hold?.(false), [hold]);

  if (phase === 'done') return null;
  return { phase, cutter, yours, holding, cut: () => setState({ key, phase: 'cutting' }) };
}

/** The deck in the middle of the table: shuffled by the dealer, then cut in two. */
export function DeckCut({
  ritual,
  width,
  names,
  dealer,
  you,
  pt,
}: {
  ritual: Ritual;
  width: number;
  names: readonly string[];
  dealer: number;
  you: number;
  pt: PishpirikStrings;
}) {
  const [riffle] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const height = width * 1.4;
  const { phase } = ritual;
  useEffect(() => {
    if (phase === 'shuffle') {
      riffle.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(riffle, {
            toValue: 1,
            duration: 230,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: native,
          }),
          Animated.timing(riffle, {
            toValue: 0,
            duration: 230,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: native,
          }),
        ]),
        { iterations: 2 },
      ).start();
    }
    if (phase === 'cutting') {
      Animated.timing(lift, {
        toValue: 1,
        duration: 520,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: native,
      }).start();
    }
  }, [phase, riffle, lift]);

  // The cut: the top half comes off to the side, then the rest goes on top of it.
  const half = (top: boolean) => (
    <Animated.View
      style={[
        styles.half,
        { width: width + 6, height: height + 6 },
        phase === 'shuffle' && {
          transform: [
            { translateX: riffle.interpolate({ inputRange: [0, 1], outputRange: [0, (top ? -1 : 1) * width * 0.62] }) },
          ],
        },
        phase === 'cutting' && {
          transform: top
            ? [
                {
                  translateX: lift.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0, width * 1.05, width * 1.05],
                  }),
                },
                {
                  translateY: lift.interpolate({
                    inputRange: [0, 0.25, 0.5, 1],
                    outputRange: [0, -height * 0.18, 0, 0],
                  }),
                },
              ]
            : [
                { translateX: lift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, width * 1.05] }) },
                {
                  translateY: lift.interpolate({
                    inputRange: [0, 0.5, 0.75, 1],
                    outputRange: [0, 0, -height * 0.18, 0],
                  }),
                },
              ],
        },
      ]}
    >
      {[0, 1, 2].map((i) => (
        <Card key={i} width={width} style={{ position: 'absolute', left: i * 1.2, top: (top ? 0 : 4) + i * -1.4 }} />
      ))}
    </Animated.View>
  );

  const words =
    phase === 'shuffle'
      ? pt.shuffles(dealer === you ? null : names[dealer]!)
      : ritual.yours && phase === 'cut'
        ? pt.cutYours
        : ritual.cutter === you
          ? pt.youCut
          : pt.cuts(names[ritual.cutter]!);
  return (
    <View style={styles.cut} testID="deck-cut">
      <Pressable
        onPress={ritual.yours && phase === 'cut' ? ritual.cut : undefined}
        disabled={!(ritual.yours && phase === 'cut')}
        accessibilityRole={ritual.yours && phase === 'cut' ? 'button' : undefined}
        accessibilityLabel={ritual.yours && phase === 'cut' ? pt.cutYours : undefined}
        style={[
          styles.cutDeck,
          { width: width * 2.2, height: height + 16 },
          ritual.yours && phase === 'cut' && styles.cutReady,
        ]}
        testID="cut-deck"
      >
        {half(true)}
        {half(false)}
      </Pressable>
      <Text style={styles.cutWords} accessibilityLiveRegion="polite">
        {words}
      </Text>
    </View>
  );
}

/** Online the game never waits: the cut is a small picture over the deck while the cards come in. */
export function QuickCut({
  ritual,
  width,
  names,
  you,
  pt,
}: {
  ritual: Ritual;
  width: number;
  names: readonly string[];
  you: number;
  pt: PishpirikStrings;
}) {
  return (
    <View style={styles.quick} pointerEvents="none" testID="deck-cut">
      <Text style={styles.quickWords}>{ritual.cutter === you ? pt.youCut : pt.cuts(names[ritual.cutter]!)}</Text>
      <View style={{ width: width * 1.6, height: width * 1.4 + 10 }}>
        <View style={[styles.half, { left: 0 }]}>
          <Card width={width} />
        </View>
        <View style={[styles.half, { left: width * 0.62, top: -4 }]}>
          <Card width={width} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plis: { position: 'absolute', zIndex: 3 },
  roundEnd: { zIndex: 16 },
  roundEndPress: { alignItems: 'center', gap: 4 },
  leftoverCards: { flexDirection: 'row', marginTop: 4 },
  roundEndTap: {
    color: ink.brassLight,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginTop: 2,
    opacity: 0.85,
  },
  lastCards: {
    position: 'absolute',
    alignSelf: 'center',
    // Low on the felt: the seats' speech bubbles are near the top.
    bottom: '9%',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(24, 16, 10, 0.88)',
    borderWidth: 1.5,
    borderColor: ink.brass,
    boxShadow: '0px 10px 26px rgba(0, 0, 0, 0.55)',
    zIndex: 15,
  },
  lastCardsTitle: { color: ink.brassLight, fontFamily: serif, fontSize: 22, fontWeight: '700' },
  lastCardsHint: { color: ink.ivoryMuted, fontSize: 13, textAlign: 'center' },
  cut: { alignItems: 'center', justifyContent: 'center', gap: 10, flex: 1 },
  cutDeck: { alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  cutReady: { boxShadow: '0px 0px 0px 2px rgba(243, 218, 156, 0.7), 0px 0px 22px rgba(243, 218, 156, 0.45)' },
  half: { position: 'absolute' },
  cutWords: {
    color: ink.ivory,
    fontFamily: serif,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
  quick: {
    position: 'absolute',
    alignSelf: 'center',
    top: '30%',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(24, 16, 10, 0.72)',
    zIndex: 14,
  },
  quickWords: { color: ink.ivory, fontSize: 13, fontWeight: '700' },
});

// ---------- the hidden cards, turned over ----------

/** A card dealt face down that turns over: its back narrows away, then its face opens up. */
export function FlipIn({ index, width, children }: { index: number; width: number; children: React.ReactNode }) {
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(turn, {
      toValue: 1,
      duration: 520,
      delay: 250 + index * 380,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: native,
    }).start();
  }, [turn, index]);
  return (
    <View style={{ width, height: width * 1.4 }}>
      <Animated.View
        style={[
          flip.side,
          { transform: [{ scaleX: turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }) }] },
        ]}
        aria-hidden
      >
        <Card width={width} />
      </Animated.View>
      <Animated.View
        style={[
          flip.side,
          { transform: [{ scaleX: turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }) }] },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const flip = StyleSheet.create({ side: { position: 'absolute', left: 0, top: 0 } });

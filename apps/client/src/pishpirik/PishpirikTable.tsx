import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { JACK_PISHPIRIK_POINTS, PISHPIRIK_POINTS, seatsOf } from '@gur/pishpirik';
import type { CardId, PlayerView } from '@gur/pishpirik';
import { Avatar } from '@/components/Avatar';
import { avatarColor, initialOf } from '@/components/PlayerPanel';
import { colors } from '@/theme';
import { CapturedPile, PishpirikChips } from './Captured';
import { CARD_RATIO, Card, cardColors, cardShort } from './Card';
import { seatsAround } from './model';
import { SWEEP_MS, Sparks, Sweep, Thrown, pileSeat, seatDirection } from './Motion';
import type { PishpirikTableModel } from './model';
import { Results } from './Results';
import { usePT } from './strings';
import type { PishpirikStrings } from './strings';

type Props = { model: PishpirikTableModel; onLeave: () => void };

/** The colour of a side: in teams one colour per team, otherwise the seat's own colour. */
export function sideColor(view: PlayerView, seat: number): string {
  return view.settings.mode === 'teams' ? avatarColor(view.players[seat]!.side === 0 ? 0 : 2) : avatarColor(seat);
}

/** The name of a side: the player's, or both partners' in teams. */
export function sideName(view: PlayerView, names: readonly string[], side: number): string {
  return seatsOf(view.settings.mode, side)
    .map((seat) => names[seat]!)
    .join(' & ');
}

/** A small, steady tilt for each card on the pile, so it looks tossed rather than lined up; small enough to keep every corner readable. */
function tilt(id: CardId): number {
  return (((id * 37) % 7) - 3) * 0.6;
}

/** The Pishpirik table, drawn from one player's view. Works for 2, 3 and 4 players and every screen size. */
export function PishpirikTable({ model, onLeave }: Props) {
  const pt = usePT();
  const { width: W, height: H } = useWindowDimensions();
  const { view, names } = model;
  const landscape = W > H;
  const short = landscape && H < 560;
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Your cards: as big as the screen allows; they overlap in a fan, so they can be large.
  const handWidth = Math.floor(
    short ? Math.min(88, (H * 0.27) / CARD_RATIO) : landscape ? Math.min(120, H * 0.17) : Math.min(100, (W - 40) / 3.5),
  );
  const around = seatsAround(view.seat, view.players.length);
  const opponents = [around.left, around.across, around.right].filter((s): s is number => s !== null);

  // Captured cards lie on the felt next to their player, as at a real table, wherever there is
  // room: not on short screens, and not beside the narrow seats of an upright phone with 3 or 4 players.
  const stackedSeats = !landscape && opponents.length > 1;
  const pilesOnFelt = !short;
  const feltPileW = Math.round(handWidth * (landscape ? 0.42 : 0.36));
  const seat = (s: number, where: 'top' | 'side') => {
    const side = view.players[s]!.side;
    const outside = pilesOnFelt && !stackedSeats && pileSeat(view, side) === s;
    const place = (
      <Seat
        key={s}
        view={view}
        names={names}
        seat={s}
        compact={short || !landscape}
        slim={short && where === 'top'}
        stacked={stackedSeats || (short && where === 'side')}
        pileOutside={outside}
        pt={pt}
      />
    );
    if (!outside) return place;
    return (
      <View key={s} style={where === 'top' ? styles.seatWithPileRow : styles.seatWithPileCol}>
        {place}
        <CapturedPile view={view} side={side} cardW={feltPileW} pt={pt} />
      </View>
    );
  };

  return (
    <View style={styles.root} testID="pishpirik-table">
      <View style={[styles.felt, short && styles.feltShort]}>
        <View style={styles.feltInner}>
          {landscape ? (
            <>
              <View style={[styles.topRow, short && styles.topRowShort]}>
                {around.across !== null && seat(around.across, 'top')}
              </View>
              <View style={styles.middleRow}>
                <View style={styles.sideCol}>{around.left !== null && seat(around.left, 'side')}</View>
                <Center model={model} handWidth={handWidth} pt={pt} landscape yourPileOnFelt={pilesOnFelt} />
                <View style={styles.sideCol}>{around.right !== null && seat(around.right, 'side')}</View>
              </View>
            </>
          ) : (
            <>
              <View style={styles.portraitSeats}>{opponents.map((s) => seat(s, 'top'))}</View>
              <Center model={model} handWidth={handWidth} pt={pt} landscape={false} yourPileOnFelt={pilesOnFelt} />
            </>
          )}
        </View>
        <Pressable
          style={styles.leave}
          onPress={() => setConfirmLeave(true)}
          accessibilityRole="button"
          accessibilityLabel={pt.leave}
          testID="leave"
        >
          <Text style={styles.leaveText}>✕</Text>
        </Pressable>
        {pilesOnFelt && (
          <View style={styles.yourPile}>
            <CapturedPile view={view} side={view.side} cardW={feltPileW} pt={pt} />
          </View>
        )}
        <PishpirikBanner model={model} pt={pt} />
        <HiddenCards model={model} pt={pt} short={short} />
      </View>

      <View style={[styles.bottom, landscape && styles.bottomWide]}>
        <View style={[styles.youCol, landscape && { width: short ? 220 : 280 }]}>
          <YouPanel model={model} pt={pt} compact={short} pileInside={!pilesOnFelt} />
          <Status model={model} pt={pt} compact={short} />
        </View>
        <Hand model={model} cardWidth={handWidth} pt={pt} />
      </View>

      {(view.status === 'roundOver' || view.status === 'over') && <Results model={model} onHome={onLeave} />}
      {confirmLeave && (
        <View style={styles.overlay}>
          <View style={styles.dialog} accessibilityRole="alert">
            <Text style={styles.dialogTitle}>{pt.leaveQuestion}</Text>
            <View style={styles.dialogButtons}>
              <Pressable
                style={[styles.button, styles.buttonQuiet]}
                onPress={() => setConfirmLeave(false)}
                accessibilityRole="button"
              >
                <Text style={styles.buttonQuietText}>{pt.stay}</Text>
              </Pressable>
              <Pressable style={[styles.button, styles.buttonDanger]} onPress={onLeave} accessibilityRole="button">
                <Text style={styles.buttonText}>{pt.leaveYes}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

/** Cards held face down, fanned like a hand. */
function MiniHand({ count, width }: { count: number; width: number }) {
  const spread = 9;
  const step = width * 0.42;
  const total = width + Math.max(0, count - 1) * step;
  return (
    <View style={{ width: total + 4, height: width * CARD_RATIO + 4 }}>
      {Array.from({ length: count }, (_, i) => {
        const angle = count > 1 ? -spread + (2 * spread * i) / (count - 1) : 0;
        const lift = Math.abs(angle) * 0.12;
        return (
          <Card key={i} width={width} rotate={angle} style={{ position: 'absolute', left: i * step, top: lift + 2 }} />
        );
      })}
    </View>
  );
}

/** Another player's place: picture, name, score, their cards face down, their captures. */
function Seat({
  view,
  names,
  seat,
  compact,
  slim,
  stacked,
  pileOutside,
  pt,
}: {
  view: PlayerView;
  names: readonly string[];
  seat: number;
  compact: boolean;
  slim: boolean;
  /** Name on top, cards and captures below: for upright phones and the sides of short screens. */
  stacked?: boolean;
  /** The captured cards lie on the felt beside this place, not in it. */
  pileOutside?: boolean;
  pt: PishpirikStrings;
}) {
  const player = view.players[seat]!;
  const turn = view.status === 'playing' && view.current === seat;
  const partner = view.settings.mode === 'teams' && player.side === view.side;
  // In teams one partner's place holds the team's captured cards.
  const holdsPile = pileSeat(view, player.side) === seat;
  const captures = (cardW: number) =>
    holdsPile ? (
      <View style={styles.captures}>
        {!pileOutside && <CapturedPile view={view} side={player.side} cardW={cardW} pt={pt} />}
        <PishpirikChips view={view} side={player.side} />
      </View>
    ) : null;
  const name = (
    <Text style={[styles.seatName, compact && styles.seatNameSmall]} numberOfLines={1}>
      {names[seat]}
      {partner ? ' ★' : ''}
    </Text>
  );
  const avatar = (
    <Avatar
      name={initialOf(names[seat]!)}
      url={null}
      size={slim ? 24 : compact ? 28 : 34}
      color={sideColor(view, seat)}
    />
  );
  if (slim) {
    return (
      <View style={[styles.seat, styles.seatSlim, turn && styles.seatTurn]} testID={`seat-${seat}`}>
        {avatar}
        {name}
        <Text style={styles.seatScore}>{pt.score(view.sides[player.side]!.score)}</Text>
        <MiniHand count={player.cardCount} width={13} />
        {captures(18)}
      </View>
    );
  }
  if (stacked) {
    return (
      <View style={[styles.seat, styles.seatStacked, turn && styles.seatTurn]} testID={`seat-${seat}`}>
        <View style={styles.seatHead}>
          {avatar}
          <View style={styles.seatNames}>
            {name}
            <Text style={styles.seatScore}>{pt.score(view.sides[player.side]!.score)}</Text>
          </View>
        </View>
        <View style={[styles.seatHead, styles.wrap]}>
          {player.cardCount > 0 && <MiniHand count={player.cardCount} width={14} />}
          {captures(24)}
        </View>
        {turn && <ThinkingDots />}
      </View>
    );
  }
  return (
    <View style={[styles.seat, turn && styles.seatTurn]} testID={`seat-${seat}`}>
      <View style={styles.seatHead}>
        {avatar}
        <View style={styles.seatNames}>
          {name}
          <Text style={styles.seatScore}>{pt.score(view.sides[player.side]!.score)}</Text>
        </View>
        <MiniHand count={player.cardCount} width={compact ? 18 : 22} />
      </View>
      {captures(compact ? 26 : 32)}
      {turn && <ThinkingDots />}
    </View>
  );
}

function ThinkingDots() {
  return (
    <View style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.dot} />
      ))}
    </View>
  );
}

/** The middle of the table: the deck and the pile. */
function Center({
  model,
  handWidth,
  pt,
  landscape,
  yourPileOnFelt,
}: {
  model: PishpirikTableModel;
  handWidth: number;
  pt: PishpirikStrings;
  landscape: boolean;
  /** Your captured cards lie in the felt's bottom-left corner (else in your panel, below the felt). */
  yourPileOnFelt: boolean;
}) {
  const { view } = model;
  // Until the space is measured (the first frame, or tests), assume a medium-sized table.
  const [measured, setSize] = useState<{ w: number; h: number } | null>(null);
  const size = measured ?? { w: handWidth * 6, h: handWidth * CARD_RATIO * 2 };
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((old) =>
      old && Math.abs(old.w - width) < 1 && Math.abs(old.h - height) < 1 ? old : { w: width, h: height },
    );
  };
  // Table cards are a little smaller than your own, and must fit the space the felt leaves.
  const fit = Math.min(handWidth * 0.9, (size.h * 0.62) / CARD_RATIO, size.w / 5);
  const cardW = Math.max(30, Math.floor(fit));
  const deckW = Math.floor(cardW * 0.82);
  const pileW = Math.max(cardW, size.w - deckW - 56);

  return (
    <View style={styles.center} onLayout={onLayout}>
      {measured && (
        <View
          pointerEvents="none"
          style={[
            styles.ring,
            { width: Math.min(size.w * 0.92, size.h * 2.4), height: Math.min(size.h * 0.86, size.w * 0.5) },
          ]}
        >
          <Text style={styles.ringText}>PISHPIRIK</Text>
        </View>
      )}
      <View style={styles.centerRow}>
        <Deck view={view} width={deckW} pt={pt} />
        <Pile
          model={model}
          cardW={cardW}
          maxW={pileW}
          maxH={size.h}
          pt={pt}
          // How far a card travels from a seat to the pile, and back to a seat's captured cards.
          toward={(seat) => {
            const d = seatDirection(view, seat, landscape);
            return { x: d.x * size.w * 0.5, y: d.y * size.h * 0.8 };
          }}
          collectAt={(side) => {
            if (side === view.side && yourPileOnFelt) return { x: -size.w * 0.55, y: size.h * 0.5 };
            const d = seatDirection(view, pileSeat(view, side), landscape);
            return { x: d.x * size.w * 0.5, y: d.y * size.h * 0.8 };
          }}
        />
      </View>
    </View>
  );
}

function Deck({ view, width, pt }: { view: PlayerView; width: number; pt: PishpirikStrings }) {
  const layers = Math.min(4, Math.ceil(view.stockCount / 8));
  return (
    <View style={styles.deck} testID="deck" accessibilityLabel={pt.deck(view.stockCount)}>
      <View style={{ width: width + 6, height: width * CARD_RATIO + 6 }}>
        {view.stockCount === 0 ? (
          <View style={[styles.emptySlot, { width, height: width * CARD_RATIO, borderRadius: width * 0.09 }]} />
        ) : (
          Array.from({ length: layers }, (_, i) => (
            <Card key={i} width={width} style={{ position: 'absolute', left: i * 1.5, top: -i * 1.5 }} />
          ))
        )}
      </View>
      <Text style={styles.deckText}>{pt.deck(view.stockCount)}</Text>
    </View>
  );
}

type Capture = { id: number; cards: CardId[]; backs: number; seat: number; side: number; pishpirik: boolean };

/**
 * The pile (rule 16.2): the top card whole, the cards under it overlapped so only their corner
 * shows, in more rows when it grows. The hidden cards peek out below. A card played lands with a
 * throw from its player; a capture is swept off to the capturer's cards.
 */
function Pile({
  model,
  cardW,
  maxW,
  maxH,
  pt,
  toward,
  collectAt,
}: {
  model: PishpirikTableModel;
  cardW: number;
  maxW: number;
  maxH: number;
  pt: PishpirikStrings;
  /** From a seat to the pile, in points: where a thrown card comes from. */
  toward: (seat: number) => { x: number; y: number };
  /** From the pile to where a side's captured cards lie. */
  collectAt: (side: number) => { x: number; y: number };
}) {
  const { view } = model;
  const cards = view.pile;
  const cardH = cardW * CARD_RATIO;
  const step = cardW * 0.27; // just the corner: rank and suit
  const perRow = Math.max(1, Math.floor((maxW - cardW) / step) + 1);
  const rows = Math.max(1, Math.ceil(cards.length / perRow));
  const rowStep = rows > 1 ? Math.max(cardH * 0.3, Math.min(cardH * 0.4, (maxH - 24 - cardH) / (rows - 1))) : 0;
  const longest = Math.min(Math.max(1, cards.length), perRow);
  const offsetX = view.hiddenCount > 0 ? cardW * 0.3 : 0;
  const width = Math.max(offsetX + cardW + (longest - 1) * step, cardW * 1.3);
  const height = cardH + (rows - 1) * rowStep;

  // A new capture: remember it while rendering, so the sweep plays out even as play goes on.
  const last = view.lastPlay;
  const captureId = last && last.takenCount > 0 ? model.moves : null;
  const [seen, setSeen] = useState<number | null>(captureId);
  const [sweep, setSweep] = useState<Capture | null>(null);
  if (last && captureId !== null && captureId !== seen) {
    setSeen(captureId);
    setSweep({
      id: captureId,
      cards: last.taken.slice(last.tookHidden && last.taken.length === last.takenCount ? 3 : 0),
      backs: last.tookHidden ? 3 : 0,
      seat: last.seat,
      side: view.players[last.seat]!.side,
      pishpirik: last.pishpirik !== null,
    });
  }
  const sweepId = sweep?.id ?? null;
  useEffect(() => {
    if (sweepId === null) return;
    const id = setTimeout(() => setSweep((s) => (s?.id === sweepId ? null : s)), SWEEP_MS);
    return () => clearTimeout(id);
  }, [sweepId]);

  const thrown = last && last.takenCount === 0 ? last.card : null;
  return (
    <View style={styles.pileBox} testID="pile">
      <View style={{ width, height }}>
        {cards.length === 0 && view.hiddenCount === 0 && !sweep && (
          <View
            style={[styles.emptySlot, styles.pileSlot, { width: cardW, height: cardH, borderRadius: cardW * 0.09 }]}
          />
        )}
        {Array.from({ length: view.hiddenCount }, (_, i) => (
          <Card
            key={`h${i}`}
            width={cardW}
            rotate={-10 + i * 6}
            style={{ position: 'absolute', left: i * 4, top: 2 + i * 2 }}
          />
        ))}
        {cards.map((id, n) => {
          const top = n === cards.length - 1;
          return (
            <Thrown
              key={id}
              from={top && id === thrown ? toward(last!.seat) : null}
              style={{
                position: 'absolute',
                left: offsetX + (n % perRow) * step,
                top: Math.floor(n / perRow) * rowStep,
              }}
            >
              <Card
                id={id}
                width={cardW}
                rotate={top ? tilt(id) * 2 : tilt(id)}
                testID={top ? 'pile-top' : 'pile-card'}
                style={top ? styles.pileTop : undefined}
              />
            </Thrown>
          );
        })}
        {sweep && (
          <View style={{ position: 'absolute', left: width / 2, top: cardH / 2, width: 0, height: 0 }}>
            <Sweep
              key={sweep.id}
              cards={sweep.cards}
              backs={sweep.backs}
              cardW={cardW}
              from={toward(sweep.seat)}
              to={collectAt(sweep.side)}
              pishpirik={sweep.pishpirik}
            />
          </View>
        )}
      </View>
      {view.hiddenCount > 0 && <Text style={styles.pileNote}>{pt.hiddenUnder(view.hiddenCount)}</Text>}
    </View>
  );
}

/** Your own place: score, captures, and the clock while it is your turn. */
function YouPanel({
  model,
  pt,
  compact,
  pileInside,
}: {
  model: PishpirikTableModel;
  pt: PishpirikStrings;
  compact: boolean;
  /** Your captured cards are shown here (on short screens), not on the felt. */
  pileInside: boolean;
}) {
  const { view } = model;
  const turn = model.yourTurn;
  return (
    <View style={[styles.you, turn && styles.seatTurn, compact && styles.youCompact]} testID="you">
      <Avatar
        name={initialOf(pt.you)}
        url={model.avatars?.[view.seat] ?? null}
        size={compact ? 28 : 36}
        color={sideColor(view, view.seat)}
      />
      <View style={styles.youBody}>
        <View style={styles.youLine}>
          <Text style={styles.seatName}>{pt.you}</Text>
          <Text style={styles.seatScore}>{pt.score(view.sides[view.side]!.score)}</Text>
        </View>
        <PishpirikChips view={view} side={view.side} />
        {model.secondsLeft !== null && (
          <View style={styles.clock} accessibilityLabel={pt.secondsLeft(model.secondsLeft)} testID="clock">
            <View
              style={[
                styles.clockFill,
                { width: `${(model.secondsLeft / model.totalSeconds) * 100}%` },
                model.secondsLeft <= 5 && styles.clockLow,
              ]}
            />
          </View>
        )}
      </View>
      {pileInside && <CapturedPile view={view} side={view.side} cardW={compact ? 20 : 28} pt={pt} />}
    </View>
  );
}

function logLine(view: PlayerView, names: readonly string[], pt: PishpirikStrings): string | null {
  const last = view.lastPlay;
  if (!last) return null;
  const you = last.seat === view.seat;
  const card = cardShort(last.card);
  if (last.takenCount === 0) return you ? pt.youPlayed(card) : pt.played(names[last.seat]!, card);
  return `${you ? pt.youPlayed(card) : pt.played(names[last.seat]!, card)} · ${you ? pt.youTook(last.takenCount) : pt.took(names[last.seat]!, last.takenCount)}`;
}

function Status({ model, pt, compact }: { model: PishpirikTableModel; pt: PishpirikStrings; compact: boolean }) {
  const { view, names, selected } = model;
  const log = logLine(view, names, pt);
  const main =
    view.status !== 'playing'
      ? null
      : model.yourTurn
        ? selected !== null
          ? pt.playIt(cardShort(selected))
          : pt.yourTurn
        : pt.waitingFor(names[view.current]!);
  return (
    <View style={[styles.status, compact && styles.statusCompact]} testID="status">
      {log && (
        <Text style={styles.statusLog} numberOfLines={1}>
          {log}
        </Text>
      )}
      {main && <Text style={[styles.statusMain, compact && styles.statusMainCompact]}>{main}</Text>}
      {model.message && <Text style={styles.statusError}>{model.message}</Text>}
    </View>
  );
}

/** Your cards, held in a fan like a real hand. Tap one to pick it (it slides up), tap again or Play to play it. */
function Hand({ model, cardWidth, pt }: { model: PishpirikTableModel; cardWidth: number; pt: PishpirikStrings }) {
  const { view, selected } = model;
  const n = view.hand.length;
  const cardH = cardWidth * CARD_RATIO;
  const step = cardWidth * 0.64;
  const spread = 6; // degrees between two cards
  const mid = (n - 1) / 2;
  const width = cardWidth + Math.max(0, n - 1) * step;
  // Room above for a picked card to slide up, and below for the outer cards' tilt and drop.
  const lift = cardWidth * 0.24;
  const below = cardWidth * 0.2;
  return (
    <View style={[styles.handArea, { minHeight: cardH + lift + below }]}>
      <View style={{ width, height: cardH + lift + below }} testID="hand">
        {view.hand.map((id, i) => {
          const off = i - mid;
          return (
            <Card
              key={id}
              id={id}
              width={cardWidth}
              rotate={off * spread}
              selected={selected === id}
              onPress={() => model.tap(id)}
              testID="hand-card"
              style={[
                styles.handCard,
                { left: i * step, top: lift + off * off * cardWidth * 0.03, transformOrigin: '50% 110%' },
              ]}
            />
          );
        })}
      </View>
      {model.yourTurn && selected !== null && (
        <Pressable
          style={[styles.button, styles.playButton]}
          onPress={() => model.play(selected)}
          accessibilityRole="button"
          testID="play"
        >
          <Text style={styles.buttonDarkText}>{pt.play}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The hidden cards, for whoever may see them, with "Show opponents" for the player who took them (rules 9.2 and 9.3). */
function HiddenCards({ model, pt, short }: { model: PishpirikTableModel; pt: PishpirikStrings; short: boolean }) {
  const { view, names } = model;
  const hidden = view.hidden;
  const key = hidden && hidden.cards ? `${view.roundNumber}:${hidden.shown}` : null;
  const [closed, setClosed] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    const id = setTimeout(() => setClosed(key), 7000);
    return () => clearTimeout(id);
  }, [key]);
  if (!hidden || !hidden.cards || key === closed || view.status !== 'playing') return null;
  const mine = hidden.seat === view.seat;
  return (
    <View
      style={[styles.hiddenPanel, short && styles.hiddenPanelShort]}
      testID="hidden-cards"
      accessibilityRole="summary"
    >
      <Text style={styles.hiddenTitle}>{mine ? pt.hiddenCards : pt.hiddenOf(names[hidden.seat]!)}</Text>
      <View style={styles.hiddenRow}>
        {hidden.cards.map((id) => (
          <Card key={id} id={id} width={short ? 26 : 40} />
        ))}
      </View>
      <View style={styles.hiddenButtons}>
        {model.view.canShowHidden ? (
          <Pressable
            style={[styles.button, styles.buttonGold]}
            onPress={model.showHidden}
            accessibilityRole="button"
            testID="show-hidden"
          >
            <Text style={styles.buttonDarkText}>{pt.showOpponents}</Text>
          </Pressable>
        ) : hidden.shown ? (
          <Text style={styles.hiddenNote}>{pt.shownToAll}</Text>
        ) : null}
        <Pressable
          onPress={() => setClosed(key)}
          accessibilityRole="button"
          accessibilityLabel="✕"
          style={styles.hiddenClose}
        >
          <Text style={styles.leaveText}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** The big gold moment: "Pishpirik! +10" over the table, for its full time even when play goes on. */
function PishpirikBanner({ model, pt }: { model: PishpirikTableModel; pt: PishpirikStrings }) {
  const last = model.view.lastPlay;
  const event = last?.pishpirik ? { id: model.moves, kind: last.pishpirik, seat: last.seat } : null;
  const [seen, setSeen] = useState(-1);
  const [active, setActive] = useState<{ id: number; kind: 'normal' | 'jack'; seat: number } | null>(null);
  // A new pishpirik: remember it while rendering, so it stays up after the next card is played.
  if (event && event.id !== seen) {
    setSeen(event.id);
    setActive(event);
  }
  const [scale] = useState(() => new Animated.Value(0.6));
  const activeId = active?.id ?? null;
  useEffect(() => {
    if (activeId === null) return;
    scale.setValue(0.6);
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: false }).start();
    const id = setTimeout(() => setActive((a) => (a?.id === activeId ? null : a)), 1800);
    return () => clearTimeout(id);
  }, [activeId, scale]);
  if (!active) return null;
  const who = active.seat === model.view.seat ? pt.you : model.names[active.seat]!;
  return (
    <View style={styles.bannerWrap} pointerEvents="none">
      <Sparks key={active.id} size={active.kind === 'jack' ? 260 : 210} count={active.kind === 'jack' ? 22 : 16} />
      <Animated.View
        style={[
          styles.banner,
          active.kind === 'jack' && styles.bannerJack,
          {
            transform: [
              { scale },
              { rotate: scale.interpolate({ inputRange: [0.6, 1], outputRange: ['-14deg', '0deg'] }) },
            ],
          },
        ]}
        testID="pishpirik-banner"
      >
        <Text style={styles.bannerTitle}>{active.kind === 'jack' ? pt.jackPishpirik : pt.pishpirik}</Text>
        <Text style={styles.bannerSub}>
          {who} · +{active.kind === 'jack' ? JACK_PISHPIRIK_POINTS : PISHPIRIK_POINTS}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.backdrop, padding: 10, gap: 10 },
  felt: {
    flex: 1,
    backgroundColor: colors.felt,
    borderRadius: 22,
    borderWidth: 6,
    borderColor: colors.feltRim,
    padding: 10,
    overflow: 'hidden',
    boxShadow: 'inset 0px 0px 60px rgba(0, 0, 0, 0.35)',
  },
  feltShort: { padding: 6, borderRadius: 16, borderWidth: 4 },
  feltInner: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 8,
  },
  topRow: { alignItems: 'center', minHeight: 40 },
  topRowShort: { minHeight: 0 },
  middleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideCol: { width: '20%', alignItems: 'center' },
  portraitSeats: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 40 },
  leave: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
  },
  leaveText: { color: colors.text, fontSize: 16, fontWeight: '800' },
  seat: {
    backgroundColor: 'rgba(14, 26, 20, 0.72)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 120,
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.25)',
  },
  seatStacked: { minWidth: 0, flex: 1, maxWidth: 170, paddingHorizontal: 8, gap: 5 },
  wrap: { flexWrap: 'wrap', rowGap: 4 },
  seatSlim: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, minWidth: 0 },
  seatTurn: { borderColor: colors.accent, boxShadow: '0px 0px 0px 3px rgba(242, 193, 78, 0.25)' },
  seatHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seatNames: { flexShrink: 1 },
  seatName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  seatNameSmall: { fontSize: 13 },
  seatScore: { color: colors.accent, fontWeight: '700', fontSize: 12 },
  captures: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', rowGap: 4 },
  seatWithPileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  seatWithPileCol: { alignItems: 'center', gap: 10 },
  yourPile: { position: 'absolute', left: 18, bottom: 16 },
  pileTop: { boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.35)' },
  dots: { position: 'absolute', bottom: 6, right: 8, flexDirection: 'row', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, opacity: 0.85 },
  center: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  centerRow: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  ring: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
  },
  ringText: { color: 'rgba(255, 255, 255, 0.07)', fontWeight: '900', fontSize: 13, letterSpacing: 6 },
  deck: { alignItems: 'center', gap: 6 },
  deckText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  emptySlot: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255, 255, 255, 0.25)' },
  pileBox: { alignItems: 'center', gap: 6 },
  pileSlot: { position: 'absolute', left: 0, top: 0 },
  pileNote: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  bottom: { gap: 10 },
  bottomWide: { flexDirection: 'row', alignItems: 'stretch' },
  youCol: { gap: 8 },
  you: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: colors.backdropPanel,
    borderRadius: 14,
    padding: 10,
    borderWidth: 2,
    borderColor: colors.panelEdge,
  },
  youCompact: { padding: 6 },
  youBody: { flex: 1, gap: 4 },
  youLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  clock: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.15)', overflow: 'hidden' },
  clockFill: { height: '100%', backgroundColor: colors.accent },
  clockLow: { backgroundColor: colors.danger },
  status: {
    backgroundColor: colors.backdropPanel,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.panelEdge,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  statusCompact: { paddingVertical: 4 },
  statusLog: { color: colors.textMuted, fontSize: 13 },
  statusMain: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  statusMainCompact: { fontSize: 14 },
  statusError: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  handArea: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4 },
  handCard: { position: 'absolute' },
  button: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    backgroundColor: cardColors.gold,
    position: 'absolute',
    right: 6,
    bottom: 10,
    boxShadow: '0px 3px 0px #A87A1C',
  },
  buttonText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  buttonDarkText: { color: '#2A1E05', fontWeight: '800', fontSize: 14 },
  buttonQuiet: { backgroundColor: colors.backdropPanel, borderWidth: 1, borderColor: colors.panelEdge },
  buttonQuietText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  buttonDanger: { backgroundColor: '#B3261E' },
  buttonGold: { backgroundColor: cardColors.gold },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    backgroundColor: colors.backdropPanel,
    borderRadius: 18,
    padding: 20,
    gap: 16,
    minWidth: 260,
    borderWidth: 1,
    borderColor: colors.panelEdge,
  },
  dialogTitle: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  dialogButtons: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  hiddenPanel: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(28, 31, 30, 0.95)',
    borderRadius: 14,
    padding: 10,
    gap: 8,
    borderWidth: 1.5,
    borderColor: cardColors.gold,
    alignItems: 'center',
    boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.45)',
  },
  hiddenPanelShort: { bottom: 'auto', top: 8, right: 8, alignSelf: 'auto', padding: 6, gap: 4 },
  hiddenTitle: { color: colors.text, fontWeight: '800', fontSize: 13 },
  hiddenRow: { flexDirection: 'row', gap: 6 },
  hiddenButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hiddenNote: { color: colors.textMuted, fontSize: 12 },
  hiddenClose: { padding: 4 },
  bannerWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  banner: {
    backgroundColor: cardColors.gold,
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFF1C4',
    boxShadow: '0px 10px 40px rgba(0, 0, 0, 0.5), 0px 0px 0px 6px rgba(227, 179, 65, 0.35)',
  },
  bannerJack: { backgroundColor: '#F4D27A', borderColor: '#FFFFFF' },
  bannerTitle: { color: '#3A2A05', fontWeight: '900', fontSize: 30, letterSpacing: 0.5 },
  bannerSub: { color: '#5A4210', fontWeight: '800', fontSize: 16 },
});

export const tableStyles = styles;

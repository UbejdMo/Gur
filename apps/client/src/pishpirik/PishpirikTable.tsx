import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LayoutChangeEvent, ViewStyle, TextStyle } from 'react-native';
import { JACK_PISHPIRIK_POINTS, PISHPIRIK_POINTS, seatsOf } from '@gur/pishpirik';
import type { CardId, PishpirikKind, PlayerView } from '@gur/pishpirik';
import { Text, TextLimit, tableTextMax } from '@/components/Text';
import { FreshCover } from '@/components/FreshCover';
import { DepthBox } from '@/components/DepthBox';
import { avatarColor, initialOf } from '@/components/PlayerPanel';
import { SpeechBubble } from '@/components/SpeechBubble';
import { TableChat } from '@/components/TableChat';
import { WholeLines } from '@/components/WholeLines';
import { useAskBeforeBack } from '@/hooks/askBeforeBack';
import type { TableLine } from '@/online/connection';
import { useTableChat } from '@/online/tableChat';
import type { ChatTable } from '@/online/tableChat';
import { CapturedPile, PishpirikChips } from './Captured';
import { CARD_RATIO, Card, cardShort } from './Card';
import { brassButton, ink, leatherButton, material, medallion, serif, shadow, tableTilt } from './look';
import { seatsAround } from './model';
import type { PishpirikTableModel } from './model';
import { DealIn, Flash, Halo, Pop, SWEEP_MS, Sparks, Sweep, Thrown, pileSeat, seatDirection, useShake } from './Motion';
import { SoundButton, VibrationButton } from './SoundButton';
import {
  CajGlass,
  DealingContext,
  FlipIn,
  DeckCut,
  LastCardsPlate,
  RoundEndPlate,
  Plis,
  QuickCut,
  useDealRitual,
  useDealing,
  useLastCards,
  useRoundEndPause,
} from './Kafana';
import { useTableFeel } from './useTableFeel';
import { Results } from './Results';
import { usePT } from './strings';
import type { PishpirikStrings } from './strings';
import type { SeatLook } from '@gur/server/protocol';
import { useShop } from '@/account';
import { FeltDress, feltStyle, hasEmblem, tableSkinOf } from '@/components/FeltDress';
import { Framed, TitleLine, pictureOf, useLoadable } from '@/components/Look';
import { PlayerCardSheet } from '@/components/PlayerStats';
import { useT } from '@/i18n';
import { frameReach } from '@/cosmetics/designArt';
import { ThemeContext } from '@/cosmetics/themes';

type Props = {
  model: PishpirikTableModel;
  onLeave: () => void;
  /** Under the question whether to leave: what happens then (at an online table, the seat waits for a while). */
  leaveNote?: string;
};

type Speech = { id: number; text: string } | null;
const NO_TABLE: ChatTable = { code: '', members: [], you: 0 };
const NO_LINES: readonly TableLine[] = [];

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

type PishpirikEvent = { id: number; kind: PishpirikKind; seat: number; knocked: boolean };

/** The latest pishpirik, kept for a moment after it happens even as play goes on. */
function usePishpirikMoment(model: PishpirikTableModel, ms: number): PishpirikEvent | null {
  const last = model.view.lastPlay;
  const event = last?.pishpirik
    ? { id: model.moves, kind: last.pishpirik, seat: last.seat, knocked: last.knockedDown === true }
    : null;
  const [seen, setSeen] = useState(-1);
  const [active, setActive] = useState<PishpirikEvent | null>(null);
  // A new pishpirik: remember it while rendering, so it stays up after the next card is played.
  if (event && event.id !== seen) {
    setSeen(event.id);
    setActive(event);
  }
  const activeId = active?.id ?? null;
  useEffect(() => {
    if (activeId === null) return;
    const id = setTimeout(() => setActive((a) => (a?.id === activeId ? null : a)), ms);
    return () => clearTimeout(id);
  }, [activeId, ms]);
  return active;
}

/**
 * The Pishpirik table, drawn from one player's view: a walnut table with green baize under a
 * lamp, leaning away from you in 3D, the other players' plaques around it, your hand in front.
 * Works for 2, 3 and 4 players and every screen size.
 */
/** The table, every card on it drawn in your own design (every player sees their own; the winner's are shown at the end). */
export function PishpirikTable(props: Props) {
  return (
    <ThemeContext.Provider value={props.model.theme ?? 'classic'}>
      <TableInRoundDesign {...props} />
    </ThemeContext.Provider>
  );
}

function TableInRoundDesign({ model, onLeave, leaveNote }: Props) {
  const pt = usePT();
  // The room fills the screen; the table and its buttons keep clear of a phone's notch, island and home bar.
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const W = win.width - insets.left - insets.right;
  const H = win.height - insets.top - insets.bottom;
  const at = (top: number, side: 'left' | 'right', by: number) => ({
    top: top + insets.top,
    [side]: by + insets[side],
  });
  const { view, names } = model;
  const landscape = W > H;
  const short = landscape && H < 560;
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Going back (Android's button or edge, a browser's Back) asks as the X does, and going back again takes it away.
  useAskBeforeBack(view.status !== 'over', () => setConfirmLeave((asking) => !asking));
  const moment = usePishpirikMoment(model, 1800);
  // Your table, in the design you use (Classic until you choose); a player's card, by seat.
  const tableDesign = useShop().loadout.table;
  const tableSkin = tableSkinOf(tableDesign);
  const [cardSeat, setCardSeat] = useState<number | null>(null);
  useTableFeel(model);
  // The deck is cut before every round; against the bots the table waits for it.
  const ritual = useDealRitual(model);
  const lastCards = useLastCards(view);
  const roundEnd = useRoundEndPause(view);
  // A card from your hand in the air: the felt lights up where it can be dropped.
  const [lifted, setLifted] = useState(false);
  const table = useRef<ComponentRef<typeof View>>(null);
  /** A card let go at this point plays if it lands on the table (and it is your turn); anywhere else it goes back. */
  const dropCard = useCallback(
    (card: CardId, x: number, y: number, landed: (played: boolean) => void) => {
      const box = table.current;
      if (!box) return landed(false);
      box.measureInWindow((left, top, width, height) => {
        const on = x >= left && x <= left + width && y >= top && y <= top + height;
        if (on && model.yourTurn) model.play(card);
        landed(on && model.yourTurn);
      });
    },
    [model],
  );
  // Online: what each player just said pops up over their place.
  const { speech } = useTableChat(model.chat?.table ?? NO_TABLE, model.chat?.lines ?? NO_LINES);
  const shake = useShake(moment?.id ?? null);

  const around = seatsAround(view.seat, view.players.length);
  const opponents = [around.left, around.across, around.right].filter((s): s is number => s !== null);

  // Upright with 3 or 4 players, the players to your left and right sit along the sides of the
  // table in slim upright plaques, the one across at the top: everyone around the table, not in a row.
  const tallSides = !landscape && opponents.length > 1;
  // The smallest iPhone, upright in its browser: with so many round it the table needs the height more
  // than your own cards and plaque do.
  const crowded = tallSides && H < 600;
  // A phone's browser leaves the table little height, and a plaque at the side with captured cards in it was higher
  // than the table: it stood on the plaque of the player across.
  const lowSides = tallSides && H < 700;

  // Your cards: as big as the screen allows; they overlap in a fan, so they can be large.
  const handWidth = Math.floor(
    short
      ? Math.min(88, (H * 0.27) / CARD_RATIO)
      : landscape
        ? Math.min(120, H * 0.17)
        : Math.min(crowded ? (W < 360 ? 70 : 78) : 100, (W - 40) / 3.5),
  );
  // Captured cards lie on the felt next to their player, as at a real table, wherever there is
  // room: not on short screens, and not beside the slim side plaques of an upright phone.
  const pilesOnFelt = !short;
  // Yours lie in the felt's corner nearest you; on an upright phone, or in a laptop's low window, that corner
  // is taken (by the player at your left and their cards, or by how many are left), so there they are in your plaque.
  const yourPileOnFelt = pilesOnFelt && (landscape ? H >= 760 : W >= 600);
  const feltPileW = Math.round(handWidth * (landscape ? 0.42 : 0.36));
  const seat = (s: number, where: 'top' | 'side') => {
    const side = view.players[s]!.side;
    const tall = tallSides && where === 'side';
    const outside = pilesOnFelt && !tall && pileSeat(view, side) === s;
    // A plaque is as wide as its place, however large the phone's text: a tap opens the player's card.
    const place = (
      <TextLimit key={s} max={1}>
        <Seat
          view={view}
          names={names}
          avatars={model.avatars}
          seat={s}
          compact={short || !landscape}
          slim={short && where === 'top'}
          // Their cards under the name, not beside it, where both have no room in a side's fifth of the table.
          stacked={landscape && where === 'side' && (short || W < ROOM_BESIDE_NAMES)}
          tall={tall}
          low={lowSides}
          lowest={crowded}
          titled={!short && !crowded}
          pileOutside={outside}
          speech={speech[s] ?? null}
          speechBelow={where === 'top'}
          plis={model.plis?.includes(s) ?? false}
          pt={pt}
          look={model.looks?.[s] ?? null}
          onOpen={model.bots || model.publicIds?.[s] ? () => setCardSeat(s) : undefined}
        />
      </TextLimit>
    );
    if (!outside) return place;
    return (
      <View key={s} style={where === 'top' ? styles.seatWithPileRow : styles.seatWithPileCol}>
        {place}
        <CapturedPile view={view} side={side} cardW={feltPileW} pt={pt} />
      </View>
    );
  };

  const rail = short ? 10 : landscape ? 18 : 12;
  const radius = short ? 70 : landscape ? 160 : 64;
  // A premium table's emblem. Sideways it lies between the deck and the pile, under the plaque of the
  // player across; upright the cards lie on it and it shows above and below them.
  const emblem = hasEmblem(tableDesign)
    ? { size: Math.min(300, short ? H * 0.34 : landscape ? H * 0.33 : W * 0.6), down: short ? 34 : landscape ? 44 : 0 }
    : null;
  const spread = emblem && landscape ? emblem.size + 16 : 0;

  return (
    <DealingContext.Provider value={ritual?.holding ? ritual : null}>
      <TextLimit max={tableTextMax}>
        <View
          style={[
            styles.root,
            {
              paddingTop: 10 + insets.top,
              paddingBottom: 10 + insets.bottom,
              paddingLeft: 10 + insets.left,
              paddingRight: 10 + insets.right,
            },
          ]}
          testID="pishpirik-table"
        >
          <View style={styles.roomLight} pointerEvents="none" />
          <Animated.View
            style={[styles.tableZone, short && styles.tableZoneShort, { transform: [{ translateX: shake }] }]}
          >
            {/* The table leans back in a box of its own, so what lies over it (the hidden cards, the
              banners, the plates) is drawn over it on a phone too (DepthBox). */}
            <DepthBox
              eye={1400}
              lean={`${tableTilt(landscape, short)}deg`}
              style={styles.tableBox}
              viewStyle={styles.table3d}
              viewRef={table}
            >
              {/* The front edge of the table, seen below the top: it gives the table its thickness. */}
              <View
                style={[styles.railSide, { borderRadius: radius, backgroundImage: tableSkin.railSide }]}
                pointerEvents="none"
              />
              <View
                style={[
                  styles.rail,
                  {
                    borderRadius: radius,
                    padding: rail,
                    backgroundColor: tableSkin.rail,
                    backgroundImage: tableSkin.railImage,
                  },
                ]}
              >
                <View style={[styles.grain, { borderRadius: radius }]} pointerEvents="none" />
                <View style={[styles.inlay, { borderRadius: radius - rail + 3, backgroundImage: tableSkin.inlay }]}>
                  <View style={[styles.felt, feltStyle(tableSkin), { borderRadius: radius - rail }]}>
                    <FeltDress
                      skin={tableSkin}
                      design={tableDesign}
                      size={Math.min(120, H * 0.15)}
                      emblem={emblem?.size}
                      down={emblem?.down}
                    />
                    {!emblem && <Markings landscape={landscape} />}
                    <View style={[styles.feltInner, short && styles.feltInnerShort]}>
                      {landscape ? (
                        <>
                          <View style={[styles.topRow, short && styles.topRowShort]}>
                            {around.across !== null && seat(around.across, 'top')}
                          </View>
                          <View style={styles.middleRow}>
                            <Beside clear={short}>{around.left !== null && seat(around.left, 'side')}</Beside>
                            <Center
                              model={model}
                              handWidth={handWidth}
                              pt={pt}
                              yourPileOnFelt={yourPileOnFelt}
                              spread={spread}
                            />
                            <Beside>{around.right !== null && seat(around.right, 'side')}</Beside>
                          </View>
                        </>
                      ) : (
                        <>
                          <View style={styles.portraitTop}>{around.across !== null && seat(around.across, 'top')}</View>
                          {tallSides ? (
                            <View style={styles.middleRow}>
                              <Beside tall>{around.left !== null && seat(around.left, 'side')}</Beside>
                              <Center
                                model={model}
                                handWidth={handWidth}
                                pt={pt}
                                yourPileOnFelt={yourPileOnFelt}
                                column
                              />
                              <Beside tall>{around.right !== null && seat(around.right, 'side')}</Beside>
                            </View>
                          ) : (
                            <Center model={model} handWidth={handWidth} pt={pt} yourPileOnFelt={yourPileOnFelt} />
                          )}
                        </>
                      )}
                    </View>
                    {yourPileOnFelt && (
                      <View style={[styles.yourPile, landscape && styles.yourPileWide]}>
                        <CapturedPile view={view} side={view.side} cardW={feltPileW} pt={pt} />
                      </View>
                    )}
                    {moment && <Flash key={moment.id} strength={moment.kind === 'jack' ? 0.7 : 0.5} />}
                    {lifted && <View style={styles.dropGlow} pointerEvents="none" testID="drop-here" />}
                  </View>
                </View>
              </View>
            </DepthBox>
            <PishpirikBanner moment={moment} model={model} pt={pt} />
            <HiddenCards model={model} pt={pt} short={short} />
            {lastCards && <LastCardsPlate pt={pt} />}
            {roundEnd.paused && (
              <RoundEndPlate
                view={view}
                names={names}
                pt={pt}
                cardWidth={Math.round(handWidth * 0.32)}
                onDone={roundEnd.reveal}
              />
            )}
            {ritual && !ritual.holding && (
              <QuickCut ritual={ritual} width={Math.round(handWidth * 0.4)} names={names} you={view.seat} pt={pt} />
            )}
          </Animated.View>

          <Pressable
            style={[styles.leave, at(12, 'left', 12)]}
            onPress={() => setConfirmLeave(true)}
            accessibilityRole="button"
            accessibilityLabel={pt.leave}
            testID="leave"
          >
            <Text style={styles.leaveText}>✕</Text>
          </Pressable>
          <SoundButton style={[styles.sound, at(56, 'left', 12)]} />
          <VibrationButton style={[styles.vibration, at(100, 'left', 12)]} />
          {model.chat && (
            <View style={[styles.chatButton, at(12, 'right', 12)]}>
              <TableChat
                lobby={model.chat.table}
                chat={model.chat.lines}
                onSay={model.chat.say}
                onReport={model.chat.report}
                small={short}
              />
            </View>
          )}
          {model.notice && (
            <View style={[styles.notice, { top: 14 + insets.top }]} pointerEvents="none" testID="table-notice">
              <Text style={styles.noticeText}>{model.notice}</Text>
            </View>
          )}

          <View style={[styles.bottom, landscape && styles.bottomWide]}>
            <View style={[styles.youCol, landscape && { width: short ? 220 : 280 }]}>
              <YouPanel
                model={model}
                pt={pt}
                compact={short || crowded}
                pileInside={!yourPileOnFelt}
                speech={speech[view.seat] ?? null}
              />
              <Status model={model} pt={pt} compact={short} />
            </View>
            <Hand model={model} cardWidth={handWidth} pt={pt} onDrop={dropCard} onLift={setLifted} />
          </View>

          {(view.status === 'roundOver' || view.status === 'over') && !roundEnd.paused && (
            <Results model={model} onHome={onLeave} />
          )}
          {cardSeat !== null && (
            <PlayerCardSheet
              game="pishpirik"
              name={names[cardSeat] ?? ''}
              publicId={model.publicIds?.[cardSeat] ?? null}
              bot={model.bots?.[cardSeat] ?? false}
              look={model.looks?.[cardSeat] ?? null}
              you={cardSeat === view.seat}
              onClose={() => setCardSeat(null)}
            />
          )}
          {confirmLeave && (
            <View style={styles.overlay}>
              <Pop from={0.9} style={styles.dialog}>
                <View accessibilityRole="alert" style={styles.dialogBody}>
                  <Text style={styles.dialogTitle}>{pt.leaveQuestion}</Text>
                  {leaveNote && <Text style={styles.dialogText}>{leaveNote}</Text>}
                  <View style={styles.dialogButtons}>
                    <Pressable
                      style={[styles.button, leatherButton]}
                      onPress={() => setConfirmLeave(false)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.buttonQuietText}>{pt.stay}</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.button, styles.buttonDanger]}
                      onPress={onLeave}
                      accessibilityRole="button"
                    >
                      <Text style={styles.buttonText}>{pt.leaveYes}</Text>
                    </Pressable>
                  </View>
                </View>
              </Pop>
              <FreshCover />
            </View>
          )}
        </View>
      </TextLimit>
    </DealingContext.Provider>
  );
}

/** What is printed on the baize: a fine double line around the middle and the game's name. */
function Markings({ landscape }: { landscape: boolean }) {
  return (
    <View
      style={styles.markings}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.printOuter, landscape ? styles.printWide : styles.printTall]}>
        <View style={styles.printInner} />
        <View style={styles.wordmark}>
          <Text style={styles.ornament}>◆</Text>
          <Text style={styles.wordmarkText}>PISHPIRIK</Text>
          <Text style={styles.ornament}>◆</Text>
        </View>
      </View>
    </View>
  );
}

/** A player's medallion: their picture or initial in a polished brass ring. */
function Medallion({
  name,
  url,
  size,
  color,
  plis,
  avatar,
  frame,
}: {
  name: string;
  url: string | null;
  size: number;
  color: string;
  /** The winner of the last game: their plis, said in words for screen readers. */
  plis?: string | null;
  /** An avatar and a frame from the shop. */
  avatar?: string | null;
  frame?: string | null;
}) {
  const inner = size - 4;
  const loadable = useLoadable(url);
  const picture = pictureOf(avatar, loadable.url);
  return (
    <Framed frame={frame} size={size} radius={size / 2}>
      <View style={[styles.medallionRing, { width: size, height: size, borderRadius: size / 2 }]}>
        {plis && <Plis size={size} label={plis} />}
        {picture ? (
          <Image
            source={picture}
            style={{ width: inner, height: inner, borderRadius: inner / 2 }}
            onError={loadable.onError}
          />
        ) : (
          <View
            style={[
              styles.medallion,
              {
                width: inner,
                height: inner,
                borderRadius: inner / 2,
                backgroundImage: medallion(color),
                backgroundColor: color,
              },
            ]}
          >
            <Text style={[styles.medallionText, { fontSize: inner * 0.48 }]}>{initialOf(name)}</Text>
          </View>
        )}
      </View>
    </Framed>
  );
}

/** Cards held face down, fanned like a hand; newly dealt ones slide in. */
function MiniHand({ count: dealt, width }: { count: number; width: number }) {
  const count = useDealing() ? 0 : dealt;
  const spread = 9;
  const step = width * 0.42;
  const total = width + Math.max(0, count - 1) * step;
  return (
    <View style={{ width: total + 4, height: width * CARD_RATIO + 4 }}>
      {Array.from({ length: count }, (_, i) => {
        const angle = count > 1 ? -spread + (2 * spread * i) / (count - 1) : 0;
        const lift = Math.abs(angle) * 0.12;
        return (
          <DealIn
            key={i}
            index={i}
            from={{ x: 0, y: width * 3 }}
            style={{ position: 'absolute', left: i * step, top: lift + 2 }}
          >
            <Card width={width} rotate={angle} />
          </DealIn>
        );
      })}
    </View>
  );
}

/** Between a medallion and the words beside it, or below it on an upright phone's side plaques; and in your own plaque. */
const SEAT_GAP = 8;
const TALL_GAP = 4;
const YOU_GAP = 10;
/** What keeps the words clear of a frame that reaches `by` points past its medallion, over the gap there is. */
const clearOf = (by: number, gap: number) => Math.max(0, Math.ceil(by) + 2 - gap);

/** Another player's plaque on the table: medallion, name, score, their cards face down, their captures. */
function Seat({
  view,
  names,
  avatars,
  seat,
  compact,
  slim,
  stacked,
  tall,
  low,
  lowest,
  titled,
  pileOutside,
  speech,
  speechBelow,
  plis,
  pt,
  look,
  onOpen,
}: {
  view: PlayerView;
  names: readonly string[];
  avatars?: readonly (string | null)[];
  seat: number;
  compact: boolean;
  slim: boolean;
  /** Name on top, cards and captures below: for the sides of a table held sideways, up to a desktop's. */
  stacked?: boolean;
  /** A slim upright plaque along a side of the table (upright phones with 3 or 4 players). */
  tall?: boolean;
  /** On a low table, `tall`: captured cards lie in the place of the hand (everybody holds as many cards). */
  low?: boolean;
  /** On the lowest, `tall`: they lie smaller, their pishpiriks not across them but in words beside them. */
  lowest?: boolean;
  /** There is a line to spare for a title. A phone's low screens have none: it is on the player's card, a tap away. */
  titled?: boolean;
  /** The captured cards lie on the felt beside this place, not in it. */
  pileOutside?: boolean;
  /** What this player just said (online), popping up over their place. */
  speech?: Speech;
  speechBelow?: boolean;
  /** Won the last game at this table: wears the plis. */
  plis?: boolean;
  pt: PishpirikStrings;
  /** What they bring from the shop: avatar, frame, chat bubble, title, #owner. */
  look?: SeatLook | null;
  /** Opens their player card (their stats in Pishpirik). */
  onOpen?: () => void;
}) {
  const t = useT();
  const player = view.players[seat]!;
  const turn = view.status === 'playing' && view.current === seat;
  const partner = view.settings.mode === 'teams' && player.side === view.side;
  // In teams one partner's place holds the team's captured cards.
  const holdsPile = pileSeat(view, player.side) === seat;
  // The words keep clear of a big frame, beside the medallion or below it, as at Gur's table.
  const size = slim ? 26 : compact ? 30 : 38;
  const reach = frameReach(look?.frame, size);
  const clear = { marginLeft: clearOf(reach.right, SEAT_GAP) };
  const captures = (cardW: number) =>
    holdsPile ? (
      <View style={styles.captures}>
        {!pileOutside && <CapturedPile view={view} side={player.side} cardW={cardW} pt={pt} />}
        <PishpirikChips view={view} side={player.side} />
      </View>
    ) : null;
  const name = (
    <View style={slim && clear}>
      <Text style={[styles.seatName, compact && styles.seatNameSmall]} numberOfLines={1}>
        {names[seat]}
        {partner ? ' ★' : ''}
      </Text>
      {titled && <TitleLine look={look} small />}
    </View>
  );
  const avatar = (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={onOpen ? t.stats.open(names[seat]!) : undefined}
    >
      <Medallion
        name={names[seat]!}
        url={avatars?.[seat] ?? null}
        size={size}
        color={sideColor(view, seat)}
        plis={plis ? pt.plis : null}
        avatar={look?.avatar}
        frame={look?.frame}
      />
    </Pressable>
  );
  const score = <Text style={styles.seatScore}>{pt.score(view.sides[player.side]!.score)}</Text>;
  const halo = (
    <>
      {turn && <Halo radius={slim ? 12 : 16} />}
      {speech && <SpeechBubble key={speech.id} text={speech.text} below={speechBelow} chat={look?.chat} />}
    </>
  );
  if (slim) {
    return (
      <View style={[styles.seat, styles.seatSlim]} testID={`seat-${seat}`}>
        {halo}
        {avatar}
        {name}
        {score}
        <MiniHand count={player.cardCount} width={13} />
        {captures(18)}
      </View>
    );
  }
  if (tall) {
    return (
      <View style={[styles.seat, styles.seatTall]} testID={`seat-${seat}`}>
        {halo}
        {avatar}
        <Text style={[styles.seatNameTall, { marginTop: clearOf(reach.below, TALL_GAP) }]} numberOfLines={1}>
          {names[seat]}
          {partner ? ' ★' : ''}
        </Text>
        {score}
        {player.cardCount > 0 && !(low && holdsPile) && <MiniHand count={player.cardCount} width={12} />}
        {holdsPile && (
          <View style={[styles.capturesTall, lowest && styles.capturesLowest]}>
            <CapturedPile view={view} side={player.side} cardW={lowest ? 18 : 22} across={!lowest} pt={pt} />
            <PishpirikChips view={view} side={player.side} />
          </View>
        )}
        {turn && <ThinkingDots />}
      </View>
    );
  }
  if (stacked) {
    return (
      <View style={[styles.seat, styles.seatStacked]} testID={`seat-${seat}`}>
        {halo}
        <View style={styles.seatHead}>
          {avatar}
          <View style={[styles.seatNames, clear]}>
            {name}
            {score}
          </View>
        </View>
        <View style={[styles.seatHead, styles.wrap]}>
          {player.cardCount > 0 && <MiniHand count={player.cardCount} width={compact ? 14 : 20} />}
          {captures(24)}
        </View>
        {turn && <ThinkingDots />}
      </View>
    );
  }
  return (
    <View style={styles.seat} testID={`seat-${seat}`}>
      {halo}
      <View style={styles.seatHead}>
        {avatar}
        <View style={[styles.seatNames, clear]}>
          {name}
          {score}
        </View>
        <MiniHand count={player.cardCount} width={compact ? 18 : 22} />
      </View>
      {captures(compact ? 26 : 32)}
      {turn && <ThinkingDots />}
    </View>
  );
}

/**
 * The place beside the middle of the table. The player's plaque stands halfway up, or, on a table lower than
 * the plaque, from the bottom up, over the free felt, so that it never hangs over the table's edge. Nor is it
 * ever wider than its place: a long name is cut short. `clear`: beside the table's buttons, which on a phone
 * held sideways reach in over its left edge.
 */
function Beside({ tall, clear, children }: { tall?: boolean; clear?: boolean; children: ReactNode }) {
  return (
    <View style={[styles.sideCol, tall && styles.sideColTall, clear && styles.sideColClear]}>
      <View style={styles.sideSeat}>{children}</View>
    </View>
  );
}

/** Three dots that light up in turn while a player thinks, on the plaque's upper edge, where they cover nothing. */
function ThinkingDots() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 3, duration: 1200, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={styles.dots} testID="thinking">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              opacity: t.interpolate({
                inputRange: [0, i, i + 0.5, i + 1, 3],
                outputRange: [0.3, 0.3, 1, 0.3, 0.3],
                extrapolate: 'clamp',
              }),
            },
          ]}
        />
      ))}
    </View>
  );
}

/** On a screen this wide the longest name (16 letters) has room at a side of the table with the cards beside it. */
const ROOM_BESIDE_NAMES = 1400;

/** On a table's middle narrower than this (an upright phone), what is left in the deck is said in fewer words. */
const NARROW_CENTER = 360;
/** Narrower than this (320 points across, with a plaque at each side) the words are smaller too, to stay on a line. */
const NARROWEST_CENTER = 100;

/** Beside a table's emblem: a side narrower than this has no room for all the words under the deck and the pile. */
const ROOM_FOR_WORDS = 170;

/** What is not a card where the deck stands above the pile: the words under each, and the space between the two. */
const COLUMN_NOTES = 72;

/** How much of a card in the pile shows beside the one on it, of its width: just the corner, rank and suit. */
const PEEK = 0.27;

/** The middle of the table: the deck and the pile. */
function Center({
  model,
  handWidth,
  pt,
  yourPileOnFelt,
  column,
  spread = 0,
}: {
  model: PishpirikTableModel;
  handWidth: number;
  pt: PishpirikStrings;
  /** The table's emblem lies between the deck and the pile, this wide: they stand to its two sides. */
  spread?: number;
  /** The deck above the pile, for the narrow middle between two side plaques. */
  column?: boolean;
  /** Your captured cards lie in the felt's bottom-left corner (else in your panel, below the table). */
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
  // Table cards are a little smaller than your own, and must fit the space the felt leaves. One above the
  // other, the deck and the pile leave room for the words under each, or on the smallest phone the deck went
  // under the plaque of the player across.
  const fit = column
    ? Math.min(
        handWidth * 0.8,
        (size.h * 0.36) / CARD_RATIO,
        (size.h - COLUMN_NOTES) / (1.82 * CARD_RATIO),
        size.w / 2.6,
      )
    : Math.min(handWidth * 0.9, (size.h * 0.62) / CARD_RATIO, size.w / 5);
  const cardW = Math.max(30, Math.floor(fit));
  const deckW = Math.floor(cardW * 0.82);
  // Room for the pile beside the deck, keeping its tossed top card and the hidden cards' edge on the felt.
  // Beside an emblem the pile starts where the emblem ends and grows to the right; when that side is
  // full it moves in over the emblem, up to the deck.
  const apart = !column && spread > 0 ? Math.min(spread, size.w * 0.42) : 0;
  const right = size.w / 2 - apart / 2 - 16;
  const pileW = Math.max(
    cardW,
    column
      ? size.w - cardW * 0.4 - 8
      : apart > 0
        ? right + apart - 24 - cardW * 0.4
        : size.w - deckW - 56 - cardW * 0.4,
  );
  const long = cardW * (view.hiddenCount > 0 ? 1.3 : 1) + (Math.max(1, view.pile.length) - 1) * cardW * PEEK;
  const inOver = Math.max(0, Math.min(long, pileW) - right);
  const dealing = useDealing();

  if (dealing) {
    return (
      <View style={styles.center} onLayout={onLayout}>
        <DeckCut ritual={dealing} width={deckW} names={model.names} dealer={view.dealer} you={view.seat} pt={pt} />
      </View>
    );
  }
  return (
    <View style={styles.center} onLayout={onLayout}>
      <View style={column ? styles.centerColumn : apart > 0 ? styles.centerApart : styles.centerRow}>
        {apart > 0 ? (
          <View style={[styles.deckSide, { width: size.w / 2 - apart / 2, marginRight: apart - inOver }]}>
            <Deck view={view} width={deckW} pt={pt} narrow={right < ROOM_FOR_WORDS} />
          </View>
        ) : (
          <Deck
            view={view}
            width={deckW}
            pt={pt}
            narrow={column || size.w < NARROW_CENTER}
            small={size.w < NARROWEST_CENTER}
          />
        )}
        <Pile
          model={model}
          cardW={cardW}
          maxW={pileW}
          maxH={size.h}
          narrow={(apart > 0 && right < ROOM_FOR_WORDS) || size.w < NARROWEST_CENTER}
          pt={pt}
          // How far a card travels from a seat to the pile, and back to a seat's captured cards.
          toward={(seat) => {
            const d = seatDirection(view, seat);
            return { x: d.x * size.w * 0.5, y: d.y * size.h * 0.8 };
          }}
          collectAt={(side) => {
            if (side === view.side && yourPileOnFelt) return { x: -size.w * 0.55, y: size.h * 0.5 };
            const d = seatDirection(view, pileSeat(view, side));
            return { x: d.x * size.w * 0.5, y: d.y * size.h * 0.8 };
          }}
        />
      </View>
    </View>
  );
}

/** The deck: a real stack, as thick as the cards left in it. In a narrow place how many is said in fewer words. */
function Deck({
  view,
  width,
  pt,
  narrow = false,
  small = false,
}: {
  view: PlayerView;
  width: number;
  pt: PishpirikStrings;
  narrow?: boolean;
  small?: boolean;
}) {
  const layers = Math.min(7, Math.ceil(view.stockCount / 6));
  const height = width * CARD_RATIO;
  const depth = layers * 1.2;
  return (
    <View style={styles.deck} testID="deck" accessibilityLabel={pt.deck(view.stockCount)}>
      <View style={{ width: width + 4, height: height + depth + 4 }}>
        {view.stockCount === 0 ? (
          <View style={[styles.emptySlot, { width, height, borderRadius: width * 0.09, top: depth }]} />
        ) : (
          Array.from({ length: layers }, (_, i) => (
            <Card
              key={i}
              width={width}
              style={{
                position: 'absolute',
                left: i * 0.5,
                top: depth - i * 1.2,
                boxShadow: i === 0 ? '0px 6px 12px rgba(0, 0, 0, 0.45)' : '0px 1px 0px rgba(0, 0, 0, 0.35)',
              }}
            />
          ))
        )}
      </View>
      <Text style={[styles.deckText, small && styles.pileNoteNarrow]}>
        {(narrow ? pt.deckShort : pt.deck)(view.stockCount)}
      </Text>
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
  narrow,
  toward,
  collectAt,
}: {
  model: PishpirikTableModel;
  cardW: number;
  maxW: number;
  maxH: number;
  pt: PishpirikStrings;
  /** Little room at its sides: the words under it a little smaller. */
  narrow?: boolean;
  /** From a seat to the pile, in points: where a thrown card comes from. */
  toward: (seat: number) => { x: number; y: number };
  /** From the pile to where a side's captured cards lie. */
  collectAt: (side: number) => { x: number; y: number };
}) {
  const { view } = model;
  const cards = view.pile;
  const cardH = cardW * CARD_RATIO;
  const step = cardW * PEEK;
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
      {view.hiddenCount > 0 && (
        <Text style={[styles.pileNote, narrow && styles.pileNoteNarrow]} testID="pile-note">
          {pt.hiddenUnder(view.hiddenCount)}
        </Text>
      )}
    </View>
  );
}

/** Your own plaque: medallion, score, pishpiriks, and the clock while it is your turn. */
function YouPanel({
  model,
  pt,
  compact,
  pileInside,
  speech,
}: {
  model: PishpirikTableModel;
  pt: PishpirikStrings;
  compact: boolean;
  /** Your captured cards are shown here (on short screens and upright phones), not on the felt. */
  pileInside: boolean;
  /** What you just said (online). */
  speech: Speech;
}) {
  const { view } = model;
  const turn = model.yourTurn;
  const low = model.secondsLeft !== null && model.secondsLeft <= 5;
  const size = compact ? 32 : 42;
  const reach = frameReach(model.looks?.[view.seat]?.frame, size);
  return (
    <View style={[styles.you, compact && styles.youCompact]} testID="you">
      {turn && <Halo radius={14} />}
      {speech && <SpeechBubble key={speech.id} text={speech.text} chat={model.looks?.[view.seat]?.chat} />}
      <Medallion
        name={model.names[view.seat] ?? pt.you}
        url={model.avatars?.[view.seat] ?? null}
        avatar={model.looks?.[view.seat]?.avatar}
        frame={model.looks?.[view.seat]?.frame}
        size={size}
        color={sideColor(view, view.seat)}
        plis={model.plis?.includes(view.seat) ? pt.plis : null}
      />
      <View style={[styles.youBody, { marginLeft: clearOf(reach.right, YOU_GAP) }]}>
        <View style={styles.youLine}>
          <Text style={styles.youName}>{pt.you}</Text>
          <Text style={styles.seatScore}>{pt.score(view.sides[view.side]!.score)}</Text>
        </View>
        <PishpirikChips view={view} side={view.side} />
      </View>
      {/* Your clock: a glass of çaj that empties as your time runs out. */}
      {model.secondsLeft !== null && (
        <View style={[styles.caj, low && styles.cajLow]}>
          <CajGlass
            left={model.secondsLeft}
            total={model.totalSeconds}
            label={pt.secondsLeft(model.secondsLeft)}
            height={compact ? 30 : 38}
          />
          <Text style={[styles.cajSeconds, low && styles.cajSecondsLow]}>{model.secondsLeft}</Text>
        </View>
      )}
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

/** What just happened and whose turn it is, engraved on a dark plate. */
function Status({ model, pt, compact }: { model: PishpirikTableModel; pt: PishpirikStrings; compact: boolean }) {
  const { view, names, selected } = model;
  const log = logLine(view, names, pt);
  // While the deck is cut nobody plays yet: the words are on the deck.
  const dealing = useDealing();
  const main =
    view.status !== 'playing' || dealing
      ? null
      : model.yourTurn
        ? selected !== null
          ? pt.playIt(cardShort(selected))
          : compact
            ? pt.yourTurnShort
            : pt.yourTurn
        : pt.waitingFor(names[view.current]!);
  return (
    // Beside the hand of a phone held sideways its height is given: what fits there is shown whole.
    <WholeLines fit={compact} style={[styles.status, compact && styles.statusCompact]} testID="status">
      {log && (
        <Text style={[styles.statusLog, compact && styles.statusCentered]} numberOfLines={compact ? undefined : 1}>
          {log}
        </Text>
      )}
      {main && (
        <Text style={[styles.statusMain, compact && styles.statusMainCompact, model.yourTurn && styles.statusYours]}>
          {main}
        </Text>
      )}
      {model.message && <Text style={[styles.statusError, compact && styles.statusCentered]}>{model.message}</Text>}
    </WholeLines>
  );
}

/**
 * Your cards, held in a fan like a real hand and dealt in from the table. Tap one to pick it (it
 * rises), tap again or Play to play it.
 *
 * On your turn a card can also be dragged, the way Gur's rack drags a tile: the hand, not each
 * card, follows the finger, so it sees every movement wherever it goes and the browser never takes
 * the touch over (no scrolling, selecting or zooming on the hand). A press stays a tap until the
 * finger moves; then that card is in the air. Let go on the table and it is played, and it stays
 * where it landed until it is (online the server answers a moment later); let go anywhere else and
 * it glides back into your hand.
 */
function Hand({
  model,
  cardWidth,
  pt,
  onDrop,
  onLift,
}: {
  model: PishpirikTableModel;
  cardWidth: number;
  pt: PishpirikStrings;
  /** A card was let go at this point on the screen; `landed` says whether it is being played. */
  onDrop: (card: CardId, x: number, y: number, landed: (played: boolean) => void) => void;
  /** A card was picked up (true) or put down (false). */
  onLift: (lifted: boolean) => void;
}) {
  const { view, selected } = model;
  // The card in the air (or waiting on the table to be played), drawn above the others.
  const [dragged, setDragged] = useState<CardId | null>(null);
  const [pan] = useState(() => new Animated.ValueXY());
  // Set at the very start of a press, so even a quick flick knows which card it moved.
  const pressed = useRef<{ id: CardId; x: number; y: number } | null>(null);
  // Each drag has its own number, so a late "go back" never moves a newer drag.
  const drag = useRef(0);
  // True from picking a card up to letting it go: a second finger meanwhile must not drop it.
  const active = useRef(false);
  // What the responder needs from the latest render; it is built once and never during a drag.
  const live = useRef({ yourTurn: model.yourTurn, hand: view.hand, onDrop, onLift });
  useLayoutEffect(() => {
    live.current = { yourTurn: model.yourTurn, hand: view.hand, onDrop, onLift };
  });

  /* eslint-disable react-hooks/refs -- the refs are only read and written inside touch handlers,
     which run outside render. */
  const responder = useMemo(() => {
    const home = (id: CardId, n: number) => {
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false, speed: 24, bounciness: 5 }).start(
        ({ finished }) => {
          if (finished && drag.current === n) setDragged((d) => (d === id ? null : d));
        },
      );
    };
    // Forgets the card once it has left the hand, so the same card dealt again in a later round
    // is drawn in the hand, not where this one was dropped.
    const forget = (id: CardId) => {
      pan.setOffset({ x: 0, y: 0 });
      pan.setValue({ x: 0, y: 0 });
      setDragged((d) => (d === id ? null : d));
    };
    const letGo = (x: number, y: number, over: boolean) => {
      const from = pressed.current;
      pressed.current = null;
      active.current = false;
      if (!from) return;
      const n = drag.current;
      live.current.onLift(false);
      pan.flattenOffset();
      if (!over) return home(from.id, n);
      live.current.onDrop(from.id, x, y, (played) => {
        if (!played) return home(from.id, n);
        // Waits where it landed until it leaves the hand; if it is somehow still there a while
        // later (the play was refused), it comes back.
        const check = (waited: number) => {
          if (drag.current !== n) return;
          if (!live.current.hand.includes(from.id)) return forget(from.id);
          if (waited >= 2500) return home(from.id, n);
          setTimeout(() => check(waited + 250), 250);
        };
        setTimeout(() => check(250), 250);
      });
    };
    return PanResponder.create({
      // Runs first on every press (outermost first); the card underneath then marks itself.
      onStartShouldSetPanResponderCapture: () => {
        if (!active.current) pressed.current = null;
        return false;
      },
      // A tap stays a tap (the card's own press); once the finger moves, the drag takes over.
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        pressed.current !== null && live.current.yourTurn && (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6),
      onPanResponderGrant: (_e, g) => {
        const from = pressed.current;
        if (!from) return;
        drag.current += 1;
        active.current = true;
        pan.stopAnimation();
        // The drag only starts after a few points: count the movement from where the press began.
        pan.setOffset({ x: g.moveX - from.x, y: g.moveY - from.y });
        pan.setValue({ x: 0, y: 0 });
        setDragged(from.id);
        live.current.onLift(true);
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_e, g) => letGo(g.moveX, g.moveY, true),
      // Something else took the touch (a call, the system): the card goes back.
      onPanResponderTerminate: () => letGo(0, 0, false),
      onPanResponderTerminationRequest: () => false,
    });
  }, [pan]);
  /* eslint-enable react-hooks/refs */

  const n = view.hand.length;
  const cardH = cardWidth * CARD_RATIO;
  const step = cardWidth * 0.64;
  const spread = 6; // degrees between two cards
  const mid = (n - 1) / 2;
  const width = cardWidth + Math.max(0, n - 1) * step;
  // Room above for a picked card to slide up, and below for the outer cards' tilt and drop.
  const lift = cardWidth * 0.24;
  const below = cardWidth * 0.2;
  // While the deck is being cut nothing is dealt yet; the cards fly in after.
  const dealing = useDealing() !== null;
  return (
    <View style={[styles.handArea, { minHeight: cardH + lift + below }]}>
      <View {...responder.panHandlers} style={[styles.handGrip, { width, height: cardH + lift + below }]} testID="hand">
        {(dealing ? [] : view.hand).map((id, i) => {
          const off = i - mid;
          const inAir = dragged === id;
          return (
            <DealIn
              key={id}
              index={i}
              from={{ x: (mid - i) * step, y: -cardH * 2.2 }}
              style={[
                styles.handCard,
                { left: i * step, top: lift + off * off * cardWidth * 0.03 },
                inAir && styles.handCardLifted,
              ]}
            >
              <Animated.View
                onStartShouldSetResponderCapture={(e) => {
                  if (!active.current) pressed.current = { id, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
                  return false;
                }}
                style={inAir && [styles.handCardInAir, { transform: pan.getTranslateTransform() }]}
              >
                <Card
                  id={id}
                  width={cardWidth}
                  rotate={off * spread}
                  selected={selected === id}
                  hoverLift
                  onPress={() => model.tap(id)}
                  testID="hand-card"
                  style={{ transformOrigin: '50% 110%' }}
                />
              </Animated.View>
            </DealIn>
          );
        })}
      </View>
      {model.yourTurn && selected !== null && (
        <Pop from={0.6} style={styles.playButtonBox}>
          <Pressable
            style={[styles.button, brassButton, styles.playButton]}
            onPress={() => model.play(selected)}
            accessibilityRole="button"
            testID="play"
          >
            <Text style={styles.buttonDarkText}>{pt.play}</Text>
          </Pressable>
        </Pop>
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
        {hidden.cards.map((id, i) => (
          <FlipIn key={id} index={i} width={short ? 26 : 40}>
            <Card id={id} width={short ? 26 : 40} />
          </FlipIn>
        ))}
      </View>
      {!hidden.shown && <Text style={styles.hiddenNote}>{pt.onlyYourSide}</Text>}
      <View style={styles.hiddenButtons}>
        {model.view.canShowHidden ? (
          <Pressable
            style={[styles.button, styles.buttonSmall, brassButton]}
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

/** The big moment: "Pishpirik! +10" on a brass plate over the table, with sparks, for its full time even when play goes on. */
function PishpirikBanner({
  moment,
  model,
  pt,
}: {
  moment: PishpirikEvent | null;
  model: PishpirikTableModel;
  pt: PishpirikStrings;
}) {
  const [scale] = useState(() => new Animated.Value(0.6));
  const id = moment?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    scale.setValue(0.6);
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: false }).start();
  }, [id, scale]);
  if (!moment) return null;
  const who = moment.seat === model.view.seat ? pt.you : model.names[moment.seat]!;
  const jack = moment.kind === 'jack';
  return (
    <View style={styles.bannerWrap} pointerEvents="none">
      <Sparks key={moment.id} size={jack ? 280 : 220} count={jack ? 24 : 16} />
      <Animated.View
        style={[
          styles.banner,
          jack && styles.bannerJack,
          {
            transform: [
              { scale },
              { rotate: scale.interpolate({ inputRange: [0.6, 1], outputRange: ['-14deg', '0deg'] }) },
            ],
          },
        ]}
        testID="pishpirik-banner"
      >
        <Text style={styles.bannerTitle}>{jack ? pt.jackPishpirik : pt.pishpirik}</Text>
        <Text style={[styles.bannerSub, moment.knocked && styles.bannerStruck]}>
          {who} · +{jack ? JACK_PISHPIRIK_POINTS : PISHPIRIK_POINTS}
        </Text>
        {/* Rrëzimi on the spot (rule 12.5): it meets one of the other side's, and both fall. */}
        {moment.knocked && (
          <Animated.View
            style={[
              styles.stamp,
              {
                transform: [
                  { rotate: '-9deg' },
                  { scale: scale.interpolate({ inputRange: [0.6, 1], outputRange: [2.2, 1] }) },
                ],
              },
            ]}
            testID="knocked-down"
          >
            <Text style={styles.stampTitle}>{pt.knockStamp}</Text>
            <Text style={styles.stampSub}>{pt.knockBoth}</Text>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

/** A few words on the felt, on a little shade of their own, so they can be read over the table's emblem. */
const feltNote: TextStyle = {
  color: 'rgba(250, 244, 232, 0.86)',
  fontSize: 11,
  fontWeight: '700',
  letterSpacing: 0.8,
  textTransform: 'uppercase',
  textAlign: 'center',
  paddingHorizontal: 8,
  paddingVertical: 1,
  borderRadius: 9,
  backgroundColor: 'rgba(0, 0, 0, 0.3)',
  overflow: 'hidden',
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: material.room, padding: 10, gap: 8, overflow: 'hidden' },
  roomLight: { ...StyleSheet.absoluteFill, backgroundImage: material.roomLight },
  tableZone: { flex: 1, paddingHorizontal: '1.5%', paddingTop: 6, paddingBottom: 10 },
  tableZoneShort: { paddingTop: 0, paddingBottom: 6 },
  tableBox: { flex: 1 },
  table3d: { flex: 1, transformOrigin: '50% 60%' },
  railSide: {
    ...StyleSheet.absoluteFill,
    top: 10,
    bottom: -10,
    backgroundColor: material.woodEdge,
    backgroundImage: 'linear-gradient(180deg, #2A160A 0%, #140904 100%)',
    boxShadow: '0px 30px 60px rgba(0, 0, 0, 0.75), 0px 12px 20px rgba(0, 0, 0, 0.5)',
  },
  rail: {
    flex: 1,
    backgroundColor: '#4A2817',
    backgroundImage: material.wood,
    boxShadow: 'inset 0px 2px 0px rgba(255, 220, 180, 0.25), inset 0px -2px 6px rgba(0, 0, 0, 0.5)',
  },
  grain: { ...StyleSheet.absoluteFill, backgroundImage: material.woodGrain },
  inlay: {
    flex: 1,
    padding: 3,
    backgroundColor: ink.brass,
    backgroundImage: material.brass,
    boxShadow: '0px 0px 0px 1px rgba(0, 0, 0, 0.45)',
  },
  felt: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: material.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    boxShadow: 'inset 0px 0px 70px rgba(0, 0, 0, 0.6), inset 0px 6px 12px rgba(0, 0, 0, 0.45)',
  },
  feltInner: { flex: 1, padding: 12 },
  feltInnerShort: { padding: 6 },
  markings: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  printOuter: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(243, 218, 156, 0.2)',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  printWide: { width: '58%', height: '62%' },
  printTall: { width: '86%', height: '46%', marginTop: '18%' },
  printInner: {
    ...StyleSheet.absoluteFill,
    margin: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(243, 218, 156, 0.1)',
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  wordmarkText: {
    fontFamily: serif,
    color: 'rgba(243, 218, 156, 0.2)',
    fontSize: 13,
    letterSpacing: 7,
    fontWeight: '700',
  },
  ornament: { color: 'rgba(243, 218, 156, 0.18)', fontSize: 8 },
  topRow: { alignItems: 'center', minHeight: 40 },
  topRowShort: { minHeight: 0 },
  middleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // From the bottom up; the margins take what is left of the height, if anything is.
  sideCol: { width: '20%', alignSelf: 'stretch', flexDirection: 'column-reverse' },
  sideSeat: { width: '100%', alignItems: 'center', marginVertical: 'auto' },
  portraitTop: { alignItems: 'center', paddingTop: 6, minHeight: 20 },
  sideColTall: { width: 78 },
  sideColClear: { marginLeft: 12 },
  seatTall: {
    minWidth: 0,
    width: 76,
    paddingHorizontal: 4,
    paddingVertical: 8,
    alignItems: 'center',
    gap: TALL_GAP,
    borderRadius: 14,
  },
  seatNameTall: { color: ink.ivory, fontWeight: '700', fontSize: 12, fontFamily: serif, maxWidth: 68 },
  capturesTall: { alignItems: 'center', gap: 4, marginTop: 2 },
  capturesLowest: { flexDirection: 'row', maxWidth: 68 },
  leave: {
    position: 'absolute',
    top: 12,
    left: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...leatherButton,
  },
  leaveText: { color: ink.ivory, fontSize: 15, fontWeight: '800' },
  sound: { position: 'absolute', top: 56, left: 12 },
  vibration: { position: 'absolute', top: 100, left: 12 },
  chatButton: { position: 'absolute', top: 12, right: 12 },
  notice: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    backgroundColor: 'rgba(60, 18, 12, 0.92)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: ink.danger,
  },
  noticeText: { color: ink.ivory, fontSize: 13, fontWeight: '700' },
  seat: {
    backgroundColor: '#1E1712',
    backgroundImage: material.plaque,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
    minWidth: 120,
    maxWidth: '100%',
    boxShadow: shadow.plaque,
  },
  seatStacked: { minWidth: 0, flex: 1, paddingHorizontal: 8, gap: 5 },
  wrap: { flexWrap: 'wrap', rowGap: 4 },
  seatSlim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SEAT_GAP,
    paddingVertical: 4,
    minWidth: 0,
    borderRadius: 12,
  },
  seatWithPileRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  seatWithPileCol: { alignSelf: 'stretch', alignItems: 'center', gap: 12 },
  seatHead: { flexDirection: 'row', alignItems: 'center', gap: SEAT_GAP },
  seatNames: { flexShrink: 1 },
  seatName: { color: ink.ivory, fontWeight: '700', fontSize: 15, fontFamily: serif },
  seatNameSmall: { fontSize: 13 },
  seatScore: { color: ink.brassLight, fontWeight: '700', fontSize: 12, letterSpacing: 0.3 },
  medallionRing: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink.brass,
    backgroundImage: material.brass,
    boxShadow: '0px 2px 5px rgba(0, 0, 0, 0.5)',
  },
  medallion: { alignItems: 'center', justifyContent: 'center' },
  medallionText: {
    color: '#FFFFFF',
    fontFamily: serif,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowRadius: 2,
    textShadowOffset: { width: 0, height: 1 },
  },
  captures: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', rowGap: 4 },
  yourPile: { position: 'absolute', left: 18, bottom: 16 },
  yourPileWide: { left: '11%', bottom: 18 },
  pileTop: { boxShadow: '0px 2px 2px rgba(0, 0, 0, 0.3), 0px 8px 16px rgba(0, 0, 0, 0.35)' },
  dots: { position: 'absolute', top: 4, right: 11, flexDirection: 'row', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: ink.brassLight },
  center: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  centerRow: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  centerApart: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  deckSide: { alignItems: 'flex-end' },
  centerColumn: { alignItems: 'center', gap: 14 },
  deck: { alignItems: 'center', gap: 6 },
  deckText: { ...feltNote },
  emptySlot: {
    position: 'absolute',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(243, 218, 156, 0.28)',
  },
  pileBox: { alignItems: 'center', gap: 6 },
  pileSlot: { left: 0, top: 0 },
  pileNote: { ...feltNote },
  pileNoteNarrow: { fontSize: 10, letterSpacing: 0.2, paddingHorizontal: 5 },
  bottom: { gap: 8 },
  bottomWide: { flexDirection: 'row', alignItems: 'stretch' },
  youCol: { gap: 8 },
  you: {
    flexDirection: 'row',
    gap: YOU_GAP,
    alignItems: 'center',
    backgroundColor: '#1E1712',
    backgroundImage: material.plaque,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
    boxShadow: shadow.plaque,
  },
  youCompact: { padding: 6 },
  youBody: { flex: 1, gap: 5 },
  youLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  youName: { color: ink.ivory, fontWeight: '700', fontSize: 16, fontFamily: serif },
  caj: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  cajLow: { transform: [{ scale: 1.05 }] },
  cajSeconds: { color: ink.ivoryMuted, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  cajSecondsLow: { color: '#FF9C8F' },
  status: {
    backgroundColor: '#15100C',
    backgroundImage: 'linear-gradient(180deg, rgba(30, 23, 18, 0.95) 0%, rgba(14, 10, 8, 0.95) 100%)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(212, 174, 98, 0.25)',
    boxShadow: 'inset 0px 2px 6px rgba(0, 0, 0, 0.6)',
    rowGap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  // Room for three lines on the smallest phone, whatever is said, so the table never moves with the words.
  statusCompact: { paddingVertical: 3, flexBasis: 62 },
  statusCentered: { textAlign: 'center' },
  statusLog: { color: ink.ivoryMuted, fontSize: 13, fontStyle: 'italic' },
  statusMain: { color: ink.ivory, fontSize: 16, fontWeight: '700', textAlign: 'center', fontFamily: serif },
  statusMainCompact: { fontSize: 14 },
  statusYours: { color: ink.brassLight },
  statusError: { color: ink.danger, fontSize: 13, fontWeight: '700' },
  handArea: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4 },
  handCard: { position: 'absolute' },
  handCardLifted: { zIndex: 30, elevation: 30 },
  // In the air the card lets the pointer through: letting go must not count as a tap on it, which
  // a browser would otherwise send because the card is still under the finger.
  handCardInAir: { opacity: 0.94, pointerEvents: 'none' },
  // The browser never scrolls, selects or zooms where the cards are held.
  handGrip: { touchAction: 'none', userSelect: 'none' } as ViewStyle,
  dropGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(243, 218, 156, 0.7)',
    backgroundImage:
      'radial-gradient(ellipse at 50% 50%, rgba(255, 226, 150, 0.22) 0%, rgba(255, 226, 150, 0.06) 45%, rgba(0, 0, 0, 0) 70%)',
    boxShadow: 'inset 0px 0px 40px rgba(255, 214, 120, 0.45)',
  },
  button: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { paddingHorizontal: 12, paddingVertical: 7 },
  playButtonBox: { position: 'absolute', right: 6, bottom: 10 },
  playButton: { paddingHorizontal: 22 },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15, textAlign: 'center' },
  buttonDarkText: { color: '#2A1E05', fontWeight: '800', fontSize: 14, letterSpacing: 0.3, textAlign: 'center' },
  buttonQuietText: { color: ink.ivory, fontWeight: '700', fontSize: 15 },
  buttonDanger: {
    backgroundColor: '#9E2A20',
    backgroundImage: 'linear-gradient(180deg, #C4443A 0%, #8E2219 100%)',
    borderWidth: 1,
    borderColor: '#5E140E',
    boxShadow: '0px 3px 0px #4E0F0A, 0px 8px 16px rgba(0, 0, 0, 0.45)',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 4, 3, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    backgroundColor: '#1E1712',
    backgroundImage: material.panel,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ink.brass,
    minWidth: 260,
    boxShadow: '0px 20px 50px rgba(0, 0, 0, 0.6), inset 0px 1px 0px rgba(255, 240, 210, 0.1)',
  },
  dialogBody: { padding: 20, gap: 16 },
  dialogTitle: { color: ink.ivory, fontSize: 20, fontWeight: '700', textAlign: 'center', fontFamily: serif },
  dialogText: { color: ink.ivoryMuted, fontSize: 14, textAlign: 'center' },
  dialogButtons: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  hiddenPanel: {
    position: 'absolute',
    bottom: 22,
    alignSelf: 'center',
    backgroundColor: '#1E1712',
    backgroundImage: material.panel,
    borderRadius: 14,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: ink.brass,
    alignItems: 'center',
    boxShadow: '0px 12px 30px rgba(0, 0, 0, 0.6)',
  },
  hiddenPanelShort: { bottom: 'auto', top: 8, right: 8, alignSelf: 'auto', padding: 6, gap: 4 },
  hiddenTitle: { color: ink.ivory, fontWeight: '700', fontSize: 13, fontFamily: serif },
  hiddenRow: { flexDirection: 'row', gap: 6 },
  hiddenButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hiddenNote: { color: ink.ivoryMuted, fontSize: 12 },
  hiddenClose: { padding: 4 },
  bannerWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  banner: {
    backgroundColor: ink.brass,
    backgroundImage: material.brass,
    borderRadius: 16,
    paddingHorizontal: 30,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFF1C4',
    boxShadow:
      '0px 14px 40px rgba(0, 0, 0, 0.6), 0px 0px 0px 6px rgba(212, 174, 98, 0.3), 0px 0px 40px rgba(255, 214, 120, 0.55), inset 0px 2px 0px rgba(255, 255, 255, 0.6)',
  },
  bannerJack: {
    backgroundImage: 'linear-gradient(180deg, #FFF4CF 0%, #F0CF7A 45%, #C99A3E 75%, #F6E2A6 100%)',
    borderColor: '#FFFFFF',
  },
  bannerTitle: {
    color: '#3A2805',
    fontWeight: '800',
    fontSize: 30,
    fontFamily: serif,
    letterSpacing: 0.5,
    textShadowColor: 'rgba(255, 248, 220, 0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
  bannerSub: { color: '#5A4210', fontWeight: '800', fontSize: 15, letterSpacing: 0.5 },
  bannerStruck: { textDecorationLine: 'line-through', opacity: 0.7 },
  stamp: {
    marginTop: 6,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: '#C0352B',
    backgroundColor: 'rgba(40, 6, 4, 0.55)',
  },
  stampTitle: { color: '#FF6B5E', fontSize: 22, fontWeight: '900', letterSpacing: 1.5, fontFamily: serif },
  stampSub: { color: '#FFD9D3', fontSize: 12, fontWeight: '700' },
});

export const tableStyles = styles;

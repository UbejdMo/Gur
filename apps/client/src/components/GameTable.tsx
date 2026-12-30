import { useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tileId, turnSeconds } from '@gur/engine';
import type { TileId } from '@gur/engine';
import { Text, TextLimit, tableTextMax } from '@/components/Text';
import { DepthBox } from './DepthBox';
import { COACH_LOW } from './Coach';
import { DiscardRow, SeatBadge } from './DiscardRow';
import { FreshCover } from './FreshCover';
import { FullscreenButton } from './FullscreenButton';
import { CloseIcon } from './icons';
import { MiddlePile } from './MiddlePile';
import { PlayerPanel } from './PlayerPanel';
import { RACK_ENDS, Rack, slotFor } from './Rack';
import type { RackHandle } from './Rack';
import { RACK_HIGH } from './RackBody';
import { Tile } from './Tile';
import { VibrateButton } from './VibrateButton';
import { WholeLines } from './WholeLines';
import {
  BLOCK_BADGE,
  SIDEWAYS_RACK_COLS,
  discardRowHeight,
  feltLayout,
  pileHeight,
  sidewaysRack,
} from '@/game/feltLayout';
import type { RowBadge } from '@/game/feltLayout';
import { MIDDLE_REACH, MIDDLE_REACH_LOW, seatsAround, within } from '@/game/tableModel';
import { useAskBeforeBack } from '@/hooks/askBeforeBack';
import { vibration } from '@/hooks/vibration';
import { useTurnBuzz } from '@/hooks/useTurnBuzz';
import type { TableModel } from '@/game/tableModel';
import { brassButton, colors, leatherButton, leatherPanel, material, room, serif, shadow } from '@/theme';
import { tileName, translateRefusal, useT } from '@/i18n';
import { ThemeContext } from '@/cosmetics/themes';
import { useShop } from '@/account';
import { FeltDress, feltStyle, hasEmblem, tableSkinOf } from './FeltDress';
import { PlayerCardSheet } from './PlayerStats';

type Props = {
  /** The game as you see it and what you can do in it: the practice game, or a game on the server. */
  table: TableModel;
  /** Shown over the table: the results when a round ends. */
  overlay?: ReactNode;
  /** Leaving the game, after the player confirmed. Without it the table has no leave button. */
  onLeave?: () => void;
  /** What leaving means, said when the player is asked to confirm. */
  leaveNote?: string;
  /** For each seat, what that player just said (online games): it pops up over their panel. */
  speech?: readonly ({ id: number; text: string } | null)[];
  /** The chat button (online games), next to the leave button. */
  chatButton?: ReactNode;
  /** The coach of the guided game is over the felt's left side (see `Coach`): on a low table, where it
      would lie on the tiles, everything on the felt keeps to its right. */
  coached?: boolean;
};

/**
 * The game table, for two to four players. Play runs counter-clockwise: you, the player on
 * your right, the one across, the one on your left. With three players the seat across is
 * empty; with two, the other player sits across.
 *
 * Sideways, the felt is a table seen from above and takes the full width: the other players
 * sit at its left, far and right edges, the pile is in the centre (on a very low table beside
 * the two rows that fit), and your rack lies below with your own panel, the status and the
 * buttons at its two ends. Upright, the others' panels are in a line on top, and on the felt
 * their tiles lie round the pile as they sit.
 *
 * In front of each player lie the last six tiles left for them: the ones the player before
 * them discarded. So a tile you discard lands in front of the player on your right, and the
 * tiles in front of you are the ones you were offered. The newest discard and the top of
 * the middle can be tapped, or dragged onto the rack to land exactly where you want them.
 *
 * A tile dragged up off the rack is thrown away wherever it is let go, except on the middle:
 * laid there, the 15th tile closes. So a player whose rack closes can still throw a tile and
 * play on (to wait for a double, say).
 *
 * Buttons here are never given `disabled`: a button that disables itself in the middle of its
 * own press leaves the web responder stuck, which stops the next drag. They ignore presses
 * that aren't allowed instead, and still report "disabled" to screen readers.
 */
/** The table, every tile on it drawn in your own design (every player sees their own; a close is shown in the closer's). */
export function GameTable(props: Props) {
  return (
    <ThemeContext.Provider value={props.table.theme ?? 'classic'}>
      <TableInRoundDesign {...props} />
    </ThemeContext.Provider>
  );
}

function TableInRoundDesign({ table: p, overlay, onLeave, leaveNote, speech, chatButton, coached = false }: Props) {
  const t = useT();
  const { view, names } = p;
  const { round } = view;
  const YOU = view.seat;
  const playing = view.status === 'playing';
  const around = seatsAround(YOU, view.players.length);
  // The phone buzzes when your turn comes (the button at the table turns it off).
  useTurnBuzz(p.yourTurn, vibration.yourTurn);
  // Your table and your rack, in the designs you use (Classic until you choose).
  const { loadout } = useShop();
  const tableSkin = tableSkinOf(loadout.table);
  // A player whose card is open (their stats in Gur), by seat.
  const [cardSeat, setCardSeat] = useState<number | null>(null);
  // The game uses the whole screen, so it keeps clear of a notch or rounded corners itself.
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = screen.width - insets.left - insets.right;
  const height = screen.height - insets.top - insets.bottom;
  const wide = width >= 560 && width > height;
  const short = height < 560;
  /** A wide table with little height: a phone held sideways. */
  const low = wide && short;
  // While a tile from the table is in the air, the table is lifted above the rack so it stays in view.
  const [lifted, setLifted] = useState(false);
  const [feltSize, setFeltSize] = useState<{ width: number; height: number } | null>(null);
  const rackRef = useRef<RackHandle>(null);
  const middleRef = useRef<ComponentRef<typeof View>>(null);
  const [leaving, setLeaving] = useState(false);
  // Going back (Android's button or edge, a browser's Back) asks as the X does, and going back again takes it away.
  useAskBeforeBack(Boolean(onLeave) && view.status !== 'matchOver', () => setLeaving((asking) => !asking));
  const { drawMiddle, takeDiscard, takeIndicator, dropUp: playUp } = p;
  // A tile dragged up off the rack: let go on the middle it closes, anywhere else it is thrown away.
  // The same function from render to render, as the rack's drag handling needs.
  const reach = low ? MIDDLE_REACH_LOW : MIDDLE_REACH;
  const dropUp = useMemo(
    () => (tile: TileId, at: { x: number; y: number }) => {
      const middle = middleRef.current;
      if (!middle) return playUp(tile, false);
      middle.measureInWindow((x, y, w, h) => playUp(tile, within(at, { x, y, w, h }, reach)));
    },
    [playUp, reach],
  );
  // A tile let go over the rack lands on that slot; let go anywhere else, it goes back.
  const dropOnRack = useMemo(
    () => ({
      middle: (x: number, y: number) => rackRef.current?.locate(x, y, (place) => place && drawMiddle(place)),
      discard: (x: number, y: number) => rackRef.current?.locate(x, y, (place) => place && takeDiscard(place)),
      indicator: (x: number, y: number) => rackRef.current?.locate(x, y, (place) => place && takeIndicator(place)),
    }),
    [drawMiddle, takeDiscard, takeIndicator],
  );

  // Beside the rack of a phone held sideways, or of a small tablet, there is less room for words: there they are
  // shorter.
  const says = low || (wide && width < 1100) ? { ...t.table, ...t.table.beside } : t.table;
  const status = !playing
    ? says.roundOver
    : !p.yourTurn
      ? says.playing(names[round.current]!)
      : round.phase === 'draw'
        ? says.yourTurn
        : p.canClose
          ? says.canClose
          : p.tookIndicator
            ? says.tookIndicator
            : p.selected === null
              ? says.dragToDiscard
              : says.discardOrMove;

  // A phone held sideways: 300 to 400 points of height (less inside a browser, where the
  // address bar takes its share), so everything around the rack is squeezed to the minimum.
  const tight = wide && height < 420;
  // An upright phone with little height to spare (inside a browser, say): what is not a tile is made
  // lower, so the tiles on the table are as easy to read as on a tall one.
  const snug = !wide && height < 700;

  // The tiles come first: they are what a player looks at, and their colours must be plain on the
  // smallest phone. Sideways the rack gets up to 47% of the height and its tiles are as big as that
  // allows (a rack is RACK_HIGH tiles high, a tile 1.4 times as tall as wide and a point narrower than
  // its slot); upright they are as big as the width allows. The felt's own tiles are a little smaller.
  const rackShare = tight ? 0.47 : short ? 0.44 : wide ? 0.42 : 0.3;
  const rackMaxSlot = Math.max(24, Math.min(64, Math.floor((height * rackShare) / (1.4 * RACK_HIGH)) + 1));
  const feltTile = Math.floor(
    tight
      ? Math.max(22, height / 13)
      : wide
        ? Math.max(22, Math.min(44, height / (short ? 15 : 18)))
        : Math.max(24, Math.min(44, width / 13, height / 22)),
  );

  // Sideways, the rack is only as wide as a hand needs; what is left at its two ends holds
  // your panel with the status, and the joker with the buttons.
  const pad = tight ? 6 : short ? 8 : 16;
  const contentWidth = Math.min(width, 1280) - pad * 2;
  const sideMin = tight ? 126 : short ? 140 : 190;
  const sideGap = tight ? 4 : 8;
  const rackEnds = tight ? 16 : short ? 18 : wide ? 40 : width > 560 ? 24 : RACK_ENDS;
  const sideways = sidewaysRack(contentWidth - 2 * (sideMin + sideGap), rackMaxSlot, rackEnds);
  // A tile on your rack is a point narrower than its slot.
  const rackTile = (wide ? sideways.slot : slotFor(width - 2 * RACK_INSET, rackEnds, rackMaxSlot)) - 1;

  /** Somebody's panel; `room` is how wide it may be, at the sideways table. */
  const panel = (seat: number | null, { compact = false, fit = false, room = undefined as number | undefined } = {}) =>
    seat === null ? null : (
      <PlayerPanel
        key={seat}
        name={names[seat]!}
        seat={seat}
        avatarUrl={p.avatars?.[seat] ?? null}
        tileCount={view.players[seat]!.tileCount}
        points={view.players[seat]!.total}
        isTurn={playing && round.current === seat}
        you={seat === YOU}
        // The clock is shown on whoever it is running for, out of the whole turn (30 s for a first turn).
        secondsLeft={playing && round.current === seat ? p.secondsLeft : undefined}
        totalSeconds={turnSeconds(view)}
        compact={compact}
        fit={fit}
        room={room}
        // Yours shares its line with the buttons: on a narrow phone it is smaller, or its points would be cut off.
        small={(wide && !short) || (!wide && seat === YOU && (snug || width < 380))}
        tiny={low}
        slim={snug && seat !== YOU}
        narrow={snug && seat !== YOU && width < 360}
        // Only the points where the number of tiles has no room: three panels side by side on an upright phone, or
        // yours on the narrowest phones, and while the Close button takes a good part of its line.
        brief={
          low ||
          (wide ? room !== undefined && room < ROOM_FOR_ALL : seat === YOU ? p.canClose || width < 360 : width < 560)
        }
        speech={speech?.[seat] ?? null}
        // Players near the top of the screen get theirs below, so it stays on screen; on a low table that is everybody.
        speechBelow={seat !== YOU && (!wide || low || seat === around.across)}
        speechAlign={seat === around.right ? 'right' : seat === around.across && !wide ? 'middle' : 'left'}
        look={p.looks?.[seat] ?? null}
        // A tap on a player opens their card: stats, and a friend request for a signed-in player.
        onPress={
          p.bots || p.publicIds?.[seat] || (seat === YOU && p.looks?.[seat]) ? () => setCardSeat(seat) : undefined
        }
      />
    );

  // The felt's own size decides how big the discards are and how much of the pile is drawn.
  // Until it has been measured, go by the screen. Its rim and padding come off each way.
  // The rail and its brass inlay go round the felt; the felt's own padding keeps tiles off its
  // rounded corners.
  const rail = tight ? 6 : short ? 9 : wide ? 16 : 10;
  const radius = tight ? 34 : short ? 54 : wide ? 120 : 40;
  const feltPadX = tight ? 14 : short ? 22 : wide ? 44 : 8;
  const feltPadY = tight ? 4 : short ? 8 : wide ? 14 : snug ? 8 : 10;
  const frame = 2 * (rail + 3);
  // What the coach of the guided game takes from a low felt's left side.
  const kept = coached && low ? COACH_LOW.left + screen.width * COACH_LOW.share + 8 - (pad + frame / 2 + feltPadX) : 0;
  const feltW = (feltSize?.width ?? (wide ? contentWidth - frame : width - 20 - frame)) - 2 * feltPadX - kept;
  const feltH = (feltSize?.height ?? (wide ? height * 0.45 - frame : 330 - frame)) - 2 * feltPadY;
  const panelHeight = short ? 34 : 50;
  const sizes = feltLayout(feltW, feltH, feltTile, {
    wide,
    dense: tight,
    panelWidth: short ? 128 : 154,
    panelHeight,
    // Hardly bigger than the tiles on your own rack, however much room there is.
    maxDiscard: Math.min(wide ? 36 : Math.round(feltTile * 1.27), rackTile + 4),
    seats: view.players.length,
  });

  // On a low table your badge is level with your row, or lower where the pile over it comes down that far.
  const pileEnds = (around.across === null ? 0 : panelHeight + 6) + pileHeight(feltTile, tight);
  const badgeTop = Math.min(feltH - 20, Math.max(pileEnds, feltH - (discardRowHeight(sizes.discardTile) + 20) / 2));

  const pile = (
    <MiddlePile
      count={round.middleCount}
      indicator={round.indicator}
      canDraw={p.yourTurn && round.phase === 'draw'}
      onDraw={drawMiddle}
      onDropAt={dropOnRack.middle}
      onDragChange={setLifted}
      indicatorTaken={round.indicatorTakenBy !== null}
      onTakeIndicator={takeIndicator}
      onIndicatorDropAt={dropOnRack.indicator}
      tileWidth={feltTile}
      maxStacks={sizes.stacks}
      dense={tight}
      narrow={!wide && view.players.length > 2}
      closeHere={p.canClose}
      ref={middleRef}
    />
  );

  // A discard is left for the next player, so it lies in front of them, not of whoever discarded it.
  const seats = view.players.length;
  const leftFor = (seat: number | null, badge: RowBadge = 'full', side?: 'left' | 'right') =>
    seat === null ? null : (
      <DiscardRow
        key={`left for ${seat}`}
        name={names[seat]!}
        seat={seat}
        you={seat === YOU}
        discards={round.discards.filter((d) => (d.by + 1) % seats === seat).map((d) => d.tile)}
        last={round.lastDiscard && (round.lastDiscard.by + 1) % seats === seat ? round.lastDiscard.tile : null}
        takeable={seat === YOU && p.lastDiscardTakeable}
        joker={round.joker}
        tileWidth={sizes.discardTile}
        badge={badge}
        cols={side && sizes.sideCols}
        badgeAt={side}
        clear={hasEmblem(loadout.table)}
        onTake={takeDiscard}
        onDropAt={dropOnRack.discard}
        onDragChange={setLifted}
      />
    );

  const onFeltLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setFeltSize((old) => (old && old.width === w && old.height === h ? old : { width: w, height: h }));
  };

  // The table: a walnut rail with a brass inlay round the baize, leaning away a little, as in Pishpirik.
  // It leans in a box of its own, so the rack, the panels and leaving's question are drawn over it
  // on a phone too (DepthBox); the box is what is lifted above the rack while a tile is in the air.
  const onTable = (felt: ReactNode) => (
    <DepthBox
      eye={1400}
      lean={`${tight ? 6 : short ? 8 : wide ? 12 : 7}deg`}
      style={[wide ? styles.tableWide : styles.tableNarrow, lifted && styles.lifted]}
      viewStyle={styles.table3d}
    >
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
          {felt}
        </View>
      </View>
    </DepthBox>
  );
  const feltShape = {
    borderRadius: radius - rail,
    paddingLeft: feltPadX + kept,
    paddingRight: feltPadX,
    paddingVertical: feltPadY,
  };
  // Somebody's part of the felt comes to the front with what they say, over the tiles beside it.
  const talking = (seat: number | null) => (seat !== null && speech?.[seat] ? styles.talking : null);

  const felt = wide ? (
    // A table seen from above: left, across and right sit at its edges with their tiles in
    // front of them, the pile is in the centre, and your tiles lie nearest your rack.
    <View
      style={[styles.felt, feltStyle(tableSkin), styles.feltCross, feltShape]}
      testID="felt"
      onLayout={onFeltLayout}
    >
      <FeltDress
        skin={tableSkin}
        design={loadout.table}
        size={Math.min(140, (feltSize?.height ?? 200) * 0.5)}
        emblem={Math.min(300, (feltSize?.height ?? 200) * 0.78)}
      />
      {!hasEmblem(loadout.table) && <Markings wide label={!short} />}
      {around.left !== null && (
        <View style={[styles.feltSide, talking(around.left)]}>
          {panel(around.left, { room: sizes.panelRoom.side })}
          {leftFor(around.left, 'none', 'left')}
        </View>
      )}
      {sizes.arrangement === 'crossFlat' ? (
        // A low table has the height for two rows: the one across over yours. The pile is beside them,
        // high up under the panel of the player across, clear of the tiles thrown up off the rack.
        <View style={styles.feltFlat}>
          <View style={[styles.feltFlatPile, talking(around.across)]}>
            {panel(around.across, { room: sizes.panelRoom.across })}
            {pile}
            <View style={[styles.feltFlatYou, { top: badgeTop }]} pointerEvents="none">
              <SeatBadge name={names[YOU]!} seat={YOU} you />
            </View>
          </View>
          <View style={styles.feltFlatRows}>
            {leftFor(around.across, 'none') ?? <View />}
            {leftFor(YOU, 'none')}
          </View>
        </View>
      ) : (
        <View style={styles.feltCentre}>
          <View style={[styles.feltAcross, talking(around.across)]}>
            {panel(around.across, { room: sizes.panelRoom.across })}
            {leftFor(around.across, 'none')}
          </View>
          {pile}
          {leftFor(YOU)}
        </View>
      )}
      {around.right !== null && (
        <View style={[styles.feltSide, talking(around.right)]}>
          {panel(around.right, { room: sizes.panelRoom.side })}
          {leftFor(around.right, 'none', 'right')}
        </View>
      )}
    </View>
  ) : (
    <View
      style={[styles.felt, feltStyle(tableSkin), styles.feltNarrow, feltShape]}
      testID="felt"
      onLayout={onFeltLayout}
    >
      <FeltDress
        skin={tableSkin}
        design={loadout.table}
        size={Math.min(140, (feltSize?.width ?? 200) * 0.45)}
        emblem={Math.min(300, (feltSize?.width ?? 200) * 0.66, (feltSize?.height ?? 300) * 0.6)}
      />
      {!hasEmblem(loadout.table) && <Markings wide={false} label={false} />}
      {/* As the players sit: across on top, left and right beside the pile, you at the bottom. */}
      {leftFor(around.across) ?? <View />}
      <View style={[styles.feltBeside, around.across === null && seats === 3 && { paddingTop: BLOCK_BADGE }]}>
        {leftFor(around.left, 'full', 'left')}
        <View style={styles.feltMiddle}>{pile}</View>
        {leftFor(around.right, 'full', 'right')}
      </View>
      {leftFor(YOU)}
    </View>
  );

  // What just happened, what to do now and, when a move was refused, why. Beside the rack there is only so
  // much room, so there what fits is shown whole and the rest left out.
  const statusPanel = (
    <WholeLines
      fit={wide}
      style={[
        styles.statusPanel,
        wide ? styles.statusPanelSide : styles.statusPanelLine,
        low && styles.statusPanelLow,
        tight && styles.statusPanelTight,
        snug && styles.statusPanelSnug,
      ]}
    >
      {p.log && (
        <Text
          style={[styles.log, low && styles.logLow, tight && styles.logTight]}
          numberOfLines={wide ? undefined : 2}
          testID="log"
        >
          {p.log}
        </Text>
      )}
      <Text
        style={[styles.status, low && styles.statusLow, tight && styles.statusTight, p.canClose && styles.statusClose]}
        testID="status"
        accessibilityLiveRegion="polite"
      >
        {status}
      </Text>
      {p.message && (
        <Text style={[styles.message, tight && styles.messageTight]} testID="message">
          {translateRefusal(p.message)}
        </Text>
      )}
    </WholeLines>
  );

  const controls = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !p.canDiscard }}
        onPress={() => p.canDiscard && p.discard()}
        style={[styles.button, wide && styles.buttonSide, !p.canDiscard && styles.dim]}
      >
        <Text style={[styles.buttonText, !p.canDiscard && styles.dimText]}>{t.table.discard}</Text>
      </Pressable>
      {/* Close only appears once the rack shows a closing hand: every tile connected, one to spare. */}
      {p.canClose && (
        <Pressable
          accessibilityRole="button"
          onPress={() => p.close()}
          style={[styles.button, wide && styles.buttonSide, styles.closeButton]}
        >
          <Text style={styles.buttonText}>{t.table.close}</Text>
        </Pressable>
      )}
      <View
        style={[styles.jokerBox, tight && styles.jokerBoxTight, snug && styles.jokerBoxSnug]}
        accessibilityLabel={t.table.jokerIs(tileName(tileId(round.joker.color, round.joker.number), t))}
      >
        <Text style={[styles.jokerLabel, snug && styles.jokerLabelSnug]} allowFontScaling={false}>
          {t.table.joker}
        </Text>
        <Tile
          id={tileId(round.joker.color, round.joker.number)}
          width={tight ? Math.min(28, Math.round(height / 14)) : snug ? 28 : 30}
          testID="joker-tile"
        />
        <Text style={styles.hidden} testID="joker">
          {round.joker.color} {round.joker.number}
        </Text>
      </View>
    </>
  );

  const rack = (
    <Rack
      design={loadout.rack}
      ends={rackEnds}
      // A crest may reach over the table's rim, or into the gap under the buttons.
      above={wide ? pad + rail + 8 : 8}
      ref={rackRef}
      layout={p.layout}
      joker={round.joker}
      aceHigh={view.settings.aceHigh}
      selected={p.selected}
      onSelect={p.select}
      onMoveSelected={p.moveSelected}
      onDrop={p.drop}
      onDropUp={dropUp}
      maxSlot={wide ? sideways.slot : rackMaxSlot}
      maxCols={wide ? SIDEWAYS_RACK_COLS : undefined}
      onResize={p.resize}
    />
  );

  const leaveButton = onLeave && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.table.leaveGame}
      testID="leave-game"
      onPress={() => setLeaving(true)}
      style={({ pressed }) => [styles.leave, low && styles.leaveTight, pressed && styles.leavePressed]}
    >
      <CloseIcon size={low ? 12 : 14} />
    </Pressable>
  );

  return (
    // On a phone held sideways the words beside the rack have a place of a given height, and no more.
    <TextLimit max={short ? 1 : tableTextMax}>
      <View
        style={[
          styles.screen,
          {
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        {wide ? (
          <View style={[styles.wideContent, { padding: pad }, short && styles.wideShort]}>
            {onTable(felt)}
            <View style={[styles.rackRow, { gap: sideGap }]}>
              {/* The side panels are laid over their columns, so the rack alone sets the row's height. */}
              <View style={styles.rackSide}>
                <View style={styles.rackSideFill}>
                  {panel(YOU)}
                  {statusPanel}
                  {/* On a low screen the felt has no corner to spare: its buttons are here. */}
                  {short && (
                    <View style={styles.sideButtons}>
                      {leaveButton}
                      {chatButton}
                      <VibrateButton tight />
                      <FullscreenButton compact />
                    </View>
                  )}
                </View>
              </View>
              <View style={{ width: sideways.width }}>{rack}</View>
              <View style={styles.rackSide}>
                <View style={[styles.rackSideFill, styles.rackSideEnd]}>{controls}</View>
              </View>
            </View>
            {/* In the empty corners of the felt: leaving, the chat and the vibration, and full screen for browsers that can. */}
            {!short && (
              <>
                <View style={[styles.corner, styles.cornerRow, { top: pad + 16, left: pad + 16 }]}>
                  {leaveButton}
                  {chatButton}
                  <VibrateButton />
                </View>
                <View style={[styles.corner, { top: pad + 16, right: pad + 16 }]}>
                  <FullscreenButton compact />
                </View>
              </>
            )}
          </View>
        ) : (
          <View style={[styles.narrowContent, snug && styles.narrowSnug]}>
            <View style={styles.panelRow}>
              {leaveButton}
              {panel(around.left, { compact: true })}
              {panel(around.across, { compact: true })}
              {panel(around.right, { compact: true })}
            </View>
            {onTable(felt)}
            <View style={styles.statusLine}>
              {statusPanel}
              <View style={styles.lineButtons}>
                {chatButton}
                <VibrateButton />
              </View>
            </View>
            <View style={styles.statusRow}>
              <View style={styles.youCell}>{panel(YOU, { fit: true })}</View>
              {controls}
            </View>
            {/* Almost from edge to edge, so the tiles are as big as the screen allows. */}
            <View style={{ marginHorizontal: RACK_INSET - (snug ? SNUG_PAD : NARROW_PAD) }}>{rack}</View>
          </View>
        )}

        {overlay}
        {cardSeat !== null && (
          <PlayerCardSheet
            game="gur"
            name={names[cardSeat] ?? ''}
            publicId={p.publicIds?.[cardSeat] ?? null}
            bot={p.bots?.[cardSeat] ?? false}
            look={p.looks?.[cardSeat] ?? null}
            you={cardSeat === YOU}
            onClose={() => setCardSeat(null)}
          />
        )}

        {leaving && onLeave && (
          <View style={styles.confirm} testID="leave-confirm">
            <View style={styles.confirmBox} accessibilityRole="alert">
              <Text style={styles.confirmTitle}>{t.table.leaveAsk}</Text>
              {leaveNote && <Text style={styles.confirmText}>{leaveNote}</Text>}
              <View style={styles.confirmRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLeaving(false);
                    onLeave();
                  }}
                  style={[styles.confirmButton, styles.confirmLeave]}
                >
                  <Text style={styles.confirmLeaveText}>{t.common.leave}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setLeaving(false)} style={styles.confirmButton}>
                  <Text style={styles.confirmKeepText}>{t.table.keepPlaying}</Text>
                </Pressable>
              </View>
            </View>
            <FreshCover />
          </View>
        )}
      </View>
    </TextLimit>
  );
}

/**
 * What is printed on the baize, faint: an oval line round the middle with the game's name at its
 * foot, as on Pishpirik's table. Only a picture, under everything on the felt; it lets every touch through.
 */
function Markings({ wide, label }: { wide: boolean; label: boolean }) {
  return (
    <View style={styles.markings} pointerEvents="none" aria-hidden>
      <View style={[styles.printOuter, wide ? styles.printWide : styles.printTall]}>
        <View style={styles.printInner} />
        {label && (
          <View style={styles.wordmark}>
            <Text style={styles.ornament}>◆</Text>
            <Text style={styles.wordmarkText}>GUR</Text>
            <Text style={styles.ornament}>◆</Text>
          </View>
        )}
      </View>
    </View>
  );
}

/** An opponent's panel this wide has room for the number of their tiles too, in both languages. */
const ROOM_FOR_ALL = 176;

/** Round everything on an upright screen, and on a low one. */
const NARROW_PAD = 10;
const SNUG_PAD = 8;
/** How far the rack stays from an upright screen's edges: its sides stand out that much. */
const RACK_INSET = 2;

const styles = StyleSheet.create({
  markings: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  printOuter: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(243, 218, 156, 0.14)',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  printWide: { width: '50%', height: '66%' },
  printTall: { width: '84%', height: '38%' },
  printInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    margin: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(243, 218, 156, 0.07)',
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  wordmarkText: {
    fontFamily: serif,
    color: 'rgba(243, 218, 156, 0.16)',
    fontSize: 12,
    letterSpacing: 7,
    fontWeight: '700',
  },
  ornament: { color: 'rgba(243, 218, 156, 0.14)', fontSize: 8 },
  // Nothing reaches past the screen's edges: the table leaning back is a little wider at its front,
  // which on a wide screen would make the page a pixel or two wider than the window.
  screen: { flex: 1, overflow: 'hidden', ...room },
  wideContent: { flex: 1, gap: 12, width: '100%', maxWidth: 1280, alignSelf: 'center' },
  wideShort: { gap: 6 },
  corner: { position: 'absolute' },
  cornerRow: { flexDirection: 'row', gap: 8 },
  leave: {
    alignSelf: 'flex-start',
    padding: 9,
    borderRadius: 999,
    ...leatherButton,
  },
  leaveTight: { padding: 6 },
  leavePressed: { opacity: 0.6 },
  confirm: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 50,
    elevation: 50,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    padding: 20,
    gap: 10,
    ...leatherPanel,
  },
  confirmTitle: { color: colors.accentLight, fontSize: 21, fontWeight: '700', fontFamily: serif },
  confirmText: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  confirmRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  confirmButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 22,
    ...leatherButton,
  },
  // Leaving is the red one, so it is never the inviting brass button.
  confirmLeave: {
    backgroundColor: colors.jokerBox,
    backgroundImage: material.joker,
    borderColor: 'rgba(243, 218, 156, 0.6)',
  },
  confirmLeaveText: { color: colors.text, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  confirmKeepText: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  // Your rack with a panel at each end: you and the status on the left, joker and buttons on the right.
  rackRow: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center' },
  rackSide: { flex: 1, minWidth: 0 },
  rackSideFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, gap: 6, overflow: 'hidden' },
  rackSideEnd: { justifyContent: 'center' },
  sideButtons: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  narrowContent: { flex: 1, padding: NARROW_PAD, gap: 10 },
  narrowSnug: { padding: SNUG_PAD, gap: 7 },
  panelRow: { flexDirection: 'row', gap: 8, zIndex: 5 },
  // Your panel gives way to the buttons (Close makes the row fuller) rather than lying under them.
  youCell: { flex: 1, minWidth: 0 },
  // The table, leaning back from its front edge.
  table3d: { flex: 1, transformOrigin: '50% 60%' },
  tableWide: { flex: 1, minHeight: 0 },
  tableNarrow: { flex: 1, minHeight: 200 },
  railSide: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 8,
    bottom: -8,
    backgroundColor: colors.woodDark,
    backgroundImage: material.woodSide,
    boxShadow: '0px 24px 48px rgba(0, 0, 0, 0.7), 0px 10px 18px rgba(0, 0, 0, 0.45)',
  },
  rail: {
    flex: 1,
    backgroundColor: colors.wood,
    backgroundImage: material.wood,
    boxShadow: 'inset 0px 2px 0px rgba(255, 220, 180, 0.25), inset 0px -2px 6px rgba(0, 0, 0, 0.5)',
  },
  grain: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: material.woodGrain },
  inlay: {
    flex: 1,
    padding: 3,
    backgroundColor: colors.bolt,
    backgroundImage: material.brass,
    boxShadow: '0px 0px 0px 1px rgba(0, 0, 0, 0.45)',
  },
  felt: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    boxShadow: 'inset 0px 0px 60px rgba(0, 0, 0, 0.55), inset 0px 6px 12px rgba(0, 0, 0, 0.4)',
  },
  feltNarrow: { justifyContent: 'space-between' },
  // Sideways: left player, a centre column (the player across, the pile, your tiles), right player.
  feltCross: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  feltSide: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  feltCentre: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'space-between' },
  feltAcross: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // A low table: the pile under the panel of the player across, and the two rows to their right.
  feltFlat: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  feltFlatPile: { alignItems: 'flex-end', gap: 6 },
  feltFlatRows: { justifyContent: 'space-between' },
  // The badge that says whose the lower row is, at its start.
  feltFlatYou: { position: 'absolute', right: 0 },
  talking: { zIndex: 5 },
  // Upright: the players at the sides have their tiles beside the pile.
  feltBeside: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' },
  feltMiddle: { flex: 1, minWidth: 0, alignItems: 'center' },
  lifted: { zIndex: 20, elevation: 20 },
  statusRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  // Upright: what is going on, with the chat and the vibration beside it.
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusPanel: {
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    rowGap: 2,
    ...leatherPanel,
  },
  // Room for what just happened over whose turn it is, so the table keeps its size when a line comes.
  statusPanelLine: { flex: 1, minWidth: 0, minHeight: 52 },
  statusPanelSnug: { minHeight: 44, paddingVertical: 4 },
  // Beside the rack it fills the space under your panel, however little that is.
  statusPanelSide: { flex: 1, minHeight: 0, paddingHorizontal: 8 },
  // The heights of the lines are given, as every phone's font has its own.
  statusPanelLow: { paddingVertical: 4 },
  statusPanelTight: { paddingVertical: 0, paddingHorizontal: 5 },
  statusLow: { fontSize: 13, lineHeight: 15 },
  statusTight: { fontSize: 11, lineHeight: 13 },
  logLow: { fontSize: 11, lineHeight: 13 },
  logTight: { fontSize: 10, lineHeight: 12 },
  log: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  status: { color: colors.accentLight, fontSize: 15, fontWeight: '700', textAlign: 'center', fontFamily: serif },
  statusClose: { color: colors.meld },
  message: { color: colors.danger, fontSize: 12, textAlign: 'center' },
  messageTight: { fontSize: 11, lineHeight: 13 },
  button: { justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, ...brassButton },
  buttonSide: { alignItems: 'center', paddingVertical: 9 },
  closeButton: {
    backgroundColor: colors.meld,
    backgroundImage: material.close,
    borderColor: '#1F6B3F',
    boxShadow: '0px 3px 0px #17522F, 0px 0px 18px rgba(95, 208, 138, 0.55), inset 0px 1px 0px rgba(240, 255, 245, 0.7)',
  },
  // Discard waits in leather until a tile is picked.
  dim: { ...leatherButton, opacity: 0.75 },
  dimText: { color: colors.textMuted },
  buttonText: { fontSize: 15, fontWeight: '900', color: colors.cardText, letterSpacing: 0.3, textAlign: 'center' },
  jokerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: colors.jokerBox,
    backgroundImage: material.joker,
    borderWidth: 1,
    borderColor: 'rgba(243, 218, 156, 0.6)',
    boxShadow: shadow.plaque,
  },
  jokerBoxTight: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  jokerBoxSnug: { gap: 1, paddingVertical: 2 },
  jokerLabelSnug: { fontSize: 9, letterSpacing: 1.5 },
  jokerLabel: { color: colors.accentLight, fontSize: 11, fontWeight: '800', letterSpacing: 2, fontFamily: serif },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});

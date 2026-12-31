import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { SeatLook } from '@gur/server/protocol';
import { Text, TextLimit } from '@/components/Text';
import { Framed, TitleLine, firstLetter, pictureOf, useLoadable } from './Look';
import { SpeechBubble } from './SpeechBubble';
import { frameReach } from '@/cosmetics/designArt';
import { colors, material, medallion, serif, shadow } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  name: string;
  /** The player's seat: it picks their colour. */
  seat: number;
  /** Their picture, if they have one; otherwise a coloured badge with their initial. */
  avatarUrl?: string | null;
  tileCount: number;
  points: number;
  isTurn: boolean;
  you?: boolean;
  /** Seconds left on your turn, shown as a bar. */
  secondsLeft?: number | null;
  totalSeconds?: number;
  compact?: boolean;
  /** Smaller side panel for short landscape screens. */
  small?: boolean;
  /**
   * As low as it goes, for a phone held sideways, where height is very short: the name over the points, small.
   * Yours has only the points: the badge says "You".
   */
  tiny?: boolean;
  /** Low, the picture beside the name: at the top of an upright phone with little height to spare. */
  slim?: boolean;
  /** Slim on the narrowest phones (320 points: an iPhone whose display is zoomed): a small picture, whole points. */
  narrow?: boolean;
  /** Only the points under the name, where the number of tiles would leave them no room. */
  brief?: boolean;
  /** No size of its own: it takes the room it is given, its words cut short with an ellipsis. */
  fit?: boolean;
  /** The widest it may be: a longer name is cut short with an ellipsis. */
  room?: number;
  /** What they just said at the table, popping up over the panel for a few seconds. */
  speech?: { id: number; text: string } | null;
  /** The bubble goes below the panel (players along the top of the screen). */
  speechBelow?: boolean;
  /** The side of the panel it lines up with (see `SpeechBubble`). */
  speechAlign?: 'left' | 'middle' | 'right';
  /** What they bring from the shop: avatar, frame, chat bubble, title, #owner. */
  look?: SeatLook | null;
  /** Opens their player card (their stats in this game). */
  onPress?: () => void;
};

const AVATAR_COLORS = ['#2F80ED', '#9B51E0', '#EB5757', '#27AE60'];

/** The colour that stands for a seat, on its player's panel and beside their tiles. Four seats, four colours. */
export function avatarColor(seat: number): string {
  return AVATAR_COLORS[((seat % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length]!;
}

/** The mark on a player's badge: the number of "Bot 2", or the first letter of a name. */
export function initialOf(name: string): string {
  const last = name.at(-1) ?? '';
  return /\d/.test(last) ? last : firstLetter(name);
}

/** A player's place at the table: picture, name, tiles held, points, and whose turn it is. */
export function PlayerPanel({
  name,
  seat,
  avatarUrl,
  tileCount,
  points,
  isTurn,
  you,
  secondsLeft,
  totalSeconds = 20,
  compact,
  small,
  tiny,
  slim,
  narrow,
  brief = slim || tiny,
  fit,
  room,
  speech,
  speechBelow,
  speechAlign,
  look,
  onPress,
}: Props) {
  const t = useT();
  const color = avatarColor(seat);
  // Short of room, only the points: everybody holds 14 tiles, 15 on their turn.
  const detail = brief ? t.table.seatPoints(points) : t.table.seatLong(tileCount, points);
  const avatar = look?.avatar && !(you && tiny) ? pictureOf(look.avatar, null) : null;
  const picture = useLoadable(avatarUrl);
  const badgeSize = tiny ? 24 : narrow ? 20 : slim ? 28 : compact || small ? 34 : 46;
  // The words keep clear of a big frame, beside the picture or below it (a wreath reaches out past the gap).
  const reach = frameReach(look?.frame, badgeSize);
  const gap = tiny
    ? GAP.tiny
    : narrow
      ? GAP.narrow
      : slim
        ? GAP.slim
        : compact
          ? GAP.compact
          : small
            ? GAP.small
            : GAP.full;
  const past = (by: number) => Math.max(0, Math.ceil(by) + 2 - gap);
  const clear = compact && !slim ? { marginTop: past(reach.below) } : { marginLeft: past(reach.right) };
  return (
    // As wide as its place at the table, however large the phone's text: a tap opens the player's card.
    <TextLimit max={1}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        style={[
          styles.panel,
          compact && styles.compact,
          small && styles.small,
          tiny && styles.tiny,
          slim && styles.slim,
          narrow && styles.narrow,
          fit && styles.fit,
          room !== undefined && { minWidth: Math.min(room, tiny ? TINY_WIDTH : SMALL_WIDTH), maxWidth: room },
          isTurn && styles.turn,
          speech && styles.talking,
        ]}
        testID={you ? 'seat-you' : 'seat'}
        accessibilityLabel={t.table.seat(name, tileCount, points, isTurn)}
      >
        <Framed frame={look?.frame} size={badgeSize} radius={badgeSize / 2}>
          <View
            style={[
              styles.avatar,
              (compact || small) && styles.avatarCompact,
              tiny && styles.avatarTiny,
              slim && styles.avatarSlim,
              narrow && styles.avatarNarrow,
              { backgroundColor: color, backgroundImage: medallion(color) },
            ]}
          >
            {/* Your own badge keeps saying "You": on the one-line panel it is the only thing that does. */}
            {avatar ? (
              <Image
                source={avatar}
                style={styles.picture}
                testID={`avatar-${seat}`}
                accessibilityIgnoresInvertColors
              />
            ) : picture.url && !you ? (
              <Image
                source={{ uri: picture.url }}
                style={styles.picture}
                testID={`picture-${seat}`}
                onError={picture.onError}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <Text
                style={[
                  styles.initial,
                  (compact || small || slim) && styles.initialCompact,
                  (tiny || narrow) && styles.initialTiny,
                ]}
                allowFontScaling={false}
              >
                {you ? t.common.you : initialOf(name)}
              </Text>
            )}
          </View>
        </Framed>
        <View
          style={[
            styles.info,
            tiny && styles.infoTiny,
            slim && styles.infoSlim,
            compact && !slim && styles.infoBelow,
            clear,
          ]}
        >
          {/* Your own one-line panel skips the name: the badge already says "You". */}
          {!(tiny && you) && (
            <Text style={[styles.name, (tiny || slim) && styles.nameTiny, tiny && styles.nameLow]} numberOfLines={1}>
              {name}
            </Text>
          )}
          <Text
            style={[
              styles.detail,
              tiny && styles.detailTiny,
              slim && (narrow || detail.length > 7) && styles.detailLong,
            ]}
            numberOfLines={1}
          >
            {detail}
          </Text>
          {/* A low panel has no line to spare for a title: it is on the player's card, a tap away. */}
          {!tiny && !slim && <TitleLine look={look} small={compact || small} />}
          {secondsLeft !== undefined && secondsLeft !== null && (
            // On the one-line panel the timer runs along the bottom edge, so the text keeps the width.
            <View style={[styles.timerTrack, tiny ? styles.timerTiny : (compact || slim || fit) && styles.timerSlim]}>
              <View
                style={[
                  styles.timerFill,
                  { width: `${Math.max(0, Math.min(1, secondsLeft / totalSeconds)) * 100}%` },
                  secondsLeft <= 3 && styles.timerLow,
                ]}
              />
            </View>
          )}
        </View>
        {speech && (
          <SpeechBubble key={speech.id} text={speech.text} below={speechBelow} align={speechAlign} chat={look?.chat} />
        )}
      </Pressable>
    </TextLimit>
  );
}

/** The least a panel at the sideways table takes, so a short name gets a plaque and not a stamp. */
const SMALL_WIDTH = 130;
const TINY_WIDTH = 110;

/** Between the picture and the words, for each size of panel. */
const GAP = { full: 10, compact: 4, small: 8, tiny: 6, slim: 7, narrow: 4 };

const styles = StyleSheet.create({
  // A leather plaque with a brass edge; whose turn it is glows.
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP.full,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.backdropPanel,
    backgroundImage: material.plaque,
    borderWidth: 1,
    borderColor: colors.panelEdge,
    boxShadow: shadow.plaque,
    minWidth: 150,
  },
  compact: { flexDirection: 'column', gap: GAP.compact, padding: 6, minWidth: 0, flex: 1 },
  small: { padding: 6, gap: GAP.small, minWidth: SMALL_WIDTH },
  tiny: { padding: 3, gap: GAP.tiny, minWidth: TINY_WIDTH, borderRadius: 10 },
  slim: { flexDirection: 'row', gap: GAP.slim, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 13 },
  narrow: { gap: GAP.narrow, paddingHorizontal: 4 },
  fit: { minWidth: 0, flexGrow: 1 },
  turn: {
    borderColor: colors.accentLight,
    boxShadow: `0px 0px 0px 1px ${colors.accent}, 0px 0px 18px rgba(226, 190, 106, 0.45), ${shadow.plaque}`,
  },
  // Over what comes after it (the player's tiles), so its bubble is in front.
  talking: { zIndex: 5 },
  // A round medallion in the seat's colour, in a brass ring.
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.accent,
  },
  avatarCompact: { width: 34, height: 34, borderRadius: 17 },
  initial: { color: colors.text, fontWeight: '800', fontSize: 16, fontFamily: serif },
  initialCompact: { fontSize: 13 },
  picture: { width: '100%', height: '100%' },
  avatarTiny: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  avatarSlim: { width: 28, height: 28, borderRadius: 14 },
  avatarNarrow: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 },
  initialTiny: { fontSize: 9 },
  infoTiny: { gap: 0 },
  infoSlim: { flex: 1, gap: 1 },
  // Below the picture the words have the panel's width, and no more: a longer name is cut short.
  infoBelow: { maxWidth: '100%' },
  nameTiny: { fontSize: 12 },
  // The heights are given, as every phone's font has its own and the panel is as low as it can be.
  nameLow: { lineHeight: 14 },
  detailTiny: { fontSize: 10, lineHeight: 12 },
  // Three of these share an upright phone's width: "-10 pikë" has to be whole there as well.
  detailLong: { fontSize: 11, letterSpacing: 0 },
  timerTiny: { position: 'absolute', left: 0, right: 0, bottom: -5, width: 'auto', height: 3, marginTop: 0 },
  // Upright: a thin line under the words, so a panel is as high with it as without and the table keeps its size.
  timerSlim: { position: 'absolute', left: 0, right: 0, bottom: -5, width: 'auto', height: 3, marginTop: 0 },
  // Long words give way (an ellipsis) when the panel is squeezed, rather than spilling out of it.
  info: { gap: 2, alignItems: 'flex-start', flexShrink: 1, minWidth: 0 },
  name: { color: colors.text, fontWeight: '700', fontSize: 15, fontFamily: serif },
  detail: { color: colors.accentLight, fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  timerTrack: {
    height: 5,
    width: 90,
    maxWidth: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    overflow: 'hidden',
    marginTop: 3,
  },
  timerFill: {
    height: 5,
    backgroundColor: colors.accent,
    backgroundImage: 'linear-gradient(90deg, #8E6B2B 0%, #F3DA9C 100%)',
  },
  timerLow: { backgroundColor: colors.danger, backgroundImage: 'linear-gradient(90deg, #7A2418 0%, #F08A7E 100%)' },
});

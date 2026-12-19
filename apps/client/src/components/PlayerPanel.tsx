import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { SeatLook } from '@gur/server/protocol';
import { Framed, TitleLine, pictureOf } from './Look';
import { SpeechBubble } from './SpeechBubble';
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
  /** One line only, for a phone held sideways inside a browser, where height is very short. */
  tiny?: boolean;
  /** No width of its own: it takes the room it is given, its words cut short with an ellipsis. */
  fit?: boolean;
  /** What they just said at the table, popping up over the panel for a few seconds. */
  speech?: { id: number; text: string } | null;
  /** The bubble goes below the panel (players along the top of the screen). */
  speechBelow?: boolean;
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
  return /\d/.test(last) ? last : name.slice(0, 1).toUpperCase();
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
  fit,
  speech,
  speechBelow,
  look,
  onPress,
}: Props) {
  const t = useT();
  const color = avatarColor(seat);
  const avatar = look?.avatar && !(you && tiny) ? pictureOf(look.avatar, null) : null;
  const badgeSize = tiny ? 24 : compact || small ? 34 : 46;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[
        styles.panel,
        compact && styles.compact,
        small && styles.small,
        tiny && styles.tiny,
        fit && styles.fit,
        isTurn && styles.turn,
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
            { backgroundColor: color, backgroundImage: medallion(color) },
          ]}
        >
          {/* Your own badge keeps saying "You": on the one-line panel it is the only thing that does. */}
          {avatar ? (
            <Image source={avatar} style={styles.picture} testID={`avatar-${seat}`} accessibilityIgnoresInvertColors />
          ) : avatarUrl && !you ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.picture}
              testID={`picture-${seat}`}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Text style={[styles.initial, (compact || small) && styles.initialCompact, tiny && styles.initialTiny]}>
              {you ? t.common.you : initialOf(name)}
            </Text>
          )}
        </View>
      </Framed>
      <View style={[styles.info, tiny && styles.infoTiny]}>
        {/* Your own one-line panel skips the name: the badge already says "You". */}
        {!(tiny && you) && (
          <Text style={[styles.name, tiny && styles.nameTiny]} numberOfLines={1}>
            {name}
          </Text>
        )}
        <Text style={[styles.detail, tiny && styles.detailTiny]} numberOfLines={1}>
          {tiny && !you ? t.table.seatShort(tileCount, points) : t.table.seatLong(tileCount, points)}
        </Text>
        {!tiny && <TitleLine look={look} small={compact || small} />}
        {secondsLeft !== undefined && secondsLeft !== null && (
          // On the one-line panel the timer runs along the bottom edge, so the text keeps the width.
          <View style={[styles.timerTrack, tiny && styles.timerTiny]}>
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
      {speech && <SpeechBubble key={speech.id} text={speech.text} below={speechBelow} chat={look?.chat} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A leather plaque with a brass edge; whose turn it is glows.
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.backdropPanel,
    backgroundImage: material.plaque,
    borderWidth: 1,
    borderColor: colors.panelEdge,
    boxShadow: shadow.plaque,
    minWidth: 150,
  },
  compact: { flexDirection: 'column', gap: 4, padding: 6, minWidth: 0, flex: 1 },
  small: { padding: 6, gap: 8, minWidth: 130 },
  tiny: { padding: 3, gap: 6, minWidth: 124, borderRadius: 10 },
  fit: { minWidth: 0 },
  turn: {
    borderColor: colors.accentLight,
    boxShadow: `0px 0px 0px 1px ${colors.accent}, 0px 0px 18px rgba(226, 190, 106, 0.45), ${shadow.plaque}`,
  },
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
  initialTiny: { fontSize: 9 },
  infoTiny: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  nameTiny: { fontSize: 12 },
  detailTiny: { fontSize: 10 },
  timerTiny: { position: 'absolute', left: 0, right: 0, bottom: -5, width: 'auto', height: 3, marginTop: 0 },
  // Long words give way (an ellipsis) when the panel is squeezed, rather than spilling out of it.
  info: { gap: 2, alignItems: 'flex-start', flexShrink: 1, minWidth: 0 },
  name: { color: colors.text, fontWeight: '700', fontSize: 15, fontFamily: serif },
  detail: { color: colors.accentLight, fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  timerTrack: {
    height: 5,
    width: 90,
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

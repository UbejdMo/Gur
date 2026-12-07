import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { palettes } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';
import { eagleMark, kosovoMark } from '@/cosmetics/emblems';
import type { StyleProp, ViewStyle } from 'react-native';
import { getCard } from '@gur/pishpirik';
import type { CardId } from '@gur/pishpirik';
import { usePT } from './strings';
import type { PishpirikStrings } from './strings';

/**
 * A playing card, drawn in code with an original look: a cream face with big corner indexes,
 * one large suit in the middle, framed monograms for the court cards (the jack in gold, the
 * strongest card in the game), and an oxblood back with a kilim-style diamond pattern.
 */

export const CARD_RATIO = 1.42;

export const cardColors = {
  face: '#FFFCF5',
  faceEdge: '#D9CFBA',
  red: '#C8102E',
  black: '#17191B',
  back: '#7B1F2C',
  backDeep: '#5A1420',
  backLight: '#A33545',
  backFrame: 'rgba(255, 232, 196, 0.6)',
  gold: '#E3B341',
  goldDeep: '#A87A1C',
  goldTint: '#FBF0CF',
  redTint: '#FBE9EA',
  blackTint: '#ECEEF1',
} as const;

const SUIT_SYMBOL = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' } as const;
const RANK_LABEL: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export function rankLabel(rank: number): string {
  return RANK_LABEL[rank] ?? String(rank);
}

/** A card's name for players and screen readers, e.g. "queen of hearts" or "mbretëreshë kupa". */
export function cardLabel(id: CardId, pt: PishpirikStrings): string {
  const { rank, suit } = getCard(id);
  return pt.cardName(pt.ranks[rank] ?? String(rank), pt.suits[suit] ?? suit);
}

/** A short name for the log, e.g. "Q♥". */
export function cardShort(id: CardId): string {
  const { rank, suit } = getCard(id);
  return `${rankLabel(rank)}${SUIT_SYMBOL[suit]}`;
}

type Props = {
  /** The card to show face up; leave it out for a face-down card. */
  id?: CardId;
  themeId?: ThemeId;
  /** Width in points; the height follows. */
  width: number;
  /** Lifted and outlined: the card picked in your hand. */
  selected?: boolean;
  /** Turned this many degrees (cards tossed on the pile). */
  rotate?: number;
  onPress?: () => void;
  /** Rises a little under the mouse (on the web), like a card you are about to pick. */
  hoverLift?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({
  id,
  width,
  selected,
  rotate = 0,
  onPress,
  hoverLift,
  disabled,
  testID,
  style,
  themeId = 'classic',
}: Props) {
  const palette = palettes[themeId];
  const pt = usePT();
  const height = Math.round(width * CARD_RATIO);
  const box = (hovered: boolean): ViewStyle => ({
    width,
    height,
    borderRadius: Math.max(4, width * 0.09),
    transform: [
      { translateY: selected ? -Math.round(width * 0.22) : hovered ? -Math.round(width * 0.08) : 0 },
      { rotate: `${rotate}deg` },
    ],
  });
  const body =
    id === undefined ? (
      <CardBack width={width} themeId={themeId} />
    ) : (
      <CardFace id={id} width={width} height={height} themeId={themeId} />
    );
  const label = id === undefined ? pt.hiddenCard : cardLabel(id, pt);
  const outer = (hovered: boolean) => [
    styles.card,
    box(hovered),
    id === undefined ? styles.backCard : styles.faceCard,
    themeId !== 'classic' && {
      backgroundImage: 'none',
      backgroundColor: id === undefined ? palette.back : palette.face,
      borderColor: palette.edge,
    },
    hovered && !selected && styles.hovered,
    selected && styles.selected,
    style,
  ];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!selected, disabled: !!disabled }}
        testID={testID}
        // `hovered` comes from react-native-web; phones never set it.
        style={(state) => outer(!!hoverLift && !disabled && !!(state as { hovered?: boolean }).hovered)}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={outer(false)} accessibilityLabel={label} accessibilityRole="image" testID={testID}>
      {body}
    </View>
  );
}

/**
 * Where the pips of a number card go, as on a printed deck: [x, y] inside the pip area,
 * 0 to 1 each way. Pips in the lower half are printed upside down.
 */
const L = 0;
const C = 0.5;
const R = 1;
const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  2: [
    [C, 0],
    [C, 1],
  ],
  3: [
    [C, 0],
    [C, 0.5],
    [C, 1],
  ],
  4: [
    [L, 0],
    [R, 0],
    [L, 1],
    [R, 1],
  ],
  5: [
    [L, 0],
    [R, 0],
    [C, 0.5],
    [L, 1],
    [R, 1],
  ],
  6: [
    [L, 0],
    [R, 0],
    [L, 0.5],
    [R, 0.5],
    [L, 1],
    [R, 1],
  ],
  7: [
    [L, 0],
    [R, 0],
    [C, 0.25],
    [L, 0.5],
    [R, 0.5],
    [L, 1],
    [R, 1],
  ],
  8: [
    [L, 0],
    [R, 0],
    [C, 0.25],
    [L, 0.5],
    [R, 0.5],
    [C, 0.75],
    [L, 1],
    [R, 1],
  ],
  9: [
    [L, 0],
    [R, 0],
    [L, 1 / 3],
    [R, 1 / 3],
    [C, 0.5],
    [L, 2 / 3],
    [R, 2 / 3],
    [L, 1],
    [R, 1],
  ],
  10: [
    [L, 0],
    [R, 0],
    [C, 1 / 6],
    [L, 1 / 3],
    [R, 1 / 3],
    [L, 2 / 3],
    [R, 2 / 3],
    [C, 5 / 6],
    [L, 1],
    [R, 1],
  ],
};

/** Below this width a card shows one big suit instead of its pips, so it stays readable. */
const PIP_MIN_WIDTH = 46;

function CardFace({ id, width, height, themeId }: { id: CardId; width: number; height: number; themeId: ThemeId }) {
  const palette = palettes[themeId];
  const { rank, suit } = getCard(id);
  const red = suit === 'hearts' || suit === 'diamonds';
  const ink = themeId === 'classic' ? (red ? cardColors.red : cardColors.black) : (red ? palette.red : palette.black);
  const symbol = SUIT_SYMBOL[suit];
  const label = rankLabel(rank);
  const court = rank >= 11;
  const small = width < PIP_MIN_WIDTH;
  const cornerRank = Math.round(width * (label.length > 1 ? 0.17 : 0.2));
  const cornerSuit = Math.round(width * 0.14);
  const cornerX = width * 0.04;
  const cornerY = width * 0.045;

  const corner = (flip: boolean) => (
    <View
      style={[
        styles.corner,
        flip ? { right: cornerX, bottom: cornerY, transform: [{ rotate: '180deg' }] } : { left: cornerX, top: cornerY },
        { width: width * 0.17 },
      ]}
    >
      <Text
        selectable={false}
        style={[styles.cornerRank, { color: ink, fontSize: cornerRank, lineHeight: Math.round(cornerRank * 1.02) }]}
      >
        {label}
      </Text>
      <Text selectable={false} style={{ color: ink, fontSize: cornerSuit, lineHeight: Math.round(cornerSuit * 1.05) }}>
        {symbol}
      </Text>
    </View>
  );

  let middle: ReactNode;
  if (small) {
    // Small cards (in a player's captured pile, on short screens) show their rank and suit big in the middle.
    middle = (
      <View style={[styles.center, { paddingTop: width * 0.14 }]}>
        <Text
          selectable={false}
          style={{
            color: ink,
            fontSize: Math.round(width * 0.4),
            lineHeight: Math.round(width * 0.44),
            fontWeight: '800',
          }}
        >
          {label}
        </Text>
        <Text
          selectable={false}
          style={{ color: ink, fontSize: Math.round(width * 0.34), lineHeight: Math.round(width * 0.38) }}
        >
          {symbol}
        </Text>
      </View>
    );
  } else if (court) {
    middle = (
      <CourtPanel
        rank={rank}
        label={label}
        symbol={symbol}
        ink={ink}
        red={red}
        width={width}
        height={height}
        themeId={themeId}
      />
    );
  } else if (rank === 1) {
    // The ace: one large suit inside a fine double ring.
    const ring = width * 0.62;
    middle = (
      <View style={styles.center}>
        <View style={[styles.ring, { width: ring, height: ring, borderRadius: ring / 2, borderColor: ink }]} />
        <View
          style={[
            styles.ring,
            { width: ring * 0.86, height: ring * 0.86, borderRadius: ring * 0.43, borderColor: ink, opacity: 0.12 },
          ]}
        />
        <Text
          selectable={false}
          style={{ color: ink, fontSize: Math.round(width * 0.5), lineHeight: Math.round(width * 0.58) }}
        >
          {symbol}
        </Text>
      </View>
    );
  } else {
    const pip = Math.round(width * (rank <= 3 ? 0.25 : rank >= 9 ? 0.185 : 0.21));
    const area = { left: width * 0.35, right: width * 0.35, top: height * 0.19, bottom: height * 0.19 };
    const areaW = width - area.left - area.right;
    const areaH = height - area.top - area.bottom;
    middle = (
      <View style={StyleSheet.absoluteFill}>
        {PIPS[rank]!.map(([x, y], i) => (
          <Text
            key={i}
            selectable={false}
            style={{
              position: 'absolute',
              left: area.left + x * areaW - pip / 2,
              top: area.top + y * areaH - pip * 0.62,
              width: pip * 1.2,
              marginLeft: -pip * 0.1,
              textAlign: 'center',
              color: ink,
              fontSize: pip,
              lineHeight: Math.round(pip * 1.2),
              transform: [{ rotate: y > 0.5 ? '180deg' : '0deg' }],
            }}
          >
            {symbol}
          </Text>
        ))}
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {middle}
      {corner(false)}
      {!small && corner(true)}
    </View>
  );
}

/**
 * A court card, two-headed like a printed one: a double frame, the letter and suit in each half,
 * the lower half upside down, a fine line with a small diamond between them. The jack is in gold.
 */
function CourtPanel({
  rank,
  label,
  symbol,
  ink,
  red,
  width,
  height,
  themeId,
}: {
  rank: number;
  label: string;
  symbol: string;
  ink: string;
  red: boolean;
  width: number;
  height: number;
  themeId: ThemeId;
}) {
  const palette = palettes[themeId];
  const jack = rank === 11;
  const tint =
    themeId === 'classic' ? (jack ? cardColors.goldTint : red ? cardColors.redTint : cardColors.blackTint) : palette.court;
  const frame = jack
    ? themeId === 'classic'
      ? cardColors.goldDeep
      : themeId === 'royalGold' || themeId === 'kosovo'
        ? '#795018'
        : palette.accent
    : ink;
  const inset = { left: width * 0.23, right: width * 0.23, top: height * 0.07, bottom: height * 0.07 };
  const letter = Math.round(width * 0.22);
  const suitSize = Math.round(width * 0.13);
  const half = (flip: boolean) => (
    <View style={[styles.courtHalf, flip && styles.upsideDown]}>
      <Crest rank={rank} color={jack ? frame : ink} size={width * 0.16} />
      <Text
        selectable={false}
        style={[styles.courtLetter, { color: ink, fontSize: letter, lineHeight: Math.round(letter * 1.05) }]}
      >
        {label}
      </Text>
      <Text
        selectable={false}
        style={{ color: jack ? frame : ink, fontSize: suitSize, lineHeight: Math.round(suitSize * 1.1) }}
      >
        {symbol}
      </Text>
    </View>
  );
  return (
    <View
      style={[
        styles.courtPanel,
        inset,
        {
          backgroundColor: tint,
          borderColor: frame,
          borderRadius: width * 0.05,
          borderWidth: Math.max(1, width * 0.018),
        },
      ]}
    >
      <View
        style={[
          styles.courtInner,
          {
            borderColor: jack ? cardColors.gold : frame,
            borderRadius: width * 0.03,
            margin: Math.max(2, width * 0.025),
            opacity: jack ? 1 : 0.35,
          },
        ]}
      />
      {half(false)}
      <View style={styles.courtDivider}>
        <View style={[styles.courtLine, { backgroundColor: frame }]} />
        <View
          style={{
            width: width * 0.07,
            height: width * 0.07,
            transform: [{ rotate: '45deg' }],
            backgroundColor: jack ? cardColors.gold : frame,
          }}
        />
        <View style={[styles.courtLine, { backgroundColor: frame }]} />
      </View>
      {half(true)}
    </View>
  );
}

/** A small mark over the court letter: a crown for the king, a tiara for the queen, a shield for the jack. */
function Crest({ rank, color, size }: { rank: number; color: string; size: number }) {
  const point = size * 0.26;
  if (rank === 13) {
    return (
      <View style={{ width: size, alignItems: 'center' }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            width: size * 0.92,
            marginBottom: -point * 0.45,
          }}
        >
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{ width: point, height: point, backgroundColor: color, transform: [{ rotate: '45deg' }] }}
            />
          ))}
        </View>
        <View style={{ width: size, height: size * 0.24, backgroundColor: color, borderRadius: 1 }} />
      </View>
    );
  }
  if (rank === 12) {
    const dot = size * 0.18;
    return (
      <View style={{ width: size, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: dot * 0.35, marginBottom: 1 }}>
          {[0.5, 1, 0.5].map((lift, i) => (
            <View
              key={i}
              style={{
                width: dot,
                height: dot,
                borderRadius: dot / 2,
                backgroundColor: color,
                marginBottom: lift * dot * 0.6,
              }}
            />
          ))}
        </View>
        <View style={{ width: size * 0.8, height: size * 0.18, borderRadius: size, backgroundColor: color }} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: size * 0.5,
        height: size * 0.5,
        margin: size * 0.12,
        transform: [{ rotate: '45deg' }],
        borderWidth: Math.max(1, size * 0.1),
        borderColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: size * 0.16, height: size * 0.16, backgroundColor: color }} />
    </View>
  );
}

/** The back: oxblood, a cream frame, a lattice of diamonds and a gold diamond in the middle. */
export function CardBack({ width, themeId = 'classic' }: { width: number; themeId?: ThemeId }) {
  const palette = palettes[themeId];
  if (themeId !== 'classic') {
    const national = themeId === 'kosovo' || themeId === 'eagle' || themeId === 'royalGold';
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: palette.back,
            margin: 2,
            borderWidth: 1,
            borderColor: palette.accent,
            borderRadius: width * 0.07,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        <View
          style={{
            position: 'absolute',
            top: width * 0.08,
            bottom: width * 0.08,
            left: width * 0.08,
            right: width * 0.08,
            borderWidth: 1,
            borderColor: palette.accent,
            borderRadius: width * 0.05,
          }}
        />
        {national ? (
          <Image
            source={{ uri: themeId === 'kosovo' ? kosovoMark : eagleMark }}
            resizeMode="contain"
            style={{
              width: width * 0.63,
              height: width * 0.73,
              ...(themeId === 'royalGold' ? { tintColor: palette.accent } : {}),
            }}
          />
        ) : (
          <Text style={{ color: palette.accent, fontSize: width * 0.45 }}>{themeId === 'obsidian' ? '✦' : '✥'}</Text>
        )}
      </View>
    );
  }
  const inset = Math.max(2, width * 0.07);
  const d = Math.max(3, width * 0.11);
  const cols = 4;
  const rows = 5;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View
        style={[
          styles.backFrame,
          {
            top: inset,
            left: inset,
            right: inset,
            bottom: inset,
            borderRadius: Math.max(2, width * 0.05),
            borderWidth: Math.max(1, width * 0.02),
          },
        ]}
      >
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={styles.backRow}>
            {Array.from({ length: cols }, (_, c) => (
              <View
                key={c}
                style={{
                  width: d,
                  height: d,
                  transform: [{ rotate: '45deg' }],
                  backgroundColor: (r + c) % 2 === 0 ? cardColors.backLight : cardColors.backDeep,
                }}
              />
            ))}
          </View>
        ))}
        <View style={styles.backCenter}>
          <View
            style={{
              width: d * 1.8,
              height: d * 1.8,
              transform: [{ rotate: '45deg' }],
              backgroundColor: cardColors.gold,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ width: d * 0.8, height: d * 0.8, backgroundColor: cardColors.back }} />
          </View>
        </View>
      </View>
      <View style={styles.sheen} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', boxShadow: '0px 1px 1px rgba(0, 0, 0, 0.3), 0px 3px 7px rgba(0, 0, 0, 0.3)' },
  faceCard: {
    backgroundColor: cardColors.face,
    // Card stock: warm paper, a touch lighter where the lamp falls.
    backgroundImage:
      'linear-gradient(165deg, #FFFEFA 0%, #FBF6EA 55%, #F1E8D4 100%), radial-gradient(ellipse at 30% 10%, rgba(255, 255, 255, 0.6) 0%, rgba(255, 255, 255, 0) 60%)',
    borderWidth: 1,
    borderColor: cardColors.faceEdge,
    // A printed finish: a fine white bevel at the edge and a faint shade towards the bottom.
    boxShadow:
      '0px 1px 1px rgba(0, 0, 0, 0.3), 0px 3px 7px rgba(0, 0, 0, 0.3), inset 0px 0px 0px 1.5px rgba(255, 255, 255, 0.9), inset 0px -10px 18px rgba(120, 95, 50, 0.08)',
  },
  backCard: {
    backgroundColor: cardColors.back,
    backgroundImage: 'linear-gradient(160deg, #8E2636 0%, #7B1F2C 45%, #5E1622 100%)',
    borderWidth: 1,
    borderColor: cardColors.backDeep,
  },
  selected: {
    borderColor: cardColors.gold,
    borderWidth: 2,
    boxShadow:
      '0px 14px 26px rgba(0, 0, 0, 0.55), 0px 0px 0px 3px rgba(227, 179, 65, 0.35), 0px 0px 22px rgba(255, 214, 120, 0.45)',
  },
  hovered: { boxShadow: '0px 10px 20px rgba(0, 0, 0, 0.45), 0px 0px 0px 1px rgba(227, 179, 65, 0.5)' },
  sheen: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(125deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 28%, rgba(255, 255, 255, 0) 45%, rgba(0, 0, 0, 0.12) 100%)',
  },
  corner: { position: 'absolute', alignItems: 'center' },
  cornerRank: { fontWeight: '800', letterSpacing: -1 },
  ring: { position: 'absolute', borderWidth: 1 },
  upsideDown: { transform: [{ rotate: '180deg' }] },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  courtPanel: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    paddingVertical: 3,
  },
  courtInner: { ...StyleSheet.absoluteFill, borderWidth: 1 },
  courtHalf: { alignItems: 'center' },
  courtLetter: { fontWeight: '700', fontFamily: 'Georgia, "Times New Roman", serif' },
  courtDivider: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 4, gap: 3 },
  courtLine: { flex: 1, height: 1, opacity: 0.5 },
  backFrame: {
    position: 'absolute',
    borderColor: cardColors.backFrame,
    justifyContent: 'space-evenly',
    overflow: 'hidden',
    backgroundColor: cardColors.back,
  },
  backRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
  backCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});

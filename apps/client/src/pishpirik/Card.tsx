import { Pressable, StyleSheet, Text, View } from 'react-native';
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
  /** Width in points; the height follows. */
  width: number;
  /** Lifted and outlined: the card picked in your hand. */
  selected?: boolean;
  /** Turned this many degrees (cards tossed on the pile). */
  rotate?: number;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ id, width, selected, rotate = 0, onPress, disabled, testID, style }: Props) {
  const pt = usePT();
  const height = Math.round(width * CARD_RATIO);
  const box: ViewStyle = {
    width,
    height,
    borderRadius: Math.max(4, width * 0.09),
    transform: [{ translateY: selected ? -Math.round(width * 0.22) : 0 }, { rotate: `${rotate}deg` }],
  };
  const body = id === undefined ? <CardBack width={width} /> : <CardFace id={id} width={width} height={height} />;
  const label = id === undefined ? pt.hiddenCard : cardLabel(id, pt);
  const outer = [
    styles.card,
    box,
    id === undefined ? styles.backCard : styles.faceCard,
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
        style={outer}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={outer} accessibilityLabel={label} accessibilityRole="image" testID={testID}>
      {body}
    </View>
  );
}

function CardFace({ id, width, height }: { id: CardId; width: number; height: number }) {
  const { rank, suit } = getCard(id);
  const red = suit === 'hearts' || suit === 'diamonds';
  const ink = red ? cardColors.red : cardColors.black;
  const symbol = SUIT_SYMBOL[suit];
  const label = rankLabel(rank);
  const court = rank >= 11;
  const cornerRank = Math.round(width * (label.length > 1 ? 0.22 : 0.26));
  const cornerSuit = Math.round(width * 0.17);
  const corner = (flip: boolean) => (
    <View style={[styles.corner, { left: width * 0.07, top: width * 0.05 }, flip && styles.flipped(width)]}>
      <Text
        selectable={false}
        style={[styles.cornerRank, { color: ink, fontSize: cornerRank, lineHeight: Math.round(cornerRank * 1.05) }]}
      >
        {label}
      </Text>
      {!flip && (
        <Text
          selectable={false}
          style={{ color: ink, fontSize: cornerSuit, lineHeight: Math.round(cornerSuit * 1.05) }}
        >
          {symbol}
        </Text>
      )}
    </View>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {corner(false)}
      {width >= 44 && corner(true)}
      <View style={styles.center}>
        {court ? (
          <View
            style={[
              styles.courtPanel,
              {
                width: width * 0.48,
                height: height * 0.54,
                borderRadius: width * 0.06,
                borderWidth: Math.max(1, width * 0.025),
                backgroundColor: rank === 11 ? cardColors.goldTint : red ? cardColors.redTint : cardColors.blackTint,
                borderColor: rank === 11 ? cardColors.goldDeep : ink,
              },
            ]}
          >
            {rank === 11 && (
              <View
                style={[
                  styles.courtInner,
                  { borderColor: cardColors.gold, borderRadius: width * 0.04, margin: width * 0.03 },
                ]}
              />
            )}
            <Text
              selectable={false}
              style={[
                styles.courtLetter,
                { color: ink, fontSize: Math.round(width * 0.3), lineHeight: Math.round(width * 0.34) },
              ]}
            >
              {label}
            </Text>
            <Text
              selectable={false}
              style={{ color: ink, fontSize: Math.round(width * 0.2), lineHeight: Math.round(width * 0.22) }}
            >
              {symbol}
            </Text>
          </View>
        ) : (
          <Text
            selectable={false}
            style={{
              color: ink,
              fontSize: Math.round(width * (rank === 1 ? 0.56 : 0.44)),
              lineHeight: Math.round(width * (rank === 1 ? 0.64 : 0.52)),
            }}
          >
            {symbol}
          </Text>
        )}
      </View>
    </View>
  );
}

/** The back: oxblood, a cream frame, a lattice of diamonds and a gold diamond in the middle. */
export function CardBack({ width }: { width: number }) {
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
    </View>
  );
}

const styles = {
  ...StyleSheet.create({
    card: { overflow: 'hidden', boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.35)' },
    faceCard: { backgroundColor: cardColors.face, borderWidth: 1, borderColor: cardColors.faceEdge },
    backCard: { backgroundColor: cardColors.back, borderWidth: 1, borderColor: cardColors.backDeep },
    selected: { borderColor: cardColors.gold, borderWidth: 2, boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.45)' },
    corner: { position: 'absolute', alignItems: 'center' },
    cornerRank: { fontWeight: '800', letterSpacing: -0.5 },
    center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    courtPanel: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    courtInner: { ...StyleSheet.absoluteFill, borderWidth: 1 },
    courtLetter: { fontWeight: '900', fontFamily: 'Georgia, serif' },
    backFrame: {
      position: 'absolute',
      borderColor: cardColors.backFrame,
      justifyContent: 'space-evenly',
      overflow: 'hidden',
      backgroundColor: cardColors.back,
    },
    backRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
    backCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  }),
  /** The bottom-right corner: the same index, upside down. */
  flipped: (width: number): ViewStyle => ({
    left: undefined,
    top: undefined,
    right: width * 0.07,
    bottom: width * 0.05,
    transform: [{ rotate: '180deg' }],
  }),
};

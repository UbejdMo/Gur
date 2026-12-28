import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { tileId } from '@gur/engine';
import { Text } from '@/components/Text';
import { Card } from '@/pishpirik/Card';
import { ink, material, serif } from '@/pishpirik/look';
import { Tile } from './Tile';

type Props = {
  game: 'pishpirik' | 'gur';
  title: string;
  hint: string;
  play: string;
  width: number;
  /** A phone held sideways: less height, so both doors and the title fit without scrolling. */
  short: boolean;
  onPress: () => void;
};

/**
 * One of the two games on Gurik's first page: a little card table (walnut, baize and brass) with
 * the game's own pieces fanned out on it, three cards for Pishpirik and three stones for Gur.
 * The whole door is one button; pressed, it sinks a little.
 */
export function GameDoor({ game, title, hint, play, width, short, onPress }: Props) {
  const cards = game === 'pishpirik';
  const art = Math.round(Math.max(30, Math.min(short ? 44 : 64, width * 0.2)));
  // The name follows the door, with room to spare for the wider serif of some phones.
  const nameSize = Math.min(short ? 24 : 34, Math.round(width * 0.14));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      testID={`game-${game}`}
      style={(state) => {
        const hovered = !!(state as { hovered?: boolean }).hovered;
        return [
          styles.door,
          styles.cardsDoor,
          { width },
          {
            transform: [{ translateY: state.pressed ? 2 : hovered ? -4 : 0 }, { scale: state.pressed ? 0.98 : 1 }],
          },
        ];
      }}
    >
      <View style={[styles.inside, styles.felt, short && styles.insideShort]}>
        <Fan size={art} short={short}>
          {cards
            ? FAN_CARDS.map((id, i) => <Card key={id} id={id} width={art} rotate={(i - 1) * 14} />)
            : FAN_TILES.map((id, i) => (
                <View key={id} style={{ transform: [{ rotate: `${(i - 1) * 14}deg` }] }}>
                  <Tile id={id} width={art} />
                </View>
              ))}
        </Fan>
        <Text style={[styles.title, styles.cardsTitle, { fontSize: nameSize }]} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        <Text style={[styles.hint, styles.cardsHint]}>{hint}</Text>
        <View style={[styles.play, styles.cardsPlay, short && styles.playShort]}>
          <Text style={[styles.playText, styles.cardsPlayText]}>{play}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// Pishpirik's best cards: the 10 of diamonds (2 points), the jack that sweeps the table, an ace.
const FAN_CARDS = [22, 36, 39] as const;
// Gur: a run with the joker in it, as on its own first screen.
const FAN_TILES = [tileId('blue', 9), 104, tileId('blue', 11)] as const;

/** Three cards or tiles fanned out like a hand, the middle one raised. Only a picture. */
function Fan({ size, short, children }: { size: number; short: boolean; children: ReactNode[] }) {
  return (
    <View
      style={[styles.fan, { height: size * 1.45 + (short ? 8 : 16) }]}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children.map((child, i) => (
        <View
          key={i}
          style={{
            marginHorizontal: -size * 0.1,
            transform: [{ translateY: i === 1 ? -6 : 4 }],
            zIndex: i === 1 ? 1 : 0,
          }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

const lift: ViewStyle = {
  boxShadow: '0px 10px 24px rgba(0, 0, 0, 0.45)',
};

const styles = StyleSheet.create({
  door: { borderRadius: 24, ...lift },
  // Walnut around the baize, with a brass hairline.
  cardsDoor: {
    padding: 8,
    backgroundColor: '#4A2814',
    backgroundImage: material.wood,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
  },
  inside: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 20,
    paddingBottom: 18,
    paddingHorizontal: 10,
    borderRadius: 18,
  },
  insideShort: { paddingTop: 10, paddingBottom: 10, gap: 3 },
  felt: { backgroundColor: material.felt, backgroundImage: material.feltLit },
  fan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  // One word, so it is never cut to "Pishpir…": with nothing hidden, there is no "…" either.
  title: { textAlign: 'center', overflow: 'visible' },
  cardsTitle: { fontFamily: serif, fontWeight: '700', color: ink.brassLight, letterSpacing: 0.5 },
  hint: { fontSize: 13, textAlign: 'center', minHeight: 34 },
  cardsHint: { color: ink.ivoryMuted },
  play: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 26, borderRadius: 20 },
  playShort: { marginTop: 0, paddingVertical: 5 },
  cardsPlay: {
    backgroundColor: ink.brass,
    backgroundImage: material.brassButton,
    borderWidth: 1,
    borderColor: '#7A5A22',
  },
  playText: { fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },
  cardsPlayText: { color: '#2A1A08' },
});

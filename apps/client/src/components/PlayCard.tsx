import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { TileId } from '@gur/engine';
import { Text } from '@/components/Text';
import { Tile } from './Tile';
import { colors, material, serif, shadow } from '@/theme';

type Props = {
  title: string;
  subtitle: string;
  /** Three tiles fanned out on the card (Gur)… */
  tiles?: readonly [TileId, TileId, TileId];
  /** …or any other picture for it (Pishpirik's cards). */
  art?: ReactNode;
  testID?: string;
  width: number;
  onPress: () => void;
};

/**
 * One of the ways into Gur on its first screen: a little card table (walnut round green baize,
 * a brass hairline) with three tiles fanned out on it like a hand, as Pishpirik's door is drawn
 * on Gurik's first page. Hovered it lifts; pressed, it sinks a little.
 */
export function PlayCard({ title, subtitle, tiles, art, width, onPress, testID }: Props) {
  const tile = Math.round(Math.min(44, width * 0.19));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      onPress={onPress}
      testID={testID}
      style={(state) => {
        const hovered = !!(state as { hovered?: boolean }).hovered;
        return [
          styles.card,
          { width },
          {
            transform: [{ translateY: state.pressed ? 2 : hovered ? -4 : 0 }, { scale: state.pressed ? 0.98 : 1 }],
          },
        ];
      }}
    >
      <View style={styles.felt}>
        <View style={[styles.fan, { height: tile * 1.4 + 18 }]}>
          {art ??
            tiles?.map((id, i) => (
              <View
                key={id}
                style={{
                  marginHorizontal: -tile * 0.08,
                  transform: [{ rotate: `${(i - 1) * 14}deg` }, { translateY: i === 1 ? -6 : 4 }],
                }}
              >
                <Tile id={id} width={tile} testID="card-tile" />
              </View>
            ))}
        </View>
        <Text style={[styles.title, width < 170 && styles.titleSmall]}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 7,
    borderRadius: 22,
    backgroundColor: colors.wood,
    backgroundImage: `${material.woodGrain}, ${material.wood}`,
    borderWidth: 1,
    borderColor: colors.panelEdge,
    boxShadow: shadow.lifted,
  },
  felt: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 16,
    paddingBottom: 18,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: colors.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    boxShadow: 'inset 0px 0px 24px rgba(0, 0, 0, 0.45)',
  },
  fan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { color: colors.accentLight, fontSize: 22, fontWeight: '700', textAlign: 'center', fontFamily: serif },
  titleSmall: { fontSize: 18 },
  subtitle: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
});

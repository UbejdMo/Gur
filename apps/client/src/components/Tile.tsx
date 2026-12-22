import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getTile } from '@gur/engine';
import type { TileId } from '@gur/engine';
import { colors, material, shadow, tileInk } from '@/theme';
import { tileName, useT } from '@/i18n';
import { themes, useThemeId } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';

type Props = {
  id: TileId;
  /** Marks the real joker tiles for this round. */
  wild?: boolean;
  /** Out of the game (a discard nobody can take any more): a darker face, the ink stays strong. */
  gone?: boolean;
  size?: 'small' | 'regular';
  selected?: boolean;
  onPress?: () => void;
  onPressIn?: () => void;
  testID?: string;
  disabled?: boolean;
  /** Exact width in points, for racks that size tiles to fit the screen. Height follows. */
  width?: number;
  /** The design to draw it in; by default the round's (`ThemeContext`), Classic outside a game. */
  themeId?: ThemeId;
};

export function Tile({
  id,
  wild = false,
  gone = false,
  size = 'regular',
  selected = false,
  onPress,
  onPressIn,
  testID = 'tile',
  disabled,
  width,
  themeId,
}: Props) {
  const t = useT();
  const round = useThemeId();
  const design = themeId ?? round;
  const palette = design === 'classic' ? null : themes[design].tile;
  const tile = getTile(id);
  const small = size === 'small';
  const label = wild ? t.tiles.wild(tileName(id, t)) : tileName(id, t);

  // Big numbers and a big dot, in whole points: the colour is what a player looks for.
  const dot = width ? Math.max(4, Math.round(width * 0.28)) : 0;
  const sized = width
    ? {
        box: {
          width,
          height: Math.round(width * 1.4),
          paddingTop: width * 0.1,
          paddingBottom: width * 0.11,
          borderRadius: Math.min(6, Math.round(width * 0.18)),
        },
        text: { fontSize: Math.round(width * 0.62), lineHeight: Math.round(width * 0.7) },
        dot: { width: dot, height: dot, borderRadius: dot / 2 },
      }
    : null;

  // The dot under the number is filled with the tile's colour: a second, bigger patch of
  // colour that tells red from yellow or blue from black even on a small tile.
  const ink = tile.printedJoker ? (palette?.star ?? colors.star) : (palette?.ink ?? tileInk)[tile.color!];
  const face = (
    <>
      {tile.printedJoker ? (
        <Text
          selectable={false}
          style={[styles.star, small && styles.starSmall, sized?.text, palette && { color: ink }]}
        >
          ★
        </Text>
      ) : (
        <Text selectable={false} style={[styles.number, small && styles.numberSmall, sized?.text, { color: ink }]}>
          {tile.number}
        </Text>
      )}
      <View style={[styles.dot, small && styles.dotSmall, sized?.dot, { backgroundColor: ink }]} />
    </>
  );
  const style = [
    styles.tile,
    small && styles.small,
    sized?.box,
    // Another design: its own face, edge and underside; joker, picked and gone keep working the same way.
    palette && {
      backgroundColor: palette.face,
      backgroundImage: palette.faceImage,
      borderColor: palette.edge,
      borderWidth: palette.ring ?? 1,
      borderBottomWidth: Math.max(2, Math.round((width ?? 40) * 0.07)),
      borderBottomColor: palette.base,
      boxShadow: [palette.glow && `0px 0px 7px ${palette.glow}`, shadow.onFelt].filter(Boolean).join(', '),
    },
    gone && styles.gone,
    gone && palette && { backgroundColor: palette.gone, borderColor: palette.gone, borderBottomColor: palette.base },
    wild && styles.wild,
    wild && palette?.ring !== undefined && styles.wildInRing,
    selected && styles.selected,
  ];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected, disabled }}
        aria-selected={selected}
        testID={testID}
        onPress={onPress}
        onPressIn={onPressIn}
        disabled={disabled}
        style={style}
      >
        {face}
      </Pressable>
    );
  }

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID={testID} style={style}>
      {face}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    // Tiles are picked up and dragged: their numbers must never start a text selection.
    userSelect: 'none',
    width: 40,
    height: 56,
    borderRadius: 6,
    backgroundColor: colors.tileFace,
    backgroundImage: material.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    borderBottomWidth: 2,
    boxShadow: shadow.onFelt,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 6,
  },
  small: { width: 32, height: 44, paddingTop: 4, paddingBottom: 4 },
  gone: { backgroundColor: colors.tileGone, backgroundImage: 'none', borderColor: colors.tileGone, boxShadow: 'none' },
  // A joker's and a picked tile's ring goes all the way round, over a design's coloured underside too.
  wild: {
    borderColor: colors.accent,
    borderBottomColor: colors.accent,
    borderWidth: 2,
    boxShadow: `0px 0px 10px rgba(226, 190, 106, 0.6), ${shadow.onFelt}`,
  },
  // Where every tile has a gold ring already, a joker's is pale and bright.
  wildInRing: {
    borderColor: '#FFF6DE',
    borderBottomColor: '#FFF6DE',
    boxShadow: `0px 0px 12px rgba(255, 244, 214, 0.85), ${shadow.onFelt}`,
  },
  selected: {
    transform: [{ translateY: -10 }],
    borderColor: colors.selected,
    borderBottomColor: colors.selected,
    borderWidth: 3,
    boxShadow: shadow.lifted,
  },
  number: { fontSize: 23, fontWeight: '900' },
  numberSmall: { fontSize: 17 },
  star: { fontSize: 22, color: colors.star },
  starSmall: { fontSize: 17 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotSmall: { width: 8, height: 8, borderRadius: 4 },
});

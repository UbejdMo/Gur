import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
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
  selected?: boolean;
  onPress?: () => void;
  onPressIn?: () => void;
  testID?: string;
  disabled?: boolean;
  /** How wide it is, in points; its height, number and dot follow. */
  width?: number;
  /** The design to draw it in; by default the round's (`ThemeContext`), Classic outside a game. */
  themeId?: ThemeId;
};

export function Tile({
  id,
  wild = false,
  gone = false,
  selected = false,
  onPress,
  onPressIn,
  testID = 'tile',
  disabled,
  width = 40,
  themeId,
}: Props) {
  const t = useT();
  const round = useThemeId();
  const design = themeId ?? round;
  const palette = design === 'classic' ? null : themes[design].tile;
  const tile = getTile(id);
  const label = wild ? t.tiles.wild(tileName(id, t)) : tileName(id, t);

  // As big a number and dot as the tile takes, in whole points: the colour is what a player looks for.
  const dot = Math.max(4, Math.round(width * 0.36));
  const box = {
    width,
    height: Math.round(width * 1.4),
    paddingTop: width * 0.07,
    paddingBottom: width * 0.09,
    borderRadius: Math.min(6, Math.round(width * 0.18)),
  };
  const number = tile.printedJoker ? '★' : String(tile.number);
  // Two digits are a little smaller and closer together, clear of a thick edge (Obsidian's ring, a picked tile's).
  const two = number.length > 1;
  const text = {
    fontSize: Math.round(width * (two ? 0.71 : 0.75)),
    lineHeight: Math.round(width * 0.82),
    letterSpacing: two ? -width * 0.035 : 0,
  };

  // The dot under the number is filled with the tile's colour: a second, bigger patch of
  // colour that tells red from yellow or blue from black even on a small tile.
  const ink = tile.printedJoker ? (palette?.star ?? colors.star) : (palette?.ink ?? tileInk)[tile.color!];
  const face = (
    <>
      {/* The number has far more room than it needs, over the tile's edge on both sides. Every phone has its own
          font, and in a box a hair too narrow for an iPhone's a browser showed 10 as "1…" (so never
          `numberOfLines` here either). Touches go through that box, to the tile under the finger; it is a view,
          as on Android a text catches them whatever it is told. */}
      <View style={{ width: width * 1.6 }} pointerEvents="none">
        {/* Part of the drawn tile: it keeps its size on a phone set to larger text. */}
        <Text selectable={false} allowFontScaling={false} style={[styles.number, text, { color: ink }]}>
          {number}
        </Text>
      </View>
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: ink }} />
    </>
  );
  const style = [
    styles.tile,
    box,
    // Another design: its own face, edge and underside; joker, picked and gone keep working the same way.
    palette && {
      backgroundColor: palette.face,
      backgroundImage: palette.faceImage,
      borderColor: palette.edge,
      borderWidth: palette.ring ?? 1,
      borderBottomWidth: Math.max(2, Math.round(width * 0.07)),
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
    backgroundColor: colors.tileFace,
    backgroundImage: material.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    borderBottomWidth: 2,
    boxShadow: shadow.onFelt,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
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
  number: { fontWeight: '900', textAlign: 'center' },
});

import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import type { TileId } from '@gur/engine';
import { DragSource } from './DragSource';
import { Tile } from './Tile';
import { colors, material, shadow, tableTextMax } from '@/theme';
import { useT } from '@/i18n';
import { themes, useThemeId } from '@/cosmetics/themes';

type Props = {
  count: number;
  indicator: TileId;
  canDraw: boolean;
  onDraw: () => void;
  /** The top tile was dragged and let go at this point on the screen. */
  onDropAt: (pageX: number, pageY: number) => void;
  onDragChange?: (dragging: boolean) => void;
  /** A player has taken the indicator (to close with it), so it is no longer on the table. */
  indicatorTaken?: boolean;
  /** The indicator was tapped: you want to take it. Only legal when it completes your hand. */
  onTakeIndicator: () => void;
  /** The indicator was dragged and let go at this point on the screen. */
  onIndicatorDropAt: (pageX: number, pageY: number) => void;
  /** Width of one tile in the row. */
  tileWidth: number;
  /** The most face-down stacks there is room for. */
  maxStacks?: number;
  /** Less padding, for very short screens. */
  dense?: boolean;
  /** Little room to its left and right (an upright table with tiles at its sides): the count is set closer. */
  narrow?: boolean;
  /** Your rack closes: the tile laid on the middle is how a close is made, so it glows to say so. */
  closeHere?: boolean;
  /** The middle as it lies on the screen, for telling a tile let go on it from one thrown away. */
  ref?: Ref<ComponentRef<typeof View>>;
};

/**
 * The middle: a row of face-down stacks with the indicator turned face up at the end.
 * Tap it to draw when it's your turn, or drag the tile next to the indicator onto your rack.
 *
 * The indicator itself can be taken too, by tapping or dragging it, but only when it is the
 * tile that completes your hand: you then have to close on that turn. The table gives no sign
 * of when that is; spotting it is part of the game.
 *
 * A close is made here too: the 15th tile, let go on the middle, closes. While your rack closes
 * the middle glows green and says so.
 */
export function MiddlePile({
  count,
  indicator,
  canDraw,
  onDraw,
  onDropAt,
  onDragChange,
  indicatorTaken = false,
  onTakeIndicator,
  onIndicatorDropAt,
  tileWidth,
  maxStacks = 8,
  dense = false,
  narrow = false,
  closeHere = false,
  ref,
}: Props) {
  const t = useT();
  const stacks = Math.max(1, Math.min(maxStacks, Math.ceil(count / 6)));
  const h = Math.round(tileWidth * 1.4);
  // The tiles' backs in your tiles' design.
  const design = useThemeId();
  const pal = design === 'classic' ? null : themes[design].tile;
  const back = pal && {
    backgroundColor: pal.face,
    backgroundImage: pal.faceImage,
    borderColor: pal.edge,
    borderWidth: pal.ring ?? 1,
    borderBottomColor: pal.base,
  };
  // The tiles under the top one show only their undersides, in the design's colour.
  const under = pal && { backgroundColor: pal.base, borderColor: 'rgba(0, 0, 0, 0.35)' };
  return (
    <View ref={ref} style={[styles.wrap, dense && styles.wrapDense]} testID="middle">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.table.middle(count)}
        accessibilityState={{ disabled: !canDraw }}
        testID="draw-middle"
        onPress={() => canDraw && onDraw()}
        style={[styles.row, dense && styles.rowDense, canDraw && styles.active, closeHere && styles.closing]}
      >
        {Array.from({ length: stacks }, (_, i) => {
          const stack = (
            <View key={i} style={[styles.stack, { width: tileWidth, height: h + 6 }]}>
              <View style={[styles.layer, { width: tileWidth, height: h, top: 6 }, under]} />
              <View style={[styles.layer, { width: tileWidth, height: h, top: 3 }, under]} />
              <View style={[styles.back, { width: tileWidth, height: h }, back]} />
            </View>
          );
          // The stack beside the indicator is the one you draw from: it can be dragged to the rack.
          return i === stacks - 1 ? (
            <DragSource key={i} enabled={canDraw} onTap={onDraw} onDrop={onDropAt} onDragChange={onDragChange}>
              {stack}
            </DragSource>
          ) : (
            stack
          );
        })}
        <View style={styles.indicator}>
          {indicatorTaken ? (
            <View style={[styles.taken, { width: tileWidth, height: h }]} testID="indicator-taken" />
          ) : (
            <DragSource
              enabled={canDraw}
              onTap={onTakeIndicator}
              onDrop={onIndicatorDropAt}
              onDragChange={onDragChange}
            >
              <Tile id={indicator} width={tileWidth} testID="indicator" onPress={() => canDraw && onTakeIndicator()} />
            </DragSource>
          )}
        </View>
      </Pressable>
      {closeHere ? (
        <Text
          style={[styles.count, styles.closeHere, dense && styles.countDense, narrow && styles.countNarrow]}
          numberOfLines={1}
          maxFontSizeMultiplier={tableTextMax}
          testID="close-here"
        >
          {t.table.closeHere}
        </Text>
      ) : (
        <Text
          style={[styles.count, dense && styles.countDense, narrow && styles.countNarrow]}
          numberOfLines={1}
          maxFontSizeMultiplier={tableTextMax}
        >
          <Text testID="middle-count">{count}</Text>
          {t.table.inTheMiddle}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 7 },
  // Where the indicator stood, once a player has taken it.
  taken: { borderRadius: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(243, 218, 156, 0.35)' },
  wrapDense: { gap: 1 },
  rowDense: { padding: 3 },
  countDense: { fontSize: 9, letterSpacing: 1, paddingVertical: 0 },
  countNarrow: { fontSize: 10, letterSpacing: 0.1, paddingHorizontal: 7 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 6,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  active: { borderColor: colors.accentLight, boxShadow: '0px 0px 16px rgba(243, 218, 156, 0.4)' },
  // The close button's green: lay the 15th tile here.
  closing: { borderColor: colors.meld, boxShadow: '0px 0px 18px rgba(127, 224, 162, 0.55)' },
  closeHere: { color: colors.meld },
  stack: { marginRight: -2 },
  layer: {
    position: 'absolute',
    left: 0,
    borderRadius: 5,
    backgroundColor: colors.tileEdge,
    borderWidth: 1,
    borderColor: '#BDB3A0',
  },
  back: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 5,
    backgroundColor: colors.tileBack,
    backgroundImage: material.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    boxShadow: shadow.onFelt,
  },
  indicator: { marginLeft: 4 },
  // On a little shade of its own, so it can be read over whatever the table has in its middle.
  count: {
    color: 'rgba(250, 244, 232, 0.86)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: 9,
    paddingVertical: 1,
    borderRadius: 9,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    overflow: 'hidden',
  },
});

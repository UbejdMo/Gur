import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { isRealJoker } from '@gur/engine';
import type { Joker, TileId } from '@gur/engine';
import { DragSource } from './DragSource';
import { avatarColor, initialOf } from './PlayerPanel';
import { Tile } from './Tile';
import {
  BLOCK_BADGE,
  DISCARDS_SHOWN,
  DISCARD_BADGE,
  discardBlockHeight,
  discardBlockWidth,
  discardRowHeight,
  discardRowWidth,
} from '@/game/feltLayout';
import type { RowBadge } from '@/game/feltLayout';
import { colors, medallion, serif } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  /** The player these tiles lie in front of: they were left for this player. */
  name: string;
  /** That player's seat: it picks the badge colour. */
  seat?: number;
  you?: boolean;
  /** The tiles left for this player (discarded by the player before them), oldest first. */
  discards: readonly TileId[];
  /** The tile this player may still take, if they haven't drawn yet: always the newest one. */
  last: TileId | null;
  /** It is your turn to draw, so you may take that tile. */
  takeable: boolean;
  joker: Joker;
  tileWidth: number;
  /** The name badge at the start of the row; 'none' when the player's panel is right beside it. */
  badge?: RowBadge;
  /** How many tiles across, for a player at the side whose tiles lie in a block rather than a row. */
  cols?: number;
  /** Where a block's badge sits on its top edge: at the table's edge, whichever side that is. */
  badgeAt?: 'left' | 'right';
  /** The table has an emblem in its middle: the tiles' place is only outlined, so it shows through. */
  clear?: boolean;
  onTake: () => void;
  /** The last tile was dragged and let go at this point on the screen. */
  onDropAt: (pageX: number, pageY: number) => void;
  onDragChange?: (dragging: boolean) => void;
};

/**
 * The tiles lying in front of one player, for everyone to see: the latest six that the player
 * before them discarded, oldest on the left. A discard is left for the next player only: they
 * can pick it up on that turn or never, and nobody else can. Tiles that were not taken stay
 * here on a darker face, so players can see which tiles are out of the game.
 */
export function DiscardRow({
  name,
  seat = 0,
  you,
  discards,
  last,
  takeable,
  joker,
  tileWidth,
  badge = 'full',
  cols = DISCARDS_SHOWN,
  badgeAt = 'left',
  clear = false,
  onTake,
  onDropAt,
  onDragChange,
}: Props) {
  const t = useT();
  const shown = discards.slice(-DISCARDS_SHOWN);
  const block = cols < DISCARDS_SHOWN;
  const mark = badge !== 'none' && <SeatBadge name={name} seat={seat} you={you} />;
  return (
    <View
      style={[
        styles.wrap,
        block
          ? { width: discardBlockWidth(tileWidth, cols), height: discardBlockHeight(tileWidth, cols) }
          : { width: discardRowWidth(tileWidth, badge), height: discardRowHeight(tileWidth) },
      ]}
      testID="discards"
      accessibilityLabel={t.table.discardsOf(you ? null : name)}
    >
      {!block && mark}
      {/* Always room for six tiles, so the table doesn't shift as tiles arrive. */}
      <View style={[styles.row, block && styles.block, clear && styles.clear]}>
        {shown.map((id) =>
          id === last ? (
            <DragSource key={id} enabled={takeable} onTap={onTake} onDrop={onDropAt} onDragChange={onDragChange}>
              <View style={[styles.frame, takeable && styles.takeable]}>
                <Tile
                  id={id}
                  width={tileWidth}
                  testID="last-discard"
                  wild={isRealJoker(id, joker)}
                  onPress={() => takeable && onTake()}
                />
              </View>
            </DragSource>
          ) : (
            <View key={id} style={styles.frame}>
              <Tile id={id} width={tileWidth} testID="gone-discard" wild={isRealJoker(id, joker)} gone />
            </View>
          ),
        )}
      </View>
      {block && mark && (
        <View style={[styles.onEdge, badgeAt === 'left' ? styles.onLeft : styles.onRight]}>{mark}</View>
      )}
    </View>
  );
}

/** The small badge that says whose row it is: "You", or the player's initial in their colour. */
export function SeatBadge({ name, seat, you }: { name: string; seat: number; you?: boolean }) {
  const t = useT();
  return (
    <View
      style={[styles.badge, { backgroundColor: avatarColor(seat), backgroundImage: medallion(avatarColor(seat)) }]}
      testID="seat-badge"
    >
      <Text style={styles.badgeText} selectable={false} allowFontScaling={false}>
        {you ? t.common.you : initialOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badge: {
    width: DISCARD_BADGE,
    paddingVertical: 3,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.accent,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', fontFamily: serif },
  row: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: colors.feltEdge,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(243, 218, 156, 0.22)',
  },
  // With its dashed edge the padding comes to ROW_PAD: a block is exactly as many tiles across as it should be.
  block: { flexWrap: 'wrap', alignContent: 'flex-start', alignItems: 'flex-start', padding: 3, paddingHorizontal: 3 },
  clear: { backgroundColor: 'rgba(0, 0, 0, 0.1)' },
  // Standing on the block's top edge, clear of the numbers on the tiles under it.
  onEdge: { position: 'absolute', top: -BLOCK_BADGE },
  onLeft: { left: 5 },
  onRight: { right: 5 },
  frame: { borderRadius: 6, borderWidth: 1, borderColor: 'transparent' },
  takeable: {
    borderColor: colors.accentLight,
    backgroundColor: colors.accent,
    boxShadow: '0px 0px 12px rgba(243, 218, 156, 0.7)',
  },
});

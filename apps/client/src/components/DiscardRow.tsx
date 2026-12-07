import { StyleSheet, Text, View } from 'react-native';
import { isRealJoker } from '@gur/engine';
import type { Joker, TileId } from '@gur/engine';
import { DragSource } from './DragSource';
import { avatarColor, initialOf } from './PlayerPanel';
import { Tile } from './Tile';
import {
  DISCARDS_SHOWN,
  DISCARD_BADGE,
  DISCARD_BADGE_COMPACT,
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
  onTake,
  onDropAt,
  onDragChange,
}: Props) {
  const t = useT();
  const shown = discards.slice(-DISCARDS_SHOWN);
  return (
    <View
      style={[styles.wrap, { width: discardRowWidth(tileWidth, badge), height: discardRowHeight(tileWidth) }]}
      testID="discards"
      accessibilityLabel={t.table.discardsOf(you ? null : name)}
    >
      {badge !== 'none' && (
        <View
          style={[
            styles.badge,
            badge === 'compact' && styles.badgeCompact,
            { backgroundColor: avatarColor(seat), backgroundImage: medallion(avatarColor(seat)) },
          ]}
        >
          <Text style={[styles.badgeText, badge === 'compact' && styles.badgeTextCompact]} selectable={false}>
            {you ? t.common.you : initialOf(name)}
          </Text>
        </View>
      )}
      {/* Always six tiles wide, so the table doesn't shift as tiles arrive. */}
      <View style={styles.row}>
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
  badgeCompact: { width: DISCARD_BADGE_COMPACT },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', fontFamily: serif },
  badgeTextCompact: { fontSize: 8 },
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
  frame: { borderRadius: 6, borderWidth: 1, borderColor: 'transparent' },
  takeable: {
    borderColor: colors.accentLight,
    backgroundColor: colors.accent,
    boxShadow: '0px 0px 12px rgba(243, 218, 156, 0.7)',
  },
});

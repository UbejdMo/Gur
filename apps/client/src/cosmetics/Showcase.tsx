import { StyleSheet, View } from 'react-native';
import { tileId } from '@gur/engine';
import type { Color } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import type { Suit } from '@gur/pishpirik';
import { Text } from '@/components/Text';
import { FeltDress, feltStyle, tableSkinOf } from '@/components/FeltDress';
import { Framed, Picture } from '@/components/Look';
import { RackPicture } from '@/components/RackBody';
import { ChatBubble } from '@/components/SpeechBubble';
import { Tile } from '@/components/Tile';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { colors, serif } from '@/theme';
import type { ThemeId } from './themes';

/** The suit each board shows its cards in. */
const BOARD_SUIT: Partial<Record<ThemeId, Suit>> = {
  arcticBlue: 'spades',
  sunsetCoral: 'hearts',
  walnutPlus: 'diamonds',
};

/**
 * A whole design at a glance: Pishpirik's back, jack, queen and king and the number cards; Gur's
 * tiles; the avatar frame and the chat bubble; the table with what lies in its middle, and the rack
 * in front of it with two rows of tiles. In the shop, before buying.
 */
export function Showcase({ design, width }: { design: ThemeId; width: number }) {
  const t = useT();
  const narrow = width < 520;
  const suit: Suit = BOARD_SUIT[design] ?? 'clubs';
  const card = narrow ? Math.min(66, Math.floor((width - 40) / 4.4)) : 84;
  const pip = narrow ? Math.min(30, Math.floor((width - 24) / 6.4)) : 38;
  const tile = narrow ? 32 : 40;
  return (
    <View style={styles.wrap} testID={`showcase-${design}`}>
      <View style={styles.piece}>
        <View style={styles.cards}>
          <Card width={card} themeId={design} testID="showcase-back" />
          <View style={styles.gap} />
          {[11, 12, 13].map((rank) => (
            <Card key={rank} id={cardId(suit, rank)} width={card} themeId={design} />
          ))}
        </View>
        <View style={styles.pips} testID="showcase-pips">
          {Array.from({ length: 10 }, (_, i) => (
            <Card
              key={i}
              id={cardId(suit, i + 1)}
              width={pip}
              themeId={design}
              style={i > 0 ? { marginLeft: -Math.round(pip * 0.36) } : undefined}
            />
          ))}
        </View>
        <Text style={styles.caption}>{t.showcase.cards}</Text>
      </View>
      <View style={[styles.row, narrow && styles.rowNarrow]}>
        <View style={styles.piece}>
          <View style={styles.tiles}>
            {(
              [
                ['red', 3],
                ['blue', 7],
                ['black', 11],
                ['yellow', 13],
              ] as [Color, number][]
            ).map(([c, n]) => (
              <Tile key={n} id={tileId(c, n)} width={tile} themeId={design} />
            ))}
          </View>
          <Text style={styles.caption}>{t.showcase.tiles}</Text>
        </View>
        <View style={styles.piece}>
          <View style={styles.frameBox}>
            <Framed frame={design} size={64}>
              <Picture avatar="kingOfSpades" name="K" size={64} radius={32} />
            </Framed>
          </View>
          <Text style={styles.caption}>{t.showcase.frame}</Text>
        </View>
        <View style={[styles.piece, styles.chatPiece]}>
          <View style={styles.chatRows}>
            <ChatBubble text={t.chat.sample} chat={design} />
            <View style={styles.chatEnd}>
              <ChatBubble text="👍" chat={design} />
            </View>
          </View>
          <Text style={styles.caption}>{t.showcase.chat}</Text>
        </View>
      </View>
      <View style={styles.piece}>
        <TableCorner design={design} width={Math.min(width - 16, 560)} />
        <Text style={styles.caption}>{t.showcase.table}</Text>
      </View>
    </View>
  );
}

const ON_RACK: readonly (readonly [Color, number][])[] = [
  [
    ['black', 11],
    ['yellow', 10],
    ['blue', 2],
    ['yellow', 2],
    ['red', 10],
    ['yellow', 1],
    ['blue', 1],
  ],
  [
    ['black', 5],
    ['black', 5],
    ['blue', 10],
    ['blue', 4],
    ['red', 13],
    ['yellow', 7],
    ['red', 5],
  ],
];

/** The table in a design, with what lies in its middle, and its rack in front with seven tiles a row. */
export function TableCorner({ design, width }: { design: ThemeId; width: number }) {
  const table = tableSkinOf(design);
  const height = Math.round(width * 0.42);
  return (
    <View style={styles.corner}>
      <View style={[styles.rail, { width, height, backgroundColor: table.rail, backgroundImage: table.railImage }]}>
        <View style={[styles.inlay, { backgroundImage: table.inlay }]}>
          <View style={[styles.felt, feltStyle(table)]}>
            <FeltDress skin={table} design={design} size={height * 0.5} emblem={height * 0.72} />
          </View>
        </View>
      </View>
      <RackPicture design={design} width={width} cols={13} ends={width < 420 ? 18 : 26} rows={ON_RACK} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 18, alignItems: 'flex-end', justifyContent: 'center', flexWrap: 'wrap' },
  rowNarrow: { gap: 12 },
  piece: { alignItems: 'center', gap: 8 },
  cards: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  gap: { width: 8 },
  pips: { flexDirection: 'row', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: 4 },
  frameBox: { padding: 22 },
  chatPiece: { minWidth: 170 },
  chatRows: { gap: 10, paddingBottom: 4 },
  chatEnd: { alignItems: 'flex-end' },
  caption: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, fontFamily: serif },
  corner: { alignItems: 'center', gap: 22 },
  rail: { padding: 8, borderRadius: 40, boxShadow: '0px 10px 22px rgba(0, 0, 0, 0.5)' },
  inlay: { flex: 1, padding: 2, borderRadius: 34 },
  felt: { flex: 1, borderRadius: 32, overflow: 'hidden', backgroundSize: '4px 4px, 4px 4px, 100% 100%' },
});

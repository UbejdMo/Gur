import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { tileId } from '@gur/engine';
import type { Color } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import type { Suit } from '@gur/pishpirik';
import { feltStyle, rackSkinOf, tableSkinOf } from '@/components/FeltDress';
import { Framed, Picture } from '@/components/Look';
import { ChatBubble } from '@/components/SpeechBubble';
import { Tile } from '@/components/Tile';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { colors, serif } from '@/theme';
import { FeltArt, RackBackdrop, RackCrest, RackTrim, artOf } from './designArt';
import type { ThemeId } from './themes';

/** The suit each board shows its cards in. */
const BOARD_SUIT: Partial<Record<ThemeId, Suit>> = {
  arcticBlue: 'spades',
  sunsetCoral: 'hearts',
  walnutPlus: 'diamonds',
};

/**
 * A whole design at a glance, laid out as on its design board: Pishpirik's back, jack, queen and
 * king and the number cards; Gur's tiles; the avatar frame and the chat bubble; a corner of the
 * table with the rack on it, two rows of tiles. In the shop, before buying.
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

/** A corner of the table in a design, with its rack and seven tiles a row on it, as on its board. */
export function TableCorner({ design, width }: { design: ThemeId; width: number }) {
  const art = artOf(design);
  const table = tableSkinOf(design);
  const rack = rackSkinOf(design);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const tileW = Math.min(30, Math.floor((width - 96) / 11));
  // a premium rack shows its emblem to the right of the tiles; the others have their tiles in the middle
  const emblem = !!art && art.rack.kind === 'premium' && (!!art.flag || (!!art.pieces.emblem && !art.pieces.crest));
  const narrow = width < 420;
  const ends = art?.pieces.rackEnd ? (narrow ? 22 : 30) : art ? (narrow ? 30 : 40) : 22;
  // room on the right for the emblem, as on the board
  const emblemRoom = Math.round(Math.min(120, width * 0.2));
  const rows: [Color, number][][] = [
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
  return (
    <View style={[styles.rail, { width, backgroundColor: table.rail, backgroundImage: table.railImage }]}>
      <View style={[styles.inlay, { backgroundImage: table.inlay }]}>
        <View style={[styles.felt, feltStyle(table)]}>
          {art?.texture && <FeltArt art={art} size={140} />}
          <View
            style={[
              styles.rack,
              { paddingHorizontal: ends + 4 },
              art
                ? styles.framedRack
                : { backgroundColor: rack.body, backgroundImage: rack.bodyImage, borderBottomColor: rack.edge },
            ]}
            onLayout={(e: LayoutChangeEvent) =>
              setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
            }
            testID="showcase-rack"
          >
            {art && box && <RackBackdrop art={art} width={box.w} height={box.h} />}
            {art?.pieces.crest && box && (
              <View style={[styles.crest, { top: -Math.round(box.w * 0.3 * 0.17) }]} pointerEvents="none">
                <RackCrest art={art} width={Math.round(Math.min(130, box.w * 0.3))} />
              </View>
            )}
            {rows.map((row, r) => (
              <View
                key={r}
                style={[
                  styles.plank,
                  emblem ? { paddingRight: emblemRoom } : narrow ? styles.plankNarrow : styles.plankMiddle,
                  art
                    ? styles.clearPlank
                    : { backgroundColor: rack.plank, backgroundImage: rack.plankImage, borderBottomColor: rack.line },
                ]}
              >
                {row.map(([c, n], i) => (
                  <Tile key={i} id={tileId(c, n)} width={tileW} themeId={design} />
                ))}
              </View>
            ))}
            {art && box && <RackTrim art={art} width={box.w} height={box.h} ends={ends} />}
          </View>
        </View>
      </View>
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
  rail: { padding: 7, borderRadius: 16 },
  inlay: { padding: 2, borderRadius: 11 },
  felt: { borderRadius: 9, overflow: 'hidden', paddingVertical: 30, paddingHorizontal: 12, alignItems: 'center' },
  rack: {
    paddingVertical: 10,
    gap: 6,
    borderRadius: 16,
    borderBottomWidth: 6,
    boxShadow: '0px 10px 22px rgba(0, 0, 0, 0.55)',
  },
  framedRack: { borderBottomWidth: 0 },
  plank: { flexDirection: 'row', gap: 2, padding: 4, borderRadius: 8, borderBottomWidth: 2 },
  plankMiddle: { paddingHorizontal: 40 },
  plankNarrow: { paddingHorizontal: 12 },
  clearPlank: { backgroundColor: 'transparent', backgroundImage: 'none', borderBottomColor: 'transparent' },
  crest: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3 },
});

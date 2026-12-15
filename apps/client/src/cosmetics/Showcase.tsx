import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { tileId } from '@gur/engine';
import type { Color } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import { feltStyle, rackSkinOf, tableSkinOf } from '@/components/FeltDress';
import { Framed, Picture } from '@/components/Look';
import { ChatBubble } from '@/components/SpeechBubble';
import { Tile } from '@/components/Tile';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { colors, serif } from '@/theme';
import { RackBackdrop, RackCrest, RackTrim, artOf } from './designArt';
import { FeltArt } from './designArt';
import type { ThemeId } from './themes';

/**
 * A whole design at a glance, as on its design board: Pishpirik's card front and back, Gur's
 * tiles, the avatar frame, the chat bubble, and a corner of the table with the rack on it.
 * In the shop, before buying.
 */
export function Showcase({ design, width }: { design: ThemeId; width: number }) {
  const t = useT();
  const narrow = width < 520;
  const card = narrow ? 64 : 92;
  const tile = narrow ? 32 : 40;
  return (
    <View style={styles.wrap} testID={`showcase-${design}`}>
      <View style={[styles.row, narrow && styles.rowNarrow]}>
        <View style={styles.piece}>
          <View style={styles.cards}>
            <Card id={cardId('clubs', 13)} width={card} themeId={design} />
            <Card width={card} themeId={design} />
          </View>
          <Text style={styles.caption}>{t.showcase.cards}</Text>
        </View>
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
      </View>
      <View style={[styles.row, narrow && styles.rowNarrow]}>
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
        <TableCorner design={design} width={Math.min(width - 24, 560)} />
        <Text style={styles.caption}>{t.showcase.table}</Text>
      </View>
    </View>
  );
}

/** A corner of the table in a design, with its rack and seven tiles a row on it. */
export function TableCorner({ design, width }: { design: ThemeId; width: number }) {
  const art = artOf(design);
  const table = tableSkinOf(design);
  const rack = rackSkinOf(design);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const tileW = Math.min(30, Math.floor((width - 80) / 12));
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
              { backgroundColor: rack.body, backgroundImage: rack.bodyImage, borderBottomColor: rack.edge },
            ]}
            onLayout={(e: LayoutChangeEvent) =>
              setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
            }
          >
            {art && box && <RackBackdrop art={art} width={box.w} height={box.h} />}
            {art?.rack.crest && (
              <View style={styles.crest} pointerEvents="none">
                <RackCrest art={art} size={20} />
              </View>
            )}
            {rows.map((row, r) => (
              <View
                key={r}
                style={[
                  styles.plank,
                  { backgroundColor: rack.plank, backgroundImage: rack.plankImage, borderBottomColor: rack.line },
                  art?.texture && styles.glass,
                ]}
              >
                {row.map(([c, n], i) => (
                  <Tile key={i} id={tileId(c, n)} width={tileW} />
                ))}
              </View>
            ))}
            {art && box && <RackTrim art={art} width={box.w} height={box.h} />}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, alignItems: 'center' },
  row: { flexDirection: 'row', gap: 18, alignItems: 'flex-end', justifyContent: 'center', flexWrap: 'wrap' },
  rowNarrow: { gap: 12 },
  piece: { alignItems: 'center', gap: 6 },
  cards: { flexDirection: 'row', gap: 8 },
  tiles: { flexDirection: 'row', gap: 4 },
  frameBox: { padding: 18 },
  chatPiece: { minWidth: 170 },
  chatRows: { gap: 12, paddingBottom: 6 },
  chatEnd: { alignItems: 'flex-end' },
  caption: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, fontFamily: serif },
  rail: { padding: 7, borderRadius: 16 },
  inlay: { padding: 2, borderRadius: 11 },
  felt: { borderRadius: 9, overflow: 'hidden', paddingVertical: 26, paddingHorizontal: 14, alignItems: 'center' },
  rack: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 5,
    borderRadius: 16,
    borderBottomWidth: 6,
    boxShadow: '0px 10px 22px rgba(0, 0, 0, 0.55)',
  },
  plank: { flexDirection: 'row', gap: 2, padding: 4, paddingRight: 120, borderRadius: 8, borderBottomWidth: 2 },
  glass: {
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
    backgroundImage:
      'linear-gradient(180deg, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0.25) 40%, rgba(0, 0, 0, 0.3) 100%)',
  },
  crest: { position: 'absolute', top: -18, left: 0, right: 0, alignItems: 'center', zIndex: 2 },
});

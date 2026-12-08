import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tileId } from '@gur/engine';
import type { TileId } from '@gur/engine';
import type { CardId } from '@gur/pishpirik';
import { useAccount } from '@/account';
import { Tile } from '@/components/Tile';
import { TopBar } from '@/components/TopBar';
import { equip, equipped, useEquipped } from '@/cosmetics/equipped';
import type { DesignGame } from '@/cosmetics/equipped';
import { themeIds } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { brassButton, colors, leatherButton, leatherPanel, material, room, serif, shadow } from '@/theme';

/**
 * The designs, to look at before choosing (and, later, before buying): Pishpirik's cards or Gur's
 * tiles, every design drawn by the real card and tile, at full size and small, faces and backs,
 * with the joker, picked and gone states. "Use this design" keeps the choice on this device and
 * tells the table; a round is drawn in its starter's (Gur) or dealer's (Pishpirik) design.
 * While the designs are being tried out they are all free: no prices, no coins.
 */
export default function Designs() {
  const t = useT();
  const params = useLocalSearchParams<{ game?: string }>();
  const [game, setGame] = useState<DesignGame>(params.game === 'gur' ? 'gur' : 'pishpirik');
  const chosen = useEquipped(game);
  const [shown, setShown] = useState<ThemeId>(chosen);
  const { available, profile } = useAccount();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const wide = screen.width >= 760;
  const space = Math.min(screen.width, 980) - insets.left - insets.right - 32;
  const previewW = wide ? Math.min(560, space * 0.58) : space;
  const pickW = wide ? space - previewW - 20 : space;

  const switchGame = (next: DesignGame) => {
    setGame(next);
    if (next !== game) setShown(equipped(next));
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: 12 + insets.top,
          paddingBottom: 24 + insets.bottom,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
      ]}
    >
      <TopBar
        onBack={() => (router.canGoBack() ? router.back() : router.replace(game === 'gur' ? '/gur' : '/pishpirik'))}
        backText={game === 'gur' ? 'Gur' : 'Pishpirik'}
        backLabel={t.common.back}
      />
      <Text style={styles.title} accessibilityRole="header">
        {game === 'gur' ? t.designs.tiles : t.designs.cards}
      </Text>

      <View style={styles.games} accessibilityRole="radiogroup" accessibilityLabel={t.designs.game}>
        {(['pishpirik', 'gur'] as const).map((g) => (
          <Pressable
            key={g}
            accessibilityRole="radio"
            accessibilityState={{ checked: game === g }}
            onPress={() => switchGame(g)}
            style={[styles.gameButton, game === g ? styles.gameOn : styles.gameOff]}
            testID={`designs-${g}`}
          >
            <Text style={[styles.gameText, game === g && styles.gameTextOn]}>{g === 'gur' ? 'Gur' : 'Pishpirik'}</Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={[styles.preview, { width: previewW }]} testID="design-preview">
          <Text style={styles.previewName}>{t.designs.names[shown]}</Text>
          {game === 'pishpirik' ? (
            <CardsPreview theme={shown} width={previewW} />
          ) : (
            <TilesPreview theme={shown} width={previewW} />
          )}
          {available && !profile ? (
            // Designs come with an account (they are chosen in the profile): the top bar has Sign in.
            <View style={[styles.useButton, styles.inUse]} testID="design-sign-in">
              <Text style={styles.inUseText}>{t.designs.signInToChoose}</Text>
            </View>
          ) : shown === chosen ? (
            <View style={[styles.useButton, styles.inUse]} testID="design-in-use">
              <Text style={styles.inUseText}>{t.designs.inUse}</Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => equip(game, shown)}
              style={[styles.useButton, brassButton]}
              testID="design-use"
            >
              <Text style={styles.useText}>{t.designs.use}</Text>
            </Pressable>
          )}
        </View>

        <View style={[styles.list, { width: pickW }]}>
          {themeIds.map((id) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={t.designs.preview(t.designs.names[id]!)}
              accessibilityState={{ selected: id === shown }}
              onPress={() => setShown(id)}
              style={[styles.choice, id === shown && styles.choiceOn]}
              testID={`design-${id}`}
            >
              <View style={styles.choiceArt} aria-hidden>
                {game === 'pishpirik' ? (
                  <>
                    <Card id={13 * 2 + 0} width={28} themeId={id} />
                    <Card width={28} themeId={id} />
                  </>
                ) : (
                  SAMPLE_TILES.map((tile) => <Tile key={tile} id={tile} width={20} themeId={id} />)
                )}
              </View>
              <Text style={styles.choiceName} numberOfLines={1}>
                {t.designs.names[id]}
              </Text>
              {id === chosen && <Text style={styles.choiceMark}>✓</Text>}
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.notes}>
        <Text style={styles.note}>{t.designs.note}</Text>
        <Text style={styles.note}>{t.designs.free}</Text>
        {available && !profile && <Text style={styles.note}>{t.designs.guest}</Text>}
      </View>
    </ScrollView>
  );
}

// Red 3, blue 7, black 11 and yellow 13: one tile of every colour.
const SAMPLE_TILES: readonly TileId[] = [
  tileId('red', 3),
  tileId('blue', 7),
  tileId('black', 11),
  tileId('yellow', 13),
];

/** Pishpirik: an ace, a seven, the ten of diamonds, a king, a jack and a back; then small ones. */
function CardsPreview({ theme, width }: { theme: ThemeId; width: number }) {
  const big: (CardId | undefined)[] = [39, 13 * 1 + 6, 13 + 9, 12, 13 * 2 + 10, undefined];
  const small: (CardId | undefined)[] = [1, 13 * 2 + 8, 13 * 3 + 11, 22, undefined];
  const cardW = Math.max(40, Math.min(78, Math.floor((width - 32 - 5 * 8) / 6)));
  return (
    <View style={styles.felt}>
      <View style={styles.row}>
        {big.map((id, i) => (
          <Card key={i} id={id} width={cardW} themeId={theme} />
        ))}
      </View>
      <View style={styles.row}>
        {small.map((id, i) => (
          <Card key={i} id={id} width={30} themeId={theme} />
        ))}
      </View>
    </View>
  );
}

/** Gur: one tile of every colour, a real joker, the printed joker, a gone tile and a picked one. */
function TilesPreview({ theme, width }: { theme: ThemeId; width: number }) {
  const tileW = Math.max(30, Math.min(52, Math.floor((width - 32 - 7 * 8) / 8)));
  return (
    <View style={styles.felt}>
      <View style={styles.row}>
        {SAMPLE_TILES.map((id) => (
          <Tile key={id} id={id} width={tileW} themeId={theme} />
        ))}
      </View>
      <View style={[styles.row, styles.rowLow]}>
        <Tile id={tileId('red', 9)} width={tileW} themeId={theme} wild />
        <Tile id={104} width={tileW} themeId={theme} />
        <Tile id={tileId('blue', 2)} width={tileW} themeId={theme} gone />
        <Tile id={tileId('yellow', 5)} width={tileW} themeId={theme} selected />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { alignItems: 'center', gap: 18, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  title: { fontSize: 34, fontWeight: '700', color: colors.accentLight, fontFamily: serif, textAlign: 'center' },
  games: { flexDirection: 'row', gap: 8 },
  gameButton: { paddingVertical: 9, paddingHorizontal: 22, borderRadius: 20 },
  gameOn: { ...brassButton },
  gameOff: { ...leatherButton },
  gameText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  gameTextOn: { color: colors.cardText },
  body: { gap: 20, alignItems: 'center' },
  bodyWide: { flexDirection: 'row', alignItems: 'flex-start' },
  preview: { gap: 12, alignItems: 'center' },
  previewName: { color: colors.accentLight, fontSize: 22, fontWeight: '700', fontFamily: serif },
  felt: {
    alignSelf: 'stretch',
    gap: 18,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    borderWidth: 6,
    borderColor: colors.wood,
    boxShadow: `inset 0px 0px 40px rgba(0, 0, 0, 0.5), ${shadow.lifted}`,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-end', gap: 8 },
  rowLow: { paddingTop: 6 },
  useButton: { paddingVertical: 12, paddingHorizontal: 30, borderRadius: 24 },
  useText: { color: colors.cardText, fontSize: 16, fontWeight: '900' },
  inUse: { ...leatherButton, opacity: 0.85 },
  inUseText: { color: colors.textMuted, fontSize: 16, fontWeight: '800' },
  list: { gap: 8 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    ...leatherPanel,
  },
  choiceOn: { borderColor: colors.accentLight, boxShadow: `0px 0px 0px 1px ${colors.accent}, ${shadow.plaque}` },
  choiceArt: { flexDirection: 'row', gap: 4, minWidth: 96, alignItems: 'center' },
  choiceName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', fontFamily: serif },
  choiceMark: { color: colors.accentLight, fontSize: 18, fontWeight: '900' },
  notes: { gap: 6, maxWidth: 560 },
  note: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
});

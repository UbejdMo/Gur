import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { tileId } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import { useShop } from '@/account';
import { Card } from '@/pishpirik/Card';
import { useT } from '@/i18n';
import { colors, serif } from '@/theme';
import { CoinIcon } from './Coins';
import { Framed, Picture } from './Look';
import { Tile } from './Tile';

/**
 * The shop's door on Gurik's first page, as wide as the two games together: a dark velvet
 * showcase with a few premium pieces in it (Kosovo's card back, emerald and gold tiles, a framed
 * avatar), and your coins when you are signed in.
 */
export function ShopDoor({ width, short, onPress }: { width: number; short: boolean; onPress: () => void }) {
  const t = useT();
  const { status, coins } = useShop();
  const narrow = width < 520;
  const art = narrow ? 30 : short ? 34 : 42;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.shop.door}
      accessibilityHint={t.shop.doorHint}
      onPress={onPress}
      testID="game-shop"
      style={(state) => {
        const hovered = !!(state as { hovered?: boolean }).hovered;
        return [
          styles.door,
          { width },
          {
            transform: [{ translateY: state.pressed ? 2 : hovered ? -4 : 0 }, { scale: state.pressed ? 0.99 : 1 }],
          },
        ];
      }}
    >
      <View style={[styles.inside, narrow && styles.insideNarrow, short && styles.insideShort]}>
        <View style={styles.pieces} aria-hidden>
          <Card width={art} themeId="kosovoDiamond" rotate={-10} />
          <Card id={cardId('clubs', 13)} width={art} themeId="royalGoldLuxe" rotate={6} />
          {!narrow && (
            <>
              <Tile id={tileId('red', 7)} width={Math.round(art * 0.72)} themeId="emeraldRoyal" />
              <Tile id={tileId('yellow', 13)} width={Math.round(art * 0.72)} themeId="infernoOnyx" />
            </>
          )}
          <View style={styles.framed}>
            <Framed frame="royalGoldLuxe" size={Math.round(art * 0.9)} radius={Math.round(art * 0.45)}>
              <Picture avatar="queenOfHearts" name="Q" size={Math.round(art * 0.9)} radius={Math.round(art * 0.45)} />
            </Framed>
          </View>
        </View>
        <View style={styles.words}>
          <Text style={[styles.title, narrow && styles.titleNarrow]}>{t.shop.door}</Text>
          <Text style={styles.hint} numberOfLines={2}>
            {t.shop.doorHint}
          </Text>
          {status !== 'idle' && (
            <View style={styles.coins}>
              <CoinIcon size={16} />
              <Text style={styles.coinsText}>{t.shop.coins(coins)}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  door: {
    borderRadius: 24,
    padding: 8,
    backgroundColor: '#1A1206',
    backgroundImage: 'linear-gradient(180deg, #3A2A12 0%, #1A1206 100%)',
    borderWidth: 1,
    borderColor: 'rgba(226, 190, 106, 0.6)',
    boxShadow: '0px 18px 34px rgba(0, 0, 0, 0.6), 0px 0px 24px rgba(226, 190, 106, 0.12)',
  },
  inside: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: '#14110D',
    backgroundImage:
      'radial-gradient(ellipse at 30% 40%, rgba(226, 190, 106, 0.18) 0%, rgba(0, 0, 0, 0) 60%), linear-gradient(160deg, #221A10 0%, #0E0B08 100%)',
    borderWidth: 1,
    borderColor: 'rgba(226, 190, 106, 0.25)',
  },
  insideNarrow: { gap: 10, paddingHorizontal: 12 },
  insideShort: { paddingVertical: 8 },
  pieces: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  framed: { marginLeft: 8 },
  words: { flex: 1, gap: 2 },
  title: { fontFamily: serif, fontWeight: '700', fontSize: 30, color: colors.accentLight, letterSpacing: 0.5 },
  titleNarrow: { fontSize: 24 },
  hint: { color: colors.textMuted, fontSize: 13 },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  coinsText: { color: colors.accentLight, fontWeight: '800', fontSize: 14 },
});

import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import logo from '../../assets/logo.png';
import { useAccount } from '@/account';
import { GameDoor } from '@/components/GameDoor';
import { RankingsButton } from '@/components/RankingsButton';
import { ShopDoor } from '@/components/ShopDoor';
import { PageLink } from '@/components/PageLink';
import { TopBar } from '@/components/TopBar';
import { inPhoneBrowser, useFullscreen } from '@/hooks/useFullscreen';
import { usePT } from '@/pishpirik/strings';
import { colors, serif } from '@/theme';
import { useT } from '@/i18n';

/**
 * Gurik's first page: the two games side by side, Pishpirik on the left and Gur on the right,
 * each drawn in its own look with its rankings under it, and the shop under them, as wide as both. Your account, friends and messages are at the top right, the same
 * for both games.
 */
export default function Gurik() {
  const t = useT();
  const pt = usePT();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const fullscreen = useFullscreen();
  const [cramped] = useState(inPhoneBrowser);
  // Rankings only where there are accounts to rank.
  const { available } = useAccount();

  // Always side by side, as wide as fits: up to 340 each on a big screen, half the width on a phone.
  const short = screen.height < 520;
  const narrow = screen.width < 420;
  const gap = screen.width < 420 ? 12 : 28;
  const room = Math.min(screen.width, 900) - insets.left - insets.right - (screen.width < 420 ? 24 : 40);
  const width = Math.floor(Math.min(short ? 270 : 340, (room - gap) / 2));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        short && styles.contentShort,
        {
          paddingTop: 12 + insets.top,
          paddingBottom: 24 + insets.bottom,
          paddingLeft: (screen.width < 420 ? 12 : 20) + insets.left,
          paddingRight: (screen.width < 420 ? 12 : 20) + insets.right,
        },
      ]}
    >
      <TopBar />

      <View style={[styles.hero, short && styles.heroShort]}>
        <Image
          source={logo}
          style={[styles.logo, short ? styles.logoShort : narrow && styles.logoNarrow]}
          accessibilityIgnoresInvertColors
          aria-hidden
          testID="gurik-logo"
        />
        <View style={styles.name}>
          <Text
            style={[styles.title, short ? styles.titleShort : narrow && styles.titleNarrow]}
            accessibilityRole="header"
          >
            Gurik
          </Text>
          <Text style={styles.subtitle}>{t.chooser.tagline}</Text>
        </View>
      </View>

      <View style={[styles.doors, { gap }]} accessibilityLabel={t.chooser.pick} role="group">
        <View style={[styles.column, short && styles.columnShort]}>
          <GameDoor
            game="pishpirik"
            title={pt.title}
            hint={t.chooser.pishpirikHint}
            play={t.chooser.play}
            width={width}
            short={short}
            onPress={() => router.push('/pishpirik')}
          />
          {available && (
            <RankingsButton
              name={pt.title}
              width={width}
              short={short}
              onPress={() => router.push('/rankings?game=pishpirik')}
            />
          )}
        </View>
        <View style={[styles.column, short && styles.columnShort]}>
          <GameDoor
            game="gur"
            title="Gur"
            hint={t.chooser.gurHint}
            play={t.chooser.play}
            width={width}
            short={short}
            onPress={() => router.push('/gur')}
          />
          {available && (
            <RankingsButton name="Gur" width={width} short={short} onPress={() => router.push('/rankings?game=gur')} />
          )}
        </View>
      </View>
      <ShopDoor width={2 * width + gap} short={short} onPress={() => router.push('/shop')} />

      {cramped && !fullscreen.active && (
        <Text style={styles.note} testID="install-tip">
          {fullscreen.supported ? t.home.tipFullscreen : t.home.tipInstall}
        </Text>
      )}

      <View style={styles.footer}>
        <Text style={styles.about}>{t.chooser.about}</Text>
        <View style={styles.links}>
          <PageLink page="privacy.html">{t.home.privacy}</PageLink>
          <Text style={styles.about}>·</Text>
          <PageLink page="terms.html">{t.home.terms}</PageLink>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.backdrop,
    // A lamp over the middle: warm on the cards' side, green on the stones' side.
    backgroundImage:
      'radial-gradient(ellipse at 25% 35%, rgba(255, 190, 120, 0.12) 0%, rgba(0, 0, 0, 0) 55%), radial-gradient(ellipse at 75% 35%, rgba(60, 160, 100, 0.16) 0%, rgba(0, 0, 0, 0) 55%)',
  },
  content: { flexGrow: 1, alignItems: 'center', gap: 28, width: '100%', maxWidth: 960, alignSelf: 'center' },
  contentShort: { gap: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  logo: { width: 96, height: 96, borderRadius: 22 },
  logoNarrow: { width: 72, height: 72, borderRadius: 16 },
  logoShort: { width: 52, height: 52, borderRadius: 12 },
  name: { gap: 2 },
  heroShort: { marginTop: -44 },
  title: {
    fontSize: 72,
    fontWeight: '700',
    fontFamily: serif,
    color: colors.accentLight,
    letterSpacing: 2,
    textShadowColor: 'rgba(255, 200, 110, 0.45)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  titleShort: { fontSize: 42 },
  titleNarrow: { fontSize: 54 },
  subtitle: { fontSize: 16, color: colors.textMuted, fontStyle: 'italic', fontFamily: serif },
  doors: { flexDirection: 'row', justifyContent: 'center', alignItems: 'stretch', paddingVertical: 8 },
  // A door with its rankings under it.
  column: { gap: 10 },
  columnShort: { gap: 6 },
  note: { fontSize: 13, color: colors.textMuted, textAlign: 'center', maxWidth: 340 },
  footer: { alignItems: 'center', gap: 6, marginTop: 'auto', maxWidth: 380 },
  about: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  links: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});

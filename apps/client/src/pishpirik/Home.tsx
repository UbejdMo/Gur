import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CardId } from '@gur/pishpirik';
import { PlayCard } from '@/components/PlayCard';
import { TopBar } from '@/components/TopBar';
import { pishpirikOnline } from '@/online/connection';
import { Card } from './Card';
import { brassButton, ink, leatherButton, material, serif } from './look';
import { useT } from '@/i18n';
import { usePT } from './strings';

/**
 * Pishpirik's first screen, laid out like Gur's: Gurik's top bar, the name, and three ways to play,
 * each a little card table of its own: against bots, with friends (a table and its code), and
 * online (a table with whoever is looking). A seat you still hold somewhere (the page was closed
 * or reloaded) is offered first, to go straight back to it.
 */
export function PishpirikHome({
  onBots,
  onFriends,
  onOnline,
  onBack,
  onRejoin,
  onDesigns,
}: {
  onBots: () => void;
  onFriends: () => void;
  onOnline: () => void;
  onBack: () => void;
  onRejoin: () => void;
  /** The card designs, to look at and choose. */
  onDesigns: () => void;
}) {
  const pt = usePT();
  const t = useT();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [saved] = useState(() => pishpirikOnline.hasSavedSession());

  // As on Gur's first screen: three in a row where they fit, two and one on an upright phone.
  const room = Math.min(screen.width, 960) - insets.left - insets.right - 40;
  const perRow = room >= 3 * 170 + 2 * GAP ? 3 : room >= 320 ? 2 : 1;
  const short = screen.height < 520;
  const cardWidth = Math.floor(
    perRow === 1 ? Math.min(300, room) : Math.min(short ? 200 : 250, (room - GAP * (perRow - 1)) / perRow),
  );
  const art = (ids: readonly (CardId | undefined)[]) => (
    <Fan ids={ids} width={Math.round(Math.min(44, cardWidth * 0.19))} />
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        short && styles.contentShort,
        {
          paddingTop: 12 + insets.top,
          paddingBottom: 24 + insets.bottom,
          paddingLeft: 20 + insets.left,
          paddingRight: 20 + insets.right,
        },
      ]}
    >
      <TopBar onBack={onBack} />

      <View style={[styles.hero, short && styles.heroShort]}>
        <Text style={[styles.title, short && styles.titleShort]} accessibilityRole="header">
          {pt.title}
        </Text>
        <Text style={styles.subtitle}>{pt.tagline}</Text>
      </View>

      {saved && (
        <Pressable
          style={({ pressed }) => [styles.rejoin, brassButton, pressed && styles.pressed]}
          onPress={onRejoin}
          accessibilityRole="button"
          testID="pp-rejoin"
        >
          <Text style={styles.rejoinText}>{pt.goBack}</Text>
        </Pressable>
      )}

      <View style={[styles.cards, perRow === 1 && styles.cardsStacked, perRow === 2 && styles.cardsTwo]}>
        <PlayCard
          title={pt.playBots}
          subtitle={pt.playBotsHint}
          art={art(BOT_CARDS)}
          width={cardWidth}
          onPress={onBots}
          testID="play-bots"
        />
        <PlayCard
          title={pt.playFriends}
          subtitle={pt.playFriendsHint}
          art={art(FRIEND_CARDS)}
          width={cardWidth}
          onPress={onFriends}
          testID="play-friends"
        />
        <PlayCard
          title={pt.playOnline}
          subtitle={pt.playOnlineHint}
          art={art(ONLINE_CARDS)}
          width={cardWidth}
          onPress={onOnline}
          testID="play-online"
        />
      </View>

      <Pressable
        style={({ pressed }) => [styles.designs, leatherButton, pressed && styles.pressed]}
        onPress={onDesigns}
        accessibilityRole="button"
        testID="open-designs"
      >
        <Text style={styles.designsText}>{t.designs.cards}</Text>
      </Pressable>
    </ScrollView>
  );
}

const GAP = 28;
// Against bots: two jacks and a card face down. With friends: a pair of tens. Online: the aces.
const BOT_CARDS = [10, undefined, 49] as const;
const FRIEND_CARDS = [9, 22, 35] as const;
const ONLINE_CARDS = [0, 13, 39] as const;

/** Three cards fanned out like a hand, the middle one raised. Only a picture. */
function Fan({ ids, width }: { ids: readonly (CardId | undefined)[]; width: number }) {
  return (
    <View style={styles.fan} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ids.map((id, i) => (
        <View
          key={i}
          style={{
            marginHorizontal: -width * 0.1,
            transform: [{ translateY: i === 1 ? -6 : 4 }],
            zIndex: i === 1 ? 1 : 0,
          }}
        >
          <Card id={id} width={width} rotate={(i - 1) * 14} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: material.room, backgroundImage: material.roomLight },
  content: { flexGrow: 1, alignItems: 'center', gap: 28, width: '100%', maxWidth: 960, alignSelf: 'center' },
  contentShort: { gap: 14 },
  hero: { alignItems: 'center', gap: 4, marginTop: 8 },
  heroShort: { marginTop: -44 },
  title: {
    fontSize: 64,
    fontWeight: '700',
    fontFamily: serif,
    color: ink.brassLight,
    letterSpacing: 1,
    textShadowColor: 'rgba(255, 200, 110, 0.45)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  titleShort: { fontSize: 42 },
  subtitle: { fontSize: 16, color: ink.ivoryMuted, fontStyle: 'italic', fontFamily: serif, textAlign: 'center' },
  rejoin: { paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24 },
  rejoinText: { color: '#2A1A08', fontSize: 16, fontWeight: '900' },
  pressed: { opacity: 0.85 },
  cards: { flexDirection: 'row', gap: GAP, justifyContent: 'center', alignItems: 'flex-start', paddingVertical: 8 },
  cardsTwo: { flexWrap: 'wrap', rowGap: 18 },
  cardsStacked: { flexDirection: 'column', alignItems: 'center' },
  fan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  designs: { paddingVertical: 9, paddingHorizontal: 20, borderRadius: 20 },
  designsText: { color: ink.ivory, fontSize: 15, fontWeight: '800' },
});

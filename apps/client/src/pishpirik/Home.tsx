import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CardId } from '@gur/pishpirik';
import { GoneNotice } from '@/components/GoneNotice';
import { GuidedOffer } from '@/components/GuidedOffer';
import { PlayCard } from '@/components/PlayCard';
import { TopBar } from '@/components/TopBar';
import { guidedDone, useOfferGuided } from '@/hooks/guided';
import { useT } from '@/i18n';
import { pishpirikOnline } from '@/online/connection';
import { useHeldSeat } from '@/online/heldSeat';
import { Card } from './Card';
import { brassButton, ink, material, serif } from './look';
import { useRulebookText } from './rulebookText';
import { usePT } from './strings';

/**
 * Pishpirik's first screen, laid out like Gur's: Gurik's top bar, the name, and three ways to play,
 * each a little card table of its own: against bots, with friends (a table and its code), and
 * online (a table with whoever is looking). A seat you still hold somewhere (the page was closed
 * or reloaded) is offered first, to go straight back to it. Below them, a box opens the short
 * rulebook.
 */
export function PishpirikHome({
  onBots,
  onFriends,
  onOnline,
  onBack,
  onRejoin,
  onRules,
  onLearn,
}: {
  onBots: () => void;
  onFriends: () => void;
  onOnline: () => void;
  onBack: () => void;
  onRejoin: () => void;
  onRules: () => void;
  /** The guided first game, offered above the three ways to play until it is played or skipped. */
  onLearn?: () => void;
}) {
  const t = useT();
  const pt = usePT();
  const guided = useOfferGuided('pishpirik');
  const rules = useRulebookText();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const seat = useHeldSeat(pishpirikOnline);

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

      <GoneNotice line={pishpirikOnline} />

      {seat.held && (
        <Pressable
          style={({ pressed }) => [styles.rejoin, brassButton, pressed && styles.pressed]}
          onPress={onRejoin}
          accessibilityRole="button"
          accessibilityLabel={seat.seconds === null ? pt.goBack : pt.goBackLeft(seat.seconds)}
          testID="pp-rejoin"
        >
          <Text style={styles.rejoinText}>{seat.seconds === null ? pt.goBack : pt.goBackIn(seat.seconds)}</Text>
        </Pressable>
      )}

      {guided && onLearn && (
        <GuidedOffer
          title={t.guided.offerTitle(pt.title)}
          text={t.guided.offerText}
          onStart={onLearn}
          onSkip={() => guidedDone('pishpirik')}
        />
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
        style={({ pressed }) => [styles.rules, pressed && styles.pressed]}
        onPress={onRules}
        accessibilityRole="button"
        accessibilityLabel={`${rules.boxTitle}. ${rules.boxHint}`}
        testID="pp-rules"
      >
        <Svg width={30} height={30} viewBox="0 0 24 24" aria-hidden>
          <Path
            d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5zM20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5-.7 1.5-1.5z"
            fill="none"
            stroke={ink.brassLight}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </Svg>
        <View style={styles.rulesWords}>
          <Text style={styles.rulesTitle}>{rules.boxTitle}</Text>
          <Text style={styles.rulesHint}>{rules.boxHint}</Text>
        </View>
        <Text style={styles.rulesGo} aria-hidden>
          ›
        </Text>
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
  rules: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    width: '100%',
    maxWidth: 560,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#1E1712',
    backgroundImage: material.panel,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
  },
  rulesWords: { flex: 1, gap: 2 },
  rulesTitle: { color: ink.brassLight, fontFamily: serif, fontSize: 19, fontWeight: '700' },
  rulesHint: { color: ink.ivoryMuted, fontSize: 14 },
  rulesGo: { color: ink.brassLight, fontSize: 28, fontWeight: '300' },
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
  // Digits of one width, so the countdown does not make the button wobble.
  rejoinText: { color: '#2A1A08', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.85 },
  cards: { flexDirection: 'row', gap: GAP, justifyContent: 'center', alignItems: 'flex-start', paddingVertical: 8 },
  cardsTwo: { flexWrap: 'wrap', rowGap: 18 },
  cardsStacked: { flexDirection: 'column', alignItems: 'center' },
  fan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});

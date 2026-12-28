import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tileId } from '@gur/engine';
import { useAccount } from '@/account';
import { BotsSetup } from '@/components/BotsSetup';
import { GoneNotice } from '@/components/GoneNotice';
import { GuidedOffer } from '@/components/GuidedOffer';
import { OnlineSetup } from '@/components/OnlineSetup';
import { PageLink } from '@/components/PageLink';
import { PlayCard } from '@/components/PlayCard';
import { RulebookBox } from '@/components/RulebookBox';
import { Popover } from '@/components/Popover';
import { TopBar } from '@/components/TopBar';
import { loadBotSettings, playAddress, saveBotSettings } from '@/game/botSettings';
import { guidedDone, useOfferGuided } from '@/hooks/guided';
import { inPhoneBrowser, useFullscreen } from '@/hooks/useFullscreen';
import { online } from '@/online/connection';
import { useHeldSeat } from '@/online/heldSeat';
import { loadOnlineChoice, saveOnlineChoice } from '@/online/onlineSettings';
import { brassButton, colors, room, serif } from '@/theme';
import { useT } from '@/i18n';

// Bots play a run with the joker in it; friends sit together like a set of one number.
const BOT_TILES = [tileId('blue', 9), 104, tileId('blue', 11)] as const;
const FRIEND_TILES = [tileId('red', 7), tileId('yellow', 7), tileId('black', 7)] as const;
// Strangers from everywhere: one of each colour, a pair and a stranger.
const ONLINE_TILES = [tileId('yellow', 1), tileId('blue', 1), tileId('red', 13)] as const;

/**
 * Gur's first screen (reached from the games on Gurik's first page): the name of the game and three big stones: playing against bots, with
 * friends, and online with other players. Your profile, friends and messages are at the top right.
 */
export default function GurHome() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const fullscreen = useFullscreen();
  // In a phone's browser the address bar takes room the table needs: say how to get rid of it.
  const [cramped] = useState(inPhoneBrowser);
  const [botsOpen, setBotsOpen] = useState(false);
  const [botSettings] = useState(loadBotSettings);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineChoice] = useState(loadOnlineChoice);
  const { profile } = useAccount();
  // The guided first game, offered until it is played or skipped (never to someone who has played here).
  const guided = useOfferGuided('gur');
  const seat = useHeldSeat(online);

  // Three in a row where they fit; two and one below on an upright phone; one under the other
  // on a very narrow screen.
  const room = Math.min(screen.width, 960) - insets.left - insets.right - 40;
  const perRow = room >= 3 * 170 + 2 * GAP ? 3 : room >= 320 ? 2 : 1;
  // A phone held sideways is short: a smaller title and smaller stones, so all fit without scrolling.
  const short = screen.height < 520;
  const cardWidth = Math.floor(
    perRow === 1 ? Math.min(300, room) : Math.min(short ? 200 : 250, (room - GAP * (perRow - 1)) / perRow),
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
      <TopBar onBack={() => router.replace('/')} />

      <View style={[styles.hero, short && styles.heroShort]}>
        <Text style={[styles.title, short && styles.titleShort]} accessibilityRole="header">
          Gur
        </Text>
        <Text style={styles.subtitle}>{t.home.tagline}</Text>
      </View>

      <GoneNotice line={online} />

      {/* As in Pishpirik: a seat still held at a table is offered, never forced on anyone. */}
      {seat.held && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={seat.seconds === null ? t.friendsScreen.goBack : t.friendsScreen.goBackLeft(seat.seconds)}
          onPress={() => router.push('/lobby')}
          style={({ pressed }) => [styles.rejoin, pressed && styles.pressed]}
          testID="rejoin"
        >
          <Text style={styles.rejoinText}>
            {seat.seconds === null ? t.friendsScreen.goBack : t.friendsScreen.goBackIn(seat.seconds)}
          </Text>
        </Pressable>
      )}

      {guided && (
        <GuidedOffer
          title={t.guided.offerTitle('Gur')}
          text={t.guided.offerText}
          onStart={() => router.push('/gur-learn')}
          onSkip={() => guidedDone('gur')}
        />
      )}

      <View style={[styles.cards, perRow === 1 && styles.cardsStacked, perRow === 2 && styles.cardsTwo]}>
        <PlayCard
          title={t.home.bots}
          subtitle={t.home.botsHint}
          tiles={BOT_TILES}
          width={cardWidth}
          onPress={() => setBotsOpen(true)}
        />
        <PlayCard
          title={t.home.friends}
          subtitle={t.home.friendsHint}
          tiles={FRIEND_TILES}
          width={cardWidth}
          onPress={() => router.push('/friends')}
        />
        <PlayCard
          title={t.home.online}
          subtitle={t.home.onlineHint}
          tiles={ONLINE_TILES}
          width={cardWidth}
          onPress={() => setOnlineOpen(true)}
        />
      </View>

      <RulebookBox title={t.rulebook.boxTitle} hint={t.rulebook.boxHint} onPress={() => router.push('/gur-rules')} />

      {cramped && !fullscreen.active && (
        <Text style={styles.note} testID="install-tip">
          {fullscreen.supported ? t.home.tipFullscreen : t.home.tipInstall}
        </Text>
      )}

      <View style={styles.footer}>
        <Text style={styles.about}>{t.home.about}</Text>
        <View style={styles.links}>
          <PageLink page="privacy.html">{t.home.privacy}</PageLink>
          <Text style={styles.about}>·</Text>
          <PageLink page="terms.html">{t.home.terms}</PageLink>
        </View>
      </View>

      <Popover title={t.home.bots} place="centre" open={botsOpen} onClose={() => setBotsOpen(false)}>
        <BotsSetup
          initial={botSettings}
          onStart={(settings) => {
            saveBotSettings(settings);
            setBotsOpen(false);
            router.push(playAddress(settings));
          }}
        />
      </Popover>

      <Popover title={t.home.online} place="centre" open={onlineOpen} onClose={() => setOnlineOpen(false)}>
        <OnlineSetup
          username={profile?.username ?? null}
          initialName={online.savedName()}
          initial={onlineChoice}
          onFind={async (name, choice) => {
            saveOnlineChoice(choice);
            const answer = await online.find(name, choice.aceHigh, choice.rounds);
            if (answer.ok) {
              setOnlineOpen(false);
              router.push('/lobby');
            }
            return answer;
          }}
          onGone={() => online.giveUp()}
        />
      </Popover>
    </ScrollView>
  );
}

const GAP = 28;

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { flexGrow: 1, alignItems: 'center', gap: 28, width: '100%', maxWidth: 960, alignSelf: 'center' },
  contentShort: { gap: 14 },
  hero: { alignItems: 'center', gap: 4, marginTop: 8 },
  heroShort: { marginTop: -44 },
  titleShort: { fontSize: 46 },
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
  subtitle: { fontSize: 16, color: colors.textMuted, fontStyle: 'italic', fontFamily: serif },
  cards: { flexDirection: 'row', gap: GAP, justifyContent: 'center', alignItems: 'flex-start', paddingVertical: 8 },
  cardsTwo: { flexWrap: 'wrap', rowGap: 18 },
  cardsStacked: { flexDirection: 'column', alignItems: 'center' },
  note: { fontSize: 13, color: colors.textMuted, textAlign: 'center', maxWidth: 340 },
  rejoin: { ...brassButton, paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24 },
  // Digits of one width, so the countdown does not make the button wobble.
  rejoinText: { color: '#2A1A08', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.85 },
  footer: { alignItems: 'center', gap: 6, marginTop: 'auto', maxWidth: 360 },
  about: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  links: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});

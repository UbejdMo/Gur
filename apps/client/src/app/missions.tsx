import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { account, shop, useAccount, useShop } from '@/account';
import { DAILY_COINS } from '@/account/shop';
import type { Mission } from '@/account/shop';
import { CoinIcon } from '@/components/Coins';
import { TopBar } from '@/components/TopBar';
import { tellReward } from '@/online/rewardNews';
import { brassButton, colors, leatherButton, leatherPanel, room, serif } from '@/theme';
import { useT } from '@/i18n';

/** Where Google sends you back after signing in: this page (as the top bar does). */
function returnAddress(): string {
  if (typeof window === 'undefined' || !window.location) return '';
  return window.location.origin + window.location.pathname;
}

/** Whole hours until the next UTC day, when the missions change (at least 1). */
function hoursToNewMissions(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 3_600_000));
}

/**
 * The missions, opened by a tap on your coins in the top bar: today's daily bonus, today's three
 * missions (the database counts them from the games it recorded), watching an ad for coins (not
 * yet), and the way to the shop. Coins claimed here show in the reward toast like a game's.
 */
export default function Missions() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { status, available } = useAccount();
  const mine = useShop();
  const [busy, setBusy] = useState<string | null>(null);
  const signedIn = status === 'signedIn';

  // Fresh numbers each time the page opens: a game just played may have moved a mission on.
  useEffect(() => {
    if (signedIn) void shop.refresh();
  }, [signedIn]);

  const take = async (what: string, claim: () => Promise<number>) => {
    if (busy) return;
    setBusy(what);
    try {
      const coins = await claim();
      tellReward({ game: 'gur', coins, title: null, achievements: [] });
    } finally {
      setBusy(null);
    }
  };

  let body;
  if (!signedIn) {
    body = (
      <View style={styles.note}>
        <Text style={styles.noteText}>{t.missions.signIn}</Text>
        {available && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void account.signIn(returnAddress())}
            style={({ pressed }) => [styles.brass, pressed && styles.pressed]}
          >
            <Text style={styles.brassText}>{t.topBar.signIn}</Text>
          </Pressable>
        )}
      </View>
    );
  } else if (mine.status !== 'ready') {
    body =
      mine.status === 'failed' ? (
        <View style={styles.note}>
          <Text style={styles.noteText}>{t.missions.failed}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void shop.refresh()}
            style={({ pressed }) => [styles.leather, pressed && styles.pressed]}
          >
            <Text style={styles.leatherText}>{t.missions.retry}</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.quiet}>{t.missions.loading}</Text>
      );
  } else {
    // Today's bonus: waiting (its day and coins) or taken (then the streak's day is today's).
    const waiting = mine.dailyWaiting && mine.dailyNext > 0;
    const today = waiting ? mine.dailyDay : Math.max(1, mine.dailyStreak);
    const tomorrow = DAILY_COINS[(waiting ? 0 : today) % 7]!;
    body = (
      <>
        <View style={styles.card} testID="daily-bonus">
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{t.missions.dailyTitle}</Text>
            <Text style={styles.cardSide}>{t.missions.dailyDay(today)}</Text>
          </View>
          <View style={styles.days} aria-hidden>
            {DAILY_COINS.map((coins, i) => {
              const day = i + 1;
              const done = day < today || (day === today && !waiting);
              const now = day === today && waiting;
              return (
                <View key={day} style={styles.day}>
                  <View style={[styles.pip, done && styles.pipDone, now && styles.pipNow]}>
                    <Text style={[styles.pipText, (done || now) && styles.pipTextOn]}>{done ? '✓' : day}</Text>
                  </View>
                  <Text style={[styles.dayCoins, now && styles.dayCoinsNow]}>+{coins}</Text>
                </View>
              );
            })}
          </View>
          {waiting ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.missions.claimLabel(t.missions.dailyTitle, mine.dailyNext)}
              onPress={() => void take('daily', () => shop.claimDaily())}
              style={({ pressed }) => [styles.claim, busy === 'daily' && styles.dim, pressed && styles.pressed]}
            >
              <CoinIcon size={18} />
              <Text style={styles.brassText}>{t.missions.claim(mine.dailyNext)}</Text>
            </Pressable>
          ) : (
            <Text style={styles.done}>
              ✓ {t.missions.claimed} · {t.missions.tomorrow(tomorrow)}
            </Text>
          )}
          <Text style={styles.hint}>{t.missions.dailyHint}</Text>
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{t.missions.todayTitle}</Text>
          <Text style={styles.cardSide}>{t.missions.newIn(hoursToNewMissions())}</Text>
        </View>
        {(mine.missions ?? []).map((m) => (
          <MissionCard
            key={m.id}
            mission={m}
            busy={busy === m.id}
            onClaim={() => void take(m.id, () => shop.claimMission(m.id))}
          />
        ))}

        <View style={[styles.card, styles.quietCard]} testID="ads">
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{t.missions.adsTitle}</Text>
            <View style={styles.soon}>
              <Text style={styles.leatherText}>{t.missions.soon}</Text>
            </View>
          </View>
          <Text style={styles.hint}>{t.missions.adsText}</Text>
        </View>
      </>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: 12 + insets.top,
          paddingBottom: 28 + insets.bottom,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
      ]}
    >
      <TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {t.missions.title}
        </Text>
        {signedIn && mine.status === 'ready' && (
          <View style={styles.balance} testID="missions-coins">
            <CoinIcon size={22} />
            <Text style={styles.balanceText}>{t.shop.coins(mine.coins)}</Text>
          </View>
        )}
      </View>
      {body}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/shop')}
        style={({ pressed }) => [styles.leather, styles.shop, pressed && styles.pressed]}
      >
        <Text style={styles.leatherText}>{t.missions.shop} ›</Text>
      </Pressable>
    </ScrollView>
  );
}

/** One of today's missions: what it asks, how far you are, its coins, and Claim once it is done. */
function MissionCard({ mission: m, busy, onClaim }: { mission: Mission; busy: boolean; onClaim: () => void }) {
  const t = useT();
  const name = t.missions.name(m.id);
  const done = m.progress >= m.goal;
  return (
    <View style={[styles.card, m.claimed && styles.cardClaimed]} testID={`mission-${m.id}`}>
      <View style={styles.cardHead}>
        <Text style={styles.missionName}>{name}</Text>
        <View style={styles.reward}>
          <CoinIcon size={16} />
          <Text style={styles.rewardText}>+{m.reward}</Text>
        </View>
      </View>
      <View style={styles.bar} aria-hidden>
        <View style={[styles.barFill, { width: `${Math.round((100 * Math.min(m.progress, m.goal)) / m.goal)}%` }]} />
      </View>
      <View style={styles.cardHead}>
        <Text style={styles.count}>{t.missions.progress(Math.min(m.progress, m.goal), m.goal)}</Text>
        {m.claimed ? (
          <Text style={styles.done}>✓ {t.missions.claimed}</Text>
        ) : done ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.missions.claimLabel(name, m.reward)}
            onPress={onClaim}
            style={({ pressed }) => [styles.claimSmall, busy && styles.dim, pressed && styles.pressed]}
          >
            <Text style={styles.brassText}>{t.missions.claim(m.reward)}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { alignItems: 'center', gap: 12, width: '100%', maxWidth: 600, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'center' },
  title: { fontSize: 34, fontWeight: '700', color: colors.accentLight, fontFamily: serif },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    ...leatherButton,
  },
  balanceText: { color: colors.accentLight, fontWeight: '800', fontSize: 16 },
  card: { ...leatherPanel, alignSelf: 'stretch', padding: 14, borderRadius: 16, gap: 10 },
  cardClaimed: { opacity: 0.75 },
  quietCard: { opacity: 0.9 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardTitle: { color: colors.accentLight, fontSize: 19, fontWeight: '700', fontFamily: serif },
  cardSide: { color: colors.textMuted, fontSize: 13 },
  sectionHead: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
  },
  sectionTitle: { color: colors.accentLight, fontSize: 21, fontWeight: '700', fontFamily: serif },
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  day: { alignItems: 'center', gap: 4, flex: 1 },
  pip: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.panelEdge,
  },
  pipDone: { ...brassButton, borderWidth: 0 },
  pipNow: { borderColor: colors.accent, borderWidth: 2.5, backgroundColor: 'rgba(226, 190, 106, 0.18)' },
  pipText: { color: colors.textMuted, fontSize: 13, fontWeight: '800' },
  pipTextOn: { color: colors.text },
  dayCoins: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  dayCoinsNow: { color: colors.accentLight },
  claim: {
    ...brassButton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 14,
  },
  claimSmall: { ...brassButton, paddingVertical: 7, paddingHorizontal: 16, borderRadius: 12 },
  done: { color: colors.meld, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  missionName: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rewardText: { color: colors.accentLight, fontSize: 15, fontWeight: '800' },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(0, 0, 0, 0.35)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, ...brassButton, borderWidth: 0 },
  count: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  soon: { ...leatherButton, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 12 },
  quiet: { color: colors.textMuted, fontSize: 14, textAlign: 'center', maxWidth: 420, lineHeight: 20 },
  note: { ...leatherPanel, padding: 14, borderRadius: 14, gap: 10, alignItems: 'center', maxWidth: 460 },
  noteText: { color: colors.text, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  brass: { ...brassButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  brassText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  leather: { ...leatherButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  leatherText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  shop: { marginTop: 8 },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
});

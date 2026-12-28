import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { SeatLook } from '@gur/server/protocol';
import { Text } from '@/components/Text';
import { friends, shop, useAccount, useFriends, useShop } from '@/account';
import type { GameStats, PlayerCard } from '@/account/shop';
import { useT } from '@/i18n';
import { useBusy } from '@/hooks/useBusy';
import { brassButton, colors, leatherButton, leatherPanel, serif, shadow } from '@/theme';
import { Avatar } from './Avatar';
import { FreshCover } from './FreshCover';
import { useBackCloses } from '@/hooks/backCloses';
import { useInsetPadding } from '@/hooks/insets';
import { TitleLine } from './Look';

/**
 * A player's titles, stats and achievements, per game: in your profile, and on the card that
 * opens when you tap a player at a table (their stats in the game being played).
 */
export type StatsGame = 'gur' | 'pishpirik';

/** The titles, by games won (the database's ladder, 0009_shop.sql). */
export const TITLE_LADDER: readonly { title: string; gur: number; pishpirik: number }[] = [
  { title: 'beginner', gur: 0, pishpirik: 0 },
  { title: 'amateur', gur: 10, pishpirik: 7 },
  { title: 'skilled', gur: 30, pishpirik: 20 },
  { title: 'pro', gur: 75, pishpirik: 50 },
  { title: 'expert', gur: 150, pishpirik: 100 },
  { title: 'master', gur: 300, pishpirik: 200 },
  { title: 'legend', gur: 600, pishpirik: 400 },
];

export const ACHIEVEMENTS: Record<StatsGame, readonly string[]> = {
  gur: [
    'gur:firstClose',
    'gur:double',
    'gur:sevenPairs',
    'gur:mosaic',
    'gur:indicator',
    'gur:streak5',
    'gur:doubles25',
    'gur:regular',
    'gur:veteran',
    'gur:pillar',
  ],
  pishpirik: [
    'pishpirik:first',
    'pishpirik:jack',
    'pishpirik:five',
    'pishpirik:streak5',
    'pishpirik:regular',
    'pishpirik:veteran',
    'pishpirik:pillar',
  ],
};

/** The next title and how many wins it still needs; null at the top. */
export function nextTitle(game: StatsGame, won: number): { title: string; wins: number } | null {
  const next = TITLE_LADDER.find((step) => step[game] > won);
  return next ? { title: next.title, wins: next[game] - won } : null;
}

/** One game's numbers, as small tiles. */
export function StatsBlock({ game, stats }: { game: StatsGame; stats: GameStats }) {
  const t = useT();
  const c = (key: string) => stats.counts[key] ?? 0;
  const rate = stats.played > 0 ? `${Math.round((100 * stats.won) / stats.played)}%` : '–';
  const rows: [string, string | number][] =
    game === 'gur'
      ? [
          [t.stats.played, stats.played],
          [t.stats.won, stats.won],
          [t.stats.winRate, rate],
          [t.stats.closes, c('closes')],
          [t.stats.doubles, c('doubles')],
          [t.stats.sevenPairs, c('sevenPairs')],
          [t.stats.mosaics, c('mosaics')],
          [t.stats.bestStreak, stats.bestStreak],
        ]
      : [
          [t.stats.played, stats.played],
          [t.stats.won, stats.won],
          [t.stats.winRate, rate],
          [t.stats.pishpiriks, c('pishpiriks')],
          [t.stats.jackPishpiriks, c('jackPishpiriks')],
          [t.stats.bestInGame, c('bestInGame')],
          [t.stats.majorities, c('majorities')],
          [t.stats.bestStreak, stats.bestStreak],
        ];
  return (
    <View style={styles.grid} testID={`stats-${game}`}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
          <Text style={styles.value}>{value}</Text>
          <Text style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

/** The title in a game, and the wins to the next one. */
export function TitleProgress({ game, stats }: { game: StatsGame; stats: GameStats }) {
  const t = useT();
  const next = nextTitle(game, stats.won);
  return (
    <View style={styles.titleRow}>
      <Text style={styles.title} testID={`title-${game}`}>
        {t.titles.name(stats.title)}
      </Text>
      <Text style={styles.next}>{next ? t.titles.next(t.titles.name(next.title), next.wins) : t.titles.top}</Text>
    </View>
  );
}

/** A game's achievements: the ones reached lit, the others dim. */
export function Achievements({ game, earned }: { game: StatsGame; earned: readonly string[] }) {
  const t = useT();
  const all = ACHIEVEMENTS[game];
  const got = all.filter((a) => earned.includes(a)).length;
  return (
    <View style={styles.achievements}>
      <Text style={styles.heading}>
        {t.stats.achievements} · {t.achievements.count(got, all.length)}
      </Text>
      <View style={styles.badges}>
        {all.map((id) => {
          const on = earned.includes(id);
          const hint = t.achievements.hint(id);
          return (
            <View
              key={id}
              style={[styles.badge, on ? styles.badgeOn : styles.badgeOff]}
              testID={on ? `achievement-${id}` : undefined}
              accessible
              accessibilityLabel={`${t.achievements.name(id)}${hint ? ` (${hint})` : ''}`}
              accessibilityState={{ checked: on }}
            >
              <Text style={[styles.badgeText, on && styles.badgeTextOn]}>
                {on ? '★ ' : ''}
                {t.achievements.name(id)}
                {hint ? ` · ${hint}` : ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * You and another signed-in player: friends already, a request sent, theirs to accept, or none yet
 * (then you can ask). Nothing while you are signed out, for yourself, or for a guest or a bot.
 */
function useFriendship(publicId: string | null, you: boolean) {
  const { status } = useAccount();
  const list = useFriends();
  const { busy: under, run } = useBusy();
  const busy = under !== null;
  const [note, setNote] = useState<{ id: string; text: string; sent: boolean } | null>(null);
  const said = note?.id === publicId ? note : null;
  if (status !== 'signedIn' || !publicId || you) return { state: null, action: null, note: null } as const;
  const person = list.people.find((p) => p.publicId === publicId);
  // Until the list is here, it is not known whether you are friends already.
  const known = person !== undefined || list.status === 'ready' || list.status === 'failed';
  const state = person?.state ?? null;
  const action = !known || said?.sent || state === 'friend' || state === 'outgoing' ? null : (state ?? 'add');
  const act = () =>
    run('ask', async () => {
      if (action === 'incoming' && person) {
        const failed = await friends.accept(person.id);
        setNote(failed ? { id: publicId, text: failed, sent: false } : null);
      } else {
        const answer = await friends.add(publicId);
        setNote({ id: publicId, text: answer.message, sent: answer.ok });
      }
    });
  return { state, action, note: said?.text ?? null, busy, act } as const;
}

/**
 * A player's card at a table: picture in its frame, name, #owner and title, and their stats in the
 * game being played; for a signed-in player, the way to ask them to be friends (or to accept their
 * request). For you it is your own card; a guest's and a bot's say they have no stats.
 */
export function PlayerCardSheet({
  game,
  name,
  publicId,
  look,
  you,
  bot = false,
  onClose,
}: {
  game: StatsGame;
  name: string;
  publicId: string | null;
  look: SeatLook | null;
  you: boolean;
  /** A bot's seat at a table. */
  bot?: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const clear = useInsetPadding(16);
  useBackCloses(true, onClose);
  const own = useShop().card;
  const friendship = useFriendship(publicId, you);
  const [fetched, setFetched] = useState<{ id: string; card: PlayerCard | null } | null>(null);
  useEffect(() => {
    if (you || !publicId) return;
    let live = true;
    void shop.card(publicId).then((card) => live && setFetched({ id: publicId, card }));
    return () => {
      live = false;
    };
  }, [publicId, you]);
  const card = you ? own : fetched?.id === publicId ? fetched.card : undefined;
  return (
    <View style={[styles.backdrop, clear]} testID="player-card">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.common.close} />
      <View style={styles.sheet} accessibilityViewIsModal>
        {/* On a phone held sideways the stats can be taller than the screen: they scroll, the buttons stay. */}
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrolled}>
          <View style={styles.who}>
            <Avatar
              name={name}
              url={card?.avatarUrl ?? null}
              size={56}
              avatar={look?.avatar ?? card?.loadout.avatar}
              frame={look?.frame ?? card?.loadout.frame}
            />
            <View style={styles.names}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              <TitleLine look={look ?? (card ? cardLook(card, game) : null)} />
              <Text style={styles.gameName}>{game === 'gur' ? t.stats.gur : t.stats.pishpirik}</Text>
              {friendship.state === 'friend' && (
                <Text style={styles.friends} testID="friendship">
                  {t.stats.areFriends}
                </Text>
              )}
              {friendship.state === 'outgoing' && (
                <Text style={styles.asked} testID="friendship">
                  {t.stats.requestSent}
                </Text>
              )}
            </View>
          </View>
          {bot ? (
            <Text style={styles.note}>{t.stats.bot}</Text>
          ) : !publicId && !you ? (
            <Text style={styles.note}>{t.stats.guest}</Text>
          ) : card === undefined ? (
            <Text style={styles.note}>{t.stats.loading}</Text>
          ) : card === null ? (
            <Text style={styles.note}>{t.stats.failed}</Text>
          ) : (
            <>
              <TitleProgress game={game} stats={card.games[game]} />
              <StatsBlock game={game} stats={card.games[game]} />
              <Achievements game={game} earned={card.achievements} />
            </>
          )}
        </ScrollView>
        {friendship.note !== null && (
          <Text style={styles.note} testID="friendship-note" accessibilityLiveRegion="polite">
            {friendship.note}
          </Text>
        )}
        <View style={styles.buttons}>
          {friendship.action !== null && (
            <Pressable
              accessibilityRole="button"
              onPress={() => void friendship.act()}
              disabled={friendship.busy}
              style={({ pressed }) => [styles.close, (pressed || friendship.busy) && styles.pressed]}
            >
              <Text style={styles.closeText}>
                {friendship.action === 'incoming' ? t.stats.acceptFriend : t.stats.addFriend}
              </Text>
            </Pressable>
          )}
          {/* Beside a friend request, closing is the quiet choice. */}
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.close,
              friendship.action !== null && styles.quiet,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.closeText, friendship.action !== null && styles.quietText]}>{t.common.close}</Text>
          </Pressable>
        </View>
      </View>
      <FreshCover />
    </View>
  );
}

/** What a card says about a player's look, for the title line. */
export function cardLook(card: PlayerCard, game: StatsGame): SeatLook {
  const design = (d: string) => (d === 'classic' ? null : d);
  return {
    avatar: design(card.loadout.avatar),
    frame: design(card.loadout.frame),
    chat: design(card.loadout.chat),
    tiles: design(card.loadout.tiles),
    cards: design(card.loadout.cards),
    title: card.games[game].title,
    owner: card.owner,
  };
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stat: {
    width: '23.5%',
    minWidth: 64,
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    alignItems: 'center',
    gap: 2,
  },
  value: { color: colors.accentLight, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  label: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  titleRow: { gap: 2 },
  title: { color: colors.accentLight, fontFamily: serif, fontSize: 20, fontWeight: '700' },
  next: { color: colors.textMuted, fontSize: 12 },
  achievements: { gap: 6 },
  heading: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  badge: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1 },
  badgeOn: { borderColor: 'rgba(243, 218, 156, 0.7)', backgroundColor: 'rgba(226, 190, 106, 0.16)' },
  badgeOff: { borderColor: 'rgba(243, 235, 221, 0.15)', opacity: 0.55 },
  badgeText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  badgeTextOn: { color: colors.accentLight },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    zIndex: 120,
    elevation: 120,
  },
  sheet: {
    ...leatherPanel,
    ...shadow,
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrolled: { gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  names: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 20, fontWeight: '900' },
  gameName: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: 14 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  close: { ...brassButton, alignSelf: 'center', paddingVertical: 9, paddingHorizontal: 28, borderRadius: 16 },
  closeText: { color: colors.cardText, fontWeight: '800', fontSize: 15 },
  quiet: { ...leatherButton, paddingHorizontal: 22 },
  quietText: { color: colors.text },
  friends: { color: colors.meld, fontSize: 13, fontWeight: '800' },
  asked: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});

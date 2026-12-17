import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { account, leaderboards, useAccount } from '@/account';
import type { Board, BoardGame, BoardPeriod, BoardRow, BoardScope } from '@/account/leaderboard';
import { Avatar } from '@/components/Avatar';
import { PlayerCardSheet } from '@/components/PlayerStats';
import { TopBar } from '@/components/TopBar';
import { usePT } from '@/pishpirik/strings';
import { brassButton, colors, leatherButton, leatherPanel, room, serif } from '@/theme';
import { useT } from '@/i18n';

const GAMES: readonly BoardGame[] = ['pishpirik', 'gur'];
const PERIODS: readonly BoardPeriod[] = ['week', 'all'];
const SCOPES: readonly BoardScope[] = ['everyone', 'friends'];

type Fetched = { key: string; board: Board | null; failed: boolean };

const LAST_GAME = 'gurik.rankings';

/** The game the page opens on: the one asked for, else the one looked at last here, else the first. */
function firstGame(asked: string | undefined): BoardGame {
  if (asked === 'gur' || asked === 'pishpirik') return asked;
  try {
    const last = globalThis.localStorage?.getItem(LAST_GAME);
    if (last === 'gur' || last === 'pishpirik') return last;
  } catch {
    // Nothing remembered: the first game.
  }
  return GAMES[0]!;
}

/** Where Google sends you back after signing in: this page (as the top bar does, without the query). */
function returnAddress(): string {
  if (typeof window === 'undefined' || !window.location) return '';
  return window.location.origin + window.location.pathname;
}

/**
 * One board as it is right now, fetched again whenever what is asked changes (or `again` does).
 * Undefined while it loads; the friends' board is not asked for while signed out.
 */
function useBoard(game: BoardGame, period: BoardPeriod, scope: BoardScope, signedIn: boolean, again: number) {
  const key = `${game}:${period}:${scope}:${signedIn}:${again}`;
  const [fetched, setFetched] = useState<Fetched | null>(null);
  const asks = !!leaderboards && (scope === 'everyone' || signedIn);
  useEffect(() => {
    if (!asks) return;
    let live = true;
    leaderboards!.board(game, period, scope).then(
      (board) => live && setFetched({ key, board, failed: false }),
      () => live && setFetched({ key, board: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [key, asks]); // eslint-disable-line react-hooks/exhaustive-deps
  return fetched?.key === key ? fetched : undefined;
}

/**
 * The leaderboards, reached from the Rankings plaque on Gurik's first page (`/rankings`, or
 * `/rankings?game=gur` for one game): Pishpirik's and Gur's, chosen here, of wins this week or of
 * all time, among everyone or among you and your friends. The game looked at last is remembered on
 * the device. A tap on a player opens their stats.
 */
export default function Rankings() {
  const t = useT();
  const pt = usePT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ game?: string }>();
  const [game, setGame] = useState<BoardGame>(() => firstGame(params.game));
  const [period, setPeriod] = useState<BoardPeriod>('week');
  const [scope, setScope] = useState<BoardScope>('everyone');
  const [again, setAgain] = useState(0);
  const [open, setOpen] = useState<BoardRow | null>(null);
  const { status, available } = useAccount();
  const signedIn = status === 'signedIn';
  const fetched = useBoard(game, period, scope, signedIn, again);
  const board = fetched?.board ?? null;
  // Your own row below the top 50, when you are further down.
  const below = board?.you && !board.rows.some((r) => r.you) ? board.you : null;

  const pick = (next: BoardGame) => {
    setGame(next);
    router.setParams({ game: next });
    try {
      globalThis.localStorage?.setItem(LAST_GAME, next);
    } catch {
      // Not remembered this time.
    }
  };

  const tabs = <K extends string>(keys: readonly K[], value: K, set: (k: K) => void, label: (k: K) => string) => (
    <View style={styles.tabs} accessibilityRole="tablist">
      {keys.map((k) => (
        <Pressable
          key={k}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === k }}
          aria-selected={value === k}
          onPress={() => set(k)}
          style={({ pressed }) => [styles.tab, value === k ? styles.tabOn : styles.tabOff, pressed && styles.pressed]}
          testID={`rankings-${k}`}
        >
          <Text style={[styles.tabText, value === k && styles.tabTextOn]}>{label(k)}</Text>
        </Pressable>
      ))}
    </View>
  );

  const row = (r: BoardRow, alone = false) => (
    <Pressable
      key={r.publicId}
      accessibilityRole="button"
      accessibilityLabel={t.rankings.row(r.rank, r.you ? `${r.username} (${t.rankings.you})` : r.username, r.wins)}
      onPress={() => setOpen(r)}
      style={({ pressed }) => [styles.row, r.you && styles.rowYou, alone && styles.rowAlone, pressed && styles.pressed]}
      testID={r.you ? 'rankings-you' : `rankings-row-${r.publicId}`}
    >
      <Place rank={r.rank} />
      {/* A frame from the shop reaches out round the picture: the box leaves it room. */}
      <View style={styles.picture}>
        <Avatar name={r.username} url={r.avatarUrl} size={36} avatar={r.avatar} frame={r.frame} />
      </View>
      <View style={styles.who}>
        <Text style={styles.name} numberOfLines={1}>
          {r.username}
          {r.you ? <Text style={styles.youMark}> ({t.rankings.you})</Text> : null}
        </Text>
        {r.owner && <Text style={styles.owner}>#owner</Text>}
      </View>
      <View style={styles.score}>
        <Text style={styles.wins}>{r.wins}</Text>
        <Text style={styles.winsWord}>{t.rankings.wins(r.wins)}</Text>
      </View>
    </Pressable>
  );

  let body: ReactNode;
  if (!leaderboards) {
    // A build without accounts has no boards (and no way here).
    body = <Text style={styles.quiet}>{t.rankings.failed}</Text>;
  } else if (scope === 'friends' && !signedIn) {
    body = (
      <View style={styles.note}>
        <Text style={styles.noteText}>{t.rankings.signInFriends}</Text>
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
  } else if (!fetched) {
    body = <Text style={styles.quiet}>{t.rankings.loading}</Text>;
  } else if (fetched.failed || !board) {
    body = (
      <View style={styles.note}>
        <Text style={styles.noteText}>{t.rankings.failed}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAgain((n) => n + 1)}
          style={({ pressed }) => [styles.leather, pressed && styles.pressed]}
        >
          <Text style={styles.leatherText}>{t.rankings.retry}</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <>
        {board.rows.length === 0 ? (
          <Text style={styles.quiet}>{period === 'week' ? t.rankings.emptyWeek : t.rankings.emptyAll}</Text>
        ) : (
          <View style={styles.list} testID="rankings-list">
            {board.rows.map((r) => row(r))}
          </View>
        )}
        {below && (
          <View style={styles.yours}>
            <Text style={styles.yoursTitle}>{t.rankings.yourPlace}</Text>
            {row(below, true)}
          </View>
        )}
        {signedIn && !board.you && scope === 'everyone' && <Text style={styles.quiet}>{t.rankings.noWinYet}</Text>}
        {scope === 'friends' && board.rows.length === 1 && <Text style={styles.quiet}>{t.rankings.noFriends}</Text>}
      </>
    );
  }

  return (
    <View style={styles.screen}>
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
        <Text style={styles.title} accessibilityRole="header">
          {t.rankings.title}
        </Text>
        {tabs(GAMES, game, pick, (g) => (g === 'gur' ? 'Gur' : pt.title))}
        {tabs(PERIODS, period, setPeriod, (p) => (p === 'week' ? t.rankings.week : t.rankings.all))}
        {tabs(SCOPES, scope, setScope, (s) => (s === 'everyone' ? t.rankings.everyone : t.rankings.friends))}
        <Text style={styles.hint}>{period === 'week' ? t.rankings.weekNote : t.rankings.allNote}</Text>
        {body}
      </ScrollView>
      {open && (
        <PlayerCardSheet
          game={game}
          name={open.username}
          publicId={open.publicId}
          look={null}
          you={open.you}
          onClose={() => setOpen(null)}
        />
      )}
    </View>
  );
}

/** The place on the board: brass, silver and bronze medals for the first three, a number after. */
function Place({ rank }: { rank: number }) {
  const medal = rank <= 3 ? MEDALS[rank - 1]! : null;
  return (
    <View style={[styles.place, medal && { backgroundColor: medal.face, borderColor: medal.rim }]}>
      <Text style={[styles.placeText, medal && { color: medal.ink }]} numberOfLines={1} adjustsFontSizeToFit>
        {rank}
      </Text>
    </View>
  );
}

const MEDALS = [
  { face: '#E2BE6A', rim: '#8A6420', ink: '#2A1A08' },
  { face: '#CFD3D8', rim: '#7C838C', ink: '#1E2228' },
  { face: '#C98A55', rim: '#7A4A22', ink: '#2A1406' },
] as const;

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { alignItems: 'center', gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  title: { fontSize: 34, fontWeight: '700', color: colors.accentLight, fontFamily: serif },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  tab: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: 18, minWidth: 104, alignItems: 'center' },
  tabOn: { ...brassButton },
  tabOff: { ...leatherButton },
  tabText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  tabTextOn: { color: colors.cardText },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 420 },
  list: { alignSelf: 'stretch', gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    ...leatherPanel,
  },
  rowYou: { borderColor: colors.accent, borderWidth: 2 },
  picture: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  rowAlone: { alignSelf: 'stretch' },
  place: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  placeText: { color: colors.textMuted, fontWeight: '900', fontSize: 15 },
  who: { flex: 1, minWidth: 0, gap: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  youMark: { color: colors.accentLight, fontWeight: '600' },
  owner: { color: colors.accentLight, fontSize: 12, fontWeight: '700' },
  score: { alignItems: 'flex-end', minWidth: 48 },
  wins: { color: colors.accentLight, fontSize: 22, fontWeight: '800', fontFamily: serif },
  winsWord: { color: colors.textMuted, fontSize: 12 },
  yours: { alignSelf: 'stretch', gap: 6, marginTop: 6 },
  yoursTitle: { color: colors.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  quiet: { color: colors.textMuted, fontSize: 14, textAlign: 'center', maxWidth: 420, lineHeight: 20 },
  note: { ...leatherPanel, padding: 14, borderRadius: 14, gap: 10, alignItems: 'center', maxWidth: 460 },
  noteText: { color: colors.text, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  brass: { ...brassButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  brassText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  leather: { ...leatherButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  leatherText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.85 },
});

/**
 * Pishpirik online, as in Gur: with friends (your name, then a new table or a friend's code) and
 * with players from everywhere (your name, then a table with whoever is looking), each on a
 * screen of its own; then the table at an address of its own (/pishpirik/lobby): its waiting room
 * (the code to share, who is here, the host's options, the chat) and the game itself, drawn by
 * the same table as a game against bots. Reloaded, or opened again after the app was closed, that
 * address takes you straight back to your seat.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODES, TARGETS, playerCountOf, rrezimiAllowed } from '@gur/pishpirik';
import type { PlayerView } from '@gur/pishpirik';
import type { PishpirikLobbySettings, PishpirikLobbyState, PublicLength } from '@gur/server/pishpirik';
import { Text, TextInput } from '@/components/Text';
import { BackToGame } from '@/components/BackToGame';
import { DepthBox } from '@/components/DepthBox';
import { avatarColor, initialOf } from '@/components/PlayerPanel';
import { InviteFriends } from '@/components/InviteFriends';
import { AwayNotice, OpponentLeftOverlay } from '@/components/OpponentLeft';
import { TableChat } from '@/components/TableChat';
import { useAccount } from '@/account';
import { copyText } from '@/copyText';
import { useT } from '@/i18n';
import { pishpirikOnline } from '@/online/connection';
import type { PishpirikSnapshot } from '@/online/connection';
import { useSeatGivenUp } from '@/online/goneFromTable';
import { startVotesAt } from '@/online/startVotes';
import { useBusy } from '@/hooks/useBusy';
import { useWaiting } from '@/online/waiting';
import { Card } from '../Card';
import { brassButton, ink, leatherButton, material, medallion, serif } from '../look';
import { Appear, Pop } from '../Motion';
import { PishpirikTable } from '../PishpirikTable';
import { Group, OnOff, Option } from '../Setup';
import { pishpirikRefusal, usePT } from '../strings';
import { loadOnlineLength, saveOnlineLength } from './onlineLength';
import { translated, useOnlinePishpirikTable, usePishpirikOnline } from './useOnlinePishpirikTable';

/**
 * Whether this table is in the middle of a game: there is one, it is not over (a short public game is over
 * after its one round), and it was not ended because the other player went.
 */
function gameOn({ game, kind, length, opponentLeft }: PishpirikLobbyState): boolean {
  if (!game || game.status === 'over' || opponentLeft?.ended) return false;
  return !(game.status === 'roundOver' && kind === 'public' && length === 'short');
}

/**
 * The table: its waiting room, then the game. Opened without a table (a reloaded page, the app
 * opened again), it goes back into the one you were in if it is still there; otherwise home.
 */
export function OnlineLobby({ onHome }: { onHome: () => void }) {
  const pt = usePT();
  const snapshot = usePishpirikOnline();
  const lobby = snapshot.lobby;
  const missing = lobby === null;
  // As in Gur: with a sleeping server this takes a minute or two, so there is a way back meanwhile.
  const waiting = useWaiting(missing);
  const playing = lobby !== null && gameOn(lobby);
  useSeatGivenUp(pishpirikOnline, playing);
  // Pressed Leave: on the way out, this screen must not take back the seat that was just let go of.
  const leaving = useRef(false);
  useEffect(() => {
    if (!missing || leaving.current) return;
    let gone = false;
    void pishpirikOnline.resume().then((back) => {
      if (!back && !gone) onHome();
    });
    return () => {
      gone = true;
    };
  }, [missing, onHome]);

  // As in Gur: in the middle of a game the seat waits for a while, and the first screen offers the way back to it.
  const leave = () => {
    leaving.current = true;
    void (playing ? pishpirikOnline.stepAway() : pishpirikOnline.leave());
    onHome();
  };
  if (lobby?.game) {
    return (
      <OnlineGame snapshot={snapshot} lobby={lobby as PishpirikLobbyState & { game: PlayerView }} onLeave={leave} />
    );
  }
  if (lobby?.kind === 'public') return <PublicWaiting snapshot={snapshot} lobby={lobby} onLeave={leave} />;
  if (lobby) return <LobbyRoom snapshot={snapshot} lobby={lobby} onLeave={leave} />;
  return (
    <Room>
      <View style={styles.homeContent}>
        <Searching />
        <Text style={styles.note}>{pt.gettingBack}</Text>
        {waiting && <Text style={styles.note}>{waiting}</Text>}
        <Pressable
          style={[styles.button, leatherButton]}
          onPress={() => {
            pishpirikOnline.stopResuming();
            onHome();
          }}
          accessibilityRole="button"
        >
          <Text style={styles.leatherText}>{pt.backToBots}</Text>
        </Pressable>
      </View>
    </Room>
  );
}

/**
 * Playing with friends (`friends`: a new table, or a friend's by its code) or with players from
 * everywhere (`online`), under your name. A seat you still hold is offered first, as in Gur.
 */
export function OnlineEntry({
  mode,
  onBack,
  onLobby,
}: {
  mode: 'friends' | 'online';
  onBack: () => void;
  /** Opens the table: after making, joining or finding one, or to go back to the one you hold. */
  onLobby: () => void;
}) {
  const snapshot = usePishpirikOnline();
  return <OnlineHome snapshot={snapshot} mode={mode} onBack={onBack} onLobby={onLobby} />;
}

function OnlineGame({
  snapshot,
  lobby,
  onLeave,
}: {
  snapshot: PishpirikSnapshot;
  lobby: PishpirikLobbyState & { game: PlayerView };
  onLeave: () => void;
}) {
  const t = useT();
  const pt = usePT();
  const model = useOnlinePishpirikTable(snapshot, lobby);
  // A player whose app went away (rule 15.3), and in a 1v1 the choice once they are gone (rule 15.4).
  return (
    <View style={styles.fill}>
      <PishpirikTable model={model} onLeave={onLeave} leaveNote={gameOn(lobby) ? t.table.leaveNote : undefined} />
      {/* (with your own connection lost, the table says so in the same place) */}
      {!lobby.opponentLeft && snapshot.status !== 'offline' && (
        <AwayNotice members={lobby.members} you={lobby.you} clockOffset={snapshot.clockOffset} />
      )}
      {lobby.opponentLeft && (
        <OpponentLeftOverlay
          left={lobby.opponentLeft}
          onChoose={(choice) => void pishpirikOnline.leftChoice(choice)}
          primary={
            lobby.kind === 'friends' ? { label: pt.backToLobby, onPress: () => void pishpirikOnline.next() } : null
          }
          onLeave={onLeave}
          leaveLabel={t.common.leave}
        />
      )}
    </View>
  );
}

/** Your name, then a table with players from everywhere, or a new table, or a friend's table by its code. */
function OnlineHome({
  snapshot,
  mode,
  onBack,
  onLobby,
}: {
  snapshot: PishpirikSnapshot;
  mode: 'friends' | 'online';
  onBack: () => void;
  onLobby: () => void;
}) {
  const t = useT();
  const pt = usePT();
  // As in Gur: a signed-in player goes by the name on their profile; a guest types one.
  const { profile } = useAccount();
  const [typed, setTyped] = useState(() => pishpirikOnline.savedName());
  const name = profile?.username ?? typed;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { busy: working, run: once } = useBusy<'find' | 'create' | 'join'>();
  // Play online: a short game or a game to 121, remembered on this device.
  const [length, setLength] = useState<PublicLength>(loadOnlineLength);
  // A sideways phone has little height: the choices without their explanations.
  const short = useWindowDimensions().height < 560;
  const choose = (next: PublicLength) => {
    setLength(next);
    saveOnlineLength(next);
  };
  const waiting = useWaiting(working !== null);
  // Gone before the table was there: it is not wanted any more, and nobody is taken to it later.
  useEffect(() => () => pishpirikOnline.giveUp(), []);

  const run = (kind: 'find' | 'create' | 'join') =>
    once(kind, async () => {
      setError(null);
      const answer = translated(
        kind === 'find'
          ? await pishpirikOnline.find(name, length)
          : kind === 'create'
            ? await pishpirikOnline.create(name)
            : await pishpirikOnline.join(code, name),
      );
      if (answer.ok) onLobby();
      else setError(answer.error);
    });

  return (
    <Room>
      <ScrollView
        contentContainerStyle={styles.homeContent}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Appear>
          <Text style={styles.title} accessibilityRole="header">
            {mode === 'online' ? pt.onlineTitle : pt.playFriends}
          </Text>
        </Appear>
        <BackToGame line={pishpirikOnline} onBack={onLobby} testID="pp-rejoin" />
        <Appear delay={80} style={styles.board}>
          <View style={styles.felt}>
            <Text style={styles.label}>{profile ? t.common.playingAs : pt.yourName}</Text>
            {profile ? (
              <Text style={styles.playingAs} numberOfLines={1} testID="pp-playing-as">
                {profile.username}
              </Text>
            ) : (
              <TextInput
                value={typed}
                onChangeText={setTyped}
                placeholder={pt.namePlaceholder}
                placeholderTextColor={ink.ivoryFaint}
                accessibilityLabel={pt.yourName}
                maxLength={16}
                style={styles.input}
                autoCapitalize="words"
              />
            )}
            {mode === 'online' && (
              <>
                <Group label={pt.gameLength} hint={pt.gameLengthHint} testID="game-length">
                  <View style={styles.lengths} accessibilityRole="radiogroup">
                    <Option
                      label={pt.shortGame}
                      hint={short ? undefined : pt.shortGameHint}
                      selected={length === 'short'}
                      onPress={() => choose('short')}
                      disabled={working !== null}
                      wide
                    />
                    <Option
                      label={pt.fullGame}
                      hint={short ? undefined : pt.fullGameHint}
                      selected={length === 'full'}
                      onPress={() => choose('full')}
                      disabled={working !== null}
                      wide
                    />
                  </View>
                </Group>
                <Text style={[styles.hint, styles.hintStart]}>{pt.findHint}</Text>
              </>
            )}
            {mode === 'friends' && (
              <>
                <Pressable
                  style={[styles.button, brassButton, working !== null && styles.disabled]}
                  onPress={() => void run('create')}
                  disabled={working !== null}
                  accessibilityRole="button"
                  testID="create-table"
                >
                  <Text style={styles.brassText}>{pt.createLobby}</Text>
                </Pressable>
                <Text style={styles.subLabel}>{pt.joinWithCode}</Text>
                <View style={styles.codeRow}>
                  <TextInput
                    value={code}
                    onChangeText={setCode}
                    placeholder={pt.codePlaceholder}
                    placeholderTextColor={ink.ivoryFaint}
                    accessibilityLabel={pt.codePlaceholder}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={8}
                    style={[styles.input, styles.codeInput]}
                  />
                  <Pressable
                    style={[
                      styles.button,
                      styles.joinButton,
                      leatherButton,
                      (working !== null || !code.trim()) && styles.disabled,
                    ]}
                    onPress={() => void run('join')}
                    disabled={working !== null || !code.trim()}
                    accessibilityRole="button"
                    accessibilityLabel={pt.join}
                    testID="join-table"
                  >
                    <Text style={styles.leatherText}>{pt.join}</Text>
                  </Pressable>
                </View>
              </>
            )}
            {working !== null && (
              <Text style={styles.note} testID="waiting" accessibilityLiveRegion="polite">
                {waiting ?? pt.connecting}
              </Text>
            )}
            {(error || snapshot.notice) && (
              <Text style={styles.error} accessibilityRole="alert">
                {error ?? snapshot.notice}
              </Text>
            )}
          </View>
        </Appear>
      </ScrollView>
      <Footer>
        <View style={styles.footerButtons}>
          <Pressable style={[styles.button, leatherButton]} onPress={onBack} accessibilityRole="button">
            <Text style={styles.leatherText}>{pt.backToBots}</Text>
          </Pressable>
          {/* Play online's main action stays in sight on every screen, like Start the game for bots. */}
          {mode === 'online' && (
            <Pressable
              style={[styles.button, brassButton, working !== null && styles.disabled]}
              onPress={() => void run('find')}
              disabled={working !== null}
              accessibilityRole="button"
              testID="find-players"
            >
              <Text style={styles.brassText}>{pt.findPlayers}</Text>
            </Pressable>
          )}
        </View>
      </Footer>
    </Room>
  );
}

/**
 * A public table waiting for players, as in Gur: whoever has sat down so far, and the countdown
 * once there are two (it starts at once with four). Nobody leads it, and there are no options.
 */
function PublicWaiting({
  snapshot,
  lobby,
  onLeave,
}: {
  snapshot: PishpirikSnapshot;
  lobby: PishpirikLobbyState;
  onLeave: () => void;
}) {
  const pt = usePT();
  const t = useT();
  const [now, setNow] = useState(() => Date.now() + snapshot.clockOffset);
  useEffect(() => {
    if (lobby.startsAt === null) return;
    const id = setInterval(() => setNow(Date.now() + snapshot.clockOffset), 250);
    return () => clearInterval(id);
  }, [lobby.startsAt, snapshot.clockOffset]);
  const seconds = lobby.startsAt === null ? null : Math.max(0, Math.ceil((lobby.startsAt - now) / 1000));
  // As in Gur: with two or three here, they can start sooner; each asks, and the last one starts it.
  const votes = startVotesAt(lobby);
  const [error, setError] = useState<string | null>(null);
  const { run } = useBusy();
  const askToStart = () =>
    run('start', async () => {
      const answer = translated(await pishpirikOnline.start());
      setError(answer.ok ? null : answer.error);
    });
  return (
    <Room>
      <View style={styles.topRight}>
        <TableChat
          lobby={lobby}
          chat={snapshot.chat}
          onSay={async (text) => translated(await pishpirikOnline.say(text))}
          onReport={async (chatId, why, note, alsoBlock) =>
            translated(await pishpirikOnline.report(chatId, why, note, alsoBlock))
          }
        />
      </View>
      <ScrollView contentContainerStyle={styles.homeContent}>
        <Appear>
          <RoomTitle>{pt.lookingTitle}</RoomTitle>
        </Appear>
        <Searching />
        <Text style={styles.footerNote} testID="pp-public-status">
          {seconds === null ? pt.lookingAlone : pt.startsIn(seconds)}
        </Text>
        <Text style={styles.rules} testID="pp-public-rules">
          {pt.publicRules(lobby.length === 'full', lobby.settings.lastCardPishpirik, lobby.settings.rrezimi)}
        </Text>
        <Appear delay={80} style={styles.board}>
          <View style={styles.felt}>
            <Text style={styles.label}>{pt.atTable(lobby.members.length)}</Text>
            <View style={styles.seats}>
              {Array.from({ length: 4 }, (_, i) => {
                const m = lobby.members[i];
                if (!m) {
                  return (
                    <View key={`empty${i}`} style={[styles.seat, styles.seatEmpty]}>
                      <Text style={styles.seatEmptyText}>{pt.emptySeat}</Text>
                    </View>
                  );
                }
                const color = avatarColor(i);
                return (
                  <Pop key={m.chatId} from={0.8} style={styles.seat}>
                    <View testID="pp-member" style={styles.seatInner}>
                      <View style={[styles.medal, { backgroundImage: medallion(color), backgroundColor: color }]}>
                        <Text style={styles.medalText}>{initialOf(m.name)}</Text>
                      </View>
                      <Text style={[styles.seatName, styles.seatNames]} numberOfLines={1}>
                        {m.name}
                        {i === lobby.you ? ` (${pt.you})` : ''}
                      </Text>
                    </View>
                  </Pop>
                );
              })}
            </View>
          </View>
        </Appear>
      </ScrollView>
      <Footer>
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <View style={styles.footerButtons}>
          <Pressable style={[styles.button, leatherButton]} onPress={onLeave} accessibilityRole="button">
            <Text style={styles.leatherText}>{pt.leaveLobby}</Text>
          </Pressable>
          {votes && (
            <Pressable
              style={[styles.button, votes.mine ? leatherButton : brassButton]}
              onPress={() => !votes.mine && void askToStart()}
              accessibilityRole="button"
              accessibilityState={{ disabled: votes.mine }}
              aria-disabled={votes.mine}
              testID="pp-start-now"
            >
              <Text style={votes.mine ? styles.leatherText : styles.brassText}>
                {votes.mine ? t.lobby.startAsked(votes.asked, votes.here) : t.lobby.startNow(votes.asked, votes.here)}
              </Text>
            </Pressable>
          )}
        </View>
      </Footer>
    </Room>
  );
}

/** Three cards turning over one after another, while the table fills. */
function Searching() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 3, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={styles.searching} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((i) => (
        <DepthBox
          key={i}
          eye={400}
          turn={t.interpolate({
            inputRange: [0, i, i + 0.5, i + 1, 3],
            outputRange: ['0deg', '0deg', '90deg', '0deg', '0deg'],
            extrapolate: 'clamp',
          })}
          then={[
            {
              translateY: t.interpolate({
                inputRange: [0, i, i + 0.5, i + 1, 3],
                outputRange: [0, 0, -10, 0, 0],
                extrapolate: 'clamp',
              }),
            },
          ]}
        >
          <Card width={44} rotate={(i - 1) * 8} />
        </DepthBox>
      ))}
    </View>
  );
}

/** The waiting room: the code to share, the seats, the host's options and the chat. */
function LobbyRoom({
  snapshot,
  lobby,
  onLeave,
}: {
  snapshot: PishpirikSnapshot;
  lobby: PishpirikLobbyState;
  onLeave: () => void;
}) {
  const pt = usePT();
  const { width, height } = useWindowDimensions();
  const wide = width > height && width > 700;
  const me = lobby.members[lobby.you];
  const host = me?.host ?? false;
  const hostName = lobby.members.find((m) => m.host)?.name ?? '';
  const s = lobby.settings;
  const need = playerCountOf(s.mode);
  const humans = lobby.members.length;
  const ready = humans <= need && (humans === need || s.fillWithBots);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const change = async (next: Partial<PishpirikLobbySettings>) => {
    setError(null);
    const answer = translated(await pishpirikOnline.settings(next));
    if (!answer.ok) setError(answer.error);
  };
  const { busy: starting, run } = useBusy();
  const start = () =>
    run('start', async () => {
      setError(null);
      const answer = translated(await pishpirikOnline.start());
      if (!answer.ok) setError(answer.error);
    });
  const copy = async () => {
    if (await copyText(lobby.code)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      // A browser that does not allow it: the code goes out by the share sheet instead.
      await Share.share({ message: `${pt.title}: ${lobby.code}` }).catch(() => {});
    }
  };

  const status = host
    ? humans > need
      ? pt.tooMany
      : !ready
        ? pt.needPlayers(need - humans)
        : null
    : pt.waitingForHost(hostName);

  const teamOf = (i: number) => lobby.teams?.[i] ?? 0;
  const moveTeam = async (chatId: string, team: number) => {
    setError(null);
    const answer = translated(await pishpirikOnline.team(chatId, team));
    if (!answer.ok) setError(answer.error);
  };
  /** One player's plaque; in teams, with a button to move them to the other team (yourself, or anyone for the host). */
  const memberRow = (i: number, color: string) => {
    const m = lobby.members[i]!;
    const other = 1 - teamOf(i);
    const room = lobby.members.filter((_, j) => teamOf(j) === other).length < 2;
    const canMove = s.mode === 'teams' && room && (host || i === lobby.you);
    return (
      <Pop key={m.chatId} from={0.8} style={styles.seat}>
        <View testID="pp-member" style={styles.seatInner}>
          <View style={[styles.medal, { backgroundImage: medallion(color), backgroundColor: color }]}>
            <Text style={styles.medalText}>{initialOf(m.name)}</Text>
          </View>
          <View style={styles.seatNames}>
            <Text style={styles.seatName} numberOfLines={1}>
              {m.name}
              {i === lobby.you ? ` (${pt.you})` : ''}
            </Text>
            <Text style={styles.seatTag}>
              {[m.host ? pt.host : null, !m.connected ? pt.away : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {canMove && (
            <Pressable
              style={[styles.switchButton, leatherButton]}
              onPress={() => void moveTeam(m.chatId, other)}
              accessibilityRole="button"
              accessibilityLabel={pt.switchTeam(m.name, other + 1)}
              testID="pp-switch-team"
            >
              <Text style={styles.switchText}>⇄</Text>
            </Pressable>
          )}
        </View>
      </Pop>
    );
  };
  const emptyRow = (key: string) => (
    <View key={key} style={[styles.seat, styles.seatEmpty]}>
      <Text style={styles.seatEmptyText}>{s.fillWithBots ? pt.bot2 : pt.emptySeat}</Text>
    </View>
  );

  const seats = (
    <Appear delay={80} style={styles.board}>
      <View style={styles.felt}>
        <Text style={styles.label}>{pt.players(humans, need)}</Text>
        {s.mode === 'teams' ? (
          // 2v2: the two teams, two seats each; teammates sit opposite each other at the table (rule 1.2).
          <View style={styles.seats} testID="pp-members">
            <Text style={styles.hint}>{pt.teamsHint}</Text>
            {[0, 1].map((team) => {
              const color = avatarColor(team === 0 ? 0 : 2);
              const inTeam = lobby.members.flatMap((_, i) => (teamOf(i) === team ? [i] : []));
              return (
                <View key={team} style={styles.team} testID={`pp-team-${team + 1}`}>
                  <View style={styles.teamHead}>
                    <View style={[styles.teamDot, { backgroundColor: color }]} />
                    <Text style={styles.teamName}>{pt.teamName(team + 1)}</Text>
                  </View>
                  {inTeam.map((i) => memberRow(i, color))}
                  {Array.from({ length: Math.max(0, 2 - inTeam.length) }, (_, k) => emptyRow(`empty${team}${k}`))}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.seats} testID="pp-members">
            {Array.from({ length: Math.max(need, humans) }, (_, i) =>
              lobby.members[i] ? memberRow(i, avatarColor(i)) : emptyRow(`empty${i}`),
            )}
          </View>
        )}
      </View>
    </Appear>
  );

  const options = (
    <Appear delay={160} style={styles.board}>
      <View style={styles.felt}>
        <Group label={pt.mode}>
          <View style={styles.optionsRow}>
            {MODES.map((m) => (
              <Option
                key={m}
                selected={s.mode === m}
                onPress={() => void change({ mode: m })}
                label={pt.modes[m]}
                disabled={!host}
              />
            ))}
          </View>
        </Group>
        <Group label={pt.target}>
          <View style={styles.optionsRow}>
            {TARGETS.map((t) => (
              <Option
                key={t}
                selected={s.target === t}
                onPress={() => void change({ target: t })}
                label={pt.points(t)}
                disabled={!host}
              />
            ))}
          </View>
        </Group>
        <Group label={pt.fillWithBots} testID="pp-bots">
          <OnOff value={s.fillWithBots} onChange={(v) => void change({ fillWithBots: v })} disabled={!host} />
        </Group>
        <Group label={pt.lastCard}>
          <OnOff value={s.lastCardPishpirik} onChange={(v) => void change({ lastCardPishpirik: v })} disabled={!host} />
        </Group>
        <Group label={pt.rrezimi} hint={rrezimiAllowed(s.mode) ? undefined : pt.rrezimiOnlyTwoSides}>
          <OnOff
            value={s.rrezimi}
            onChange={(v) => void change({ rrezimi: v })}
            disabled={!host || !rrezimiAllowed(s.mode)}
          />
        </Group>
      </View>
    </Appear>
  );

  return (
    <Room>
      <View style={styles.topRight}>
        <TableChat
          lobby={lobby}
          chat={snapshot.chat}
          onSay={async (text) => translated(await pishpirikOnline.say(text))}
          onReport={async (chatId, why, note, alsoBlock) =>
            translated(await pishpirikOnline.report(chatId, why, note, alsoBlock))
          }
        />
      </View>
      <ScrollView contentContainerStyle={styles.lobbyContent}>
        <Appear>
          <RoomTitle>{pt.lobbyTitle}</RoomTitle>
        </Appear>
        <Pop from={0.7} style={styles.codeCard}>
          <Text style={styles.codeLabel}>{pt.shareCode}</Text>
          <View style={styles.codeLine}>
            <Text style={styles.code} testID="pp-lobby-code" selectable>
              {lobby.code}
            </Text>
            <Pressable
              style={[styles.smallButton, leatherButton]}
              onPress={() => void copy()}
              accessibilityRole="button"
            >
              <Text style={styles.leatherText}>{copied ? pt.copied : pt.copyCode}</Text>
            </Pressable>
          </View>
        </Pop>
        <View style={[styles.columns, wide && styles.columnsWide]}>
          <View style={styles.column}>
            {seats}
            {/* As in Gur: everyone at the table invites their friends who have the game open. */}
            <Appear delay={120} style={styles.invite}>
              <InviteFriends
                members={lobby.members}
                onInvite={async (userId) => {
                  const answer = await pishpirikOnline.invite(userId);
                  return answer.ok ? answer : { ok: false, error: pishpirikRefusal(answer.error) };
                }}
              />
            </Appear>
          </View>
          <View style={styles.column}>{options}</View>
        </View>
      </ScrollView>
      <Footer>
        {status && (
          <Text style={styles.footerNote} testID="pp-lobby-status">
            {status}
          </Text>
        )}
        {error && (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <View style={styles.footerButtons}>
          <Pressable style={[styles.button, leatherButton]} onPress={onLeave} accessibilityRole="button">
            <Text style={styles.leatherText}>{pt.leaveLobby}</Text>
          </Pressable>
          {host && (
            <Pressable
              style={[styles.button, brassButton, (!ready || starting !== null) && styles.disabled]}
              onPress={() => void start()}
              disabled={!ready || starting !== null}
              accessibilityRole="button"
              testID="pp-start"
            >
              <Text style={styles.brassText}>{pt.startGame}</Text>
            </Pressable>
          )}
        </View>
      </Footer>
    </Room>
  );
}

/** What the chat button takes of a waiting room's top corner, with some air beside it. */
const CHAT_CORNER = 54;

/** A waiting room's title: as big as it goes on one line between the two corners, clear of the chat button. */
function RoomTitle({ children }: { children: string }) {
  const room = useWindowDimensions().width - 2 * CHAT_CORNER;
  const size = Math.min(34, Math.floor(room / (children.length * 0.55)));
  return (
    <Text style={[styles.title, { fontSize: size, maxWidth: room }]} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Room({ children }: { children: React.ReactNode }) {
  // Clear of a phone's notch, island and home bar, upright or sideways.
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={styles.roomLight} pointerEvents="none" />
      {children}
    </View>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: material.room },
  fill: { flex: 1 },
  roomLight: { ...StyleSheet.absoluteFill, backgroundImage: material.roomLight },
  homeContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 18 },
  lobbyContent: { alignItems: 'center', padding: 16, gap: 16, paddingTop: 22 },
  title: {
    color: ink.brassLight,
    fontSize: 34,
    fontWeight: '700',
    fontFamily: serif,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 200, 110, 0.4)',
    textShadowRadius: 16,
    textShadowOffset: { width: 0, height: 0 },
  },
  board: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 24,
    padding: 9,
    backgroundColor: '#4A2817',
    backgroundImage: `${material.woodGrain}, ${material.wood}`,
    boxShadow: '0px 18px 44px rgba(0, 0, 0, 0.6), inset 0px 2px 0px rgba(255, 220, 180, 0.25)',
  },
  felt: {
    borderRadius: 16,
    padding: 16,
    gap: 12,
    backgroundColor: material.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    borderWidth: 2,
    borderColor: ink.brass,
    boxShadow: 'inset 0px 0px 40px rgba(0, 0, 0, 0.55)',
  },
  label: { color: ink.ivory, fontSize: 16, fontWeight: '700', fontFamily: serif },
  subLabel: { color: ink.ivoryMuted, fontSize: 14, fontWeight: '700' },
  hint: { color: ink.ivoryMuted, fontSize: 13, textAlign: 'center', marginTop: -4 },
  hintStart: { textAlign: 'left' },
  playingAs: { color: ink.ivory, fontSize: 20, fontWeight: '700', fontFamily: serif, marginBottom: 4 },
  lengths: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rules: { color: ink.ivoryMuted, fontSize: 13, textAlign: 'center', maxWidth: 420 },
  searching: { flexDirection: 'row', gap: 10, marginVertical: 6 },
  input: {
    backgroundColor: 'rgba(10, 8, 6, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(212, 174, 98, 0.45)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: ink.ivory,
    fontSize: 17,
    boxShadow: 'inset 0px 2px 6px rgba(0, 0, 0, 0.5)',
  },
  codeRow: { flexDirection: 'row', gap: 10 },
  codeInput: { flex: 1, minWidth: 0, letterSpacing: 4, fontWeight: '800', fontFamily: serif },
  joinButton: { paddingHorizontal: 16 },
  button: { borderRadius: 14, paddingHorizontal: 22, paddingVertical: 13, alignItems: 'center' },
  smallButton: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  disabled: { opacity: 0.45 },
  brassText: { color: '#2A1E05', fontWeight: '800', fontSize: 16, letterSpacing: 0.3, textAlign: 'center' },
  leatherText: { color: ink.ivory, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  note: { color: ink.ivoryMuted, fontSize: 13, textAlign: 'center' },
  error: { color: ink.danger, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  footer: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#3A1F10',
    backgroundImage: `${material.woodGrain}, ${material.wood}`,
    borderTopWidth: 2,
    borderTopColor: ink.brassDeep,
    boxShadow: '0px -10px 24px rgba(0, 0, 0, 0.5)',
  },
  footerNote: { color: ink.ivory, fontSize: 14, fontStyle: 'italic', fontFamily: serif },
  footerButtons: { flexDirection: 'row', gap: 10 },
  topRight: { position: 'absolute', top: 12, right: 12, zIndex: 5 },
  codeCard: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#1E1712',
    backgroundImage: material.panel,
    borderWidth: 1,
    borderColor: ink.brass,
    boxShadow: '0px 12px 30px rgba(0, 0, 0, 0.55), 0px 0px 30px rgba(255, 214, 120, 0.12)',
  },
  codeLabel: { color: ink.ivoryMuted, fontSize: 13 },
  codeLine: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  code: {
    color: ink.brassLight,
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: 8,
    fontFamily: serif,
    textShadowColor: 'rgba(255, 214, 120, 0.5)',
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  columns: { width: '100%', alignItems: 'center', gap: 16 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
  // Side by side (a wide screen, or a phone held sideways), the two columns share the width.
  column: { width: '100%', maxWidth: 520, flexShrink: 1, alignItems: 'center' },
  invite: { width: '100%', alignItems: 'center', marginTop: 16 },
  seats: { gap: 8 },
  team: {
    gap: 6,
    padding: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(243, 218, 156, 0.2)',
  },
  teamHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  teamDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: ink.brassLight },
  teamName: { color: ink.brassLight, fontSize: 15, fontWeight: '700', fontFamily: serif },
  switchButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  switchText: { color: ink.brassLight, fontSize: 18, fontWeight: '800' },
  seat: {
    borderRadius: 14,
    backgroundColor: '#1E1712',
    backgroundImage: material.plaque,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
    boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.45)',
  },
  seatInner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  seatEmpty: {
    backgroundImage: 'none',
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderStyle: 'dashed',
    borderColor: 'rgba(243, 218, 156, 0.3)',
    padding: 14,
    alignItems: 'center',
    boxShadow: 'none',
  },
  seatEmptyText: { color: ink.ivoryMuted, fontStyle: 'italic' },
  medal: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: ink.brass,
  },
  medalText: { color: '#FFFFFF', fontWeight: '700', fontSize: 18, fontFamily: serif },
  seatNames: { flex: 1 },
  seatName: { color: ink.ivory, fontSize: 16, fontWeight: '700', fontFamily: serif },
  seatTag: { color: ink.brassLight, fontSize: 12 },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

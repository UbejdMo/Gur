import { StyleSheet, View } from 'react-native';
import type { PlayerView } from '@gur/engine';
import type { LobbyState } from '@gur/server/protocol';
import { Text, TextLimit, tableTextMax } from '@/components/Text';
import { GameTable } from './GameTable';
import { AwayNotice, OpponentLeftOverlay } from './OpponentLeft';
import { ResultsOverlay } from './ResultsOverlay';
import { TableChat, useChatPanel } from './TableChat';
import { useNoticePlace } from '@/hooks/insets';
import type { Connection, OnlineStatus, TableLine } from '@/online/connection';
import { useTableChat } from '@/online/tableChat';
import { useCountdown, useOnlineTable } from '@/online/useOnlineTable';
import { colors } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  lobby: LobbyState & { game: PlayerView };
  connection: Connection;
  clockOffset: number;
  status: OnlineStatus;
  /** Leave the lobby and go back to the menu. */
  onLeave: () => void;
  /** The chat at the table. */
  chat?: readonly TableLine[];
  /** At a public table, after its round: find a new table. */
  onPlayAgain?: () => void;
};

/** A game with friends: the same table as against the bots, run by the server. */
export function OnlineTable({ lobby, connection, clockOffset, status, onLeave, chat = [], onPlayAgain }: Props) {
  const t = useT();
  const table = useOnlineTable(lobby, connection, clockOffset);
  const { view } = table;
  const host = lobby.members[lobby.you]!.host;
  const hostName = lobby.members.find((m) => m.host)?.name ?? null;
  const { speech } = useTableChat(lobby, chat);
  const panel = useChatPanel();
  const place = useNoticePlace();
  const nextIn = useCountdown(view.status === 'roundOver' ? lobby.nextRoundAt : null, clockOffset);

  const over = view.status !== 'playing';
  // A public table plays its rounds by itself: then anyone can play again at a new table, or leave.
  const open = lobby.kind === 'public';
  const nextNote = nextIn === null ? t.results.nextSoon : t.results.nextIn(nextIn);
  // A friends match that is over: everyone may ask for a rematch with the same options, and the
  // last one to ask starts it (an older server has no rematch: the leader goes back to the lobby).
  const asked = lobby.rematch;
  const here = lobby.members.filter((m) => !m.bot && m.connected);
  const rematch =
    !open && view.status === 'matchOver' && asked && (lobby.settings.fillWithBots || here.length >= 2)
      ? {
          count: here.filter((m) => asked.includes(m.chatId)).length,
          mine: asked.includes(lobby.members[lobby.you]!.chatId),
        }
      : null;
  const backToLobby = { label: t.results.backToLobby, onPress: () => void connection.next() };
  const note =
    view.status === 'roundOver' ? nextNote : open || host || rematch ? null : t.results.waitingHost(hostName);
  const primary = open
    ? view.status === 'matchOver' && onPlayAgain
      ? { label: t.results.playAgain, onPress: onPlayAgain }
      : null
    : rematch
      ? {
          label: rematch.mine
            ? t.results.rematchAsked(rematch.count, here.length)
            : t.results.rematch(rematch.count, here.length),
          onPress: () => void connection.rematch(),
          quiet: rematch.mine,
        }
      : !host
        ? null
        : view.status === 'roundOver'
          ? { label: t.results.nextNow, onPress: () => void connection.next() }
          : backToLobby;

  return (
    <View style={styles.fill}>
      <GameTable
        table={table}
        onLeave={onLeave}
        speech={speech}
        chatButton={
          <TableChat
            panel={panel}
            lobby={lobby}
            chat={chat}
            onSay={(text) => connection.say(text)}
            onReport={(chatId, why, note, alsoBlock) => connection.report(chatId, why, note, alsoBlock)}
          />
        }
        leaveNote={t.table.leaveNote}
        overlay={
          over && (
            <ResultsOverlay
              view={view}
              names={table.names}
              looks={table.looks}
              primary={primary}
              extra={rematch && host ? backToLobby : null}
              note={note}
              menuLabel={t.common.leave}
              onMenu={onLeave}
            />
          )
        }
      />
      {status !== 'online' ? (
        <TextLimit max={tableTextMax}>
          <View style={place} pointerEvents="none">
            <View style={styles.banner} testID="connection-lost" accessibilityLiveRegion="polite">
              <Text style={styles.bannerText}>{t.table.connectionLost}</Text>
            </View>
          </View>
        </TextLimit>
      ) : (
        !lobby.opponentLeft && <AwayNotice members={lobby.members} you={lobby.you} clockOffset={clockOffset} />
      )}
      {lobby.opponentLeft && (
        <OpponentLeftOverlay
          left={lobby.opponentLeft}
          onChoose={(choice) => void connection.leftChoice(choice)}
          primary={
            open
              ? onPlayAgain
                ? { label: t.results.playAgain, onPress: onPlayAgain }
                : null
              : host
                ? { label: t.results.backToLobby, onPress: () => void connection.next() }
                : null
          }
          onLeave={onLeave}
          leaveLabel={t.common.leave}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  banner: { backgroundColor: colors.danger, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16 },
  bannerText: { color: '#2A2A2A', fontSize: 13, fontWeight: '700', textAlign: 'center' },
});

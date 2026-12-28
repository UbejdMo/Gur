/**
 * Pishpirik with friends: the table model built from what the game server says. The same
 * `PishpirikTable` draws it as draws a game against bots (one table, two sources).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { TURN_SECONDS } from '@gur/pishpirik';
import type { CardId, PlayerView } from '@gur/pishpirik';
import type { Ack } from '@gur/server/protocol';
import type { PishpirikLobbyState } from '@gur/server/pishpirik';
import { pishpirikOnline } from '@/online/connection';
import type { PishpirikSnapshot } from '@/online/connection';
import type { PishpirikTableModel } from '../model';
import { pishpirikRefusal, usePT } from '../strings';
import { useShop } from '@/account';
import type { ThemeId } from '@/cosmetics/themes';

/** The line to Pishpirik on the game server, as it is right now. */
export function usePishpirikOnline(): PishpirikSnapshot {
  return useSyncExternalStore(pishpirikOnline.subscribe, pishpirikOnline.get, pishpirikOnline.get);
}

/** The server's refusal in the player's language. */
export function translated(answer: Ack): Ack {
  return answer.ok ? answer : { ok: false, error: pishpirikRefusal(answer.error) };
}

/** The sides with the most points in the last round: who won a public table's one round. */
export function roundWinners(view: PlayerView): number[] {
  const totals = view.results.at(-1)?.sides.map((s) => s.total) ?? [];
  const best = Math.max(...totals);
  return totals.flatMap((t, side) => (t === best ? [side] : []));
}

/** Changes with every card played or dealt: counts the plays, so the table can tell one from the next. */
function playKey(view: PlayerView): string {
  const inHands = view.players.reduce((n, p) => n + p.cardCount, 0);
  return `${view.roundNumber}:${view.stockCount}:${inHands}:${view.status}`;
}

/** The server's clock, ticking while something on screen counts down. */
function useServerNow(offset: number, ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now() + offset);
    const id = setInterval(tick, 250);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [offset, ticking]);
  return now;
}

export function useOnlinePishpirikTable(
  snapshot: PishpirikSnapshot,
  lobby: PishpirikLobbyState & { game: PlayerView },
): PishpirikTableModel {
  const pt = usePT();
  const view = lobby.game;
  const [selected, setSelected] = useState<CardId | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // A new play: count it, forget the refusal, and drop a picked card that is no longer yours to play.
  const key = playKey(view);
  const [lastKey, setLastKey] = useState(key);
  const [moves, setMoves] = useState(0);
  if (key !== lastKey) {
    setLastKey(key);
    setMoves((m) => m + 1);
    setMessage(null);
    setSelected(null);
  }

  const yourTurn = view.status === 'playing' && view.current === view.seat;
  const counting = (yourTurn && lobby.turnEndsAt !== null) || lobby.nextRoundAt !== null;
  const now = useServerNow(snapshot.clockOffset, counting);
  const secondsLeft =
    yourTurn && lobby.turnEndsAt !== null
      ? Math.max(0, Math.min(TURN_SECONDS, Math.ceil((lobby.turnEndsAt - now) / 1000)))
      : null;
  const nextRoundIn =
    view.status === 'roundOver' && lobby.nextRoundAt !== null
      ? Math.max(0, Math.ceil((lobby.nextRoundAt - now) / 1000))
      : null;
  const host = lobby.members[lobby.you]?.host ?? false;
  const isPublic = lobby.kind === 'public';
  // A short public table plays one round; a game to 121 goes on round after round by itself.
  const oneRound = isPublic && lobby.length !== 'full';

  /** The server's refusal, on the table; with the connection lost, the notice over it says so already. */
  const say = (answer: Ack) => {
    if (!answer.ok && pishpirikOnline.get().status !== 'offline') setMessage(pishpirikRefusal(answer.error));
  };
  // One card at a time: on a slow connection a player taps again before the first tap has shown.
  const playing = useRef(false);
  const play = (card: CardId) => {
    if (playing.current) return;
    playing.current = true;
    setSelected(null);
    void pishpirikOnline.play(card).then((answer) => {
      playing.current = false;
      say(answer);
    });
  };
  const names = useMemo(() => lobby.members.map((m) => m.name), [lobby.members]);
  const avatars = useMemo(() => lobby.members.map((m) => m.avatarUrl), [lobby.members]);
  const looks = useMemo(() => lobby.members.map((m) => m.look ?? null), [lobby.members]);
  const publicIds = useMemo(() => lobby.members.map((m) => m.publicId), [lobby.members]);
  const bots = useMemo(() => lobby.members.map((m) => m.bot), [lobby.members]);
  // Every player sees their own cards (yours from this device: at once when you change them).
  const theme = useShop().loadout.cards as ThemeId;

  return {
    view,
    theme,
    looks,
    publicIds,
    bots,
    names,
    avatars,
    selected: selected !== null && view.hand.includes(selected) ? selected : null,
    message,
    moves,
    secondsLeft,
    totalSeconds: TURN_SECONDS,
    yourTurn,
    tap: (card) => {
      if (!yourTurn) {
        setSelected(card === selected ? null : card);
        return;
      }
      if (card === selected) play(card);
      else setSelected(card);
    },
    play,
    showHidden: () => {
      void pishpirikOnline.showHidden().then(say);
    },
    nextRound: () => void pishpirikOnline.next(),
    // A public table: a new one with whoever is looking. With friends: back to the table's lobby.
    playAgain: isPublic
      ? () => void pishpirikOnline.find(pishpirikOnline.savedName(), lobby.length)
      : () => void pishpirikOnline.next(),
    chat: {
      table: lobby,
      lines: snapshot.chat,
      say: async (text) => translated(await pishpirikOnline.say(text)),
      report: async (chatId, why, note, alsoBlock) =>
        translated(await pishpirikOnline.report(chatId, why, note, alsoBlock)),
    },
    // Nobody leads a public table: its next round starts by itself, and anyone may play again at the end.
    // With friends, the host may hurry the next round, and anyone takes the table back after the game.
    canAdvance: isPublic ? oneRound || view.status === 'over' : host || view.status === 'over',
    nextRoundIn,
    playAgainLabel: isPublic ? pt.newTable : pt.backToLobby,
    plis: lobby.members.flatMap((m, seat) => ((lobby.plis ?? []).includes(m.name) ? [seat] : [])),
    rematch:
      isPublic && (view.status === 'over' || (oneRound && view.status === 'roundOver')) ? rematchOf(lobby) : null,
    tableWinners: oneRound && view.status !== 'playing' ? roundWinners(view) : null,
    notice: snapshot.status === 'offline' ? pt.offline : null,
  };
}

/** Who would play again at this public table: everyone still here must ask, two at least. */
function rematchOf(lobby: PishpirikLobbyState): NonNullable<PishpirikTableModel['rematch']> {
  const asked = lobby.rematch ?? [];
  return {
    ask: () => void pishpirikOnline.rematch(),
    asked: asked.includes(lobby.members[lobby.you]!.chatId),
    count: asked.length,
    of: lobby.members.filter((m) => !m.bot && m.connected).length,
  };
}

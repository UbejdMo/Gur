/**
 * What the Pishpirik table needs, whoever runs the game: a game against bots on this device
 * now, the game server later. The table only ever sees one player's view.
 */
import type { CardId, PlayerView } from '@gur/pishpirik';
import type { Ack } from '@gur/server/protocol';
import type { TableLine } from '@/online/connection';
import type { ChatTable } from '@/online/tableChat';
import type { ThemeId } from '@/cosmetics/themes';
import type { SeatLook } from '@gur/server/protocol';

export type PishpirikTableModel = {
  /** Your view of the game: your own hand, and what everyone can see. */
  view: PlayerView;
  /** The design your cards are drawn in: your own (every player sees their own); Classic if left out. */
  theme?: ThemeId;
  /**
   * What each seat brings, seen by everyone: picture, frame, chat bubble, title, #owner, and the
   * cards shown when they win. Null for guests and bots; left out, nobody has one.
   */
  looks?: readonly (SeatLook | null)[];
  /** Each seat's eight-digit id (signed-in players online), to open their player card. */
  publicIds?: readonly (string | null)[];
  /** Which seats a bot plays, online: then every seat opens a player card (a guest's and a bot's have no stats), as in Gur. */
  bots?: readonly boolean[];
  /** The name shown for each seat. */
  names: readonly string[];
  /** A picture for each seat, where the player has one. */
  avatars?: readonly (string | null)[];
  /** The card picked in your hand. */
  selected: CardId | null;
  /** Why your last move was refused, if it was. */
  message: string | null;
  /** Counts the cards played, so the table can tell one play from the next (for the pishpirik banner). */
  moves: number;
  /** Seconds left for your turn while your clock runs. */
  secondsLeft: number | null;
  totalSeconds: number;
  yourTurn: boolean;

  /** First tap picks a card, a second tap on it plays it. */
  tap: (card: CardId) => void;
  play: (card: CardId) => void;
  showHidden: () => void;
  nextRound: () => void;
  playAgain: () => void;

  // ---------- online only: a game against bots leaves these out ----------

  /** The chat at the table, with whoever is at it. */
  chat?: {
    table: ChatTable;
    lines: readonly TableLine[];
    say: (text: string) => Promise<Ack>;
    report: (chatId: string, why: string, note: string, alsoBlock: boolean) => Promise<Ack>;
  };
  /** Whether you may start the next round (online: the host) or go back to the table after the game (anyone). Default yes. */
  canAdvance?: boolean;
  /** Seconds until the next round starts by itself, while the results are up; null otherwise. */
  nextRoundIn?: number | null;
  /** What "Play again" says at the end of the game (online: back to the table, or a new table). */
  playAgainLabel?: string;
  /**
   * A public table whose game is over: playing again with the same players, at the same table.
   * `count` of the `of` players still at the table have asked; `asked`: you are one of them.
   */
  rematch?: { ask: () => void; asked: boolean; count: number; of: number } | null;
  /** The seats wearing the plis: the winners of the last game at this table. */
  plis?: readonly number[];
  /**
   * The bots game only: holds the bots and your clock (while the deck is being cut at the start
   * of a round). Online the game never waits.
   */
  hold?: (on: boolean) => void;
  /** The bots game: the deck is cut before every round, and the table waits for it. */
  cut?: boolean;
  /** Something wrong with the connection, shown over the table. */
  notice?: string | null;
  /**
   * A public table plays one round: once it is over, the sides with the most points that round.
   * The results then show the winner, as at the end of a game. Null until then.
   */
  tableWinners?: number[] | null;
};

/**
 * Where the other players sit, seen from your seat. Play runs counter-clockwise, so the next
 * player is on your right. With two players the other sits across; with three nobody does.
 */
export function seatsAround(
  you: number,
  count: number,
): { right: number | null; across: number | null; left: number | null } {
  const at = (steps: number) => (you + steps) % count;
  if (count === 2) return { right: null, across: at(1), left: null };
  if (count === 3) return { right: at(1), across: null, left: at(2) };
  return { right: at(1), across: at(2), left: at(3) };
}

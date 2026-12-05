/**
 * What the Pishpirik table needs, whoever runs the game: a game against bots on this device
 * now, the game server later. The table only ever sees one player's view.
 */
import type { CardId, PlayerView } from '@gur/pishpirik';

export type PishpirikTableModel = {
  /** Your view of the game: your own hand, and what everyone can see. */
  view: PlayerView;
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

/**
 * A player whose app goes away during a game (closed, or the connection lost; not the Leave
 * button) keeps their seat for AWAY_GRACE_MS: their turns run on the normal clock meanwhile, so
 * coming back is as if they never went. After that they are gone:
 *
 * - at a table of three or four, the game carries on and plays their turns for them;
 * - in a two-player game, it waits, and the player still here chooses: end the game and take the
 *   win, or play on against a bot in the empty seat (after LEFT_ANSWER_MS without an answer, the
 *   bot). If the player who went comes back first, the game carries on as before.
 *
 * The Leave button is going for good: in a two-player game the question comes at once.
 * Both games' lobbies (Gur's `Lobby`, `PishpirikLobby`) follow this.
 */
import type { SignedInPlayer } from './lobby';
import type { LeftChoice } from './protocol';

export const AWAY_GRACE_MS = 20_000;
/**
 * How long the player still here has to choose before the game plays on with a bot by itself:
 * an app from before this question cannot show it, and a player may have walked away too.
 */
export const LEFT_ANSWER_MS = 60_000;

/** The answer from the app, checked: null for anything else. */
export function leftChoiceOf(value: unknown): LeftChoice | null {
  return value === 'end' || value === 'bot' ? value : null;
}

/**
 * Where coins will be paid when a two-player game is ended because the other player went: the
 * winner (null for a guest). Coins do not exist yet; this is the one place to connect them.
 */
export function payWalkover(winner: SignedInPlayer | null): void {
  void winner;
}

/**
 * A player who goes from a game that is still on keeps their seat for AWAY_GRACE_MS, however they
 * went: their app closed, the connection lost, or with the Leave button, which people press by
 * accident too (`stepAway`). Their turns run on the normal clock meanwhile, so coming back is as if
 * they never went. After that they are gone:
 *
 * - at a table of three or four, the game carries on and plays their turns for them;
 * - in a two-player game, it waits, and the player still here chooses: end the game and take the
 *   win, or play on against a bot in the empty seat (after LEFT_ANSWER_MS without an answer, the
 *   bot).
 *
 * Whoever pressed Leave is gone for good then. An app that went away may only be a phone without a
 * signal: that player can still come back while the game is on, and in a two-player game until the
 * other one has chosen; then the game carries on as before.
 *
 * Sitting down at another table gives the seat up at once (`giveUpSeat` in seats.ts). Before a game,
 * and once it is over, leaving is leaving: nobody waits, and nobody is asked anything.
 * Both games' lobbies (Gur's `Lobby`, `PishpirikLobby`) follow this.
 */
import type { LeftChoice } from './protocol';

export const AWAY_GRACE_MS = 30_000;
/**
 * How long the player still here has to choose before the game plays on with a bot by itself:
 * an app from before this question cannot show it, and a player may have walked away too.
 */
export const LEFT_ANSWER_MS = 60_000;

/** The answer from the app, checked: null for anything else. */
export function leftChoiceOf(value: unknown): LeftChoice | null {
  return value === 'end' || value === 'bot' ? value : null;
}

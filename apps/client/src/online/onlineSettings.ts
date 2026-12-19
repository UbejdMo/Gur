/**
 * The choices for Play online, remembered on this device: 12-13-1, and how many rounds (1, 3
 * or 5). Players are only matched with players who made the same choices.
 */
const KEY = 'gur.online';

export type OnlineRounds = 1 | 3 | 5;
export type OnlineChoice = { aceHigh: boolean; rounds: OnlineRounds };

export function loadOnlineChoice(): OnlineChoice {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as {
      aceHigh?: unknown;
      rounds?: unknown;
    } | null;
    return {
      aceHigh: typeof saved?.aceHigh === 'boolean' ? saved.aceHigh : true,
      // One round, as before the choice existed.
      rounds: saved?.rounds === 3 || saved?.rounds === 5 ? saved.rounds : 1,
    };
  } catch {
    // Storage can be blocked (private browsing): allowed, one round, like everywhere else.
    return { aceHigh: true, rounds: 1 };
  }
}

export function saveOnlineChoice(choice: OnlineChoice): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Not remembered this time.
  }
}

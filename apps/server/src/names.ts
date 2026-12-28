/** The names guests play under. A signed-in player's name comes from their account, checked by the database. */
import { LobbyError, cleanName } from './lobby';

/** The same words as `name_refused` in supabase/migrations/0014_safer_accounts.sql. */
const NOT_FOR_PLAYERS = new Set([
  ...['admin', 'administrator', 'administratori', 'moderator', 'moderatori', 'mod', 'support'],
  ...['staff', 'official', 'zyrtar', 'owner', 'system', 'bot'],
]);

/**
 * Whether a name could pass for the game itself, its owners or a bot, or is written in two alphabets
 * to look like somebody else's (a Cyrillic "а" in "Аna").
 */
export function passesForAnother(name: string): boolean {
  const low = name.toLowerCase();
  if (low.replace(/[^\p{L}]/gu, '').includes('gurik')) return true;
  if (low.split(/[^\p{L}]+/u).some((word) => NOT_FOR_PLAYERS.has(word))) return true;
  return /\p{Script=Latin}/u.test(name) && /[\p{Script=Greek}\p{Script=Cyrillic}]/u.test(name);
}

/**
 * The name a guest typed, cleaned (`cleanName`). Refused when it could pass for another, or when the
 * owner's list of bad words would star it out in the chat (`starOut`): a name is on everyone's screen.
 */
export async function guestName(raw: unknown, starOut: (text: string) => Promise<string>): Promise<string> {
  const name = cleanName(raw);
  if (passesForAnother(name) || (await starOut(name)) !== name) throw new LobbyError('Please choose another name');
  return name;
}

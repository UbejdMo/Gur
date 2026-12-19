/** A waiting public table, in either game, as far as asking to start now goes. */
type WaitingTable = {
  startsAt: number | null;
  startVotes?: string[];
  you: number;
  members: readonly { chatId: string; connected: boolean; bot: boolean }[];
};

/**
 * How many of the players at a waiting public table asked to start now, out of how many are
 * there, and whether you did. Null when there is nothing to ask: a player alone (no clock yet),
 * or an older server that has no votes.
 */
export function startVotesAt(table: WaitingTable): { asked: number; here: number; mine: boolean } | null {
  const votes = table.startVotes;
  if (!votes || table.startsAt === null) return null;
  const here = table.members.filter((m) => m.connected && !m.bot);
  if (here.length < 2) return null;
  return {
    asked: here.filter((m) => votes.includes(m.chatId)).length,
    here: here.length,
    mine: votes.includes(table.members[table.you]?.chatId ?? ''),
  };
}

import { createGameServer } from './server';
import { supabaseFriendsCheck, supabaseLooks, supabaseRecorder, supabaseTableTools, supabaseVerifier } from './verify';

// The host sets PORT. ALLOWED_ORIGINS is a comma-separated list of web addresses that may
// connect (for example https://ubejdmo.github.io); without it any address may.
const port = Number(process.env.PORT ?? 3001);
const origins = process.env.ALLOWED_ORIGINS?.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// With SUPABASE_URL and SUPABASE_KEY (the project's publishable key) set, players who signed
// in are checked against that project. Without them everybody plays as a guest.
const { SUPABASE_URL, SUPABASE_KEY } = process.env;
const accounts = SUPABASE_URL && SUPABASE_KEY;
const verify = accounts ? supabaseVerifier(SUPABASE_URL, SUPABASE_KEY) : undefined;
// Only friends can be invited into a lobby; the friends list lives in the same project.
const areFriends = accounts ? supabaseFriendsCheck(SUPABASE_URL, SUPABASE_KEY) : undefined;

// The chat at a table: bad words starred out, and reports and blocks, through the same project.
const table = accounts ? supabaseTableTools(SUPABASE_URL, SUPABASE_KEY) : undefined;

// What players use and have earned (their avatar, frame, title...), shown at the table.
const lookUp = accounts ? supabaseLooks(SUPABASE_URL, SUPABASE_KEY) : undefined;

// Coins and stats: games are recorded with the project's secret key, which only this server
// holds (SUPABASE_SECRET_KEY, set in the host's settings, never in the repository). Without it
// games pay nothing.
const { SUPABASE_SECRET_KEY } = process.env;
const record = SUPABASE_URL && SUPABASE_SECRET_KEY ? supabaseRecorder(SUPABASE_URL, SUPABASE_SECRET_KEY) : undefined;

// How long a public table waits for four players (30 seconds unless MATCH_WAIT_SECONDS says otherwise; tests wait less).
const waitSeconds = Number(process.env.MATCH_WAIT_SECONDS);
const lobby = waitSeconds > 0 ? { matchWaitMs: waitSeconds * 1000 } : undefined;

// Render puts Cloudflare in front of the server, which always writes the player's own address into this
// header itself (a player could write anything into the better known X-Forwarded-For). RENDER is set there.
const addressHeader = process.env.RENDER ? 'cf-connecting-ip' : undefined;

const server = createGameServer({
  addressHeader,
  corsOrigin: origins?.length ? origins : '*',
  verify,
  areFriends,
  ...table,
  lookUp,
  record,
  lobby,
});
server.http.listen(port, () => {
  process.stdout.write(
    `Gurik game server listening on port ${port} (${verify ? 'accounts on' : 'guests only'}${record ? ', coins on' : ''})\n`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}

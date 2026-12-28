/**
 * A stand-in for the Supabase project, for the browser tests only. It answers the few
 * requests the app and the game server make: the trip to "Google" and back, exchanging the
 * code for a sign-in, who a token belongs to, and reading and renaming profiles.
 *
 * Nobody types a password: every trip to "Google" comes back as a brand-new player.
 * Everything is kept in memory and is gone when the tests end.
 */
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 3191);

/** @typedef {{ id: string, public_id: string, username: string, avatar_url: string | null }} Profile */
/** @type {Map<string, Profile>} */
const profiles = new Map();
/** Codes handed out on the way back from "Google": code -> who, and the challenge to answer. */
const codes = new Map();
/** Sign-in tokens -> user id. */
const tokens = new Map();
/** Friend requests and friendships: who asked whom, and whether it was accepted. */
let friendships = [];
/** Blocks (who blocked whom), messages, and reports, as in supabase/migrations/0004_messages.sql. */
let blocks = [];
let messages = [];
const reports = [];
let messageId = 1;
/** Messages each player deleted for themselves: "player:message id". */
const hides = new Set();
const blockedBetween = (a, b) =>
  blocks.some((k) => (k.blocker === a && k.blocked === b) || (k.blocker === b && k.blocked === a));
const friendsWith = (a, b) =>
  friendships.some(
    (f) => f.accepted && ((f.requester === a && f.addressee === b) || (f.requester === b && f.addressee === a)),
  );
let players = 0;
/**
 * FAKE_OWNERS=1 makes every player an owner (#owner: every design) with the title that is longest in Albanian,
 * to look at the premium designs and at what players bring to a table.
 */
const OWNERS = process.env.FAKE_OWNERS === '1';
/** The players a test gave a title and #owner (`/test/player`). */
const grown = new Map();
/** Each player's coins, items and what they use (the shop). */
const wallets = new Map();
const walletOf = (id) => {
  if (!wallets.has(id)) wallets.set(id, { coins: 20000, owned: new Set(), loadout: {}, daily: false });
  return wallets.get(id);
};

/** Today's missions for a wallet, as my_missions answers them. */
const missionsOf = (w) =>
  [
    { id: 'bots3', goal: 3, progress: Math.min(3, w.practice ?? 0), reward: 20 },
    { id: 'win1', goal: 1, progress: 0, reward: 40 },
    { id: 'closes2', goal: 2, progress: 0, reward: 40 },
  ].map((m) => ({ ...m, claimed: (w.claimed ?? []).includes(m.id) }));

/** Wins on the leaderboards (0011_leaderboards.sql), the same this week and of all time: "Taken" has a few. */
const boardWins = new Map([['00000000-0000-4000-8000-000000000001', { gur: 3, pishpirik: 1 }]]);

// A name that is always taken, for the "somebody already has that name" case.
profiles.set('00000000-0000-4000-8000-000000000001', {
  id: '00000000-0000-4000-8000-000000000001',
  public_id: '10000001',
  username: 'Taken',
  avatar_url: null,
});

const base64url = (value) => Buffer.from(value).toString('base64url');

function newToken(userId) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
    base64url(JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated', exp: expires })),
    base64url(randomUUID()),
  ].join('.');
  tokens.set(token, userId);
  return { token, expires };
}

const userOf = (request) => tokens.get((request.headers.authorization ?? '').replace(/^Bearer /, '')) ?? null;

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

async function bodyOf(request) {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
}

/** Answers with one row or a list, whichever was asked for (the way PostgREST does). */
function sendRows(request, response, rows) {
  if (!(request.headers.accept ?? '').includes('vnd.pgrst.object')) return send(response, 200, rows);
  if (rows.length === 1) return send(response, 200, rows[0]);
  return send(response, 406, { code: 'PGRST116', message: 'The result contains 0 rows', details: null, hint: null });
}

const server = createServer((request, response) => {
  void (async () => {
    const url = new URL(request.url ?? '/', `http://localhost:${port}`);
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', request.headers['access-control-request-headers'] ?? '*');
    if (request.method === 'OPTIONS') return send(response, 204);
    if (url.pathname === '/health') return send(response, 200, { ok: true });

    // The trip to "Google": a new player is made, and the browser is sent back with a code.
    if (url.pathname === '/auth/v1/authorize') {
      // The app must ask Google to let the player choose the account, or after signing out
      // they could only ever come back as the same one.
      if (url.searchParams.get('prompt') !== 'select_account') {
        return send(response, 400, { message: 'The app did not ask Google to let the player choose the account' });
      }
      const back = new URL(url.searchParams.get('redirect_to') ?? '');
      const id = randomUUID();
      players += 1;
      profiles.set(id, {
        id,
        public_id: String(20000000 + players),
        username: `Ana${1000 + players}`,
        avatar_url: 'https://pictures.test/ana.png',
      });
      const code = randomUUID();
      codes.set(code, { id, challenge: url.searchParams.get('code_challenge') });
      back.searchParams.set('code', code);
      response.writeHead(302, { Location: back.toString() });
      return response.end();
    }

    // The code is exchanged for a sign-in; it only works with the secret the challenge was made from.
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      const { auth_code: code, code_verifier: verifier } = await bodyOf(request);
      const pending = codes.get(code);
      codes.delete(code);
      const answer = createHash('sha256')
        .update(String(verifier ?? ''))
        .digest('base64url');
      if (!pending || pending.challenge !== answer) {
        return send(response, 400, { code: 400, error_code: 'flow_state_not_found', msg: 'Invalid code' });
      }
      const { token, expires } = newToken(pending.id);
      const user = { id: pending.id, aud: 'authenticated', role: 'authenticated', email: 'ana@example.com' };
      return send(response, 200, {
        access_token: token,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: expires,
        refresh_token: randomUUID(),
        user,
      });
    }

    if (url.pathname === '/auth/v1/user') {
      const id = userOf(request);
      if (!id) return send(response, 401, { code: 401, error_code: 'bad_jwt', msg: 'Invalid token' });
      return send(response, 200, { id, aud: 'authenticated', role: 'authenticated', email: 'ana@example.com' });
    }

    if (url.pathname === '/auth/v1/logout') {
      tokens.delete((request.headers.authorization ?? '').replace(/^Bearer /, ''));
      return send(response, 204);
    }

    if (url.pathname === '/rest/v1/profiles') {
      const id = (url.searchParams.get('id') ?? '').replace(/^eq\./, '');
      const row = profiles.get(id);
      if (request.method === 'GET') return sendRows(request, response, row ? [row] : []);

      if (request.method === 'PATCH') {
        // A player may change only their own row, as the database's rules say.
        if (!row || userOf(request) !== id) return sendRows(request, response, []);
        const { username } = await bodyOf(request);
        const refuse = (code, message) => send(response, code === '23505' ? 409 : 400, { code, message });
        if (typeof username !== 'string' || !/^[\p{L}\p{N}_]{3,16}$/u.test(username)) {
          return refuse('23514', 'new row violates check constraint "profiles_username_shape"');
        }
        const lower = username.toLowerCase();
        // A name nobody may have (0014_safer_accounts.sql): the app knows the answer by its code.
        if (/gurik/.test(lower) || lower.split(/[_\d]+/).includes('admin')) {
          return refuse('GK001', 'That name cannot be used');
        }
        if ([...profiles.values()].some((p) => p.id !== id && p.username.toLowerCase() === lower)) {
          return refuse('23505', 'duplicate key value violates unique constraint "profiles_username_unique"');
        }
        row.username = username;
        return sendRows(request, response, [row]);
      }
    }

    // Friends: the same four functions as in supabase/migrations/0003_friends.sql, in short.
    if (url.pathname.startsWith('/rest/v1/rpc/') && url.pathname.includes('friend')) {
      const me = userOf(request);
      if (!me) return send(response, 401, { code: '42501', message: 'permission denied' });
      const { who } = await bodyOf(request);
      const between = (other) =>
        friendships.find(
          (f) => (f.requester === me && f.addressee === other) || (f.requester === other && f.addressee === me),
        );
      switch (url.pathname.split('/').pop()) {
        case 'my_friends':
          return send(
            response,
            200,
            friendships
              .filter((f) => f.requester === me || f.addressee === me)
              .map((f) => ({
                ...profiles.get(f.requester === me ? f.addressee : f.requester),
                state: f.accepted ? 'friend' : f.addressee === me ? 'incoming' : 'outgoing',
              })),
          );
        case 'add_friend': {
          const wanted = String(who ?? '')
            .trim()
            .toLowerCase();
          const them = [...profiles.values()].find(
            (p) => p.public_id === wanted || p.username.toLowerCase() === wanted,
          );
          const answer = (status) => send(response, 200, [{ status, username: them?.username ?? null }]);
          if (!them) return answer('not_found');
          if (them.id === me) return answer('yourself');
          if (blocks.some((k) => k.blocker === me && k.blocked === them.id)) return answer('blocked');
          if (blocks.some((k) => k.blocker === them.id && k.blocked === me)) {
            return send(response, 200, [{ status: 'not_found', username: null }]);
          }
          const row = between(them.id);
          if (row?.accepted) return answer('already');
          if (row?.requester === me) return answer('waiting');
          if (row) {
            row.accepted = true;
            return answer('friends');
          }
          friendships.push({ requester: me, addressee: them.id, accepted: false });
          return answer('sent');
        }
        case 'accept_friend': {
          const row = friendships.find((f) => f.requester === who && f.addressee === me);
          if (row) row.accepted = true;
          return send(response, 204);
        }
        case 'remove_friend':
          friendships = friendships.filter((f) => f !== between(who));
          return send(response, 204);
      }
    }

    // The chat at a table (0005_table_chat.sql): anyone may have words starred out; reports
    // from a table carry what the player said there.
    if (url.pathname === '/rest/v1/rpc/star_out') {
      const { message } = await bodyOf(request);
      return send(response, 200, String(message ?? '').replace(/\bdarn\b/gi, '****'));
    }
    if (url.pathname === '/rest/v1/rpc/report_table_player') {
      const me = userOf(request);
      if (!me) return send(response, 401, { code: '42501', message: 'permission denied' });
      const args = await bodyOf(request);
      const reasons = ['harassment', 'hate', 'spam', 'name_or_picture', 'cheating', 'other'];
      if (!reasons.includes(args.why)) return send(response, 200, 'invalid');
      if (!profiles.has(args.who)) return send(response, 200, 'not_found');
      reports.push({
        reporter: me,
        reported: args.who,
        reason: args.why,
        details: args.note ?? null,
        table_chat: args.said,
      });
      return send(response, 200, 'sent');
    }

    // Messages, blocking and reporting, in short.
    const messageCalls = [
      'send_message',
      'conversation',
      'mark_read',
      'my_conversations',
      'unsend_message',
      'hide_message',
      'hide_conversation',
      'block_player',
      'unblock_player',
      'my_blocks',
      'report_player',
    ];
    const call = url.pathname.startsWith('/rest/v1/rpc/') ? url.pathname.split('/').pop() : '';
    if (messageCalls.includes(call)) {
      const me = userOf(request);
      if (!me) return send(response, 401, { code: '42501', message: 'permission denied' });
      const args = await bodyOf(request);
      const shown = (m) => !hides.has(`${me}:${m.id}`);
      const ours = (other) => (m) =>
        ((m.sender === me && m.recipient === other) || (m.sender === other && m.recipient === me)) && shown(m);
      const asLine = (m) => ({
        id: m.id,
        from_me: m.sender === me,
        body: m.body,
        created_at: m.created_at,
        read_at: m.read_at,
      });
      switch (call) {
        case 'send_message': {
          const body = String(args.message ?? '').trim();
          const answer = (status, row = {}) =>
            send(response, 200, [{ status, id: null, body: null, created_at: null, ...row }]);
          if (!body) return answer('empty');
          if (body.length > 500) return answer('too_long');
          if (!friendsWith(me, args.to_player) || blockedBetween(me, args.to_player)) return answer('not_friends');
          const m = {
            id: messageId++,
            sender: me,
            recipient: args.to_player,
            body,
            created_at: new Date().toISOString(),
            read_at: null,
          };
          messages.push(m);
          return answer('sent', { id: m.id, body: m.body, created_at: m.created_at });
        }
        case 'conversation':
          return send(
            response,
            200,
            messages
              .filter(ours(args.other))
              .filter((m) => args.before_id === null || args.before_id === undefined || m.id < args.before_id)
              .sort((a, b) => b.id - a.id)
              .slice(0, args.max_rows ?? 50)
              .map(asLine),
          );
        case 'mark_read':
          for (const m of messages)
            if (m.sender === args.other && m.recipient === me && !m.read_at) m.read_at = new Date().toISOString();
          return send(response, 204);
        case 'my_conversations': {
          const last = new Map();
          for (const m of messages) {
            if ((m.sender !== me && m.recipient !== me) || !shown(m)) continue;
            const other = m.sender === me ? m.recipient : m.sender;
            if (!last.has(other) || last.get(other).id < m.id) last.set(other, m);
          }
          return send(
            response,
            200,
            [...last.entries()]
              .filter(([other]) => profiles.has(other) && !blocks.some((k) => k.blocker === me && k.blocked === other))
              .map(([other, m]) => ({
                ...profiles.get(other),
                last_body: m.body,
                last_at: m.created_at,
                last_from_me: m.sender === me,
                unread: messages.filter((u) => u.sender === other && u.recipient === me && !u.read_at && shown(u))
                  .length,
              }))
              .sort((a, b) => b.last_at.localeCompare(a.last_at)),
          );
        }
        case 'unsend_message': {
          const at = messages.findIndex((m) => m.id === args.message_id && m.sender === me);
          if (at >= 0) messages.splice(at, 1);
          return send(response, 200, at >= 0);
        }
        case 'hide_message': {
          const mine = messages.some((m) => m.id === args.message_id && (m.sender === me || m.recipient === me));
          if (mine) hides.add(`${me}:${args.message_id}`);
          return send(response, 200, mine);
        }
        case 'hide_conversation': {
          let hidden = 0;
          for (const m of messages) {
            const between =
              (m.sender === me && m.recipient === args.other) || (m.sender === args.other && m.recipient === me);
            if (between && !hides.has(`${me}:${m.id}`)) {
              hides.add(`${me}:${m.id}`);
              hidden++;
            }
          }
          return send(response, 200, hidden);
        }
        case 'block_player':
          if (
            args.who !== me &&
            profiles.has(args.who) &&
            !blocks.some((k) => k.blocker === me && k.blocked === args.who)
          ) {
            blocks.push({ blocker: me, blocked: args.who });
          }
          friendships = friendships.filter(
            (f) =>
              !((f.requester === me && f.addressee === args.who) || (f.requester === args.who && f.addressee === me)),
          );
          return send(response, 204);
        case 'unblock_player':
          blocks = blocks.filter((k) => !(k.blocker === me && k.blocked === args.who));
          return send(response, 204);
        case 'my_blocks':
          return send(
            response,
            200,
            blocks
              .filter((k) => k.blocker === me)
              .map((k) => profiles.get(k.blocked))
              .filter(Boolean),
          );
        case 'report_player': {
          const reasons = ['harassment', 'hate', 'spam', 'name_or_picture', 'cheating', 'other'];
          if (!reasons.includes(args.why)) return send(response, 200, 'invalid');
          if (!profiles.has(args.who)) return send(response, 200, 'not_found');
          reports.push({ reporter: me, reported: args.who, reason: args.why, details: args.note ?? null });
          return send(response, 200, 'sent');
        }
      }
    }

    // What the browser tests may look at: the reports made so far.
    if (url.pathname === '/test/reports') return send(response, 200, reports);
    // For the tests: a player as they are after a long time here (a name, a title, #owner, a frame).
    if (url.pathname === '/test/player' && request.method === 'POST') {
      const { publicId, username, title, owner, frame } = await bodyOf(request);
      const p = [...profiles.values()].find((x) => x.public_id === publicId);
      if (!p) return send(response, 404, { message: 'No such player' });
      p.username = username;
      grown.set(p.id, { title, owner });
      walletOf(p.id).loadout.frame = frame;
      return send(response, 200, { ok: true });
    }

    // A player deletes their own account: the profile goes, and their sign-ins stop working.
    // The shop, as in supabase/migrations/0009_shop.sql, in short. Every new player starts with
    // 20,000 coins here, so the tests can buy; the catalogue is left to the app's own prices.
    // The leaderboards, as in supabase/migrations/0011_leaderboards.sql, in short.
    if (call === 'leaderboard') {
      const args = await bodyOf(request);
      const me = userOf(request);
      const { board_game: game, board_period: period, board_scope: scope } = args;
      if (
        !['gur', 'pishpirik'].includes(game) ||
        !['week', 'all'].includes(period) ||
        !['everyone', 'friends'].includes(scope)
      )
        return send(response, 400, { code: '22023', message: 'Unknown leaderboard' });
      if (scope === 'friends' && !me) return send(response, 401, { code: '28000', message: 'Sign in first' });
      const winsOf = (id) => boardWins.get(id)?.[game] ?? 0;
      const who =
        scope === 'friends'
          ? [me, ...[...profiles.keys()].filter((id) => id !== me && friendsWith(me, id))]
          : [...profiles.keys()].filter((id) => winsOf(id) > 0);
      const ranked = who
        .map((id) => profiles.get(id))
        .filter(Boolean)
        .sort((a, b) => winsOf(b.id) - winsOf(a.id) || a.username.localeCompare(b.username));
      const rowOf = (p) => ({
        rank: 1 + ranked.filter((q) => winsOf(q.id) > winsOf(p.id)).length,
        publicId: p.public_id,
        username: p.username,
        avatarUrl: p.avatar_url,
        avatar: walletOf(p.id).loadout.avatar ?? 'classic',
        frame: walletOf(p.id).loadout.frame ?? 'classic',
        owner: OWNERS,
        wins: winsOf(p.id),
        played: winsOf(p.id),
        you: p.id === me,
      });
      const mine = ranked.find((p) => p.id === me);
      return send(response, 200, { rows: ranked.slice(0, 50).map(rowOf), you: mine ? rowOf(mine) : null });
    }

    const shopCalls = [
      'shop_catalogue',
      'my_shop',
      'buy_with_coins',
      'use_item',
      'use_set',
      'claim_daily',
      'claim_practice',
      'player_card',
      'my_missions',
      'claim_mission',
    ];
    if (shopCalls.includes(call)) {
      const args = await bodyOf(request);
      if (call === 'shop_catalogue') return send(response, 200, []);
      if (call === 'player_card') {
        const p = [...profiles.values()].find((x) => x.public_id === args.player_public_id);
        if (!p) return send(response, 200, null);
        const w = walletOf(p.id);
        const { title, owner } = grown.get(p.id) ?? { title: OWNERS ? 'pro' : 'beginner', owner: OWNERS };
        const game = { played: 0, won: 0, bestStreak: 0, counts: {}, title };
        return send(response, 200, {
          username: p.username,
          publicId: p.public_id,
          avatarUrl: p.avatar_url,
          owner,
          loadout: w.loadout,
          games: { gur: game, pishpirik: game },
          achievements: [],
        });
      }
      const me = userOf(request);
      if (!me) return send(response, 401, { code: '42501', message: 'permission denied' });
      const w = walletOf(me);
      const prices = {
        cards: 4000,
        tiles: 4000,
        table: 5000,
        rack: 3000,
        frame: 3000,
        chat: 2000,
        avatar: 1500,
        set: 16000,
      };
      const premium = [
        'kosovoDiamond',
        'eagleDiamond',
        'obsidianElite',
        'royalGoldLuxe',
        'emeraldRoyal',
        'infernoOnyx',
        'allPremium',
      ];
      switch (call) {
        case 'my_shop':
          return send(response, 200, {
            coins: w.coins,
            owner: OWNERS,
            owned: [...w.owned],
            loadout: w.loadout,
            dailyStreak: 0,
            dailyWaiting: !w.daily,
            dailyDay: 1,
            dailyNext: 10,
          });
        case 'buy_with_coins': {
          const [kind, design] = String(args.item_id).split(':');
          if (!(kind in prices)) return send(response, 200, 'unknown');
          if (premium.includes(design)) return send(response, 200, 'notForCoins');
          const items =
            kind === 'set'
              ? ['cards', 'tiles', 'table', 'rack', 'frame', 'chat'].map((k) => `${k}:${design}`)
              : [args.item_id];
          if (items.every((i) => w.owned.has(i))) return send(response, 200, 'owned');
          if (w.coins < prices[kind]) return send(response, 200, 'notEnough');
          w.coins -= prices[kind];
          for (const i of items) w.owned.add(i);
          return send(response, 200, 'ok');
        }
        case 'use_item': {
          if (!OWNERS && args.design !== 'classic' && !w.owned.has(`${args.kind}:${args.design}`))
            return send(response, 200, false);
          w.loadout[args.kind] = args.design;
          return send(response, 200, true);
        }
        case 'use_set': {
          const pieces = ['cards', 'tiles', 'table', 'rack', 'frame', 'chat'];
          if (!OWNERS && args.design !== 'classic' && !pieces.every((k) => w.owned.has(`${k}:${args.design}`)))
            return send(response, 200, false);
          for (const k of pieces) w.loadout[k] = args.design;
          return send(response, 200, true);
        }
        case 'claim_daily':
          if (w.daily) return send(response, 200, 0);
          w.daily = true;
          w.coins += 10;
          return send(response, 200, 10);
        case 'claim_practice':
          w.coins += 5;
          w.practice = (w.practice ?? 0) + 1;
          return send(response, 200, 5);
        // The missions (0012_missions.sql), in short: always these three; the bots one counts the
        // games against bots the app was paid for, the others stay at nothing.
        case 'my_missions':
          return send(response, 200, { day: new Date().toISOString().slice(0, 10), missions: missionsOf(w) });
        case 'claim_mission': {
          const m = missionsOf(w).find((x) => x.id === args.mission);
          if (!m || m.claimed || m.progress < m.goal) return send(response, 200, 0);
          w.claimed = [...(w.claimed ?? []), m.id];
          w.coins += m.reward;
          return send(response, 200, m.reward);
        }
      }
    }

    if (url.pathname === '/rest/v1/rpc/delete_account' && request.method === 'POST') {
      const id = userOf(request);
      if (!id) return send(response, 401, { code: '42501', message: 'permission denied for function delete_account' });
      profiles.delete(id);
      friendships = friendships.filter((f) => f.requester !== id && f.addressee !== id);
      blocks = blocks.filter((k) => k.blocker !== id && k.blocked !== id);
      messages = messages.filter((m) => m.sender !== id && m.recipient !== id);
      for (const [token, owner] of tokens) if (owner === id) tokens.delete(token);
      return send(response, 204);
    }

    return send(response, 404, { message: `Not part of the stand-in: ${request.method} ${url.pathname}` });
  })().catch((error) => send(response, 500, { message: String(error) }));
});

server.listen(port, () => process.stdout.write(`Stand-in Supabase on port ${port}\n`));

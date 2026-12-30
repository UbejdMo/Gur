import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@gur/engine';
import type { Game, RoundResult } from '@gur/engine';
import { Lobby, realScheduler } from '../src/lobby';
import type { LobbyConfig, SignedInPlayer } from '../src/lobby';
import { PishpirikLobby } from '../src/pishpirik/lobby';
import type { PishpirikLobbyConfig } from '../src/pishpirik/lobby';
import { COINS, gurRound, lookOf, pishpirikGame, seatLook } from '../src/rewards';
import type { GameReport } from '../src/rewards';
import { supabaseLooks, supabaseRecorder } from '../src/verify';

const ana: SignedInPlayer = { userId: 'user-ana', username: 'Ana', publicId: '11111111', avatarUrl: null };
const ben: SignedInPlayer = { userId: 'user-ben', username: 'Ben', publicId: '22222222', avatarUrl: null };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('what a game pays', () => {
  const round = (over: Partial<RoundResult>): RoundResult => ({
    round: 1,
    reason: 'close',
    winners: [0],
    scores: [-10, 30],
    double: false,
    ...over,
  });
  const game = (indicatorTakenBy: number | null) => ({ round: { number: 1, indicatorTakenBy } }) as unknown as Game;

  it('Gur: 10 a round, +20 for closing, +15 more for a double, +25 more for seven pairs or a mosaic', () => {
    expect(gurRound(game(null), round({}), 1)).toEqual({ coins: 10, counts: {} });
    expect(gurRound(game(null), round({ closingHand: { kind: 'melds', groups: [] } }), 0)).toEqual({
      coins: 30,
      counts: { closes: 1 },
    });
    expect(gurRound(game(null), round({ double: true }), 0)).toEqual({ coins: 45, counts: { closes: 1, doubles: 1 } });
    expect(gurRound(game(0), round({ closingHand: { kind: 'sevenPairs' } }), 0)).toEqual({
      coins: 55,
      counts: { closes: 1, sevenPairs: 1, indicator: 1 },
    });
    expect(gurRound(game(null), round({ closingHand: { kind: 'mosaic' }, double: true }), 0).coins).toBe(70);
    // the middle ran out: nobody closed
    expect(gurRound(game(null), round({ reason: 'stockOut', winners: [0, 1] }), 0)).toEqual({ coins: 10, counts: {} });
  });

  it('Pishpirik: 30 a game, +40 for the win, +2 a pishpirik, +5 a jack pishpirik', () => {
    expect(pishpirikGame({ pishpiriks: 0, jackPishpiriks: 0, majorities: 0 }, false).coins).toBe(30);
    expect(pishpirikGame({ pishpiriks: 3, jackPishpiriks: 1, majorities: 2 }, true)).toEqual({
      coins: 30 + 40 + 6 + 5,
      counts: { pishpiriks: 3, jackPishpiriks: 1, majorities: 2, bestInGame: 4 },
    });
    expect(COINS.pishpirik.game).toBe(30);
  });

  it('shows only known titles and design ids from a player card, without Classic', () => {
    const look = lookOf({
      loadout: { cards: 'kosovoDiamond', tiles: 'classic', frame: 'x<script>', chat: 'emeraldFelt', shoes: 'red' },
      owner: true,
      games: { gur: { title: 'pro' }, pishpirik: { title: 'emperor' } },
    })!;
    expect(look).toEqual({
      loadout: { cards: 'kosovoDiamond', chat: 'emeraldFelt' },
      owner: true,
      titles: { gur: 'pro', pishpirik: 'beginner' },
    });
    expect(seatLook(look, 'gur')).toEqual({
      avatar: null,
      frame: null,
      chat: 'emeraldFelt',
      tiles: null,
      cards: 'kosovoDiamond',
      title: 'pro',
      owner: true,
    });
    expect(lookOf(null)).toBeNull();
    expect(seatLook(null, 'gur')).toBeNull();
  });
});

describe('Gur lobbies report games', () => {
  function table(config: Partial<LobbyConfig> = {}) {
    const reports: { memberId: string; report: GameReport }[] = [];
    let ids = 0;
    const lobby = new Lobby({
      code: 'ABCDE',
      rng: seededRng(7),
      scheduler: realScheduler,
      newId: () => `id-${++ids}`,
      onChange: () => {},
      onReport: (memberId, report) => reports.push({ memberId, report }),
      botDelayMs: [10, 10],
      nextRoundDelayMs: 10,
      ...config,
    });
    return { lobby, reports };
  }
  const runUntil = (lobby: Lobby, id: string, status: string) => {
    for (let i = 0; i < 8000 && lobby.stateFor(id).game?.status !== status; i++) vi.advanceTimersByTime(1_000);
    expect(lobby.stateFor(id).game?.status).toBe(status);
  };

  it('every round pays the signed-in players; the last one counts the game as won or lost', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    const g = lobby.join('Guest');
    lobby.join('Ben', ben);
    lobby.setSettings(a, { rounds: 3 });
    lobby.start(a);
    runUntil(lobby, a, 'matchOver');
    expect(reports.every((r) => r.report.game === 'gur')).toBe(true);
    // the guest is never reported; three rounds for each player with an account
    expect(reports.map((r) => r.report.player).sort()).toEqual([
      ...Array(3).fill('user-ana'),
      ...Array(3).fill('user-ben'),
    ]);
    const anas = reports.filter((r) => r.memberId === a).map((r) => r.report);
    expect(anas.map((r) => r.played)).toEqual([0, 0, 1]);
    expect(anas.map((r) => r.won)).toEqual([null, null, lobby.stateFor(a).game!.matchWinners.includes(0)]);
    expect(anas.every((r) => r.coins >= 10)).toBe(true);
    void g;
  });

  it('a game with only one real player pays nothing', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    lobby.setSettings(a, { fillWithBots: true, rounds: 1 });
    lobby.start(a);
    runUntil(lobby, a, 'matchOver');
    expect(reports).toEqual([]);
  });

  it('a walkover pays the one still here only for playing, with no win to count; the one who went loses', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    const b = lobby.join('Ben', ben);
    lobby.start(a);
    lobby.leave(b);
    lobby.leftChoice(a, 'end');
    expect(reports.map((r) => r.report)).toEqual([
      { player: 'user-ben', game: 'gur', coins: 0, played: 1, won: false, counts: {} },
      { player: 'user-ana', game: 'gur', coins: 10, played: 1, won: null, counts: {} },
    ]);
  });

  it('a match that is over is counted once, however its players go then', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    const b = lobby.join('Ben', ben);
    lobby.start(a);
    runUntil(lobby, a, 'matchOver');
    expect(reports).toHaveLength(2);
    lobby.leave(b);
    vi.advanceTimersByTime(120_000);
    lobby.leave(a);
    expect(reports).toHaveLength(2);
  });

  it('shows the look read from a signed-in player account to everyone; never for guests', () => {
    const { lobby } = table();
    const a = lobby.join('Ana', ana);
    const g = lobby.join('Guest');
    lobby.setLook(a, {
      loadout: { frame: 'royalGoldLuxe', tiles: 'arcticBlue' },
      owner: true,
      titles: { gur: 'pro', pishpirik: 'beginner' },
    });
    lobby.setLook(g, {
      loadout: { frame: 'royalGoldLuxe' },
      owner: true,
      titles: { gur: 'legend', pishpirik: 'legend' },
    });
    const seen = lobby.stateFor(g).members;
    expect(seen[0]!.look).toMatchObject({ frame: 'royalGoldLuxe', tiles: 'arcticBlue', title: 'pro', owner: true });
    expect(seen[1]!.look).toBeNull();
    expect(lobby.accountOf(a)).toBe(ana);
    expect(lobby.accountOf(g)).toBeUndefined();
  });
});

describe('Pishpirik lobbies report games', () => {
  function table(config: Partial<PishpirikLobbyConfig> = {}) {
    const reports: { memberId: string; report: GameReport }[] = [];
    let ids = 0;
    const lobby = new PishpirikLobby({
      code: 'ABCDE',
      rng: seededRng(11),
      scheduler: realScheduler,
      newId: () => `id-${++ids}`,
      onChange: () => {},
      onReport: (memberId, report) => reports.push({ memberId, report }),
      botDelayMs: [10, 10],
      nextRoundDelayMs: 10,
      ...config,
    });
    return { lobby, reports };
  }

  it('pays the whole game once, with what each player made, the win and the majorities', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    const b = lobby.join('Ben', ben);
    lobby.setSettings(a, { target: 101 });
    lobby.start(a);
    for (let i = 0; i < 20000 && lobby.stateFor(a).game?.status !== 'over'; i++) {
      const game = lobby.stateFor(a).game!;
      const human = [a, b].find((id) => lobby.stateFor(id).you === game.current);
      if (game.status === 'playing' && human) lobby.play(human, lobby.stateFor(human).game!.hand[0]!);
      else vi.advanceTimersByTime(10);
    }
    expect(lobby.stateFor(a).game!.status).toBe('over');
    vi.advanceTimersByTime(1_000);
    expect(reports).toHaveLength(2);
    for (const { memberId, report } of reports) {
      const seat = lobby.stateFor(memberId).you;
      const won = lobby.stateFor(memberId).game!.winners.includes(seat);
      expect(report).toMatchObject({ game: 'pishpirik', played: 1, won });
      const { pishpiriks = 0, jackPishpiriks = 0 } = report.counts;
      expect(report.coins).toBe(30 + (won ? 40 : 0) + 2 * pishpiriks + 5 * jackPishpiriks);
      expect(report.counts.bestInGame).toBe(pishpiriks + jackPishpiriks);
    }
    const total = (key: string) => reports.reduce((n, r) => n + (r.report.counts[key] ?? 0), 0);
    // the players going then changes nothing about it: it was counted
    lobby.leave(b);
    vi.advanceTimersByTime(120_000);
    expect(reports).toHaveLength(2);
    // every pishpirik made is counted for the player who made it
    const made = lobby
      .stateFor(a)
      .game!.results.reduce((n, r) => n + r.sides.reduce((m, s) => m + s.pishpiriks + s.jackPishpiriks, 0), 0);
    expect(total('pishpiriks') + total('jackPishpiriks')).toBe(made);
  });

  it('a walkover pays only for playing; the one who went loses', () => {
    const { lobby, reports } = table();
    const a = lobby.join('Ana', ana);
    const b = lobby.join('Ben', ben);
    lobby.start(a);
    lobby.leave(b);
    lobby.leftChoice(a, 'end');
    expect(reports.map((r) => r.report)).toEqual([
      { player: 'user-ben', game: 'pishpirik', coins: 0, played: 1, won: false, counts: {} },
      expect.objectContaining({ player: 'user-ana', coins: 30, played: 1, won: null }),
    ]);
  });
});

describe('the database calls', () => {
  it('records a game with the secret key on the apikey header only, and reads the answer', async () => {
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ coins: 80, title: 'amateur', achievements: ['gur:mosaic', 3] })),
    );
    const record = supabaseRecorder('https://p.supabase.co/', 'sb_secret_x', fetcher as unknown as typeof fetch);
    const report: GameReport = { player: 'u', game: 'gur', coins: 30, played: 1, won: true, counts: {} };
    expect(await record(report)).toEqual({ coins: 80, title: 'amateur', achievements: ['gur:mosaic'] });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://p.supabase.co/rest/v1/rpc/record_game');
    expect(init.headers).toEqual({ apikey: 'sb_secret_x', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({ report });
    fetcher.mockResolvedValueOnce(new Response('no', { status: 401 }));
    await expect(record(report)).rejects.toThrow(/401/);
  });

  it('reads a player look from the public card', async () => {
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ loadout: { avatar: 'jokerSmile' }, owner: false, games: {} })),
    );
    const look = supabaseLooks('https://p.supabase.co', 'sb_publishable_x', fetcher as unknown as typeof fetch);
    expect(await look('11111111')).toEqual({
      loadout: { avatar: 'jokerSmile' },
      owner: false,
      titles: { gur: 'beginner', pishpirik: 'beginner' },
    });
    fetcher.mockResolvedValueOnce(new Response('', { status: 500 }));
    expect(await look('11111111')).toBeNull();
  });
});

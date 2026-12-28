import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { BackHandler, Platform, StyleSheet } from 'react-native';
import { tileId } from '@gur/engine';
import type { PlayerView } from '@gur/engine';
import { DEFAULT_SETTINGS, cardId, createGameWithDeck } from '@gur/pishpirik';
import type { SeatLook } from '@gur/server/protocol';
import { Account } from '@/account/account';
import type { AuthBackend, Profile } from '@/account/account';
import { CLASSIC, SET_KINDS, Shop, cleanLoadout, ownLook } from '@/account/shop';
import type { BuyStatus, Kind, Mine, PlayerCard, ShopBackend, ShopItem } from '@/account/shop';
import ShopScreen from '@/app/shop';
import { PlayerPanel } from '@/components/PlayerPanel';
import { ResultsOverlay } from '@/components/ResultsOverlay';
import { Tile } from '@/components/Tile';
import { ChatBubble } from '@/components/SpeechBubble';
import { hasEmblem } from '@/components/FeltDress';
import { pieces } from '@/cosmetics/boardArt';
import { emblems, racks } from '@/cosmetics/carved';
import { KosovoEmblem } from '@/cosmetics/emblems';
import { KOSOVO_STARS } from '@/cosmetics/flagPaths';
import { TableEmblem, artOf } from '@/cosmetics/designArt';
import { AVATAR_IDS, avatarImages, tableSkins } from '@/cosmetics/skins';
import {
  COIN_DESIGNS,
  PREMIUM_DESIGNS,
  ThemeContext,
  isPremium,
  isThemeId,
  themeIds,
  themes,
} from '@/cosmetics/themes';
import { usePracticeGame } from '@/game/usePracticeGame';
import { Card } from '@/pishpirik/Card';
import { playerIds } from '@/pishpirik/practice';
import { usePishpirikPractice } from '@/pishpirik/usePishpirikPractice';
import { colors, tileInk } from '@/theme';
import { practiceGame } from '../test-utils/deal';
import { deck } from '../test-utils/pishpirik';

const mockHolder: { account: Account | null; shop: Shop | null } = { account: null, shop: null };

jest.mock('@/account', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof ReactModule>('react');
  return {
    get account() {
      return mockHolder.account;
    },
    get shop() {
      return mockHolder.shop;
    },
    useAccount: () => {
      const a = mockHolder.account!;
      return useSyncExternalStore(a.subscribe, a.get, a.get);
    },
    useShop: () => {
      const s = mockHolder.shop!;
      return useSyncExternalStore(s.subscribe, s.get, s.get);
    },
    useFriends: () => ({ status: 'ready', people: [] }),
    useMessages: () => ({ status: 'ready', chats: [], unread: 0, threads: {}, blocked: [] }),
    friends: { refresh: async () => undefined },
    messages: { setPoke: () => undefined, refresh: async () => undefined },
  };
});

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const ANA: Profile = { id: 'user-a', publicId: '11111111', username: 'Ana', avatarUrl: null };

const stats = (won = 0, title = 'beginner') => ({ played: won, won, bestStreak: 0, counts: {}, title });
const anaCard = (over: Partial<PlayerCard> = {}): PlayerCard => ({
  username: 'Ana',
  publicId: '11111111',
  avatarUrl: null,
  owner: false,
  loadout: CLASSIC,
  games: { gur: stats(12, 'amateur'), pishpirik: stats() },
  achievements: ['gur:firstClose'],
  ...over,
});

/** A stand-in for Supabase: who is signed in, and a shop as 0009_shop.sql keeps it. */
function service(start: { coins?: number; owned?: string[]; owner?: boolean; down?: boolean } = {}) {
  let who: Profile | null = null;
  const listeners = new Set<() => void>();
  const state = {
    coins: start.coins ?? 0,
    owned: [...(start.owned ?? [])],
    owner: start.owner ?? false,
    loadout: {} as Partial<Record<Kind, string>>,
    dailyWaiting: true,
    down: start.down ?? false,
    /** Answers get lost on the way back: what was asked for is done all the same. */
    lost: false,
  };
  const calls: string[] = [];
  const price = (item: string) => (item.startsWith('set:') ? 16000 : item.startsWith('avatar:') ? 1500 : 3000);
  const auth: AuthBackend = {
    session: async () => (who ? { userId: who.id, token: 't' } : null),
    onChange: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    signInWithGoogle: async () => null,
    signOut: async () => {
      who = null;
      listeners.forEach((l) => l());
    },
    profile: async (id) => (id === ANA.id ? ANA : null),
    rename: async () => ({ ok: false, reason: 'failed' }),
    deleteAccount: async () => false,
  };
  const backend: ShopBackend = {
    catalogue: async () =>
      (['emeraldFelt', 'walnutPlus'] as const).map((design): ShopItem => ({
        ...{ id: `set:${design}`, kind: 'set', design, coins: 16000, euroCents: null },
        contents: SET_KINDS.map((k) => `${k}:${design}`),
      })),
    mine: async (): Promise<Mine> => {
      if (state.down) throw new Error('offline');
      return {
        coins: state.coins,
        owner: state.owner,
        owned: [...state.owned],
        loadout: { ...state.loadout },
        dailyStreak: 0,
        dailyWaiting: state.dailyWaiting,
        dailyDay: 1,
        dailyNext: 10,
      };
    },
    buy: async (item): Promise<BuyStatus> => {
      calls.push(`buy:${item}`);
      if (item.includes('kosovoDiamond')) return 'notForCoins';
      const parts = item.startsWith('set:') ? SET_KINDS.map((k) => `${k}:${item.slice(4)}`) : [item];
      if (state.owner || parts.every((part) => state.owned.includes(part))) return 'owned';
      if (state.coins < price(item)) return 'notEnough';
      state.coins -= price(item);
      state.owned.push(...parts);
      if (state.lost) throw new Error('offline');
      return 'ok';
    },
    use: async (kind, design) => {
      calls.push(`use:${kind}:${design}`);
      if (design !== 'classic' && !state.owner && !state.owned.includes(`${kind}:${design}`)) return false;
      state.loadout[kind] = design;
      return true;
    },
    useSet: async (design) => {
      calls.push(`useSet:${design}`);
      if (state.lost) throw new Error('offline');
      if (design !== 'classic' && !state.owner && !SET_KINDS.every((k) => state.owned.includes(`${k}:${design}`)))
        return false;
      for (const kind of SET_KINDS) state.loadout[kind] = design;
      return true;
    },
    claimDaily: async () => {
      if (!state.dailyWaiting) return 0;
      state.dailyWaiting = false;
      state.coins += 10;
      if (state.lost) throw new Error('offline');
      return 10;
    },
    claimPractice: async () => {
      state.coins += 5;
      return 5;
    },
    card: async (publicId) => (publicId === ANA.publicId ? anaCard({ owner: state.owner }) : null),
    missions: async () => [],
    claimMission: async () => 0,
  };
  const account = new Account(auth);
  const shop = new Shop(account, backend);
  const signIn = async () => {
    who = ANA;
    listeners.forEach((l) => l());
    await waitFor(() => expect(shop.get().status).toBe('ready'));
  };
  return {
    account,
    shop,
    state,
    calls,
    signIn,
    start: async () => {
      mockHolder.account = account;
      mockHolder.shop = shop;
      shop.start();
      account.start();
      await waitFor(() => expect(account.get().status).not.toBe('starting'));
    },
  };
}

beforeEach(async () => {
  localStorage.clear();
  await service().start(); // signed out, until a test signs in
});

/** The colour of the number printed on the tile on screen showing `n`. */
const numberColour = (n: string) => StyleSheet.flatten(screen.getByText(n).props.style).color;

describe('the designs', () => {
  it('are Classic, four for coins and six premium, each with tiles, cards, table, rack, frame and chat', () => {
    expect(themeIds).toEqual(['classic', ...COIN_DESIGNS, ...PREMIUM_DESIGNS]);
    expect(COIN_DESIGNS).toHaveLength(4);
    expect(PREMIUM_DESIGNS).toHaveLength(6);
    for (const id of themeIds.slice(1)) {
      const theme = themes[id as Exclude<typeof id, 'classic'>];
      expect(theme.tile.face).toBeTruthy();
      expect(theme.card.back).toBeTruthy();
      // four tile colours that stay four different inks
      expect(new Set(Object.values(theme.tile.ink)).size).toBe(4);
      expect(tableSkins[id].felt).toBeTruthy();
      // each design's pictures, from its board: a back, a jack, queen and king, a frame with a hole
      const art = artOf(id)!;
      const p = pieces[id as Exclude<typeof id, 'classic'>];
      expect(art.pieces).toBe(p);
      expect(p.back).toBeTruthy();
      expect([p.courts[11], p.courts[12], p.courts[13]].every(Boolean)).toBe(true);
      expect(p.frame.hole.w).toBeGreaterThan(0);
      expect(p.frame.hole.x + p.frame.hole.w).toBeLessThanOrEqual(p.frame.w);
      expect(p.frame.hole.y + p.frame.hole.h).toBeLessThanOrEqual(p.frame.h);
      expect(p.frame.round).toBe(isPremium(id)); // premium frames are rings, coin ones a band
      expect(Boolean(p.cap)).toBe(!isPremium(id));
      // a premium table is plain cloth with one emblem in its middle: a flag's, or a picture
      expect(hasEmblem(id)).toBe(isPremium(id));
      expect(Boolean(art.flag ?? emblems[id])).toBe(isPremium(id));
      expect(Boolean(art.flag && emblems[id])).toBe(false);
      // every rack is wood; a coin design's is plain, with painted sides; a premium one's sides are
      // carved, and it has its flag's emblem marked in it or lines cut into it
      const rack = racks[id];
      expect(rack.wood).toBeTruthy();
      expect(Boolean(art.rack)).toBe(!isPremium(id));
      expect(Boolean(rack.post)).toBe(isPremium(id));
      expect(Boolean(rack.mark)).toBe(art.flag !== null);
      expect(Boolean(rack.cuts)).toBe(isPremium(id) && !art.flag);
      if (!isPremium(id)) expect(rack.crest).toBeNull();
    }
    expect(artOf('classic')).toBeNull();
    expect(isPremium('kosovoDiamond')).toBe(true);
    expect(isPremium('emeraldFelt')).toBe(false);
    expect(isThemeId('royalGold')).toBe(false); // the old designs are gone
    expect(AVATAR_IDS).toHaveLength(10);
    for (const id of AVATAR_IDS) expect(avatarImages[id]).toBeTruthy();
  });

  it('tiles are plain white in the same four inks, in every design but the black one', () => {
    for (const [id, { tile }] of Object.entries(themes)) {
      if (id === 'obsidianElite') continue;
      expect(tile.face).toBe('#FFFFFF');
      expect(tile.ink).toEqual(tileInk);
      // the design shows in the tile's underside only
      expect([colors.tileFace, colors.tileEdge]).not.toContain(tile.base);
    }
    expect(themes.obsidianElite.tile.ink).not.toEqual(tileInk);
  });

  it('the four tile colours are far apart, and stand out on their tile, in play and discarded', () => {
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const luminance = (hex: string) => {
      const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const contrast = (one: string, two: string) => {
      const [a, b] = [luminance(one), luminance(two)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const hue = (hex: string) => {
      const [r, g, b] = rgb(hex) as [number, number, number];
      const [max, range] = [Math.max(r, g, b), Math.max(r, g, b) - Math.min(r, g, b)];
      const sixth = max === r ? (g - b) / range : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
      return (sixth * 60 + 360) % 360;
    };
    const colourless = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex)) < 0.02;
    const looks = [
      { face: colors.tileFace, gone: colors.tileGone, ink: tileInk },
      ...Object.values(themes).map((t) => t.tile),
    ];
    for (const { face, gone, ink } of looks) {
      for (const colour of ['red', 'blue', 'black'] as const) {
        expect(contrast(ink[colour], face)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink[colour], gone)).toBeGreaterThanOrEqual(4);
      }
      // a yellow that is still yellow: enough for numbers this big (3 to 1)
      expect(contrast(ink.yellow, face)).toBeGreaterThanOrEqual(3);
      // no two of the colours are neighbours, and black (white, on a black tile) has no colour at all
      const [red, yellow, blue] = [hue(ink.red), hue(ink.yellow), hue(ink.blue)];
      for (const [a, b] of [
        [red, yellow],
        [yellow, blue],
        [blue, red],
      ] as const) {
        expect(Math.min(Math.abs(a - b), 360 - Math.abs(a - b))).toBeGreaterThanOrEqual(40);
      }
      expect(colourless(ink.black)).toBe(true);
    }
  });

  it("Kosovo's emblem is the real flag's: its map and all six stars", async () => {
    expect(KOSOVO_STARS).toHaveLength(6);
    await render(<KosovoEmblem width={120} />);
    // the map and six stars: one path each, the stars exactly the flag's
    const paths: string[] = [];
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const n = node as { props?: { d?: unknown }; children?: unknown };
      if (typeof n.props?.d === 'string') paths.push(n.props.d);
      walk(n.children);
    };
    walk(screen.toJSON());
    expect(paths).toHaveLength(7);
    expect(paths.slice(1)).toEqual([...KOSOVO_STARS]);
    // every Kosovo piece drawn in the game draws that emblem: the chat bubble and the table (the
    // pictures have it from the flag too: its back, court cards and frame, and the marks in the rack's
    // wood, which assets/carved/make.py cuts from the same shapes)
    const kosovo = artOf('kosovoDiamond')!;
    expect(kosovo.flag).toBe('kosovo');
    expect(kosovo.bubble.flag).toBe('kosovo');
    for (const piece of [
      <ChatBubble key="bubble" text="Hello" chat="kosovoDiamond" />,
      <TableEmblem key="table" art={kosovo} size={200} />,
    ]) {
      const { unmount } = await render(piece);
      const drawn: string[] = [];
      const walkPiece = (node: unknown): void => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) return node.forEach(walkPiece);
        const n = node as { props?: { d?: unknown }; children?: unknown };
        if (typeof n.props?.d === 'string') drawn.push(n.props.d);
        walkPiece(n.children);
      };
      walkPiece(screen.toJSON());
      expect(drawn).toEqual(expect.arrayContaining([...KOSOVO_STARS]));
      await unmount();
    }
  });

  it("a design's court cards are its board's jack, queen and king, lettered in the card's suit; Classic keeps its monograms", async () => {
    for (const [rank, letter] of [
      [11, 'J'],
      [12, 'Q'],
      [13, 'K'],
    ] as const) {
      const { unmount } = await render(<Card id={cardId('hearts', rank)} width={80} themeId="eagleDiamond" />);
      expect(screen.getByTestId('court-picture')).toBeOnTheScreen();
      expect(screen.getByText(letter)).toBeOnTheScreen();
      expect(screen.getByText('♥')).toBeOnTheScreen();
      await unmount();
    }
    // a design's back is its board's too
    const { unmount } = await render(<Card width={80} themeId="eagleDiamond" />);
    expect(screen.getByTestId('back-eagleDiamond')).toBeOnTheScreen();
    await unmount();
    await render(<Card id={cardId('clubs', 13)} width={80} />);
    expect(screen.queryByTestId('court-picture')).toBeNull();
  });

  it('a tile is in Classic ink unless a design with its own is given, by prop or by the table', async () => {
    const { rerender } = await render(<Tile id={tileId('blue', 7)} width={40} />);
    expect(numberColour('7')).toBe(tileInk.blue);
    await rerender(<Tile id={tileId('blue', 7)} width={40} themeId="obsidianElite" />);
    expect(numberColour('7')).toBe(themes.obsidianElite.tile.ink.blue);
    await rerender(
      <ThemeContext.Provider value="obsidianElite">
        <Tile id={tileId('blue', 7)} width={40} />
      </ThemeContext.Provider>,
    );
    expect(numberColour('7')).toBe(themes.obsidianElite.tile.ink.blue);
    await rerender(
      <ThemeContext.Provider value="infernoOnyx">
        <Tile id={tileId('blue', 7)} width={40} />
      </ThemeContext.Provider>,
    );
    expect(numberColour('7')).toBe(tileInk.blue);
  });

  it('a card has the same name and pips in every design, face and back', async () => {
    for (const id of themeIds) {
      const { unmount } = await render(
        <>
          <Card id={13 + 6} width={60} themeId={id} />
          <Card width={60} themeId={id} />
        </>,
      );
      expect(screen.getAllByText('♦')).toHaveLength(9); // seven pips and two corners
      expect(screen.getByLabelText('7 of diamonds')).toBeTruthy();
      await unmount();
    }
  });

  it('only designs the app knows are kept; anything else is Classic', () => {
    expect(cleanLoadout({ cards: 'kosovoDiamond', tiles: 'royalGold', avatar: 'jokerSmile', frame: 1 })).toEqual({
      ...CLASSIC,
      cards: 'kosovoDiamond',
      avatar: 'jokerSmile',
    });
    expect(cleanLoadout(null)).toEqual(CLASSIC);
  });
});

describe('your shop', () => {
  it('signed out: Classic, no coins, nothing to buy', async () => {
    const s = service();
    await s.start();
    expect(s.shop.get()).toMatchObject({ status: 'idle', coins: 0, loadout: CLASSIC });
    expect(await s.shop.buy('cards:emeraldFelt')).toBe('failed');
    expect(await s.shop.use('cards', 'emeraldFelt')).toBe(false);
    expect(s.calls).toEqual([]);
  });

  it('signed in: your coins, items and what you use come from the account; signed out again, Classic', async () => {
    const s = service({ coins: 3200, owned: ['frame:emeraldFelt'] });
    s.state.loadout = { frame: 'emeraldFelt' };
    await s.start();
    await s.signIn();
    expect(s.shop.get()).toMatchObject({
      coins: 3200,
      owned: ['frame:emeraldFelt'],
      loadout: { frame: 'emeraldFelt' },
    });
    expect(s.shop.get().card?.games.gur.title).toBe('amateur'); // your own card, for titles and stats
    await act(() => s.account.signOut());
    await waitFor(() => expect(s.shop.get().status).toBe('idle'));
    expect(s.shop.get().loadout).toEqual(CLASSIC);
  });

  it('uses only what you own (shown at once, told to the table); Classic always', async () => {
    const s = service({ owned: ['tiles:arcticBlue'] });
    await s.start();
    await s.signIn();
    const heard = jest.fn();
    s.shop.onLoadout(heard);
    expect(await s.shop.use('tiles', 'arcticBlue')).toBe(true);
    expect(s.shop.get().loadout.tiles).toBe('arcticBlue');
    expect(heard).toHaveBeenCalledTimes(1);
    expect(await s.shop.use('cards', 'sunsetCoral')).toBe(false);
    expect(s.calls).not.toContain('use:cards:sunsetCoral'); // not even asked
    expect(await s.shop.use('tiles', 'classic')).toBe(true);
    // the device remembers it for next time (a table drawn at once)
    expect(JSON.parse(localStorage.getItem('gur.loadout')!)).toMatchObject({
      who: ANA.id,
      loadout: { tiles: 'classic' },
    });
  });

  it('buys with coins: not with too few, not twice, not premium; a set gives six pieces', async () => {
    const s = service({ coins: 20000 });
    await s.start();
    await s.signIn();
    expect(await s.shop.buy('frame:walnutPlus')).toBe('ok');
    expect(await s.shop.buy('frame:walnutPlus')).toBe('owned');
    expect(await s.shop.buy('cards:kosovoDiamond')).toBe('notForCoins');
    expect(await s.shop.buy('set:walnutPlus')).toBe('ok');
    expect(s.shop.get().coins).toBe(1000);
    expect(s.shop.owns('table', 'walnutPlus')).toBe(true);
    expect(await s.shop.buy('avatar:jokerSmile')).toBe('notEnough');
  });

  it('an answer lost on the way: what was bought is there, said so, and paid once', async () => {
    const s = service({ coins: 20000 });
    await s.start();
    await s.signIn();
    s.state.lost = true;
    expect(await s.shop.buy('avatar:jokerSmile')).toBe('ok');
    expect(await s.shop.buy('set:walnutPlus')).toBe('ok');
    expect(s.shop.get()).toMatchObject({ coins: 20000 - 1500 - 16000 });
    // asked again (a second tap), it is simply yours already
    expect(await s.shop.buy('set:walnutPlus')).toBe('owned');
    // the daily bonus: no answer, but the coins are there and nothing is waiting any more
    expect(await s.shop.claimDaily()).toBeNull();
    expect(s.shop.get()).toMatchObject({ coins: 2510, dailyWaiting: false });
    // nothing arrived at all: nothing is bought, and it says so
    s.state.down = true;
    s.state.coins = 0;
    expect(await s.shop.buy('avatar:tileMaster')).toBe('notEnough');
  });

  it('a set is put to use in one go, or not at all', async () => {
    const s = service({ owned: SET_KINDS.map((k) => `${k}:emeraldFelt`) });
    s.state.loadout = { cards: 'classic', avatar: 'jokerSmile' };
    await s.start();
    await s.signIn();
    expect(await s.shop.useSet('emeraldFelt')).toBe(true);
    expect(s.calls).toEqual(['useSet:emeraldFelt']);
    expect(s.shop.get().loadout).toEqual({
      ...Object.fromEntries(SET_KINDS.map((k) => [k, 'emeraldFelt'])),
      avatar: 'jokerSmile',
    });
    // not all of it is yours: not even asked
    expect(await s.shop.useSet('walnutPlus')).toBe(false);
    expect(s.calls).toHaveLength(1);
    // not saved: every piece is as it was
    s.state.lost = true;
    const before = s.shop.get().loadout;
    expect(await s.shop.useSet('classic')).toBe(false);
    expect(s.shop.get().loadout).toEqual(before);
  });

  it('what was asked for before you chose a design does not bring the old one back', async () => {
    const s = service({ owned: ['tiles:arcticBlue'] });
    await s.start();
    await s.signIn();
    const old = s.shop.refresh(); // on its way, slowly, with Classic in it
    await s.shop.use('tiles', 'arcticBlue');
    await old;
    expect(s.shop.get().loadout.tiles).toBe('arcticBlue');
  });

  it('the owners have everything', async () => {
    const s = service({ owner: true });
    await s.start();
    await s.signIn();
    expect(s.shop.owns('table', 'infernoOnyx')).toBe(true);
    expect(await s.shop.use('table', 'infernoOnyx')).toBe(true);
    expect(ownLook(s.shop.get(), 'gur')).toMatchObject({ owner: true, title: 'amateur' });
  });

  it("today's bonus once, and a few coins for a game against bots", async () => {
    const s = service();
    await s.start();
    await s.signIn();
    expect(s.shop.get()).toMatchObject({ dailyWaiting: true, dailyNext: 10 });
    expect(await s.shop.claimDaily()).toBe(10);
    expect(await s.shop.claimDaily()).toBe(0);
    expect(await s.shop.claimPractice()).toBe(5);
    expect(s.shop.get().coins).toBe(15);
  });
});

describe('your own designs at the table', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('Gur against bots: your tiles, whoever starts; your look on your seat, none for the bots', async () => {
    const s = service({ owned: ['tiles:emeraldFelt', 'frame:emeraldFelt'] });
    s.state.loadout = { tiles: 'emeraldFelt', frame: 'emeraldFelt' };
    await s.start();
    await s.signIn();
    const opts = { aceHigh: true, botDelayMs: 100, timer: false };
    const game = await renderHook(() => usePracticeGame({ ...opts, newGame: () => practiceGame({ starter: 1 }) }));
    expect(game.result.current.theme).toBe('emeraldFelt');
    expect(game.result.current.looks[0]).toMatchObject({ frame: 'emeraldFelt', tiles: 'emeraldFelt' });
    expect(game.result.current.looks.slice(1)).toEqual([null, null, null]);
    await act(() => s.shop.use('tiles', 'classic'));
    expect(game.result.current.theme).toBe('classic');
  });

  it('Pishpirik against bots: your cards, whoever deals', async () => {
    const s = service({ owned: ['cards:sunsetCoral'] });
    s.state.loadout = { cards: 'sunsetCoral' };
    await s.start();
    await s.signIn();
    const cards = deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C');
    for (const dealer of [0, 1]) {
      const game = await renderHook(() =>
        usePishpirikPractice({
          settings: DEFAULT_SETTINGS,
          timer: false,
          newGame: () => createGameWithDeck(DEFAULT_SETTINGS, playerIds(DEFAULT_SETTINGS), dealer, cards),
        }),
      );
      expect(game.result.current.theme).toBe('sunsetCoral');
    }
  });
});

describe('what others see', () => {
  const look = (over: Partial<SeatLook> = {}): SeatLook => ({
    avatar: null,
    frame: null,
    chat: null,
    tiles: null,
    cards: null,
    title: 'beginner',
    owner: false,
    ...over,
  });

  it("a seat shows a player's avatar, frame, title and #owner", async () => {
    await render(
      <PlayerPanel
        name="Ubejd"
        seat={1}
        tileCount={14}
        points={0}
        isTurn={false}
        look={look({ avatar: 'kingOfSpades', frame: 'royalGoldLuxe', title: 'legend', owner: true })}
      />,
    );
    expect(screen.getByTestId('avatar-1')).toBeOnTheScreen();
    expect(screen.getByTestId('frame-royalGoldLuxe')).toBeOnTheScreen();
    expect(screen.getByTestId('title-line')).toHaveTextContent('#ownerLegend');
  });

  it('the words beside a picture keep clear of a wide frame, which reaches out past it', async () => {
    const room = async (frame: string) => {
      const panel = (
        <PlayerPanel name="Ubejd" seat={1} tileCount={14} points={0} isTurn={false} small look={look({ frame })} />
      );
      const view = await render(panel);
      const { marginLeft } = StyleSheet.flatten(screen.getByText('Ubejd').parent!.props.style);
      await view.unmount();
      return marginLeft;
    };
    expect(await room('classic')).toBe(0);
    // the Albanian wreath reaches 11 points past a 34-point picture, and the words stand 8 from it
    expect(await room('eagleDiamond')).toBe(5);
  });

  it('a beginner without #owner shows no title line', async () => {
    await render(<PlayerPanel name="Ben" seat={1} tileCount={14} points={0} isTurn={false} look={look()} />);
    expect(screen.queryByTestId('title-line')).toBeNull();
  });

  it("a closed hand is shown to everyone in the closer's own tiles", async () => {
    const view = {
      seat: 0,
      status: 'roundOver',
      settings: { aceHigh: true, rounds: 1 },
      round: { joker: { color: 'red', number: 5 }, number: 1 },
      results: [
        {
          round: 1,
          reason: 'close',
          winners: [1],
          scores: [20, -10],
          double: false,
          closingHand: { kind: 'melds', groups: [] },
        },
      ],
      players: [
        { total: 20, tileCount: 14, groups: [] },
        { total: -10, tileCount: 0, groups: [[tileId('blue', 7), tileId('blue', 8), tileId('blue', 9)]] },
      ],
      matchWinners: [],
    } as unknown as PlayerView;
    await render(
      <ThemeContext.Provider value="classic">
        <ResultsOverlay
          view={view}
          names={['You', 'Ben']}
          onMenu={() => undefined}
          looks={[null, look({ tiles: 'obsidianElite' })]}
        />
      </ThemeContext.Provider>,
    );
    await waitFor(() => expect(screen.getAllByText('8').length).toBeGreaterThan(0));
    expect(StyleSheet.flatten(screen.getAllByText('8')[0]!.props.style).color).toBe(themes.obsidianElite.tile.ink.blue);
  });
});

describe('the shop screen', () => {
  it('a guest can look at everything, and is asked to sign in to buy', async () => {
    await render(<ShopScreen />);
    expect(screen.getByText(/Sign in with Google to earn coins/)).toBeOnTheScreen();
    expect(screen.getByTestId('shop-item-set:emeraldFelt')).toHaveTextContent(/16,000/);
    expect(screen.getByTestId('shop-item-set:kosovoDiamond')).toHaveTextContent(/€9\.99/);
    expect(screen.getByTestId('shop-item-set:allPremium')).toHaveTextContent(/€39\.99/);
    await fireEvent.press(screen.getByTestId('shop-tab-avatar'));
    expect(screen.getByTestId('shop-item-avatar:jokerSmile')).toHaveTextContent(/1,500/);
    await fireEvent.press(screen.getByTestId('shop-tab-cards'));
    expect(screen.getByTestId('shop-item-cards:kosovoDiamond')).toHaveTextContent(/Coming soon/);
  });

  it("signed out, an item's button signs you in, as it says", async () => {
    await render(<ShopScreen />);
    const signIn = jest.spyOn(mockHolder.account!, 'signIn');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in to buy: Emerald Felt' }));
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('on Android, Back closes a design that is open up close, and stays in the shop', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    type Handler = Parameters<typeof BackHandler.addEventListener>[1];
    const pressed: Handler[] = [];
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
      pressed.push(handler);
      return { remove: () => pressed.splice(pressed.indexOf(handler), 1) };
    });
    try {
      await render(<ShopScreen />);
      expect(pressed).toHaveLength(0); // nothing open: Back is the navigator's
      await fireEvent.press(screen.getByRole('button', { name: 'See Emerald Felt up close' }));
      expect(screen.getByTestId('design-showcase')).toBeOnTheScreen();
      let kept: boolean | null | undefined;
      await act(async () => {
        kept = pressed.at(-1)!({} as Parameters<Handler>[0]);
      });
      expect(kept).toBe(true); // it goes no further
      expect(screen.queryByTestId('design-showcase')).toBeNull();
      expect(pressed).toHaveLength(0);
    } finally {
      listen.mockRestore();
      jest.restoreAllMocks();
    }
  });

  it('the avatars always start with your Google picture: the only picture of your own, and the way back to it', async () => {
    const s = service({ coins: 3000 });
    await s.start();
    await s.signIn();
    await render(<ShopScreen />);
    await fireEvent.press(screen.getByTestId('shop-tab-avatar'));
    expect(
      screen.getByText('Your picture is the one from your Google account, or one of these avatars.'),
    ).toBeOnTheScreen();
    const own = () => screen.getByTestId('shop-item-avatar:classic');
    expect(own()).toHaveTextContent(/Your Google picture/);
    expect(own()).toHaveTextContent(/In use/);
    expect(within(own()).getByText('A')).toBeOnTheScreen(); // Ana's Google account has no picture: her initial
    await fireEvent.press(screen.getByRole('button', { name: 'Buy for 1,500 coins: Joker Smile' }));
    await fireEvent.press(screen.getByTestId('buy-yes'));
    await waitFor(() => expect(s.shop.get().loadout.avatar).toBe('jokerSmile'));
    // back to the Google picture, right there with the avatars (not only under Owned)
    await fireEvent.press(screen.getByRole('button', { name: 'Use: Your Google picture' }));
    await waitFor(() => expect(s.shop.get().loadout.avatar).toBe('classic'));
    expect(own()).toHaveTextContent(/In use/);
  });

  it('signed in: buy with coins, then it is in use; Owned shows what you have, Classic first', async () => {
    const s = service({ coins: 3500 });
    await s.start();
    await s.signIn();
    await render(<ShopScreen />);
    expect(screen.getByTestId('shop-coins')).toHaveTextContent('3,500 coins');
    await fireEvent.press(screen.getByTestId('shop-tab-frame'));
    await fireEvent.press(screen.getByRole('button', { name: 'Buy for 3,000 coins: Arctic Blue' }));
    // the coins do not go at the first tap: it asks, says what is left, and Cancel changes nothing
    expect(screen.getByText('Buy it for 3,000 coins? You have 500 coins left after that.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('buy-yes')).toBeNull();
    expect(s.calls).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: 'Buy for 3,000 coins: Arctic Blue' }));
    await fireEvent.press(screen.getByTestId('buy-yes'));
    await waitFor(() =>
      expect(screen.getByTestId('shop-notice')).toHaveTextContent('Arctic Blue is yours, and in use now.'),
    );
    expect(s.calls).toEqual(['buy:frame:arcticBlue', 'use:frame:arcticBlue']);
    expect(s.shop.get().loadout.frame).toBe('arcticBlue');
    expect(screen.getByTestId('shop-item-frame:arcticBlue')).toHaveTextContent(/In use/);
    // too few coins: said at once, nothing to confirm
    await fireEvent.press(screen.getByRole('button', { name: 'Buy for 3,000 coins: Sunset Coral' }));
    await waitFor(() => expect(screen.getByTestId('shop-notice')).toHaveTextContent('You need 2,500 more coins.'));

    await fireEvent.press(screen.getByTestId('shop-owned'));
    expect(screen.getByTestId('shop-item-frame:classic')).toBeOnTheScreen();
    expect(screen.getByTestId('shop-item-frame:arcticBlue')).toBeOnTheScreen();
    expect(screen.queryByTestId('shop-item-frame:sunsetCoral')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Use: Classic' }));
    await waitFor(() => expect(s.shop.get().loadout.frame).toBe('classic'));
  });
});

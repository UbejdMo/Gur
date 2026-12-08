import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { Account } from '@/account/account';
import type { AuthBackend, Profile } from '@/account/account';
import { AccountDesigns } from '@/account/designs';
import type { DesignsBackend } from '@/account/designs';
import { StyleSheet } from 'react-native';
import { tileId } from '@gur/engine';
import { DEFAULT_SETTINGS, createGameWithDeck } from '@gur/pishpirik';
import Designs from '@/app/themes';
import { Tile } from '@/components/Tile';
import { equip, equipped, onEquip, resetEquipped } from '@/cosmetics/equipped';
import type { DesignGame } from '@/cosmetics/equipped';
import { ThemeContext, isThemeId, themeIds, themes } from '@/cosmetics/themes';
import { usePracticeGame } from '@/game/usePracticeGame';
import { Card } from '@/pishpirik/Card';
import { playerIds } from '@/pishpirik/practice';
import { usePishpirikPractice } from '@/pishpirik/usePishpirikPractice';
import { tileInk } from '@/theme';
import { practiceGame } from '../test-utils/deal';
import { deck } from '../test-utils/pishpirik';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ game: 'pishpirik' }),
}));

beforeEach(() => {
  localStorage.clear();
  resetEquipped();
});

/** The colour of the number printed on the one tile on screen. */
const numberColour = () => StyleSheet.flatten(screen.getByText('7').props.style).color;

describe('the designs list', () => {
  it('has Classic first and the five new designs, each with tiles and cards', () => {
    expect(themeIds).toEqual(['classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold']);
    for (const id of themeIds.slice(1)) {
      const theme = themes[id as Exclude<typeof id, 'classic'>];
      expect(theme.tile.face).toBeTruthy();
      expect(theme.card.back).toBeTruthy();
      // four tile colours that stay four different inks
      expect(new Set(Object.values(theme.tile.ink)).size).toBe(4);
    }
    expect(isThemeId('eagle')).toBe(true);
    expect(isThemeId('gold')).toBe(false);
    expect(isThemeId(undefined)).toBe(false);
  });
});

describe('the chosen design', () => {
  it('is Classic on a new device, and a choice is remembered and heard', () => {
    expect(equipped('gur')).toBe('classic');
    expect(equipped('pishpirik')).toBe('classic');
    const heard = jest.fn();
    const stop = onEquip(heard);
    equip('gur', 'royalGold');
    equip('gur', 'royalGold'); // the same again says nothing
    stop();
    equip('pishpirik', 'kosovo');
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith('gur', 'royalGold');
    resetEquipped(); // as when the app opens again
    expect(equipped('gur')).toBe('royalGold');
    expect(equipped('pishpirik')).toBe('kosovo');
  });

  it('starts from Classic again when what was kept is broken or unknown', () => {
    localStorage.setItem('gur.designs', '{not json');
    resetEquipped();
    expect(equipped('gur')).toBe('classic');
    localStorage.setItem('gur.designs', JSON.stringify({ gur: 'diamond', pishpirik: 'eagle' }));
    resetEquipped();
    expect(equipped('gur')).toBe('classic');
    expect(equipped('pishpirik')).toBe('eagle');
  });
});

describe('a tile in a design', () => {
  it('keeps Classic ink unless a design is given, by prop or by the round', async () => {
    const { rerender } = await render(<Tile id={tileId('blue', 7)} width={40} />);
    expect(numberColour()).toBe(tileInk.blue);
    await rerender(<Tile id={tileId('blue', 7)} width={40} themeId="royalGold" />);
    expect(numberColour()).toBe(themes.royalGold.tile.ink.blue);
    await rerender(
      <ThemeContext.Provider value="obsidian">
        <Tile id={tileId('blue', 7)} width={40} />
      </ThemeContext.Provider>,
    );
    expect(numberColour()).toBe(themes.obsidian.tile.ink.blue);
    expect(screen.getByLabelText(/blue 7/i)).toBeTruthy();
  });
});

describe('a card in a design', () => {
  it('draws every design with the same name and pips, face and back', async () => {
    const pips: number[] = [];
    for (const id of themeIds) {
      const { unmount } = await render(
        <>
          <Card id={13 + 6} width={60} themeId={id} />
          <Card width={60} themeId={id} />
        </>,
      );
      // the seven of diamonds: seven pips and two corners, whatever the design
      pips.push(screen.getAllByText('♦').length);
      expect(screen.getByLabelText('7 of diamonds')).toBeTruthy();
      await unmount();
    }
    expect(pips).toEqual(themeIds.map(() => 9));
  });
});

describe('the designs screen', () => {
  it('shows a design before it is chosen, and "Use this design" chooses it', async () => {
    await render(<Designs />);
    expect(screen.getByTestId('design-in-use')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('design-eagle'));
    expect(within(screen.getByTestId('design-preview')).getByText('Albanian Eagle')).toBeTruthy();
    expect(equipped('pishpirik')).toBe('classic'); // looking is not choosing
    await fireEvent.press(screen.getByTestId('design-use'));
    expect(equipped('pishpirik')).toBe('eagle');
    expect(screen.getByTestId('design-in-use')).toBeTruthy();
    expect(equipped('gur')).toBe('classic');
  });

  it("switches to Gur's tiles, showing the design chosen for Gur", async () => {
    equip('gur', 'blackGold');
    await render(<Designs />);
    await fireEvent.press(screen.getByTestId('designs-gur'));
    expect(screen.getByText('Tile designs')).toBeTruthy();
    expect(screen.getByTestId('design-in-use')).toBeTruthy();
    expect(screen.getByTestId('design-blackGold').props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe("the round's design in a bots game", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('Gur: always your design, whoever starts the round', async () => {
    equip('gur', 'kosovo');
    const opts = { aceHigh: true, botDelayMs: 100, timer: false };
    const you = await renderHook(() => usePracticeGame({ ...opts, newGame: () => practiceGame({ starter: 0 }) }));
    expect(you.result.current.theme).toBe('kosovo');
    const bot = await renderHook(() => usePracticeGame({ ...opts, newGame: () => practiceGame({ starter: 1 }) }));
    expect(bot.result.current.theme).toBe('kosovo');
    // a new choice shows at once
    await act(() => equip('gur', 'obsidian'));
    expect(you.result.current.theme).toBe('obsidian');
    expect(bot.result.current.theme).toBe('obsidian');
  });

  it('Pishpirik: always your design, whoever deals', async () => {
    equip('pishpirik', 'eagle');
    const cards = deck('2C 3C 4C 7H 7S 9S QD 5H 9D KD 5C 6C');
    const dealing = (dealer: number) => () =>
      createGameWithDeck(DEFAULT_SETTINGS, playerIds(DEFAULT_SETTINGS), dealer, cards);
    for (const dealer of [0, 1]) {
      const game = await renderHook(() =>
        usePishpirikPractice({ settings: DEFAULT_SETTINGS, timer: false, newGame: dealing(dealer) }),
      );
      expect(game.result.current.theme).toBe('eagle');
    }
  });
});

describe('designs kept with the account', () => {
  const ANA: Profile = { id: 'user-a', publicId: '11111111', username: 'Ana', avatarUrl: null };
  const BEN: Profile = { id: 'user-b', publicId: '22222222', username: 'Ben', avatarUrl: null };

  /** A stand-in for Supabase: who is signed in, and the designs saved with each account. */
  function service(saved: Record<string, Partial<Record<DesignGame, string>>> = {}) {
    let who: Profile | null = null;
    let down = false;
    const listeners = new Set<() => void>();
    const saves: string[] = [];
    const auth: AuthBackend = {
      session: async () => (who ? { userId: who.id, token: 't' } : null),
      onChange: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      signInWithGoogle: async () => null,
      signOut: async () => {
        who = null;
      },
      profile: async (id) => [ANA, BEN].find((p) => p.id === id) ?? null,
      rename: async () => ({ ok: false, reason: 'failed' }),
      deleteAccount: async () => false,
    };
    const designs: DesignsBackend = {
      load: async () => {
        if (down) throw new Error('offline');
        return who ? (saved[who.id] ?? null) : null;
      },
      save: async (game, theme) => {
        if (down) throw new Error('offline');
        saves.push(`${who?.username}:${game}:${theme}`);
        saved[who!.id] = { ...saved[who!.id], [game]: theme };
        return true;
      },
    };
    const signIn = async (p: Profile) => {
      who = p;
      listeners.forEach((l) => l());
      await waitFor(() => expect(account.get().profile?.id).toBe(p.id));
    };
    const account = new Account(auth);
    const sync = new AccountDesigns(account, designs);
    return {
      account,
      auth,
      sync,
      saves,
      saved,
      signIn,
      goOffline: () => (down = true),
      start: async () => {
        sync.start();
        account.start();
        await waitFor(() => expect(account.get().status).not.toBe('starting'));
      },
    };
  }

  it('only listens: the account starts when a screen first asks for it, not when the app loads', async () => {
    const s = service();
    const session = jest.spyOn(s.auth, 'session');
    s.sync.start();
    await act(async () => undefined);
    expect(session).not.toHaveBeenCalled();
    expect(s.account.get().status).toBe('starting');
  });

  it("signing in puts the account's designs on the device; signed out, the device shows Classic", async () => {
    const s = service({ [ANA.id]: { gur: 'royalGold', pishpirik: 'kosovo' } });
    equip('gur', 'eagle'); // chosen on this device before
    await s.start();
    expect(equipped('gur')).toBe('classic'); // a guest plays in Classic
    await s.signIn(ANA);
    await waitFor(() => expect(equipped('gur')).toBe('royalGold'));
    expect(equipped('pishpirik')).toBe('kosovo');
    expect(s.saves).toEqual([]); // putting them on the device does not save them back
    await act(() => s.account.signOut());
    expect(equipped('gur')).toBe('classic');
    expect(equipped('pishpirik')).toBe('classic');
  });

  it('a design chosen while signed in is saved with the account, and follows it to another device', async () => {
    const s = service();
    await s.start();
    await s.signIn(BEN);
    equip('pishpirik', 'blackGold');
    await waitFor(() => expect(s.saves).toEqual(['Ben:pishpirik:blackGold']));

    // another device: nothing chosen there, Ben signs in and gets his design
    localStorage.clear();
    resetEquipped();
    const other = service(s.saved);
    await other.start();
    await other.signIn(BEN);
    await waitFor(() => expect(equipped('pishpirik')).toBe('blackGold'));
    expect(equipped('gur')).toBe('classic');
  });

  it('an account that never chose a design takes the ones the device already has', async () => {
    const s = service();
    equip('gur', 'obsidian');
    s.signIn(ANA).catch(() => undefined); // already signed in when the app opens
    await s.start();
    await waitFor(() => expect(s.saves).toEqual(['Ana:gur:obsidian']));
    expect(equipped('gur')).toBe('obsidian');
  });

  it('offline, the device keeps its choice', async () => {
    const s = service({ [ANA.id]: { gur: 'kosovo' } });
    await s.start();
    s.goOffline();
    await s.signIn(ANA);
    equip('gur', 'eagle');
    await act(async () => undefined);
    expect(equipped('gur')).toBe('eagle');
  });
});

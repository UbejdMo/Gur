import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { feel, setSoundOn, soundOn } from '@/pishpirik/feel';
import type { PishpirikTableModel } from '@/pishpirik/model';
import { SoundButton } from '@/pishpirik/SoundButton';
import { useTableFeel } from '@/pishpirik/useTableFeel';
import { setLanguage } from '@/i18n';

type Last = { seat: number; takenCount: number; pishpirik: 'pishpirik' | 'jack' | null };

/** Just what the sounds look at: you are seat 0 on side 0, your partner seat 2, in 2v2. */
function table(over: {
  moves?: number;
  stock?: number;
  round?: number;
  status?: 'playing' | 'roundOver' | 'over';
  last?: Last | null;
  winners?: number[];
  yours?: boolean;
}): PishpirikTableModel {
  return {
    moves: over.moves ?? 0,
    yourTurn: over.yours ?? false,
    tableWinners: null,
    view: {
      seat: 0,
      side: 0,
      players: [{ side: 0 }, { side: 1 }, { side: 0 }, { side: 1 }],
      status: over.status ?? 'playing',
      hand: ['7S', '8S', '9S', 'KD'],
      stockCount: over.stock ?? 32,
      roundNumber: over.round ?? 1,
      lastPlay: over.last ? { card: '7S', taken: [], tookHidden: false, ...over.last } : null,
      winners: over.winners ?? [],
    },
  } as unknown as PishpirikTableModel;
}

let play: jest.SpyInstance;
let buzz: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  setSoundOn(true);
  setLanguage('en');
  play = jest.spyOn(feel, 'play');
  buzz = jest.spyOn(feel, 'buzz');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const sounds = () => play.mock.calls.map((c) => c[0] as string);
const buzzes = () => buzz.mock.calls.map((c) => c[0] as string);

describe('your turn', () => {
  it('vibrates with two short pulses when your turn comes, once per turn, and not while the sound is off', async () => {
    const motor = jest.requireMock<{ notificationAsync: jest.Mock }>('expo-haptics').notificationAsync;
    motor.mockClear();
    const { rerender } = await renderHook((m: PishpirikTableModel) => useTableFeel(m), {
      initialProps: table({ moves: 3 }),
    });
    expect(buzzes()).toEqual([]);
    await rerender(table({ moves: 4, last: { seat: 1, takenCount: 0, pishpirik: null }, yours: true }));
    expect(buzzes()).toEqual(['turn']);
    expect(motor).toHaveBeenCalledWith('warning');
    await rerender(table({ moves: 5, last: { seat: 0, takenCount: 0, pishpirik: null } }));
    expect(buzzes()).toEqual(['turn', 'light']);
    setSoundOn(false);
    motor.mockClear();
    await rerender(table({ moves: 6, last: { seat: 1, takenCount: 0, pishpirik: null }, yours: true }));
    // Asked for, but the switch keeps the phone still.
    expect(buzzes()).toEqual(['turn', 'light', 'turn']);
    expect(motor).not.toHaveBeenCalled();
  });
});

describe('the sounds of the table', () => {
  it('a new game deals with a sound; a game opened halfway (a reload) plays nothing', async () => {
    await renderHook(() => useTableFeel(table({})));
    expect(sounds()).toEqual(['deal']);
    play.mockClear();
    await renderHook(() =>
      useTableFeel(table({ moves: 9, stock: 20, last: { seat: 1, takenCount: 0, pishpirik: null } })),
    );
    expect(sounds()).toEqual([]);
  });

  it('a card thrown clicks, and vibrates only when it is yours', async () => {
    const { rerender } = await renderHook((m: PishpirikTableModel) => useTableFeel(m), {
      initialProps: table({ moves: 3 }),
    });
    play.mockClear();
    await rerender(table({ moves: 4, last: { seat: 1, takenCount: 0, pishpirik: null } }));
    expect(sounds()).toEqual(['card']);
    expect(buzzes()).toEqual([]);
    await rerender(table({ moves: 5, last: { seat: 0, takenCount: 0, pishpirik: null } }));
    expect(sounds()).toEqual(['card', 'card']);
    expect(buzzes()).toEqual(['light']);
  });

  it("a pile taken sweeps, and vibrates for your side's captures (your partner's too)", async () => {
    const { rerender } = await renderHook((m: PishpirikTableModel) => useTableFeel(m), {
      initialProps: table({ moves: 3 }),
    });
    play.mockClear();
    await rerender(table({ moves: 4, last: { seat: 3, takenCount: 5, pishpirik: null } }));
    await rerender(table({ moves: 5, last: { seat: 2, takenCount: 3, pishpirik: null } }));
    expect(sounds()).toEqual(['take', 'take']);
    expect(buzzes()).toEqual(['medium']);
  });

  it("a pishpirik rings, with a vibration when it is your side's", async () => {
    const { rerender } = await renderHook((m: PishpirikTableModel) => useTableFeel(m), {
      initialProps: table({ moves: 3 }),
    });
    play.mockClear();
    await rerender(table({ moves: 4, last: { seat: 1, takenCount: 1, pishpirik: 'pishpirik' } }));
    await rerender(table({ moves: 5, last: { seat: 0, takenCount: 1, pishpirik: 'jack' } }));
    expect(sounds()).toEqual(['pishpirik', 'pishpirik']);
    expect(buzzes()).toEqual(['success']);
  });

  it('the last card of a deal, then the new deal once it has landed', async () => {
    const { rerender } = await renderHook((m: PishpirikTableModel) => useTableFeel(m), {
      initialProps: table({ moves: 3, stock: 32 }),
    });
    play.mockClear();
    await rerender(table({ moves: 4, stock: 24, last: { seat: 1, takenCount: 0, pishpirik: null } }));
    expect(sounds()).toEqual(['card']);
    await act(() => jest.advanceTimersByTime(400));
    expect(sounds()).toEqual(['card', 'deal']);
  });

  it('a game won ends on a little tune; a game lost does not', async () => {
    const won = await renderHook((m: PishpirikTableModel) => useTableFeel(m), { initialProps: table({ moves: 3 }) });
    play.mockClear();
    await won.rerender(
      table({ moves: 4, status: 'over', winners: [0], last: { seat: 0, takenCount: 2, pishpirik: null } }),
    );
    await act(() => jest.advanceTimersByTime(500));
    expect(sounds()).toEqual(['take', 'win']);

    play.mockClear();
    const lost = await renderHook((m: PishpirikTableModel) => useTableFeel(m), { initialProps: table({ moves: 3 }) });
    play.mockClear();
    await lost.rerender(
      table({ moves: 4, status: 'over', winners: [1], last: { seat: 1, takenCount: 2, pishpirik: null } }),
    );
    await act(() => jest.advanceTimersByTime(500));
    expect(sounds()).toEqual(['take']);
  });
});

describe('the speaker button', () => {
  it('turns sound and vibration off and on, remembered on this device', async () => {
    await render(<SoundButton />);
    const speaker = screen.getByRole('switch', { name: 'Sound and vibration' });
    expect(speaker).toBeChecked();
    await fireEvent.press(speaker);
    expect(speaker).not.toBeChecked();
    expect(soundOn()).toBe(false);
    expect(localStorage.getItem('pishpirik.sound')).toBe('off');
    await fireEvent.press(speaker);
    expect(soundOn()).toBe(true);
  });

  it('with sound off, nothing plays and nothing vibrates', () => {
    jest.restoreAllMocks();
    const motor = jest.requireMock<{ notificationAsync: jest.Mock }>('expo-haptics').notificationAsync;
    motor.mockClear();
    feel.buzz('success');
    expect(motor).toHaveBeenCalledTimes(1);
    setSoundOn(false);
    feel.buzz('success');
    feel.play('card');
    expect(motor).toHaveBeenCalledTimes(1);
  });
});

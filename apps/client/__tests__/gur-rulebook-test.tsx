import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { tileId } from '@gur/engine';
import type { PlayerView } from '@gur/engine';
import { CloseMoment } from '@/components/CloseMoment';
import { FRESH_MS } from '@/components/FreshCover';
import { GurRulebook } from '@/components/GurRulebook';
import { setLanguage } from '@/i18n';
import { en } from '@/i18n/en';
import { sq } from '@/i18n/sq';

afterEach(() => setLanguage('en'));

describe("Gur's rulebook", () => {
  it('has every part, with the pictures for melds, taking a tile and closing, and goes back', async () => {
    const onBack = jest.fn();
    await render(<GurRulebook onBack={onBack} />);
    expect(screen.getByRole('header', { name: 'How to play Gur' })).toBeOnTheScreen();
    for (const title of [
      'The goal',
      'The tiles and the joker',
      'Melds',
      'A turn',
      'Closing',
      'Points',
      'A match',
      'Playing well',
    ]) {
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    }
    expect(screen.getByTestId('scene-set')).toHaveTextContent(/A meld/);
    expect(screen.getByTestId('scene-setTwin')).toHaveTextContent(/Not a meld/);
    expect(screen.getByTestId('scene-aceHigh')).toHaveTextContent(/With 12-13-1 only/);
    expect(screen.getByTestId('scene-wrap')).toHaveTextContent(/Not a meld/);
    expect(screen.getByTestId('scene-take')).toHaveTextContent(/You can take it/);
    expect(screen.getByTestId('scene-closeOk')).toHaveTextContent(/You can close/);
    expect(screen.getByTestId('scene-closeNo')).toHaveTextContent(/Not yet/);
    // every picture is the game's own tiles: four in the run, the full rack and its 15th tile to close
    expect(within(screen.getByTestId('scene-run')).getAllByTestId('tile')).toHaveLength(4);
    expect(within(screen.getByTestId('scene-closeOk')).getAllByTestId('tile')).toHaveLength(15);
    await fireEvent.press(screen.getByRole('button', { name: '‹ Gur' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('in Albanian too, saying as much as the English', async () => {
    setLanguage('sq');
    await render(<GurRulebook onBack={() => {}} />);
    expect(screen.getByRole('header', { name: 'Si luhet Guri' })).toBeOnTheScreen();
    expect(screen.getByTestId('scene-closeOk')).toHaveTextContent(/Mund të mbyllësh/);
    const parts = ['goal', 'tiles', 'melds', 'turn', 'close', 'points', 'match', 'tips'] as const;
    for (const key of parts) {
      const a = en.rulebook[key] as { body?: readonly string[]; bullets?: readonly string[] };
      const b = sq.rulebook[key] as { body?: readonly string[]; bullets?: readonly string[] };
      expect([key, b.body?.length, b.bullets?.length]).toEqual([key, a.body?.length, a.bullets?.length]);
    }
  });
});

describe('the moment of a close', () => {
  /** Just what the moment reads: Ana (seat 1) closed with a red 8, the real joker (indicator red 7). */
  const view = (double: boolean) =>
    ({
      seat: 0,
      round: { joker: { color: 'red', number: 8 } },
      players: [
        { groups: null },
        {
          groups: [
            [tileId('blue', 1), tileId('blue', 2), tileId('blue', 3)],
            [tileId('black', 9), tileId('yellow', 9), tileId('red', 9)],
          ],
        },
      ],
      results: [{ round: 1, reason: 'close', winners: [1], scores: [20, -20], double, closingTile: tileId('red', 8) }],
    }) as unknown as PlayerView;

  it('shows the closer’s groups, the closing tile and the words, and a ×2 stamp for a double', async () => {
    const onDone = jest.fn();
    await render(<CloseMoment view={view(true)} headline="Ana with the joker: double!" onDone={onDone} />);
    const moment = screen.getByTestId('close-moment');
    expect(within(moment).getByRole('header', { name: 'Ana with the joker: double!' })).toBeOnTheScreen();
    // the closer's six tiles in their groups, and the closing tile
    expect(within(moment).getAllByTestId('tile')).toHaveLength(7);
    expect(screen.getByTestId('double-stamp')).toHaveTextContent('×2');
    // a tap in the first instant was meant for the table; then one skips it
    await fireEvent.press(moment);
    expect(onDone).not.toHaveBeenCalled();
    await act(() => new Promise((resolve) => setTimeout(resolve, FRESH_MS + 20)));
    await fireEvent.press(moment);
    expect(onDone).toHaveBeenCalled();
  });

  it('no stamp for an ordinary close', async () => {
    await render(<CloseMoment view={view(false)} headline="Ana closed!" onDone={() => {}} />);
    expect(screen.queryByTestId('double-stamp')).toBeNull();
  });
});

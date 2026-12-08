import { fireEvent, render, screen } from '@testing-library/react-native';
import { setLanguage } from '@/i18n';
import { PishpirikRulebook } from '@/pishpirik/Rulebook';
import { RULEBOOK_TEXT } from '@/pishpirik/rulebookText';

afterEach(() => setLanguage('en'));

describe("Pishpirik's rulebook", () => {
  it('has every part, with the pictures where they belong, and goes back', async () => {
    setLanguage('en');
    const onBack = jest.fn();
    await render(<PishpirikRulebook onBack={onBack} />);
    expect(screen.getByRole('header', { name: 'How to play Pishpirik' })).toBeOnTheScreen();
    for (const title of [
      'The goal',
      'A round',
      'When you can take the cards',
      'Pishpirik',
      'Points at the end of a round',
      'Winning',
      'Modes and options',
      'Playing well',
    ]) {
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    }
    // a take, a jack, only the top card counts, a jack on an empty table, and the pishpiriks
    expect(screen.getByLabelText('Your 7 on a 7 on top: you take all four cards.')).toBeOnTheScreen();
    expect(screen.getByTestId('scene-onlyTop')).toHaveTextContent(/Stays on the table/);
    expect(screen.getByTestId('scene-pishpirik')).toHaveTextContent(/Pishpirik \+10/);
    expect(screen.getByTestId('scene-jackPishpirik')).toHaveTextContent(/Jack pishpirik \+15/);
    expect(screen.getByTestId('scene-jackOnLone')).toHaveTextContent(/Takes it, no bonus/);
    expect(screen.getByText('All the cards together')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '‹ Pishpirik' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('in Albanian too', async () => {
    setLanguage('sq');
    await render(<PishpirikRulebook onBack={() => {}} />);
    expect(screen.getByRole('header', { name: 'Si luhet Pishpiriku' })).toBeOnTheScreen();
    expect(screen.getByTestId('scene-pishpirik')).toHaveTextContent(/Pishpirik \+10/);
    expect(screen.getByText('Të gjitha letrat bashkë')).toBeOnTheScreen();
  });

  it('says the same in both languages: as many paragraphs, points, rows', () => {
    const { en, sq } = RULEBOOK_TEXT;
    for (const key of Object.keys(en.sections) as (keyof typeof en.sections)[]) {
      expect([key, sq.sections[key].body?.length, sq.sections[key].bullets?.length]).toEqual([
        key,
        en.sections[key].body?.length,
        en.sections[key].bullets?.length,
      ]);
    }
    expect(sq.pointsTable.map((r) => r.points)).toEqual(en.pointsTable.map((r) => r.points));
  });
});

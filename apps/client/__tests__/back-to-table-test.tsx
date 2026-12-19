import { act, render } from '@testing-library/react-native';
import { router, usePathname } from 'expo-router';
import { gurGameEnded, pishpirikGameEnded, useBackToYourTable } from '@/online/backToTable';
import { online, pishpirikOnline } from '@/online/connection';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: jest.fn(() => '/') }));

/** A stand-in for each game's connection: a seat saved or not, and the server's answer when asked. */
jest.mock('@/online/connection', () => {
  const fake = () => ({
    hasSavedSession: jest.fn(() => false),
    resume: jest.fn(async () => false),
    leave: jest.fn(async () => {}),
    get: jest.fn(() => ({ lobby: null })),
  });
  return { online: fake(), pishpirikOnline: fake() };
});

type Fake = {
  hasSavedSession: jest.Mock;
  resume: jest.Mock;
  leave: jest.Mock;
  get: jest.Mock;
};
const gur = online as unknown as Fake;
const pishpirik = pishpirikOnline as unknown as Fake;
const pathname = usePathname as jest.Mock;
const push = router.push as jest.Mock;

/** A seat held at a table whose game is in the given state, which the server lets you back into. */
function seated(fake: Fake, lobby: object) {
  fake.hasSavedSession.mockReturnValue(true);
  fake.resume.mockResolvedValue(true);
  fake.get.mockReturnValue({ lobby });
}

function Opened() {
  useBackToYourTable();
  return null;
}

async function open() {
  const screen = await render(<Opened />);
  await act(async () => {});
  return screen;
}

beforeEach(() => {
  jest.clearAllMocks();
  for (const fake of [gur, pishpirik]) {
    fake.hasSavedSession.mockReturnValue(false);
    fake.resume.mockResolvedValue(false);
    fake.get.mockReturnValue({ lobby: null });
  }
  pathname.mockReturnValue('/');
});

describe('the app opened again while a seat is held at a table', () => {
  it('goes straight back to a Gur game that is still on', async () => {
    seated(gur, { game: { status: 'playing' }, opponentLeft: null });
    await open();
    expect(gur.resume).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/lobby');
    expect(gur.leave).not.toHaveBeenCalled();
  });

  it("goes back to a Pishpirik table too, from Gur's or Pishpirik's first screen", async () => {
    seated(pishpirik, { game: { status: 'playing' } });
    pathname.mockReturnValue('/pishpirik');
    await open();
    expect(push).toHaveBeenCalledWith('/pishpirik/lobby');
  });

  it('leaves a game that has ended quietly, and stays where it opened', async () => {
    seated(gur, { game: { status: 'matchOver' } });
    seated(pishpirik, { game: { status: 'playing' }, opponentLeft: { name: 'Ben', chatId: 'c', ended: true } });
    await open();
    expect(gur.leave).toHaveBeenCalledTimes(1);
    expect(pishpirik.leave).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('does nothing when the seat is gone, or when nothing was saved', async () => {
    gur.hasSavedSession.mockReturnValue(true);
    await open();
    expect(gur.resume).toHaveBeenCalledTimes(1);
    expect(pishpirik.resume).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('leaves a page opened elsewhere alone: a reloaded table goes back by itself, a link keeps its screen', async () => {
    seated(gur, { game: { status: 'playing' } });
    for (const where of ['/lobby', '/friends', '/shop']) {
      pathname.mockReturnValue(where);
      await open();
    }
    expect(gur.resume).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('does not pull a player back who tapped on while the server was answering', async () => {
    gur.hasSavedSession.mockReturnValue(true);
    gur.get.mockReturnValue({ lobby: { game: { status: 'playing' } } });
    let answer: (back: boolean) => void = () => {};
    gur.resume.mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));
    const screen = await render(<Opened />);
    pathname.mockReturnValue('/practice');
    await screen.rerender(<Opened />);
    await act(async () => answer(true));
    expect(push).not.toHaveBeenCalled();
  });
});

describe('a game that has ended', () => {
  it('is over, or was ended because the other player went', () => {
    expect(gurGameEnded(null)).toBe(false);
    expect(gurGameEnded({ game: null } as never)).toBe(false);
    expect(gurGameEnded({ game: { status: 'roundOver' } } as never)).toBe(false);
    expect(gurGameEnded({ game: { status: 'matchOver' } } as never)).toBe(true);
    expect(gurGameEnded({ game: { status: 'playing' }, opponentLeft: { ended: false } } as never)).toBe(false);
    expect(gurGameEnded({ game: { status: 'playing' }, opponentLeft: { ended: true } } as never)).toBe(true);
    expect(pishpirikGameEnded({ game: { status: 'roundOver' } } as never)).toBe(false);
    expect(pishpirikGameEnded({ game: { status: 'over' } } as never)).toBe(true);
    expect(pishpirikGameEnded({ game: null, opponentLeft: { ended: true } } as never)).toBe(true);
  });
});

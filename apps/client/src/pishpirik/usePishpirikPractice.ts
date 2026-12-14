import { useEffect, useMemo, useReducer, useState } from 'react';
import { TURN_SECONDS, playerView, sideOf } from '@gur/pishpirik';
import type { CardId, Game, Settings } from '@gur/pishpirik';
import { YOU, initialState, newPracticeGame, practiceReducer } from './practice';
import type { PishpirikTableModel } from './model';
import { usePT } from './strings';
import { useShop } from '@/account';
import { ownLook } from '@/account/shop';
import { usePracticeReward } from '@/account/practiceReward';
import type { ThemeId } from '@/cosmetics/themes';

export type PracticeOptions = {
  settings: Settings;
  /** How long a bot takes over its turn, in milliseconds. */
  botDelayMs?: number;
  /** Your turn clock (15 seconds). */
  timer?: boolean;
  /** Starts a game; tests pass a fixed one. */
  newGame?: (settings: Settings) => Game;
  /** The deck is cut before every round (the game's own screen; tests start from a fixed deal). */
  cut?: boolean;
};

export const FAST_BOTS = 300;

/** A Pishpirik game against bots on this device, as a table model. */
export function usePishpirikPractice({
  settings,
  botDelayMs = 5000,
  timer = true,
  newGame = newPracticeGame,
  cut = false,
}: PracticeOptions): PishpirikTableModel {
  const pt = usePT();
  const [state, dispatch] = useReducer(practiceReducer, undefined, () => initialState(newGame(settings)));
  const [tick, setTick] = useState<{ turn: string; left: number } | null>(null);
  // Who won the last game against the bots wears the plis, remembered on this device.
  const [plisNames, setPlisNames] = useState(loadPlis);
  // While the deck is being cut, the bots and your clock wait.
  const [held, setHeld] = useState(false);
  const { game, selected, message, moves } = state;
  const yourTurn = game.status === 'playing' && game.round.current === YOU;
  const turn = `${game.roundNumber}:${moves}`;

  // The bots play their turns one after another.
  const botPlaying = game.status === 'playing' && game.round.current !== YOU && !held;
  useEffect(() => {
    if (!botPlaying) return;
    const id = setTimeout(() => dispatch({ type: 'bot' }), botDelayMs);
    return () => clearTimeout(id);
  }, [botPlaying, turn, botDelayMs]);

  // Your clock: when it runs out, the bot's best card is played for you (rule 15.2).
  const timing = timer && yourTurn && !held;
  useEffect(() => {
    if (!timing) return;
    const deadline = Date.now() + TURN_SECONDS * 1000;
    const update = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTick({ turn, left });
      if (left === 0) {
        clearInterval(id);
        dispatch({ type: 'timeout' });
      }
    };
    const id = setInterval(update, 250);
    const first = setTimeout(update, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [timing, turn]);
  const secondsLeft = timing ? (tick?.turn === turn ? tick.left : TURN_SECONDS) : null;

  const view = useMemo(() => playerView(game, YOU), [game]);
  // Every player sees their own cards; the bots have no look of their own.
  const mine = useShop();
  const theme = mine.loadout.cards as ThemeId;
  const me = ownLook(mine, 'pishpirik');
  const looks = useMemo(() => game.players.map((_, seat) => (seat === YOU ? me : null)), [game.players, me]);
  usePracticeReward('pishpirik', game.status === 'over' ? game : null);
  const names = useMemo(
    () => game.players.map((_, seat) => (seat === YOU ? pt.you : pt.bot(seat))),
    [game.players, pt],
  );
  const seatKey = (seat: number) => (seat === YOU ? PLIS_YOU : names[seat]!);

  // A game won: its winners take the plis (once, when the game ends), remembered on this device.
  const [crowned, setCrowned] = useState<Game | null>(null);
  if (game.status === 'over' && crowned !== game) {
    setCrowned(game);
    setPlisNames(
      game.players.flatMap((_, seat) =>
        game.winners.includes(sideOf(game.settings.mode, seat)) ? [seat === YOU ? PLIS_YOU : names[seat]!] : [],
      ),
    );
  }
  useEffect(() => savePlis(plisNames), [plisNames]);
  const plis = game.players.flatMap((_, seat) => (plisNames.includes(seatKey(seat)) ? [seat] : []));
  const actions = useMemo(
    () => ({
      tap: (card: CardId) => dispatch({ type: 'tap', card }),
      play: (card: CardId) => dispatch({ type: 'play', card }),
      showHidden: () => dispatch({ type: 'showHidden' }),
      nextRound: () => dispatch({ type: 'nextRound', rng: Math.random }),
    }),
    [],
  );
  const playAgain = () => dispatch({ type: 'restart', game: newGame(settings) });

  return {
    view,
    theme,
    looks,
    names,
    selected,
    message,
    moves,
    secondsLeft,
    totalSeconds: TURN_SECONDS,
    yourTurn,
    ...actions,
    playAgain,
    plis,
    hold: setHeld,
    cut,
  };
}

/** How the plis remembers you (the bots by their names). */
const PLIS_YOU = '\u0000you';
const PLIS_KEY = 'pishpirik.plis';

function loadPlis(): string[] {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(PLIS_KEY) ?? '[]') as unknown;
    return Array.isArray(saved) ? saved.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

function savePlis(names: string[]): void {
  try {
    globalThis.localStorage?.setItem(PLIS_KEY, JSON.stringify(names));
  } catch {
    // Not remembered this time.
  }
}

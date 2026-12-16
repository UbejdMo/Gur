import { useEffect, useMemo, useRef, useState } from 'react';
import type { CardId } from '@gur/pishpirik';
import { ASKED, GUIDED_SETTINGS, guidedGame, pishpirikStep } from './guided';
import type { PishpirikStep } from './guided';
import type { PishpirikTableModel } from './model';
import { usePishpirikPractice } from './usePishpirikPractice';

/** The bot takes its time in the guided game, so you can see what it plays. */
export const GUIDED_BOT_MS = 1800;

/**
 * Pishpirik's guided first game: the bots game from the lesson's deck (`guided.ts`), no clock,
 * and only the card each step asks for. Another card is not played; `refused` says so until the
 * step moves on. The guarded moves read the game through a ref, so they stay the same functions
 * from render to render, as the table's drag handlers need.
 */
export function useGuidedPishpirik(botDelayMs: number = GUIDED_BOT_MS) {
  const model = usePishpirikPractice({ settings: GUIDED_SETTINGS, botDelayMs, timer: false, newGame: guidedGame });
  const [intro, setIntro] = useState(0);
  const [refusal, setRefusal] = useState<{ step: PishpirikStep; moves: number } | null>(null);
  const step = pishpirikStep(model.moves, intro, model.yourTurn);

  const live = useRef({ step, model });
  useEffect(() => {
    live.current = { step, model };
  });

  const guarded = useMemo(() => {
    /** Whether this card may be played now; if not, the coach says why. */
    const allowed = (card: CardId) => {
      const { step, model } = live.current;
      if (ASKED[step] === card) return true;
      setRefusal({ step, moves: model.moves });
      return false;
    };
    return {
      // The first tap only picks a card; the second (on the picked card) plays it.
      tap: (card: CardId) => {
        const { model } = live.current;
        if (model.selected !== card || allowed(card)) model.tap(card);
      },
      play: (card: CardId) => {
        if (allowed(card)) live.current.model.play(card);
      },
    };
  }, []);

  const table: PishpirikTableModel = { ...model, ...guarded };
  return {
    table,
    step,
    /** How many of the words have been read (the first two steps). */
    intro,
    /** Past the current words. */
    next: () => setIntro((i) => i + 1),
    /** The step whose card was refused, while still on it: the coach says which card to play. */
    refused: refusal && refusal.step === step && refusal.moves === model.moves ? refusal.step : null,
  };
}

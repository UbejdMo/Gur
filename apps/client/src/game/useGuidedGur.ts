import { useEffect, useMemo, useRef, useState } from 'react';
import type { TileId } from '@gur/engine';
import { guidedGame, guidedLayout, guidedStep, looseTile, playRefusal } from './guided';
import type { GuidedRefusal, GuidedStep } from './guided';
import type { Place } from './practiceReducer';
import { usePracticeGame } from './usePracticeGame';

/** The bot takes its time in the guided game, so you can see what it does. */
export const GUIDED_BOT_MS = 1800;
const START = guidedLayout();

/**
 * Gur's guided first game: the practice game from the guided deal (`guided.ts`), no clock, and
 * only the moves the lesson is about. A move outside it is not made; the coach says why instead
 * (`note`), until the step moves on. The guarded moves read the game through a ref, so they stay
 * the same functions from render to render, as the rack's drag handlers need.
 */
export function useGuidedGur(botDelayMs: number = GUIDED_BOT_MS) {
  const p = usePracticeGame({ aceHigh: true, botDelayMs, timer: false, newGame: guidedGame, layout: START });
  const [intro, setIntro] = useState(0);
  const [refusal, setRefusal] = useState<{ why: GuidedRefusal; step: GuidedStep } | null>(null);
  const step = guidedStep(p.game, intro, p.canClose);

  const live = useRef({ step, p });
  useEffect(() => {
    live.current = { step, p };
  });

  const guarded = useMemo(() => {
    const refuse = (why: GuidedRefusal) => setRefusal({ why, step: live.current.step });
    const play = (tile: TileId, act: (tile: TileId) => void, onMiddle = false) => {
      const { step, p } = live.current;
      const why = playRefusal(step, tile, p.canCloseWith, onMiddle);
      if (why) refuse(why);
      else act(tile);
    };
    return {
      dropUp: (tile: TileId, onMiddle?: boolean) =>
        play(tile, (played) => live.current.p.dropUp(played, onMiddle), onMiddle),
      discard: (tile?: TileId) => {
        const played = tile ?? live.current.p.selected;
        if (played !== null) play(played, live.current.p.discard);
      },
      close: (tile?: TileId) => {
        const { step, p } = live.current;
        if (step === 'close') p.close(tile);
        else refuse(step === 'arrange' ? 'arrangeFirst' : 'wait');
      },
      drawMiddle: (at?: Place) => {
        const { step, p } = live.current;
        if (step === 'draw') p.drawMiddle(at);
        else refuse('wait');
      },
      takeDiscard: () => refuse('middle'),
      takeIndicator: () => refuse('middle'),
    };
  }, []);

  return {
    table: { ...p, ...guarded },
    step,
    /** Past the current words (the first three steps). */
    next: () => setIntro((i) => i + 1),
    /** Why the last move was not made, while still on the step it was tried in. */
    note: refusal && refusal.step === step ? refusal.why : null,
    /** The tile that fits nowhere still on the rack: the one to close with. */
    loose: looseTile(p.hand),
  };
}

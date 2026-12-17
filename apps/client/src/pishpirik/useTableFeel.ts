import { useEffect, useRef } from 'react';
import { useTurnBuzz } from '@/hooks/useTurnBuzz';
import { vibration } from '@/hooks/vibration';
import { feel } from './feel';
import type { PishpirikTableModel } from './model';

/** The win sound waits for the last card's sound to finish. */
const AFTER_LAST_CARD_MS = 450;
/** A deal right after a play: the cards fly in once the play has landed. */
const AFTER_PLAY_MS = 380;

/**
 * Sounds and vibration for what happens at the table, for the bots game and online alike:
 * a card thrown, a pile taken, a pishpirik, a deal, a game won. Your own moves (and your
 * partner's captures) also vibrate the phone, and your turn coming gives the long buzz, the same
 * as Gur's (even with the sound off: only the vibration switch stops it). Nothing plays for
 * what was already on the table when it opened (a reload, coming back to a game).
 */
export function useTableFeel(model: PishpirikTableModel): void {
  const { view, moves } = model;
  useTurnBuzz(model.yourTurn, vibration.yourTurn);
  const over = view.status === 'over' || !!model.tableWinners;
  const seen = useRef<{ moves: number; stock: number; round: number; over: boolean } | null>(null);
  // Sounds still to come are only dropped when the table closes: the next move must not cut off a deal.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    const before = seen.current;
    seen.current = { moves, stock: view.stockCount, round: view.roundNumber, over };
    const later = (ms: number, act: () => void) => {
      const id = setTimeout(() => {
        timers.current = timers.current.filter((t) => t !== id);
        act();
      }, ms);
      timers.current.push(id);
    };

    if (!before) {
      // A game that has just begun: the first cards being dealt.
      if (view.status === 'playing' && moves === 0 && view.hand.length > 0) feel.play('deal');
      return;
    }

    const played = moves !== before.moves && view.lastPlay !== null;
    if (played) {
      const last = view.lastPlay!;
      const yours = last.seat === view.seat;
      const yourSide = view.players[last.seat]!.side === view.side;
      if (last.pishpirik) {
        feel.play('pishpirik');
        if (yourSide) feel.buzz('success');
      } else if (last.takenCount > 0) {
        feel.play('take');
        if (yourSide) feel.buzz('medium');
      } else {
        feel.play('card');
        if (yours) feel.buzz('light');
      }
    }

    const dealt = view.stockCount < before.stock || view.roundNumber !== before.round;
    if (dealt && view.status === 'playing') {
      if (played) later(AFTER_PLAY_MS, () => feel.play('deal'));
      else feel.play('deal');
    }

    if (over && !before.over) {
      const winners = model.tableWinners ?? view.winners;
      if (winners.includes(view.side)) later(played ? AFTER_LAST_CARD_MS : 0, () => feel.play('win'));
    }
  }, [moves, view.stockCount, view.roundNumber, view.status, over]); // eslint-disable-line react-hooks/exhaustive-deps
}

import { useEffect, useRef } from 'react';
import { shop } from '@/account';
import { tellReward } from '@/online/rewardNews';

/**
 * A game against bots played to the end pays a few coins, a few times a day (the database keeps
 * count: `claim_practice`). `finished` is the game once it is over, null before.
 */
export function usePracticeReward(game: 'gur' | 'pishpirik', finished: object | null): void {
  const paid = useRef<object | null>(null);
  useEffect(() => {
    if (!finished || paid.current === finished) return;
    paid.current = finished;
    void shop.claimPractice().then((coins) => tellReward({ game, coins, title: null, achievements: [] }));
  }, [finished, game]);
}

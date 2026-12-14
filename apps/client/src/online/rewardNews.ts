import { useSyncExternalStore } from 'react';
import type { RewardNews } from '@gur/server/protocol';

/**
 * What a game just paid you (coins, a new title, achievements), shown for a few seconds over
 * whatever screen you are on (`RewardToast`). Online games are told by the game server; a game
 * against bots by the app itself.
 */
let latest: { news: RewardNews; key: number } | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function tellReward(news: RewardNews): void {
  if (news.coins <= 0 && !news.title && news.achievements.length === 0) return;
  latest = { news, key: ++count };
  for (const listener of [...listeners]) listener();
}

export function clearReward(key: number): void {
  if (latest?.key !== key) return;
  latest = null;
  for (const listener of [...listeners]) listener();
}

export function useRewardNews(): { news: RewardNews; key: number } | null {
  return useSyncExternalStore(
    (change) => {
      listeners.add(change);
      return () => listeners.delete(change);
    },
    () => latest,
    () => latest,
  );
}

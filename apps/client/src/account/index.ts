import { useEffect, useSyncExternalStore } from 'react';
import { Account } from './account';
import type { AccountSnapshot } from './account';
import { accountsConfig } from './config';
import { Friends } from './friends';
import type { LeaderboardBackend } from './leaderboard';
import type { FriendsSnapshot } from './friends';
import { Messages } from './messages';
import type { MessagesSnapshot } from './messages';
import { Shop } from './shop';
import type { ShopSnapshot } from './shop';
import { supabaseBackend } from './supabaseBackend';
import { whenBack } from '@/online/reach';

const config = accountsConfig();
const backend = config ? supabaseBackend(config.url, config.key) : null;

/** The app's one account. */
export const account = new Account(backend);

/** Your coins, what you own and what you use, kept with your account. */
export const shop = new Shop(account, backend?.shop ?? null);
shop.start();

/** The signed-in player's friends and requests. */
export const friends = new Friends(backend?.friends ?? null);

/** The signed-in player's messages, and the players they blocked. */
export const messages = new Messages(backend?.messages ?? null);

/** The leaderboards of both games; null when the game has no accounts (then there are none). */
export const leaderboards: LeaderboardBackend | null = backend?.leaderboard ?? null;

// The connection is back: what could not be fetched is asked for again, without waiting for a tap.
whenBack(() => {
  account.lookAgain();
  if (shop.get().status === 'failed') void shop.refresh();
  if (friends.get().status === 'failed') void friends.refresh();
  if (messages.get().status === 'failed') void messages.refresh();
});

/** Your account as it is right now. */
export function useAccount(): AccountSnapshot {
  return useSyncExternalStore(account.subscribe, account.get, account.get);
}

/** Your coins, items and what you use, as they are right now (Classic while signed out). */
export function useShop(): ShopSnapshot {
  return useSyncExternalStore(shop.subscribe, shop.get, shop.get);
}

/** How often a screen that shows friends looks for news (a request, an answer). */
const LOOK_EVERY_MS = 30_000;

/**
 * Your friends and requests as they are right now. While a screen uses this and you are
 * signed in, the list is fetched, and fetched again every half minute as long as the game
 * is in front of you. Signed out, it is empty.
 */
export function useFriends(): FriendsSnapshot {
  const { status } = useAccount();
  useEffect(() => {
    if (status !== 'signedIn') {
      friends.clear();
      return;
    }
    void friends.refresh();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void friends.refresh();
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [status]);
  return useSyncExternalStore(friends.subscribe, friends.get, friends.get);
}

/**
 * Your conversations as they are right now. Like useFriends: fetched while a screen uses it
 * and you are signed in, and again every half minute while the game is in front of you.
 */
export function useMessages(): MessagesSnapshot {
  const { status } = useAccount();
  useEffect(() => {
    if (status !== 'signedIn') {
      messages.clear();
      return;
    }
    void messages.refresh();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void messages.refresh();
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [status]);
  return useSyncExternalStore(messages.subscribe, messages.get, messages.get);
}

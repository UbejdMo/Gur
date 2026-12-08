import { useSyncExternalStore } from 'react';
import { isThemeId } from './themes';
import type { ThemeId } from './themes';

/**
 * The design each player chose for each game, kept on this device (Classic until they choose).
 * While designs are being tried out, every design can be chosen for free; owning designs with an
 * account (and buying them) comes later, once they are approved.
 *
 * The app sends the chosen design to the game server when it sits at a table and whenever it
 * changes; the server decides which design a round uses and tells everyone.
 */
export type DesignGame = 'gur' | 'pishpirik';

const KEY = 'gur.designs';

type Choices = Record<DesignGame, ThemeId>;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function load(): Choices {
  const choices: Choices = { gur: 'classic', pishpirik: 'classic' };
  try {
    const saved = JSON.parse(storage()?.getItem(KEY) ?? 'null') as Partial<Record<DesignGame, unknown>> | null;
    if (saved && isThemeId(saved.gur)) choices.gur = saved.gur;
    if (saved && isThemeId(saved.pishpirik)) choices.pishpirik = saved.pishpirik;
  } catch {
    // a broken entry: start again from Classic
  }
  return choices;
}

let choices: Choices = load();
const listeners = new Set<(game: DesignGame, theme: ThemeId) => void>();

/** The design chosen for a game. */
export function equipped(game: DesignGame): ThemeId {
  return choices[game];
}

/** Chooses a design for a game, remembered on this device. */
export function equip(game: DesignGame, theme: ThemeId): void {
  if (choices[game] === theme) return;
  choices = { ...choices, [game]: theme };
  try {
    storage()?.setItem(KEY, JSON.stringify(choices));
  } catch {
    // storage full or blocked: it lasts until the app closes
  }
  for (const listener of [...listeners]) listener(game, theme);
}

/** Hears every change of design (the connections tell the server). */
export function onEquip(listener: (game: DesignGame, theme: ThemeId) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: forgets every choice, as on a new device. */
export function resetEquipped(): void {
  choices = load();
}

export function useEquipped(game: DesignGame): ThemeId {
  return useSyncExternalStore(
    (change) => onEquip(() => change()),
    () => choices[game],
    () => choices[game],
  );
}

/**
 * Modes, sides and the options chosen before a game (rulebook sections 1 and 14).
 */
import { RuleError } from './errors';

/** 1v1, three or four players each for themselves, or two teams of two (rule 1.1). */
export const MODES = ['1v1', 'three', 'four', 'teams'] as const;
export type Mode = (typeof MODES)[number];

export const TARGETS = [101, 121, 151] as const;
export type Target = (typeof TARGETS)[number];

export interface Settings {
  mode: Mode;
  /** The score that ends the game (rule 13.1). */
  target: Target;
  /** Whether the last card of a round can make a pishpirik (rule 10.5). */
  lastCardPishpirik: boolean;
  /** Pishpiriks cancel each other at the end of a round (rule 12.5); only in 1v1 and teams. */
  rrezimi: boolean;
}

/** The defaults of rule 14. */
export const DEFAULT_SETTINGS: Settings = { mode: '1v1', target: 121, lastCardPishpirik: true, rrezimi: true };

export function playerCountOf(mode: Mode): number {
  return mode === '1v1' ? 2 : mode === 'three' ? 3 : 4;
}

/** How many sides score: every player, or two teams (rule 1.2). */
export function sideCountOf(mode: Mode): number {
  return mode === 'teams' ? 2 : playerCountOf(mode);
}

/** The side a seat plays for. In teams, partners sit opposite: seats 0 and 2, seats 1 and 3 (rule 1.2). */
export function sideOf(mode: Mode, seat: number): number {
  return mode === 'teams' ? seat % 2 : seat;
}

/** The seats of a side. */
export function seatsOf(mode: Mode, side: number): number[] {
  return mode === 'teams' ? [side, side + 2] : [side];
}

/** Rrëzimi is only offered in 1v1 and teams (rule 12.5). */
export function rrezimiAllowed(mode: Mode): boolean {
  return mode === '1v1' || mode === 'teams';
}

/** Checks settings that came from outside (an app, a lobby), and returns them. */
export function checkSettings(settings: Settings): Settings {
  if (!MODES.includes(settings.mode)) throw new RuleError('Unknown game mode');
  if (!TARGETS.includes(settings.target)) throw new RuleError('The target score must be 101, 121 or 151');
  if (typeof settings.lastCardPishpirik !== 'boolean' || typeof settings.rrezimi !== 'boolean') {
    throw new RuleError('Options must be on or off');
  }
  return settings;
}

/** Whether rrëzimi applies to these settings: on, and only in 1v1 and teams (rule 12.5). */
export function rrezimiApplies(settings: Settings): boolean {
  return settings.rrezimi && rrezimiAllowed(settings.mode);
}

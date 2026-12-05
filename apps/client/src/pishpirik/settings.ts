/**
 * The options for a Pishpirik game against bots, remembered on this device between visits,
 * and the address of the table that plays them.
 */
import { DEFAULT_SETTINGS, MODES, TARGETS } from '@gur/pishpirik';
import type { Mode, Settings, Target } from '@gur/pishpirik';

export type PracticeSettings = Settings & { seconds: number };

export const MIN_BOT_SECONDS = 1;
export const MAX_BOT_SECONDS = 10;
export const DEFAULT_PRACTICE: PracticeSettings = { ...DEFAULT_SETTINGS, seconds: 5 };
const KEY = 'gur.pishpirik.bots';

/** A whole number of seconds from 1 to 10, whatever came in. */
export function botSeconds(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (raw === undefined || raw === null || raw === '' || !Number.isFinite(n)) return DEFAULT_PRACTICE.seconds;
  return Math.min(MAX_BOT_SECONDS, Math.max(MIN_BOT_SECONDS, n));
}

/** Options from anywhere (storage, an address), made safe: anything unknown falls back to the default. */
export function cleanSettings(raw: Record<string, unknown> | null | undefined): PracticeSettings {
  const r = raw ?? {};
  const mode = MODES.includes(r.mode as Mode) ? (r.mode as Mode) : DEFAULT_PRACTICE.mode;
  const target = TARGETS.includes(Number(r.target) as Target) ? (Number(r.target) as Target) : DEFAULT_PRACTICE.target;
  const flag = (v: unknown, fallback: boolean) =>
    v === true || v === '1' ? true : v === false || v === '0' ? false : fallback;
  return {
    mode,
    target,
    lastCardPishpirik: flag(r.lastCardPishpirik ?? r.last, DEFAULT_PRACTICE.lastCardPishpirik),
    rrezimi: flag(r.rrezimi ?? r.rr, DEFAULT_PRACTICE.rrezimi),
    seconds: botSeconds(r.seconds),
  };
}

export function loadPracticeSettings(): PracticeSettings {
  try {
    return cleanSettings(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_PRACTICE;
  }
}

export function savePracticeSettings(settings: PracticeSettings): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Not remembered this time (storage blocked).
  }
}

/** The address of a game against bots with these options. */
export function practiceAddress(s: PracticeSettings): string {
  return `/pishpirik/play?mode=${s.mode}&target=${s.target}&last=${s.lastCardPishpirik ? 1 : 0}&rr=${s.rrezimi ? 1 : 0}&seconds=${botSeconds(s.seconds)}`;
}

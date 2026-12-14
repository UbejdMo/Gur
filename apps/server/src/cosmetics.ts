/**
 * The round design of older apps (before the shop): each round was drawn in one design for
 * everyone, the Pishpirik dealer's or the Gur starting player's. Kept so those apps keep working;
 * the app now shows every player their own designs and sends Classic here, and what players use
 * is read from their account instead (rewards.ts). The list must match 0006_designs.sql.
 */
export const THEME_IDS = ['classic', 'obsidian', 'kosovo', 'eagle', 'blackGold', 'royalGold'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** A design a player sent: a known id, or Classic for anything else. */
export function themeOf(value: unknown): ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value) ? (value as ThemeId) : 'classic';
}

/** The design a seat brings to a round: a signed-in player's own; Classic for guests and bots. */
export function seatTheme(seat: { bot: boolean; account?: unknown; theme?: ThemeId } | undefined): ThemeId {
  return seat && !seat.bot && seat.account ? (seat.theme ?? 'classic') : 'classic';
}

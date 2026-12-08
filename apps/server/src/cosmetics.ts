/**
 * The designs players can choose for Gur's tiles and Pishpirik's cards (the app draws them; see
 * apps/client/src/cosmetics/themes.ts, which must list the same ids). A design never touches a
 * rule: it is only how the pieces look. The server decides which one a round uses, so every
 * player at the table sees the same: the Pishpirik dealer's, the Gur starting player's. Bots,
 * guests and anything unknown use Classic.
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

import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { FeltGlyph, TableEmblem, artOf } from '@/cosmetics/designArt';
import { tableSkins } from '@/cosmetics/skins';
import type { TableSkin } from '@/cosmetics/skins';
import { isPremium, isThemeId } from '@/cosmetics/themes';
import { material } from '@/theme';

/** The table skin for a design id (Classic for anything unknown). */
export function tableSkinOf(design: string | null | undefined): TableSkin {
  return tableSkins[isThemeId(design) ? design : 'classic'];
}

/** The felt's cloth and light in a design. */
export function feltStyle(skin: TableSkin): ViewStyle {
  return { backgroundColor: skin.felt, backgroundImage: `${material.feltWeave}, ${skin.feltLit}` };
}

/** Whether a design's table carries an emblem in its middle (a premium one's): the game's own print stays off it. */
export function hasEmblem(design: string | null | undefined): boolean {
  return isThemeId(design) && isPremium(design);
}

/**
 * What is printed in the middle of a design's felt, under everything on it: a premium design's
 * emblem, in a square `emblem` across (in the middle of what is left under the top `down` points),
 * or a coin design's glyph from its board, faint, `size` wide.
 */
export function FeltDress({
  skin,
  design,
  size,
  emblem = size,
  down = 0,
}: {
  skin: TableSkin;
  design?: string;
  size: number;
  emblem?: number;
  down?: number;
}) {
  const art = artOf(design);
  if (!art || (!skin.mark && !hasEmblem(design))) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="felt-dress">
      {hasEmblem(design) ? (
        <View style={[styles.under, { top: down }]}>
          <TableEmblem art={art} size={emblem} />
        </View>
      ) : (
        skin.mark && <FeltGlyph art={art} size={size} color={skin.mark} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  under: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});

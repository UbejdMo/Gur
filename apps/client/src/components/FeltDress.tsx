import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { Mark } from '@/cosmetics/CardBacks';
import { FeltArt, artOf } from '@/cosmetics/designArt';
import { rackSkins, tableSkins } from '@/cosmetics/skins';
import type { RackSkin, TableSkin } from '@/cosmetics/skins';
import { isThemeId } from '@/cosmetics/themes';
import { material } from '@/theme';

/** The table skin for a design id (Classic for anything unknown). */
export function tableSkinOf(design: string | null | undefined): TableSkin {
  return tableSkins[isThemeId(design) ? design : 'classic'];
}

/** The rack skin for a design id (Classic for anything unknown). */
export function rackSkinOf(design: string | null | undefined): RackSkin {
  return rackSkins[isThemeId(design) ? design : 'classic'];
}

/** The felt's cloth and light in a design. */
export function feltStyle(skin: TableSkin): ViewStyle {
  return { backgroundColor: skin.felt, backgroundImage: `${material.feltWeave}, ${skin.feltLit}` };
}

/**
 * What lies in a design's felt, under everything on it: a premium design's surface and emblem
 * (`FeltArt`), or a coin design's faint mark in the middle.
 */
export function FeltDress({ skin, size, design }: { skin: TableSkin; size: number; design?: string }) {
  const art = artOf(design);
  if (art?.texture) return <FeltArt art={art} size={size * 1.5} />;
  if (!skin.veins && !skin.mark) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="felt-dress">
      {skin.veins && <View style={[StyleSheet.absoluteFill, { backgroundImage: skin.veins }]} />}
      {skin.mark && (
        <View style={styles.centre}>
          <Mark mark={skin.mark.mark} size={size} color={skin.mark.color} accent={skin.mark.accent} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});

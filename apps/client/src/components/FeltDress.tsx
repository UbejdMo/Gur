import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { Mark } from '@/cosmetics/CardBacks';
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

/** What lies in a design's felt, under everything on it: its veins and a faint mark in the middle. */
export function FeltDress({ skin, size }: { skin: TableSkin; size: number }) {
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

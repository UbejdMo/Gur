import { Image, StyleSheet } from 'react-native';
import { piecesOf } from './boardArt';

/**
 * A design's card back: the back from its design board (boardArt.ts), edge to edge. Kosovo Diamond
 * carries the map and six stars and Albanian Eagle Diamond the eagle, both the flags' own.
 */
export function ThemedBack({ design }: { design?: string }) {
  const p = piecesOf(design);
  if (!p) return null;
  return (
    <Image
      source={p.back}
      style={styles.fill}
      resizeMode="stretch"
      testID={`back-${design}`}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
});

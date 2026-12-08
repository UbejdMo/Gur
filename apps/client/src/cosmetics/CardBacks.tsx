import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Eagle, KosovoEmblem } from './emblems';
import type { CardPalette } from './themes';

/**
 * A design's card back: its colour (from the card's own background), a fine double frame, and
 * its mark in the middle. Kosovo Heritage carries the map and six stars, Albanian Eagle and Royal
 * Gold the eagle, all from the supplied flags; Obsidian Black and Black & Gold an original
 * geometric star and flower. On a very small card the frame is left out and the mark fills it.
 */
export function ThemedBack({ width, height, palette }: { width: number; height: number; palette: CardPalette }) {
  const framed = width >= 34;
  const inset = framed ? Math.max(3, width * 0.07) : Math.max(1.5, width * 0.06);
  const innerW = width - 2 * inset;
  const innerH = height - 2 * inset;
  const radius = Math.max(2, width * 0.05);
  const markW = palette.mark === 'kosovo' ? innerW * 0.86 : Math.min(innerW * 0.78, innerH * 0.6);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {framed && (
        <>
          <View
            style={[
              styles.frame,
              { top: inset, left: inset, right: inset, bottom: inset, borderRadius: radius },
              { borderColor: palette.backFrame, borderWidth: Math.max(1, width * 0.018) },
            ]}
          />
          <View
            style={[
              styles.frame,
              {
                top: inset + width * 0.035,
                left: inset + width * 0.035,
                right: inset + width * 0.035,
                bottom: inset + width * 0.035,
                borderRadius: radius * 0.7,
                borderColor: palette.backFrame,
                borderWidth: 1,
                opacity: 0.45,
              },
            ]}
          />
        </>
      )}
      <View style={styles.center}>
        {palette.mark === 'kosovo' && <KosovoEmblem width={markW} map={palette.markColor} stars={palette.markAccent} />}
        {palette.mark === 'eagle' && <Eagle width={markW * 0.86} color={palette.markColor} />}
        {palette.mark === 'star' && <StarMark size={markW} color={palette.markColor} accent={palette.markAccent} />}
        {palette.mark === 'flower' && <FlowerMark size={markW} color={palette.markColor} accent={palette.markAccent} />}
      </View>
      <View style={styles.sheen} />
    </View>
  );
}

/** An eight-pointed star of two squares, with a small diamond in its heart and chevrons above and below. */
function StarMark({ size, color, accent }: { size: number; color: string; accent: string }) {
  return (
    <Svg width={size} height={size * 1.3} viewBox="-50 -65 100 130">
      <Polygon points="0,-46 13,-13 46,0 13,13 0,46 -13,13 -46,0 -13,-13" fill={color} />
      <Polygon points="32,-32 18,0 32,32 0,18 -32,32 -18,0 -32,-32 0,-18" fill={color} opacity={0.55} />
      <Polygon points="0,-12 12,0 0,12 -12,0" fill={accent} />
      <Path d="M -14 -62 L 0 -52 L 14 -62" stroke={accent} strokeWidth={4} fill="none" />
      <Path d="M -14 62 L 0 52 L 14 62" stroke={accent} strokeWidth={4} fill="none" />
    </Svg>
  );
}

/** A four-petalled flower in gold outline, a diamond at its heart. */
function FlowerMark({ size, color, accent }: { size: number; color: string; accent: string }) {
  const petal = 'M 0 -8 C 10 -18 10 -34 0 -46 C -10 -34 -10 -18 0 -8 Z';
  return (
    <Svg width={size} height={size} viewBox="-50 -50 100 100">
      {[0, 90, 180, 270].map((angle) => (
        <Path key={angle} d={petal} transform={`rotate(${angle})`} fill="none" stroke={color} strokeWidth={4} />
      ))}
      {[45, 135, 225, 315].map((angle) => (
        <Path
          key={angle}
          d="M 0 -10 L 5 -24 L 0 -32 L -5 -24 Z"
          transform={`rotate(${angle})`}
          fill={accent}
          opacity={0.9}
        />
      ))}
      <Polygon points="0,-9 9,0 0,9 -9,0" fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  sheen: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(125deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.03) 28%, rgba(255, 255, 255, 0) 45%, rgba(0, 0, 0, 0.14) 100%)',
  },
});

import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { BackArt, artOf } from './designArt';
import { Eagle, KosovoEmblem } from './emblems';
import type { BackMark, CardPalette } from './themes';

/**
 * A design's card back: its colour (from the card's own background), a fine double frame, and
 * its mark in the middle. Kosovo Diamond carries the map and six stars and Albanian Eagle Diamond
 * the eagle, both from the supplied flags; the others an original star, flower, snowflake, fleur
 * or flame. On a very small card the frame is left out and the mark fills it.
 */
export function ThemedBack({
  width,
  height,
  palette,
  design,
}: {
  width: number;
  height: number;
  palette: CardPalette;
  design?: string;
}) {
  const art = artOf(design);
  if (art) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <BackArt art={art} width={width} height={height} />
        <View style={styles.sheen} />
      </View>
    );
  }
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
        <Mark mark={palette.mark} size={markW} color={palette.markColor} accent={palette.markAccent} />
      </View>
      <View style={styles.sheen} />
    </View>
  );
}

/**
 * A design's mark, `size` wide: on card backs, and small on the tables, frames and chat bubbles.
 * Kosovo's map with its six stars and Albania's eagle come from the real flags; the rest are original.
 */
export function Mark({ mark, size, color, accent }: { mark: BackMark; size: number; color: string; accent: string }) {
  switch (mark) {
    case 'kosovo':
      return <KosovoEmblem width={size} map={color} stars={accent} />;
    case 'eagle':
      return <Eagle width={size * 0.86} color={color} />;
    case 'star':
      return <StarMark size={size} color={color} accent={accent} />;
    case 'flower':
      return <FlowerMark size={size} color={color} accent={accent} />;
    case 'snowflake':
      return <SnowflakeMark size={size} color={color} accent={accent} />;
    case 'fleur':
      return <FleurMark size={size} color={color} accent={accent} />;
    case 'flame':
      return <FlameMark size={size} color={color} accent={accent} />;
  }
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

/** A six-armed snowflake: each arm with two small branches, a hexagon at its heart. */
function SnowflakeMark({ size, color, accent }: { size: number; color: string; accent: string }) {
  const arm = 'M 0 -6 L 0 -44 M 0 -20 L -10 -30 M 0 -20 L 10 -30 M 0 -32 L -7 -40 M 0 -32 L 7 -40';
  return (
    <Svg width={size} height={size} viewBox="-50 -50 100 100">
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <Path
          key={angle}
          d={arm}
          transform={`rotate(${angle})`}
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <Polygon points="0,-9 8,-4.5 8,4.5 0,9 -8,4.5 -8,-4.5" fill={accent} />
    </Svg>
  );
}

/** A fleur: three petals over a band, a small diamond below, in the design's gold. */
function FleurMark({ size, color, accent }: { size: number; color: string; accent: string }) {
  return (
    <Svg width={size} height={size * 1.2} viewBox="-50 -60 100 120">
      <Path d="M 0 -52 C 14 -36 14 -16 0 4 C -14 -16 -14 -36 0 -52 Z" fill={color} />
      <Path d="M -4 2 C -18 -6 -36 -4 -42 -20 C -26 -26 -10 -20 -4 2 Z" fill={color} />
      <Path d="M 4 2 C 18 -6 36 -4 42 -20 C 26 -26 10 -20 4 2 Z" fill={color} />
      <Path d="M -24 10 H 24 V 18 H -24 Z" fill={accent} />
      <Path d="M 0 22 L 12 38 L 0 54 L -12 38 Z" fill={color} />
    </Svg>
  );
}

/** A flame rising in two tongues, its bright heart in the accent colour. */
function FlameMark({ size, color, accent }: { size: number; color: string; accent: string }) {
  return (
    <Svg width={size} height={size * 1.25} viewBox="-50 -62 100 124">
      <Path
        d="M 0 -58 C 10 -36 34 -26 34 8 C 34 34 18 54 0 56 C -18 54 -34 34 -34 8 C -34 -12 -20 -22 -14 -36 C -10 -22 -4 -18 0 -14 C 4 -28 -2 -42 0 -58 Z"
        fill={color}
      />
      <Path
        d="M 0 -6 C 8 6 18 14 18 28 C 18 42 10 50 0 50 C -10 50 -18 42 -18 28 C -18 18 -10 12 -6 2 C -2 10 2 12 4 14 C 6 6 2 0 0 -6 Z"
        fill={accent}
      />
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

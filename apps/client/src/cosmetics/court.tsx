import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Crown, MetalGradient, darker, lighter, useSvgIds } from './art';
import type { DesignArt } from './designArt';

/**
 * The court cards of a design, as on its board: a king, a queen or a jack, from the chest up, in
 * the design's robe and gold, on a framed panel. The corners keep the rank and suit (CardFace);
 * Classic keeps its framed monograms.
 */
const SKIN = '#F2C9A0';
const SKIN_SHADE = '#D9A27A';
const HAIR: Record<number, string> = { 11: '#3A2414', 12: '#6A3A1A', 13: '#5A3A22' };

export function CourtFigure({
  rank,
  art,
  width,
  height,
}: {
  rank: number;
  art: DesignArt;
  width: number;
  height: number;
}) {
  const id = useSvgIds();
  const left = width * 0.21;
  const top = height * 0.05;
  const w = width - left - width * 0.07;
  const h = height - top * 2;
  const { robe, sash, panel } = art.court;
  const hair = HAIR[rank] ?? '#5A3A22';
  const gold = `url(#${id('gold')})`;
  const robePaint = `url(#${id('robe')})`;
  return (
    <View
      style={[
        styles.box,
        {
          left,
          top,
          width: w,
          height: h,
          backgroundImage: `linear-gradient(180deg, ${lighter(panel, 0.55)} 0%, ${panel} 100%)`,
          borderColor: art.gem ? '#C9A04A' : darker(panel, 0.35),
        },
      ]}
      pointerEvents="none"
      testID="court-figure"
    >
      <Svg width={w} height={h} viewBox="0 0 100 150" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <MetalGradient id={id('gold')} metal="gold" />
          <LinearGradient id={id('robe')} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={lighter(robe, 0.3)} />
            <Stop offset="0.5" stopColor={robe} />
            <Stop offset="1" stopColor={darker(robe, 0.4)} />
          </LinearGradient>
        </Defs>
        {rank === 12 && (
          // the queen's long hair falls behind her shoulders
          <Path
            d="M 31 60 C 29 42 39 36 50 36 C 61 36 71 42 69 60 L 74 104 C 67 99 63 93 62 86 L 38 86 C 37 93 33 99 26 104 Z"
            fill={hair}
          />
        )}
        {/* the robe and its gold */}
        {rank === 12 ? (
          <Path d="M 6 150 C 6 121 16 105 32 99 C 40 107 60 107 68 99 C 84 105 94 121 94 150 Z" fill={robePaint} />
        ) : (
          <Path d="M 4 150 C 4 120 14 104 30 98 L 42 93 L 58 93 L 70 98 C 86 104 96 120 96 150 Z" fill={robePaint} />
        )}
        <Path d="M 24 103 L 35 99 L 86 150 L 71 150 Z" fill={sash} opacity={0.92} />
        <Path d="M 24 103 L 35 99 L 86 150 L 71 150 Z" fill="none" stroke={gold} strokeWidth={1.4} />
        <Path d="M 50 110 L 50 150" stroke={gold} strokeWidth={2.4} />
        {[121, 133, 145].map((y) => (
          <Circle key={y} cx={50} cy={y} r={2.2} fill={gold} />
        ))}
        {rank === 13 && (
          // the king's ermine collar
          <G>
            <Path
              d="M 29 98 C 37 107 63 107 71 98 L 67 113 C 58 120 42 120 33 113 Z"
              fill="#FAF6EC"
              stroke={gold}
              strokeWidth={1.2}
            />
            {[38, 46, 54, 62].map((x) => (
              <Path key={x} d={`M ${x} 108 l 1.2 3 l -1.2 -0.8 l -1.2 0.8 z`} fill="#1A1A1A" />
            ))}
          </G>
        )}
        {rank === 12 && (
          // her necklace of pearls
          <G>
            {[34, 39, 44.5, 50, 55.5, 61, 66].map((x, i) => (
              <Circle
                key={x}
                cx={x}
                cy={104 + Math.abs(3 - i) * -1.3 + 4}
                r={1.7}
                fill="#FFFDF5"
                stroke="#C9B48A"
                strokeWidth={0.4}
              />
            ))}
          </G>
        )}
        {rank === 11 && (
          <Path
            d="M 32 99 C 40 108 60 108 68 99 L 64 110 C 56 115 44 115 36 110 Z"
            fill={sash}
            stroke={gold}
            strokeWidth={1.2}
          />
        )}
        {/* neck and head */}
        <Rect x={44} y={rank === 12 ? 82 : 80} width={12} height={16} rx={3} fill={SKIN_SHADE} />
        {rank === 13 && (
          <Path d="M 34 62 C 32 47 40 42 50 42 C 60 42 68 47 66 62 L 67 74 C 62 68 38 68 33 74 Z" fill={hair} />
        )}
        {rank === 11 && (
          <Path d="M 36 63 C 34 51 42 46 50 46 C 58 46 66 51 64 63 L 65 70 C 60 64 40 64 35 70 Z" fill={hair} />
        )}
        <Ellipse cx={50} cy={rank === 12 ? 66 : 65} rx={13.5} ry={16.5} fill={SKIN} />
        <Ellipse cx={56} cy={rank === 12 ? 70 : 69} rx={6} ry={9} fill={SKIN_SHADE} opacity={0.35} />
        {/* the face */}
        <Path
          d="M 41 59.5 Q 44.5 57.5 47.5 59.5 M 52.5 59.5 Q 55.5 57.5 59 59.5"
          stroke={darker(hair, 0.2)}
          strokeWidth={1.3}
          fill="none"
        />
        <Ellipse cx={44.5} cy={63} rx={1.6} ry={1.3} fill="#2A1A10" />
        <Ellipse cx={55.5} cy={63} rx={1.6} ry={1.3} fill="#2A1A10" />
        <Path d="M 50 64 L 48.6 70.5 L 51.4 70.5" stroke={SKIN_SHADE} strokeWidth={1.1} fill="none" />
        {rank === 13 ? (
          <G>
            {/* the king's beard and moustache */}
            <Path d="M 36.5 67 C 36 84 44 95 50 97 C 56 95 64 84 63.5 67 C 60 77 40 77 36.5 67 Z" fill={hair} />
            <Path d="M 42 74.5 C 46 72 54 72 58 74.5 C 54 76.5 46 76.5 42 74.5 Z" fill={darker(hair, 0.3)} />
          </G>
        ) : (
          <Path d="M 46.5 75 Q 50 77.5 53.5 75" stroke="#B5484A" strokeWidth={1.6} fill="none" strokeLinecap="round" />
        )}
        {/* the crown, tiara or cap */}
        {rank === 13 && <Crown cx={50} cy={42} w={36} fill={gold} stone={darker(robe, 0.05)} />}
        {rank === 12 && <Crown cx={50} cy={44} w={28} fill={gold} stone={sash} />}
        {rank === 11 && (
          <G>
            <Path
              d="M 30 52 C 33 37 66 35 72 49 C 61 47 42 47 30 52 Z"
              fill={robePaint}
              stroke={gold}
              strokeWidth={1.2}
            />
            <Path d="M 64 42 C 76 30 86 34 90 24 C 86 38 78 42 66 46 Z" fill={sash} stroke={gold} strokeWidth={0.8} />
          </G>
        )}
        {/* the king's sceptre */}
        {rank === 13 && (
          <G>
            <Path d="M 84 150 L 88 102" stroke={gold} strokeWidth={3} strokeLinecap="round" />
            <Circle cx={88.4} cy={98} r={4} fill={gold} />
          </G>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', borderRadius: 4, overflow: 'hidden', borderWidth: 1.5 },
});

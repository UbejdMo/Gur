import Svg, { G, Path, Rect } from 'react-native-svg';
import { ALBANIA, EAGLE_HALF, KOSOVO, KOSOVO_MAP, KOSOVO_STARS } from './flagPaths';

/*
 * The national emblems, drawn from the supplied flags' own paths (flagPaths.ts), so they are the
 * real eagle, map and stars, sharp at any size. Only their colours change with a design.
 * The boxes below are the emblems' bounds in their flag's units, measured from the files.
 */
const EAGLE_BOX = { x: 207.1, y: 97.2, w: 285.8, h: 305.6 };
const KOSOVO_BOX = { x: 182.9, y: 85.8, w: 474.2, h: 430.2 };

/** Albania's double-headed eagle, `width` wide (its height follows), in one colour. */
export function Eagle({ width, color = ALBANIA.eagle }: { width: number; color?: string }) {
  const { x, y, w, h } = EAGLE_BOX;
  return (
    <Svg width={width} height={(width * h) / w} viewBox={`${x} ${y} ${w} ${h}`} pointerEvents="none">
      <Path d={EAGLE_HALF} fill={color} />
      <Path d={EAGLE_HALF} fill={color} transform={`matrix(-1, 0, 0, 1, ${ALBANIA.width}, 0)`} />
    </Svg>
  );
}

/** Kosovo's map under its six stars, `width` wide, in the flag's gold and white unless told otherwise. */
export function KosovoEmblem({
  width,
  map = KOSOVO.gold,
  stars = KOSOVO.star,
}: {
  width: number;
  map?: string;
  stars?: string;
}) {
  const { x, y, w, h } = KOSOVO_BOX;
  return (
    <Svg width={width} height={(width * h) / w} viewBox={`${x} ${y} ${w} ${h}`} pointerEvents="none">
      <Path d={KOSOVO_MAP} fill={map} />
      <G fill={stars}>
        {KOSOVO_STARS.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </Svg>
  );
}

/** Albania's flag as supplied: red, with the black eagle. */
export function AlbanianFlag({ width }: { width: number }) {
  return (
    <Svg
      width={width}
      height={(width * ALBANIA.height) / ALBANIA.width}
      viewBox={`0 0 ${ALBANIA.width} ${ALBANIA.height}`}
    >
      <Rect width={ALBANIA.width} height={ALBANIA.height} fill={ALBANIA.red} />
      <Path d={EAGLE_HALF} fill={ALBANIA.eagle} />
      <Path d={EAGLE_HALF} fill={ALBANIA.eagle} transform={`matrix(-1, 0, 0, 1, ${ALBANIA.width}, 0)`} />
    </Svg>
  );
}

/** Kosovo's flag as supplied: blue, with the gold map and six white stars. */
export function KosovoFlag({ width }: { width: number }) {
  return (
    <Svg width={width} height={(width * KOSOVO.height) / KOSOVO.width} viewBox={`0 0 ${KOSOVO.width} ${KOSOVO.height}`}>
      <Rect width={KOSOVO.width} height={KOSOVO.height} fill={KOSOVO.blue} />
      <Path d={KOSOVO_MAP} fill={KOSOVO.gold} />
      <G fill={KOSOVO.star}>
        {KOSOVO_STARS.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </Svg>
  );
}

/** Kosovo's and Albania's boxes, for the tests that check the emblems are framed whole. */
export const EMBLEM_BOXES = { eagle: EAGLE_BOX, kosovo: KOSOVO_BOX } as const;

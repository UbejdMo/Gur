import type { ComponentRef, ReactNode, Ref } from 'react';
import { Animated, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

/** An angle as CSS writes it ('8deg'), or one that moves. */
type Angle = string | Animated.AnimatedInterpolation<string>;

/** A plain step after the turn: a rise, or a size. */
type Step = { translateY: number | Animated.AnimatedInterpolation<number> } | { scale: number };

type Props = {
  /** How far the eye is from the view, in points (CSS's perspective). */
  eye: number;
  /** Leaning back about the horizontal axis, its top away from the eye: a table, a fan of cards. */
  lean?: Angle;
  /** Turning about the upright axis: a card turning over. */
  turn?: Angle;
  /** Plain steps after the turn. */
  then?: Step[];
  /** The box: its place in the layout (flex, size, margins, zIndex). */
  style?: StyleProp<ViewStyle>;
  /** The turned view's own look; it fills the box. */
  viewStyle?: StyleProp<ViewStyle>;
  /** The turned view itself, for measuring it. */
  viewRef?: Ref<ComponentRef<typeof View>>;
  /** Only a picture: screen readers pass it by. */
  picture?: boolean;
  children?: ReactNode;
};

/**
 * A view turned in depth, in a box of its own: the only way the app turns anything in depth.
 *
 * On an iPhone the layers beside a view turned in depth are sorted by their depth, and React
 * Native lays a panel's contents beside the panel rather than inside it (Fabric's flattening of
 * views that form no stacking context), so a panel over the leaning table could be drawn over its
 * own contents: Pishpirik's hidden cards came out as an empty box. In a box of its own (one that
 * React Native keeps, `collapsable={false}`, holding the turned view alone) the depth stays in the
 * box, and whatever lies beside the box or over it is drawn in order, as in a browser.
 */
export function DepthBox({ eye, lean, turn, then = [], style, viewStyle, viewRef, picture, children }: Props) {
  const depth = lean !== undefined ? [{ rotateX: lean }] : turn !== undefined ? [{ rotateY: turn }] : [];
  const transform = [...(depth.length > 0 ? [{ perspective: eye }, ...depth] : []), ...then];
  return (
    <View
      collapsable={false}
      style={style}
      accessibilityElementsHidden={picture}
      importantForAccessibility={picture ? 'no-hide-descendants' : undefined}
    >
      <Animated.View ref={viewRef} style={[{ flexGrow: 1 }, viewStyle, { transform }]}>
        {children}
      </Animated.View>
    </View>
  );
}

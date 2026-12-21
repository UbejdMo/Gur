import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Padding that keeps clear of a phone's notch or island, its home bar and its rounded corners,
 * upright or sideways, on top of the padding a view already has (none in a browser).
 */
export function useInsetPadding(base: number) {
  const insets = useSafeAreaInsets();
  return {
    paddingTop: base + insets.top,
    paddingBottom: base + insets.bottom,
    paddingLeft: base + insets.left,
    paddingRight: base + insets.right,
  };
}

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

/** How far in from the sides the buttons in a table's corners reach (Leave, the chat), and a little more. */
const CORNER = 54;

/** Where a notice at the top of a table goes: between the buttons in its corners, clear of a notch or island. */
export function useNoticePlace() {
  const insets = useSafeAreaInsets();
  return {
    position: 'absolute',
    top: insets.top + 8,
    left: insets.left + CORNER,
    right: insets.right + CORNER,
    alignItems: 'center',
  } as const;
}

import { Children } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

type Props = {
  /** The lines from the top down, as they are read. The lower one matters more. */
  children: ReactNode;
  /** Whether the box has a height of its own, whatever its words. Off, it grows with them and all are shown. */
  fit: boolean;
  /** Give the space between the lines as `rowGap`. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Lines of words in a box that may be too low for all of them. Each is shown whole or not at all, the top
 * one going first, so nothing is cut off at the edge or ends in "…". (Only where not even the lowest one
 * fits, on the smallest old phones, does the box show as much of its beginning as it can.)
 *
 * Nothing is measured, so it holds in any phone's font: the lines are stacked from the bottom up, and one
 * that finds no room wraps into a second column, which lies outside the box.
 */
export function WholeLines({ children, fit, style, testID }: Props) {
  if (!fit) {
    return (
      <View style={style} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <View style={[style, styles.stack]} testID={testID}>
      {Children.toArray(children)
        .reverse()
        .map((line, i) => (
          <View key={i} style={styles.line}>
            {line}
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The space between the columns is wider than any padding, or the second one's first letters would show in it.
  stack: { flexDirection: 'column-reverse', flexWrap: 'wrap', columnGap: 40, overflow: 'hidden' },
  line: { width: '100%', maxHeight: '100%', overflow: 'hidden' },
});

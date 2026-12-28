import { StyleSheet, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/Text';

/**
 * Who a column of the score belongs to: partners each on a line of their own, and a name with no room for all of it
 * ends in "…" instead of running into the next column. The winners wear a crown.
 */
export function SideNames({
  names,
  crowned = false,
  style,
}: {
  names: readonly string[];
  crowned?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.column}>
      {crowned && <Text style={[style, styles.crown]}>♛</Text>}
      {names.map((name, i) => (
        <Text key={i} style={[styles.name, style]} numberOfLines={1}>
          {name}
          {i < names.length - 1 ? ' &' : ''}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 3 },
  crown: { fontSize: 13, lineHeight: 14 },
  name: { maxWidth: '100%', textAlign: 'center', fontWeight: '700' },
});

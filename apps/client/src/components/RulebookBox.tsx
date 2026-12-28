import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { colors, leatherPanel, serif } from '@/theme';

/** The "How to play" box under a game's three ways to play: it opens that game's rulebook. */
export function RulebookBox({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.box, leatherPanel, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      testID="rules"
    >
      <Svg width={30} height={30} viewBox="0 0 24 24" aria-hidden>
        <Path
          d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5zM20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5-.7 1.5-1.5z"
          fill="none"
          stroke={colors.accentLight}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Text style={styles.go} aria-hidden>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    width: '100%',
    maxWidth: 560,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
  },
  pressed: { opacity: 0.85 },
  words: { flex: 1, gap: 2 },
  title: { color: colors.accentLight, fontFamily: serif, fontSize: 19, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 14 },
  go: { color: colors.accentLight, fontSize: 28, fontWeight: '300' },
});

import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { brassButton, colors, leatherButton, leatherPanel, serif } from '@/theme';
import { useT } from '@/i18n';

/**
 * On a game's first screen, the first time: the guided first game, to start or to skip. It is a
 * plaque above the ways to play, not over them, so it never stands in anyone's way.
 */
export function GuidedOffer({
  title,
  text,
  onStart,
  onSkip,
}: {
  title: string;
  text: string;
  onStart: () => void;
  onSkip: () => void;
}) {
  const t = useT();
  return (
    <View style={styles.plaque} testID="guided-offer">
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.text}>{text}</Text>
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          onPress={onStart}
          style={({ pressed }) => [styles.start, pressed && styles.pressed]}
        >
          <Text style={styles.startText}>{t.guided.start}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.guided.skipLabel}
          onPress={onSkip}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
        >
          <Text style={styles.skipText}>{t.guided.skip}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plaque: {
    ...leatherPanel,
    alignSelf: 'stretch',
    maxWidth: 640,
    width: '100%',
    marginHorizontal: 'auto',
    padding: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.accent,
    gap: 8,
    alignItems: 'center',
  },
  title: { color: colors.accentLight, fontSize: 20, fontWeight: '700', fontFamily: serif, textAlign: 'center' },
  text: { color: colors.text, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  start: { ...brassButton, paddingVertical: 9, paddingHorizontal: 18, borderRadius: 14 },
  startText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  skip: { ...leatherButton, paddingVertical: 9, paddingHorizontal: 18, borderRadius: 14 },
  skipText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.85 },
});

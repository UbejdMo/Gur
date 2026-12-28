import { router } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { brassButton, colors, leatherButton, leatherPanel, room, serif } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  error: Error;
  /** Draws the screen again. */
  onRetry: () => void;
};

/**
 * A screen that failed, in the room's look: what went wrong, a way to try again and a way back
 * to the games. Without it a phone app closes at once (and a browser shows an empty page), and
 * nobody can tell what happened; with it, a screenshot says (the error's own words, small).
 */
export function SomethingWentWrong({ error, onRetry }: Props) {
  const t = useT();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} testID="something-went-wrong">
      <View style={styles.panel}>
        <Text style={styles.title} accessibilityRole="header">
          {t.oops.title}
        </Text>
        <Text style={styles.body}>{t.oops.body}</Text>
        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={({ pressed }) => [styles.button, brassButton, pressed && styles.pressed]}
          >
            <Text style={styles.brassText}>{t.oops.retry}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/')}
            style={({ pressed }) => [styles.button, leatherButton, pressed && styles.pressed]}
          >
            <Text style={styles.leatherText}>{t.oops.home}</Text>
          </Pressable>
        </View>
        <Text style={styles.report}>{t.oops.report}</Text>
        <Text style={styles.error} selectable testID="error-message">
          {error.name}: {error.message}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  panel: { maxWidth: 460, width: '100%', borderRadius: 18, padding: 20, gap: 12, ...leatherPanel },
  title: { color: colors.accentLight, fontSize: 24, fontWeight: '700', fontFamily: serif, textAlign: 'center' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  button: { paddingVertical: 11, paddingHorizontal: 22, borderRadius: 22 },
  brassText: { color: '#2A1A08', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  leatherText: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  pressed: { opacity: 0.8 },
  report: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  error: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    textAlign: 'center',
    opacity: 0.8,
  },
});

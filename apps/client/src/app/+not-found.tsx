import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { brassButton, colors, leatherPanel, room, serif } from '@/theme';
import { useT } from '@/i18n';

/** An address there is no screen at: an old link, or one typed wrong. In the room's look, with the way to the games. */
export default function NotFound() {
  const t = useT();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} testID="not-found">
      <View style={styles.panel}>
        <Text style={styles.title} accessibilityRole="header">
          {t.notFound.title}
        </Text>
        <Text style={styles.body}>{t.notFound.body}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/')}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>{t.oops.home}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  panel: {
    maxWidth: 460,
    width: '100%',
    borderRadius: 18,
    padding: 20,
    gap: 14,
    alignItems: 'center',
    ...leatherPanel,
  },
  title: { color: colors.accentLight, fontSize: 24, fontWeight: '700', fontFamily: serif, textAlign: 'center' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  button: { paddingVertical: 11, paddingHorizontal: 22, borderRadius: 22, ...brassButton },
  buttonText: { color: '#2A1A08', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.8 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { MAX_NAME, setGuestName, useGuestName } from '@/online/guestName';
import { useT } from '@/i18n';
import { brassButton, colors, leatherButton } from '@/theme';

type Props = {
  /** Signing in with Google instead: `null` in a build without accounts. */
  signIn: { busy: boolean; problem: string | null; signIn: () => Promise<void> } | null;
};

/**
 * A guest's own panel, under the button at the top right: the name they play under, with friends and
 * online, and what they would have with an account.
 */
export function GuestPanel({ signIn }: Props) {
  const t = useT();
  const kept = useGuestName();
  const [typed, setTyped] = useState(kept);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  const save = () => {
    const name = setGuestName(typed);
    if (!name) return setSaid({ ok: false, text: t.common.chooseName });
    // What the others will see: without the signs a name cannot have.
    setTyped(name);
    setSaid({ ok: true, text: t.guest.saved(name) });
  };

  return (
    <View style={styles.box}>
      <Text style={styles.label}>{t.guest.name}</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={t.guest.name}
          value={typed}
          onChangeText={(text) => {
            setTyped(text);
            setSaid(null);
          }}
          maxLength={MAX_NAME}
          autoCapitalize="words"
          autoCorrect={false}
          placeholder={t.common.namePlaceholder}
          placeholderTextColor={colors.placeholder}
          style={styles.input}
          onSubmitEditing={save}
          testID="guest-name"
        />
        <Pressable
          accessibilityRole="button"
          onPress={save}
          style={({ pressed }) => [styles.save, pressed && styles.pressed]}
        >
          <Text style={styles.saveText}>{t.common.save}</Text>
        </Pressable>
      </View>
      {said && (
        <Text style={said.ok ? styles.good : styles.error} testID="guest-said" accessibilityLiveRegion="polite">
          {said.text}
        </Text>
      )}
      <Text style={styles.hint}>{t.guest.hint}</Text>
      {signIn && (
        <View style={styles.account}>
          <Text style={styles.hint}>{t.guest.why}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: signIn.busy }}
            onPress={() => void signIn.signIn()}
            style={({ pressed }) => [styles.signIn, signIn.busy && styles.dim, pressed && styles.pressed]}
            testID="guest-sign-in"
          >
            <Text style={styles.signInText}>{t.topBar.signIn}</Text>
          </Pressable>
          {signIn.problem && <Text style={styles.error}>{signIn.problem}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    // In a browser a text field has a width of its own, wider than a small phone's panel leaves it.
    minWidth: 0,
    backgroundColor: colors.tile,
    color: '#1B1B1B',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
  },
  save: { ...brassButton, borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  saveText: { color: colors.cardText, fontSize: 15, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  account: { gap: 10, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(226, 190, 106, 0.25)' },
  signIn: { ...leatherButton, paddingVertical: 11, borderRadius: 14, alignItems: 'center' },
  signInText: { color: colors.text, fontSize: 15, fontWeight: '800' },
  good: { color: colors.meld, fontSize: 14, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 14 },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
});

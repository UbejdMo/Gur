import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { account, useAccount } from '@/account';
import { useSignIn } from '@/account/useSignIn';
import { useT } from '@/i18n';
import { brassButton, colors, leatherButton, leatherPanel } from '@/theme';

/** Something that could not be fetched, and a way to try again. */
export function CouldNotLoad({ text, onRetry }: { text: string; onRetry: () => void }) {
  const t = useT();
  return (
    <View style={styles.note} testID="could-not-load">
      <Text style={styles.text}>{text}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.leather, pressed && styles.pressed]}
      >
        <Text style={styles.leatherText}>{t.common.retry}</Text>
      </Pressable>
    </View>
  );
}

/**
 * On a page that is about your account (the shop, the missions, your friends' rankings), while you
 * are not signed in: why to sign in, and the button for it. A player who is signed in, but whose
 * account cannot be reached just now, is told that instead; and nothing is said while the saved
 * sign-in is still being looked up.
 */
export function SignInNote({ text, button, keepQuery }: { text: string; button?: string; keepQuery?: boolean }) {
  const t = useT();
  const { available, status, unreachable } = useAccount();
  const { busy, problem, signIn } = useSignIn(keepQuery);
  if (status === 'signedIn') return null;
  if (status === 'starting') return <Text style={styles.moment}>{t.common.oneMoment}</Text>;
  if (unreachable) return <CouldNotLoad text={t.common.accountUnreachable} onRetry={() => account.lookAgain()} />;
  return (
    <View style={styles.note}>
      <Text style={styles.text}>{text}</Text>
      {available && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy }}
          onPress={() => void signIn()}
          style={({ pressed }) => [styles.brass, busy && styles.dim, pressed && styles.pressed]}
        >
          <Text style={styles.brassText}>{button ?? t.topBar.signIn}</Text>
        </Pressable>
      )}
      {problem && (
        <Text style={styles.problem} accessibilityRole="alert" testID="sign-in-problem">
          {problem}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { ...leatherPanel, padding: 14, borderRadius: 14, gap: 10, alignItems: 'center', maxWidth: 460 },
  text: { color: colors.text, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  moment: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  brass: { ...brassButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  brassText: { color: colors.cardText, fontWeight: '800', fontSize: 14, textAlign: 'center' },
  leather: { ...leatherButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  leatherText: { color: colors.text, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  problem: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
});

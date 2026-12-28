import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { useAccount } from '@/account';
import { online } from '@/online/connection';
import { useBusy } from '@/hooks/useBusy';
import { useHeldSeat } from '@/online/heldSeat';
import { useWaiting } from '@/online/waiting';
import { brassButton, colors, leatherButton, leatherPanel, room, serif } from '@/theme';
import { useT } from '@/i18n';

/**
 * Play with friends. First the choice: create a lobby, or join one. Joining then asks for the
 * code. A guest also types the name they play under; a signed-in player plays under their own.
 * `?code=ABCDE` goes straight to joining with the code filled in, so an invitation can be a link.
 */
export default function Friends() {
  const t = useT();
  const insets = useSafeAreaInsets();
  // A phone on its side is wide and low: what stands under each other goes side by side, and Back is in view.
  const screen = useWindowDimensions();
  const low = screen.height < 520 && screen.width >= 600;
  const params = useLocalSearchParams<{ code?: string }>();
  // A signed-in player goes by the name on their profile; a guest types one.
  const { profile } = useAccount();
  const [typed, setName] = useState(() => online.savedName());
  const name = profile?.username ?? typed;
  const [code, setCode] = useState(() => (params.code ?? '').toUpperCase());
  const [step, setStep] = useState<'choose' | 'join'>(() => (params.code ? 'join' : 'choose'));
  const { busy, run } = useBusy<'create' | 'join'>();
  const [error, setError] = useState<string | null>(null);
  // A lobby from an earlier visit (the page was closed or reloaded): offer the way back in.
  const seat = useHeldSeat(online);

  // The free server sleeps when nobody plays: say so when an answer is taking long.
  const waiting = useWaiting(busy !== null);
  // Gone before the lobby was there: it is not wanted any more, and nobody is taken to it later.
  useEffect(() => () => online.giveUp(), []);

  const go = (what: 'create' | 'join') =>
    run(what, async () => {
      if (!name.trim()) return setError(t.common.chooseName);
      if (what === 'join' && !code.trim()) return setError(t.friendsScreen.typeCode);
      setError(null);
      const answer = what === 'create' ? await online.create(name) : await online.join(code, name);
      if (answer.ok) router.replace('/lobby');
      else setError(answer.error);
    });

  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.content,
        low && styles.contentLow,
        {
          paddingTop: (low ? 8 : 24) + insets.top,
          paddingBottom: (low ? 12 : 24) + insets.bottom,
          paddingLeft: 24 + insets.left,
          paddingRight: 24 + insets.right,
        },
      ]}
    >
      <Text style={[styles.title, low && styles.titleLow]} accessibilityRole="header">
        {t.friendsScreen.title}
      </Text>

      {seat.held && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={seat.seconds === null ? t.friendsScreen.goBack : t.friendsScreen.goBackLeft(seat.seconds)}
          onPress={() => router.replace('/lobby')}
          style={styles.back}
        >
          <Text style={[styles.primaryText, styles.count]}>
            {seat.seconds === null ? t.friendsScreen.goBack : t.friendsScreen.goBackIn(seat.seconds)}
          </Text>
        </Pressable>
      )}

      <View style={[styles.card, low && styles.cardLow]}>
        <Text style={styles.label}>{profile ? t.common.playingAs : t.common.name}</Text>
        {profile ? (
          <Text style={styles.cardTitle} testID="playing-as">
            {profile.username}
          </Text>
        ) : (
          <TextInput
            accessibilityLabel={t.common.name}
            value={typed}
            onChangeText={setName}
            maxLength={16}
            autoCapitalize="words"
            autoCorrect={false}
            placeholder={t.common.namePlaceholder}
            placeholderTextColor={colors.placeholder}
            style={[styles.input, low && styles.beside]}
          />
        )}
      </View>

      {step === 'choose' ? (
        <View style={[styles.choices, low && styles.choicesLow]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.friendsScreen.create}
            onPress={() => void go('create')}
            style={({ pressed }) => [
              styles.choice,
              low && styles.choiceLow,
              busy !== null && styles.dim,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.choiceTitle}>
              {busy === 'create' ? t.friendsScreen.creating : t.friendsScreen.create}
            </Text>
            <Text style={styles.choiceHint}>{t.friendsScreen.createHint}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.friendsScreen.join}
            onPress={() => {
              setError(null);
              setStep('join');
            }}
            style={({ pressed }) => [
              styles.choice,
              styles.choiceJoin,
              low && styles.choiceLow,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.choiceTitle}>{t.friendsScreen.join}</Text>
            <Text style={styles.choiceHint}>{t.friendsScreen.joinHint}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.card, low && styles.cardLow]}>
          <Text style={styles.cardTitle}>{t.friendsScreen.join}</Text>
          <TextInput
            accessibilityLabel={t.friendsScreen.codeLabel}
            value={code}
            onChangeText={(text) => setCode(text.toUpperCase())}
            maxLength={8}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus={!params.code}
            placeholder={t.friendsScreen.codePlaceholder}
            placeholderTextColor={colors.placeholder}
            style={[styles.input, styles.codeInput, low && styles.beside]}
            onSubmitEditing={() => void go('join')}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void go('join')}
            style={({ pressed }) => [styles.primary, busy !== null && styles.dim, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>
              {busy === 'join' ? t.friendsScreen.joining : t.friendsScreen.joinButton}
            </Text>
          </Pressable>
        </View>
      )}

      {waiting && (
        <Text style={styles.hint} testID="waiting" accessibilityLiveRegion="polite">
          {waiting}
        </Text>
      )}
      {error && (
        <Text style={styles.error} testID="friends-error">
          {error}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setError(null);
          if (step === 'join') setStep('choose');
          else router.replace('/gur');
        }}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{t.common.back}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { alignItems: 'center', gap: 14 },
  contentLow: { gap: 10 },
  title: { fontSize: 32, fontWeight: '700', color: colors.accentLight, marginTop: 8, fontFamily: serif },
  titleLow: { marginTop: 0 },
  card: { width: '100%', maxWidth: 380, borderRadius: 14, padding: 14, gap: 10, ...leatherPanel },
  cardLow: { maxWidth: 620, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 340 },
  input: {
    backgroundColor: colors.tile,
    color: '#1B1B1B',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
  },
  codeInput: { textAlign: 'center', letterSpacing: 6, fontSize: 24 },
  choices: { width: '100%', maxWidth: 380, gap: 14 },
  choicesLow: { maxWidth: 620, flexDirection: 'row' },
  // (in a browser a text field has a width of its own, unless it may be narrower)
  beside: { flex: 1, minWidth: 0 },
  choice: { borderRadius: 18, paddingVertical: 18, paddingHorizontal: 18, gap: 4, ...brassButton },
  choiceLow: { flex: 1, minWidth: 0, paddingVertical: 12 },
  choiceJoin: { backgroundColor: colors.meld },
  choiceTitle: { color: colors.cardText, fontSize: 21, fontWeight: '700', fontFamily: serif },
  choiceHint: { color: '#4A3418', fontSize: 13 },
  primary: { paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24, alignItems: 'center', ...brassButton },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#2A2A2A' },
  // Digits of one width, so the countdown does not make the button wobble.
  count: { fontVariant: ['tabular-nums'] },
  // Going back to your game is the main thing to do here: brass, like on Gur's first screen (its dark
  // text could not be read on leather).
  back: { paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24, ...brassButton },
  secondary: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 22, ...leatherButton },
  secondaryText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center', maxWidth: 340 },
});

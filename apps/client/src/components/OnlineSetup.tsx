import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { Ack } from '@gur/server/protocol';
import type { OnlineChoice, OnlineRounds } from '@/online/onlineSettings';
import { brassButton, colors, serif } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  /** A signed-in player's name; null for a guest, who types one. */
  username: string | null;
  initialName: string;
  initial: OnlineChoice;
  onFind: (name: string, choice: OnlineChoice) => Promise<Ack>;
};

const ROUNDS: readonly OnlineRounds[] = [1, 3, 5];

/**
 * Before Play online: the name a guest plays under, 12-13-1, and how many rounds, as with
 * friends. Players are only matched with players who made the same choices.
 */
export function OnlineSetup({ username, initialName, initial, onFind }: Props) {
  const t = useT();
  const [typed, setTyped] = useState(initialName);
  const [aceHigh, setAceHigh] = useState(initial.aceHigh);
  const [rounds, setRounds] = useState<OnlineRounds>(initial.rounds);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = username ?? typed;

  // The free server sleeps when nobody plays; say so when an answer is taking long.
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [busy]);

  const find = async () => {
    if (busy) return;
    if (!name.trim()) return setError(t.common.chooseName);
    setError(null);
    setBusy(true);
    const answer = await onFind(name, { aceHigh, rounds });
    setBusy(false);
    if (!answer.ok) setError(answer.error);
  };

  return (
    <View style={styles.box} testID="online-setup">
      <Text style={styles.hint}>{t.onlineSetup.hint}</Text>
      {username ? (
        <View style={styles.optionColumn}>
          <Text style={styles.label}>{t.common.playingAs}</Text>
          <Text style={styles.optionTitle} testID="online-playing-as">
            {username}
          </Text>
        </View>
      ) : (
        <View style={styles.optionColumn}>
          <Text style={styles.label}>{t.common.name}</Text>
          <TextInput
            accessibilityLabel={t.common.name}
            value={typed}
            onChangeText={setTyped}
            maxLength={16}
            autoCapitalize="words"
            autoCorrect={false}
            placeholder={t.common.namePlaceholder}
            placeholderTextColor={colors.placeholder}
            style={styles.input}
            onSubmitEditing={() => void find()}
          />
        </View>
      )}
      <View style={styles.option}>
        <View style={styles.optionText}>
          <Text style={styles.optionTitle}>{t.common.allowAceHigh}</Text>
          <Text style={styles.hint}>{t.onlineSetup.sameChoice}</Text>
        </View>
        <Switch
          accessibilityLabel={t.common.allowAceHigh}
          value={aceHigh}
          onValueChange={setAceHigh}
          trackColor={{ true: colors.accent, false: colors.table }}
          thumbColor={colors.accentLight}
        />
      </View>
      <View style={styles.option}>
        <View style={styles.optionText}>
          <Text style={styles.optionTitle}>{t.lobby.rounds}</Text>
          <Text style={styles.hint}>{t.lobby.roundsHint}</Text>
        </View>
        <View style={styles.rounds} accessibilityRole="radiogroup" accessibilityLabel={t.lobby.rounds}>
          {ROUNDS.map((n) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={t.lobby.roundsCount(n)}
              accessibilityState={{ checked: rounds === n }}
              aria-checked={rounds === n}
              onPress={() => setRounds(n)}
              style={[styles.round, rounds === n && styles.roundOn]}
            >
              <Text style={[styles.roundText, rounds === n && styles.roundTextOn]}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.onlineSetup.find}
        onPress={() => void find()}
        style={({ pressed }) => [styles.start, busy && styles.dim, pressed && styles.pressed]}
      >
        <Text style={styles.startText}>{busy ? t.onlineSetup.finding : t.onlineSetup.find}</Text>
      </Pressable>
      {slow && (
        <Text style={styles.hint} testID="online-waking">
          {t.common.waking}
        </Text>
      )}
      {error && (
        <Text style={styles.error} testID="online-error">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 16 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionColumn: { gap: 6 },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { color: colors.accentLight, fontSize: 17, fontWeight: '700', fontFamily: serif },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  input: {
    backgroundColor: colors.tile,
    color: '#1B1B1B',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '700',
  },
  start: { paddingVertical: 14, borderRadius: 26, alignItems: 'center', ...brassButton },
  startText: { fontSize: 17, fontWeight: '800', color: '#2A2A2A' },
  dim: { opacity: 0.6 },
  pressed: { opacity: 0.8 },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  // The rounds, as in a friends lobby.
  rounds: { flexDirection: 'row', gap: 6 },
  round: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  roundOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  roundText: { color: colors.text, fontSize: 16, fontWeight: '800' },
  roundTextOn: { color: '#2A2A2A' },
});

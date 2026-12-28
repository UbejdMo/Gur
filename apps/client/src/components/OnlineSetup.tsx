import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { Ack } from '@gur/server/protocol';
import { Text, TextInput } from '@/components/Text';
import type { OnlineChoice, OnlineRounds } from '@/online/onlineSettings';
import { useBusy } from '@/hooks/useBusy';
import { useWaiting } from '@/online/waiting';
import { Toggle } from './Toggle';
import { brassButton, colors, serif } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  /** A signed-in player's name; null for a guest, who types one. */
  username: string | null;
  initialName: string;
  initial: OnlineChoice;
  onFind: (name: string, choice: OnlineChoice) => Promise<Ack>;
  /** The options were closed: a table still being looked for is not wanted any more. */
  onGone: () => void;
};

const ROUNDS: readonly OnlineRounds[] = [1, 3, 5];

/**
 * Before Play online: the name a guest plays under, 12-13-1, and how many rounds, as with
 * friends. Players are only matched with players who made the same choices.
 */
export function OnlineSetup({ username, initialName, initial, onFind, onGone }: Props) {
  const t = useT();
  // A phone on its side has little height: only what there is to choose, closer together, so the button is in view.
  const screen = useWindowDimensions();
  const low = screen.height < 520 && screen.width >= 600;
  const [typed, setTyped] = useState(initialName);
  const [aceHigh, setAceHigh] = useState(initial.aceHigh);
  const [rounds, setRounds] = useState<OnlineRounds>(initial.rounds);
  const { busy: under, run } = useBusy();
  const busy = under !== null;
  const [error, setError] = useState<string | null>(null);
  const name = username ?? typed;

  // The free server sleeps when nobody plays: say so when an answer is taking long.
  const waiting = useWaiting(busy);

  const gone = useRef(onGone);
  useLayoutEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => () => gone.current(), []);

  const find = () =>
    run('find', async () => {
      if (!name.trim()) return setError(t.common.chooseName);
      setError(null);
      const answer = await onFind(name, { aceHigh, rounds });
      if (!answer.ok) setError(answer.error);
    });

  return (
    <View style={[styles.box, low && styles.boxLow]} testID="online-setup">
      {!low && <Text style={styles.hint}>{t.onlineSetup.hint}</Text>}
      {username ? (
        <View style={low ? styles.option : styles.optionColumn}>
          <Text style={styles.label}>{t.common.playingAs}</Text>
          <Text style={styles.optionTitle} testID="online-playing-as">
            {username}
          </Text>
        </View>
      ) : (
        <View style={low ? styles.option : styles.optionColumn}>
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
            style={[styles.input, low && styles.inputLow]}
            onSubmitEditing={() => void find()}
          />
        </View>
      )}
      <View style={styles.option}>
        <View style={styles.optionText}>
          <Text style={styles.optionTitle}>{t.common.allowAceHigh}</Text>
          <Text style={styles.hint}>{t.onlineSetup.sameChoice}</Text>
        </View>
        <Toggle label={t.common.allowAceHigh} value={aceHigh} onChange={setAceHigh} />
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
        style={({ pressed }) => [styles.start, low && styles.startLow, busy && styles.dim, pressed && styles.pressed]}
      >
        <Text style={styles.startText}>{busy ? t.onlineSetup.finding : t.onlineSetup.find}</Text>
      </Pressable>
      {waiting && (
        <Text style={styles.hint} testID="waiting" accessibilityLiveRegion="polite">
          {waiting}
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
  boxLow: { gap: 10 },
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
  // beside its label (in a browser a field has a width of its own, unless it may be narrower)
  inputLow: { flex: 1, minWidth: 0, paddingVertical: 8 },
  start: { paddingVertical: 14, borderRadius: 26, alignItems: 'center', ...brassButton },
  startLow: { paddingVertical: 11 },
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

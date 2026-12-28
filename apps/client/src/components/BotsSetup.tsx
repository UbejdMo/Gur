import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { MAX_BOT_SECONDS, MIN_BOT_SECONDS } from '@/game/botSettings';
import type { BotSettings } from '@/game/botSettings';
import { Toggle } from './Toggle';
import { brassButton, colors, material, serif, tileInk } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  initial: BotSettings;
  onStart: (settings: BotSettings) => void;
};

const SECONDS = Array.from({ length: MAX_BOT_SECONDS - MIN_BOT_SECONDS + 1 }, (_, i) => MIN_BOT_SECONDS + i);

/** The options before a game against bots: 12-13-1, and how long each bot takes over its turn. */
export function BotsSetup({ initial, onStart }: Props) {
  const t = useT();
  const [aceHigh, setAceHigh] = useState(initial.aceHigh);
  const [seconds, setSeconds] = useState(initial.seconds);
  return (
    <View style={styles.box} testID="bots-setup">
      <View style={styles.option}>
        <View style={styles.optionText}>
          <Text style={styles.optionTitle}>{t.common.allowAceHigh}</Text>
          <Text style={styles.hint}>{t.common.aceHighHint}</Text>
        </View>
        <Toggle label={t.common.allowAceHigh} value={aceHigh} onChange={setAceHigh} />
      </View>

      <View style={styles.optionColumn}>
        <Text style={styles.optionTitle}>{t.botsSetup.time}</Text>
        <Text style={styles.hint}>
          {t.botsSetup.timeBefore}
          <Text style={styles.strong}>{t.common.seconds(seconds)}</Text>
          {t.botsSetup.timeAfter}
        </Text>
        <View style={styles.seconds} accessibilityRole="radiogroup" accessibilityLabel={t.botsSetup.secondsPerTurn}>
          {SECONDS.map((n) => {
            const on = n === seconds;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={t.common.seconds(n)}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => setSeconds(n)}
                style={[styles.second, on && styles.secondOn]}
              >
                <Text style={[styles.secondText, { color: on ? tileInk.red : tileInk.black }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => onStart({ aceHigh, seconds })}
        style={({ pressed }) => [styles.start, pressed && styles.pressed]}
      >
        <Text style={styles.startText}>{t.common.startGame}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 18 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionColumn: { gap: 6 },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { color: colors.accentLight, fontSize: 17, fontWeight: '700', fontFamily: serif },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  strong: { color: colors.text, fontWeight: '800' },
  // The seconds are little stones: the one picked is lifted, with a yellow edge.
  // All ten in one row, a little narrower where they have to be: the 10 never stands alone under the others.
  seconds: { flexDirection: 'row', gap: 5, marginTop: 6 },
  second: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 24,
    maxWidth: 34,
    height: 40,
    borderRadius: 6,
    backgroundColor: colors.tileBack,
    backgroundImage: material.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondOn: {
    backgroundColor: colors.tile,
    borderColor: colors.accent,
    borderWidth: 2,
    transform: [{ translateY: -4 }],
    boxShadow: '0px 0px 12px rgba(243, 218, 156, 0.6)',
  },
  secondText: { fontSize: 16, fontWeight: '900' },
  start: { paddingVertical: 14, borderRadius: 26, alignItems: 'center', ...brassButton },
  startText: { fontSize: 17, fontWeight: '800', color: '#2A2A2A' },
  pressed: { opacity: 0.8 },
});

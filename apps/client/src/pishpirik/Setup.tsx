import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MODES, TARGETS, rrezimiAllowed } from '@gur/pishpirik';
import { colors } from '@/theme';
import { Card, cardColors } from './Card';
import { MAX_BOT_SECONDS, MIN_BOT_SECONDS, loadPracticeSettings, savePracticeSettings } from './settings';
import type { PracticeSettings } from './settings';
import { usePT } from './strings';

/** The options before a game against bots, remembered on this device. */
export function Setup({ onStart, onBack }: { onStart: (s: PracticeSettings) => void; onBack: () => void }) {
  const pt = usePT();
  const { width, height } = useWindowDimensions();
  const short = width > height && height < 560;
  const [s, setS] = useState<PracticeSettings>(loadPracticeSettings);
  const change = (next: Partial<PracticeSettings>) => setS((old) => ({ ...old, ...next }));
  const start = () => {
    savePracticeSettings(s);
    onStart(s);
  };

  return (
    <View style={styles.root}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, short && styles.contentShort]}>
        <View style={[styles.header, short && styles.headerShort]}>
          <View
            style={[styles.fan, short && styles.fanShort]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Card id={10} width={46} rotate={-14} style={styles.fanCard} />
            <Card width={46} rotate={0} style={[styles.fanCard, { left: 26, top: -6 }]} />
            <Card id={48} width={46} rotate={14} style={[styles.fanCard, { left: 52 }]} />
          </View>
          <Text style={[styles.title, short && styles.titleShort]} accessibilityRole="header">
            {pt.title}
          </Text>
          <Text style={styles.tagline}>{pt.setupTitle}</Text>
        </View>

        <Group label={pt.mode}>
          <View style={styles.modes}>
            {MODES.map((m) => (
              <Option
                key={m}
                selected={s.mode === m}
                onPress={() => change({ mode: m })}
                label={pt.modes[m]}
                hint={pt.modeHints[m]}
                wide
              />
            ))}
          </View>
        </Group>

        <Group label={pt.target}>
          <View style={styles.options}>
            {TARGETS.map((t) => (
              <Option key={t} selected={s.target === t} onPress={() => change({ target: t })} label={pt.points(t)} />
            ))}
          </View>
        </Group>

        <Group label={pt.lastCard}>
          <OnOff value={s.lastCardPishpirik} onChange={(v) => change({ lastCardPishpirik: v })} />
        </Group>

        <Group label={pt.rrezimi} hint={rrezimiAllowed(s.mode) ? undefined : pt.rrezimiOnlyTwoSides}>
          <OnOff value={s.rrezimi} onChange={(v) => change({ rrezimi: v })} disabled={!rrezimiAllowed(s.mode)} />
        </Group>

        <Group label={pt.botSpeed}>
          <View style={styles.options}>
            {Array.from({ length: MAX_BOT_SECONDS - MIN_BOT_SECONDS + 1 }, (_, i) => i + MIN_BOT_SECONDS).map((n) => (
              <Option
                key={n}
                selected={s.seconds === n}
                onPress={() => change({ seconds: n })}
                label={String(n)}
                a11y={pt.seconds(n)}
                small
              />
            ))}
          </View>
        </Group>
      </ScrollView>
      <View style={[styles.footer, short && styles.footerShort]}>
        <View style={styles.buttons}>
          <Pressable style={[styles.button, styles.quiet]} onPress={onBack} accessibilityRole="button">
            <Text style={styles.quietText}>{pt.back}</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.gold]} onPress={start} accessibilityRole="button" testID="start">
            <Text style={styles.goldText}>{pt.start}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel}>{label}</Text>
      {children}
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

function Option({
  label,
  hint,
  a11y,
  selected,
  onPress,
  disabled,
  wide,
  small,
}: {
  label: string;
  hint?: string;
  a11y?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  wide?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      style={[
        styles.option,
        wide && styles.optionWide,
        small && styles.optionSmall,
        selected && styles.optionOn,
        disabled && styles.optionOff,
      ]}
    >
      <Text style={[styles.optionText, selected && styles.optionTextOn]}>{label}</Text>
      {hint && <Text style={[styles.optionHint, selected && styles.optionHintOn]}>{hint}</Text>}
    </Pressable>
  );
}

function OnOff({ value, onChange, disabled }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const pt = usePT();
  return (
    <View style={styles.options}>
      <Option label={pt.on} selected={value} onPress={() => onChange(true)} disabled={disabled} />
      <Option label={pt.off} selected={!value} onPress={() => onChange(false)} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.table },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 14, alignItems: 'center', paddingBottom: 16 },
  contentShort: { paddingTop: 6, gap: 10 },
  footer: {
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: colors.tableDark,
  },
  footerShort: { paddingVertical: 6 },
  header: { alignItems: 'center', gap: 4, marginTop: 8 },
  headerShort: { flexDirection: 'row', gap: 14, marginTop: 0 },
  fan: { width: 100, height: 70, marginBottom: 6 },
  fanShort: { marginBottom: 0, transform: [{ scale: 0.7 }] },
  fanCard: { position: 'absolute', left: 0, top: 0 },
  title: { color: colors.text, fontSize: 40, fontWeight: '900', letterSpacing: -0.5 },
  titleShort: { fontSize: 28 },
  tagline: { color: colors.textMuted, fontSize: 15 },
  group: { width: '100%', maxWidth: 560, gap: 8 },
  groupLabel: { color: colors.text, fontSize: 15, fontWeight: '800' },
  hint: { color: colors.textMuted, fontSize: 12 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    backgroundColor: 'rgba(14, 26, 20, 0.55)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optionWide: { flexBasis: '47%', flexGrow: 1 },
  optionSmall: { paddingHorizontal: 0, width: 42, alignItems: 'center' },
  optionOn: { backgroundColor: colors.card, borderColor: cardColors.gold },
  optionOff: { opacity: 0.4 },
  optionText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  optionTextOn: { color: colors.cardText },
  optionHint: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  optionHintOn: { color: '#4A5A50' },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { borderRadius: 14, paddingHorizontal: 24, paddingVertical: 13 },
  quiet: { backgroundColor: 'rgba(14, 26, 20, 0.55)' },
  quietText: { color: colors.text, fontWeight: '700', fontSize: 16 },
  gold: { backgroundColor: cardColors.gold, boxShadow: '0px 4px 0px #A87A1C' },
  goldText: { color: '#2A1E05', fontWeight: '900', fontSize: 16 },
});

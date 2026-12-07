import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MODES, TARGETS, rrezimiAllowed } from '@gur/pishpirik';
import { TopBar } from '@/components/TopBar';
import { Card } from './Card';
import { brassButton, ink, material, serif } from './look';
import { DealIn } from './Motion';
import { MAX_BOT_SECONDS, MIN_BOT_SECONDS, loadPracticeSettings, savePracticeSettings } from './settings';
import type { PracticeSettings } from './settings';
import { usePT } from './strings';

/**
 * Pishpirik's first screen: Gurik's top bar (back to the games, the language, signing in, friends
 * and messages), then playing online, then the options before a game against bots, remembered on
 * this device.
 */
export function Setup({
  onStart,
  onBack,
  onOnline,
}: {
  onStart: (s: PracticeSettings) => void;
  onBack: () => void;
  /** Opens playing with friends online; left out where that is not offered. */
  onOnline?: () => void;
}) {
  const pt = usePT();
  const insets = useSafeAreaInsets();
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
      <View style={styles.roomLight} pointerEvents="none" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          short && styles.contentShort,
          { paddingTop: (short ? 6 : 12) + insets.top, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
        ]}
      >
        <View style={styles.topBar}>
          <TopBar onBack={onBack} />
        </View>
        <View style={[styles.header, short && styles.headerShort]}>
          <View
            style={[styles.fan, short && styles.fanShort]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <DealIn index={0} from={{ x: 26, y: 10 }} style={styles.fanCard}>
              <Card id={10} width={50} rotate={-16} />
            </DealIn>
            <DealIn index={1} from={{ x: 0, y: 14 }} style={[styles.fanCard, { left: 28, top: -8 }]}>
              <Card width={50} rotate={0} />
            </DealIn>
            <DealIn index={2} from={{ x: -26, y: 10 }} style={[styles.fanCard, { left: 56 }]}>
              <Card id={49} width={50} rotate={16} />
            </DealIn>
          </View>
          <Text style={[styles.title, short && styles.titleShort]} accessibilityRole="header">
            {pt.title}
          </Text>
          <Text style={styles.tagline}>{pt.setupTitle}</Text>
        </View>

        {onOnline && (
          <Pressable
            style={({ pressed }) => [styles.friends, pressed && styles.friendsPressed]}
            onPress={onOnline}
            accessibilityRole="button"
            accessibilityLabel={pt.playOnline}
            testID="play-online"
          >
            <Text style={styles.friendsIcon}>♠♥</Text>
            <View style={styles.friendsText}>
              <Text style={styles.friendsTitle}>{pt.playOnline}</Text>
              <Text style={styles.friendsHint}>{pt.playOnlineHint}</Text>
            </View>
            <Text style={styles.friendsArrow}>›</Text>
          </Pressable>
        )}

        <View style={styles.board}>
          <View style={styles.felt}>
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
                  <Option
                    key={t}
                    selected={s.target === t}
                    onPress={() => change({ target: t })}
                    label={pt.points(t)}
                  />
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
                {Array.from({ length: MAX_BOT_SECONDS - MIN_BOT_SECONDS + 1 }, (_, i) => i + MIN_BOT_SECONDS).map(
                  (n) => (
                    <Option
                      key={n}
                      selected={s.seconds === n}
                      onPress={() => change({ seconds: n })}
                      label={String(n)}
                      a11y={pt.seconds(n)}
                      small
                    />
                  ),
                )}
              </View>
            </Group>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.footer, short && styles.footerShort, { paddingBottom: (short ? 6 : 12) + insets.bottom }]}>
        <View style={styles.buttons}>
          <Pressable style={[styles.button, brassButton]} onPress={start} accessibilityRole="button" testID="start">
            <Text style={styles.goldText}>{pt.start}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function Group({
  label,
  hint,
  children,
  testID,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.group} testID={testID}>
      <Text style={styles.groupLabel}>{label}</Text>
      {children}
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function Option({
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

export function OnOff({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const pt = usePT();
  return (
    <View style={styles.options}>
      <Option label={pt.on} selected={value} onPress={() => onChange(true)} disabled={disabled} />
      <Option label={pt.off} selected={!value} onPress={() => onChange(false)} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: material.room },
  roomLight: { ...StyleSheet.absoluteFill, backgroundImage: material.roomLight },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16, alignItems: 'center', paddingBottom: 20 },
  contentShort: { gap: 10 },
  topBar: { width: '100%', maxWidth: 960 },
  footer: {
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: '#3A1F10',
    backgroundImage: `${material.woodGrain}, ${material.wood}`,
    borderTopWidth: 2,
    borderTopColor: ink.brassDeep,
    boxShadow: '0px -10px 24px rgba(0, 0, 0, 0.5)',
  },
  footerShort: { paddingVertical: 6 },
  header: { alignItems: 'center', gap: 4 },
  headerShort: { flexDirection: 'row', gap: 14, marginTop: 0 },
  fan: { width: 108, height: 78, marginBottom: 8, transform: [{ perspective: 600 }, { rotateX: '18deg' }] },
  fanShort: { marginBottom: 0, transform: [{ scale: 0.7 }] },
  fanCard: { position: 'absolute', left: 0, top: 0 },
  title: {
    color: ink.brassLight,
    fontSize: 44,
    fontWeight: '700',
    fontFamily: serif,
    letterSpacing: 1,
    textShadowColor: 'rgba(255, 200, 110, 0.45)',
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  titleShort: { fontSize: 30 },
  tagline: { color: ink.ivoryMuted, fontSize: 15, fontStyle: 'italic', fontFamily: serif },
  friends: {
    width: '100%',
    maxWidth: 600,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#1E1712',
    backgroundImage: material.panel,
    borderWidth: 1,
    borderColor: ink.brass,
    boxShadow: '0px 10px 26px rgba(0, 0, 0, 0.55), inset 0px 1px 0px rgba(255, 240, 210, 0.1)',
  },
  friendsPressed: { transform: [{ scale: 0.98 }] },
  friendsIcon: { fontSize: 22, color: ink.brassLight, fontFamily: serif, letterSpacing: -2 },
  friendsText: { flex: 1, gap: 2 },
  friendsTitle: { color: ink.ivory, fontSize: 18, fontWeight: '700', fontFamily: serif },
  friendsHint: { color: ink.ivoryMuted, fontSize: 13 },
  friendsArrow: { color: ink.brass, fontSize: 30, lineHeight: 32 },
  board: {
    width: '100%',
    maxWidth: 600,
    borderRadius: 26,
    padding: 10,
    backgroundColor: '#4A2817',
    backgroundImage: `${material.woodGrain}, ${material.wood}`,
    boxShadow: '0px 20px 50px rgba(0, 0, 0, 0.65), inset 0px 2px 0px rgba(255, 220, 180, 0.25)',
  },
  felt: {
    borderRadius: 18,
    padding: 16,
    gap: 16,
    backgroundColor: material.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    borderWidth: 2,
    borderColor: ink.brass,
    boxShadow: 'inset 0px 0px 40px rgba(0, 0, 0, 0.55)',
  },
  group: { width: '100%', gap: 8 },
  groupLabel: { color: ink.ivory, fontSize: 16, fontWeight: '700', fontFamily: serif },
  hint: { color: ink.ivoryMuted, fontSize: 12 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    backgroundColor: 'rgba(16, 12, 9, 0.72)',
    backgroundImage: 'linear-gradient(180deg, rgba(44, 34, 26, 0.85) 0%, rgba(18, 13, 10, 0.85) 100%)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(212, 174, 98, 0.35)',
    boxShadow: '0px 3px 6px rgba(0, 0, 0, 0.35)',
  },
  optionWide: { flexBasis: '47%', flexGrow: 1 },
  optionSmall: { paddingHorizontal: 0, width: 42, alignItems: 'center' },
  optionOn: {
    backgroundColor: ink.brass,
    backgroundImage: material.brassButton,
    borderColor: '#FFF1C4',
    boxShadow:
      '0px 3px 0px #6E501C, 0px 0px 16px rgba(255, 214, 120, 0.45), inset 0px 1px 0px rgba(255, 248, 220, 0.7)',
  },
  optionOff: { opacity: 0.4 },
  optionText: { color: ink.ivory, fontWeight: '700', fontSize: 15 },
  optionTextOn: { color: '#2A1E05' },
  optionHint: { color: ink.ivoryMuted, fontSize: 12, marginTop: 2 },
  optionHintOn: { color: '#5A4210' },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { borderRadius: 14, paddingHorizontal: 24, paddingVertical: 13 },
  goldText: { color: '#2A1E05', fontWeight: '800', fontSize: 16, letterSpacing: 0.3 },
});

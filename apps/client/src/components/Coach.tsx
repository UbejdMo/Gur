import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brassButton, colors, leatherButton, leatherPanel, serif } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  /** Which step of how many, shown as "3 of 8". */
  step: number;
  total: number;
  /** What to do now. */
  text: string;
  /** Why the last move was not taken, shown under the text until the step moves on. */
  note?: string | null;
  /** A step that is only words has Next; a step the game moves on has none. */
  onNext?: () => void;
  onSkip: () => void;
  /** The last step's ways on, in place of Next and Skip (the first is the main one). */
  actions?: readonly { label: string; onPress: () => void }[];
};

/**
 * The coach of a guided game: a leather plaque saying what to do next, where it hides nothing the
 * lesson needs: across the top of an upright phone (over the far player), and on a wide screen in
 * the felt's left side, which a two-player table leaves empty, clear of the middle. The table
 * under it stays playable. Skip is always there.
 */
export function Coach({ step, total, text, note, onNext, onSkip, actions }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const wide = screen.width >= 560 && screen.width > screen.height;
  const place = wide
    ? {
        top: insets.top + (screen.height < 500 ? 56 : 72),
        left: insets.left + 16,
        width: Math.min(380, screen.width * 0.34),
      }
    : { top: insets.top + 8, left: 10, right: 10 };
  return (
    <View style={[styles.layer, place, wide && styles.layerWide]} pointerEvents="box-none">
      <View style={styles.plaque} testID="coach" accessibilityLiveRegion="polite">
        <View style={styles.head}>
          <Text style={styles.count}>{t.guided.step(step, total)}</Text>
          {!actions && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.guided.skipLabel}
              onPress={onSkip}
              style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
              testID="coach-skip"
            >
              <Text style={styles.skipText}>{t.guided.skip}</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.text} testID="coach-text">
          {text}
        </Text>
        {note ? (
          <Text style={styles.note} testID="coach-note">
            {note}
          </Text>
        ) : null}
        {onNext && !actions && (
          <Pressable
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.next, pressed && styles.pressed]}
            testID="coach-next"
          >
            <Text style={styles.nextText}>{t.guided.next}</Text>
          </Pressable>
        )}
        {actions && (
          <View style={styles.actions}>
            {actions.map((a, i) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                onPress={a.onPress}
                style={({ pressed }) => [i === 0 ? styles.next : styles.skip, styles.action, pressed && styles.pressed]}
              >
                <Text style={i === 0 ? styles.nextText : styles.skipText}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', alignItems: 'center', zIndex: 40, elevation: 40 },
  layerWide: { alignItems: 'stretch' },
  plaque: {
    ...leatherPanel,
    width: '100%',
    maxWidth: 560,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.accent,
    gap: 6,
    boxShadow: '0px 8px 22px rgba(0, 0, 0, 0.55)',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: colors.accentLight, fontSize: 12, fontWeight: '800', fontFamily: serif, letterSpacing: 0.4 },
  skip: { ...leatherButton, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12 },
  skipText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  note: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  next: { ...brassButton, alignSelf: 'flex-end', paddingVertical: 7, paddingHorizontal: 22, borderRadius: 12 },
  nextText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  action: { alignSelf: 'auto', paddingVertical: 8, paddingHorizontal: 16 },
  pressed: { opacity: 0.85 },
});

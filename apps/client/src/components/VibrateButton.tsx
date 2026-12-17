import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { setVibrationOn, useVibrationOn } from '@/hooks/vibration';
import { useT } from '@/i18n';
import { colors, leatherButton } from '@/theme';

/**
 * The switch at Gur's table for the buzz on your turn: a phone shaking, or struck through when
 * it is off. The same setting as the vibration switch at Pishpirik's table, remembered on this device.
 */
export function VibrateButton({ tight = false }: { tight?: boolean }) {
  const t = useT();
  const on = useVibrationOn();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={t.table.vibrate}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      testID="vibrate"
      onPress={() => setVibrationOn(!on)}
      style={({ pressed }) => [styles.button, tight && styles.tight, pressed && styles.pressed]}
    >
      <VibrateIcon on={on} size={tight ? 12 : 14} color={colors.text} />
    </Pressable>
  );
}

/** A phone shaking, or struck through when vibration is off: the picture on both games' switches. */
export function VibrateIcon({ on, size, color }: { on: boolean; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Rect x={7.5} y={3} width={9} height={18} rx={2.2} stroke={color} strokeWidth={2.2} fill="none" />
      {on ? (
        <Path d="M4 8.5v7M1.5 10.5v3M20 8.5v7M22.5 10.5v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
      ) : (
        <Path d="M3 3l18 18" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // The same leather disc as the leave button beside it.
  button: { alignSelf: 'flex-start', padding: 9, borderRadius: 999, ...leatherButton },
  tight: { padding: 6 },
  pressed: { opacity: 0.6 },
});

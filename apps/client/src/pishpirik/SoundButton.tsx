import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { VibrateIcon } from '@/components/VibrateButton';
import { setVibrationOn, useVibrationOn } from '@/hooks/vibration';
import { setSoundOn, useSoundOn } from './feel';
import { ink, leatherButton } from './look';
import { usePT } from './strings';

/** The speaker at the table: turns the sounds on or off, remembered on this device. */
export function SoundButton({ style }: { style?: object }) {
  const pt = usePT();
  const on = useSoundOn();
  return (
    <Pressable
      style={[styles.button, style]}
      onPress={() => setSoundOn(!on)}
      accessibilityRole="switch"
      accessibilityLabel={pt.sound}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      testID="sound"
    >
      <Svg width={18} height={18} viewBox="0 0 24 24" aria-hidden>
        <Path d="M4 9h4l5-4v14l-5-4H4z" fill={ink.ivory} />
        {on ? (
          <Path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
            stroke={ink.ivory}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <Path d="M16 9l5 6M21 9l-5 6" stroke={ink.ivory} strokeWidth={2} strokeLinecap="round" fill="none" />
        )}
      </Svg>
    </Pressable>
  );
}

/**
 * The phone beside the speaker: turns the vibration on or off (the long buzz when your turn comes
 * and the taps for your plays). The same setting as the switch at Gur's table, remembered on this device.
 */
export function VibrationButton({ style }: { style?: object }) {
  const pt = usePT();
  const on = useVibrationOn();
  return (
    <Pressable
      style={[styles.button, style]}
      onPress={() => setVibrationOn(!on)}
      accessibilityRole="switch"
      accessibilityLabel={pt.vibration}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      testID="vibrate"
    >
      <VibrateIcon on={on} size={18} color={ink.ivory} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...leatherButton,
  },
});

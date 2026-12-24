import { Platform, Switch } from 'react-native';
import { colors } from '@/theme';

// A browser draws a switch that is on with a bright green of its own unless it is told the colour by
// this name; a phone takes `thumbColor` either way.
const ON_THE_WEB = Platform.OS === 'web' ? { activeThumbColor: colors.accentLight } : null;

type Props = {
  /** What it switches: read out by a screen reader. */
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

/** A switch in the room's own brass, on and off. */
export function Toggle({ label, value, onChange }: Props) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ true: colors.accent, false: colors.tableDark }}
      thumbColor={colors.accentLight}
      {...ON_THE_WEB}
    />
  );
}

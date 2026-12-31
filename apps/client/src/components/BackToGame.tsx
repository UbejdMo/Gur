import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { useHeldSeat } from '@/online/heldSeat';
import type { SavedSeat } from '@/online/heldSeat';
import { brassButton, colors } from '@/theme';
import { useT } from '@/i18n';

type Props = {
  /** The game's line to the server: `online` for Gur, `pishpirikOnline` for Pishpirik. */
  line: SavedSeat;
  /** Opens the table, which takes the seat again. */
  onBack: () => void;
  /**
   * The game's name, on Gurik's first page: there are two games there, and it is the first thing
   * anybody sees, so there it waits until the server has said that the seat is really there.
   */
  game?: string;
  testID?: string;
};

/**
 * "Go back to your game · 27s", on the screens before the table, while a seat you went from is held for
 * you (`useHeldSeat`): offered, never forced on anyone.
 */
export function BackToGame({ line, onBack, game, testID = 'rejoin' }: Props) {
  const t = useT();
  const { held, sure, seconds } = useHeldSeat(line);
  if (!held || (game !== undefined && !sure)) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.backToGame.label(seconds, game)}
      onPress={onBack}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID={testID}
    >
      <Text style={styles.text}>{t.backToGame.button(seconds, game)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { ...brassButton, paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24, alignSelf: 'center' },
  // Digits of one width, so the countdown does not make the button wobble.
  text: {
    color: colors.cardText,
    fontSize: 16,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  pressed: { opacity: 0.85 },
});

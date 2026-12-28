import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { colors, leatherButton } from '@/theme';
import { useT } from '@/i18n';

/** A cup with two handles on a small stand. */
function TrophyIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d="M7 3h10v5a5 5 0 0 1-10 0V3zM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M9 17h6v4H9z"
        stroke={colors.accentLight}
        strokeWidth={1.9}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/**
 * On Gurik's first page, under the two games and as wide as both: the leaderboards. One way in for
 * both games; the game is chosen on the rankings page.
 */
export function RankingsButton({ width, short, onPress }: { width: number; short: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, short && styles.short, { width }, pressed && styles.pressed]}
    >
      <TrophyIcon size={short ? 14 : 16} />
      <Text style={styles.text}>{t.rankings.button}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 9,
    borderRadius: 16,
    ...leatherButton,
  },
  short: { paddingVertical: 5 },
  text: { color: colors.accentLight, fontWeight: '800', fontSize: 14, letterSpacing: 0.3 },
  pressed: { opacity: 0.85 },
});

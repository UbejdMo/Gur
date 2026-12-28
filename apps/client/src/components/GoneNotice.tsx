import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { colors, leatherPanel } from '@/theme';

/** Either game's connection, as far as the reason a player is no longer at their table goes. */
type Line = {
  subscribe: (listener: () => void) => () => void;
  get: () => { notice: string | null };
  clearNotice: () => void;
};

const SHOWN_MS = 15_000;

/**
 * Why the player is no longer at their table, on the game's first screen, where they are taken then
 * (the connection came back too late, or the lobby had gone). It goes by itself after a while.
 */
export function GoneNotice({ line }: { line: Line }) {
  const { notice } = useSyncExternalStore(line.subscribe, line.get, line.get);
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => line.clearNotice(), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [line, notice]);
  if (notice === null) return null;
  return (
    <Text style={styles.notice} accessibilityRole="alert" testID="gone-notice">
      {notice}
    </Text>
  );
}

const styles = StyleSheet.create({
  notice: {
    ...leatherPanel,
    color: colors.accentLight,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 14,
    overflow: 'hidden',
    maxWidth: 360,
  },
});

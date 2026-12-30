import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { useShop } from '@/account';
import { waitingToClaim } from '@/account/shop';
import { useT } from '@/i18n';
import { colors, leatherButton } from '@/theme';

/** A gold coin with a star struck in it. */
export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <Circle cx={20} cy={20} r={19} fill="#B8862C" />
      <Circle cx={20} cy={19} r={17} fill="#F2CF6A" />
      <Circle cx={20} cy={19} r={13} fill="none" stroke="#C8962E" strokeWidth={2} />
      <Path
        d="M20 9 L22.9 16 L30.4 16.4 L24.6 21.2 L26.5 28.4 L20 24.4 L13.5 28.4 L15.4 21.2 L9.6 16.4 L17.1 16 Z"
        fill="#C8962E"
      />
    </Svg>
  );
}

/**
 * Your coins, in the top bar: a tap opens the missions (the daily bonus, today's missions, and the
 * way to the shop), with a red dot while something waits to be claimed. Only while you are signed
 * in, and not on a phone's screens that also carry the way back (the bar has no room there).
 */
export function CoinsButton({ crowded }: { crowded?: boolean }) {
  const t = useT();
  const mine = useShop();
  const { width } = useWindowDimensions();
  if (mine.status === 'idle' || (crowded && width < 480)) return null;
  const waiting = waitingToClaim(mine);
  // Not known (yet, or without a connection) is not the same as none.
  const known = mine.status === 'ready';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={known ? t.missions.coinsLabel(mine.coins, waiting) : t.missions.title}
      onPress={() => router.push('/missions')}
      style={({ pressed }) => [styles.pill, width < 360 && styles.pillNarrow, pressed && styles.pressed]}
      testID="coins"
    >
      <CoinIcon size={18} />
      <View>
        <Text style={styles.text}>{known ? mine.coins.toLocaleString() : '…'}</Text>
      </View>
      {waiting > 0 && <View style={styles.dot} testID="coins-waiting" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    ...leatherButton,
  },
  pillNarrow: { gap: 3, paddingHorizontal: 6 },
  text: { color: colors.accentLight, fontWeight: '800', fontSize: 14 },
  // Something to claim: a small red dot on the pill's corner.
  dot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#D9412F',
    borderWidth: 2,
    borderColor: colors.backdrop,
  },
  pressed: { opacity: 0.85 },
});

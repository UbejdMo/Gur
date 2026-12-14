import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { useShop } from '@/account';
import { useT } from '@/i18n';
import { colors, leatherButton } from '@/theme';

/** A gold coin with a star struck in it. */
export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityElementsHidden importantForAccessibility="no">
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
 * Your coins, in the top bar: a tap opens the shop. Only while you are signed in, and not on a
 * phone's screens that also carry the way back (the bar has no room there; the shop's door and
 * the shop show them).
 */
export function CoinsButton({ crowded }: { crowded?: boolean }) {
  const t = useT();
  const { status, coins } = useShop();
  const { width } = useWindowDimensions();
  if (status === 'idle' || (crowded && width < 480)) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.shop.coinsLabel(coins)}
      onPress={() => router.push('/shop')}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      testID="coins"
    >
      <CoinIcon size={18} />
      <View>
        <Text style={styles.text}>{coins.toLocaleString()}</Text>
      </View>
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
  text: { color: colors.accentLight, fontWeight: '800', fontSize: 14 },
  pressed: { opacity: 0.85 },
});

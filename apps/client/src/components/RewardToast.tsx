import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clearReward, useRewardNews } from '@/online/rewardNews';
import { useT } from '@/i18n';
import { colors, leatherPanel, serif } from '@/theme';
import { CoinIcon } from './Coins';

/** How long a reward stays up. */
export const REWARD_MS = 5_000;

/**
 * What a game just paid you, over whatever screen you are on, for a few seconds: the coins, a new
 * title, achievements reached.
 */
export function RewardToast() {
  const t = useT();
  const latest = useRewardNews();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!latest) return;
    const timer = setTimeout(() => clearReward(latest.key), REWARD_MS);
    return () => clearTimeout(timer);
  }, [latest]);
  if (!latest) return null;
  const { news } = latest;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: 10 + insets.top }]}>
      <View style={styles.toast} testID="reward" accessibilityLiveRegion="polite">
        {news.coins > 0 && (
          <View style={styles.row}>
            <CoinIcon size={22} />
            <Text style={styles.coins}>{t.reward.coins(news.coins)}</Text>
          </View>
        )}
        {news.title && <Text style={styles.title}>{t.reward.title(t.titles.name(news.title))}</Text>}
        {news.achievements.map((id) => (
          <Text key={id} style={styles.achievement}>
            ★ {t.reward.achievement(t.achievements.name(id))}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 200, elevation: 200 },
  toast: {
    ...leatherPanel,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 18,
    alignItems: 'center',
    gap: 4,
    borderColor: 'rgba(226, 190, 106, 0.8)',
    boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.6), 0px 0px 22px rgba(226, 190, 106, 0.3)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coins: { color: colors.accentLight, fontSize: 20, fontWeight: '900' },
  title: { color: colors.accentLight, fontFamily: serif, fontSize: 17, fontWeight: '700' },
  achievement: { color: colors.text, fontSize: 14, fontWeight: '700' },
});

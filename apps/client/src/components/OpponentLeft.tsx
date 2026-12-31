/**
 * A player who went from an online game (their app closed, the connection lost, or Leave), in both games
 * (the server's away.ts; Pishpirik's rules 15.3 and 15.4): a notice while their seat waits for them, and,
 * in a two-player game once they are gone, the question to the player still here, then the win if they
 * ended the game.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import type { MemberView, OpponentLeft } from '@gur/server/protocol';
import { Text, TextLimit, tableTextMax } from '@/components/Text';
import { FreshCover } from './FreshCover';
import { useNoticePlace } from '@/hooks/insets';
import { useCountdown } from '@/online/useOnlineTable';
import { brassButton, colors, leatherButton, leatherPanel, serif } from '@/theme';
import { useT } from '@/i18n';

/** "Ben is away. Their seat waits 17 s." while another player's seat waits, however they went. */
export function AwayNotice({
  members,
  you,
  clockOffset,
}: {
  members: readonly MemberView[];
  you: number;
  clockOffset: number;
}) {
  const t = useT();
  const away = members.find((m, i) => i !== you && !m.bot && (m.awayUntil ?? null) !== null);
  const seconds = useCountdown(away?.awayUntil ?? null, clockOffset);
  const place = useNoticePlace();
  if (!away || seconds === null) return null;
  return (
    <TextLimit max={tableTextMax}>
      <View style={place} pointerEvents="none">
        <View style={styles.notice} accessibilityRole="alert" testID="away-notice">
          <Text style={styles.noticeText}>{t.away.notice(away.name, seconds)}</Text>
        </View>
      </View>
    </TextLimit>
  );
}

type Props = {
  left: OpponentLeft;
  /** The answer to the question (while `left.ended` is false). */
  onChoose: (choice: 'end' | 'bot') => void;
  /** Once the game has ended: what comes next (back to the table, or a new table), if anything. */
  primary?: { label: string; onPress: () => void } | null;
  onLeave: () => void;
  leaveLabel: string;
};

/** Over the table: the question to the player still here, then their win. */
export function OpponentLeftOverlay({ left, onChoose, primary, onLeave, leaveLabel }: Props) {
  const t = useT();
  return (
    <View style={styles.overlay} testID="opponent-left">
      <View style={styles.card} accessibilityRole="alert">
        {left.ended ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              {t.away.won(left.name)}
            </Text>
            <View style={styles.buttons}>
              {primary && (
                <Pressable
                  accessibilityRole="button"
                  onPress={primary.onPress}
                  style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
                >
                  <Text style={styles.primaryText}>{primary.label}</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={onLeave}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryText}>{leaveLabel}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.title} accessibilityRole="header">
              {t.away.asked(left.name)}
            </Text>
            <Text style={styles.hint}>{left.forGood ? t.away.askedHintForGood : t.away.askedHint}</Text>
            <View style={styles.buttons}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onChoose('end')}
                style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
              >
                <Text style={styles.primaryText}>{t.away.end}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => onChoose('bot')}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryText}>{t.away.bot}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
      <FreshCover />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 16, ...leatherPanel },
  // (digits of one width: the countdown does not move the words)
  noticeText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: { ...leatherPanel, borderRadius: 18, padding: 20, width: '100%', maxWidth: 420, gap: 10 },
  title: { fontSize: 22, fontWeight: '700', color: colors.accentLight, textAlign: 'center', fontFamily: serif },
  hint: { fontSize: 14, color: colors.text, textAlign: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 8 },
  button: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 22, ...leatherButton },
  primary: { ...brassButton },
  primaryText: { fontWeight: '900', color: colors.cardText, fontSize: 16 },
  secondaryText: { fontWeight: '700', color: colors.text, fontSize: 16 },
  pressed: { opacity: 0.8 },
});

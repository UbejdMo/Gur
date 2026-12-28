import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { isRealJoker } from '@gur/engine';
import type { PlayerView } from '@gur/engine';
import { Text, textMax } from '@/components/Text';
import { FRESH_MS } from './FreshCover';
import { Tile } from './Tile';
import { colors, serif } from '@/theme';
import { useT } from '@/i18n';

/** How long the close is shown before the results, unless a tap skips it. */
export const CLOSE_MOMENT_MS = 2600;
// Every animation runs on the JS driver, as everywhere in the app (Motion.tsx): on a phone the
// native driver's values never came back to JavaScript, so the next redraw (the turn clock's, every
// second) put a view back where its animation started: the hidden cards showed their backs again.
const STAGGER = 110;

/**
 * The moment someone closes in Gur, before the results: the table dims, the closer's rack opens
 * up group by group, the closing tile drops onto the felt with a flash of brass, and the name
 * comes up ("Ana closed!"). A double (closing with a real joker) stamps a red ×2. A tap skips it;
 * with reduced motion on, the results come straight away.
 */
export function CloseMoment({ view, headline, onDone }: { view: PlayerView; headline: string; onDone: () => void }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const result = view.results.at(-1)!;
  const winner = result.winners[0]!;
  const groups = view.players[winner]!.groups ?? [];
  const joker = view.round.joker;
  // Sideways the whole hand on a line; upright on two, so its tiles are as big as on the rack.
  const across = Math.max(width < 560 ? 9 : 16, ...groups.map((g) => g.length));
  const tileW = Math.max(18, Math.min(38, Math.floor((width - 80) / across)));

  const [fade] = useState(() => new Animated.Value(0));
  const [opened] = useState(() => groups.map(() => new Animated.Value(0)));
  const [drop] = useState(() => new Animated.Value(0));
  const [flash] = useState(() => new Animated.Value(0));
  const [title] = useState(() => new Animated.Value(0));
  const [stamp] = useState(() => new Animated.Value(0));
  const [finished, setFinished] = useState(false);
  const [began] = useState(() => Date.now());
  // The latest onDone, for the timer that runs once.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (cancelled) return;
      cancelled = true;
      setFinished(true);
      done.current();
    };
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => reduce && finish())
      .catch(() => {});
    const landing = 200 + groups.length * STAGGER + 120;
    const timing = (value: Animated.Value, ms: number, delay: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue: 1, duration: ms, delay, easing, useNativeDriver: false });
    Animated.parallel([
      timing(fade, 220, 0),
      ...opened.map((v, i) => timing(v, 320, 200 + i * STAGGER, Easing.out(Easing.back(1.6)))),
      timing(drop, 380, landing, Easing.bounce),
      timing(flash, 700, landing + 300),
      timing(title, 420, landing + 300, Easing.out(Easing.back(1.4))),
      ...(result.double ? [timing(stamp, 360, landing + 650, Easing.out(Easing.back(2)))] : []),
    ]).start();
    const timer = setTimeout(finish, CLOSE_MOMENT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (finished) return null;
  return (
    <Pressable
      style={styles.overlay}
      // A tap a moment after it began was meant for the table that was there before.
      onPress={() => Date.now() - began > FRESH_MS && onDone()}
      accessibilityRole="button"
      accessibilityLabel={headline}
      accessibilityHint={t.results.skipMoment}
      testID="close-moment"
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, { opacity: fade }]} />
      <View style={styles.stage} pointerEvents="none">
        <View style={styles.rack}>
          {groups.map((group, i) => (
            <Animated.View
              key={i}
              style={[
                styles.group,
                {
                  opacity: opened[i],
                  transform: [
                    { translateY: opened[i]!.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
                    { scale: opened[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
                  ],
                },
              ]}
            >
              {group.map((id) => (
                <Tile key={id} id={id} width={tileW} wild={isRealJoker(id, joker)} />
              ))}
            </Animated.View>
          ))}
        </View>

        {result.closingTile !== undefined && (
          <View style={styles.landing}>
            <Animated.View
              style={[
                styles.flash,
                {
                  opacity: flash.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.9, 0] }),
                  transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.6] }) }],
                },
              ]}
            />
            <Animated.View
              style={{
                opacity: drop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-180, 0] }) },
                  { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) },
                  { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) },
                ],
              }}
            >
              <Tile
                id={result.closingTile}
                width={Math.round(tileW * 1.5)}
                wild={isRealJoker(result.closingTile, joker)}
              />
            </Animated.View>
          </View>
        )}

        <Animated.Text
          maxFontSizeMultiplier={textMax}
          style={[
            styles.title,
            {
              opacity: title,
              transform: [{ scale: title.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            },
          ]}
          accessibilityRole="header"
        >
          {headline}
        </Animated.Text>

        {result.double && (
          <Animated.View
            style={[
              styles.stamp,
              {
                opacity: stamp,
                transform: [
                  { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) },
                  { rotate: stamp.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '-10deg'] }) },
                ],
              },
            ]}
            testID="double-stamp"
          >
            <Text style={styles.stampText}>×2</Text>
          </Animated.View>
        )}
      </View>
      <Text style={styles.skip}>{t.results.skipMoment}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', zIndex: 20 },
  dim: { backgroundColor: 'rgba(6, 5, 4, 0.72)' },
  stage: { alignItems: 'center', gap: 22, paddingHorizontal: 16, maxWidth: '100%' },
  rack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.rack,
    borderWidth: 2,
    borderColor: colors.rackEdge,
  },
  group: { flexDirection: 'row', gap: 2 },
  landing: { alignItems: 'center', justifyContent: 'center', minHeight: 80 },
  flash: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 4,
    borderColor: colors.accentLight,
    backgroundColor: 'rgba(243, 218, 156, 0.18)',
  },
  title: {
    color: colors.accentLight,
    fontFamily: serif,
    fontSize: 34,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(255, 200, 110, 0.5)',
    textShadowRadius: 16,
    textShadowOffset: { width: 0, height: 0 },
  },
  stamp: {
    marginTop: -6,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#C8322B',
    backgroundColor: 'rgba(200, 50, 43, 0.12)',
  },
  stampText: { color: '#E8473F', fontSize: 34, fontWeight: '900', fontFamily: serif },
  skip: { position: 'absolute', bottom: 18, color: colors.textMuted, fontSize: 13 },
});

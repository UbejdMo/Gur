/**
 * The moves of the Pishpirik table: a card thrown onto the pile, a capture swept off to the
 * capturer's cards, things that pop in, and the gold sparks of a pishpirik.
 *
 * Every animation here runs on the JS driver (`useNativeDriver: false`), as the rest of the app
 * does, so it works the same on the web and on phones.
 */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { CardId, PlayerView } from '@gur/pishpirik';
import { seatsOf } from '@gur/pishpirik';
import { CARD_RATIO, Card, cardColors } from './Card';
import { seatsAround } from './model';

/** Which way a seat lies from the middle of the table, as a rough unit vector (y grows downwards). */
export type Direction = { x: number; y: number };

export function seatDirection(view: PlayerView, seat: number, landscape: boolean): Direction {
  if (seat === view.seat) return { x: 0, y: 1 };
  const around = seatsAround(view.seat, view.players.length);
  if (landscape) {
    if (seat === around.left) return { x: -1, y: 0 };
    if (seat === around.right) return { x: 1, y: 0 };
    return { x: 0, y: -1 };
  }
  // Upright, everyone else sits along the top: left, across, right.
  if (seat === around.left) return { x: -0.5, y: -1 };
  if (seat === around.right) return { x: 0.5, y: -1 };
  return { x: 0, y: -1 };
}

/** The seat whose place shows a side's captured cards: yours for your side, else the side's first seat. */
export function pileSeat(view: PlayerView, side: number): number {
  if (side === view.side) return view.seat;
  return seatsOf(view.settings.mode, side)[0]!;
}

/** Hides a decoration from screen readers and tests: it only repeats what the table already says. */
const decorative = {
  pointerEvents: 'none' as const,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants' as const,
};

/** A card flying in from a player's seat and landing with a little bounce. */
export function Thrown({
  from,
  children,
  style,
}: {
  /** Where it starts, in points from where it lands; null to just appear. */
  from: { x: number; y: number } | null;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [t] = useState(() => new Animated.Value(from ? 0 : 1));
  useEffect(() => {
    if (!from) return;
    Animated.timing(t, {
      toValue: 1,
      duration: 340,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: false,
    }).start();
    // Runs once, when the card lands on the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dx = from?.x ?? 0;
  const dy = from?.y ?? 0;
  const spin = dx >= 0 ? -28 : 28;
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [`${spin}deg`, '0deg'] }) },
            { scale: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1.3, 1.08, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Pops in when it first appears: from bigger (or smaller) back to its size, with a spring. */
export function Pop({
  from = 1.25,
  children,
  style,
}: {
  from?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [scale] = useState(() => new Animated.Value(from));
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 140, useNativeDriver: false }).start();
  }, [scale]);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

export const SWEEP_MS = 1150;

/**
 * A capture: the card thrown in lands on the pile, everything sits there a moment so everyone
 * sees what was taken, then the whole lot slides off to the capturer's cards and shrinks away.
 */
export function Sweep({
  cards,
  backs,
  cardW,
  from,
  to,
  pishpirik,
}: {
  /** The face-up cards taken, the capturing card last. */
  cards: readonly CardId[];
  /** How many of the taken cards this player may not see (the hidden ones, face down). */
  backs: number;
  cardW: number;
  /** Where the capturing card comes from, and where the cards go, in points from the pile. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  pishpirik: boolean;
}) {
  const [land] = useState(() => new Animated.Value(0));
  const [away] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.timing(land, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.back(1.4)),
        useNativeDriver: false,
      }),
      Animated.delay(pishpirik ? 420 : 280),
      Animated.timing(away, {
        toValue: 1,
        duration: 420,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [land, away, pishpirik]);

  // Only the last few cards are drawn: the sweep is a moment, not a list.
  const shown = cards.slice(-8);
  const shownBacks = Math.min(backs, 3);
  const step = cardW * 0.27;
  const total = shownBacks + shown.length;
  const cardH = cardW * CARD_RATIO;
  const width = cardW + Math.max(0, total - 1) * step;
  const spin = from.x >= 0 ? -28 : 28;
  return (
    <Animated.View
      {...decorative}
      testID="sweep"
      style={[
        styles.sweep,
        {
          width,
          height: cardH,
          left: -width / 2,
          top: -cardH / 2,
          opacity: away.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.85, 0] }),
          transform: [
            { translateX: away.interpolate({ inputRange: [0, 1], outputRange: [0, to.x] }) },
            { translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, to.y] }) },
            { scale: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
          ],
        },
      ]}
    >
      {Array.from({ length: shownBacks }, (_, i) => (
        <Card key={`b${i}`} width={cardW} style={{ position: 'absolute', left: i * step, top: 0 }} />
      ))}
      {shown.map((id, i) => {
        const left = (shownBacks + i) * step;
        if (i < shown.length - 1) {
          return <Card key={id} id={id} width={cardW} style={{ position: 'absolute', left, top: 0 }} />;
        }
        // The capturing card flies in on top.
        return (
          <Animated.View
            key={id}
            style={{
              position: 'absolute',
              left,
              top: 0,
              transform: [
                { translateX: land.interpolate({ inputRange: [0, 1], outputRange: [from.x, 0] }) },
                { translateY: land.interpolate({ inputRange: [0, 1], outputRange: [from.y, 0] }) },
                { rotate: land.interpolate({ inputRange: [0, 1], outputRange: [`${spin}deg`, '0deg'] }) },
                { scale: land.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1.3, 1.08, 1] }) },
              ],
            }}
          >
            <Card id={id} width={cardW} style={pishpirik ? styles.glow : undefined} />
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

/** Gold sparks bursting out from the middle: the pishpirik moment. */
export function Sparks({ size, count = 16 }: { size: number; count?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [t]);
  return (
    <View {...decorative} style={styles.sparks}>
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
        const reach = size * (i % 3 === 0 ? 0.62 : i % 3 === 1 ? 0.5 : 0.4);
        const dot = i % 4 === 0 ? 10 : 7;
        return (
          <Animated.View
            key={i}
            style={[
              styles.spark,
              {
                width: dot,
                height: dot,
                marginLeft: -dot / 2,
                marginTop: -dot / 2,
                backgroundColor: i % 3 === 2 ? '#FFF1C4' : cardColors.gold,
                opacity: t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.9, 0] }),
                transform: [
                  { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * reach] }) },
                  { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * reach] }) },
                  { rotate: '45deg' },
                  { scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.2, 0.5] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute' },
  glow: { boxShadow: '0px 0px 0px 3px rgba(227, 179, 65, 0.9), 0px 0px 18px rgba(255, 220, 120, 0.9)' },
  sparks: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  spark: { position: 'absolute', borderRadius: 2 },
});

/** A card dealt in: it slides from the table into place, turning, one after another. */
export function DealIn({
  index,
  from,
  children,
  style,
}: {
  /** Its place in the deal: later cards come a little later. */
  index: number;
  /** Where it comes from, in points from where it lands. */
  from: { x: number; y: number };
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: 420,
      delay: index * 90,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // Runs once, when the card is dealt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [from.x, 0] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [from.y, 0] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-35deg', '0deg'] }) },
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** A soft glow that breathes, for whoever's turn it is. */
export function Halo({ radius, color = 'rgba(243, 214, 140, 0.9)' }: { radius: number; color?: string }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(t, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <Animated.View
      {...decorative}
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: color,
          boxShadow: `0px 0px 18px ${color}, inset 0px 0px 10px rgba(243, 214, 140, 0.25)`,
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
        },
      ]}
    />
  );
}

/** A quick shake, for the whole table when a pishpirik lands: returns a translateX to put on it. */
export function useShake(trigger: number | null): Animated.Value {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (trigger === null) return;
    const step = (to: number, duration: number) =>
      Animated.timing(x, { toValue: to, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: false });
    Animated.sequence([step(7, 50), step(-7, 70), step(5, 60), step(-3, 60), step(0, 60)]).start();
  }, [trigger, x]);
  return x;
}

/** A burst of warm light over the felt, fading out. */
export function Flash({ strength = 0.55 }: { strength?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 90, useNativeDriver: false }),
      Animated.timing(t, { toValue: 0, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    ]).start();
  }, [t]);
  return (
    <Animated.View
      {...decorative}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundImage:
            'radial-gradient(ellipse at 50% 50%, rgba(255, 236, 180, 0.95) 0%, rgba(255, 210, 120, 0.35) 30%, rgba(255, 200, 100, 0) 65%)',
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0, strength] }),
        },
      ]}
    />
  );
}

/** Gold leaf falling: for winning the game. */
export function GoldLeaf({ count = 26 }: { count?: number }) {
  return (
    <View {...decorative} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {Array.from({ length: count }, (_, i) => (
        <Leaf key={i} seed={i} />
      ))}
    </View>
  );
}

function Leaf({ seed }: { seed: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: 2600 + ((seed * 397) % 1800),
      delay: (seed * 113) % 900,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [t, seed]);
  const left = (seed * 53) % 100;
  const w = 6 + (seed % 4) * 2;
  const sway = (seed % 2 ? 1 : -1) * (18 + (seed % 5) * 6);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${left}%`,
        top: -20,
        width: w,
        height: w * 0.6,
        borderRadius: 1,
        backgroundImage: 'linear-gradient(135deg, #FFF0BE 0%, #E3B341 50%, #A87A1C 100%)',
        backgroundColor: '#E3B341',
        opacity: t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, 900] }) },
          { translateX: t.interpolate({ inputRange: [0, 0.33, 0.66, 1], outputRange: [0, sway, -sway, sway * 0.5] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(seed % 2 ? 1 : -1) * 540}deg`] }) },
        ],
      }}
    />
  );
}

/** Fades and slides in after a delay: for rows that arrive one after another. */
export function Appear({
  delay = 0,
  children,
  style,
}: {
  delay?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: 360,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [t, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t,
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** A number that counts up to its value, like a score being added up. */
export function useCountUp(to: number, from: number, delay = 0, duration = 700): number {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (from === to) return;
    const start = Date.now() + delay;
    const id = setInterval(() => {
      const k = Math.min(1, Math.max(0, (Date.now() - start) / duration));
      const eased = 1 - (1 - k) * (1 - k);
      setShown(Math.round(from + (to - from) * eased));
      if (k >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [to, from, delay, duration]);
  return from === to ? to : shown;
}

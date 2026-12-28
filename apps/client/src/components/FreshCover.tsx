import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

/** How long something new on the screen does not mind the finger. */
export const FRESH_MS = 350;

/** Nothing to see, but for a moment it takes every tap. */
function Cover() {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFresh(false), FRESH_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!fresh) return null;
  // Android leaves out a view that draws nothing, unless told to keep it.
  return <View style={styles.cover} collapsable={false} onStartShouldSetResponder={() => true} aria-hidden />;
}

/** How often the whole screen has been covered, and who draws that (`ScreenCover`). */
let covered = 0;
const listeners = new Set<() => void>();
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Covers the whole screen for a moment: a tap has just taken something away that lay over it. */
export function coverScreen(): void {
  covered += 1;
  for (const listener of [...listeners]) listener();
}

/**
 * Lies over what has just appeared (a screen, a panel, the results of a round) for a moment, and
 * takes the taps that were not meant for it: the second one of a double tap, which would press
 * whatever came up under the finger, or one meant for a tile that was there before. Put it last.
 *
 * When what it belongs to is closed again, the same goes for the screen that was under it: "Keep
 * playing" tapped twice must not draw a tile, nor Buy open the picture below it. `goesByItself` is
 * for what also leaves without a tap, in the middle of a game: that covers nothing.
 */
export function FreshCover({ goesByItself = false }: { goesByItself?: boolean }) {
  useEffect(() => (goesByItself ? undefined : coverScreen), [goesByItself]);
  return <Cover />;
}

/** Over the whole app, once, above everything else (src/app/_layout.tsx). */
export function ScreenCover() {
  const times = useSyncExternalStore(
    subscribe,
    () => covered,
    () => covered,
  );
  const [atFirst] = useState(times);
  return times === atFirst ? null : <Cover key={times} />;
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 1_000, elevation: 1_000 },
});

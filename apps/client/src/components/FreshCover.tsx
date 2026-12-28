import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** How long something new on the screen does not mind the finger. */
export const FRESH_MS = 350;

/**
 * Lies over what has just appeared (a screen, a panel, the results of a round) for a moment, and
 * takes the taps that were not meant for it: the second one of a double tap, which would press
 * whatever came up under the finger, or one meant for a tile that was there before. Put it last.
 */
export function FreshCover() {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFresh(false), FRESH_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!fresh) return null;
  // Android leaves out a view that draws nothing, unless told to keep it.
  return <View style={styles.cover} collapsable={false} onStartShouldSetResponder={() => true} aria-hidden />;
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 1_000, elevation: 1_000 },
});

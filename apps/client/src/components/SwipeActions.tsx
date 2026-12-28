import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import type { DimensionValue, GestureResponderEvent, LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import { colors } from '@/theme';

export type SwipeAction = {
  label: string;
  onPress: () => void;
  /** Red for what cannot be undone for the other player too; leather otherwise. */
  tone: 'danger' | 'quiet';
  testID?: string;
};

type Props = {
  /** Whether the buttons are showing (one row at a time: the list keeps which). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: readonly SwipeAction[];
  /** Said to screen readers: how to reach the buttons. */
  hint: string;
  /**
   * Which side the row's content sits on (it only moves as far as the buttons need room), or
   * 'stretch' for content as wide as the row.
   */
  align: 'left' | 'right' | 'stretch';
  /** The widest the content may be, as part of the row (a message bubble: '82%'). */
  contentMaxWidth?: DimensionValue;
  testID?: string;
  children: ReactNode;
};

const ACTION_WIDTH = 88;

/**
 * On the web, whether a finger was lifted on the same button it went down on. A press there
 * usually comes from the browser's click, but a browser sends no click for a tap that comes
 * quickly after a swipe (it is still waiting to see a double tap), and a thumb that has just
 * swiped a message open is quick. Apps on phones get the press from the touch itself.
 */
/**
 * On the web, a mouse let go after a drag still sends a click, which would also press whatever
 * the row holds (a chat would open). The click that comes straight after a drag is dropped.
 */
function swallowClick(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const drop = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener('click', drop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', drop, { capture: true }), 400);
}

function liftedOn(e: GestureResponderEvent): boolean {
  if (Platform.OS !== 'web') return false;
  const event = e.nativeEvent as unknown as TouchEvent;
  if (event.type !== 'touchend') return false;
  // React Native for web passes the touches on with page coordinates
  const touch = (event.changedTouches as unknown as { pageX: number; pageY: number }[] | undefined)?.[0];
  const start = (event.target as Element | null)?.closest?.('[role="button"]');
  if (!touch || !start) return false;
  const end = document
    .elementFromPoint(touch.pageX - window.scrollX, touch.pageY - window.scrollY)
    ?.closest('[role="button"]');
  return end === start;
}

/**
 * A row that slides left to show buttons behind it, as messages do in most apps: drag it left
 * with a finger (or the mouse) past half the buttons, or hold it. Drag it back, or tap it, to
 * close. Vertical drags are left to the list, so it still scrolls.
 */
export function SwipeActions({
  open,
  onOpenChange,
  actions,
  hint,
  align,
  contentMaxWidth = '100%',
  testID,
  children,
}: Props) {
  const width = actions.length * ACTION_WIDTH;
  // How far the content slides to clear the buttons: all the way for content on the right, less
  // (or not at all) for content on the left with room beside it.
  const [room, setRoom] = useState({ row: 0, right: 0 });
  const shift = room.row ? Math.max(0, Math.min(width, width - (room.row - room.right))) : width;
  const slide = useRef(shift);
  const [x] = useState(() => new Animated.Value(0));
  // The buttons are only there while they can be seen (open, or the row on its way), so nothing
  // behind a closed row can be pressed.
  const [moving, setMoving] = useState(false);
  const isOpen = useRef(open);
  /** When the last drag ended: the click that a mouse sends on letting go is not a tap. */
  const draggedAt = useRef(0);
  /** When a finger last pressed one of the buttons (on the web). */
  const fingerAt = useRef(-Infinity);
  const report = useRef(onOpenChange);
  const change = useRef((next: boolean) => {
    setMoving(true);
    report.current(next);
  });

  useEffect(() => {
    report.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    slide.current = shift;
  }, [shift]);

  useEffect(() => {
    isOpen.current = open;
    Animated.spring(x, { toValue: open ? -shift : 0, useNativeDriver: false, bounciness: 0, speed: 22 }).start(
      ({ finished }) => {
        if (finished) setMoving(false);
      },
    );
  }, [open, shift, x]);

  /* eslint-disable react-hooks/refs -- the refs are only read and written inside touch handlers,
     never while drawing (as in the Pishpirik hand and Gur's rack) */
  const responder = useMemo(() => {
    const sideways = (dx: number, dy: number) => Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5;
    const base = () => (isOpen.current ? -slide.current : 0);
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => sideways(g.dx, g.dy),
      onMoveShouldSetPanResponderCapture: (_, g) => sideways(g.dx, g.dy),
      onPanResponderGrant: () => setMoving(true),
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, Math.max(-slide.current - 24, base() + g.dx))),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (e, g) => {
        draggedAt.current = e.timeStamp;
        swallowClick();
        // past half the buttons (or a flick) opens; back past half closes
        const opening = isOpen.current ? !(g.dx > width / 2 || g.vx > 0.4) : g.dx < -width / 2 || g.vx < -0.4;
        if (opening === isOpen.current) {
          // No change of state, so no effect runs: settle here.
          Animated.spring(x, { toValue: opening ? -slide.current : 0, useNativeDriver: false, bounciness: 0 }).start(
            ({ finished }) => {
              if (finished) setMoving(false);
            },
          );
        } else change.current(opening);
      },
      onPanResponderTerminate: (e) => {
        draggedAt.current = e.timeStamp;
        Animated.spring(x, { toValue: base(), useNativeDriver: false, bounciness: 0 }).start();
      },
    });
  }, [width, x]);
  /* eslint-enable react-hooks/refs */

  const measureRow = (e: LayoutChangeEvent) => {
    const row = e.nativeEvent.layout.width;
    setRoom((now) => (now.row === row ? now : { ...now, row }));
  };
  const measureContent = (e: LayoutChangeEvent) => {
    const { x: left, width: wide } = e.nativeEvent.layout;
    setRoom((now) => (now.right === left + wide ? now : { ...now, right: left + wide }));
  };

  const shown = open || moving;
  return (
    <View style={styles.row} testID={testID} onLayout={measureRow}>
      {shown && (
        <View style={[styles.actions, { width }]}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              // A finger lifted on the button is the press (see liftedOn); the click a browser may
              // send after it is then the same press again, so it is let go.
              onPressOut={(e) => {
                if (!liftedOn(e)) return;
                fingerAt.current = e.timeStamp;
                change.current(false);
                action.onPress();
              }}
              onPress={(e) => {
                if (e.timeStamp - fingerAt.current < 1000) return;
                change.current(false);
                action.onPress();
              }}
              style={({ pressed }) => [
                styles.action,
                action.tone === 'danger' ? styles.danger : styles.quiet,
                pressed && styles.pressed,
              ]}
              testID={action.testID}
            >
              <Text style={styles.actionText}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {/* Only the content takes touches; beside it, they reach the buttons underneath. */}
      <Animated.View
        style={[styles.front, { transform: [{ translateX: x }] }]}
        pointerEvents="box-none"
        {...responder.panHandlers}
      >
        <Pressable
          accessibilityHint={hint}
          accessibilityActions={actions.map((a) => ({ name: a.label, label: a.label }))}
          onAccessibilityAction={(e) => actions.find((a) => a.label === e.nativeEvent.actionName)?.onPress()}
          onLongPress={() => change.current(true)}
          onPress={(e) => {
            if (open && e.timeStamp - draggedAt.current > 400) change.current(false);
          }}
          delayLongPress={350}
          onLayout={measureContent}
          style={{
            alignSelf: align === 'right' ? 'flex-end' : align === 'left' ? 'flex-start' : 'stretch',
            maxWidth: contentMaxWidth,
          }}
        >
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'relative', overflow: 'hidden', borderRadius: 12 },
  actions: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row' },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  danger: { backgroundColor: colors.jokerBox },
  quiet: { backgroundColor: colors.wood },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.75 },
  front: {
    // the browser scrolls up and down; sideways drags are the row's
    ...(Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as object) : null),
  },
});

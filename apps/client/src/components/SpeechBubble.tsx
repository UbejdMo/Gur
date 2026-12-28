import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import type { LayoutChangeEvent } from 'react-native';
import { BUBBLE_MS, isEmoji } from '@/online/tableChat';
import { colors, serif } from '@/theme';
import { BubbleMark, BubbleShape, artOf } from '@/cosmetics/designArt';

type Props = {
  text: string;
  /** Below the panel (for players along the top of the screen) rather than above it. */
  below?: boolean;
  /** The side of the panel it lines up with, so that it stays on the screen and has room for its
      words whatever the panel's width. Left out: over the panel, about as wide as it is. */
  align?: 'left' | 'middle' | 'right';
  /** The speaker's chat bubble from the shop; Classic when left out. */
  chat?: string | null;
};

/**
 * What a player just said, popping up over their place at the table for a few seconds.
 * Give it the line's id as its key: a new line shows a new bubble.
 */
export function SpeechBubble({ text, below, align, chat }: Props) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        align ? styles[align] : [styles.over, artOf(chat) && styles.overDesigned],
        below ? styles.below : styles.above,
      ]}
      testID="speech"
      accessibilityLiveRegion="polite"
    >
      {align ? (
        <View>
          <ChatBubble text={text} chat={chat} />
        </View>
      ) : (
        <ChatBubble text={text} chat={chat} />
      )}
    </View>
  );
}

/**
 * The bubble itself, in a chat design (Classic when left out): at a table, and in the shop. A
 * design's bubble is its board's: its shape (round or cut corners) and colours, its border, its
 * light, its glyph or its flag, and its tail.
 */
export function ChatBubble({ text, chat }: { text: string; chat?: string | null }) {
  const emoji = isEmoji(text);
  const art = artOf(chat);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  if (!art) {
    return (
      <View style={[styles.bubble, emoji && styles.bubbleEmoji]}>
        <Text style={[styles.text, emoji && styles.emoji]} numberOfLines={2}>
          {text}
        </Text>
      </View>
    );
  }
  const b = art.bubble;
  return (
    <View style={styles.designed} testID={`speech-${chat}`}>
      {box && <BubbleShape art={art} width={box.w} height={box.h} tail={TAIL} />}
      <View
        style={[
          styles.bubbleDesigned,
          emoji && styles.bubbleEmoji,
          b.corners === 'cut' && styles.bubbleCut,
          { boxShadow: b.glow ? `0px 0px 14px ${b.glow}, 0px 3px 8px rgba(0, 0, 0, 0.45)` : SHADOW },
        ]}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout;
          setBox((was) => (was && was.w === width && was.h === height ? was : { w: width, h: height }));
        }}
      >
        {!emoji && <BubbleMark art={art} size={18} at="lead" />}
        <Text
          style={[
            styles.text,
            emoji && styles.emoji,
            { color: b.text },
            b.italic && !emoji && styles.italic,
            art.id === 'infernoOnyx' && styles.onOrange,
          ]}
          numberOfLines={2}
        >
          {text}
        </Text>
        {!emoji && <BubbleMark art={art} size={16} at="end" />}
      </View>
    </View>
  );
}

/** How far a designed bubble's tail hangs below it. */
const TAIL = 7;
const SHADOW = '0px 3px 8px rgba(0, 0, 0, 0.4)';
/** The widest a bubble gets; longer words go on a second line. */
const WIDEST = 220;
/** The room for one lined up with a side of its panel: wider than a small panel, clear of the player beside it. */
const ALIGNED = 170;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 40, elevation: 40 },
  over: { left: -20, right: -20, alignItems: 'center' },
  // A designed bubble starts at the panel's left edge: 20 before it would be off the screen for your own.
  overDesigned: { left: 0 },
  left: { left: 0, width: ALIGNED, alignItems: 'flex-start' },
  middle: { left: -30, right: -30, alignItems: 'center' },
  right: { right: 0, width: ALIGNED, alignItems: 'flex-end' },
  above: { bottom: '100%', marginBottom: 6 },
  below: { top: '100%', marginTop: 6 },
  bubble: {
    maxWidth: WIDEST,
    backgroundColor: colors.tile,
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: colors.accent,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  bubbleEmoji: { paddingVertical: 2, paddingHorizontal: 8 },
  designed: { alignSelf: 'flex-start', paddingBottom: TAIL },
  bubbleDesigned: {
    maxWidth: WIDEST,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 14,
    zIndex: 1,
  },
  bubbleCut: { borderRadius: 6 },
  italic: { fontStyle: 'italic', fontFamily: serif },
  onOrange: { textShadowColor: 'rgba(90, 30, 0, 0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  text: { color: '#1B1B1B', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  emoji: { fontSize: 28, lineHeight: 34 },
});

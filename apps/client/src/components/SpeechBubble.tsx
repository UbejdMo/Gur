import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BUBBLE_MS, isEmoji } from '@/online/tableChat';
import { colors } from '@/theme';
import { BubbleIcon, artOf } from '@/cosmetics/designArt';

type Props = {
  text: string;
  /** Below the panel (for players along the top of the screen) rather than above it. */
  below?: boolean;
  /** The speaker's chat bubble from the shop; Classic when left out. */
  chat?: string | null;
};

/**
 * What a player just said, popping up over their place at the table for a few seconds.
 * Give it the line's id as its key: a new line shows a new bubble.
 */
export function SpeechBubble({ text, below, chat }: Props) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, below ? styles.below : styles.above]}
      testID="speech"
      accessibilityLiveRegion="polite"
    >
      <ChatBubble text={text} chat={chat} />
    </View>
  );
}

/**
 * The bubble itself, in a chat design (Classic when left out): at a table, and in the shop. A
 * design's bubble has its colours and border, a glow, a tail, and its emblems inside, after its
 * design board.
 */
export function ChatBubble({ text, chat }: { text: string; chat?: string | null }) {
  const emoji = isEmoji(text);
  const art = artOf(chat);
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
  const face = {
    backgroundColor: b.fill,
    backgroundImage: `linear-gradient(160deg, ${b.fill} 0%, ${b.fill2} 100%)`,
    borderColor: b.border,
  };
  return (
    <View style={styles.designed} testID={`speech-${chat}`}>
      <View
        style={[
          styles.bubble,
          styles.bubbleDesigned,
          emoji && styles.bubbleEmoji,
          face,
          { boxShadow: b.glow ? `0px 0px 14px ${b.glow}, 0px 3px 8px rgba(0, 0, 0, 0.45)` : undefined },
        ]}
      >
        {b.lead && !emoji && <BubbleIcon art={art} which={b.lead} size={18} />}
        <Text
          style={[styles.text, emoji && styles.emoji, { color: b.text }, b.italic && !emoji && styles.italic]}
          numberOfLines={2}
        >
          {text}
        </Text>
        {b.end && !emoji && <BubbleIcon art={art} which={b.end} size={16} />}
      </View>
      {/* the tail, under the bubble's start */}
      <View style={[face, styles.tail, { backgroundColor: b.fill2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: -20, right: -20, alignItems: 'center', zIndex: 40, elevation: 40 },
  above: { bottom: '100%', marginBottom: 6 },
  below: { top: '100%', marginTop: 6 },
  bubble: {
    maxWidth: 220,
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
  designed: { alignSelf: 'flex-start' },
  bubbleDesigned: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, paddingHorizontal: 12 },
  italic: { fontStyle: 'italic', fontFamily: 'Georgia, "Times New Roman", serif' },
  tail: {
    position: 'absolute',
    bottom: -5,
    left: 14,
    width: 11,
    height: 11,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    transform: [{ rotate: '45deg' }],
    backgroundImage: 'none',
  },
  text: { color: '#1B1B1B', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  emoji: { fontSize: 28, lineHeight: 34 },
});

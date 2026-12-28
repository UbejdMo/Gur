import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardId, SUITS, type CardId } from '@gur/pishpirik';
import { Card } from './Card';
import { brassButton, ink, leatherButton, material, serif } from './look';
import { useT } from '@/i18n';
import { useRulebookText, type SceneId, type Verdict } from './rulebookText';

/** "7H" → the 7 of hearts. Only for the pictures below. */
function card(code: string): CardId {
  const suit = SUITS.find((s) => s[0]!.toUpperCase() === code.slice(-1))!;
  const rank = { A: 1, J: 11, Q: 12, K: 13 }[code.slice(0, -1)] ?? Number(code.slice(0, -1));
  return cardId(suit, rank);
}

/** What lies on the table (bottom to top), the card played on it, and what happens. */
const SCENES: Record<SceneId, { pile: string[]; hidden?: number; play?: string; verdict?: Verdict }> = {
  start: { pile: ['9C'], hidden: 3 },
  same: { pile: ['3C', 'KD', '7H'], play: '7S', verdict: 'take' },
  jack: { pile: ['5C', '8D', 'KH'], play: 'JC', verdict: 'take' },
  onlyTop: { pile: ['7C', '2D'], play: '7S', verdict: 'stay' },
  emptyJack: { pile: [], play: 'JH', verdict: 'stay' },
  pishpirik: { pile: ['7H'], play: '7S', verdict: 'pishpirik' },
  jackPishpirik: { pile: ['JD'], play: 'JC', verdict: 'jackPishpirik' },
  jackOnLone: { pile: ['9S'], play: 'JH', verdict: 'ordinary' },
};

/**
 * Pishpirik's short rulebook (the box on its first screen): the goal, a round, when you can take,
 * pishpiriks, points, winning, the options and how to play well, with pictures drawn from the
 * game's own cards, so they look exactly like the table.
 */
export function PishpirikRulebook({ onBack, onGuided }: { onBack: () => void; onGuided?: () => void }) {
  const t = useT();
  const r = useRulebookText();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cardW = width < 420 ? 40 : 48;
  const s = r.sections;
  const scene = (id: SceneId) => <Scene key={id} id={id} cardW={cardW} />;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: 12 + insets.top,
          paddingBottom: 32 + insets.bottom,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
      ]}
      testID="rulebook"
    >
      <View style={styles.top}>
        <Pressable style={[styles.back, leatherButton]} onPress={onBack} accessibilityRole="button">
          <Text style={styles.backText}>‹ {r.back}</Text>
        </Pressable>
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {r.title}
      </Text>
      <Text style={styles.intro}>{r.intro}</Text>
      {onGuided && (
        <Pressable
          style={({ pressed }) => [styles.guided, brassButton, pressed && { opacity: 0.85 }]}
          onPress={onGuided}
          accessibilityRole="button"
        >
          <Text style={styles.guidedText}>{t.guided.replay}</Text>
        </Pressable>
      )}

      <Section {...s.goal} />
      <Section {...s.round}>{scene('start')}</Section>
      <Section {...s.take}>{(['same', 'jack', 'onlyTop', 'emptyJack'] as const).map(scene)}</Section>
      <Section {...s.pishpirik}>{(['pishpirik', 'jackPishpirik', 'jackOnLone'] as const).map(scene)}</Section>
      <Section {...s.points} lead>
        <View style={styles.points} accessibilityRole="list">
          {r.pointsTable.map((row, i) => (
            <View key={row.what} style={[styles.pointsRow, i === r.pointsTable.length - 1 && styles.pointsTotal]}>
              <Text style={[styles.pointsWhat, i === r.pointsTable.length - 1 && styles.strong]}>{row.what}</Text>
              <Text style={[styles.pointsValue, i === r.pointsTable.length - 1 && styles.strong]}>{row.points}</Text>
            </View>
          ))}
        </View>
      </Section>
      <Section {...s.end} />
      <Section {...s.options} />
      <Section {...s.tips} />
    </ScrollView>
  );
}

/**
 * One part of the rulebook. Its pictures come after the opening lines; with `lead`, they come
 * between the opening lines and the list (the points table belongs before its extras).
 */
function Section({
  title,
  body,
  bullets,
  children,
  lead,
}: {
  title: string;
  body?: string[];
  bullets?: string[];
  children?: React.ReactNode;
  lead?: boolean;
}) {
  const list = bullets && (
    <View style={styles.bullets} accessibilityRole="list">
      {bullets.map((b) => (
        <View key={b} style={styles.bullet}>
          <Text style={styles.dot}>◆</Text>
          <Text style={styles.text}>{b}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {body?.map((p) => (
        <Text key={p} style={styles.text}>
          {p}
        </Text>
      ))}
      {lead ? (
        <>
          {children}
          {list}
        </>
      ) : (
        <>
          {list}
          {children}
        </>
      )}
    </View>
  );
}

/** A small piece of felt: the cards on the table, the card played on it, and what happens. */
function Scene({ id, cardW }: { id: SceneId; cardW: number }) {
  const r = useRulebookText();
  const { pile, hidden = 0, play, verdict } = SCENES[id];
  const step = Math.round(cardW * 0.34);
  const cardH = Math.round(cardW * 1.4);
  const pileWidth = pile.length === 0 && hidden === 0 ? cardW : cardW + step * Math.max(0, pile.length - 1 + hidden);
  const good = verdict && verdict !== 'stay';
  return (
    <View style={styles.scene} accessible accessibilityLabel={r.scenes[id]} testID={`scene-${id}`}>
      <View style={styles.felt}>
        <View style={[styles.pile, { width: pileWidth, height: cardH + 6 }]}>
          {pile.length === 0 && hidden === 0 && <View style={[styles.empty, { width: cardW, height: cardH }]} />}
          {Array.from({ length: hidden }, (_, i) => (
            <Card key={`h${i}`} width={cardW} style={[styles.abs, { left: i * step, top: 3 }]} rotate={(i - 1) * 3} />
          ))}
          {pile.map((code, i) => (
            <Card
              key={code}
              id={card(code)}
              width={cardW}
              rotate={i === pile.length - 1 ? 0 : i % 2 ? 3 : -3}
              style={[styles.abs, { left: (hidden + i) * step, top: 3 }]}
            />
          ))}
        </View>
        {play && (
          <>
            <Text style={styles.arrow} aria-hidden>
              ←
            </Text>
            <Card id={card(play)} width={cardW} selected />
          </>
        )}
        {verdict && (
          <View style={[styles.verdict, good ? styles.verdictGood : styles.verdictNo]}>
            <Text style={[styles.verdictText, good ? styles.verdictTextGood : styles.verdictTextNo]}>
              {good ? '✓ ' : '✗ '}
              {r.verdicts[verdict]}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.caption}>{r.scenes[id]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: material.room, backgroundImage: material.roomLight },
  content: { gap: 18, width: '100%', maxWidth: 720, alignSelf: 'center' },
  top: { flexDirection: 'row' },
  back: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  backText: { color: ink.ivory, fontWeight: '700', fontSize: 15 },
  title: { color: ink.brassLight, fontFamily: serif, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  intro: { color: ink.ivoryMuted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: -8 },
  guided: { alignSelf: 'center', borderRadius: 14, paddingHorizontal: 18, paddingVertical: 9 },
  guidedText: { color: '#2A1A08', fontWeight: '800', fontSize: 14 },
  section: {
    backgroundImage: material.panel,
    backgroundColor: '#1E1712',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: material.plaqueEdge,
    padding: 16,
    gap: 10,
  },
  heading: { color: ink.brassLight, fontFamily: serif, fontSize: 21, fontWeight: '700' },
  text: { color: ink.ivory, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  bullets: { gap: 8 },
  bullet: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dot: { color: ink.brass, fontSize: 9, lineHeight: 22 },
  scene: { gap: 6 },
  felt: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: material.felt,
    backgroundImage: `${material.feltWeave}, ${material.feltLit}`,
    backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    borderWidth: 2,
    borderColor: '#5B331D',
  },
  pile: { position: 'relative' },
  abs: { position: 'absolute' },
  empty: {
    borderRadius: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    marginTop: 3,
  },
  arrow: { color: ink.brassLight, fontSize: 22, fontWeight: '800' },
  verdict: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 'auto' },
  verdictGood: { backgroundColor: 'rgba(243, 218, 156, 0.95)' },
  verdictNo: { backgroundColor: 'rgba(20, 14, 10, 0.85)', borderWidth: 1, borderColor: ink.ivoryFaint },
  verdictText: { fontWeight: '800', fontSize: 13 },
  verdictTextGood: { color: '#2A1E05' },
  verdictTextNo: { color: ink.ivory },
  caption: { color: ink.ivoryMuted, fontSize: 14, lineHeight: 20 },
  points: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(212, 174, 98, 0.3)', overflow: 'hidden' },
  pointsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(212, 174, 98, 0.15)',
  },
  pointsTotal: { backgroundColor: 'rgba(212, 174, 98, 0.12)', borderBottomWidth: 0 },
  pointsWhat: { color: ink.ivory, fontSize: 15, flexShrink: 1 },
  pointsValue: { color: ink.brassLight, fontSize: 15, fontWeight: '800', marginLeft: 12 },
  strong: { fontWeight: '800' },
});

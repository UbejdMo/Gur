import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRINTED_JOKER_IDS, tileId } from '@gur/engine';
import type { Color, TileId } from '@gur/engine';
import { Text } from '@/components/Text';
import { Tile } from './Tile';
import { brassButton, colors, leatherButton, leatherPanel, material, room, serif } from '@/theme';
import { useT } from '@/i18n';
import type { Strings } from '@/i18n';

type Text_ = Strings['rulebook'];
type SceneId = keyof Text_['scenes'];
type Verdict = keyof Text_['verdicts'];

const COLOR: Record<string, Color> = { R: 'red', Y: 'yellow', B: 'blue', K: 'black' };

/** "R7" → a red 7; "R7'" → its second copy; "PJ" → a printed joker. Only for the pictures. */
function tile(code: string): TileId {
  if (code === 'PJ') return PRINTED_JOKER_IDS[0]!;
  const copy = code.endsWith("'") ? 1 : 0;
  const plain = code.replace("'", '');
  return tileId(COLOR[plain[0]!]!, Number(plain.slice(1)), copy);
}

/** In every picture the indicator is a red 7, so the red 8s are the wild tiles. */
const WILD = new Set([tile('R8'), tile("R8'")]);

type Group = {
  tiles: string[];
  label?: keyof Pick<Text_, 'indicator' | 'jokerIs' | 'youThrew' | 'theRack' | 'fifteenth'>;
  bad?: boolean;
};
/** Groups of tiles side by side, as on the rack, and what they make. */
const SCENES: Record<SceneId, { groups: Group[]; verdict?: Verdict }> = {
  joker: {
    groups: [
      { tiles: ['R7'], label: 'indicator' },
      { tiles: ['R8', "R8'", 'PJ'], label: 'jokerIs' },
    ],
  },
  set: { groups: [{ tiles: ['R7', 'Y7', 'B7'] }], verdict: 'meld' },
  setTwin: { groups: [{ tiles: ['R7', "R7'", 'B7'], bad: true }], verdict: 'notMeld' },
  run: { groups: [{ tiles: ['B4', 'B5', 'B6', 'B7'] }], verdict: 'meld' },
  runMixed: { groups: [{ tiles: ['B4', 'Y5', 'B6'], bad: true }], verdict: 'notMeld' },
  wild: { groups: [{ tiles: ['K3', 'R8', 'K5'] }], verdict: 'meld' },
  aceHigh: { groups: [{ tiles: ['Y12', 'Y13', 'Y1'] }], verdict: 'option' },
  wrap: { groups: [{ tiles: ['Y13', 'Y1', 'Y2'], bad: true }], verdict: 'notMeld' },
  take: {
    groups: [
      { tiles: ['B6'], label: 'youThrew' },
      { tiles: ['B4', 'B5'], label: 'theRack' },
    ],
    verdict: 'take',
  },
  closeOk: {
    groups: [
      { tiles: ['R1', 'R2', 'R3'], label: 'theRack' },
      { tiles: ['B9', 'Y9', 'K9'] },
      { tiles: ['K10', 'K11', 'K12', 'K13'] },
      { tiles: ['Y4', 'Y5', 'Y6', 'Y7'] },
      { tiles: ['B2'], label: 'fifteenth' },
    ],
    verdict: 'close',
  },
  closeNo: {
    groups: [
      { tiles: ['R1', 'R2', 'R3'], label: 'theRack' },
      { tiles: ['B9', 'Y9', 'K9'] },
      { tiles: ['K10', 'K11', 'K12', 'K13'] },
      { tiles: ['Y4', 'Y5', 'B6', 'Y7'], bad: true },
      { tiles: ['B2'], label: 'fifteenth' },
    ],
    verdict: 'notYet',
  },
  pairs: {
    groups: [
      { tiles: ['R3', "R3'"] },
      { tiles: ['Y5', "Y5'"] },
      { tiles: ['B9', "B9'"] },
      { tiles: ['K1', "K1'"] },
      { tiles: ['R12', "R12'"] },
      { tiles: ['Y10', "Y10'"] },
      { tiles: ['B2', "B2'"] },
    ],
    verdict: 'close',
  },
};

/**
 * Gur's short rulebook (the box on its first screen): the goal, the tiles and the joker, melds,
 * a turn, closing, points, a match and how to play well, with pictures drawn from the game's own
 * tiles, so they look exactly like the rack. It follows the engine (`@gur/engine`).
 */
export function GurRulebook({ onBack, onGuided }: { onBack: () => void; onGuided?: () => void }) {
  const t = useT();
  const r = t.rulebook;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tileW = width < 420 ? 24 : 32;
  const scene = (id: SceneId) => <Scene key={id} id={id} tileW={tileW} />;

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
          style={({ pressed }) => [styles.guided, brassButton, pressed && styles.pressed]}
          onPress={onGuided}
          accessibilityRole="button"
        >
          <Text style={styles.guidedText}>{t.guided.replay}</Text>
        </Pressable>
      )}

      <Section {...r.goal} />
      <Section {...r.tiles}>{scene('joker')}</Section>
      <Section {...r.melds}>
        {(['set', 'setTwin', 'run', 'runMixed', 'wild', 'aceHigh', 'wrap'] as const).map(scene)}
      </Section>
      <Section {...r.turn}>{scene('take')}</Section>
      <Section {...r.close}>{(['closeOk', 'closeNo', 'pairs'] as const).map(scene)}</Section>
      <Section {...r.points} />
      <Section {...r.match} />
      <Section {...r.tips} />
    </ScrollView>
  );
}

function Section({
  title,
  body,
  bullets,
  children,
}: {
  title: string;
  body?: readonly string[];
  bullets?: readonly string[];
  children?: ReactNode;
}) {
  return (
    <View style={[styles.section, leatherPanel]}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {body?.map((p) => (
        <Text key={p} style={styles.text}>
          {p}
        </Text>
      ))}
      {bullets && (
        <View style={styles.bullets} accessibilityRole="list">
          {bullets.map((b) => (
            <View key={b} style={styles.bullet}>
              <Text style={styles.dot}>◆</Text>
              <Text style={styles.text}>{b}</Text>
            </View>
          ))}
        </View>
      )}
      {children}
    </View>
  );
}

/** A strip of felt with tiles laid out as on a rack, what they make, and a line about it. */
function Scene({ id, tileW }: { id: SceneId; tileW: number }) {
  const r = useT().rulebook;
  const { groups, verdict } = SCENES[id];
  const good = verdict === 'meld' || verdict === 'take' || verdict === 'close';
  return (
    <View style={styles.scene} accessible accessibilityLabel={r.scenes[id]} testID={`scene-${id}`}>
      <View style={styles.felt}>
        <View style={styles.groups}>
          {groups.map((g, i) => (
            <View key={i} style={styles.groupBox}>
              {g.label && <Text style={styles.groupLabel}>{r[g.label]}</Text>}
              <View style={[styles.group, g.bad && styles.groupBad]}>
                {g.tiles.map((code) => (
                  <Tile key={code} id={tile(code)} wild={WILD.has(tile(code))} width={tileW} />
                ))}
              </View>
            </View>
          ))}
        </View>
        {verdict && (
          <View
            style={[
              styles.verdict,
              good ? styles.verdictGood : verdict === 'option' ? styles.verdictMaybe : styles.verdictNo,
            ]}
          >
            <Text
              style={[
                styles.verdictText,
                good || verdict === 'option' ? styles.verdictTextDark : styles.verdictTextLight,
              ]}
            >
              {good ? '✓ ' : verdict === 'option' ? '' : '✗ '}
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
  screen: { flex: 1, ...room },
  content: { gap: 18, width: '100%', maxWidth: 720, alignSelf: 'center' },
  top: { flexDirection: 'row' },
  back: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  backText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  title: { color: colors.accentLight, fontFamily: serif, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  intro: { color: colors.textMuted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: -8 },
  guided: { alignSelf: 'center', borderRadius: 14, paddingHorizontal: 18, paddingVertical: 9 },
  guidedText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  pressed: { opacity: 0.85 },
  section: { borderRadius: 18, padding: 16, gap: 10 },
  heading: { color: colors.accentLight, fontFamily: serif, fontSize: 21, fontWeight: '700' },
  text: { color: colors.text, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  bullets: { gap: 8 },
  bullet: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dot: { color: colors.accent, fontSize: 9, lineHeight: 22 },
  scene: { gap: 6 },
  felt: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.felt,
    backgroundImage: material.feltLit,
    borderWidth: 2,
    borderColor: colors.wood,
  },
  groups: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8, flexShrink: 1 },
  groupBox: { gap: 3 },
  groupLabel: { color: colors.accentLight, fontSize: 11, fontWeight: '700' },
  group: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: 6, borderWidth: 1.5, borderColor: 'transparent' },
  groupBad: { borderColor: colors.danger, borderStyle: 'dashed' },
  verdict: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 'auto' },
  verdictGood: { backgroundColor: 'rgba(243, 218, 156, 0.95)' },
  verdictMaybe: { backgroundColor: 'rgba(243, 235, 221, 0.85)' },
  verdictNo: { backgroundColor: 'rgba(20, 14, 10, 0.85)', borderWidth: 1, borderColor: colors.panelEdge },
  verdictText: { fontWeight: '800', fontSize: 13 },
  verdictTextDark: { color: colors.cardText },
  verdictTextLight: { color: colors.text },
  caption: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
});

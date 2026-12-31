import { StyleSheet, View } from 'react-native';
import type { PlayerView } from '@gur/pishpirik';
import { Text } from '@/components/Text';
import { CARD_RATIO, Card, cardColors } from './Card';
import { Pop } from './Motion';
import type { PishpirikStrings } from './strings';

/**
 * A side's captured cards, as at a real table: a face-down pile that grows as it takes cards,
 * and under it, face up and crosswise, the card of every pishpirik it made (rule 10.6).
 */
export function CapturedPile({
  view,
  side,
  cardW,
  across = true,
  pt,
}: {
  view: PlayerView;
  side: number;
  /** Width of one card of the pile. */
  cardW: number;
  /** The cards of its pishpiriks lie across the pile; not where there is no height for them (the labels say how many). */
  across?: boolean;
  pt: PishpirikStrings;
}) {
  const s = view.sides[side]!;
  const cardH = Math.round(cardW * CARD_RATIO);
  const layers = s.captured === 0 ? 0 : Math.min(6, Math.ceil(s.captured / 5));
  const lift = Math.max(1, cardW * 0.05);
  const pishpiriks = across ? s.pishpirikCards : [];

  // A crosswise card is turned about its middle: it reaches cardH across and cardW up and down.
  // Its middle sits just right of the pile, so its big rank and suit show beside it; each next
  // pishpirik lies a bit lower, so every one stays readable.
  const crossCenterX = cardW * 1.2;
  const crossRight = crossCenterX + cardH / 2;
  const gap = pishpiriks.length > 1 ? Math.min(cardW * 0.78, (cardW * 1.8) / (pishpiriks.length - 1)) : 0;
  const width = pishpiriks.length > 0 ? crossRight : cardW + layers * lift;
  const top = layers * lift;
  // The (unturned) top of the i-th crosswise card, centred on the pile's middle.
  const crossTop = (i: number) => top + (i - (pishpiriks.length - 1) / 2) * gap;
  const lowest = pishpiriks.length > 0 ? crossTop(pishpiriks.length - 1) + (cardH + cardW) / 2 : 0;
  const highest = pishpiriks.length > 0 ? crossTop(0) + (cardH - cardW) / 2 : 0;
  const shift = Math.max(0, -highest);
  const height = Math.max(cardH + top, lowest) + shift;

  return (
    <View
      style={[styles.box, { width, height }]}
      accessibilityLabel={pt.captured(s.captured)}
      testID={`captured-pile-${side}`}
    >
      {pishpiriks.map((p, i) => (
        // Knocked down by rrëzimi (rule 12.5): turned face down where it lies, with a little jolt.
        <Pop
          key={`${p.card}${p.knocked ? '-down' : ''}`}
          from={p.knocked ? 1.25 : 2.2}
          style={{
            position: 'absolute',
            left: crossCenterX - cardW / 2,
            top: crossTop(i) + shift,
          }}
        >
          {p.knocked ? (
            <Card width={cardW} rotate={90 + (i % 2 ? -9 : 8)} style={styles.knocked} testID={`knocked-card-${side}`} />
          ) : (
            <Card
              id={p.card}
              width={cardW}
              rotate={90 + (i % 2 ? -4 : 3)}
              style={p.kind === 'jack' ? styles.jackGlow : styles.glow}
              testID={`pishpirik-card-${side}`}
            />
          )}
        </Pop>
      ))}
      {layers === 0 ? (
        <View
          style={[
            styles.empty,
            { width: cardW, height: cardH, borderRadius: Math.max(4, cardW * 0.09), top: top + shift },
          ]}
        />
      ) : (
        <Pop key={s.captured} from={1.22} style={{ position: 'absolute', left: 0, top: shift }}>
          {Array.from({ length: layers }, (_, i) => (
            <Card
              key={i}
              width={cardW}
              rotate={((i * 7) % 5) - 2}
              style={{ position: 'absolute', left: i * lift * 0.4, top: top - i * lift }}
            />
          ))}
        </Pop>
      )}
      <View style={[styles.count, { top: shift + top + cardH - 14, left: Math.max(0, cardW / 2 - 13) }]}>
        <Text style={styles.countText} testID={`captured-${side}`}>
          {s.captured}
        </Text>
      </View>
    </View>
  );
}

/** How many pishpiriks a side made, as small gold labels next to its pile. */
export function PishpirikChips({ view, side }: { view: PlayerView; side: number }) {
  const s = view.sides[side]!;
  if (s.pishpiriks === 0 && s.jackPishpiriks === 0) return null;
  return (
    <View style={styles.chips}>
      {s.pishpiriks > 0 && <Chip label="P" count={s.pishpiriks} testID={`pishpiriks-${side}`} />}
      {s.jackPishpiriks > 0 && <Chip label="J" count={s.jackPishpiriks} testID={`jack-pishpiriks-${side}`} />}
    </View>
  );
}

function Chip({ label, count, testID }: { label: string; count: number; testID?: string }) {
  return (
    <View style={styles.chip} testID={testID}>
      <Text style={styles.chipText}>
        {label}
        {count > 1 ? ` ×${count}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'relative' },
  knocked: { opacity: 0.85 },
  empty: {
    position: 'absolute',
    left: 0,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  count: {
    position: 'absolute',
    minWidth: 26,
    paddingHorizontal: 5,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(10, 18, 14, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  glow: { boxShadow: '0px 0px 0px 2px rgba(227, 179, 65, 0.85), 0px 2px 6px rgba(0, 0, 0, 0.4)' },
  jackGlow: { boxShadow: '0px 0px 0px 2px #FFF1C4, 0px 0px 10px rgba(255, 220, 120, 0.9)' },
  chips: { flexDirection: 'row', gap: 4, flexWrap: 'wrap', flexShrink: 1 },
  chip: {
    backgroundColor: cardColors.gold,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: cardColors.goldDeep,
  },
  chipText: { color: '#3A2A05', fontWeight: '900', fontSize: 11 },
});

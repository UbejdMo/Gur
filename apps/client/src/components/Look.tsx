import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import type { SeatLook } from '@gur/server/protocol';
import { Mark } from '@/cosmetics/CardBacks';
import { avatarImages, frameSkins, isAvatarId } from '@/cosmetics/skins';
import { isThemeId } from '@/cosmetics/themes';
import { useT } from '@/i18n';
import { colors, material, serif } from '@/theme';

/**
 * What players bring to a table, drawn the same everywhere: their picture (an avatar from the
 * shop, or their own), the frame round it, their title and #owner.
 */

/** The picture to show: an avatar from the shop wins over the player's own picture. */
export function pictureOf(
  avatar: string | null | undefined,
  url: string | null | undefined,
): ImageSourcePropType | null {
  if (isAvatarId(avatar)) return avatarImages[avatar];
  return url ? { uri: url } : null;
}

/**
 * A picture `size` points wide in its frame (a design's ring, its crest at the top). Without a
 * frame the picture is drawn as it always was. `radius` is the picture's own corner.
 */
export function Framed({
  frame,
  size,
  radius,
  children,
}: {
  frame: string | null | undefined;
  size: number;
  radius: number;
  children: ReactNode;
}) {
  const skin = isThemeId(frame) ? frameSkins[frame] : null;
  if (!skin) return <>{children}</>;
  const ring = Math.max(2, Math.round(size * 0.11));
  const crest = Math.max(12, Math.round(size * 0.4));
  return (
    <View style={{ width: size, height: size }} testID={`frame-${frame}`}>
      <View
        style={[
          styles.ring,
          {
            top: -ring,
            left: -ring,
            right: -ring,
            bottom: -ring,
            borderRadius: radius + ring,
            backgroundImage: skin.ring,
            borderColor: skin.edge,
            boxShadow: skin.glow ? `0px 0px ${Math.round(size * 0.22)}px ${skin.glow}` : undefined,
          },
        ]}
        pointerEvents="none"
      />
      <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }}>{children}</View>
      {skin.crest && (
        <View
          style={[styles.crest, { top: -ring - crest * 0.55, left: (size - crest) / 2, width: crest, height: crest }]}
          pointerEvents="none"
        >
          {skin.crest.mark === 'gem' ? (
            <Svg width={crest} height={crest} viewBox="-50 -50 100 100">
              <Polygon points="0,-46 34,0 0,46 -34,0" fill={skin.crest.color} stroke="#3A2A0E" strokeWidth={5} />
              <Polygon points="0,-46 34,0 0,-6" fill={skin.crest.accent} opacity={0.75} />
            </Svg>
          ) : (
            <View
              style={[
                styles.crestPlate,
                { borderRadius: crest / 2 },
                skin.crest.plate
                  ? { backgroundImage: 'none', backgroundColor: skin.crest.plate, borderColor: '#D9B45A' }
                  : null,
              ]}
            >
              <Mark mark={skin.crest.mark} size={crest * 0.74} color={skin.crest.color} accent={skin.crest.accent} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** A player's title in a game ("Pro") and #owner, small, under their name. Nothing for a beginner without a tag. */
export function TitleLine({ look, small }: { look: SeatLook | null | undefined; small?: boolean }) {
  const t = useT();
  if (!look) return null;
  const title = look.title && look.title !== 'beginner' ? t.titles.name(look.title) : null;
  if (!title && !look.owner) return null;
  return (
    <View style={styles.titleLine} testID="title-line">
      {look.owner && (
        <Text style={[styles.owner, small && styles.ownerSmall]} accessibilityLabel={t.titles.ownerLabel}>
          #owner
        </Text>
      )}
      {title && (
        <Text style={[styles.title, small && styles.titleSmall]} numberOfLines={1}>
          {title}
        </Text>
      )}
    </View>
  );
}

/** A picture with no frame logic: an avatar, a picture or the player's initial. */
export function Picture({
  avatar,
  url,
  name,
  size,
  radius,
  color = colors.selected,
}: {
  avatar?: string | null;
  url?: string | null;
  name: string;
  size: number;
  radius: number;
  color?: string;
}) {
  const source = pictureOf(avatar, url);
  if (source) {
    return (
      <Image
        source={source}
        style={{ width: size, height: size, borderRadius: radius }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[styles.blank, { width: size, height: size, borderRadius: radius, backgroundColor: color }]}>
      <Text style={[styles.initial, { fontSize: size * 0.44 }]}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 1 },
  crest: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  crestPlate: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: material.brass,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.5)',
  },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  title: { color: colors.accent, fontSize: 11, fontWeight: '800', fontFamily: serif, letterSpacing: 0.3 },
  titleSmall: { fontSize: 10 },
  owner: {
    color: '#1A1206',
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundImage: material.brass,
  },
  ownerSmall: { fontSize: 9, paddingHorizontal: 4 },
  blank: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.text, fontWeight: '800' },
});

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import type { SeatLook } from '@gur/server/protocol';
import { Text } from '@/components/Text';
import { FrameArt, artOf, frameRadius } from '@/cosmetics/designArt';
import { avatarImages, isAvatarId } from '@/cosmetics/skins';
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

/** Pictures that have come once: where they are shown again, they are there at once. */
const here = new Set<string>();

/**
 * A player's picture by its address once it has come, or null: while it is on its way (on a slow connection that
 * takes a while), when there is none, and when it does not load (one Google no longer serves, a blocked address).
 * Then their initial is shown, never an empty place. Give `onError` to the image.
 */
export function useLoadable(url: string | null | undefined): { url: string | null; onError: () => void } {
  const [arrived, setArrived] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    if (!url || here.has(url)) return;
    let wanted = true;
    void Promise.resolve(Image.prefetch(url)).then(
      () => {
        here.add(url);
        if (wanted) setArrived(url);
      },
      () => undefined, // the initial stays; the next place the player is shown in tries again
    );
    return () => {
      wanted = false;
    };
  }, [url]);
  const shown = url && url !== broken && (url === arrived || here.has(url)) ? url : null;
  return { url: shown, onError: () => setBroken(url ?? null) };
}

/**
 * A picture `size` points wide in its frame: the design's frame from its board, the picture in its
 * hole (round in a ring, softly square in a band), the frame reaching out round it (a crest on top,
 * a gem below). Without a frame the picture is drawn as it always was. `radius` is the picture's
 * own corner.
 */
export function Framed({
  frame,
  size,
  children,
}: {
  frame: string | null | undefined;
  size: number;
  /** The picture's own corner (unused inside a frame: the frame decides the shape). */
  radius?: number;
  children: ReactNode;
}) {
  const art = artOf(frame);
  if (!art) return <>{children}</>;
  const radius = frameRadius(art, size);
  return (
    <View style={{ width: size, height: size }} testID={`frame-${frame}`}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          boxShadow: art.frameGlow ? `0px 0px ${Math.round(size * 0.35)}px ${art.frameGlow}` : undefined,
        }}
      >
        {children}
      </View>
      <FrameArt art={art} size={size} />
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

/** The first letter of a name, whole: some alphabets' letters are two characters to JavaScript. */
export const firstLetter = (name: string): string => ([...name][0] ?? '').toUpperCase();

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
      <Text style={[styles.initial, { fontSize: size * 0.44 }]}>{firstLetter(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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

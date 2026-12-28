import { Image, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { colors } from '@/theme';
import { Framed, pictureOf, useLoadable } from './Look';

type Props = {
  name: string;
  url: string | null;
  size?: number;
  /** The colour behind the letter when there is no picture. */
  color?: string;
  testID?: string;
  /** An avatar from the shop, shown instead of the picture. */
  avatar?: string | null;
  /** A frame from the shop, round the picture. */
  frame?: string | null;
};

/**
 * A player's picture. Without one, or when it cannot be loaded (a picture Google no longer
 * serves, a blocked address), the first letter of their name instead.
 */
export function Avatar({ name, url, size = 40, color = colors.selected, testID, avatar, frame }: Props) {
  if (avatar || frame) {
    return (
      <Framed frame={frame} size={size} radius={size * 0.3}>
        <PlainAvatar name={name} url={url} size={size} color={color} testID={testID} avatar={avatar} />
      </Framed>
    );
  }
  return <PlainAvatar name={name} url={url} size={size} color={color} testID={testID} />;
}

function PlainAvatar({ name, url, size = 40, color = colors.selected, testID, avatar }: Props) {
  const picture = useLoadable(url);
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  const shopAvatar = pictureOf(avatar, null);
  if (shopAvatar) return <Image source={shopAvatar} style={box} testID={testID} accessibilityIgnoresInvertColors />;
  if (picture.url) {
    return (
      <Image
        source={{ uri: picture.url }}
        style={box}
        testID={testID}
        onError={picture.onError}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[box, styles.blank, { backgroundColor: color }]}>
      <Text style={[styles.initial, { fontSize: size * 0.44 }]}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  blank: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.text, fontWeight: '800' },
});

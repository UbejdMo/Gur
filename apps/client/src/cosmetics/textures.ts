import type { ImageSourcePropType } from 'react-native';

/**
 * The surfaces of the premium designs: marbles, obsidian and lava stone, drawn by
 * assets/textures/make-textures.py (run it to change them). Small JPEGs, stretched to cover.
 */
export type TextureId = 'kosovo' | 'eagle' | 'obsidian' | 'royal' | 'emerald' | 'inferno';

/* eslint-disable @typescript-eslint/no-require-imports -- images are bundled with require */
export const textures: Record<TextureId, ImageSourcePropType> = {
  kosovo: require('../../assets/textures/kosovo.jpg'),
  eagle: require('../../assets/textures/eagle.jpg'),
  obsidian: require('../../assets/textures/obsidian.jpg'),
  royal: require('../../assets/textures/royal.jpg'),
  emerald: require('../../assets/textures/emerald.jpg'),
  inferno: require('../../assets/textures/inferno.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

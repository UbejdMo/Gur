/**
 * The look of Pishpirik: a card room at night. A warm lamp over a walnut table with a brass
 * inlay and green baize, ivory text, serif titles. Only Pishpirik uses these; Gur keeps `theme.ts`.
 *
 * Gradients are CSS strings in `backgroundImage`, which React Native draws on phones too.
 */
import { Platform } from 'react-native';
import type { ViewStyle } from 'react-native';

/** A serif for titles and names, from the device: Georgia on Apple and the web, the system serif on Android. */
export const serif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
});

export const ink = {
  ivory: '#F3EBDD',
  ivoryMuted: 'rgba(243, 235, 221, 0.66)',
  ivoryFaint: 'rgba(243, 235, 221, 0.4)',
  brass: '#D4AE62',
  brassLight: '#F3DA9C',
  brassDeep: '#8E6B2B',
  ember: '#E8775A',
  danger: '#F08A7E',
} as const;

export const material = {
  /** The room around the table: near black, warmed by the lamp above. */
  room: '#0A0B0A',
  roomLight:
    'radial-gradient(ellipse at 50% 30%, rgba(255, 205, 140, 0.18) 0%, rgba(255, 180, 110, 0.07) 38%, rgba(0, 0, 0, 0) 70%)',
  /** Walnut for the rail, lit from above. */
  wood: 'linear-gradient(180deg, #7A4A2C 0%, #5B331D 22%, #43240F 60%, #2A160A 100%)',
  woodGrain:
    'linear-gradient(100deg, rgba(255, 220, 180, 0) 0%, rgba(255, 220, 180, 0.07) 18%, rgba(0, 0, 0, 0) 32%, rgba(255, 220, 180, 0.05) 55%, rgba(0, 0, 0, 0) 70%, rgba(255, 220, 180, 0.06) 88%, rgba(0, 0, 0, 0) 100%)',
  woodEdge: '#1C0E06',
  /** The baize, brightest under the lamp. */
  felt: '#145338',
  feltLit: 'radial-gradient(ellipse at 50% 42%, #2C8A5C 0%, #1F7149 30%, #15573A 60%, #0D3F29 88%, #0A3322 100%)',
  /** A fine weave, so the felt is cloth and not paint. */
  feltWeave:
    'radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.045) 0.6px, rgba(0, 0, 0, 0) 1px), radial-gradient(circle at 3px 2px, rgba(0, 0, 0, 0.07) 0.6px, rgba(0, 0, 0, 0) 1px)',
  /** Brass, polished. */
  brass: 'linear-gradient(180deg, #F6DFA2 0%, #D4AE62 40%, #A9823A 70%, #E2C27C 100%)',
  brassButton: 'linear-gradient(180deg, #F4D995 0%, #DDB566 45%, #B88C3E 100%)',
  /** The plaques that carry a player's name: dark leather, a brass edge. */
  plaque: 'linear-gradient(180deg, rgba(44, 34, 26, 0.96) 0%, rgba(24, 18, 13, 0.96) 100%)',
  plaqueEdge: 'rgba(212, 174, 98, 0.55)',
  panel: 'linear-gradient(180deg, #2A211A 0%, #18120D 100%)',
} as const;

/** How far the table leans away from you, by screen. */
export function tableTilt(landscape: boolean, short: boolean): number {
  if (short) return 12;
  return landscape ? 20 : 14;
}

export const shadow = {
  /** Something lying on the felt. */
  onFelt: '0px 1px 1px rgba(0, 0, 0, 0.35), 0px 4px 8px rgba(0, 0, 0, 0.3)',
  /** Something held above the table. */
  lifted: '0px 10px 24px rgba(0, 0, 0, 0.5), 0px 2px 4px rgba(0, 0, 0, 0.35)',
  plaque: '0px 8px 20px rgba(0, 0, 0, 0.5), inset 0px 1px 0px rgba(255, 240, 210, 0.08)',
} as const;

/** A brass button, raised. */
export const brassButton: ViewStyle = {
  backgroundImage: material.brassButton,
  backgroundColor: ink.brass,
  borderWidth: 1,
  borderColor: '#7A5A22',
  boxShadow: '0px 3px 0px #6E501C, 0px 8px 16px rgba(0, 0, 0, 0.45), inset 0px 1px 0px rgba(255, 248, 220, 0.7)',
};

/** A quiet button: dark leather with a brass hairline. */
export const leatherButton: ViewStyle = {
  backgroundImage: material.panel,
  backgroundColor: '#1E1813',
  borderWidth: 1,
  borderColor: material.plaqueEdge,
  boxShadow: '0px 3px 0px #0B0806, 0px 8px 16px rgba(0, 0, 0, 0.4)',
};

/** A seat's colour as a medallion gradient, from its plain colour. */
export function medallion(color: string): string {
  return `radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0) 45%), linear-gradient(160deg, ${color} 0%, ${color} 55%, rgba(0, 0, 0, 0.35) 100%)`;
}

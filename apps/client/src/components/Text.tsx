import { createContext, use } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { Platform, StyleSheet, Text as PlainText, TextInput as PlainTextInput } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

/**
 * Every word in the app is one of these, never React Native's own `Text` (ESLint sees to it).
 *
 * A phone can be set to larger text, an iPhone's up to three times as large, and React Native makes
 * every word that much bigger. The words here follow the phone, but only as far as the screens have
 * room for (e2e/whole.spec.ts tries it): beyond that a button's word would run out of its button.
 * In a browser on an iPhone they follow it as well, which a web page does not do by itself.
 *
 * `textMax` is for words in general; a `TextLimit` sets another for everything in it: `tableTextMax`
 * for the words round the tiles and cards, whose room it is, and `readingMax` for pages of text, which
 * only get longer. What is drawn on a tile or a card keeps its size (`allowFontScaling={false}`), and so
 * does what is big already (`BIG`): a title four times as high as its text needs no help.
 */
export const textMax = 1.3;
export const tableTextMax = 1.2;
export const readingMax = 2;
const BIG = 28;

const Limit = createContext(textMax);

export function TextLimit({ max, children }: { max: number; children: ReactNode }) {
  return <Limit value={max}>{children}</Limit>;
}

/** How much larger than usual this device wants its text, in a browser; 1 where nobody can tell. (React Native knows by itself.) */
const inBrowser = Platform.OS === 'web' ? browserTextSize() : 1;

function browserTextSize(): number {
  // The browser tests ask for larger text themselves.
  const asked = (globalThis as { __GUR_TEXT__?: unknown }).__GUR_TEXT__;
  if (typeof asked === 'number') return asked;
  // On an iPhone this font is as large as its owner has set text to be: 17 as it comes.
  if (typeof document === 'undefined' || !globalThis.CSS?.supports('font', '-apple-system-body')) return 1;
  const probe = document.createElement('span');
  probe.style.font = '-apple-system-body';
  document.body.append(probe);
  const size = parseFloat(getComputedStyle(probe).fontSize);
  probe.remove();
  return Math.max(1, size / 17 || 1);
}

function larger(style: StyleProp<TextStyle>, max: number): StyleProp<TextStyle> {
  const by = Math.min(inBrowser, max);
  if (by === 1) return style;
  const { fontSize = 14, lineHeight, ...rest } = StyleSheet.flatten(style) ?? {};
  return { ...rest, fontSize: fontSize * by, ...(lineHeight === undefined ? {} : { lineHeight: lineHeight * by }) };
}

/** The limit of the text a word stands in: it goes by that one's, or a bold word in a page of text would stay small. */
const InText = createContext<number | null>(null);

type TextProps = ComponentProps<typeof PlainText>;

export function Text({ maxFontSizeMultiplier, allowFontScaling = true, style, children, ...props }: TextProps) {
  const outer = use(InText);
  const limit = use(Limit);
  const { fontSize } = StyleSheet.flatten(style) ?? {};
  const own = fontSize !== undefined && fontSize >= BIG ? 1 : maxFontSizeMultiplier;
  const max = allowFontScaling ? (own ?? outer ?? limit) : 1;
  // A word in a text has the size of that text unless it says otherwise, and that one is larger already.
  const sized = outer !== null && fontSize === undefined ? style : larger(style, max);
  return (
    <PlainText
      {...props}
      style={sized}
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={own ?? (outer === null ? limit : undefined)}
    >
      {typeof children === 'string' || typeof children === 'number' ? (
        children
      ) : (
        <InText value={max}>{children}</InText>
      )}
    </PlainText>
  );
}

export function TextInput({ maxFontSizeMultiplier, style, ...props }: ComponentProps<typeof PlainTextInput>) {
  const limit = use(Limit);
  const max = maxFontSizeMultiplier ?? limit;
  return <PlainTextInput {...props} style={larger(style, max)} maxFontSizeMultiplier={max} />;
}

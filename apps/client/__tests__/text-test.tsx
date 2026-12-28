import { render, screen } from '@testing-library/react-native';
import { Text, TextInput, TextLimit, readingMax, tableTextMax, textMax } from '@/components/Text';

// A phone set to larger text: how far each word follows it. (In a browser: e2e/whole.spec.ts.)

const limit = (id: string) => screen.getByTestId(id).props.maxFontSizeMultiplier as number | undefined;

it('every word follows the phone, up to where the screens have room; what is drawn and what is big stay', async () => {
  await render(
    <>
      <Text testID="word">Play</Text>
      <Text testID="own" maxFontSizeMultiplier={1.1}>
        Play
      </Text>
      <Text testID="drawn" allowFontScaling={false}>
        10
      </Text>
      <Text testID="title" style={{ fontSize: 34 }}>
        Shop
      </Text>
      <TextInput testID="field" />
    </>,
  );
  expect(limit('word')).toBe(textMax);
  expect(limit('own')).toBe(1.1);
  expect(screen.getByTestId('drawn')).toHaveProp('allowFontScaling', false);
  expect(limit('title')).toBe(1);
  expect(limit('field')).toBe(textMax);
});

it('a page of text, or a table, sets its own limit for everything in it; a word in a text goes by that text', async () => {
  await render(
    <TextLimit max={readingMax}>
      <Text testID="page">
        Goal: <Text testID="bold">fewest points</Text>
      </Text>
      <TextLimit max={tableTextMax}>
        <Text testID="table">Your turn</Text>
      </TextLimit>
    </TextLimit>,
  );
  expect(limit('page')).toBe(readingMax);
  expect(limit('bold')).toBeUndefined(); // the phone takes the outer one's
  expect(limit('table')).toBe(tableTextMax);
});

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import type * as AskBeforeBack from '@/hooks/askBeforeBack';

const { useAskBeforeBack } = jest.requireActual<typeof AskBeforeBack>('@/hooks/askBeforeBack');

/** A table that asks before a way back leaves it, while its game is on. */
function Table() {
  const [playing, setPlaying] = useState(true);
  const [asking, setAsking] = useState(false);
  useAskBeforeBack(playing, () => setAsking((now) => !now));
  return (
    <>
      <Text>The table</Text>
      {asking && <Text>Leave this game?</Text>}
      <Pressable accessibilityRole="button" onPress={() => setPlaying(false)}>
        <Text>End the game</Text>
      </Pressable>
    </>
  );
}

const app = {
  index: () => <Text>The first screen</Text>,
  table: Table,
  lobby: () => <Text>A friend&apos;s lobby</Text>,
};

async function atTheTable() {
  await renderRouter(app);
  await act(async () => router.push('/table'));
  await screen.findByText('The table');
}

describe('going back at a table', () => {
  it('asks instead of leaving, and going back again takes the question away', async () => {
    await atTheTable();
    await act(async () => router.back());
    expect(await screen.findByText('Leave this game?')).toBeTruthy();
    expect(screen.getByText('The table')).toBeTruthy();
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByText('Leave this game?')).toBeNull());
    expect(screen.getByText('The table')).toBeTruthy();
  });

  it("goes without a question where the app itself goes: Leave, or a friend's lobby in the table's place", async () => {
    await atTheTable();
    await act(async () => router.replace('/lobby'));
    expect(await screen.findByText("A friend's lobby")).toBeTruthy();
    expect(screen.queryByText('The table')).toBeNull();
  });

  it('just goes back once the game is over', async () => {
    await atTheTable();
    await fireEvent.press(screen.getByRole('button', { name: 'End the game' }));
    await act(async () => router.back());
    expect(await screen.findByText('The first screen')).toBeTruthy();
    expect(screen.queryByText('Leave this game?')).toBeNull();
  });
});

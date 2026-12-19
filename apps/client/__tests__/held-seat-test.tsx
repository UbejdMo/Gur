import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useHeldSeat } from '@/online/heldSeat';

/** A stand-in for either game's connection: a seat saved or not, and what the server says of it. */
function seat(saved: boolean, answer: 'held' | 'gone' | 'unknown') {
  let tell: (seat: 'held' | 'gone' | 'unknown') => void = () => {};
  const peekSaved = jest.fn(() => new Promise<'held' | 'gone' | 'unknown'>((resolve) => (tell = resolve)));
  return { hasSavedSession: () => saved, peekSaved, answer: () => act(async () => tell(answer)) };
}

function Offer({ connection }: { connection: Parameters<typeof useHeldSeat>[0] }) {
  return <Text testID="offer">{useHeldSeat(connection) ? 'Go back to your game' : 'nothing'}</Text>;
}

describe('the way back to a seat from an earlier visit', () => {
  it('is offered at once while the server is asked, and stays while it holds the seat', async () => {
    const held = seat(true, 'held');
    const view = await render(<Offer connection={held} />);
    expect(view.getByTestId('offer')).toHaveTextContent('Go back to your game');
    expect(held.peekSaved).toHaveBeenCalledTimes(1);
    await held.answer();
    expect(view.getByTestId('offer')).toHaveTextContent('Go back to your game');
  });

  it('goes once the seat has gone or its game is over', async () => {
    const gone = seat(true, 'gone');
    const view = await render(<Offer connection={gone} />);
    await gone.answer();
    expect(view.getByTestId('offer')).toHaveTextContent('nothing');
  });

  it('stays when the server does not answer, and asks nothing when no seat was saved', async () => {
    const quiet = seat(true, 'unknown');
    const view = await render(<Offer connection={quiet} />);
    await quiet.answer();
    expect(view.getByTestId('offer')).toHaveTextContent('Go back to your game');

    const none = seat(false, 'held');
    const empty = await render(<Offer connection={none} />);
    expect(empty.getByTestId('offer')).toHaveTextContent('nothing');
    expect(none.peekSaved).not.toHaveBeenCalled();
  });
});

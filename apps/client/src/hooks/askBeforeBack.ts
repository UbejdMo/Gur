import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

/** What a way back asks the navigator for: Android's Back, and a browser's (which puts back an earlier page). */
const WAYS_BACK = new Set(['GO_BACK', 'POP', 'POP_TO', 'POP_TO_TOP', 'RESET']);

/**
 * At a table: while `on`, going back does not simply leave the game. `ask` is called instead, which shows
 * the same question as the table's own X.
 *
 * Going back is more than a button: on Android it is also a finger coming in from either edge of the screen,
 * and in an iPhone's browser from the left edge, which is just what dragging a tile from the end of the rack
 * looks like. (In the iPhone app nothing goes back: `gestureEnabled` is off for every screen.) On the web the
 * browser also asks before the page is closed or loaded again.
 *
 * What the app itself opens in the table's place (Leave, a friend's invitation) goes there without a question.
 */
export function useAskBeforeBack(on: boolean, ask: () => void) {
  const [going, setGoing] = useState(false);
  usePreventRemove(on && !going, ({ data, repeat }) => {
    if (WAYS_BACK.has(data.action.type)) {
      ask();
      return;
    }
    setGoing(true);
    repeat();
  });
}

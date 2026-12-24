import { useEffect, useEffectEvent } from 'react';

/** Either game's line to the server, as far as leaving a table goes. */
type Line = {
  get(): { lobby: unknown };
  leave(): Promise<void>;
  stopResuming(): void;
};

/**
 * For the screen of a table on the server, in Gur or Pishpirik: gone from it by going back (Android's button, a
 * browser's Back) and not with its Leave button, the seat is given up just the same. Kept, it stayed taken by
 * somebody who was not there: a player who went back while finding players was sat down with the next stranger,
 * who then waited out the clock on every turn.
 *
 * In the middle of a match (`matchOn`) the seat stays theirs, to go back to; there going back asks first anyway
 * (`useAskBeforeBack`). Closing the app or loading the page again is not leaving: the server keeps the seat for
 * a while, as ever. Nothing is ever opened on top of a table's screen, so when the screen goes, the player went.
 */
export function useSeatGivenUp(line: Line, matchOn: boolean) {
  const gone = useEffectEvent(() => {
    line.stopResuming();
    if (!matchOn && line.get().lobby) void line.leave();
  });
  useEffect(() => () => gone(), []);
}

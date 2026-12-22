import { router } from 'expo-router';
import { Coach } from '@/components/Coach';
import { GameTable } from '@/components/GameTable';
import { ResultsOverlay } from '@/components/ResultsOverlay';
import { loadBotSettings, playAddress } from '@/game/botSettings';
import { GUIDED } from '@/game/guided';
import type { GuidedStep } from '@/game/guided';
import { useGuidedGur } from '@/game/useGuidedGur';
import { guidedDone } from '@/hooks/guided';
import { tileName, useT } from '@/i18n';

/** The coach's steps, in order (the end has the results instead). */
const STEPS: readonly GuidedStep[] = ['welcome', 'groups', 'joker', 'discard', 'bot', 'draw', 'arrange', 'close'];

/**
 * Gur's guided first game (`/gur-learn`): one round against one bot, with a coach at the top of
 * the table saying what to do (`useGuidedGur`). Offered on Gur's first screen the first time, and
 * from the rulebook; Skip, or leaving the table, ends it at any time.
 */
export default function GurLearn() {
  const t = useT();
  const g = useGuidedGur();
  const name = (id: number) => tileName(id, t);
  const words = t.guided.gur;

  const leave = () => {
    guidedDone('gur');
    router.replace('/gur');
  };
  const playBots = () => {
    guidedDone('gur');
    router.replace(playAddress(loadBotSettings()));
  };

  const text: Record<Exclude<GuidedStep, 'done'>, string> = {
    welcome: words.welcome,
    groups: words.groups,
    joker: words.joker(name(GUIDED.indicator), name(GUIDED.joker)),
    discard: words.discard(name(GUIDED.blueOne), name(GUIDED.blackTwo)),
    bot: words.bot,
    draw: words.draw,
    arrange: words.arrange(name(GUIDED.blueEight), name(GUIDED.blueSix), name(GUIDED.blueSeven)),
    close: words.close(name(g.loose)),
  };
  const notes = {
    keep: words.keep,
    middle: words.middle,
    arrangeFirst: words.arrangeFirst(name(GUIDED.blueEight)),
    closeWith: words.closeWith(name(g.loose)),
    putOnMiddle: words.putOnMiddle(name(g.loose)),
    middleCloses: words.middleCloses,
    wait: words.wait,
  };
  const intro = g.step === 'welcome' || g.step === 'groups' || g.step === 'joker';

  return (
    <GameTable
      table={g.table}
      onLeave={leave}
      leaveNote={t.table.botsLeaveNote}
      coached={g.step !== 'done'}
      overlay={
        g.step === 'done' ? (
          <ResultsOverlay
            view={g.table.view}
            names={g.table.names}
            looks={g.table.looks}
            note={words.done}
            primary={{ label: t.guided.finish, onPress: leave }}
            menuLabel={t.home.bots}
            onMenu={playBots}
          />
        ) : (
          <Coach
            step={STEPS.indexOf(g.step) + 1}
            total={STEPS.length}
            text={text[g.step]}
            note={g.note ? notes[g.note] : null}
            onNext={intro ? g.next : undefined}
            onSkip={leave}
            kept
          />
        )
      }
    />
  );
}

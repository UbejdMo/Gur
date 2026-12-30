import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { PlayerView } from '@gur/engine';
import type { LobbyState } from '@gur/server/protocol';
import { Text } from '@/components/Text';
import { LobbyRoom } from '@/components/LobbyRoom';
import { OnlineTable } from '@/components/OnlineTable';
import { online } from '@/online/connection';
import { useSeatGivenUp } from '@/online/goneFromTable';
import { useOnline } from '@/online/useOnline';
import { useBusy } from '@/hooks/useBusy';
import { useWaiting } from '@/online/waiting';
import { colors, leatherButton, room } from '@/theme';
import { useT } from '@/i18n';

/**
 * Your lobby: the waiting room until the host starts (or a public table starts by itself), then
 * the table. Opened without a lobby (a reloaded page, say) it goes back into the one you were
 * in, if it still exists; otherwise to the first screen.
 */
export default function LobbyScreen() {
  const t = useT();
  const { lobby, status, clockOffset, chat } = useOnline();
  const missing = lobby === null;
  // A sleeping server takes a minute or two to say whether the seat is still there: there is a way back meanwhile.
  const waiting = useWaiting(missing);
  const { run } = useBusy();
  // In the middle of a match (not over, nor ended because the other player went).
  const playing = Boolean(lobby?.game) && lobby?.game?.status !== 'matchOver' && !lobby?.opponentLeft?.ended;
  useSeatGivenUp(online, playing);

  // Pressed Leave: on the way out, this screen must not take back the seat that was just let go of.
  const leaving = useRef(false);
  useEffect(() => {
    if (!missing || leaving.current) return;
    let gone = false;
    void online.resume().then((back) => {
      if (!back && !gone) router.replace('/gur');
    });
    return () => {
      gone = true;
    };
  }, [missing]);

  // In the middle of a match the seat waits for a while, and Gur's first screen offers the way back to it.
  const leave = () => {
    leaving.current = true;
    void (playing ? online.stepAway() : online.leave());
    router.replace('/gur');
  };

  // A public table: after its round, a new table with the same 12-13-1 choice.
  const playAgain = () =>
    run('again', async () => {
      if (!lobby) return;
      const me = lobby.members[lobby.you]!;
      // A guest plays under the name they typed (their seat may say "Ana 2"); the server knows a signed-in player.
      const answer = await online.find(online.savedName() || me.name, lobby.settings.aceHigh, lobby.settings.rounds);
      if (!answer.ok) leave();
    });

  if (!lobby) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{t.lobby.gettingBack}</Text>
        {waiting && <Text style={styles.hint}>{waiting}</Text>}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            online.stopResuming();
            router.replace('/gur');
          }}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Text style={styles.backText}>{t.common.back}</Text>
        </Pressable>
      </View>
    );
  }
  if (lobby.game) {
    return (
      <OnlineTable
        lobby={lobby as LobbyState & { game: PlayerView }}
        connection={online}
        clockOffset={clockOffset}
        status={status}
        onLeave={leave}
        chat={chat}
        onPlayAgain={lobby.kind === 'public' ? () => void playAgain() : undefined}
      />
    );
  }
  return (
    <LobbyRoom
      lobby={lobby}
      onSettings={(c) => online.settings(c)}
      onStart={() => online.start()}
      onLeave={leave}
      onInvite={(userId) => online.invite(userId)}
      chat={chat}
      onSay={(text) => online.say(text)}
      onReport={(chatId, why, note, alsoBlock) => online.report(chatId, why, note, alsoBlock)}
      clockOffset={clockOffset}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, ...room },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 340 },
  back: { ...leatherButton, paddingVertical: 11, paddingHorizontal: 26, borderRadius: 22 },
  backText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  text: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
});

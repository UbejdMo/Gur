import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextLimit } from '@/components/Text';
import { friends, useAccount, useFriends, useMessages, useShop } from '@/account';
import { Avatar } from './Avatar';
import { FriendsPanel } from './FriendsPanel';
import { FullscreenButton } from './FullscreenButton';
import { LanguageSwitch } from './LanguageSwitch';
import { GuestPanel } from './GuestPanel';
import { ChatIcon, FriendsIcon, PersonIcon } from './icons';
import { MessagesPanel } from './MessagesPanel';
import type { Other } from './MessagesPanel';
import { Popover } from './Popover';
import { ProfilePanel } from './ProfilePanel';
import { brassButton, colors, leatherButton } from '@/theme';
import { CoinsButton } from './Coins';
import { firstLetter } from './Look';
import { useT } from '@/i18n';
import { signInAnswer } from '@/account/returnAddress';
import { useSignIn } from '@/account/useSignIn';
import { useGuestName } from '@/online/guestName';
import { useNoConnection } from '@/online/reach';

type Open = 'profile' | 'friends' | 'messages' | 'guest' | null;

/**
 * The bar at the top of the first screens. On the left, the way back to the games (on a game's own
 * first screen), full screen (where the browser can) and the language.
 * On the right: signed out, "Sign in with Google" and the guest's own button (the name they play
 * under); signed in, messages, friends (with the number of requests waiting) and your picture, each
 * opening its panel. Under it, a line when there is no connection.
 *
 * `titleBeside`, on a low screen: the title that comes next stands between the buttons, at the height of
 * the bar, rather than below it. When the bar has something to say, the title makes room for that.
 */
export function TopBar({
  onBack,
  backText,
  backLabel,
  titleBeside = false,
}: {
  onBack?: () => void;
  /** What the way back says and is called, when it goes somewhere else than the games (default "‹ Gurik"). */
  backText?: string;
  backLabel?: string;
  titleBeside?: boolean;
} = {}) {
  const t = useT();
  const { available, status, profile } = useAccount();
  const asking = useFriends().people.filter((p) => p.state === 'incoming').length;
  const { unread } = useMessages();
  const mine = useShop();
  /** The conversation the messages panel opens on, when it was opened from a friend. */
  const [chatWith, setChatWith] = useState<Other | null>(null);
  const [chosen, setOpen] = useState<Open>(null);
  // Signed out (or the account deleted) from inside a panel: the panel has nothing left to show.
  const open = (chosen === 'guest') === !profile ? chosen : null;
  // An ordinary phone, upright: the buttons at the right a little smaller and closer, clear of those at the left.
  const { width } = useWindowDimensions();
  const narrow = width < 400;
  // The narrowest there is (320 points: an iPhone whose display is zoomed) has just room for them all.
  const narrowest = width < 360;
  const icon = [styles.icon, narrow && styles.iconNarrow, narrowest && styles.iconNarrowest];
  // Beside the way back the whole "Sign in with Google" has no room on a phone (it ran off the screen).
  const crowded = width < (onBack ? (backText ? 500 : 460) : 360);
  const guest = useGuestName();
  const lost = useNoConnection();
  const signingIn = useSignIn();
  const [deleted, setDeleted] = useState(false);

  // Coming back from Google, the address carries a one-time code, or what went wrong there. Once it
  // has been read it is of no use, and the router would otherwise keep showing it.
  const settled = available && status !== 'starting';
  const [answer, setAnswer] = useState(signInAnswer);
  if (profile && answer) setAnswer(null); // it worked: signing out later is nothing that went wrong
  useEffect(() => {
    if (!settled || Platform.OS !== 'web' || !signInAnswer()) return;
    // ('#' is the router's name for what comes after it: errors are written there as well.)
    const nothing = { code: undefined, error: undefined, error_code: undefined, error_description: undefined };
    router.setParams({ ...nothing, '#': undefined });
  }, [settled]);
  // Back with a code, or an error, and still not signed in: it did not work. (To cancel is no error.)
  const failed = settled && !profile && (answer === 'code' || answer === 'failed') && !signingIn.busy;

  const notice = signingIn.problem
    ? { text: signingIn.problem, error: true, id: 'account-error' }
    : failed
      ? { text: t.profile.signInFailed, error: true, id: 'account-error' }
      : deleted && !profile
        ? { text: t.topBar.deleted, error: false, id: 'account-deleted' }
        : null;

  return (
    <View style={[styles.wrap, titleBeside && !lost && !notice && styles.titleBeside]}>
      {/* One line across a phone is all it has: its few words grow with a phone's larger text only where they fit. */}
      <TextLimit max={narrow ? 1 : 1.15}>
        <View style={styles.bar} testID="top-bar">
          <View style={[styles.left, narrowest && styles.leftNarrowest]}>
            {onBack && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={backLabel ?? t.chooser.backLabel}
                onPress={onBack}
                style={({ pressed }) => [styles.back, pressed && styles.pressed]}
                testID="back-to-games"
              >
                <Text style={styles.backText}>‹ {backText ?? t.chooser.back}</Text>
              </Pressable>
            )}
            <FullscreenButton compact />
            <LanguageSwitch />
          </View>
          <View style={[styles.right, narrow && styles.rightNarrow]}>
            {settled && profile && (
              <>
                <CoinsButton crowded={Boolean(onBack)} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={unread ? t.topBar.messagesUnread(unread) : t.topBar.messages}
                  onPress={() => {
                    setChatWith(null);
                    setOpen('messages');
                  }}
                  style={({ pressed }) => [icon, pressed && styles.pressed]}
                >
                  <ChatIcon size={22} />
                  {unread > 0 && (
                    <View style={styles.badge} testID="unread-badge">
                      <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
                    </View>
                  )}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={asking ? t.topBar.friendsAsking(asking) : t.topBar.friends}
                  onPress={() => {
                    setOpen('friends');
                    // Look for news at once: a request or an answer may have come since the last check.
                    void friends.refresh();
                  }}
                  style={({ pressed }) => [icon, pressed && styles.pressed]}
                >
                  <FriendsIcon size={22} />
                  {asking > 0 && (
                    <View style={styles.badge} testID="requests-badge">
                      <Text style={styles.badgeText}>{asking}</Text>
                    </View>
                  )}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.topBar.profileButton}
                  onPress={() => setOpen('profile')}
                  style={({ pressed }) => [styles.me, pressed && styles.pressed]}
                >
                  <Avatar
                    name={profile.username}
                    url={profile.avatarUrl}
                    size={narrowest ? 32 : narrow ? 36 : 40}
                    testID="profile-picture"
                    avatar={mine.loadout.avatar}
                    frame={mine.loadout.frame}
                  />
                </Pressable>
              </>
            )}
            {settled && !profile && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.topBar.signIn}
                accessibilityState={{ busy: signingIn.busy }}
                onPress={() => {
                  setOpen(null);
                  setDeleted(false);
                  void signingIn.signIn();
                }}
                style={({ pressed }) => [styles.signIn, signingIn.busy && styles.dim, pressed && styles.pressed]}
              >
                <Text style={styles.signInText}>{crowded ? t.topBar.signInShort : t.topBar.signIn}</Text>
              </Pressable>
            )}
            {/* A guest has a name too. */}
            {(settled || !available) && !profile && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.guest.button(guest)}
                onPress={() => setOpen('guest')}
                style={({ pressed }) => [icon, pressed && styles.pressed]}
                testID="guest"
              >
                {guest ? <Text style={styles.initial}>{firstLetter(guest)}</Text> : <PersonIcon size={22} />}
              </Pressable>
            )}
          </View>
        </View>
      </TextLimit>
      {lost && (
        <Text style={[styles.notice, styles.lost]} accessibilityRole="alert" testID="no-connection">
          {t.common.noConnection}
        </Text>
      )}
      {notice && (
        <Text style={[styles.notice, notice.error && styles.noticeError]} testID={notice.id}>
          {notice.text}
        </Text>
      )}

      {!profile && (
        <Popover title={t.guest.title} open={open === 'guest'} onClose={() => setOpen(null)} testID="guest-panel">
          <GuestPanel signIn={available ? signingIn : null} />
        </Popover>
      )}
      {profile && (
        <>
          <Popover
            title={t.topBar.profile}
            open={open === 'profile'}
            onClose={() => setOpen(null)}
            testID="profile-panel"
          >
            <ProfilePanel
              profile={profile}
              onLeave={() => setOpen(null)}
              onDeleted={() => {
                setOpen(null);
                setDeleted(true);
              }}
            />
          </Popover>
          <Popover
            title={t.topBar.friends}
            open={open === 'friends'}
            onClose={() => setOpen(null)}
            testID="friends-panel"
          >
            <FriendsPanel
              profile={profile}
              onMessage={(friend) => {
                setChatWith(friend);
                setOpen('messages');
              }}
            />
          </Popover>
          <Popover title={t.topBar.messages} open={open === 'messages'} onClose={() => setOpen(null)}>
            <MessagesPanel start={chatWith} />
          </Popover>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', gap: 6 },
  titleBeside: { marginBottom: -52 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  left: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    ...leatherButton,
  },
  iconNarrow: { width: 40, height: 40, borderRadius: 13 },
  iconNarrowest: { width: 36, height: 36, borderRadius: 12 },
  leftNarrowest: { gap: 5 },
  rightNarrow: { gap: 5 },
  me: { borderRadius: 14, borderWidth: 2, borderColor: colors.accent, padding: 1 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.jokerBox,
    borderWidth: 2,
    borderColor: colors.table,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '900' },
  signIn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 22, ...brassButton },
  signInText: { fontSize: 14, fontWeight: '900', color: colors.cardText },
  notice: { color: colors.textMuted, fontSize: 13, textAlign: 'right' },
  noticeError: { color: colors.danger },
  lost: { color: colors.accentLight, textAlign: 'center' },
  initial: { color: colors.text, fontSize: 18, fontWeight: '800' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  back: { paddingVertical: 5, paddingRight: 6 },
  backText: { color: colors.text, fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },
});

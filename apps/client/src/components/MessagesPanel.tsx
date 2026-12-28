import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput, readingMax } from '@/components/Text';
import { friends, messages, useFriends, useMessages } from '@/account';
import { MAX_MESSAGE, MAX_NOTE, REPORT_REASONS, sendProblem, when } from '@/account/messages';
import type { Chat, Line, ReportReason } from '@/account/messages';
import { Avatar } from './Avatar';
import { SwipeActions } from './SwipeActions';
import { PersonRow, Small } from './FriendsPanel';
import { ChatIcon } from './icons';
import { Toggle } from './Toggle';
import { brassButton, colors } from '@/theme';
import { useT } from '@/i18n';
import { useBusy } from '@/hooks/useBusy';
import { CouldNotLoad } from './SignInNote';

/** Who a conversation is with. */
export type Other = { id: string; username: string; avatarUrl: string | null; publicId: string };

type Props = {
  /** Open straight on the conversation with this player (from the friends panel). */
  start?: Other | null;
};

/** How often an open conversation looks for news, in case a nudge from the server was missed. */
const LOOK_EVERY_MS = 15_000;

/**
 * Your messages, under the speech bubble at the top right: the conversations, latest first,
 * with unread counts, and your friends you have not written to yet. A conversation opens in
 * the same panel, where a player can also be blocked or reported.
 */
export function MessagesPanel({ start = null }: Props) {
  const [other, setOther] = useState<Other | null>(start);
  const [notice, setNotice] = useState<string | null>(null);
  if (other) {
    return (
      <Conversation
        other={other}
        onBack={(said) => {
          setNotice(said ?? null);
          setOther(null);
        }}
      />
    );
  }
  return (
    <Conversations
      notice={notice}
      onOpen={(o) => {
        setNotice(null);
        setOther(o);
      }}
    />
  );
}

function Conversations({ notice, onOpen }: { notice: string | null; onOpen: (other: Other) => void }) {
  const t = useT();
  const { status, chats } = useMessages();
  const { people } = useFriends();
  /** The chat whose Delete button is showing, and what went wrong deleting one. */
  const [opened, setOpened] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    void messages.refresh();
  }, []);
  const talked = new Set(chats.map((c) => c.id));
  const quiet = people.filter((p) => p.state === 'friend' && !talked.has(p.id));

  return (
    <View style={styles.box} testID="conversations">
      {notice && (
        <Text style={styles.good} testID="messages-notice">
          {notice}
        </Text>
      )}
      {chats.length === 0 && quiet.length === 0 && (
        <View style={styles.emptyBox}>
          <ChatIcon size={36} color={colors.textMuted} />
          {status === 'failed' ? (
            <CouldNotLoad text={t.messages.couldNotFetch} onRetry={() => void messages.refresh()} />
          ) : (
            <Text style={styles.emptyText}>{status === 'ready' ? t.messages.none : t.common.oneMoment}</Text>
          )}
        </View>
      )}
      {chats.map((chat) => (
        <SwipeActions
          key={chat.id}
          open={opened === chat.id}
          onOpenChange={(open) => setOpened(open ? chat.id : null)}
          hint={t.messages.chatHint}
          align="stretch"
          testID={`chat-row-${chat.username}`}
          actions={[
            {
              label: t.messages.deleteChat,
              tone: 'quiet',
              testID: 'delete-chat',
              onPress: () => void messages.hideChat(chat.id).then(setFailed),
            },
          ]}
        >
          <ChatRow
            chat={chat}
            onPress={() => (opened === chat.id ? setOpened(null) : onOpen(chat))}
            onLongPress={() => setOpened(chat.id)}
          />
        </SwipeActions>
      ))}
      {failed && (
        <Text style={styles.error} accessibilityRole="alert">
          {failed}
        </Text>
      )}
      {quiet.length > 0 && (
        <View style={styles.card} testID="write-to">
          <Text style={styles.label}>{t.messages.writeTo}</Text>
          {quiet.map((p) => (
            <PersonRow key={p.id} person={p}>
              <Small label={t.messages.writeToNamed(p.username)} on onPress={() => onOpen(p)}>
                {t.messages.write}
              </Small>
            </PersonRow>
          ))}
        </View>
      )}
    </View>
  );
}

function ChatRow({ chat, onPress, onLongPress }: { chat: Chat; onPress: () => void; onLongPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.messages.conversation(chat.username, chat.unread)}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.chat, pressed && styles.pressed]}
      testID={`chat-${chat.username}`}
    >
      <Avatar name={chat.username} url={chat.avatarUrl} size={44} />
      <View style={styles.chatText}>
        <View style={styles.chatTop}>
          <Text style={[styles.name, chat.unread > 0 && styles.nameUnread]} numberOfLines={1}>
            {chat.username}
          </Text>
          <Text style={styles.time}>{when(chat.lastAt)}</Text>
        </View>
        <View style={styles.chatTop}>
          <Text style={[styles.preview, chat.unread > 0 && styles.previewUnread]} numberOfLines={1}>
            {chat.lastFromMe ? t.messages.youSaid(chat.lastBody) : chat.lastBody}
          </Text>
          {chat.unread > 0 && (
            <View style={styles.unread}>
              <Text style={styles.unreadText}>{chat.unread}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

type Mode = 'chat' | 'block' | 'report' | 'reported';

function Conversation({ other, onBack }: { other: Other; onBack: (notice?: string) => void }) {
  const t = useT();
  const screen = useWindowDimensions();
  const { threads } = useMessages();
  const { status: friendsStatus, people } = useFriends();
  const thread = threads[other.id];
  const [mode, setMode] = useState<Mode>('chat');
  const [text, setText] = useState('');
  const { busy, run } = useBusy<'send' | 'block'>();
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<{ blocked: boolean } | null>(null);
  /** The message whose Unsend and Delete buttons are showing (one at a time). */
  const [opened, setOpened] = useState<number | null>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastId = useRef<number | null>(null);

  useEffect(() => {
    void messages.open(other.id);
    // Whether you can still write depends on being friends: look at the list now.
    void friends.refresh();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void messages.news(other.id);
    }, LOOK_EVERY_MS);
    return () => {
      clearInterval(timer);
      messages.close(other.id);
    };
  }, [other.id]);

  // You can write while you are friends. Until the list is in, assume you still are.
  const friend = people.some((p) => p.id === other.id && p.state === 'friend');
  const canWrite = friend || friendsStatus === 'idle' || friendsStatus === 'loading';

  const send = () =>
    run('send', async () => {
      const answer = await messages.send(other.id, text);
      setError(answer.message);
      // What was typed meanwhile stays: only the message that went is taken out of the box.
      if (answer.ok) setText((now) => (now === text ? '' : now));
      // Refused because you are not friends any more: the list is out of date, and the box goes.
      if (answer.message === sendProblem('not_friends')) void friends.refresh();
    });

  const block = () =>
    run('block', async () => {
      const problem = await messages.block(other.id);
      if (problem) {
        setError(problem);
        setMode('chat');
        return;
      }
      void friends.refresh();
      onBack(t.messages.youBlocked(other.username));
    });

  const lines = thread?.lines ?? [];
  const lastMine = [...lines].reverse().find((l) => l.fromMe);

  return (
    <View style={styles.box} testID="conversation">
      {/* Beside a long name the two buttons have no room on a phone: they go below it. */}
      <View style={styles.head}>
        <View style={styles.headWho}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.messages.all}
            onPress={() => onBack()}
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Avatar name={other.username} url={other.avatarUrl} size={36} />
          <Text style={styles.headName} numberOfLines={1} accessibilityRole="header">
            {other.username}
          </Text>
        </View>
        {mode === 'chat' && (
          <View style={styles.headButtons}>
            <Small label={t.messages.report(other.username)} quiet onPress={() => setMode('report')}>
              {t.messages.shortReport}
            </Small>
            <Small label={t.messages.block(other.username)} quiet onPress={() => setMode('block')}>
              {t.messages.shortBlock}
            </Small>
          </View>
        )}
      </View>

      {mode === 'block' && (
        <View style={styles.card} testID="block-confirm">
          <Text style={styles.confirmText}>{t.messages.blockAsk(other.username)}</Text>
          <View style={styles.row}>
            <Small label={t.messages.yesBlock(other.username)} danger onPress={() => void block()}>
              {t.messages.shortBlock}
            </Small>
            <Small label={t.common.cancel} onPress={() => setMode('chat')}>
              {t.common.cancel}
            </Small>
          </View>
        </View>
      )}

      {mode === 'report' && (
        <ReportForm
          other={other}
          onCancel={() => setMode('chat')}
          onSent={(blocked) => {
            setReported({ blocked });
            setMode('reported');
          }}
        />
      )}

      {mode === 'reported' && reported && (
        <View style={styles.card} testID="report-sent">
          <Text style={styles.confirmText}>
            {t.messages.reportSent}
            {reported.blocked ? t.messages.isBlocked(other.username) : ''}
          </Text>
          <Small
            label={reported.blocked ? t.messages.backToAll : t.messages.backToConversation}
            on
            onPress={() => (reported.blocked ? onBack() : setMode('chat'))}
          >
            {reported.blocked ? t.messages.backToAll : t.messages.backToConversation}
          </Small>
        </View>
      )}

      {mode === 'chat' && (
        <>
          <ScrollView
            ref={list}
            style={[
              styles.lines,
              // What is left of the screen once the panel's title, the header and the box to type in
              // have their room: so on a short screen (a phone held sideways) everything still shows.
              { height: Math.max(110, Math.min(380, screen.height - 310)) },
            ]}
            contentContainerStyle={styles.linesInner}
            testID="lines"
            onContentSizeChange={() => {
              // Follow new messages at the bottom; keep the place when older ones come in at the top.
              const newest = lines.at(-1)?.id ?? null;
              if (newest !== lastId.current) {
                lastId.current = newest;
                list.current?.scrollToEnd({ animated: false });
              }
            }}
          >
            {thread?.more && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void messages.loadEarlier(other.id)}
                style={styles.earlier}
              >
                <Text style={styles.earlierText}>{t.messages.earlier}</Text>
              </Pressable>
            )}
            {thread?.status === 'loading' && <Text style={styles.emptyText}>{t.common.oneMoment}</Text>}
            {thread?.status === 'failed' && (
              <CouldNotLoad text={t.messages.couldNotFetchThese} onRetry={() => void messages.open(other.id)} />
            )}
            {thread?.status === 'ready' && lines.length === 0 && (
              <Text style={styles.emptyText}>{t.messages.sayHello}</Text>
            )}
            {lines.map((line) => (
              <SwipeActions
                key={line.id}
                open={opened === line.id}
                onOpenChange={(open) => setOpened(open ? line.id : null)}
                hint={line.fromMe ? t.messages.swipeHint : t.messages.swipeHintTheirs}
                align={line.fromMe ? 'right' : 'left'}
                contentMaxWidth="82%"
                testID={`line-${line.id}`}
                actions={[
                  ...(line.fromMe
                    ? [
                        {
                          label: t.messages.unsend,
                          tone: 'danger' as const,
                          testID: 'unsend',
                          onPress: () => void messages.unsend(other.id, line.id).then(setError),
                        },
                      ]
                    : []),
                  {
                    label: t.messages.deleteForMe,
                    tone: 'quiet' as const,
                    testID: 'delete-for-me',
                    onPress: () => void messages.hide(other.id, line.id).then(setError),
                  },
                ]}
              >
                <Bubble line={line} seen={line === lastMine && line.readAt !== null} />
              </SwipeActions>
            ))}
          </ScrollView>

          {canWrite ? (
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel={t.messages.messageTo(other.username)}
                value={text}
                onChangeText={setText}
                maxLength={MAX_MESSAGE}
                placeholder={t.messages.placeholder}
                placeholderTextColor={colors.placeholder}
                style={styles.input}
                onSubmitEditing={() => void send()}
                submitBehavior="submit"
                returnKeyType="send"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.common.send}
                onPress={() => void send()}
                disabled={busy !== null}
                style={({ pressed }) => [styles.send, busy !== null && styles.dim, pressed && styles.pressed]}
              >
                <Text style={styles.sendText}>{t.common.send}</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.hint} testID="not-friends">
              {t.messages.notFriends(other.username)}
            </Text>
          )}
          {text.length > MAX_MESSAGE - 50 && (
            <Text style={styles.hint}>
              {text.length} / {MAX_MESSAGE}
            </Text>
          )}
          {error && (
            <Text style={styles.error} testID="message-error">
              {error}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

function Bubble({ line, seen }: { line: Line; seen: boolean }) {
  const t = useT();
  return (
    <View
      style={[styles.bubbleWrap, line.fromMe ? styles.mine : styles.theirs]}
      testID={line.fromMe ? 'mine' : 'theirs'}
    >
      <View style={[styles.bubble, line.fromMe ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text
          style={[styles.bubbleText, line.fromMe && styles.bubbleTextMine]}
          maxFontSizeMultiplier={readingMax}
          selectable={false}
        >
          {line.body}
        </Text>
      </View>
      <Text style={styles.bubbleTime}>
        {when(line.at)}
        {seen ? t.messages.seen : ''}
      </Text>
    </View>
  );
}

function ReportForm({
  other,
  onCancel,
  onSent,
}: {
  other: Other;
  onCancel: () => void;
  onSent: (blocked: boolean) => void;
}) {
  const t = useT();
  const [why, setWhy] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const { busy, run } = useBusy();
  const [error, setError] = useState<string | null>(null);
  /** The report went, and only blocking did not: trying again does not report twice. */
  const [reported, setReported] = useState(false);

  const send = () =>
    run('report', async () => {
      let problem = reported ? null : await messages.report(other.id, why, note);
      if (!problem) setReported(true);
      if (!problem && alsoBlock) {
        problem = await messages.block(other.id);
        void friends.refresh();
      }
      setError(problem);
      if (!problem) onSent(alsoBlock);
    });

  return (
    <View style={styles.card} testID="report-form">
      <Text style={styles.confirmText}>{t.messages.reportAbout(other.username)}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.messages.reason} style={styles.reasons}>
        {REPORT_REASONS.map(({ reason }) => {
          const label = t.messages.reasons[reason] ?? reason;
          const on = why === reason;
          return (
            <Pressable
              key={reason}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => setWhy(reason)}
              style={[styles.reason, on && styles.reasonOn]}
            >
              <View style={[styles.dot, on && styles.dotOn]} />
              <Text style={styles.reasonText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        accessibilityLabel={t.messages.whatHappened}
        value={note}
        onChangeText={setNote}
        maxLength={MAX_NOTE}
        multiline
        placeholder={t.messages.whatHappenedPlaceholder}
        placeholderTextColor={colors.placeholder}
        style={[styles.input, styles.note]}
      />
      <View style={styles.option}>
        <Text style={styles.optionText}>{t.messages.alsoBlock(other.username)}</Text>
        <Toggle label={t.messages.alsoBlock(other.username)} value={alsoBlock} onChange={setAlsoBlock} />
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void send()}
          disabled={busy !== null}
          style={({ pressed }) => [styles.send, busy !== null && styles.dim, pressed && styles.pressed]}
        >
          <Text style={styles.sendText}>{t.messages.sendReport}</Text>
        </Pressable>
        <Small label={t.common.cancel} onPress={onCancel}>
          {t.common.cancel}
        </Small>
      </View>
      {error && (
        <Text style={styles.error} testID="report-error">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  card: { backgroundColor: colors.table, borderRadius: 14, padding: 12, gap: 10 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  emptyBox: { alignItems: 'center', gap: 10, paddingVertical: 14 },
  emptyText: { color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  chat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.table,
  },
  chatText: { flex: 1, gap: 2 },
  chatTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' },
  nameUnread: { fontWeight: '900' },
  time: { color: colors.textMuted, fontSize: 12 },
  preview: { flex: 1, color: colors.textMuted, fontSize: 13 },
  previewUnread: { color: colors.text, fontWeight: '700' },
  unread: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.jokerBox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: colors.text, fontSize: 11, fontWeight: '900' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  headWho: { flexDirection: 'row', alignItems: 'center', gap: 8, flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  headButtons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  back: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 },
  backText: { color: colors.text, fontSize: 28, fontWeight: '700', lineHeight: 30 },
  headName: { flexShrink: 1, color: colors.text, fontSize: 17, fontWeight: '900' },
  lines: { backgroundColor: colors.table, borderRadius: 14 },
  linesInner: { padding: 10, gap: 8, flexGrow: 1, justifyContent: 'flex-end' },
  earlier: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  earlierText: { color: colors.accent, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  bubbleWrap: { maxWidth: '100%', gap: 2 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16 },
  bubbleMine: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.tile, borderBottomLeftRadius: 4 },
  bubbleText: { color: '#1B1B1B', fontSize: 15, lineHeight: 20 },
  bubbleTextMine: { color: '#2A2A2A' },
  // Clear of the rounded corners of the row that slides (they took the edge off the time).
  bubbleTime: { color: colors.textMuted, fontSize: 11, paddingHorizontal: 8 },
  composer: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    // A browser gives a field a width of its own: without this it pushes Send out of the panel on a small phone.
    minWidth: 0,
    backgroundColor: colors.tile,
    color: '#1B1B1B',
    borderRadius: 20,
    paddingVertical: 9,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  note: { flex: 0, minHeight: 70, borderRadius: 12, textAlignVertical: 'top' },
  send: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, ...brassButton },
  sendText: { color: '#2A2A2A', fontSize: 14, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: 13 },
  good: { color: colors.meld, fontSize: 14 },
  error: { color: colors.danger, fontSize: 13 },
  confirmText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  reasons: { gap: 4 },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  reasonOn: { backgroundColor: colors.tableDark },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.textMuted },
  dotOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  reasonText: { color: colors.text, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  optionText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});

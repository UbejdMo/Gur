import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { Ack } from '@gur/server/protocol';
import { Text, TextInput } from '@/components/Text';
import { useAccount, useShop } from '@/account';
import { ChatBackdrop, artOf } from '@/cosmetics/designArt';
import { ChatBubble } from './SpeechBubble';
import { REPORT_REASONS } from '@/account/messages';
import type { ReportReason } from '@/account/messages';
import type { TableLine } from '@/online/connection';
import { EMOJIS, isEmoji, tableChatMemory, useTableChat } from '@/online/tableChat';
import type { ChatTable } from '@/online/tableChat';
import { ChatIcon } from './icons';
import { avatarColor } from './PlayerPanel';
import { Popover } from './Popover';
import { Toggle } from './Toggle';
import { brassButton, colors } from '@/theme';
import { useT } from '@/i18n';
import { useBusy } from '@/hooks/useBusy';

type Props = {
  /** Gur's lobby or Pishpirik's: the chat only uses its code, its members and your place. */
  lobby: ChatTable;
  chat: readonly TableLine[];
  onSay: (text: string) => Promise<Ack>;
  onReport: (chatId: string, why: string, note: string, alsoBlock: boolean) => Promise<Ack>;
  /** Smaller button, for the table on a short screen. */
  small?: boolean;
  /** The panel's state, kept by whoever moves the button about (`useChatPanel`). */
  panel?: ChatPanelState;
};

/** Whether the chat is open, and what is being typed in it. */
type ChatPanelState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
};

/**
 * Turned on its side, Gur's table puts the chat's button in another place, where it starts anew: the
 * table keeps this for it, so a message half typed is still there, and the panel still open.
 */
export function useChatPanel(): ChatPanelState {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  return { open, setOpen, draft, setDraft };
}

const MAX_LINE = 200;

/**
 * The chat at a table, or in the waiting room: a button with the number of unread lines, and
 * the panel it opens. In the panel, a tap on an emoji sends it at once; the box below is for
 * anything else. Each other player can be muted (for you) or, when both of you signed in,
 * reported.
 */
export function TableChat({ lobby, chat, onSay, onReport, small, panel }: Props) {
  const t = useT();
  const own = useChatPanel();
  const { open, setOpen, draft, setDraft } = panel ?? own;
  const { unread } = useTableChat(lobby, chat);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? t.chat.buttonUnread(unread) : t.chat.button}
        testID="table-chat-button"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, small && styles.buttonSmall, pressed && styles.pressed]}
      >
        <ChatIcon size={small ? 14 : 18} />
        {unread > 0 && (
          <View style={styles.badge} testID="chat-unread">
            <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
          </View>
        )}
      </Pressable>
      <Popover title={t.chat.title} open={open} onClose={() => setOpen(false)} testID="table-chat">
        <ChatPanel lobby={lobby} chat={chat} onSay={onSay} onReport={onReport} text={draft} setText={setDraft} />
      </Popover>
    </>
  );
}

function ChatPanel({
  lobby,
  chat,
  onSay,
  onReport,
  text,
  setText,
}: Omit<Props, 'small' | 'panel'> & { text: string; setText: ChatPanelState['setDraft'] }) {
  const t = useT();
  const screen = useWindowDimensions();
  // A phone on its side: smaller emojis and no footnote, so the box and Send stay on screen.
  const low = screen.height < 520;
  const { profile } = useAccount();
  const { lines, muted } = useTableChat(lobby, chat);
  const myChat = useShop().loadout.chat;
  const backdrop = artOf(myChat);
  const [error, setError] = useState<string | null>(null);
  const { busy: under, run } = useBusy();
  const busy = under !== null;
  const [reporting, setReporting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const mine = lobby.members[lobby.you]?.chatId;
  const newest = chat.at(-1)?.id ?? 0;

  // While the panel is open, everything in it counts as read.
  useEffect(() => {
    tableChatMemory.seenUpTo(lobby.code, newest);
  }, [lobby.code, newest]);

  const say = (what: string) =>
    run('say', async () => {
      const answer = await onSay(what);
      setError(answer.ok ? null : answer.error);
      if (answer.ok) setText((now) => (now === what ? '' : now));
    });

  const others = lobby.members.filter((m, i) => i !== lobby.you && !m.bot);
  const reportee = others.find((m) => m.chatId === reporting);

  return (
    <View style={styles.box}>
      {others.length > 0 && (
        <View style={styles.players} testID="chat-players">
          {others.map((member) => {
            const silent = muted.has(member.chatId);
            const canReport = Boolean(profile && member.publicId);
            return (
              <View key={member.chatId} style={styles.player}>
                <View style={[styles.dot, { backgroundColor: avatarColor(lobby.members.indexOf(member)) }]} />
                <Text style={styles.playerName} numberOfLines={1}>
                  {member.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={silent ? t.chat.unmute(member.name) : t.chat.mute(member.name)}
                  onPress={() => (silent ? tableChatMemory.unmute(member.chatId) : tableChatMemory.mute(member.chatId))}
                  style={styles.small}
                >
                  <Text style={styles.smallText}>{silent ? t.chat.unmuteShort : t.chat.muteShort}</Text>
                </Pressable>
                {canReport && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.chat.report(member.name)}
                    onPress={() => {
                      setNotice(null);
                      setReporting(member.chatId);
                    }}
                    style={styles.small}
                  >
                    <Text style={styles.smallText}>{t.chat.reportShort}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {notice && (
        <Text style={styles.good} testID="chat-notice">
          {notice}
        </Text>
      )}

      {reportee ? (
        <ReportForm
          name={reportee.name}
          onCancel={() => setReporting(null)}
          onSend={async (why, note, alsoBlock) => {
            const answer = await onReport(reportee.chatId, why, note, alsoBlock);
            if (!answer.ok) return answer.error;
            // Reported players are muted for you too.
            tableChatMemory.mute(reportee.chatId);
            setReporting(null);
            setNotice(t.chat.reported(reportee.name, alsoBlock));
            return null;
          }}
        />
      ) : (
        <>
          <View
            style={[
              styles.lines,
              {
                height: low
                  ? Math.max(56, Math.min(160, screen.height - 290))
                  : Math.max(90, Math.min(260, screen.height - 420)),
              },
            ]}
          >
            {/* the chat's background in your chat design */}
            {backdrop && <ChatBackdrop art={backdrop} />}
            <ScrollView
              ref={list}
              style={styles.linesScroll}
              contentContainerStyle={styles.linesInner}
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
              testID="chat-lines"
            >
              {lines.length === 0 && <Text style={styles.empty}>{t.chat.nothing}</Text>}
              {lines.map((line) => {
                const own = line.from === mine;
                // A line in its writer's chat bubble (yours from this device), as everyone sees it.
                const design = own ? myChat : lobby.members[line.seat]?.look?.chat;
                if (artOf(design)) {
                  return (
                    <View
                      key={line.id}
                      style={[styles.bubbleLine, own && styles.bubbleLineMine]}
                      testID={own ? 'chat-mine' : 'chat-theirs'}
                    >
                      <Text style={[styles.lineName, { color: avatarColor(line.seat) }]}>
                        {own ? t.common.you : line.name}
                      </Text>
                      <ChatBubble text={line.text} chat={design} />
                    </View>
                  );
                }
                return (
                  <View key={line.id} style={styles.line} testID={own ? 'chat-mine' : 'chat-theirs'}>
                    <Text style={[styles.lineName, { color: avatarColor(line.seat) }]}>
                      {own ? t.common.you : line.name}
                    </Text>
                    <Text style={[styles.lineText, isEmoji(line.text) && styles.lineEmoji]} selectable>
                      {line.text}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.emojis} accessibilityLabel={t.chat.emojis}>
            {EMOJIS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={t.chat.sendEmoji(emoji)}
                onPress={() => void say(emoji)}
                style={({ pressed }) => [styles.emoji, low && styles.emojiLow, pressed && styles.emojiPressed]}
              >
                <Text style={[styles.emojiText, low && styles.emojiTextLow]}>{emoji}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.composer}>
            <TextInput
              accessibilityLabel={t.chat.input}
              value={text}
              onChangeText={setText}
              maxLength={MAX_LINE}
              placeholder={t.chat.placeholder}
              placeholderTextColor={colors.placeholder}
              style={styles.input}
              onSubmitEditing={() => void say(text)}
              submitBehavior="submit"
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.send}
              onPress={() => void say(text)}
              disabled={busy}
              style={({ pressed }) => [styles.send, busy && styles.dim, pressed && styles.pressed]}
            >
              <Text style={styles.sendText}>{t.common.send}</Text>
            </Pressable>
          </View>
          {error && (
            <Text style={styles.error} testID="chat-error">
              {error}
            </Text>
          )}
          {!low && <Text style={styles.hint}>{t.chat.notKept}</Text>}
        </>
      )}
    </View>
  );
}

function ReportForm({
  name,
  onCancel,
  onSend,
}: {
  name: string;
  onCancel: () => void;
  onSend: (why: ReportReason, note: string, alsoBlock: boolean) => Promise<string | null>;
}) {
  const t = useT();
  const [why, setWhy] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const { busy: under, run } = useBusy();
  const busy = under !== null;
  const [error, setError] = useState<string | null>(null);

  const send = () =>
    run('report', async () => {
      if (!why) return setError(t.messages.chooseReason);
      setError(await onSend(why, note.trim(), alsoBlock));
    });

  return (
    <View style={styles.card} testID="chat-report">
      <Text style={styles.cardText}>{t.chat.reportAbout(name)}</Text>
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
              <View style={[styles.radio, on && styles.radioOn]} />
              <Text style={styles.reasonText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        accessibilityLabel={t.messages.whatHappened}
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
        placeholder={t.messages.whatHappenedPlaceholder}
        placeholderTextColor={colors.placeholder}
        style={[styles.input, styles.note]}
      />
      <View style={styles.option}>
        <Text style={styles.optionText}>{t.messages.alsoBlock(name)}</Text>
        <Toggle label={t.messages.alsoBlock(name)} value={alsoBlock} onChange={setAlsoBlock} />
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void send()}
          disabled={busy}
          style={({ pressed }) => [styles.send, busy && styles.dim, pressed && styles.pressed]}
        >
          <Text style={styles.sendText}>{t.messages.sendReport}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.small}>
          <Text style={styles.smallText}>{t.common.cancel}</Text>
        </Pressable>
      </View>
      {error && (
        <Text style={styles.error} testID="chat-report-error">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    padding: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.textMuted,
    backgroundColor: colors.backdropPanel,
  },
  buttonSmall: { padding: 4, borderRadius: 7 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.jokerBox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 10, fontWeight: '900' },
  box: { gap: 10 },
  players: { gap: 6 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  playerName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
  small: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.textMuted },
  smallText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  lines: { backgroundColor: colors.table, borderRadius: 12, overflow: 'hidden' },
  linesScroll: { flex: 1 },
  bubbleLine: { alignItems: 'flex-start', gap: 2, paddingBottom: 6 },
  bubbleLineMine: { alignItems: 'flex-end' },
  linesInner: { padding: 10, gap: 6, flexGrow: 1, justifyContent: 'flex-end' },
  empty: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6 },
  lineName: { fontSize: 13, fontWeight: '900' },
  lineText: { color: colors.text, fontSize: 14, flexShrink: 1 },
  lineEmoji: { fontSize: 24 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' },
  emoji: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.table,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiLow: { width: 36, height: 36, borderRadius: 10 },
  emojiTextLow: { fontSize: 20 },
  emojiPressed: { backgroundColor: colors.felt, transform: [{ scale: 0.92 }] },
  emojiText: { fontSize: 24 },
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
  note: { flex: 0, minHeight: 64, borderRadius: 12, textAlignVertical: 'top' },
  send: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, ...brassButton },
  sendText: { color: '#2A2A2A', fontSize: 14, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  good: { color: colors.meld, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  card: { backgroundColor: colors.table, borderRadius: 14, padding: 12, gap: 10 },
  cardText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  reasons: { gap: 2 },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  reasonOn: { backgroundColor: colors.tableDark },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.textMuted },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  reasonText: { color: colors.text, fontSize: 14 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  optionText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});

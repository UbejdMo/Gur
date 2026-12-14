import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { account, useShop } from '@/account';
import type { Profile } from '@/account/account';
import { Avatar } from './Avatar';
import { CoinIcon } from './Coins';
import { TitleLine } from './Look';
import { Achievements, StatsBlock, TitleProgress, cardLook } from './PlayerStats';
import type { StatsGame } from './PlayerStats';
import { colors } from '@/theme';
import { useT } from '@/i18n';

/** Puts text on the clipboard. False where the browser does not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard) return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type Props = {
  /** Called when a button leaves for another screen (the shop), so the panel can close. */
  onLeave?: () => void;
  profile: Profile;
  /** The account is gone: the panel closes and the first screen says so. */
  onDeleted: () => void;
};

/**
 * Your profile, under the picture at the top right: your name and the ID friends can add you
 * by (with a copy button), #owner and your titles, your coins and the way to the shop (where
 * designs are chosen), your stats and achievements in each game, and changing the name, signing
 * out, and deleting the account.
 */
export function ProfilePanel({ profile, onDeleted, onLeave }: Props) {
  const t = useT();
  const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const mine = useShop();
  const [game, setGame] = useState<StatsGame>('gur');

  const save = async () => {
    setBusy(true);
    const problem = await account.rename(name);
    setBusy(false);
    setError(problem);
    if (!problem) setMode('view');
  };
  const remove = async () => {
    setBusy(true);
    const problem = await account.deleteAccount();
    setBusy(false);
    setError(problem);
    if (problem) setMode('view');
    else onDeleted();
  };

  return (
    <View style={styles.box} testID="account">
      <View style={styles.who}>
        <Avatar
          name={profile.username}
          url={profile.avatarUrl}
          size={56}
          avatar={mine.loadout.avatar}
          frame={mine.loadout.frame}
        />
        <View style={styles.names}>
          <Text style={styles.username} numberOfLines={1} testID="account-name">
            {profile.username}
          </Text>
          <View style={styles.idRow}>
            <Text style={styles.id} testID="account-id" selectable>
              ID {profile.publicId}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.profile.copyId}
              onPress={() => void copyText(profile.publicId).then(setCopied)}
              style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
            >
              <Text style={styles.copyText}>{copied ? t.profile.copied : t.profile.copy}</Text>
            </Pressable>
          </View>
          {copied === false && <Text style={styles.hint}>{t.profile.selectToCopy}</Text>}
          {mine.card && <TitleLine look={cardLook(mine.card, game)} />}
        </View>
      </View>
      <Text style={styles.hint}>{t.profile.idHint}</Text>

      {mode === 'rename' && (
        <>
          <TextInput
            accessibilityLabel={t.profile.newName}
            value={name}
            onChangeText={setName}
            maxLength={16}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            style={styles.input}
            onSubmitEditing={() => void save()}
          />
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void save()}
              style={[styles.button, styles.buttonOn, busy && styles.dim]}
            >
              <Text style={styles.buttonDarkText}>{t.common.save}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMode('view');
                setError(null);
              }}
              style={styles.button}
            >
              <Text style={styles.buttonText}>{t.common.cancel}</Text>
            </Pressable>
          </View>
        </>
      )}

      {mode === 'delete' && (
        <>
          <Text style={styles.warning} testID="delete-warning">
            {t.profile.deleteAsk}
          </Text>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void remove()}
              disabled={busy}
              style={[styles.button, styles.buttonDanger, busy && styles.dim]}
            >
              <Text style={styles.buttonDarkText}>{t.profile.deleteForGood}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setMode('view')} style={styles.button}>
              <Text style={styles.buttonText}>{t.profile.keep}</Text>
            </Pressable>
          </View>
        </>
      )}

      {mode === 'view' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.shop.coinsLabel(mine.coins)}
          onPress={() => {
            onLeave?.();
            router.push('/shop');
          }}
          style={({ pressed }) => [styles.shop, pressed && styles.pressed]}
          testID="profile-shop"
        >
          <CoinIcon size={22} />
          <Text style={styles.shopCoins}>{t.shop.coins(mine.coins)}</Text>
          <Text style={styles.shopOpen}>{t.shop.open} ›</Text>
        </Pressable>
      )}
      {mode === 'view' && mine.card && (
        <View style={styles.stats} testID="profile-stats">
          <View style={styles.games} accessibilityRole="tablist">
            {(['gur', 'pishpirik'] as const).map((g) => (
              <Pressable
                key={g}
                accessibilityRole="tab"
                accessibilityState={{ selected: game === g }}
                onPress={() => setGame(g)}
                style={[styles.gameTab, game === g && styles.gameTabOn]}
              >
                <Text style={[styles.gameTabText, game === g && styles.gameTabTextOn]}>
                  {g === 'gur' ? t.stats.gur : t.stats.pishpirik}
                </Text>
              </Pressable>
            ))}
          </View>
          <TitleProgress game={game} stats={mine.card.games[game]} />
          <StatsBlock game={game} stats={mine.card.games[game]} />
          <Achievements game={game} earned={mine.card.achievements} />
        </View>
      )}

      {mode === 'view' && (
        <View style={styles.list}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setName(profile.username);
              setError(null);
              setMode('rename');
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Text style={styles.itemText}>{t.profile.changeName}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void account.signOut()}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Text style={styles.itemText}>{t.profile.signOut}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.profile.delete}
            onPress={() => {
              setError(null);
              setMode('delete');
            }}
            style={({ pressed }) => [styles.item, styles.itemLast, pressed && styles.pressed]}
          >
            <Text style={[styles.itemText, styles.itemDanger]}>{t.profile.delete}</Text>
          </Pressable>
        </View>
      )}

      {error && (
        <Text style={styles.error} testID="account-error">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  shop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.table,
  },
  shopCoins: { flex: 1, color: colors.accentLight, fontSize: 16, fontWeight: '800' },
  shopOpen: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  stats: { gap: 10 },
  games: { flexDirection: 'row', gap: 6 },
  gameTab: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.table },
  gameTabOn: { backgroundColor: colors.accent },
  gameTabText: { color: colors.text, fontWeight: '800', fontSize: 13 },
  gameTabTextOn: { color: colors.cardText },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  names: { flex: 1, gap: 4 },
  username: { color: colors.text, fontSize: 20, fontWeight: '900' },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  id: { color: colors.textMuted, fontSize: 15, fontVariant: ['tabular-nums'], letterSpacing: 1 },
  copy: { paddingVertical: 3, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.felt },
  copyText: { color: colors.text, fontSize: 12, fontWeight: '800' },
  hint: { color: colors.textMuted, fontSize: 12 },
  list: { borderRadius: 12, backgroundColor: colors.table, overflow: 'hidden' },
  item: { paddingVertical: 13, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.tableDark },
  itemLast: { borderBottomWidth: 0 },
  itemText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  itemDanger: { color: colors.danger },
  input: {
    backgroundColor: colors.tile,
    color: '#1B1B1B',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
  },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  button: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  buttonOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonDanger: { backgroundColor: colors.danger, borderColor: colors.danger },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  buttonDarkText: { color: '#2A2A2A', fontSize: 14, fontWeight: '800' },
  warning: { color: colors.text, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 13 },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});

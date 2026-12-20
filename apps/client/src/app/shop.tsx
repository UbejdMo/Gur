import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tileId } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import { account, shop, useAccount, useShop } from '@/account';
import { KINDS } from '@/account/shop';
import type { BuyStatus, Kind, ShopItem } from '@/account/shop';
import { Avatar } from '@/components/Avatar';
import { CoinIcon } from '@/components/Coins';
import { FeltDress, feltStyle, rackSkinOf, tableSkinOf } from '@/components/FeltDress';
import { Framed } from '@/components/Look';
import { ChatBubble } from '@/components/SpeechBubble';
import { Tile } from '@/components/Tile';
import { TopBar } from '@/components/TopBar';
import { AVATAR_IDS, avatarImages, isAvatarId } from '@/cosmetics/skins';
import { COIN_DESIGNS, PREMIUM_DESIGNS, isPremium, isThemeId } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';
import { Showcase } from '@/cosmetics/Showcase';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { brassButton, colors, leatherButton, leatherPanel, material, room, serif, shadow } from '@/theme';
import { returnAddress } from '@/account/returnAddress';

/**
 * The shop: every design, kind by kind (sets, cards, tiles, table, rack, avatars, frames, chat
 * bubbles), each drawn by the real pieces, with its price in coins or euros. "Owned" shows what
 * you have, to choose what you use. Prices come from the database; until it answers, the ones
 * below (the same) are shown. Buying with real money comes later: those items can be looked at.
 */
type Tab = 'sets' | Kind;
const TABS: readonly Tab[] = ['sets', ...KINDS.filter((k) => k !== 'avatar'), 'avatar'];

const COIN_PRICE: Record<string, number> = {
  cards: 4000,
  tiles: 4000,
  table: 5000,
  rack: 3000,
  frame: 3000,
  chat: 2000,
  avatar: 1500,
  set: 16000,
};
const EURO_PRICE: Record<string, number> = {
  cards: 299,
  tiles: 299,
  table: 299,
  rack: 199,
  frame: 199,
  chat: 149,
  set: 999,
};
const SET_KINDS: readonly Kind[] = ['cards', 'tiles', 'table', 'rack', 'frame', 'chat'];

/** Every item of a tab, in the shop's order: coin designs first, then premium. */
function itemsOf(tab: Tab, catalogue: readonly ShopItem[]): ShopItem[] {
  const byId = new Map(catalogue.map((i) => [i.id, i]));
  const make = (kind: ShopItem['kind'], design: string, premium: boolean): ShopItem => {
    const id = `${kind}:${design}`;
    return (
      byId.get(id) ?? {
        id,
        kind,
        design,
        coins: premium ? null : (COIN_PRICE[kind] ?? null),
        euroCents: premium ? (EURO_PRICE[kind] ?? null) : null,
        contents: kind === 'set' ? SET_KINDS.map((k) => `${k}:${design}`) : null,
      }
    );
  };
  if (tab === 'avatar') return AVATAR_IDS.map((a) => make('avatar', a, false));
  const kind = tab === 'sets' ? 'set' : tab;
  const items = [...COIN_DESIGNS.map((d) => make(kind, d, false)), ...PREMIUM_DESIGNS.map((d) => make(kind, d, true))];
  if (tab === 'sets') {
    const all = byId.get('set:allPremium') ?? {
      id: 'set:allPremium',
      kind: 'set' as const,
      design: 'allPremium',
      coins: null,
      euroCents: 3999,
      contents: PREMIUM_DESIGNS.flatMap((d) => SET_KINDS.map((k) => `${k}:${d}`)),
    };
    items.push(all);
  }
  return items;
}

export default function ShopScreen() {
  const t = useT();
  const mine = useShop();
  const { available, profile } = useAccount();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('sets');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  // A design seen up close, as on its board (also from an address: /shop?preview=kosovoDiamond).
  const asked = useLocalSearchParams<{ preview?: string }>().preview;
  const [preview, setPreview] = useState<ThemeId | null>(isThemeId(asked) && asked !== 'classic' ? asked : null);
  const signedIn = Boolean(profile);
  const space = Math.min(screen.width, 1000) - insets.left - insets.right - 32;
  const columns = space >= 760 ? 4 : space >= 540 ? 3 : 2;
  const cardW = Math.floor((space - (columns - 1) * 12) / columns);

  const owns = (item: ShopItem) =>
    mine.owner ||
    (item.kind === 'set' ? (item.contents ?? []).every((c) => mine.owned.includes(c)) : mine.owned.includes(item.id));
  const inUse = (item: ShopItem) =>
    item.kind === 'set'
      ? SET_KINDS.every((k) => mine.loadout[k] === item.design)
      : mine.loadout[item.kind] === item.design;
  const nameOf = (design: string) => t.shop.names[design] ?? design;

  const wear = async (item: ShopItem) => {
    setNotice(null);
    setBusy(item.id);
    if (item.kind === 'set') {
      for (const kind of SET_KINDS) await shop.use(kind, item.design);
    } else {
      await shop.use(item.kind, item.design);
    }
    setBusy(null);
  };

  const buy = async (item: ShopItem) => {
    setNotice(null);
    setBusy(item.id);
    const status: BuyStatus = await shop.buy(item.id);
    if (status === 'ok' || status === 'owned') {
      if (item.design !== 'allPremium') await wear(item);
      setNotice({ text: t.shop.bought(nameOf(item.design)), error: false });
    } else if (status === 'notEnough') {
      setNotice({ text: t.shop.notEnough((item.coins ?? 0) - shop.get().coins), error: true });
    } else {
      setNotice({ text: t.shop.failed, error: true });
    }
    setBusy(null);
  };

  const items = itemsOf(tab, mine.catalogue);
  // Owned: what you have of this kind, Classic first (always yours: the way back to the game's own look).
  // The avatars always start with your own picture, the one from your Google account: the only
  // picture of your own a player can show (no uploads), and the way back to it.
  const shown = ownedOnly ? items.filter(owns) : items;
  const classic: ShopItem | null =
    (ownedOnly && tab !== 'sets') || tab === 'avatar'
      ? { id: `${tab}:classic`, kind: tab, design: 'classic', coins: null, euroCents: null, contents: null }
      : null;

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: 12 + insets.top,
            paddingBottom: 28 + insets.bottom,
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
          },
        ]}
      >
        <TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {t.shop.title}
          </Text>
          {signedIn && (
            <View style={styles.balance} testID="shop-coins">
              <CoinIcon size={22} />
              <Text style={styles.balanceText}>{t.shop.coins(mine.coins)}</Text>
            </View>
          )}
        </View>
        {!signedIn && available && (
          <View style={styles.note}>
            <Text style={styles.noteText}>{t.shop.guest}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void account.signIn(returnAddress(true))}
              style={({ pressed }) => [styles.brass, pressed && styles.pressed]}
            >
              <Text style={styles.brassText}>{t.shop.signIn}</Text>
            </Pressable>
          </View>
        )}
        {mine.owner && (
          <Text style={styles.ownerNote} testID="owner-note">
            #owner · {t.shop.owner}
          </Text>
        )}

        <View style={styles.switch} accessibilityRole="tablist">
          {[false, true].map((owned) => (
            <Pressable
              key={String(owned)}
              accessibilityRole="tab"
              accessibilityState={{ selected: ownedOnly === owned }}
              onPress={() => setOwnedOnly(owned)}
              style={[styles.switchButton, ownedOnly === owned ? styles.brass : styles.leather]}
              testID={owned ? 'shop-owned' : 'shop-all'}
            >
              <Text style={ownedOnly === owned ? styles.brassText : styles.leatherText}>
                {owned ? t.shop.owned : t.shop.allItems}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView
          horizontal
          style={styles.tabsBox}
          contentContainerStyle={styles.tabs}
          showsHorizontalScrollIndicator={false}
        >
          {TABS.map((k) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              onPress={() => setTab(k)}
              style={[styles.tab, tab === k && styles.tabOn]}
              testID={`shop-tab-${k}`}
            >
              <Text style={[styles.tabText, tab === k && styles.tabTextOn]}>{t.shop.tabs[k]}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Text style={styles.hint}>
          {tab === 'avatar' ? t.shop.avatarHint : ownedOnly ? t.shop.ownedHint : t.shop.tapHint}
        </Text>
        {notice && (
          <Text
            style={[styles.notice, notice.error && styles.noticeError]}
            testID="shop-notice"
            accessibilityLiveRegion="polite"
          >
            {notice.text}
          </Text>
        )}

        <View style={styles.grid}>
          {[...(classic ? [classic] : []), ...shown].map((item) => {
            const mineToo = item.design === 'classic' || owns(item);
            const used = inUse(item);
            const premium = item.euroCents !== null;
            const label =
              item.kind === 'avatar' && item.design === 'classic' ? t.shop.yourPicture : nameOf(item.design);
            return (
              <View
                key={item.id}
                style={[styles.item, { width: cardW }, premium && styles.itemPremium]}
                testID={`shop-item-${item.id}`}
                accessibilityLabel={t.shop.item(label, t.shop.tabs[item.kind === 'set' ? 'sets' : item.kind]!)}
              >
                {premium && (
                  <View style={styles.ribbon}>
                    <Text style={styles.ribbonText}>{t.shop.premium}</Text>
                  </View>
                )}
                {isThemeId(item.design) && item.design !== 'classic' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.showcase.open(label)}
                    onPress={() => setPreview(item.design as ThemeId)}
                    style={({ pressed }) => pressed && styles.pressed}
                  >
                    <Preview item={item} width={cardW - 20} />
                  </Pressable>
                ) : (
                  <Preview item={item} width={cardW - 20} me={profile} />
                )}
                <Text style={styles.itemName} numberOfLines={2}>
                  {label}
                </Text>
                {item.kind === 'set' && (
                  <Text style={styles.itemNote} numberOfLines={2}>
                    {item.design === 'allPremium' ? t.shop.allPremiumContents : t.shop.setContents}
                  </Text>
                )}
                {!mineToo && (
                  <View style={styles.price}>
                    {item.coins !== null ? (
                      <>
                        <CoinIcon size={16} />
                        <Text style={styles.priceText}>{item.coins.toLocaleString()}</Text>
                      </>
                    ) : (
                      <Text style={styles.priceText}>{t.shop.euro(item.euroCents ?? 0)}</Text>
                    )}
                  </View>
                )}
                {mineToo ? (
                  used ? (
                    <View style={[styles.action, styles.inUse]}>
                      <Text style={styles.inUseText}>{t.shop.inUse}</Text>
                    </View>
                  ) : item.design === 'allPremium' ? (
                    <View style={[styles.action, styles.inUse]}>
                      <Text style={styles.inUseText}>{t.shop.ownedBadge}</Text>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t.shop.use}: ${label}`}
                      disabled={busy !== null || !signedIn}
                      onPress={() => void wear(item)}
                      style={({ pressed }) => [styles.action, styles.brass, pressed && styles.pressed]}
                    >
                      <Text style={styles.brassText}>{t.shop.use}</Text>
                    </Pressable>
                  )
                ) : premium ? (
                  <View style={[styles.action, styles.leather]}>
                    <Text style={styles.leatherText}>{t.shop.soon}</Text>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t.shop.buyFor(t.shop.coins(item.coins ?? 0))}: ${label}`}
                    disabled={busy !== null || !signedIn}
                    onPress={() => void buy(item)}
                    style={({ pressed }) => [
                      styles.action,
                      styles.brass,
                      (!signedIn || busy !== null) && styles.dim,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.brassText}>
                      {signedIn ? t.shop.buyFor((item.coins ?? 0).toLocaleString()) : t.shop.signIn}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
        {ownedOnly && shown.length === 0 && tab === 'sets' && <Text style={styles.hint}>{t.shop.nothingOwned}</Text>}

        <View style={styles.earn}>
          <Text style={styles.earnTitle}>{t.shop.earnTitle}</Text>
          {t.shop.earn.map((line) => (
            <Text key={line} style={styles.earnLine}>
              • {line}
            </Text>
          ))}
          <Text style={styles.earnLine}>{t.shop.soonMoney}</Text>
        </View>
      </ScrollView>
      {preview && (
        <View style={styles.sheetBack} testID="design-showcase">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPreview(null)}
            accessibilityLabel={t.showcase.close}
          />
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
            <Text style={styles.sheetTitle} accessibilityRole="header">
              {nameOf(preview)}
            </Text>
            {isPremium(preview) && <Text style={styles.sheetPremium}>{t.shop.premium}</Text>}
            <Showcase design={preview} width={Math.min(screen.width - 32, 640)} />
            <Pressable
              accessibilityRole="button"
              onPress={() => setPreview(null)}
              style={({ pressed }) => [styles.brass, styles.sheetClose, pressed && styles.pressed]}
            >
              <Text style={styles.brassText}>{t.showcase.close}</Text>
            </Pressable>
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/**
 * An item drawn by the real pieces: cards, tiles, a corner of table, a rack, a frame, a bubble, an
 * avatar; your own picture as it is (`me`: the picture from your Google account, or your initial).
 */
function Preview({
  item,
  width,
  me,
}: {
  item: ShopItem;
  width: number;
  me?: { username: string; avatarUrl: string | null } | null;
}) {
  const t = useT();
  const design: ThemeId = isThemeId(item.design) ? item.design : 'classic';
  const height = Math.min(124, Math.round(width * 0.62));
  const box = [styles.preview, { width, height }];
  switch (item.kind) {
    case 'cards': {
      const w = Math.min(56, Math.floor(width / 2.6));
      return (
        <View style={box}>
          <Card id={cardId('clubs', 13)} width={w} themeId={design} />
          <Card width={w} themeId={design} />
        </View>
      );
    }
    case 'tiles': {
      const w = Math.min(34, Math.floor((width - 30) / 4));
      return (
        <View style={box}>
          {[tileId('red', 3), tileId('blue', 7), tileId('black', 11), tileId('yellow', 13)].map((id) => (
            <Tile key={id} id={id} width={w} themeId={design} />
          ))}
        </View>
      );
    }
    case 'table': {
      const skin = tableSkinOf(design);
      return (
        <View style={[box, styles.tableRail, { backgroundColor: skin.rail, backgroundImage: skin.railImage }]}>
          <View style={[styles.tableInlay, { backgroundImage: skin.inlay }]}>
            <View style={[styles.tableFelt, feltStyle(skin)]}>
              <FeltDress skin={skin} size={height * 0.6} />
            </View>
          </View>
        </View>
      );
    }
    case 'rack': {
      const skin = rackSkinOf(design);
      const w = Math.min(20, Math.floor((width - 40) / 6));
      return (
        <View style={box}>
          <View
            style={[
              styles.rack,
              { backgroundColor: skin.body, backgroundImage: skin.bodyImage, borderBottomColor: skin.edge },
            ]}
          >
            {[0, 1].map((row) => (
              <View
                key={row}
                style={[
                  styles.plank,
                  { backgroundColor: skin.plank, backgroundImage: skin.plankImage, borderBottomColor: skin.line },
                ]}
              >
                {[1, 5, 9, 12, 2].map((n, i) => (
                  <Tile
                    key={i}
                    id={tileId((['red', 'blue', 'yellow', 'black'] as const)[(i + row) % 4]!, n)}
                    width={w}
                  />
                ))}
              </View>
            ))}
          </View>
        </View>
      );
    }
    case 'frame': {
      const size = Math.min(64, height * 0.66);
      return (
        <View style={box}>
          <Framed frame={design} size={size} radius={size / 2}>
            <View style={[styles.blankFace, { width: size, height: size, borderRadius: size / 2 }]}>
              <Text style={[styles.blankInitial, { fontSize: size * 0.42 }]}>G</Text>
            </View>
          </Framed>
        </View>
      );
    }
    case 'chat':
      return (
        <View style={[box, styles.chatBox]}>
          <View style={styles.chatLeft}>
            <ChatBubble text={t.chat.sample} chat={design} />
          </View>
          <View style={styles.chatRight}>
            <ChatBubble text="👍" chat={design} />
          </View>
        </View>
      );
    case 'avatar': {
      const size = Math.min(80, height * 0.86);
      return (
        <View style={box}>
          {isAvatarId(item.design) ? (
            <Image source={avatarImages[item.design]} style={{ width: size, height: size, borderRadius: size / 2 }} />
          ) : me ? (
            <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
              <Avatar name={me.username} url={me.avatarUrl} size={size} testID="shop-your-picture" />
            </View>
          ) : (
            <View style={[styles.blankFace, { width: size, height: size, borderRadius: size / 2 }]}>
              <Text style={[styles.blankInitial, { fontSize: size * 0.42 }]}>G</Text>
            </View>
          )}
        </View>
      );
    }
    case 'set': {
      // A whole design: its cards and tiles lying on its own table.
      const skin = tableSkinOf(item.design === 'allPremium' ? 'obsidianElite' : design);
      const all = item.design === 'allPremium';
      const w = all ? Math.min(30, Math.floor((width - 40) / 7)) : Math.min(44, Math.floor((width - 50) / 4.4));
      return (
        <View style={[box, styles.tableRail, { backgroundColor: skin.rail, backgroundImage: skin.railImage }]}>
          <View style={[styles.tableInlay, { backgroundImage: skin.inlay }]}>
            <View style={[styles.tableFelt, styles.setFelt, feltStyle(skin)]}>
              {all ? (
                PREMIUM_DESIGNS.map((d, i) => <Card key={d} width={w} themeId={d} rotate={(i - 2.5) * 6} />)
              ) : (
                <>
                  <Card width={w} themeId={design} rotate={-8} />
                  <Card id={cardId('clubs', 13)} width={w} themeId={design} rotate={4} />
                  <Tile id={tileId('red', 7)} width={Math.round(w * 0.72)} themeId={design} />
                  <Tile id={tileId('yellow', 13)} width={Math.round(w * 0.72)} themeId={design} />
                </>
              )}
            </View>
          </View>
        </View>
      );
    }
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, ...room },
  content: { alignItems: 'center', gap: 14, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'center' },
  title: { fontSize: 34, fontWeight: '700', color: colors.accentLight, fontFamily: serif },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    ...leatherButton,
  },
  balanceText: { color: colors.accentLight, fontWeight: '800', fontSize: 16 },
  note: { ...leatherPanel, padding: 14, borderRadius: 14, gap: 10, alignItems: 'center', maxWidth: 560 },
  noteText: { color: colors.text, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  ownerNote: { color: colors.accentLight, fontSize: 14, fontWeight: '700' },
  switch: { flexDirection: 'row', gap: 8 },
  switchButton: { paddingVertical: 9, paddingHorizontal: 22, borderRadius: 20 },
  // As wide as the screen, so every tab can be scrolled to on a phone; centred when they all fit.
  tabsBox: { alignSelf: 'stretch', flexGrow: 0 },
  tabs: { gap: 6, paddingHorizontal: 4, flexGrow: 1, justifyContent: 'center' },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, ...leatherButton },
  tabOn: { ...brassButton },
  tabText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  tabTextOn: { color: colors.cardText },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  notice: { color: colors.accentLight, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  noticeError: { color: '#FF8A80' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center', width: '100%' },
  item: { ...leatherPanel, borderRadius: 16, padding: 10, gap: 8, alignItems: 'center', overflow: 'hidden' },
  itemPremium: { borderColor: '#E2BE6A', borderWidth: 1.5, boxShadow: '0px 0px 18px rgba(226, 190, 106, 0.25)' },
  ribbon: {
    position: 'absolute',
    top: 8,
    right: -28,
    width: 110,
    paddingVertical: 2,
    transform: [{ rotate: '35deg' }],
    backgroundImage: material.brass,
    zIndex: 2,
  },
  ribbonText: { color: colors.cardText, fontSize: 9, fontWeight: '900', textAlign: 'center', letterSpacing: 0.6 },
  preview: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    overflow: 'hidden',
  },
  tableRail: { padding: 6, alignItems: 'stretch' },
  tableInlay: { flex: 1, padding: 2, borderRadius: 8 },
  tableFelt: { flex: 1, borderRadius: 6, overflow: 'hidden' },
  rack: { padding: 6, gap: 4, borderRadius: 8, borderBottomWidth: 4 },
  plank: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 5, borderBottomWidth: 2 },
  blankFace: { backgroundColor: '#3A4A5A', alignItems: 'center', justifyContent: 'center' },
  blankInitial: { color: colors.text, fontWeight: '800', fontFamily: serif },
  chatBox: { flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: 14, gap: 8 },
  chatLeft: { alignItems: 'flex-start', paddingLeft: 6 },
  chatRight: { alignItems: 'flex-end' },
  setFelt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  itemName: { color: colors.accentLight, fontSize: 15, fontWeight: '700', fontFamily: serif, textAlign: 'center' },
  itemNote: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  priceText: { color: colors.text, fontSize: 15, fontWeight: '800' },
  action: { alignSelf: 'stretch', paddingVertical: 8, borderRadius: 12, alignItems: 'center' },
  brass: { ...brassButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  brassText: { color: colors.cardText, fontWeight: '800', fontSize: 14 },
  leather: { ...leatherButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  leatherText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  inUse: { backgroundColor: 'rgba(243, 218, 156, 0.12)', borderWidth: 1, borderColor: 'rgba(243, 218, 156, 0.4)' },
  inUseText: { color: colors.accentLight, fontWeight: '800', fontSize: 14 },
  dim: { opacity: 0.6 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  sheetBack: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 6, 4, 0.88)',
    alignItems: 'center',
    padding: 12,
    zIndex: 50,
  },
  sheet: { width: '100%', maxWidth: 680 },
  sheetContent: {
    ...leatherPanel,
    borderRadius: 20,
    padding: 16,
    gap: 10,
    alignItems: 'center',
    borderColor: 'rgba(226, 190, 106, 0.6)',
    borderWidth: 1,
  },
  sheetTitle: { color: colors.accentLight, fontFamily: serif, fontSize: 26, fontWeight: '700', textAlign: 'center' },
  sheetPremium: { color: '#E2BE6A', fontSize: 12, fontWeight: '900', letterSpacing: 2, textTransform: 'uppercase' },
  sheetClose: { marginTop: 6, paddingHorizontal: 30 },
  earn: { ...leatherPanel, borderRadius: 16, padding: 16, gap: 6, maxWidth: 640, width: '100%', ...shadow },
  earnTitle: { color: colors.accentLight, fontSize: 18, fontWeight: '700', fontFamily: serif },
  earnLine: { color: colors.text, fontSize: 13, lineHeight: 19 },
});

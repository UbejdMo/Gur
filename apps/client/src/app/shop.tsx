import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tileId } from '@gur/engine';
import { cardId } from '@gur/pishpirik';
import { Text } from '@/components/Text';
import { shop, useAccount, useShop } from '@/account';
import { KINDS, SET_KINDS } from '@/account/shop';
import type { BuyStatus, Kind, ShopItem } from '@/account/shop';
import { Avatar } from '@/components/Avatar';
import { CoinIcon } from '@/components/Coins';
import { FeltDress, feltStyle, tableSkinOf } from '@/components/FeltDress';
import { Framed } from '@/components/Look';
import { CouldNotLoad, SignInNote } from '@/components/SignInNote';
import { RackPicture } from '@/components/RackBody';
import { ChatBubble } from '@/components/SpeechBubble';
import { Tile } from '@/components/Tile';
import { TopBar } from '@/components/TopBar';
import { FreshCover } from '@/components/FreshCover';
import { Popover } from '@/components/Popover';
import { AVATAR_IDS, avatarImages, isAvatarId } from '@/cosmetics/skins';
import { COIN_DESIGNS, PREMIUM_DESIGNS, isPremium, isThemeId } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';
import { Showcase } from '@/cosmetics/Showcase';
import { useBackCloses } from '@/hooks/backCloses';
import { useBusy } from '@/hooks/useBusy';
import { useT } from '@/i18n';
import { Card } from '@/pishpirik/Card';
import { brassButton, colors, leatherButton, leatherPanel, material, room, serif, shadow } from '@/theme';
import { useSignIn } from '@/account/useSignIn';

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
  const { available, profile, status, unreachable } = useAccount();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('sets');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const { busy, run } = useBusy();
  // The item a player tapped Buy on: asked once more before the coins go.
  const [buying, setBuying] = useState<ShopItem | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  // A design seen up close, as on its board (also from an address: /shop?preview=kosovoDiamond).
  const asked = useLocalSearchParams<{ preview?: string }>().preview;
  const [preview, setPreview] = useState<ThemeId | null>(isThemeId(asked) && asked !== 'classic' ? asked : null);
  useBackCloses(preview !== null, () => setPreview(null));
  const signedIn = Boolean(profile);
  // What you have is known: until then, nothing here may be bought or put to use.
  const known = signedIn && mine.status === 'ready';
  const { busy: leaving, problem: notIn, signIn } = useSignIn(true);
  const canSignIn = available && status === 'signedOut' && !unreachable && !leaving;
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
    const saved = item.kind === 'set' ? await shop.useSet(item.design) : await shop.use(item.kind, item.design);
    if (!saved) setNotice({ text: t.shop.failed, error: true });
    return saved;
  };
  const use = (item: ShopItem) =>
    run(item.id, async () => {
      setNotice(null);
      await wear(item);
    });

  const buy = (item: ShopItem) =>
    run(item.id, async () => {
      setNotice(null);
      setBuying(null);
      const answer: BuyStatus = await shop.buy(item.id);
      if (answer === 'ok' || answer === 'owned') {
        const worn = await wear(item);
        const name = nameOf(item.design);
        setNotice({ text: worn ? t.shop.bought(name) : t.shop.boughtOnly(name), error: false });
      } else if (answer === 'notEnough') {
        setNotice({ text: t.shop.notEnough((item.coins ?? 0) - shop.get().coins), error: true });
      } else {
        setNotice({ text: t.shop.failed, error: true });
      }
    });
  /** Buy was tapped: with too few coins it says so, otherwise it asks once more. */
  const ask = (item: ShopItem) => {
    const missing = (item.coins ?? 0) - mine.coins;
    if (missing > 0) setNotice({ text: t.shop.notEnough(missing), error: true });
    else {
      setNotice(null);
      setBuying(item);
    }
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
          {known && (
            <View style={styles.balance} testID="shop-coins">
              <CoinIcon size={22} />
              <Text style={styles.balanceText}>{t.shop.coins(mine.coins)}</Text>
            </View>
          )}
        </View>
        {!signedIn && available && <SignInNote text={t.shop.guest} button={t.shop.signIn} keepQuery />}
        {signedIn && mine.status === 'failed' && (
          <CouldNotLoad text={t.shop.notLoaded} onRetry={() => void shop.refresh()} />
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
        {(notice || notIn) && (
          <Text
            style={[styles.notice, (notice?.error ?? true) && styles.noticeError]}
            testID="shop-notice"
            accessibilityLiveRegion="polite"
          >
            {notice?.text ?? notIn}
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
                    <Text style={styles.ribbonText} allowFontScaling={false}>
                      {t.shop.premium}
                    </Text>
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
                  <Text style={styles.itemNote}>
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
                      disabled={busy !== null || !known}
                      onPress={() => void use(item)}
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
                  // Signed out, the button does what it says: it signs you in, and back here.
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${signedIn ? t.shop.buyFor(t.shop.coins(item.coins ?? 0)) : t.shop.signIn}: ${label}`}
                    disabled={signedIn ? busy !== null || !known : !canSignIn}
                    onPress={() => (signedIn ? ask(item) : void signIn())}
                    style={({ pressed }) => [
                      styles.action,
                      signedIn ? styles.brass : styles.leather,
                      (signedIn ? busy !== null || !known : !canSignIn) && styles.dim,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={signedIn ? styles.brassText : styles.leatherText}>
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
          <FreshCover />
        </View>
      )}
      <Popover
        title={buying ? nameOf(buying.design) : ''}
        place="centre"
        open={buying !== null}
        onClose={() => setBuying(null)}
        testID="buy-confirm"
      >
        {buying && (
          <>
            <Text style={styles.askText}>
              {t.shop.buyAsk(t.shop.coins(buying.coins ?? 0), t.shop.coins(mine.coins - (buying.coins ?? 0)))}
            </Text>
            <View style={styles.askButtons}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setBuying(null)}
                style={({ pressed }) => [styles.leather, styles.askButton, pressed && styles.pressed]}
              >
                <Text style={styles.leatherText}>{t.common.cancel}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void buy(buying)}
                style={({ pressed }) => [styles.brass, styles.askButton, pressed && styles.pressed]}
                testID="buy-yes"
              >
                <Text style={styles.brassText}>{t.shop.buyFor((buying.coins ?? 0).toLocaleString())}</Text>
              </Pressable>
            </View>
          </>
        )}
      </Popover>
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
              <FeltDress skin={skin} design={design} size={height * 0.6} emblem={height * 0.68} />
            </View>
          </View>
        </View>
      );
    }
    case 'rack':
      return (
        <View style={box}>
          <RackPicture
            design={design}
            tiles="classic"
            width={width - 16}
            cols={8}
            ends={Math.max(10, Math.round(width * 0.08))}
            rows={[
              [
                ['red', 1],
                ['red', 2],
                ['red', 3],
              ],
              [
                ['blue', 7],
                ['yellow', 7],
                ['black', 7],
              ],
            ]}
          />
        </View>
      );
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
  tableFelt: { flex: 1, borderRadius: 6, overflow: 'hidden', backgroundSize: '4px 4px, 4px 4px, 100% 100%' },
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
  askText: { color: colors.text, fontSize: 16, lineHeight: 23 },
  askButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  askButton: { flexGrow: 1, minWidth: 120, paddingVertical: 12 },
  brass: { ...brassButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  brassText: { color: colors.cardText, fontWeight: '800', fontSize: 14, textAlign: 'center' },
  leather: { ...leatherButton, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  leatherText: { color: colors.text, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  inUse: { backgroundColor: 'rgba(243, 218, 156, 0.12)', borderWidth: 1, borderColor: 'rgba(243, 218, 156, 0.4)' },
  inUseText: { color: colors.accentLight, fontWeight: '800', fontSize: 14, textAlign: 'center' },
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

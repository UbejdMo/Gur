import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card } from '@/pishpirik/Card';
import { Tile } from '@/components/Tile';
import { themeIds } from '@/cosmetics/themes';
import type { ThemeId } from '@/cosmetics/themes';
import { colors, leatherButton, room } from '@/theme';
import { useT } from '@/i18n';
import { cardId } from '@gur/pishpirik';
import { tileId } from '@gur/engine';

export default function ThemePreview() {
  const t = useT();
  const [themeId, setThemeId] = useState<ThemeId>('classic');
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.max(32, Math.min(78, Math.floor((width - insets.left - insets.right - 64) / 5)));
  return (
    <ScrollView
      style={{ flex: 1, ...room }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 24,
        paddingHorizontal: 16,
        gap: 16,
        alignItems: 'center',
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        style={{ ...leatherButton, padding: 10, borderRadius: 10 }}
      >
        <Text style={{ color: colors.text }}>{t.common.back}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={{ color: colors.accentLight, fontSize: 24, fontWeight: '700' }}>
        {t.cosmetics.title}
      </Text>
      <Text style={{ color: colors.textMuted, textAlign: 'center' }}>{t.cosmetics.note}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {themeIds.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: id === themeId }}
            onPress={() => setThemeId(id)}
            style={{
              ...leatherButton,
              borderRadius: 10,
              padding: 10,
              borderColor: id === themeId ? colors.accentLight : colors.panelEdge,
            }}
          >
            <Text style={{ color: colors.text }}>{t.cosmetics.names[id]}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ color: colors.text, fontSize: 20 }}>Pishpirik</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
        {[cardId('spades', 1), cardId('hearts', 7), cardId('clubs', 10), cardId('diamonds', 13)].map((id) => (
          <Card key={id} id={id} width={cardWidth} themeId={themeId} />
        ))}
        <Card width={cardWidth} themeId={themeId} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
        {[cardId('hearts', 2), cardId('clubs', 7), cardId('spades', 10), cardId('diamonds', 11)].map((id) => (
          <Card key={id} id={id} width={32} themeId={themeId} />
        ))}
        <Card width={32} themeId={themeId} />
      </View>
      <Text style={{ color: colors.text, fontSize: 20 }}>Gur</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {[tileId('red', 3), tileId('blue', 7), tileId('black', 11), tileId('yellow', 13), 104].map((id) => (
          <Tile key={id} id={id} width={Math.min(cardWidth, 48)} themeId={themeId} />
        ))}
      </View>
    </ScrollView>
  );
}

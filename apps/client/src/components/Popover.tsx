import type { ReactNode } from 'react';
import type { ModalProps } from 'react-native';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { FreshCover } from './FreshCover';
import { CloseIcon } from './icons';
import { colors, leatherPanel, serif } from '@/theme';
import { useT } from '@/i18n';

/** Every way a phone can be held (see the Modal below). */
export const ALL_ORIENTATIONS: ModalProps['supportedOrientations'] = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
];

type Props = {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Where it hangs: under the buttons at the top right (the default), or in the middle of the screen. */
  place?: 'topRight' | 'centre';
  testID?: string;
};

/**
 * A panel over the screen: the profile, friends and messages under their buttons at the top
 * right, or a box in the middle (the bots options). A tap beside it, the close button, or the
 * back button (Escape in a browser) closes it.
 */
export function Popover({ title, open, onClose, children, place = 'topRight', testID }: Props) {
  const t = useT();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // On a low screen (a phone on its side) the panel starts near the top, to have room, and one in the middle is
  // wider too: with fewer lines, its button at the end is in view.
  const low = screen.height < 520;
  const width = Math.min(low && place === 'centre' ? 620 : 400, screen.width - 24);
  const top = low
    ? insets.top + 12
    : place === 'topRight'
      ? insets.top + 64
      : Math.max(insets.top + 24, screen.height * 0.12);
  // Closed, it is gone at once: no fading out. A screen left in the same moment (Start the game,
  // Find a table) keeps whatever it was doing until it is shown again, and a panel still fading
  // out would then flash over it on the way back.
  if (!open) return null;
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      // On an iPhone a Modal allows only portrait unless told otherwise, and the app turns both
      // ways (app.json's "orientation"): opened sideways with no orientation in common, iOS ends
      // the app at once. It takes whatever way the phone is held.
      supportedOrientations={ALL_ORIENTATIONS}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel={t.common.close}
        testID="popover-backdrop"
      />
      <View
        style={[
          styles.panel,
          { width, top, maxHeight: screen.height - top - insets.bottom - 16 },
          place === 'topRight'
            ? // Under the buttons: the first screen's content is at most 960 wide, centred, with 20 to spare.
              { right: Math.max(12 + insets.right, (screen.width - 960) / 2 + 20) }
            : { left: (screen.width - width) / 2 },
        ]}
        accessibilityViewIsModal
        testID={testID}
      >
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.closeNamed(title)}
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <CloseIcon size={16} />
          </Pressable>
        </View>
        {/* On an iPhone the keyboard lies over the screen: the panel scrolls what is typed in up over it. */}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.body}
        >
          {children}
        </ScrollView>
      </View>
      <FreshCover />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6, 5, 4, 0.6)' },
  panel: {
    position: 'absolute',
    borderRadius: 18,
    overflow: 'hidden',
    ...leatherPanel,
    boxShadow: '0px 18px 40px rgba(0, 0, 0, 0.6), inset 0px 1px 0px rgba(255, 240, 210, 0.08)',
    elevation: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  title: { color: colors.accentLight, fontSize: 21, fontWeight: '700', fontFamily: serif },
  close: { padding: 6, borderRadius: 14 },
  pressed: { opacity: 0.6 },
  body: { padding: 16, paddingTop: 8, gap: 12 },
});

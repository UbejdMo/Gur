import { useEffect, useEffectEvent } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * A sheet lying over a screen, while it is open: Android's Back closes the sheet, and not the screen under it.
 * (A `Modal`, such as `Popover`, says so itself with `onRequestClose`. Only Android has this button.)
 */
export function useBackCloses(open: boolean, close: () => void) {
  const pressed = useEffectEvent(() => {
    close();
    return true;
  });
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return;
    // The last to ask to be told is told first, so before the navigator, which would leave the screen.
    const back = BackHandler.addEventListener('hardwareBackPress', () => pressed());
    return () => back.remove();
  }, [open]);
}

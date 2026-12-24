// A phone has no `navigator.clipboard`: there the Copy buttons did nothing. (In a browser: copyText.ts.)
import * as Clipboard from 'expo-clipboard';

/** Puts text on the phone's clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(text);
  } catch {
    return false;
  }
}

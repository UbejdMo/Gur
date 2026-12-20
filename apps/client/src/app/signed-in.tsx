import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { room } from '@/theme';

/**
 * The phone app's address a sign-in comes back to (`signInOnPhone` in supabaseBackend.ts). The
 * phone's sign-in sheet takes the address itself; if the phone also opens it as a link (Android
 * can), it leads straight back to where the player was.
 */
export default function SignedIn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return <View style={styles.room} />;
}

const styles = StyleSheet.create({ room: { flex: 1, ...room } });

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Invites } from '@/components/Invites';
import { RewardToast } from '@/components/RewardToast';

export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      {/* Over every screen: invitations from friends reach you wherever you are. */}
      <Invites />
      {/* What a game just paid you: coins, a new title, achievements. */}
      <RewardToast />
      <StatusBar style="light" />
    </>
  );
}

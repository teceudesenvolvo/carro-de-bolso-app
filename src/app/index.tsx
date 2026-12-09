import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAppStore } from '@/stores/app-store';
import { colors } from '@/theme';

export default function IndexRoute() {
  const done = useAppStore((state) => state.onboardingDone);
  const uid = useAppStore((state) => state.uid);
  const authInitialized = useAppStore((state) => state.authInitialized);
  const hydrated = useAppStore.persist.hasHydrated();
  if (!hydrated || !authInitialized) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.highlight} /></View>;
  if (!done) return <Redirect href="/onboarding" />;
  if (!uid) return <Redirect href="/auth" />;
  return <Redirect href="/(tabs)" />;
}

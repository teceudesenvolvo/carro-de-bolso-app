import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import '@/config/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/config/firebase';
import { useAppStore } from '@/stores/app-store';
import { colors } from '@/theme';

export default function RootLayout() {
  const setAuthUser = useAppStore((state) => state.setAuthUser);
  const storedUid = useAppStore((state) => state.uid);
  const uid = storedUid ?? auth?.currentUser?.uid ?? null;
  const authInitialized = useAppStore((state) => state.authInitialized);
  const segments = useSegments();

  useEffect(() => {
    if (!auth) {
      setAuthUser(null);
      return;
    }
    return onAuthStateChanged(auth, (user) => setAuthUser(user));
  }, [setAuthUser]);

  useEffect(() => {
    void import('expo-notifications').then((Notifications) => {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }).catch(() => undefined);
  }, []);

  const isPublicRoute = ['index', 'auth', 'onboarding', 'fuel-prices'].includes(segments[0]);

  if (!authInitialized) {
    return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.highlight} /></View>;
  }
  if (!uid && !isPublicRoute) return <Redirect href="/auth" />;
  return <>
    <StatusBar style="light" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="fuel-prices" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="auth" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="partner" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="services/[placeId]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="partner-admin/new-customer" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="partner-admin/new-quote" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="partner-admin/new-payment" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="vehicle/new" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="vehicle/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="vehicle/maintenance" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="vehicle/history" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="expense/new" options={{ animation: 'slide_from_right' }} />
    </Stack>
  </>;
}

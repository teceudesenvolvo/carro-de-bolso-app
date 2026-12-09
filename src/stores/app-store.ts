import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Remove the previous local-only demo session and sample vehicle selection.
void AsyncStorage.removeItem('carro-de-bolso-app').catch(() => undefined);

type AppState = {
  onboardingDone: boolean;
  authInitialized: boolean;
  uid: string | null;
  userName: string;
  completeOnboarding: () => void;
  setAuthUser: (user: { uid: string; displayName: string | null; email: string | null } | null) => void;
};

export const useAppStore = create<AppState>()(persist((set) => ({
  onboardingDone: false,
  authInitialized: false,
  uid: null,
  userName: '',
  completeOnboarding: () => set({ onboardingDone: true }),
  setAuthUser: (user) => set({
    authInitialized: true,
    uid: user?.uid ?? null,
    userName: user?.displayName?.trim() || user?.email?.split('@')[0] || '',
    ...(user ? { onboardingDone: true } : {}),
  }),
}), {
  name: 'carro-de-bolso-app-v2',
  storage: createJSONStorage(() => AsyncStorage),
  partialize: (state) => ({ onboardingDone: state.onboardingDone }) as AppState,
}));

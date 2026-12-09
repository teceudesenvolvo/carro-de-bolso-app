import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getFunctions, type Functions } from 'firebase/functions';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FirebaseAuthSDK from 'firebase/auth';

// Firebase publishes this runtime helper from its React Native entry point;
// its shared TypeScript declarations currently omit it.
const getReactNativePersistence = (FirebaseAuthSDK as unknown as {
  getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
}).getReactNativePersistence;

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let functions: Functions | null = null;
if (firebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(config);
  if (Platform.OS === 'web') {
    auth = getAuth(app);
  } else {
    try {
      auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
    } catch (error) {
      if ((error as { code?: string }).code !== 'auth/already-initialized') throw error;
      auth = getAuth(app);
    }
  }
  db = getFirestore(app); storage = getStorage(app); functions = getFunctions(app, 'southamerica-east1');
}

/** Firebase Analytics is browser-only here; native apps need a native SDK integration. */
export const analyticsReady = Platform.OS === 'web' && app
  ? import('firebase/analytics').then(async ({ getAnalytics, isSupported }) => await isSupported() ? getAnalytics(app!) : null)
  : Promise.resolve(null);
export { app, auth, db, storage, functions };

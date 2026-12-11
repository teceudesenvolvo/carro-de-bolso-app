import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { CalendarDays, Home, Sparkles, UserRound, Wrench } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '@/theme';

const items = [ { name: 'index', label: 'Início', icon: Home }, { name: 'maintenance', label: 'Manutenções', icon: CalendarDays }, { name: 'services', label: 'Serviços', icon: Sparkles }, { name: 'tools', label: 'Ferramentas', icon: Wrench }, { name: 'profile', label: 'Perfil', icon: UserRound } ] as const;
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const [reduceTransparency, setReduceTransparency] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduceTransparency).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => subscription.remove();
  }, []);
  const liquidGlass = Platform.OS === 'ios' && !reduceTransparency && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  const tabBackground = () => {
    if (reduceTransparency) return <View style={styles.solidBackground} />;
    if (liquidGlass) return <GlassView glassEffectStyle="regular" tintColor="rgba(8,28,19,0.34)" style={styles.glassBackground} />;
    return <BlurView intensity={65} tint="dark" style={styles.blurBackground} />;
  };
  return <Tabs screenOptions={{ headerShown: false, tabBarShowLabel: true, tabBarActiveTintColor: colors.highlight, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontSize: 9, fontWeight: '600', marginBottom: 3 }, tabBarStyle: [styles.bar, { bottom: Math.max(insets.bottom, 8) }], tabBarBackground: tabBackground }}>{items.map(({ name, label, icon: Icon }) => <Tabs.Screen key={name} name={name} options={{ title: label, tabBarIcon: ({ color, focused }) => <View style={[styles.iconWrap, focused && styles.iconActive]}><Icon size={19} color={color} strokeWidth={focused ? 2.4 : 1.8} /></View> }} />)}<Tabs.Screen name="garage" options={{ href: null }} /><Tabs.Screen name="fuel-prices" options={{ href: null }} /></Tabs>;
}
const styles = StyleSheet.create({ bar: { position: 'absolute', left: 16, right: 16, height: 68, borderRadius: radius.xl, borderTopWidth: 1, borderWidth: 1, borderColor: 'rgba(235,255,244,0.19)', backgroundColor: 'transparent', paddingBottom: 5, paddingTop: 7 }, glassBackground: { ...StyleSheet.absoluteFill, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: 'rgba(5,24,16,0.28)' }, blurBackground: { ...StyleSheet.absoluteFill, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: 'rgba(7,26,18,0.38)' }, solidBackground: { ...StyleSheet.absoluteFill, borderRadius: radius.xl, backgroundColor: '#0A2118' }, iconWrap: { width: 38, height: 31, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, iconActive: { backgroundColor: 'rgba(185,243,206,0.12)' } });

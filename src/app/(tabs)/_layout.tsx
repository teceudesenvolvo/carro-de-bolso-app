import { Tabs } from 'expo-router';
import { BlurView } from 'expo-blur';
import { Home, Wrench, Sparkles, CarFront, UserRound } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';
import { colors, radius } from '@/theme';

const items = [ { name: 'index', label: 'Início', icon: Home }, { name: 'garage', label: 'Garagem', icon: CarFront }, { name: 'services', label: 'Serviços', icon: Sparkles }, { name: 'tools', label: 'Ferramentas', icon: Wrench }, { name: 'profile', label: 'Perfil', icon: UserRound } ] as const;
export default function TabLayout() {
 return <Tabs screenOptions={{ headerShown: false, tabBarShowLabel: true, tabBarActiveTintColor: colors.highlight, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontSize: 9, fontWeight: '600', marginBottom: 3 }, tabBarStyle: styles.bar, tabBarBackground: () => Platform.OS === 'ios' ? <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} /> : <View style={styles.androidBackground} /> }}>{items.map(({ name, label, icon: Icon }) => <Tabs.Screen key={name} name={name} options={{ title: label, tabBarIcon: ({ color, focused }) => <View style={[styles.iconWrap, focused && styles.iconActive]}><Icon size={19} color={color} strokeWidth={focused ? 2.4 : 1.8} /></View> }} />)}</Tabs>;
}
const styles = StyleSheet.create({ bar: { position: 'absolute', left: 16, right: 16, bottom: 12, height: 68, borderRadius: radius.xl, borderTopWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(10,32,23,0.9)', paddingBottom: 5, paddingTop: 7, overflow: 'hidden' }, androidBackground: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(10,32,23,0.97)' }, iconWrap: { width: 38, height: 31, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, iconActive: { backgroundColor: 'rgba(185,243,206,0.12)' } });

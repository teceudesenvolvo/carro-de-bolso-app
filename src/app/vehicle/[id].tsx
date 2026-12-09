import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, CalendarDays, CarFront, Gauge, Hash } from 'lucide-react-native';
import { Label, Surface } from '@/components/ui';
import { getVehicle, type VehicleRecord } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, spacing } from '@/theme';

export default function VehicleDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useAppStore((state) => state.uid);
  const [vehicle, setVehicle] = useState<VehicleRecord | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid || !id) { setLoading(false); return; }
    void getVehicle(uid, id).then(setVehicle).catch(() => setVehicle(null)).finally(() => setLoading(false));
  }, [uid, id]);
  return <ScrollView style={styles.root} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic"><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><ArrowLeft color={colors.text} size={20} /></Pressable>
    {loading ? <ActivityIndicator color={colors.highlight} /> : vehicle ? <><Label style={styles.eyebrow}>MINHA GARAGEM</Label><Label style={styles.title}>{vehicle.make} {vehicle.model}</Label><Label style={styles.subtitle}>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ''}</Label><Surface style={styles.data}><Info icon={<Gauge color={colors.highlight} size={18} />} title="Quilometragem" value={`${vehicle.currentOdometer.toLocaleString('pt-BR')} km`} /><Info icon={<CalendarDays color={colors.highlight} size={18} />} title="Ano/modelo" value={vehicle.year} />{vehicle.plate ? <Info icon={<Hash color={colors.highlight} size={18} />} title="Placa" value={vehicle.plate} /> : null}</Surface></> : <Surface style={styles.data}><CarFront color={colors.highlight} size={22} /><Label style={styles.subtitle}>Veículo não encontrado na sua conta.</Label></Surface>}
  </ScrollView>;
}
function Info({ icon, title, value }: { icon: React.ReactNode; title: string; value: string }) { return <View style={styles.row}>{icon}<View style={{ flex: 1 }}><Label style={styles.rowTitle}>{title}</Label><Label style={styles.rowValue}>{value}</Label></View></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 50, gap: 13 }, back: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 8 }, eyebrow: { color: colors.highlight, fontSize: 9, letterSpacing: 1.4, fontWeight: '800' }, title: { fontSize: 29, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 12 }, data: { gap: 16, marginTop: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, rowTitle: { fontSize: 10, color: colors.muted }, rowValue: { fontSize: 13, fontWeight: '700', marginTop: 3 } });

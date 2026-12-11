import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowRight, CalendarDays, CarFront, CircleDollarSign, Gauge, Hash, Wrench } from 'lucide-react-native';
import { Label, PageHeader, Surface } from '@/components/ui';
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
  return <ScrollView style={styles.root} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
    {loading ? <><PageHeader onBack={() => router.back()} eyebrow="MINHA GARAGEM" title="Seu veículo" /><ActivityIndicator color={colors.highlight} /></> : vehicle ? <><PageHeader onBack={() => router.back()} eyebrow="MINHA GARAGEM" title={`${vehicle.make} ${vehicle.model}`} subtitle={`${vehicle.year}${vehicle.color ? ` · ${vehicle.color}` : ''}`} /><Surface style={styles.data}><Info icon={<Gauge color={colors.highlight} size={18} />} title="Quilometragem" value={`${vehicle.currentOdometer.toLocaleString('pt-BR')} km`} /><Info icon={<CalendarDays color={colors.highlight} size={18} />} title="Ano/modelo" value={vehicle.year} />{vehicle.plate ? <Info icon={<Hash color={colors.highlight} size={18} />} title="Placa" value={vehicle.plate} /> : null}{typeof vehicle.fipeValue === 'number' ? <Info icon={<CircleDollarSign color={colors.highlight} size={18} />} title={`${vehicle.fipeLevel === 'probable' ? 'FIPE · versão provável' : 'Tabela FIPE'}${vehicle.fipeReference ? ` · ${vehicle.fipeReference}` : ''}`} value={`${vehicle.fipeValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}${vehicle.fipeCode ? ` · ${vehicle.fipeCode}` : ''}${vehicle.fipeVersion ? ` · ${vehicle.fipeVersion}` : ''}`} /> : null}</Surface><Pressable accessibilityRole="button" onPress={() => router.push(`/vehicle/maintenance?id=${vehicle.id}`)}><Surface style={styles.maintenance}><View style={styles.maintenanceIcon}><Wrench size={18} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.maintenanceTitle}>Manutenções</Label><Label style={styles.subtitle}>{Array.isArray(vehicle.maintenancePlan?.items) ? 'Plano Carpedia e lembretes' : 'Planeje revisões e lembretes'}</Label></View><ArrowRight size={17} color={colors.muted} /></Surface></Pressable></> : <><PageHeader onBack={() => router.back()} eyebrow="MINHA GARAGEM" title="Veículo" /><Surface style={styles.data}><CarFront color={colors.highlight} size={22} /><Label style={styles.subtitle}>Veículo não encontrado na sua conta.</Label></Surface></>}
  </ScrollView>;
}
function Info({ icon, title, value }: { icon: React.ReactNode; title: string; value: string }) { return <View style={styles.row}>{icon}<View style={{ flex: 1 }}><Label style={styles.rowTitle}>{title}</Label><Label style={styles.rowValue}>{value}</Label></View></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 20, gap: 13 }, subtitle: { color: colors.muted, fontSize: 12 }, data: { gap: 16, marginTop: 12 }, maintenance: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 10 }, maintenanceIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(185,243,206,0.1)' }, maintenanceTitle: { fontSize: 13, fontWeight: '800' }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, rowTitle: { fontSize: 10, color: colors.muted }, rowValue: { fontSize: 13, fontWeight: '700', marginTop: 3 } });

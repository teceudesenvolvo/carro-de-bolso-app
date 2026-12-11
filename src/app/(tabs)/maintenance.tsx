import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AlertCircle, CalendarDays, CarFront, ChevronRight, Wrench } from 'lucide-react-native';
import { Button, Label, PageHeader, Surface } from '@/components/ui';
import { subscribeVehicles, type VehicleRecord } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, spacing } from '@/theme';

export default function MaintenanceTabScreen() {
  const uid = useAppStore((state) => state.uid);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    if (!uid) { setVehicles([]); setLoading(false); return; }
    setLoading(true);
    return subscribeVehicles(uid, (items) => { setVehicles(items); setLoading(false); setError(''); }, (cause) => { setError(cause.message); setLoading(false); });
  }, [uid]));

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">
    <PageHeader onBack={() => router.back()} eyebrow="CUIDADO DO VEÍCULO" title="Manutenções" subtitle="Acompanhe planos e programações por veículo." />
    {loading ? <Surface style={styles.state}><ActivityIndicator color={colors.highlight} /><Label style={styles.stateText}>Carregando veículos…</Label></Surface> : null}
    {!loading && error ? <Surface style={styles.state}><AlertCircle size={22} color={colors.red} /><Label style={styles.stateTitle}>Não foi possível carregar</Label><Label style={styles.stateText}>{error}</Label></Surface> : null}
    {!loading && !error && !uid ? <Surface style={styles.state}><Wrench size={24} color={colors.highlight} /><Label style={styles.stateTitle}>Entre para organizar manutenções</Label><Label style={styles.stateText}>Entre na sua conta para abrir o plano e salvar lembretes por veículo.</Label><Button title="Entrar" onPress={() => router.push('/auth')} /></Surface> : null}
    {!loading && !error && uid && vehicles.length === 0 ? <Surface style={styles.state}><CarFront size={24} color={colors.highlight} /><Label style={styles.stateTitle}>Adicione um veículo primeiro</Label><Label style={styles.stateText}>Cada veículo tem seu próprio plano e programação de manutenção.</Label><Button title="Adicionar veículo" onPress={() => router.push('/vehicle/new')} /></Surface> : null}
    {!loading && !error && vehicles.length > 0 ? <>
      <View style={styles.section}><CalendarDays size={16} color={colors.highlight} /><Label style={styles.sectionTitle}>Sua garagem</Label></View>
      {vehicles.map((vehicle) => {
        const hasPlan = Array.isArray(vehicle.maintenancePlan?.items) && vehicle.maintenancePlan.items.length > 0;
        return <Pressable key={vehicle.id} accessibilityRole="button" accessibilityLabel={`Abrir manutenções de ${vehicle.make} ${vehicle.model}`} onPress={() => router.push(`/vehicle/maintenance?id=${vehicle.id}`)} style={({ pressed }) => pressed ? { opacity: 0.82 } : undefined}>
          <Surface style={styles.vehicle}><View style={styles.vehicleIcon}><Wrench size={18} color={colors.highlight} /></View><View style={styles.vehicleCopy}><Label style={styles.vehicleName}>{vehicle.make} {vehicle.model}</Label><Label style={styles.vehicleMeta}>{vehicle.year}{vehicle.plate ? ` · ${vehicle.plate}` : ''}</Label><Label style={styles.vehicleStatus}>{hasPlan ? 'Plano e lembretes disponíveis' : 'Configure plano ou lembretes'}</Label></View><ChevronRight size={16} color={colors.muted} /></Surface>
        </Pressable>;
      })}
    </> : null}
    <View style={{ height: 100 }} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingTop: 18, gap: 14 },
  state: { minHeight: 150, gap: 10, alignItems: 'center', justifyContent: 'center' },
  stateTitle: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  sectionTitle: { fontSize: 13, fontWeight: '800' },
  vehicle: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 11 },
  vehicleIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' },
  vehicleCopy: { flex: 1, gap: 3 },
  vehicleName: { fontSize: 12, fontWeight: '800' },
  vehicleMeta: { color: colors.muted, fontSize: 9 },
  vehicleStatus: { color: colors.highlight, fontSize: 9, marginTop: 2 },
});

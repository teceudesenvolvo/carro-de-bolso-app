import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AlertCircle, CarFront, ChevronRight, Gauge, Plus } from 'lucide-react-native';
import { Button, Label, SectionTitle, Surface } from '@/components/ui';
import { subscribeVehicles, type VehicleRecord } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

export default function GarageScreen() {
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
    <View style={styles.top}><View><Label style={styles.eyebrow}>SEUS VEÍCULOS</Label><Label style={styles.title}>Garagem</Label></View><Pressable accessibilityRole="button" accessibilityLabel="Adicionar veículo" onPress={() => router.push('/vehicle/new')} style={styles.add}><Plus size={20} color={colors.background} /></Pressable></View>
    <Label style={styles.subtitle}>Seus veículos salvos na sua conta.</Label>
    {!uid ? <Surface style={styles.state}><CarFront size={22} color={colors.highlight} /><Label style={styles.stateTitle}>Entre para salvar sua garagem</Label><Label style={styles.stateText}>Acesse sua conta para cadastrar e consultar seus veículos.</Label><Button title="Entrar" onPress={() => router.push('/auth')} /></Surface> : null}
    {uid && loading ? <View style={styles.loading}><ActivityIndicator color={colors.highlight} /><Label style={styles.stateText}>Carregando sua garagem…</Label></View> : null}
    {uid && error ? <Surface style={styles.state}><AlertCircle size={22} color={colors.red} /><Label style={styles.stateTitle}>Não foi possível carregar</Label><Label style={styles.stateText}>{error}</Label></Surface> : null}
    {uid && !loading && !error && vehicles.length === 0 ? <Surface style={styles.state}><CarFront size={24} color={colors.highlight} /><Label style={styles.stateTitle}>Sua garagem está vazia</Label><Label style={styles.stateText}>Adicione seu primeiro veículo para começar a organizar seus dados.</Label><Button title="Cadastrar veículo" icon={<Plus size={16} color={colors.background} />} onPress={() => router.push('/vehicle/new')} /></Surface> : null}
    {vehicles.length > 0 ? <><SectionTitle title="Veículos" action={`${vehicles.length} cadastrado${vehicles.length === 1 ? '' : 's'}`} />{vehicles.map((vehicle) => <Pressable key={vehicle.id} accessibilityRole="button" onPress={() => router.push(`/vehicle/${vehicle.id}`)}><Surface style={styles.vehicle}><View style={styles.vehicleIcon}><CarFront size={21} color={colors.highlight} /></View><View style={styles.vehicleCopy}><Label style={styles.vehicleName}>{vehicle.make} {vehicle.model}</Label><Label style={styles.vehicleMeta}>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ''}</Label><View style={styles.odometer}><Gauge size={12} color={colors.muted} /><Label style={styles.vehicleMeta}>{vehicle.currentOdometer.toLocaleString('pt-BR')} km</Label></View>{vehicle.plate ? <Label style={styles.plate}>{vehicle.plate}</Label> : null}</View><ChevronRight size={17} color={colors.muted} /></Surface></Pressable>)}</> : null}
    {uid && vehicles.length > 0 ? <Button title="Adicionar outro veículo" secondary icon={<Plus size={16} color={colors.highlight} />} onPress={() => router.push('/vehicle/new')} /> : null}
    <View style={{ height: 100 }} />
  </ScrollView>;
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 18, gap: 14 }, top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, eyebrow: { color: colors.highlight, fontSize: 10, fontWeight: '800', letterSpacing: 1.7 }, title: { fontSize: 30, fontWeight: '800', letterSpacing: -1, marginTop: 4 }, subtitle: { color: colors.muted, fontSize: 11, marginTop: -8 }, add: { width: 42, height: 42, borderRadius: 15, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' }, state: { gap: 10, alignItems: 'center', paddingVertical: 22 }, stateTitle: { fontSize: 14, fontWeight: '700', textAlign: 'center' }, stateText: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17 }, loading: { alignItems: 'center', gap: 9, padding: 22 }, vehicle: { flexDirection: 'row', alignItems: 'center', gap: 12 }, vehicleIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, vehicleCopy: { flex: 1, gap: 4 }, vehicleName: { fontSize: 14, fontWeight: '800' }, vehicleMeta: { color: colors.muted, fontSize: 10 }, odometer: { flexDirection: 'row', alignItems: 'center', gap: 5 }, plate: { color: colors.highlight, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
});

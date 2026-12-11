import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ArrowRight, CarFront, ChevronRight, CircleGauge, Fuel, Plus, Sparkles, Wrench } from 'lucide-react-native';
import { Label, SectionTitle, Surface } from '@/components/ui';
import { subscribeExpenses, subscribeVehicles, type ExpenseRecord, type VehicleRecord } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export default function HomeScreen() {
  const uid = useAppStore((state) => state.uid);
  const name = useAppStore((state) => state.userName);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  useFocusEffect(useCallback(() => {
    if (!uid) { setVehicles([]); setExpenses([]); setLoading(false); return; }
    setLoading(true);
    let loadedVehicles = false; let loadedExpenses = false;
    const finishLoading = () => { if (loadedVehicles && loadedExpenses) setLoading(false); };
    const unsubscribeVehicles = subscribeVehicles(uid, (items) => { setVehicles(items); loadedVehicles = true; finishLoading(); }, () => { loadedVehicles = true; finishLoading(); });
    const unsubscribeExpenses = subscribeExpenses(uid, (items) => { setExpenses(items); loadedExpenses = true; finishLoading(); }, () => { loadedExpenses = true; finishLoading(); });
    return () => { unsubscribeVehicles(); unsubscribeExpenses(); };
  }, [uid]));
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthExpenses = useMemo(() => expenses.filter((item) => item.date.startsWith(currentMonth)), [expenses, currentMonth]);
  const spentCents = monthExpenses.reduce((sum, item) => sum + item.amountCents, 0);
  const vehicle = vehicles[0];

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">
    <View style={styles.header}><View><Label style={styles.greeting}>{name ? `OLÁ, ${name.toLocaleUpperCase('pt-BR')}` : 'CARRO DE BOLSO'} <Sparkles size={12} color={colors.highlight} /></Label><Label style={styles.title}>Seu carro em dia.</Label><Label style={styles.subtitle}>Informações salvas na sua conta.</Label></View></View>
    <SectionTitle title="Sua garagem" action="Ver garagem" onAction={() => router.push('/(tabs)/garage')} />
    {loading ? <Surface style={styles.state}><ActivityIndicator color={colors.highlight} /><Label style={styles.muted}>Carregando seus dados…</Label></Surface> : vehicle ? <Pressable accessibilityRole="button" onPress={() => router.push(`/vehicle/${vehicle.id}`)}><Surface style={styles.vehicle}><View style={styles.carIcon}><CarFront size={24} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.vehicleTitle}>{vehicle.make} {vehicle.model}</Label><Label style={styles.muted}>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ''}</Label><Label style={styles.muted}>{vehicle.currentOdometer.toLocaleString('pt-BR')} km rodados</Label></View><ChevronRight size={17} color={colors.muted} /></Surface></Pressable> : <Surface style={styles.empty}><CarFront size={23} color={colors.highlight} /><Label style={styles.emptyTitle}>{uid ? 'Sua garagem está vazia' : 'Entre para salvar seus dados'}</Label><Label style={styles.muted}>{uid ? 'Cadastre seu veículo para acompanhar tudo em um só lugar.' : 'Crie uma conta ou entre para começar a usar sua garagem.'}</Label><Pressable accessibilityRole="button" onPress={() => uid ? router.push('/vehicle/new') : router.push('/auth')} style={styles.action}><Label style={styles.actionText}>{uid ? 'Cadastrar veículo' : 'Entrar ou criar conta'}</Label><ArrowRight size={15} color={colors.highlight} /></Pressable></Surface>}

    <SectionTitle title="Despesas deste mês" action="Registrar" onAction={() => router.push('/expense/new')} />
    <Surface style={styles.expenses}><View style={styles.expensesTop}><View><Label style={styles.caption}>TOTAL REGISTRADO</Label><Label style={styles.amount}>{money(spentCents)}</Label><Label style={styles.muted}>{monthExpenses.length ? `${monthExpenses.length} lançamento${monthExpenses.length === 1 ? '' : 's'}` : 'Nenhuma despesa registrada'}</Label></View><View style={styles.expenseIcon}><CircleGauge size={20} color={colors.highlight} /></View></View>
      {monthExpenses.slice(0, 3).map((expense) => <View key={expense.id} style={styles.expenseRow}><View style={{ flex: 1 }}><Label style={styles.expenseTitle}>{expense.category}</Label><Label style={styles.muted}>{expense.description || expense.date}</Label></View><Label style={styles.expenseAmount}>{money(expense.amountCents)}</Label></View>)}
      <Pressable accessibilityRole="button" onPress={() => router.push('/expense/new')} style={styles.addExpense}><Plus size={15} color={colors.highlight} /><Label style={styles.actionText}>Adicionar despesa</Label></Pressable>
    </Surface>

    <SectionTitle title="Acesso rápido" />
    <View style={styles.quickGrid}><QuickAction icon={<Fuel size={18} color={colors.highlight} />} title="Preços de combustível" onPress={() => router.push('/(tabs)/fuel-prices')} /><QuickAction icon={<Wrench size={18} color={colors.highlight} />} title="Serviços próximos" onPress={() => router.push('/(tabs)/services')} /><QuickAction icon={<Plus size={18} color={colors.highlight} />} title="Registrar despesa" onPress={() => router.push('/expense/new')} /><QuickAction icon={<CarFront size={18} color={colors.highlight} />} title="Adicionar veículo" onPress={() => router.push('/vehicle/new')} /></View>
    {!uid ? <Pressable accessibilityRole="button" onPress={() => router.push('/auth')} style={styles.signIn}><Label style={styles.signInText}>Entre para sincronizar sua garagem</Label><ArrowRight size={15} color={colors.background} /></Pressable> : null}
    <View style={{ height: 100 }} />
  </ScrollView>;
}
function QuickAction({ icon, title, onPress }: { icon: React.ReactNode; title: string; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={styles.quickAction}><View style={styles.quickIcon}>{icon}</View><Label style={styles.quickText}>{title}</Label></Pressable>; }

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { paddingHorizontal: spacing.md, paddingTop: 18, gap: 14 }, header: { marginBottom: 3 }, greeting: { color: colors.highlight, fontSize: 9, letterSpacing: 1.1, fontWeight: '800' }, title: { fontSize: 29, fontWeight: '800', letterSpacing: -1, marginTop: 6 }, subtitle: { color: colors.muted, fontSize: 11, marginTop: 4 }, state: { minHeight: 78, alignItems: 'center', justifyContent: 'center', gap: 8 }, vehicle: { flexDirection: 'row', gap: 12, alignItems: 'center' }, carIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, vehicleTitle: { fontSize: 14, fontWeight: '800', marginBottom: 4 }, muted: { color: colors.muted, fontSize: 10, lineHeight: 15 }, empty: { alignItems: 'center', gap: 8 }, emptyTitle: { fontSize: 13, fontWeight: '700' }, action: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5 }, actionText: { color: colors.highlight, fontSize: 10, fontWeight: '700' }, expenses: { padding: 14 }, expensesTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, caption: { color: colors.muted, fontSize: 8, letterSpacing: 0.7, fontWeight: '700' }, amount: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, marginTop: 5 }, expenseIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, expenseRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 11, marginTop: 10, borderTopWidth: 1, borderColor: colors.border }, expenseTitle: { fontSize: 10, fontWeight: '700' }, expenseAmount: { fontSize: 11, fontWeight: '800' }, addExpense: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 11, marginTop: 10, borderTopWidth: 1, borderColor: colors.border }, quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, quickAction: { width: '48%', minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: radius.md, paddingHorizontal: 10, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border }, quickIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: 'rgba(185,243,206,0.09)', alignItems: 'center', justifyContent: 'center' }, quickText: { flex: 1, fontSize: 9, fontWeight: '700' }, signIn: { minHeight: 47, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, borderRadius: radius.md, backgroundColor: colors.primary, marginTop: 5 }, signInText: { color: colors.background, fontWeight: '800', fontSize: 11 } });

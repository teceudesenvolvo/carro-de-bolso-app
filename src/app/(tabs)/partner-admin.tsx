import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, BadgeDollarSign, Building2, CalendarClock, ChevronRight, ClipboardList, CreditCard, Plus, Search, Users } from 'lucide-react-native';
import { Label, SectionTitle, Surface } from '@/components/ui';
import { subscribePartnerCustomers, subscribePartnerQuotes, subscribePartnerSales, type PartnerCustomerRecord, type PartnerQuoteRecord, type PartnerSaleRecord } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PartnerAdminScreen() {
  const uid = useAppStore((state) => state.uid);
  const [tab, setTab] = useState<'Visão geral' | 'Clientes' | 'Orçamentos' | 'Vendas'>('Visão geral');
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<PartnerCustomerRecord[]>([]);
  const [quotes, setQuotes] = useState<PartnerQuoteRecord[]>([]);
  const [sales, setSales] = useState<PartnerSaleRecord[]>([]);
  const [loadError, setLoadError] = useState('');
  useFocusEffect(useCallback(() => {
    if (!uid) { setCustomers([]); setQuotes([]); setSales([]); return; }
    const handleError = (error: Error) => setLoadError(error.message);
    const stopCustomers = subscribePartnerCustomers(uid, setCustomers, handleError);
    const stopQuotes = subscribePartnerQuotes(uid, setQuotes, handleError);
    const stopSales = subscribePartnerSales(uid, setSales, handleError);
    return () => { stopCustomers(); stopQuotes(); stopSales(); };
  }, [uid]));
  const pendingQuotes = quotes.filter((quote) => quote.status === 'Enviado').length;
  const pendingSales = sales.filter((sale) => sale.status === 'Pendente').length;
  const paidSalesCents = sales.filter((sale) => sale.status === 'Paga').reduce((sum, sale) => sum + sale.amountCents, 0);

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
    <View style={styles.header}><View style={styles.brand}><View style={styles.brandIcon}><Building2 size={18} color={colors.background} /></View><View><Label style={styles.eyebrow}>ÁREA DO PARCEIRO</Label><Label style={styles.title}>Painel da oficina</Label></View></View><Pressable accessibilityRole="button" accessibilityLabel="Abrir cadastro de destaque" onPress={() => router.push('/partner')} style={styles.headerButton}><ChevronRight color={colors.highlight} size={17} /></Pressable></View>
    <Surface style={styles.setup}><BadgeDollarSign size={17} color={colors.amber} /><View style={{ flex: 1 }}><Label style={styles.setupTitle}>Dados da sua conta</Label><Label style={styles.setupText}>Clientes, orçamentos e registros de venda são salvos no Firestore. Registrar uma cobrança não inicia pagamento Pix/cartão.</Label></View></Surface>
    {loadError ? <Label style={styles.rowDetail}>Não foi possível sincronizar: {loadError}</Label> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{(['Visão geral', 'Clientes', 'Orçamentos', 'Vendas'] as const).map((item) => <Pressable key={item} onPress={() => setTab(item)} style={[styles.tab, tab === item && styles.tabActive]}><Label style={[styles.tabText, tab === item && styles.tabTextActive]}>{item}</Label></Pressable>)}</ScrollView>
    {tab === 'Visão geral' ? <>
      <View style={styles.metrics}><Metric icon={<Users size={16} color={colors.highlight} />} label="Clientes" value={String(customers.length)} /><Metric icon={<ClipboardList size={16} color={colors.amber} />} label="Orçamentos" value={String(pendingQuotes)} hint="aguardando" /><Metric icon={<CreditCard size={16} color={colors.muted} />} label="Cobranças" value={String(pendingSales)} hint="pendentes" /></View>
      <Surface style={styles.revenue}><View style={styles.revenueHead}><View><Label style={styles.caption}>VENDAS MARCADAS COMO PAGAS</Label><Label style={styles.revenueAmount}>{money(paidSalesCents)}</Label></View><View style={styles.revenueIcon}><ArrowUpRight size={20} color={colors.highlight} /></View></View><Label style={styles.muted}>Somente registros que sua conta marcar como pagos.</Label></Surface>
      <SectionTitle title="Ações rápidas" /><View style={styles.quickActions}><Action icon={<Users size={17} color={colors.highlight} />} title="Novo cliente" onPress={() => setTab('Clientes')} /><Action icon={<Plus size={17} color={colors.highlight} />} title="Criar orçamento" onPress={() => setTab('Orçamentos')} /><Action icon={<CreditCard size={17} color={colors.highlight} />} title="Cobrar cliente" onPress={() => setTab('Vendas')} /></View>
      <SectionTitle title="Acompanhar" />{quotes.length ? <View style={styles.list}>{quotes.map((quote) => <QuoteRow key={quote.id} quote={quote} />)}</View> : <Label style={styles.rowDetail}>Nenhum orçamento salvo ainda.</Label>}
    </> : null}
    {tab === 'Clientes' ? <>
      <View style={styles.search}><Search size={16} color={colors.muted} /><TextInput value={query} onChangeText={setQuery} placeholder="Buscar clientes" placeholderTextColor={colors.muted} accessibilityLabel="Buscar clientes" style={styles.searchInput} /></View>
      <SectionTitle title="Carteira de clientes" action={`${customers.length} clientes`} />
      {customers.filter((customer) => `${customer.name} ${customer.vehicle} ${customer.phone}`.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'))).map((customer) => <Surface key={customer.id} style={styles.customer}><View style={styles.avatar}><Label style={styles.avatarText}>{customer.name.slice(0, 1)}</Label></View><View style={styles.rowCopy}><Label style={styles.rowTitle}>{customer.name}</Label><Label style={styles.rowDetail}>{customer.vehicle || 'Veículo não informado'}</Label><Label style={styles.rowMeta}>{customer.phone}</Label></View><ChevronRight size={16} color={colors.muted} /></Surface>)}
      {!customers.length ? <Label style={styles.rowDetail}>Nenhum cliente cadastrado.</Label> : null}
      <Action icon={<Plus size={17} color={colors.background} />} title="Adicionar cliente" onPress={() => router.push('/partner-admin/new-customer')} primary />
    </> : null}
    {tab === 'Orçamentos' ? <>
      <SectionTitle title="Orçamentos" action={`${quotes.length} no total`} />
      {quotes.map((quote) => <QuoteRow key={quote.id} quote={quote} />)}
      {!quotes.length ? <Label style={styles.rowDetail}>Nenhum orçamento cadastrado.</Label> : null}
      <Action icon={<Plus size={17} color={colors.background} />} title="Novo orçamento" onPress={() => router.push('/partner-admin/new-quote')} primary />
    </> : null}
    {tab === 'Vendas' ? <>
      <SectionTitle title="Vendas e cobranças" action={`${sales.length} no total`} />
      {sales.map((sale) => <Surface key={sale.id} style={styles.sale}><View style={styles.paymentIcon}>{sale.payment === 'Pix' ? <ArrowDownLeft size={17} color={colors.highlight} /> : <CreditCard size={17} color={colors.highlight} />}</View><View style={styles.rowCopy}><Label style={styles.rowTitle}>{sale.customerName}</Label><Label style={styles.rowDetail}>{sale.payment} · {sale.status}</Label></View><Label style={styles.saleAmount}>{money(sale.amountCents)}</Label></Surface>)}
      {!sales.length ? <Label style={styles.rowDetail}>Nenhuma venda ou cobrança registrada.</Label> : null}
      <Surface style={styles.paymentInfo}><Label style={styles.rowTitle}>Receba por Pix ou cartão</Label><Label style={styles.rowDetail}>As cobranças reais serão habilitadas no backend Pagar.me, com QR Code Pix, cartão e confirmação automática do pagamento.</Label></Surface>
      <Action icon={<Plus size={17} color={colors.background} />} title="Criar cobrança" onPress={() => router.push('/partner-admin/new-payment')} primary />
    </> : null}
    <View style={{ height: 90 }} />
  </ScrollView>;
}

function Metric({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return <Surface style={styles.metric}>{icon}<Label style={styles.metricLabel}>{label}</Label><Label style={styles.metricValue}>{value}</Label>{hint ? <Label style={styles.metricHint}>{hint}</Label> : null}</Surface>;
}
function Action({ icon, title, onPress, primary = false }: { icon: React.ReactNode; title: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.action, primary && styles.actionPrimary]}>{icon}<Label style={[styles.actionText, primary && styles.actionTextPrimary]}>{title}</Label><ChevronRight size={15} color={primary ? colors.background : colors.muted} /></Pressable>;
}
function QuoteRow({ quote }: { quote: PartnerQuoteRecord }) {
  return <Surface style={styles.quote}><View style={styles.quoteHead}><Label style={styles.rowTitle} numberOfLines={1}>{quote.service}</Label><Label style={[styles.status, quote.status === 'Aprovado' ? styles.statusGood : styles.statusWait]}>{quote.status}</Label></View><Label style={styles.rowDetail}>{quote.customerName}</Label><View style={styles.quoteBottom}><Label style={styles.saleAmount}>{money(quote.amountCents)}</Label><Label style={styles.rowMeta}><CalendarClock size={12} color={colors.muted} />  {quote.description}</Label></View></Surface>;
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 18, gap: 14 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 11 }, brandIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' }, eyebrow: { color: colors.highlight, fontSize: 9, fontWeight: '800', letterSpacing: 1.5 }, title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 2 }, headerButton: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, setup: { flexDirection: 'row', gap: 9, alignItems: 'flex-start', backgroundColor: 'rgba(244,190,90,0.06)', borderColor: 'rgba(244,190,90,0.18)' }, setupTitle: { fontWeight: '700', fontSize: 11 }, setupText: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 }, tabs: { gap: 7, paddingRight: 14 }, tab: { borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border }, tabActive: { backgroundColor: colors.highlight, borderColor: colors.highlight }, tabText: { color: colors.muted, fontWeight: '700', fontSize: 10 }, tabTextActive: { color: colors.background }, metrics: { flexDirection: 'row', gap: 8 }, metric: { flex: 1, padding: 10, gap: 6, minHeight: 106 }, metricLabel: { color: colors.muted, fontSize: 9 }, metricValue: { fontSize: 22, fontWeight: '800', marginTop: 'auto' }, metricHint: { color: colors.amber, fontSize: 8 }, revenue: { gap: 10 }, revenueHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, caption: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 1 }, revenueAmount: { fontSize: 28, fontWeight: '800', marginTop: 4 }, revenueIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, muted: { color: colors.muted, fontSize: 10 }, quickActions: { gap: 8 }, action: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', flexDirection: 'row', gap: 9 }, actionPrimary: { backgroundColor: colors.primary, justifyContent: 'center', marginTop: 4 }, actionText: { flex: 1, fontSize: 11, fontWeight: '700' }, actionTextPrimary: { flex: 0, color: colors.background }, list: { gap: 8 }, quote: { gap: 7 }, quoteHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' }, quoteBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 3 }, status: { overflow: 'hidden', borderRadius: 10, paddingVertical: 4, paddingHorizontal: 7, fontSize: 8, fontWeight: '700' }, statusGood: { color: colors.highlight, backgroundColor: 'rgba(185,243,206,0.1)' }, statusWait: { color: colors.amber, backgroundColor: 'rgba(244,190,90,0.1)' }, rowCopy: { flex: 1, gap: 4 }, rowTitle: { fontSize: 11, fontWeight: '700' }, rowDetail: { color: colors.muted, fontSize: 10, lineHeight: 15 }, rowMeta: { color: colors.muted, fontSize: 9 }, saleAmount: { color: colors.text, fontSize: 12, fontWeight: '800' }, customer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }, avatar: { width: 38, height: 38, borderRadius: 14, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: colors.highlight, fontWeight: '800' }, search: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border }, searchInput: { flex: 1, height: 43, color: colors.text, fontSize: 11 }, sale: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 }, paymentIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, paymentInfo: { gap: 6 },
});

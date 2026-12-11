import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp, Fuel as FuelIcon, MapPin } from 'lucide-react-native';
import { Label, Surface } from '@/components/ui';
import { fetchAnpFuelPrices, formatAnpDate, type AnpFuelPrices, type Fuel } from '@/features/fuel/anp-prices';
import { colors, radius } from '@/theme';

const fuels: Array<{ key: Fuel; label: string }> = [
  { key: 'gasolina', label: 'Gasolina' }, { key: 'etanol', label: 'Etanol' },
  { key: 'diesel_s10', label: 'Diesel S10' }, { key: 'diesel_s500', label: 'Diesel S500' }, { key: 'gnv', label: 'GNV' },
];
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

export function AnpFuelPriceCard({ city, uf }: { city: string; uf: string }) {
  const [fuel, setFuel] = useState<Fuel>('gasolina');
  const [data, setData] = useState<AnpFuelPrices | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    if (!city || !uf) return;
    const controller = new AbortController();
    setLoading(true); setError(''); setData(null); setExpanded(false);
    void fetchAnpFuelPrices(city, uf, fuel, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível consultar a ANP.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [city, uf, fuel, retryAttempt]);

  return <Surface style={styles.card}>
    <View style={styles.titleRow}><View style={styles.icon}><FuelIcon size={16} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.title}>Preços pesquisados pela ANP</Label><Label style={styles.subtitle}>{city && uf ? `${city}, ${uf}` : 'Informe cidade e UF na busca acima (ex.: Fortaleza, CE)'}</Label></View><MapPin size={14} color={colors.muted} /></View>
    <View style={styles.fuels}>{fuels.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: fuel === item.key }} onPress={() => setFuel(item.key)} style={[styles.chip, fuel === item.key && styles.chipActive]}><Label style={[styles.chipText, fuel === item.key && styles.chipTextActive]}>{item.label}</Label></Pressable>)}</View>
    {loading ? <View style={styles.state}><ActivityIndicator size="small" color={colors.highlight} /><Label style={styles.note}>Consultando as últimas pesquisas…</Label></View> : null}
    {!loading && (!city || !uf) ? <Label style={styles.note}>Digite cidade e UF na pesquisa de localização para ver a amostra de preços.</Label> : null}
    {!loading && error ? <Label style={styles.note}>{error}</Label> : null}
    {!loading && data ? <>
      {data.scope === 'state' ? <Label style={styles.fallbackNotice}>Sem registros para {city}. Exibindo a amostra de {uf}.</Label> : null}
      {data.averagePrice === null ? <View style={styles.state}><Label style={styles.empty}>A ANP não tem pesquisa recente para {city} nem uma amostra estadual disponível em {uf}.</Label><Pressable accessibilityRole="button" onPress={() => setRetryAttempt((attempt) => attempt + 1)} style={styles.retryButton}><Label style={styles.retryText}>Tentar novamente</Label></Pressable></View> : <>
        <View style={styles.average}><View><Label style={styles.averageLabel}>MÉDIA DA AMOSTRA</Label><Label style={styles.averagePrice}>{money(data.averagePrice)}</Label></View><View style={{ alignItems: 'flex-end' }}><Label style={styles.sampleCount}>{data.stationsSurveyed} postos</Label><Label style={styles.date}>coleta até {formatAnpDate(data.latestCollection)}</Label></View></View>
        {(expanded ? data.stations : data.stations.slice(0, 4)).map((station, index) => <View key={`${station.name}-${station.address}-${index}`} style={[styles.station, index > 0 && styles.stationBorder]}><View style={{ flex: 1 }}><Label style={styles.stationName} numberOfLines={1}>{station.name}</Label><Label style={styles.stationAddress} numberOfLines={1}>{[station.address, station.city, station.brand].filter(Boolean).join(' · ') || 'Endereço não informado'}</Label><Label style={styles.stationDate}>Preço coletado em {formatAnpDate(station.collectedAt)}</Label></View><Label style={styles.price}>{money(station.price)}</Label></View>)}
        {data.stations.length > 4 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={styles.expandButton}><Label style={styles.expandText}>{expanded ? 'Ver menos' : `Ver mais resultados (${data.stations.length})`}</Label>{expanded ? <ChevronUp size={15} color={colors.highlight} /> : <ChevronDown size={15} color={colors.highlight} />}</Pressable> : null}
      </>}
    </> : null}
    <Label style={styles.disclaimer}>Fonte: ANP · levantamento semanal por amostra. O preço pode ter mudado desde a coleta e não representa valor em tempo real.</Label>
  </Surface>;
}

const styles = StyleSheet.create({ card: { gap: 11 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 }, icon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 11, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 9, marginTop: 3 }, fuels: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background2, paddingHorizontal: 8, paddingVertical: 6 }, chipActive: { borderColor: colors.highlight, backgroundColor: 'rgba(185,243,206,0.1)' }, chipText: { color: colors.muted, fontSize: 8, fontWeight: '700' }, chipTextActive: { color: colors.highlight }, average: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: radius.md, padding: 11, backgroundColor: 'rgba(185,243,206,0.07)' }, averageLabel: { color: colors.muted, fontSize: 7, fontWeight: '800', letterSpacing: 0.7 }, averagePrice: { color: colors.highlight, fontSize: 20, fontWeight: '800', marginTop: 3 }, sampleCount: { fontSize: 9, fontWeight: '700' }, date: { color: colors.muted, fontSize: 8, marginTop: 3 }, station: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }, stationBorder: { borderTopWidth: 1, borderColor: colors.border }, stationName: { fontSize: 9, fontWeight: '700' }, stationAddress: { color: colors.muted, fontSize: 8, marginTop: 3 }, stationDate: { color: '#698176', fontSize: 7, marginTop: 3 }, price: { color: colors.text, fontSize: 11, fontWeight: '800' }, state: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 }, note: { color: colors.muted, fontSize: 9, lineHeight: 14 }, empty: { color: colors.muted, fontSize: 9, textAlign: 'center', lineHeight: 14 }, fallbackNotice: { color: colors.muted, fontSize: 9, lineHeight: 14 }, retryButton: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 8 }, retryText: { color: colors.highlight, fontSize: 9, fontWeight: '700' }, expandButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background2 }, expandText: { color: colors.highlight, fontSize: 9, fontWeight: '700' }, disclaimer: { color: '#698176', fontSize: 7, lineHeight: 11, borderTopWidth: 1, borderColor: colors.border, paddingTop: 8 } });

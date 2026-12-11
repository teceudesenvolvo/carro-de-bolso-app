import { useMemo } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUpRight, Clock3, Globe, MapPin, Navigation, Phone, Star } from 'lucide-react-native';
import { Label, PageHeader, Surface } from '@/components/ui';
import type { NearbyPlace } from '@/features/services/places';
import { colors, radius, spacing } from '@/theme';

const categoryLabels: Record<string, string> = {
  car_repair: 'Oficina mecânica', car_wash: 'Lava-jato', gas_station: 'Posto de combustível',
  tire_shop: 'Pneus', auto_parts_store: 'Autopeças',
};

export default function ServicePlaceDetailsScreen() {
  const { placeId, placeData } = useLocalSearchParams<{ placeId: string; placeData?: string }>();
  const place = useMemo<NearbyPlace | null>(() => {
    if (!placeData) return null;
    try {
      const parsed = JSON.parse(placeData) as NearbyPlace;
      return parsed.id === placeId ? parsed : null;
    } catch { return null; }
  }, [placeData, placeId]);

  async function openUrl(url: string, fallbackMessage: string) {
    try { await Linking.openURL(url); }
    catch { Alert.alert('Não foi possível abrir', fallbackMessage); }
  }

  const placeType = place?.types.map((type) => categoryLabels[type]).find(Boolean) ?? 'Serviço automotivo';
  const mapsUrl = place?.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place?.name ?? '')}`;

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">
    <PageHeader onBack={() => router.back()} eyebrow="ESTABELECIMENTO" title={place?.name ?? 'Detalhes do local'} subtitle={placeType} />
    {place ? <>
      <Surface style={styles.hero}>
        <View style={styles.pin}><MapPin size={24} color={colors.highlight} /></View>
        {typeof place.rating === 'number' ? <View style={styles.rating}><Star size={15} color={colors.amber} fill={colors.amber} /><Label style={styles.ratingValue}>{place.rating.toFixed(1)}</Label><Label style={styles.ratingCount}>{typeof place.userRatingCount === 'number' ? `(${place.userRatingCount.toLocaleString('pt-BR')} avaliações)` : 'no Google Maps'}</Label></View> : null}
        <Label style={styles.address}>{place.address || 'Endereço não informado pelo Google.'}</Label>
        {typeof place.openNow === 'boolean' ? <Label style={[styles.openStatus, { color: place.openNow ? colors.highlight : colors.muted }]}>{place.openNow ? 'Aberto agora' : 'Fechado agora'}</Label> : null}
      </Surface>

      <View style={styles.actions}>
        <Action icon={<Navigation size={18} color={colors.background} />} title="Como chegar" onPress={() => void openUrl(mapsUrl, 'Tente novamente para abrir o Google Maps.')} primary />
        {place.phoneNumber ? <Action icon={<Phone size={17} color={colors.highlight} />} title="Ligar" onPress={() => void openUrl(`tel:${place.phoneNumber?.replace(/[^+\d]/g, '')}`, 'Não foi possível iniciar a ligação.')} /> : null}
        {place.websiteUri ? <Action icon={<Globe size={17} color={colors.highlight} />} title="Site" onPress={() => void openUrl(place.websiteUri!, 'Não foi possível abrir o site do estabelecimento.')} /> : null}
      </View>

      {place.weekdayDescriptions?.length ? <Surface style={styles.hours}>
        <View style={styles.sectionHeading}><Clock3 size={17} color={colors.highlight} /><Label style={styles.sectionTitle}>Horário de funcionamento</Label></View>
        {place.weekdayDescriptions.map((description) => <Label key={description} style={styles.hourLine}>{description}</Label>)}
      </Surface> : null}

      <Label style={styles.attribution}>Informações fornecidas pelo Google Maps. Confirme horários e disponibilidade diretamente com o estabelecimento.</Label>
    </> : <Surface style={styles.hero}><Label style={styles.address}>Os detalhes deste local não estão mais disponíveis nesta sessão. Volte à lista e selecione o estabelecimento novamente.</Label></Surface>}
  </ScrollView>;
}

function Action({ icon, title, onPress, primary = false }: { icon: React.ReactNode; title: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, primary && styles.primaryAction, pressed && { opacity: 0.8 }]}>{icon}<Label style={[styles.actionTitle, primary && styles.primaryTitle]}>{title}</Label>{!primary ? <ArrowUpRight size={14} color={colors.muted} /> : null}</Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingTop: 20, paddingBottom: 36, gap: 14 },
  hero: { alignItems: 'flex-start', gap: 12, paddingVertical: 20 },
  pin: { width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingValue: { fontSize: 14, fontWeight: '800' },
  ratingCount: { color: colors.muted, fontSize: 11 },
  address: { color: colors.text, fontSize: 14, lineHeight: 21 },
  openStatus: { fontSize: 12, fontWeight: '700' },
  actions: { gap: 9 },
  action: { minHeight: 50, paddingHorizontal: 15, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  primaryAction: { backgroundColor: colors.highlight, borderColor: colors.highlight },
  actionTitle: { color: colors.highlight, fontSize: 13, fontWeight: '700' },
  primaryTitle: { color: colors.background },
  hours: { gap: 9 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '700' },
  hourLine: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  attribution: { textAlign: 'center', color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
});

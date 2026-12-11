import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { router } from 'expo-router';
import { AlertCircle, BatteryCharging, CarFront, ChevronRight, CircleDot, ExternalLink, Fuel, MapPin, Search, SlidersHorizontal, Sparkles, Wrench, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Label, Photo, SectionTitle, Surface } from '@/components/ui';
import { fetchPartnerSpotlight, type PartnerSpotlight } from '@/features/advertising/partner-spotlight';
import { distanceLabel, searchNearbyServices, searchServicesByText, type Coordinates, type NearbyPlace, type ServiceCategory } from '@/features/services/places';
import { colors, radius, spacing } from '@/theme';

const categories: { name: ServiceCategory; icon: typeof Sparkles }[] = [
  { name: 'Todos', icon: Sparkles },
  { name: 'Oficinas', icon: Wrench },
  { name: 'Lava-jatos', icon: CarFront },
  { name: 'Postos', icon: Fuel },
  { name: 'Pneus', icon: CircleDot },
  { name: 'Autopeças', icon: BatteryCharging },
];
const radii = [3000, 5000, 10000, 20000];
const categoryForPlaceType: Record<string, ServiceCategory> = {
  car_repair: 'Oficinas', car_wash: 'Lava-jatos', gas_station: 'Postos',
  tire_shop: 'Pneus', auto_parts_store: 'Autopeças',
};

export default function ServicesScreen() {
  const locationModule = requireOptionalNativeModule('ExpoLocation') as typeof import('expo-location') | null;
  const [category, setCategory] = useState<ServiceCategory>('Todos');
  const [search, setSearch] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [manualLocation, setManualLocation] = useState(false);
  const [locationSearchLoading, setLocationSearchLoading] = useState(false);
  const [radiusIndex, setRadiusIndex] = useState(1);
  const [center, setCenter] = useState<Coordinates | null>(null);
  const [cityRegion, setCityRegion] = useState('');
  const [locationState, setLocationState] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading');
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [campaign, setCampaign] = useState<PartnerSpotlight | null>(null);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const [searchRetry, setSearchRetry] = useState(0);
  const radiusMeters = radii[radiusIndex];

  useEffect(() => {
    let active = true;
    async function locate() {
      setLocationState('loading');
      setError('');
      try {
        if (!locationModule) {
          setLocationState('error');
          setError('A versão instalada ainda não inclui o módulo de localização. Gere um novo build iOS para atualizar.');
          return;
        }
        const permission = await locationModule.requestForegroundPermissionsAsync();
        if (!active) return;
        if (permission.status !== 'granted') {
          setLocationState('denied');
          return;
        }
        const servicesEnabled = await locationModule.hasServicesEnabledAsync();
        if (!active) return;
        if (!servicesEnabled) {
          setLocationState('error');
          return;
        }
        const position = await locationModule.getCurrentPositionAsync({ accuracy: locationModule.Accuracy.Balanced });
        if (!active) return;
        setCenter({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        try {
          const [place] = await locationModule.reverseGeocodeAsync(position.coords);
          if (active && place) {
            const city = place.city ?? place.subregion ?? '';
            setCityRegion([city, place.region].filter(Boolean).join(', '));
          }
        } catch { /* Region filtering is optional when reverse geocoding is unavailable. */ }
        setLocationState('ready');
      } catch {
        if (active) setLocationState('error');
      }
    }
    void locate();
    return () => { active = false; };
  }, [locationAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    if (manualLocation && cityRegion) {
      setLoading(true);
      setError('');
      void searchServicesByText(cityRegion, category, controller.signal)
        .then(setPlaces)
        .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível buscar os locais.'); })
        .finally(() => { if (!controller.signal.aborted) { setLoading(false); setLocationSearchLoading(false); } });
      return () => controller.abort();
    }
    if (!center) return;
    setLoading(true);
    setError('');
    void searchNearbyServices(center, radiusMeters, category, controller.signal)
      .then((result) => setPlaces(result))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Não foi possível buscar os locais.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [center, category, radiusMeters, manualLocation, cityRegion, searchRetry]);

  useEffect(() => {
    if (!center) return;
    const controller = new AbortController();
    setCampaign(null);
    void fetchPartnerSpotlight(center, category, controller.signal, cityRegion)
      .then((result) => { if (!controller.signal.aborted) setCampaign(result); })
      .catch(() => { if (!controller.signal.aborted) setCampaign(null); });
    return () => controller.abort();
  }, [center, category, cityRegion]);

  const filtered = useMemo(() => places.filter((place) => {
    const categoryName = place.types.map((type) => categoryForPlaceType[type]).find(Boolean) ?? 'Serviços automotivos';
    return `${place.name} ${place.address} ${categoryName}`.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'));
  }), [places, search]);

  function openCampaign() {
    if (!campaign) return;
    void Linking.openURL(campaign.destinationUrl);
  }

  async function searchByAddress() {
    const query = locationQuery.trim();
    if (query.length < 3) { setError('Digite cidade, bairro ou CEP com pelo menos 3 caracteres.'); return; }
    setLocationSearchLoading(true);
    setError('');
    setCityRegion(query);
    setManualLocation(true);
    setLocationState('ready');
    setSearch('');
  }

  function openGoogleMapsFallback() {
    const query = manualLocation ? cityRegion : center ? `${center.latitude},${center.longitude}` : locationQuery;
    const service = category === 'Todos' ? 'serviços automotivos' : category.toLocaleLowerCase('pt-BR');
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${service} ${query}`)}`)
      .catch(() => Alert.alert('Não foi possível abrir o mapa', 'Confira se o navegador está disponível e tente novamente.'));
  }

  function handlePlacePress(place: NearbyPlace) {
    router.push({ pathname: '/services/[placeId]', params: { placeId: place.id, placeData: JSON.stringify(place) } });
  }

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">
    <View style={styles.top}>
      <View><Label style={styles.eyebrow}>SERVIÇOS AUTOMOTIVOS</Label><Label style={styles.title}>Perto de você</Label></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Raio de busca: ${radiusMeters / 1000} km. Toque para alterar`} onPress={() => setRadiusIndex((index) => (index + 1) % radii.length)} style={styles.filter}>
        <SlidersHorizontal size={17} color={colors.highlight} /><Label style={styles.radiusText}>{radiusMeters / 1000} km</Label>
      </Pressable>
    </View>
    <View style={styles.location}><MapPin color={colors.highlight} size={14} /><Label style={styles.locationText}>{manualLocation ? `Pesquisando em ${cityRegion}` : locationState === 'ready' ? 'Usando sua localização atual' : locationState === 'denied' ? 'Permita o acesso à localização' : locationState === 'error' ? 'Localização indisponível' : 'Obtendo localização…'}</Label>
      {locationState === 'loading' ? <ActivityIndicator size="small" color={colors.highlight} /> : null}
      {(locationState === 'denied' || locationState === 'error') ? <Pressable accessibilityRole="button" onPress={() => locationState === 'denied' ? void Linking.openSettings() : setLocationAttempt((attempt) => attempt + 1)}><Label style={styles.retry}>{locationState === 'denied' ? 'Ajustes' : 'Tentar'}</Label></Pressable> : null}
    </View>
    {(locationState === 'denied' || locationState === 'error' || manualLocation) ? <View style={styles.manualSearch}><View style={styles.manualSearchInput}><MapPin size={16} color={colors.muted} /><TextInput value={locationQuery} onChangeText={setLocationQuery} placeholder="Cidade, UF, bairro ou CEP" placeholderTextColor={colors.muted} style={styles.searchInput} returnKeyType="search" onSubmitEditing={() => { void searchByAddress(); }} accessibilityLabel="Pesquisar serviços por cidade, estado, bairro ou CEP" /></View><Pressable accessibilityRole="button" accessibilityLabel="Pesquisar endereço" disabled={locationSearchLoading} onPress={() => { void searchByAddress(); }} style={[styles.manualSearchButton, locationSearchLoading && { opacity: 0.6 }]}>{locationSearchLoading ? <ActivityIndicator color={colors.background} size="small" /> : <Search size={16} color={colors.background} />}<Label style={styles.manualSearchButtonText}>Pesquisar</Label></Pressable></View> : null}
    <View style={styles.search}><Search size={17} color={colors.muted} /><TextInput value={search} onChangeText={setSearch} placeholder="Filtrar nome ou serviço…" placeholderTextColor={colors.muted} style={styles.searchInput} returnKeyType="search" accessibilityLabel="Filtrar os serviços encontrados" />{search.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setSearch('')}><X size={15} color={colors.muted} /></Pressable>}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>{categories.map(({ name, icon: Icon }) => <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: category === name }} onPress={() => setCategory(name)} style={[styles.category, category === name && styles.categoryActive]}><Icon size={14} color={category === name ? colors.background : colors.muted} /><Label style={[styles.categoryText, category === name && styles.categoryTextActive]}>{name}</Label></Pressable>)}</ScrollView>

    {campaign ? <Pressable accessibilityRole="link" accessibilityLabel={`Patrocinado por ${campaign.partnerName}: ${campaign.title}`} onPress={openCampaign}>
      <Surface style={styles.sponsoredHero}><Photo uri={campaign.imageUrl} style={StyleSheet.absoluteFill} /><LinearGradient colors={['rgba(4,17,11,0.08)', 'rgba(4,17,11,0.88)']} style={StyleSheet.absoluteFill} /><View style={styles.heroTag}><Label style={styles.heroTagText}>PATROCINADO · {campaign.partnerName.toLocaleUpperCase('pt-BR')}</Label></View><View style={styles.heroCopy}><Label style={styles.heroName}>{campaign.title}</Label><Label style={styles.heroSubtitle}>{campaign.description}</Label><View style={styles.heroButton}><Label style={styles.heroButtonText}>Ver oferta</Label><ChevronRight size={13} color={colors.background} /></View></View>
      </Surface>
    </Pressable> : null}

    <SectionTitle title="Estabelecimentos" action={loading ? 'Buscando…' : `${filtered.length} encontrados`} />
    {locationState === 'denied' && !manualLocation ? <Surface style={styles.stateCard}><MapPin size={20} color={colors.highlight} /><Label style={styles.stateTitle}>Ative sua localização ou pesquise um lugar</Label><Label style={styles.stateText}>Você pode permitir o GPS nos ajustes ou informar uma cidade, bairro ou CEP acima.</Label><Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()}><Label style={styles.retry}>Abrir ajustes</Label></Pressable></Surface> : null}
    {locationState === 'error' && !manualLocation ? <Surface style={styles.stateCard}><AlertCircle size={20} color={colors.amber} /><Label style={styles.stateTitle}>Não encontramos sua localização</Label><Label style={styles.stateText}>Informe uma cidade, bairro ou CEP acima para buscar serviços.</Label><Pressable accessibilityRole="button" onPress={() => setLocationAttempt((attempt) => attempt + 1)}><Label style={styles.retry}>Tentar GPS novamente</Label></Pressable></Surface> : null}
    {loading ? <Surface style={styles.stateCard}><ActivityIndicator color={colors.highlight} /><Label style={styles.stateText}>Buscando lugares no Google Maps…</Label></Surface> : null}
    {error ? <Surface style={styles.stateCard}><AlertCircle size={20} color={colors.red} /><Label style={styles.stateTitle}>A busca não está disponível</Label><Label style={styles.stateText}>{error}</Label><Pressable accessibilityRole="button" onPress={() => manualLocation ? setSearchRetry((attempt) => attempt + 1) : setLocationAttempt((attempt) => attempt + 1)}><Label style={styles.retry}>Tentar novamente</Label></Pressable><Pressable accessibilityRole="button" onPress={openGoogleMapsFallback}><Label style={styles.retry}>Abrir pesquisa no Google Maps</Label></Pressable></Surface> : null}
    {!loading && !error && locationState === 'ready' && filtered.length === 0 ? <Surface style={styles.stateCard}><Search size={20} color={colors.muted} /><Label style={styles.stateTitle}>Nenhum serviço encontrado</Label><Label style={styles.stateText}>{search ? 'Tente outra busca ou categoria.' : 'Tente aumentar o raio de busca.'}</Label></Surface> : null}
    {!loading && !error && filtered.map((place) => {
      const placeCategory = place.types.map((type) => categoryForPlaceType[type]).find(Boolean) ?? 'Serviços automotivos';
      return <Pressable key={place.id} accessibilityRole="button" accessibilityLabel={`${place.name}, ${placeCategory}, ${distanceLabel(place.distanceMeters)}. Ver detalhes`} onPress={() => handlePlacePress(place)}>
        <Surface style={styles.provider}><View style={styles.providerIcon}><Wrench size={19} color={colors.highlight} /></View><View style={styles.providerCopy}><View style={styles.providerTop}><Label style={styles.providerName} numberOfLines={2}>{place.name}</Label><ExternalLink size={13} color={colors.muted} /></View><Label style={styles.providerDetail} numberOfLines={2}>{place.address}</Label><View style={styles.providerMeta}><Label style={styles.categoryBadge}>{placeCategory}</Label>{place.distanceMeters !== undefined ? <><Label style={styles.metaSep}>·</Label><Label style={styles.providerDistance}>{distanceLabel(place.distanceMeters)}</Label></> : null}</View></View><ChevronRight size={15} color={colors.muted} /></Surface>
      </Pressable>;
    })}
    <Label style={styles.attribution}>Locais fornecidos pelo Google Maps</Label>
    <Label style={styles.disclaimer}>Os dados de localização e funcionamento são fornecidos pelo Google e podem mudar.</Label><View style={{ height: 100 }} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingTop: 18, paddingBottom: 32, gap: 14 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 9, color: colors.highlight, letterSpacing: 1.5, fontWeight: '800' },
  title: { fontSize: 29, fontWeight: '800', letterSpacing: -1, marginTop: 4 },
  filter: { minHeight: 40, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.border },
  radiusText: { color: colors.highlight, fontSize: 10, fontWeight: '700' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -7 },
  locationText: { color: colors.muted, fontSize: 11, flex: 1 },
  retry: { color: colors.highlight, fontSize: 11, fontWeight: '700', paddingVertical: 4 },
  manualSearch: { gap: 8 },
  manualSearchInput: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  manualSearchButton: { minHeight: 44, borderRadius: radius.md, backgroundColor: colors.highlight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  manualSearchButtonText: { color: colors.background, fontSize: 11, fontWeight: '800' },
  search: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  searchInput: { flex: 1, color: colors.text, fontSize: 12, height: 46 },
  categories: { gap: 8, paddingRight: 16 },
  category: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 20 },
  categoryActive: { backgroundColor: colors.highlight, borderColor: colors.highlight },
  categoryText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  categoryTextActive: { color: colors.background },
  sponsoredHero: { height: 193, overflow: 'hidden', padding: 0, borderColor: colors.border, position: 'relative' },
  heroTag: { position: 'absolute', top: 13, left: 13, borderRadius: 6, backgroundColor: 'rgba(7,26,18,0.76)', paddingHorizontal: 7, paddingVertical: 5, maxWidth: '90%' },
  heroTagText: { color: colors.highlight, fontWeight: '800', fontSize: 8, letterSpacing: 0.5 },
  heroCopy: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  heroName: { fontSize: 21, lineHeight: 25, letterSpacing: -0.5, fontWeight: '800' },
  heroSubtitle: { color: 'rgba(242,248,244,0.78)', fontSize: 10, marginTop: 5, maxWidth: 260 },
  heroButton: { marginTop: 11, backgroundColor: colors.highlight, borderRadius: 10, alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroButtonText: { color: colors.background, fontWeight: '800', fontSize: 10 },
  stateCard: { alignItems: 'center', gap: 8, paddingVertical: 20, paddingHorizontal: 16 },
  stateTitle: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  stateText: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  provider: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, minHeight: 83 },
  providerIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(185,243,206,0.09)', alignItems: 'center', justifyContent: 'center' },
  providerCopy: { flex: 1, gap: 4 },
  providerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  providerName: { flex: 1, fontWeight: '700', fontSize: 12 },
  providerDetail: { fontSize: 10, color: colors.muted },
  providerMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryBadge: { color: colors.highlight, fontSize: 9, fontWeight: '600' },
  metaSep: { color: '#587366', fontSize: 9 },
  providerDistance: { color: colors.muted, fontSize: 9 },
  attribution: { textAlign: 'center', color: colors.text, fontSize: 10, fontWeight: '600', marginTop: 4 },
  disclaimer: { textAlign: 'center', color: '#698176', fontSize: 9, lineHeight: 14, marginTop: -8 },
});

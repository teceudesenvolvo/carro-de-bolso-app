import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { router } from 'expo-router';
import { AlertCircle, Fuel, MapPin, Search } from 'lucide-react-native';
import { Label, PageHeader, Surface } from '@/components/ui';
import { AnpFuelPriceCard } from '@/components/fuel/AnpFuelPriceCard';
import { parseFuelLocation, toBrazilianStateCode } from '@/features/fuel/location';
import { colors, radius, spacing } from '@/theme';

export default function FuelPricesScreen() {
  const locationModule = requireOptionalNativeModule('ExpoLocation') as typeof import('expo-location') | null;
  const [city, setCity] = useState('');
  const [uf, setUf] = useState('');
  const [query, setQuery] = useState('');
  const [locationLoading, setLocationLoading] = useState(true);
  const [locationMessage, setLocationMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function locate() {
      try {
        if (!locationModule) throw new Error('Localização indisponível nesta versão. Pesquise a cidade e a UF.');
        const permission = await locationModule.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') throw new Error('Permissão de localização negada. Pesquise a cidade e a UF.');
        const position = await locationModule.getCurrentPositionAsync({ accuracy: locationModule.Accuracy.Balanced });
        const [address] = await locationModule.reverseGeocodeAsync(position.coords);
        const detectedCity = address?.city ?? address?.subregion ?? '';
        const detectedUf = toBrazilianStateCode(address?.region ?? '');
        if (!detectedCity || !detectedUf) throw new Error('Não identificamos cidade e UF. Pesquise manualmente.');
        if (active) {
          setCity(detectedCity);
          setUf(detectedUf);
          setQuery(`${detectedCity}, ${detectedUf}`);
          setLocationMessage('Localização atual');
        }
      } catch (cause) {
        if (active) setLocationMessage(cause instanceof Error ? cause.message : 'Pesquise cidade e UF.');
      } finally {
        if (active) setLocationLoading(false);
      }
    }
    void locate();
    return () => { active = false; };
  }, [locationModule]);

  function searchLocation() {
    const result = parseFuelLocation(query);
    if (!result.city || !result.uf) {
      setError('Informe a cidade e a sigla da UF. Exemplo: Aquiraz, CE.');
      return;
    }
    setError('');
    setCity(result.city);
    setUf(result.uf);
    setLocationMessage('Local pesquisado');
  }

  return <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">
    <PageHeader onBack={() => router.back()} eyebrow="PESQUISA ANP" title="Preços de combustível" subtitle="Consulte a amostra mais recente por cidade ou estado." />
    <Surface style={styles.searchCard}>
      <View style={styles.searchHeading}><View style={styles.icon}><Fuel size={17} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.searchTitle}>Escolha uma localização</Label><Label style={styles.searchSubtitle}>{locationLoading ? 'Identificando sua cidade…' : locationMessage}</Label></View>{locationLoading ? <ActivityIndicator size="small" color={colors.highlight} /> : <MapPin size={16} color={colors.muted} />}</View>
      <View style={styles.input}><MapPin size={16} color={colors.muted} /><TextInput value={query} onChangeText={(value) => { setQuery(value); setError(''); }} placeholder="Ex.: Aquiraz, CE" placeholderTextColor={colors.muted} style={styles.textInput} returnKeyType="search" onSubmitEditing={searchLocation} accessibilityLabel="Cidade e estado para consultar preços de combustível" /></View>
      <Pressable accessibilityRole="button" onPress={searchLocation} style={({ pressed }) => [styles.searchButton, pressed && { opacity: 0.82 }]}><Search size={16} color={colors.background} /><Label style={styles.searchButtonText}>Pesquisar</Label></Pressable>
      {error ? <View style={styles.error}><AlertCircle size={14} color={colors.red} /><Label style={styles.errorText}>{error}</Label></View> : null}
    </Surface>
    <AnpFuelPriceCard city={city} uf={uf} />
    <View style={{ height: 100 }} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingTop: 18, gap: 14 },
  searchCard: { gap: 11 },
  searchHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' },
  searchTitle: { fontSize: 12, fontWeight: '800' },
  searchSubtitle: { color: colors.muted, fontSize: 9, marginTop: 3 },
  input: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  textInput: { flex: 1, color: colors.text, fontSize: 12, minHeight: 44 },
  searchButton: { minHeight: 44, borderRadius: radius.md, backgroundColor: colors.highlight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  searchButtonText: { color: colors.background, fontSize: 11, fontWeight: '800' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  errorText: { color: colors.red, fontSize: 9, flex: 1 },
});

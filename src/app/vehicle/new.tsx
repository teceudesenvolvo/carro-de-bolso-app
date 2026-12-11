import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Search, Save } from 'lucide-react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Label, PageHeader, Surface } from '@/components/ui';
import { addVehicle, lookupMaintenancePlan, lookupVehicleByPlate, saveGeneratedMaintenanceItems, saveMaintenancePlan } from '@/features/data/firestore-data';
import { extractMaintenanceRecommendations, nextOdometerOccurrence } from '@/features/maintenance/plan';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

function plateLookupErrorMessage(error: unknown) {
  const callableError = error as { code?: unknown; details?: unknown; message?: unknown };
  const code = typeof callableError?.code === 'string' ? callableError.code.replace(/^functions\//, '') : '';
  const message = typeof callableError?.message === 'string' ? callableError.message.trim() : '';
  const details = callableError?.details && typeof callableError.details === 'object'
    ? callableError.details as { billable?: unknown }
    : null;

  if (details?.billable === true || /não encontramos dados para essa placa/i.test(message)) {
    return { message: 'Não encontramos os dados desta placa. Para evitar uma nova cobrança, confira a placa e preencha os dados do veículo manualmente.', billedNotFound: true };
  }
  if (code === 'not-found' || /not[- ]found\s*\[?404\]?|\b404\b/i.test(message)) {
    return { message: 'Não foi possível obter os dados desta placa agora. Confira a placa ou preencha os dados do veículo manualmente.', billedNotFound: false };
  }
  if (code === 'invalid-argument') {
    return { message: 'Confira a placa e tente novamente. Use o padrão ABC1234 ou ABC1D23.', billedNotFound: false };
  }
  if (code === 'unauthenticated') {
    return { message: 'Entre na sua conta para consultar a placa.', billedNotFound: false };
  }
  if (code === 'resource-exhausted') {
    return { message: 'O serviço atingiu o limite de consultas. Tente novamente mais tarde ou preencha os dados manualmente.', billedNotFound: false };
  }
  if (code === 'failed-precondition') {
    return { message: 'A consulta de placa está indisponível no momento. Você pode preencher os dados do veículo manualmente.', billedNotFound: false };
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return { message: 'O serviço de consulta está temporariamente indisponível. Tente novamente mais tarde ou preencha os dados manualmente.', billedNotFound: false };
  }
  const looksTechnical = /(?:functions\/|\b(?:internal|unknown|unavailable|failed-precondition|deadline-exceeded)\b|\b\d{3}\b)/i.test(message);
  return { message: looksTechnical || !message ? 'Não foi possível consultar essa placa. Confira os dados ou preencha o veículo manualmente.' : message, billedNotFound: false };
}

export default function NewVehicleScreen() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const isOnboarding = onboarding === '1';
  const uid = useAppStore((state) => state.uid);
  const [make, setMake] = useState(''); const [model, setModel] = useState(''); const [year, setYear] = useState('');
  const [plate, setPlate] = useState(''); const [odometer, setOdometer] = useState(''); const [color, setColor] = useState('');
  const [fipe, setFipe] = useState<{ value: number; code?: string; reference?: string; version?: string; level?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMessage, setLookupMessage] = useState('');
  const [lastLookedUpPlate, setLastLookedUpPlate] = useState('');
  const [lastBilledNotFoundPlate, setLastBilledNotFoundPlate] = useState('');

  async function fillFromPlate() {
    const normalizedPlate = plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizedPlate)) {
      setLookupMessage('Digite uma placa válida no padrão ABC1D23 ou ABC1234.');
      return;
    }
    if (normalizedPlate === lastLookedUpPlate) {
      setLookupMessage('Esta placa já foi consultada. Confira os dados preenchidos para evitar uma nova cobrança.');
      return;
    }
    if (normalizedPlate === lastBilledNotFoundPlate) {
      setLookupMessage('A consulta desta placa já foi cobrada, mas não encontrou dados. Não a repita para evitar outra cobrança. Preencha os dados manualmente.');
      return;
    }
    setLookingUp(true);
    setLookupMessage('');
    try {
      const result = await lookupVehicleByPlate(normalizedPlate);
      setLastLookedUpPlate(normalizedPlate);
      setPlate(result.plate);
      setMake(result.make);
      setModel(result.model);
      setYear(result.year);
      if (result.color) setColor(result.color);
      setFipe(typeof result.fipeValue === 'number' ? { value: result.fipeValue, code: result.fipeCode, reference: result.fipeReference, version: result.fipeVersion, level: result.fipeLevel } : null);
      setLookupMessage(`${result.make} ${result.model} identificado. Confira os dados antes de salvar.`);
    } catch (error) {
      const callableError = error as { code?: unknown; details?: unknown; message?: unknown };
      const formatted = plateLookupErrorMessage(error);
      if (formatted.billedNotFound || (callableError.details && typeof callableError.details === 'object' && (callableError.details as { billable?: unknown }).billable === true)) setLastBilledNotFoundPlate(normalizedPlate);
      setLookupMessage(formatted.message);
    } finally {
      setLookingUp(false);
    }
  }
  async function save() {
    if (!uid) { Alert.alert('Entre para continuar', 'É necessário acessar sua conta para salvar um veículo.'); return; }
    if (!make.trim() || !model.trim() || !/^\d{4}(\/\d{4})?$/.test(year.trim()) || !Number.isFinite(Number(odometer)) || Number(odometer) < 0) {
      Alert.alert('Confira os dados', 'Informe marca, modelo, ano válido e quilometragem.'); return;
    }
    const normalizedPlate = plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (normalizedPlate && !/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizedPlate)) {
      Alert.alert('Confira a placa', 'Use o padrão ABC1234 ou ABC1D23.'); return;
    }
    setSaving(true);
    try {
      const vehicleId = await addVehicle(uid, { make: make.trim(), model: model.trim(), year: year.trim(), plate: normalizedPlate, currentOdometer: Number(odometer), color: color.trim(), ...(fipe ? { fipeValue: fipe.value, fipeCode: fipe.code, fipeReference: fipe.reference, fipeVersion: fipe.version, fipeLevel: fipe.level } : {}) });
      try {
        const plan = await lookupMaintenancePlan(vehicleId, make.trim(), model.trim(), year.trim());
        const receivedAt = new Date().toISOString();
        const planSources = Array.isArray(plan.data.sources) ? plan.data.sources : plan.data.evidence;
        const savedPlan = { provider: 'Google Gemini', requestId: plan.requestId ?? null, data: plan.data, sourceUrl: Array.isArray(planSources) && typeof planSources[0]?.url === 'string' ? planSources[0].url : null, receivedAt };
        await saveMaintenancePlan(uid, vehicleId, savedPlan);
        const recommendations = extractMaintenanceRecommendations(plan.data).map((item) => ({ ...item, dueOdometer: nextOdometerOccurrence(Number(odometer), item.intervalKm), sourceUpdatedAt: receivedAt }));
        if (recommendations.length) await saveGeneratedMaintenanceItems(uid, vehicleId, recommendations);
        router.replace(`/vehicle/maintenance?id=${vehicleId}`);
        return;
      } catch (planError) {
        router.replace({ pathname: '/vehicle/maintenance', params: { id: vehicleId, planError: planError instanceof Error ? planError.message : 'Consulta indisponível.' } });
        return;
      }
      if (isOnboarding) router.replace('/(tabs)');
      else router.back();
    } catch (error) { Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.'); }
    finally { setSaving(false); }
  }
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
    <PageHeader onBack={() => router.back()} eyebrow={isOnboarding ? 'ETAPA 2 DE 2 · SEU CARRO' : 'SUA GARAGEM'} title={isOnboarding ? 'Vamos cadastrar seu carro' : 'Adicionar veículo'} subtitle="Informe a placa para preencher os dados do veículo e confira antes de salvar." />
    <Surface style={styles.form}><Field label="Placa" value={plate} onChangeText={(value) => { setPlate(value.toUpperCase()); setLookupMessage(''); }} placeholder="ABC1D23" autoCapitalize="characters" />
      <Button title={lookingUp ? 'Consultando…' : 'Buscar dados pela placa'} secondary icon={lookingUp ? <ActivityIndicator color={colors.highlight} /> : <Search size={16} color={colors.highlight} />} onPress={() => { void fillFromPlate(); }} loading={lookingUp} />
      <Label style={styles.costNotice}>Consulta avulsa: R$ 0,10. O provedor também pode cobrar quando não encontra dados.</Label>
      {lookupMessage ? <Label style={styles.lookupMessage}>{lookupMessage}</Label> : null}
      {fipe ? <View style={styles.fipe}><View style={{ flex: 1 }}><Label style={styles.fipeLabel}>VALOR DE REFERÊNCIA FIPE{fipe.reference ? ` · ${fipe.reference}` : ''}{fipe.level === 'probable' ? ' · VERSÃO PROVÁVEL' : ''}</Label><Label style={styles.fipeValue}>{fipe.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</Label>{fipe.version ? <Label style={styles.lookupMessage}>{fipe.version}</Label> : null}</View>{fipe.code ? <Label style={styles.fipeCode}>FIPE {fipe.code}</Label> : null}</View> : null}
      <Field label="Marca" value={make} onChangeText={(value) => { setMake(value); setFipe(null); }} placeholder="Ex.: Honda" /><Field label="Modelo" value={model} onChangeText={(value) => { setModel(value); setFipe(null); }} placeholder="Ex.: Civic Touring" /><View style={styles.row}><Field label="Ano/modelo" value={year} onChangeText={(value) => { setYear(value); setFipe(null); }} placeholder="2022/2023" /><Field label="Quilometragem atual" value={odometer} onChangeText={setOdometer} placeholder="0" keyboardType="numeric" /></View><Field label="Cor (opcional)" value={color} onChangeText={setColor} placeholder="Prata" /></Surface>
    <Button title={saving ? 'Salvando…' : 'Salvar na minha garagem'} loading={saving} icon={<Save size={16} color={colors.background} />} onPress={() => { void save(); }} />
    {isOnboarding ? <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)')} style={styles.skip}><Label style={styles.skipText}>Fazer isso depois</Label></Pressable> : null}
  </ScrollView></KeyboardAvoidingView>;
}
function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'numeric'; autoCapitalize?: 'none' | 'characters' }) { return <View style={{ gap: 6, flex: 1 }}><Label style={styles.label}>{label}</Label><TextInput {...props} placeholderTextColor={colors.muted} style={styles.input} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 20, paddingBottom: 35, gap: 13 }, form: { gap: 13, marginVertical: 8 }, row: { flexDirection: 'row', gap: 10 }, label: { color: colors.muted, fontWeight: '700', fontSize: 10 }, input: { minHeight: 46, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 12 }, costNotice: { color: colors.muted, fontSize: 10, lineHeight: 14 }, lookupMessage: { color: colors.muted, fontSize: 11, lineHeight: 16 }, fipe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(185,243,206,0.07)' }, fipeLabel: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 }, fipeValue: { color: colors.highlight, fontSize: 19, fontWeight: '800', marginTop: 3 }, fipeCode: { color: colors.muted, fontSize: 9, fontWeight: '700' }, skip: { paddingVertical: 12, alignItems: 'center' }, skipText: { color: colors.highlight, fontSize: 12, fontWeight: '700' } });

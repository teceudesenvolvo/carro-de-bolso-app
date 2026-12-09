import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, CarFront, Search, Save } from 'lucide-react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Label, Surface } from '@/components/ui';
import { addVehicle, lookupVehicleByPlate } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

export default function NewVehicleScreen() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const isOnboarding = onboarding === '1';
  const uid = useAppStore((state) => state.uid);
  const [make, setMake] = useState(''); const [model, setModel] = useState(''); const [year, setYear] = useState('');
  const [plate, setPlate] = useState(''); const [odometer, setOdometer] = useState(''); const [color, setColor] = useState('');
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMessage, setLookupMessage] = useState('');
  const [lastLookedUpPlate, setLastLookedUpPlate] = useState('');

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
      setLookupMessage(`${result.make} ${result.model} identificado. Confira os dados antes de salvar.`);
    } catch (error) {
      setLookupMessage(error instanceof Error ? error.message : 'Não foi possível consultar essa placa. Preencha os dados manualmente.');
    } finally {
      setLookingUp(false);
    }
  }
  async function save() {
    if (!uid) { Alert.alert('Entre para continuar', 'É necessário acessar sua conta para salvar um veículo.'); return; }
    if (!make.trim() || !model.trim() || !/^\d{4}(\/\d{4})?$/.test(year.trim()) || !Number.isFinite(Number(odometer)) || Number(odometer) < 0) {
      Alert.alert('Confira os dados', 'Informe marca, modelo, ano válido e quilometragem.'); return;
    }
    setSaving(true);
    try {
      await addVehicle(uid, { make: make.trim(), model: model.trim(), year: year.trim(), plate: plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(), currentOdometer: Number(odometer), color: color.trim() });
      if (isOnboarding) router.replace('/(tabs)');
      else router.back();
    } catch (error) { Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.'); }
    finally { setSaving(false); }
  }
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
    <Button title="Voltar" secondary icon={<ArrowLeft size={16} color={colors.highlight} />} onPress={() => router.back()} /><View style={styles.mark}><CarFront size={22} color={colors.background} /></View><Label style={styles.eyebrow}>{isOnboarding ? 'ETAPA 2 DE 2 · SEU CARRO' : 'SUA GARAGEM'}</Label><Label style={styles.title}>{isOnboarding ? 'Vamos cadastrar seu carro' : 'Adicionar veículo'}</Label><Label style={styles.subtitle}>Informe a placa para preencher os dados do veículo e confira antes de salvar.</Label>
    <Surface style={styles.form}><Field label="Placa" value={plate} onChangeText={(value) => { setPlate(value.toUpperCase()); setLookupMessage(''); }} placeholder="ABC1D23" autoCapitalize="characters" />
      <Button title={lookingUp ? 'Consultando…' : 'Buscar dados pela placa'} secondary icon={lookingUp ? <ActivityIndicator color={colors.highlight} /> : <Search size={16} color={colors.highlight} />} onPress={() => { void fillFromPlate(); }} loading={lookingUp} />
      <Label style={styles.costNotice}>Consulta avulsa: R$ 0,10 por placa. A cobrança ocorre pelo provedor.</Label>
      {lookupMessage ? <Label style={styles.lookupMessage}>{lookupMessage}</Label> : null}
      <Field label="Marca" value={make} onChangeText={setMake} placeholder="Ex.: Honda" /><Field label="Modelo" value={model} onChangeText={setModel} placeholder="Ex.: Civic Touring" /><View style={styles.row}><Field label="Ano/modelo" value={year} onChangeText={setYear} placeholder="2022/2023" /><Field label="Quilometragem atual" value={odometer} onChangeText={setOdometer} placeholder="0" keyboardType="numeric" /></View><Field label="Cor (opcional)" value={color} onChangeText={setColor} placeholder="Prata" /></Surface>
    <Button title={saving ? 'Salvando…' : 'Salvar na minha garagem'} loading={saving} icon={<Save size={16} color={colors.background} />} onPress={() => { void save(); }} />
    {isOnboarding ? <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)')} style={styles.skip}><Label style={styles.skipText}>Fazer isso depois</Label></Pressable> : null}
  </ScrollView></KeyboardAvoidingView>;
}
function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'numeric'; autoCapitalize?: 'none' | 'characters' }) { return <View style={{ gap: 6, flex: 1 }}><Label style={styles.label}>{label}</Label><TextInput {...props} placeholderTextColor={colors.muted} style={styles.input} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 20, paddingBottom: 35, gap: 13 }, mark: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center', marginTop: 9 }, eyebrow: { color: colors.highlight, fontSize: 9, fontWeight: '800', letterSpacing: 1.4 }, title: { fontSize: 28, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 12, lineHeight: 17 }, form: { gap: 13, marginVertical: 8 }, row: { flexDirection: 'row', gap: 10 }, label: { color: colors.muted, fontWeight: '700', fontSize: 10 }, input: { minHeight: 46, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 12 }, costNotice: { color: colors.muted, fontSize: 10, lineHeight: 14 }, lookupMessage: { color: colors.muted, fontSize: 11, lineHeight: 16 }, skip: { paddingVertical: 12, alignItems: 'center' }, skipText: { color: colors.highlight, fontSize: 12, fontWeight: '700' } });

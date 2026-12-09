import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Save } from 'lucide-react-native';
import { Button, Label, Surface } from '@/components/ui';
import { addPartnerCustomer } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

export default function NewCustomerScreen() {
  const uid = useAppStore((state) => state.uid);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [vehicle, setVehicle] = useState('');
  async function save() { if (!uid) { Alert.alert('Entre para continuar', 'Acesse sua conta para salvar clientes.'); return; } if (!name.trim() || !phone.trim()) { Alert.alert('Dados incompletos', 'Informe o nome e telefone do cliente.'); return; } try { await addPartnerCustomer(uid, { name: name.trim(), phone: phone.trim(), vehicle: vehicle.trim() }); router.back(); } catch (error) { Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.'); } }
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic"><Button title="Voltar ao painel" secondary icon={<ArrowLeft size={16} color={colors.highlight} />} onPress={() => router.back()} /><Label style={styles.eyebrow}>CLIENTES</Label><Label style={styles.title}>Novo cliente</Label><Label style={styles.subtitle}>Guarde os dados básicos para acompanhar serviços e orçamentos.</Label><Surface style={styles.form}><Field label="Nome completo" value={name} onChangeText={setName} placeholder="Ex.: Ana Souza" /><Field label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} placeholder="(00) 00000-0000" keyboardType="phone-pad" /><Field label="Veículo (opcional)" value={vehicle} onChangeText={setVehicle} placeholder="Modelo e ano" /></Surface><Button title="Salvar cliente" icon={<Save size={16} color={colors.background} />} onPress={save} /></ScrollView></KeyboardAvoidingView>;
}
function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'phone-pad' }) { return <View style={{ gap: 6 }}><Label style={styles.label}>{label}</Label><TextInput {...props} placeholderTextColor={colors.muted} style={styles.input} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 20, gap: 13 }, eyebrow: { color: colors.highlight, fontSize: 9, fontWeight: '800', letterSpacing: 1.4, marginTop: 12 }, title: { fontSize: 28, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 }, form: { gap: 14, marginVertical: 8 }, label: { color: colors.muted, fontWeight: '700', fontSize: 10 }, input: { minHeight: 47, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 12 } });

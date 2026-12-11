import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { Button, Label, PageHeader, Surface } from '@/components/ui';
import { addPartnerQuote } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

export default function NewQuoteScreen() {
  const uid = useAppStore((state) => state.uid);
  const [customer, setCustomer] = useState(''); const [service, setService] = useState(''); const [amount, setAmount] = useState(''); const [details, setDetails] = useState('');
  async function save() { const price = Number(amount.replace(',', '.')); if (!uid) { Alert.alert('Entre para continuar', 'Acesse sua conta para salvar orçamentos.'); return; } if (!customer.trim() || !service.trim() || !Number.isFinite(price) || price <= 0) { Alert.alert('Confira o orçamento', 'Informe cliente, serviço e um valor válido.'); return; } try { await addPartnerQuote(uid, { customerName: customer.trim(), service: service.trim(), amountCents: Math.round(price * 100), description: details.trim(), status: 'Rascunho' }); router.back(); } catch (error) { Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.'); } }
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic"><PageHeader onBack={() => router.back()} eyebrow="ORÇAMENTOS" title="Criar orçamento" subtitle="Prepare um orçamento organizado para revisar e compartilhar com o cliente." /><Surface style={styles.form}><Field label="Cliente" value={customer} onChangeText={setCustomer} placeholder="Nome ou telefone do cliente" /><Field label="Serviço" value={service} onChangeText={setService} placeholder="Ex.: Revisão completa" /><Field label="Valor total (R$)" value={amount} onChangeText={setAmount} placeholder="0,00" keyboardType="decimal-pad" /><Field label="Itens e observações" value={details} onChangeText={setDetails} placeholder="Peças, mão de obra, validade…" multiline /></Surface><Button title="Salvar orçamento" icon={<ClipboardList size={16} color={colors.background} />} onPress={save} /></ScrollView></KeyboardAvoidingView>;
}
function Field({ label, multiline = false, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'decimal-pad'; multiline?: boolean }) { return <View style={{ gap: 6 }}><Label style={styles.label}>{label}</Label><TextInput {...props} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} placeholderTextColor={colors.muted} style={[styles.input, multiline && { minHeight: 90, paddingTop: 12 }]} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 20, gap: 13 }, form: { gap: 14, marginVertical: 8 }, label: { color: colors.muted, fontWeight: '700', fontSize: 10 }, input: { minHeight: 47, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 12 } });

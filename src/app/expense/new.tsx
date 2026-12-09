import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Save } from 'lucide-react-native';
import { Button, Label, Surface } from '@/components/ui';
import { addExpense } from '@/features/data/firestore-data';
import { useAppStore } from '@/stores/app-store';
import { colors, radius, spacing } from '@/theme';

const categories = ['Combustível', 'Manutenção', 'Seguro', 'Impostos', 'Estacionamento', 'Outros'];
export default function NewExpenseScreen() {
  const uid = useAppStore((state) => state.uid);
  const [category, setCategory] = useState(categories[0]); const [amount, setAmount] = useState(''); const [description, setDescription] = useState(''); const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [saving, setSaving] = useState(false);
  async function save() {
    const value = Number(amount.replace(',', '.'));
    if (!uid) { Alert.alert('Entre para continuar', 'É necessário acessar sua conta para salvar uma despesa.'); return; }
    if (!Number.isFinite(value) || value <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { Alert.alert('Confira os dados', 'Informe um valor maior que zero e uma data válida.'); return; }
    setSaving(true);
    try { await addExpense(uid, { vehicleId: '', category, amountCents: Math.round(value * 100), date, description: description.trim() }); router.back(); }
    catch (error) { Alert.alert('Não foi possível salvar', error instanceof Error ? error.message : 'Tente novamente.'); }
    finally { setSaving(false); }
  }
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic"><Button title="Voltar" secondary icon={<ArrowLeft size={16} color={colors.highlight} />} onPress={() => router.back()} /><Label style={styles.eyebrow}>DESPESAS</Label><Label style={styles.title}>Registrar gasto</Label><Label style={styles.subtitle}>O registro será salvo na sua conta.</Label><Surface style={styles.form}><Label style={styles.label}>Categoria</Label><View style={styles.categories}>{categories.map((item) => <Button key={item} title={item} secondary={category !== item} onPress={() => setCategory(item)} style={styles.categoryButton} />)}</View><Field label="Valor (R$)" value={amount} onChangeText={setAmount} placeholder="0,00" keyboardType="decimal-pad" /><Field label="Data (AAAA-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-12-08" /><Field label="Descrição (opcional)" value={description} onChangeText={setDescription} placeholder="Ex.: abastecimento no Posto X" /></Surface><Button title={saving ? 'Salvando…' : 'Salvar despesa'} loading={saving} icon={<Save size={16} color={colors.background} />} onPress={() => { void save(); }} /></ScrollView></KeyboardAvoidingView>;
}
function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: 'default' | 'decimal-pad' }) { return <View style={{ gap: 6 }}><Label style={styles.label}>{label}</Label><TextInput {...props} placeholderTextColor={colors.muted} style={styles.input} /></View>; }
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, paddingTop: 20, gap: 13 }, eyebrow: { color: colors.highlight, fontSize: 9, fontWeight: '800', letterSpacing: 1.4, marginTop: 12 }, title: { fontSize: 28, fontWeight: '800' }, subtitle: { color: colors.muted, fontSize: 12 }, form: { gap: 13, marginVertical: 8 }, label: { color: colors.muted, fontWeight: '700', fontSize: 10 }, input: { minHeight: 46, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.text, fontSize: 12 }, categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, categoryButton: { minHeight: 35, paddingHorizontal: 10 } });

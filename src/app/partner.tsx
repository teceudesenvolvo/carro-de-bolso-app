import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, Building2, Link2, MapPin, Megaphone } from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import { Button, Label, Surface } from '@/components/ui';
import { colors, radius, spacing } from '@/theme';

const categories = ['Oficinas', 'Lava-jatos', 'Postos', 'Pneus', 'Autopeças'] as const;
const partnerSchema = z.object({
  partnerName: z.string().trim().min(2, 'Informe o nome da empresa.').max(80),
  cityRegion: z.string().trim().min(2, 'Informe a cidade e o estado.').max(100),
  category: z.enum(categories),
  title: z.string().trim().min(5, 'Escreva um título curto.').max(80),
  description: z.string().trim().min(10, 'Descreva a oferta em pelo menos 10 caracteres.').max(240),
  imageUrl: z.url('Informe um endereço de imagem válido.').refine((value) => value.startsWith('https://'), 'A imagem deve usar HTTPS.'),
  destinationUrl: z.url('Informe o endereço do seu site ou oferta.').refine((value) => value.startsWith('https://'), 'O destino deve usar HTTPS.'),
});
type PartnerForm = z.infer<typeof partnerSchema>;
const checkoutEndpoint = process.env.EXPO_PUBLIC_PARTNER_CHECKOUT_URL;

export default function PartnerScreen() {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const { control, handleSubmit, setError, setValue, watch } = useForm<PartnerForm>({
    defaultValues: { partnerName: '', cityRegion: '', category: 'Oficinas', title: '', description: '', imageUrl: '', destinationUrl: '' },
  });
  const selectedCategory = watch('category');

  async function submit(values: PartnerForm) {
    setSubmitError('');
    const parsed = partnerSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string') setError(field as keyof PartnerForm, { type: 'validate', message: issue.message });
      }
      return;
    }
    if (!checkoutEndpoint) {
      setSubmitError('O checkout mensal será ativado quando o backend e o preço do plano estiverem configurados.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(checkoutEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const payload = await response.json() as { checkoutUrl?: string; error?: string };
      if (!response.ok || !payload.checkoutUrl || !payload.checkoutUrl.startsWith('https://')) {
        throw new Error(payload.error ?? 'Não foi possível gerar o checkout.');
      }
      await WebBrowser.openBrowserAsync(payload.checkoutUrl);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Não foi possível iniciar o checkout. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}><ArrowLeft size={20} color={colors.text} /></Pressable>
      <View style={styles.icon}><Megaphone size={22} color={colors.background} /></View>
      <Label style={styles.eyebrow}>PARCEIROS AUTOMOTIVOS</Label>
      <Label style={styles.title}>Destaque seu negócio.</Label>
      <Label style={styles.subtitle}>Cadastre sua campanha para aparecer como patrocinada na vitrine de serviços.</Label>

      <Surface style={styles.form}>
        <Field control={control} name="partnerName" icon={<Building2 size={16} color={colors.muted} />} placeholder="Nome da empresa" />
        <Field control={control} name="cityRegion" icon={<MapPin size={16} color={colors.muted} />} placeholder="Cidade e estado (ex.: Fortaleza, CE)" />
        <View style={styles.categoryGroup}><Label style={styles.fieldLabel}>CATEGORIA</Label><View style={styles.categories}>{categories.map((category) => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: selectedCategory === category }} onPress={() => { setValue('category', category, { shouldValidate: true }); }} style={[styles.categoryChip, selectedCategory === category && styles.categoryChipSelected]}><Label style={[styles.categoryText, selectedCategory === category && styles.categoryTextSelected]}>{category}</Label></Pressable>)}</View></View>
        <Field control={control} name="title" icon={<Megaphone size={16} color={colors.muted} />} placeholder="Título do destaque" />
        <Field control={control} name="description" icon={<Megaphone size={16} color={colors.muted} />} placeholder="Descreva seu serviço ou oferta" multiline />
        <Field control={control} name="imageUrl" icon={<Link2 size={16} color={colors.muted} />} placeholder="Link HTTPS da imagem" keyboardType="url" autoCapitalize="none" />
        <Field control={control} name="destinationUrl" icon={<Link2 size={16} color={colors.muted} />} placeholder="Link HTTPS do seu site ou oferta" keyboardType="url" autoCapitalize="none" />
        {submitError ? <Label style={styles.error}>{submitError}</Label> : null}
        <Button title={submitting ? 'Preparando checkout…' : 'Continuar para mensalidade'} icon={submitting ? undefined : <ArrowRight size={17} color={colors.background} />} onPress={handleSubmit(submit)} loading={submitting} />
      </Surface>

      <Label style={styles.note}>O pagamento é processado no checkout hospedado do Pagar.me. A campanha só aparece depois da confirmação da assinatura e da aprovação editorial.</Label>
    </ScrollView>
  </KeyboardAvoidingView>;
}

type FieldName = Exclude<keyof PartnerForm, 'category'>;
function Field({ control, name, icon, placeholder, keyboardType = 'default', autoCapitalize = 'sentences', multiline = false }: {
  control: ReturnType<typeof useForm<PartnerForm>>['control'];
  name: FieldName;
  icon: React.ReactNode;
  placeholder: string;
  keyboardType?: 'default' | 'url';
  autoCapitalize?: 'none' | 'sentences';
  multiline?: boolean;
}) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => <View>
    <View style={[styles.field, multiline && styles.fieldMultiline, fieldState.error && styles.fieldInvalid]}>{icon}<TextInput accessibilityLabel={placeholder} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} placeholder={placeholder} placeholderTextColor={colors.muted} keyboardType={keyboardType} autoCapitalize={autoCapitalize} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.inputMultiline]} /></View>
    {fieldState.error ? <Label style={styles.fieldError}>{fieldState.error.message}</Label> : null}
  </View>} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: 56, paddingBottom: 44, gap: 14 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  icon: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: colors.highlight },
  title: { fontSize: 31, lineHeight: 38, fontWeight: '800', letterSpacing: -1, marginTop: -7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: -7 },
  form: { marginTop: 7, gap: 12 },
  field: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.background2, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13 },
  fieldMultiline: { minHeight: 94, alignItems: 'flex-start', paddingTop: 14 },
  fieldInvalid: { borderColor: colors.red },
  input: { flex: 1, color: colors.text, minHeight: 48, fontSize: 13 },
  inputMultiline: { minHeight: 70 },
  fieldError: { color: colors.red, fontSize: 10, marginTop: 4, marginLeft: 4 },
  fieldLabel: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8, marginBottom: 8 },
  categoryGroup: { paddingTop: 3 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryChip: { borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background2 },
  categoryChipSelected: { backgroundColor: colors.highlight, borderColor: colors.highlight },
  categoryText: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  categoryTextSelected: { color: colors.background },
  error: { color: colors.red, fontSize: 12, lineHeight: 18 },
  note: { color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
});

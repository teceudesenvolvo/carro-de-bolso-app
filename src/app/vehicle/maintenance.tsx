import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Bell, CalendarDays, Camera, Check, CircleAlert, FileText, History, ImagePlus, Trash2, Wrench, X } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { z } from 'zod';
import { PageHeader, Surface, Label, Button } from '@/components/ui';
import { addMaintenanceScheduleItem, getVehicle, lookupMaintenancePlan, saveGeneratedMaintenanceItems, saveMaintenancePlan, subscribeMaintenanceSchedule, updateMaintenanceScheduleItem, type MaintenanceScheduleRecord, type VehicleRecord } from '@/features/data/firestore-data';
import { extractMaintenanceRecommendations, nextOdometerOccurrence } from '@/features/maintenance/plan';
import { cancelMaintenanceReminders, scheduleMaintenanceDateReminder } from '@/features/maintenance/notifications';
import { deleteMaintenanceReceipt, uploadMaintenanceReceipt, type MaintenanceReceipt } from '@/features/maintenance/receipts';
import { useAppStore } from '@/stores/app-store';
import { colors, spacing } from '@/theme';

export default function VehicleMaintenanceScreen() {
  const { id, planError: initialPlanError } = useLocalSearchParams<{ id: string; planError?: string }>();
  const uid = useAppStore((state) => state.uid);
  const [vehicle, setVehicle] = useState<VehicleRecord | null>(null);
  const [items, setItems] = useState<MaintenanceScheduleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [consulting, setConsulting] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [completionItem, setCompletionItem] = useState<MaintenanceScheduleRecord | null>(null);
  const [completionDate, setCompletionDate] = useState(today());
  const [completionOdometer, setCompletionOdometer] = useState('');
  const [receipt, setReceipt] = useState<{ uri: string; name: string; contentType: string } | null>(null);
  const [savingCompletion, setSavingCompletion] = useState(false);
  const [error, setError] = useState(initialPlanError ? `O veículo foi salvo, mas o plano não ficou disponível: ${initialPlanError}` : '');

  useFocusEffect(useCallback(() => {
    if (!uid || !id) { setLoading(false); return; }
    let alive = true;
    void getVehicle(uid, id).then((data) => { if (alive) setVehicle(data); }).catch(() => { if (alive) setError('Não foi possível carregar o veículo.'); }).finally(() => { if (alive) setLoading(false); });
    const unsubscribe = subscribeMaintenanceSchedule(uid, id, setItems, (reason) => setError(reason.message));
    return () => { alive = false; unsubscribe(); };
  }, [uid, id]));

  const plan = vehicle?.maintenancePlan;
  const planReady = Boolean(plan && plan.data && typeof plan.data === 'object');
  const scheduledItems = useMemo(() => items.filter((item) => item.status === 'scheduled'), [items]);

  async function fetchPlan() {
    if (!uid || !id || !vehicle) return;
    Alert.alert('Gerar plano com IA', 'A IA pesquisa o plano de manutenção para este modelo e ano. O resultado é salvo no Firestore e reutilizado para não gerar uma nova consulta. Confira as fontes e o manual do fabricante antes de executar os serviços.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Consultar', onPress: () => { void (async () => {
        setConsulting(true); setError('');
        try {
          const result = await lookupMaintenancePlan(id, vehicle.make, vehicle.model, vehicle.year);
          const receivedAt = new Date().toISOString();
          const planSources = Array.isArray(result.data.sources) ? result.data.sources : result.data.evidence;
          const savedPlan = { provider: 'Google Gemini', requestId: result.requestId ?? null, data: result.data, sourceUrl: Array.isArray(planSources) && typeof planSources[0]?.url === 'string' ? planSources[0].url : null, receivedAt };
          await saveMaintenancePlan(uid, id, savedPlan);
          const recommendations = extractMaintenanceRecommendations(result.data).map((item) => ({ ...item, dueOdometer: nextOdometerOccurrence(vehicle.currentOdometer, item.intervalKm), sourceUpdatedAt: receivedAt }));
          if (recommendations.length) await saveGeneratedMaintenanceItems(uid, id, recommendations);
          setVehicle({ ...vehicle, maintenancePlan: savedPlan });
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'Não foi possível consultar o plano.'); }
        finally { setConsulting(false); }
      })(); } },
    ]);
  }

  async function rebuildTimelineFromSavedPlan() {
    if (!uid || !id || !vehicle || !plan?.data) return;
    const recommendations = extractMaintenanceRecommendations(plan.data).map((item) => ({ ...item, dueOdometer: nextOdometerOccurrence(vehicle.currentOdometer, item.intervalKm) }));
    if (!recommendations.length) { setError('A resposta salva não contém intervalos estruturados para organizar sem adivinhar.'); return; }
    setOrganizing(true); setError('');
    try { await saveGeneratedMaintenanceItems(uid, id, recommendations); }
    catch { setError('Não foi possível salvar a linha do tempo. Tente novamente.'); }
    finally { setOrganizing(false); }
  }

  function markDone(item: MaintenanceScheduleRecord) {
    setCompletionItem(item);
    setCompletionDate(today());
    setCompletionOdometer(String(vehicle?.currentOdometer ?? ''));
    setReceipt(null);
  }

  async function chooseReceiptFromFiles() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false });
      if (!result.canceled) {
        const file = result.assets[0];
        setReceipt({ uri: file.uri, name: file.name, contentType: file.mimeType ?? (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg') });
      }
    } catch { Alert.alert('Anexo indisponível', 'Não foi possível abrir os arquivos deste dispositivo.'); }
  }

  async function chooseReceiptPhoto(camera: boolean) {
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { Alert.alert('Permissão necessária', 'Permita o acesso à câmera para fotografar a nota fiscal.'); return; }
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.82 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.82 });
      if (!result.canceled) {
        const photo = result.assets[0];
        setReceipt({ uri: photo.uri, name: `nota-fiscal-${Date.now()}.jpg`, contentType: photo.mimeType ?? 'image/jpeg' });
      }
    } catch { Alert.alert('Foto indisponível', 'Não foi possível acessar a câmera ou as fotos.'); }
  }

  async function saveCompletion() {
    if (!uid || !id || !vehicle) return;
    if (!completionItem) return;
    if (!completionOdometer.trim()) { Alert.alert('Confira os dados', 'Informe a quilometragem do veículo na data do serviço.'); return; }
    const parsed = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data no formato AAAA-MM-DD.').refine((value) => {
        const [year, month, day] = value.split('-').map(Number);
        const parsedDate = new Date(Date.UTC(year, month - 1, day));
        return parsedDate.getUTCFullYear() === year && parsedDate.getUTCMonth() === month - 1 && parsedDate.getUTCDate() === day;
      }, 'Informe uma data válida.'),
      odometer: z.number().int().nonnegative('Informe uma quilometragem válida.'),
    }).safeParse({ date: completionDate.trim(), odometer: Number(completionOdometer) });
    if (!parsed.success) { Alert.alert('Confira os dados', parsed.error.issues[0]?.message ?? 'Informe data e quilometragem válidas.'); return; }

    const item = completionItem;
    const completedAt = new Date(`${parsed.data.date}T12:00:00.000Z`).toISOString();
    let uploadedReceipt: MaintenanceReceipt | undefined;
    setSavingCompletion(true);
    let completionSaved = false;
    try {
      if (receipt) uploadedReceipt = await uploadMaintenanceReceipt(uid, id, item.id, receipt);
      await updateMaintenanceScheduleItem(uid, id, item.id, {
        status: 'completed', completedAt, completedOdometer: parsed.data.odometer,
        ...(uploadedReceipt ? { receiptPath: uploadedReceipt.path, receiptName: uploadedReceipt.name, receiptContentType: uploadedReceipt.contentType } : {}),
      });
      completionSaved = true;
      await cancelMaintenanceReminders(item.notificationIds).catch(() => undefined);
      if (item.intervalKm || item.intervalMonths) {
        const dueDate = item.intervalMonths ? addMonths(new Date(completedAt), item.intervalMonths) : null;
        const nextId = await addMaintenanceScheduleItem(uid, id, { title: item.title, dueOdometer: item.intervalKm ? parsed.data.odometer + item.intervalKm : null, dueDate, intervalKm: item.intervalKm, intervalMonths: item.intervalMonths, status: 'scheduled', source: item.source, sourceName: item.sourceName, sourceUrl: item.sourceUrl, sourceUpdatedAt: completedAt, notes: item.notes });
        if (dueDate) {
          const notificationIds = await scheduleMaintenanceDateReminder(item.title, dueDate).catch(() => []);
          if (notificationIds.length) await updateMaintenanceScheduleItem(uid, id, nextId, { notificationIds });
        }
      }
    }
    catch (reason) {
      if (!completionSaved) {
        if (uploadedReceipt) await deleteMaintenanceReceipt(uploadedReceipt.path).catch(() => undefined);
        setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a manutenção. Confira sua conexão e tente novamente.');
      } else setError('Manutenção registrada. Não foi possível criar o próximo lembrete; você pode configurá-lo depois.');
    }
    finally { setSavingCompletion(false); setCompletionItem(null); setReceipt(null); }
  }

  if (loading) return <View style={styles.root}><PageHeader onBack={() => router.back()} eyebrow="GARAGEM" title="Manutenções" /><ActivityIndicator color={colors.highlight} /></View>;
  return <View style={styles.root}>
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <PageHeader onBack={() => router.back()} eyebrow="MANUTENÇÃO DO VEÍCULO" title="Plano e lembretes" subtitle={vehicle ? `${vehicle.make} ${vehicle.model} · ${vehicle.year}` : 'Veículo não encontrado'} />
      <Button title="Histórico de manutenção" secondary icon={<History size={16} color={colors.highlight} />} onPress={() => router.push({ pathname: '/vehicle/history', params: { id } })} />
      {error ? <Surface style={styles.error}><CircleAlert size={17} color={colors.highlight} /><Label style={styles.errorText}>{error}</Label></Surface> : null}
      {!planReady ? <Surface style={styles.provider}>
        <View style={styles.providerIcon}><Wrench size={18} color={colors.highlight} /></View>
        <Label style={styles.sectionHeading}>Montar plano do veículo</Label>
        <Label style={styles.copy}>A IA pesquisa fontes oficiais para este modelo e ano. A resposta e as referências ficam salvas no Firestore e são reutilizadas para este veículo.</Label>
        <Button title={consulting ? 'Gerando plano…' : 'Gerar plano com IA'} secondary loading={consulting} icon={consulting ? undefined : <Wrench size={16} color={colors.highlight} />} onPress={() => { void fetchPlan(); }} />
        <Label style={styles.source}>A IA pode errar ou não encontrar o manual exato. Confira as fontes antes de executar os serviços.</Label>
      </Surface> : <Surface style={styles.planSummary}><View style={styles.planSummaryIcon}><Check size={17} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.planSummaryTitle}>Plano salvo para este veículo</Label><Label style={styles.source}>Fonte: Google Gemini · {typeof plan?.receivedAt === 'string' ? new Date(plan.receivedAt).toLocaleDateString('pt-BR') : 'data não informada'}</Label></View></Surface>}

      <View style={styles.listHeading}><View><Label style={styles.sectionHeading}>Linha do tempo</Label><Label style={styles.copy}>{scheduledItems.length ? `${scheduledItems.length} itens previstos pelo plano` : 'Nenhum intervalo estruturado foi retornado pelo provedor.'}</Label></View><Bell size={18} color={colors.highlight} /></View>
      {scheduledItems.map((item, index) => <View key={item.id} style={styles.timelineRow}><View style={styles.timelineRail}><View style={styles.timelineDot} />{index < scheduledItems.length - 1 ? <View style={styles.timelineLine} /> : null}</View><Surface style={styles.item}><View style={styles.itemTop}><View style={styles.itemIcon}><CalendarDays size={16} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.itemTitle}>{item.title}</Label><Label style={styles.itemDetail}>{item.dueOdometer !== null ? `Próxima aos ${item.dueOdometer.toLocaleString('pt-BR')} km` : 'Quilometragem ainda não indicada'}</Label><Label style={styles.source}>{[item.intervalKm ? `a cada ${item.intervalKm.toLocaleString('pt-BR')} km` : '', item.intervalMonths ? `a cada ${item.intervalMonths} meses` : ''].filter(Boolean).join(' ou ') || item.sourceName || 'Intervalo conforme manual'}</Label>{item.intervalMonths && !item.dueDate ? <Label style={styles.dateBaseline}>Data da última manutenção necessária para calcular o prazo por tempo.</Label> : null}{item.notes ? <Label style={styles.source}>{item.notes}</Label> : null}</View><Pressable accessibilityRole="button" accessibilityLabel={`Marcar ${item.title} como concluído`} onPress={() => { void markDone(item); }} style={styles.done}><Check size={17} color={colors.highlight} /></Pressable></View></Surface></View>)}
      {planReady && scheduledItems.length === 0 ? <Surface style={styles.noTimeline}><CircleAlert size={18} color={colors.amber} /><Label style={styles.copy}>O plano foi salvo, mas o retorno ainda não está organizado em etapas. Confira o manual e a resposta abaixo; a organização não faz outra chamada de IA.</Label><PlanPreview data={plan?.data} />{extractMaintenanceRecommendations(plan?.data).length ? <Button title={organizing ? 'Salvando etapas…' : 'Organizar linha do tempo'} secondary loading={organizing} onPress={() => { void rebuildTimelineFromSavedPlan(); }} /> : null}</Surface> : null}
      {planReady && scheduledItems.length > 0 ? <Surface style={styles.sourceCard}><Label style={styles.sourceHeading}>Resposta e referências da IA</Label><PlanPreview data={plan?.data} /><Label style={styles.source}>Confira a versão, o manual original e as condições do veículo antes de executar qualquer serviço.</Label></Surface> : null}
      {items.some((item) => item.status === 'completed') ? <Surface style={styles.completed}><Label style={styles.completedTitle}>Concluídos</Label>{items.filter((item) => item.status === 'completed').map((item) => <Label key={item.id} style={styles.completedText}>{item.title}{item.completedOdometer !== undefined ? ` · ${item.completedOdometer.toLocaleString('pt-BR')} km` : ''}</Label>)}</Surface> : null}
      <View style={{ height: 95 }} />
    </ScrollView>
    <Modal visible={Boolean(completionItem)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!savingCompletion) setCompletionItem(null); }}>
      <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <View style={styles.modalHeader}><View style={{ flex: 1 }}><Label style={styles.sectionHeading}>Registrar manutenção</Label><Label style={styles.copy}>{completionItem?.title}</Label></View><Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={savingCompletion} onPress={() => setCompletionItem(null)} style={styles.closeButton}><X size={19} color={colors.highlight} /></Pressable></View>
          <Surface style={styles.completionForm}>
            <View style={styles.formField}><Label style={styles.fieldLabel}>Data do serviço</Label><TextInput value={completionDate} onChangeText={setCompletionDate} placeholder="AAAA-MM-DD" placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel="Data em que o serviço foi realizado" /></View>
            <View style={styles.formField}><Label style={styles.fieldLabel}>Quilometragem</Label><TextInput value={completionOdometer} onChangeText={setCompletionOdometer} keyboardType="number-pad" placeholder="Ex.: 125000" placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel="Quilometragem na data do serviço" /></View>
            <Label style={styles.fieldLabel}>Nota fiscal (opcional)</Label>
            <View style={styles.receiptActions}>
              <Pressable accessibilityRole="button" onPress={() => { void chooseReceiptFromFiles(); }} style={styles.receiptAction}><FileText size={17} color={colors.highlight} /><Label style={styles.receiptActionText}>Arquivo</Label></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { void chooseReceiptPhoto(true); }} style={styles.receiptAction}><Camera size={17} color={colors.highlight} /><Label style={styles.receiptActionText}>Fotografar</Label></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { void chooseReceiptPhoto(false); }} style={styles.receiptAction}><ImagePlus size={17} color={colors.highlight} /><Label style={styles.receiptActionText}>Fotos</Label></Pressable>
            </View>
            {receipt ? <View style={styles.selectedReceipt}><FileText size={15} color={colors.highlight} /><Label numberOfLines={1} style={styles.selectedReceiptName}>{receipt.name}</Label><Pressable accessibilityRole="button" accessibilityLabel="Remover anexo" onPress={() => setReceipt(null)}><Trash2 size={16} color={colors.muted} /></Pressable></View> : <Label style={styles.copy}>PDF ou imagem até 20 MB. O arquivo será privado na sua conta.</Label>}
          </Surface>
          <Button title={savingCompletion ? 'Salvando manutenção…' : 'Salvar manutenção realizada'} loading={savingCompletion} icon={!savingCompletion ? <Check size={17} color={colors.background} /> : undefined} onPress={() => { void saveCompletion(); }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  </View>;
}
function PlanPreview({ data }: { data: unknown }) {
  const record = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {};
  const answer = typeof record.answer === 'string' ? record.answer : '';
  let structuredAnswer: Record<string, unknown> | null = null;
  if (answer) {
    const jsonText = answer.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    try { const parsed = JSON.parse(jsonText) as unknown; if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) structuredAnswer = parsed as Record<string, unknown>; } catch { /* Render the assistant's text when it is not JSON. */ }
  }
  const evidence = formatSourceValues(record.sources).length ? formatSourceValues(record.sources) : formatSourceValues(record.evidence);
  const limitations = [...formatSourceValues(record.limitations), ...formatSourceValues(structuredAnswer?.limitations)];
  return <View style={styles.planPreview}>
    {answer && !structuredAnswer ? <Label style={styles.planLine}>{answer}</Label> : null}
    {evidence.map((line, index) => <Label key={`evidence-${index}`} style={styles.planLine}>{`Referência: ${line}`}</Label>)}
    {limitations.map((line, index) => <Label key={`limitation-${index}`} style={styles.dateBaseline}>{`Limitação: ${line}`}</Label>)}
    {!answer && !evidence.length && !limitations.length ? <Label style={styles.copy}>O provedor guardou o plano, mas não retornou uma resposta textual ou referências resumíveis.</Label> : null}
  </View>;
}
function formatSourceValues(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap((entry) => formatSourceValues(entry)).slice(0, 8);
  if (value && typeof value === 'object') return Object.entries(value as Record<string, unknown>).flatMap(([key, entry]) => formatSourceValues(entry).map((line) => `${key}: ${line}`)).slice(0, 8);
  return [];
}
function addMonths(from: Date, count: number) { const result = new Date(from); result.setMonth(result.getMonth() + count); return result.toISOString().slice(0, 10); }
function today() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 18, gap: 13 },
  provider: { gap: 9, borderColor: 'rgba(185,243,206,0.2)' }, providerIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(185,243,206,0.1)' },
  sectionHeading: { fontSize: 15, fontWeight: '800' }, copy: { fontSize: 10, color: colors.muted, lineHeight: 15 }, source: { fontSize: 9, color: colors.muted }, planSummary: { flexDirection: 'row', alignItems: 'center', gap: 10 }, planSummaryIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(185,243,206,0.1)' }, planSummaryTitle: { fontSize: 12, fontWeight: '800' },
  error: { flexDirection: 'row', gap: 9, alignItems: 'center' }, errorText: { flex: 1, color: colors.highlight, fontSize: 10, lineHeight: 15 }, planPreview: { gap: 5, padding: 10, borderRadius: 12, backgroundColor: colors.background2 }, planLine: { color: colors.muted, fontSize: 9, lineHeight: 14 }, sourceCard: { gap: 9 }, sourceHeading: { fontSize: 12, fontWeight: '800' }, noTimeline: { gap: 9, alignItems: 'flex-start' }, listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }, timelineRow: { flexDirection: 'row', gap: 9 }, timelineRail: { width: 15, alignItems: 'center', paddingTop: 16 }, timelineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.highlight }, timelineLine: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 5 }, item: { flex: 1, padding: 12 }, itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, itemIcon: { width: 35, height: 35, borderRadius: 12, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, itemTitle: { fontSize: 12, fontWeight: '800' }, itemDetail: { marginTop: 3, color: colors.text, fontSize: 10 }, dateBaseline: { color: colors.amber, fontSize: 8, lineHeight: 12, marginTop: 3 }, done: { width: 36, height: 36, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, completed: { gap: 7, opacity: 0.75 }, completedTitle: { fontSize: 12, fontWeight: '800' }, completedText: { color: colors.muted, fontSize: 10 },
  modalRoot: { flex: 1, backgroundColor: colors.background }, modalContent: { padding: spacing.lg, paddingTop: 24, gap: 16 }, modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 }, closeButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, completionForm: { gap: 12 }, formField: { gap: 6 }, fieldLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' }, input: { minHeight: 48, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background2, paddingHorizontal: 14, color: colors.text, fontSize: 14 }, receiptActions: { flexDirection: 'row', gap: 8 }, receiptAction: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 5 }, receiptActionText: { color: colors.highlight, fontSize: 10, fontWeight: '700' }, selectedReceipt: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: colors.background2 }, selectedReceiptName: { flex: 1, color: colors.text, fontSize: 10 },
});

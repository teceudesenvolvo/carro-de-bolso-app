import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FileText, History, Share2 } from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Button, Label, PageHeader, Surface } from '@/components/ui';
import { getVehicle, subscribeMaintenanceSchedule, type MaintenanceScheduleRecord, type VehicleRecord } from '@/features/data/firestore-data';
import { downloadMaintenanceReceipt } from '@/features/maintenance/receipts';
import { useAppStore } from '@/stores/app-store';
import { colors, spacing } from '@/theme';

export default function MaintenanceHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useAppStore((state) => state.uid);
  const [vehicle, setVehicle] = useState<VehicleRecord | null>(null);
  const [items, setItems] = useState<MaintenanceScheduleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingPdf, setCreatingPdf] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    if (!uid || !id) { setLoading(false); return; }
    let alive = true;
    void getVehicle(uid, id).then((value) => { if (alive) setVehicle(value); }).catch(() => { if (alive) setError('Não foi possível carregar os dados do veículo.'); });
    const unsubscribe = subscribeMaintenanceSchedule(uid, id, (records) => {
      if (alive) { setItems(records); setLoading(false); }
    }, () => { if (alive) { setError('Não foi possível carregar o histórico.'); setLoading(false); } });
    return () => { alive = false; unsubscribe(); };
  }, [uid, id]));

  const completed = useMemo(() => items.filter((item) => item.status === 'completed').sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')), [items]);

  async function viewReceipt(item: MaintenanceScheduleRecord) {
    if (!item.receiptPath) return;
    try {
      const localUri = await downloadMaintenanceReceipt(item.receiptPath, item.receiptName ?? 'nota-fiscal');
      await Sharing.shareAsync(localUri, { mimeType: item.receiptContentType ?? 'application/octet-stream', dialogTitle: 'Abrir nota fiscal' });
    }
    catch { Alert.alert('Nota fiscal indisponível', 'Não foi possível abrir este anexo. Verifique sua conexão e as regras do Firebase Storage.'); }
  }

  async function createPdf() {
    if (!vehicle || completed.length === 0) return;
    setCreatingPdf(true);
    try {
      const records = completed.map((item) => `<article class="record"><div class="record-top"><h2>${escapeHtml(item.title)}</h2><span>${formatDate(item.completedAt)}</span></div><p><b>Quilometragem:</b> ${item.completedOdometer === undefined ? 'não informada' : `${item.completedOdometer.toLocaleString('pt-BR')} km`}</p>${item.notes ? `<p><b>Observações:</b> ${escapeHtml(item.notes)}</p>` : ''}${item.receiptName ? `<p class="receipt">Nota fiscal anexada: ${escapeHtml(item.receiptName)}</p>` : '<p class="receipt">Sem nota fiscal anexada</p>'}</article>`).join('');
      const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><style>
        @page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;color:#17251e;margin:0;font-size:11pt}.letterhead{background:#071a12;color:#f2f8f4;padding:22px 24px;border-radius:12px;display:flex;align-items:center;gap:14px}.brand-mark{width:42px;height:42px;border:2px solid #b9f3ce;border-radius:13px;color:#b9f3ce;font-size:23px;font-weight:800;display:flex;align-items:center;justify-content:center}.brand-name{font-size:15px;letter-spacing:2px;font-weight:800}.brand-subtitle{font-size:9px;letter-spacing:1.5px;color:#b9f3ce;margin-top:5px}.rule{height:4px;background:#15966a;margin:0 0 25px;border-radius:0 0 4px 4px}h1{font-size:24px;margin:25px 0 6px}.vehicle{color:#53675c;margin:0 0 24px}.meta{font-size:9px;color:#76877d;margin-top:20px;border-top:1px solid #d8e3dc;padding-top:12px}.record{border:1px solid #d5e4db;border-radius:12px;padding:16px 18px;margin:0 0 12px;page-break-inside:avoid}.record-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.record h2{font-size:14px;margin:0 0 10px;color:#0b3927}.record-top span{font-size:10px;color:#53675c;white-space:nowrap}.record p{margin:5px 0;color:#35483d}.receipt{font-size:9px;color:#53675c}.footer{margin-top:28px;padding-top:10px;border-top:1px solid #d8e3dc;font-size:9px;color:#76877d;text-align:center}
      </style></head><body><header class="letterhead"><div class="brand-mark">B</div><div><div class="brand-name">CARRO DE BOLSO</div><div class="brand-subtitle">HISTÓRICO DE MANUTENÇÃO</div></div></header><div class="rule"></div><h1>Manutenções realizadas</h1><p class="vehicle">${escapeHtml(`${vehicle.make} ${vehicle.model} · ${vehicle.year}`)}${vehicle.plate ? ` · ${escapeHtml(vehicle.plate)}` : ''}</p>${records}<p class="meta">Documento gerado pelo proprietário em ${new Date().toLocaleDateString('pt-BR')}. Recomendações e registros são informativos; consulte o manual do veículo e um profissional qualificado.</p><footer class="footer">CARRO DE BOLSO · Seu veículo organizado</footer></body></html>`;
      const file = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Compartilhar histórico de manutenção', UTI: 'com.adobe.pdf' });
      else await Share.share({ title: 'Histórico de manutenção', url: file.uri, message: 'Histórico de manutenção do veículo.' });
    } catch { Alert.alert('PDF não gerado', 'Não foi possível criar ou compartilhar o histórico. Tente novamente.'); }
    finally { setCreatingPdf(false); }
  }

  return <View style={styles.root}><ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
    <PageHeader onBack={() => router.back()} eyebrow="GARAGEM" title="Histórico de manutenção" subtitle={vehicle ? `${vehicle.make} ${vehicle.model} · ${vehicle.year}` : 'Registros de serviços realizados'} />
    {loading ? <ActivityIndicator color={colors.highlight} /> : null}
    {error ? <Surface><Label style={styles.error}>{error}</Label></Surface> : null}
    {!loading && completed.length > 0 ? <>
      <Surface style={styles.summary}><View style={styles.summaryIcon}><History size={18} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.summaryTitle}>{completed.length} {completed.length === 1 ? 'manutenção registrada' : 'manutenções registradas'}</Label><Label style={styles.copy}>Histórico privado salvo junto ao plano deste veículo.</Label></View></Surface>
      {completed.map((item) => <Surface key={item.id} style={styles.record}><View style={styles.recordHeading}><View style={styles.recordIcon}><FileText size={17} color={colors.highlight} /></View><View style={{ flex: 1 }}><Label style={styles.recordTitle}>{item.title}</Label><Label style={styles.copy}>{formatDate(item.completedAt)} · {item.completedOdometer === undefined ? 'quilometragem não informada' : `${item.completedOdometer.toLocaleString('pt-BR')} km`}</Label></View></View>{item.notes ? <Label style={styles.note}>{item.notes}</Label> : null}{item.receiptName ? <Pressable accessibilityRole="button" onPress={() => { void viewReceipt(item); }} style={styles.receipt}><FileText size={15} color={colors.highlight} /><Label style={styles.receiptText} numberOfLines={1}>{item.receiptName}</Label><Label style={styles.openText}>Abrir</Label></Pressable> : <Label style={styles.noReceipt}>Sem nota fiscal anexada</Label>}</Surface>)}
      <Button title={creatingPdf ? 'Preparando PDF…' : 'Criar PDF e compartilhar'} loading={creatingPdf} icon={!creatingPdf ? <Share2 size={17} color={colors.background} /> : undefined} onPress={() => { void createPdf(); }} />
    </> : null}
    {!loading && completed.length === 0 ? <Surface style={styles.empty}><View style={styles.summaryIcon}><History size={18} color={colors.highlight} /></View><Label style={styles.emptyTitle}>Seu histórico começa aqui</Label><Label style={styles.copy}>Quando você concluir uma manutenção no plano, ela aparecerá nesta página. Também poderá anexar a nota fiscal.</Label></Surface> : null}
    <View style={{ height: 30 }} />
  </ScrollView></View>;
}

function formatDate(value?: string) {
  if (!value) return 'Data não informada';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Data não informada' : date.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.md, paddingTop: 18, gap: 13 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 11 }, summaryIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(185,243,206,0.1)' }, summaryTitle: { fontSize: 13, fontWeight: '800' }, copy: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  record: { gap: 10 }, recordHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 }, recordIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(185,243,206,0.1)', alignItems: 'center', justifyContent: 'center' }, recordTitle: { fontSize: 12, fontWeight: '800' }, note: { color: colors.muted, fontSize: 10, lineHeight: 15 }, receipt: { minHeight: 39, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 8 }, receiptText: { flex: 1, fontSize: 10, color: colors.highlight }, openText: { fontSize: 10, color: colors.highlight, fontWeight: '700' }, noReceipt: { fontSize: 9, color: colors.muted }, empty: { gap: 10, alignItems: 'flex-start' }, emptyTitle: { fontWeight: '800', fontSize: 15 }, error: { color: colors.red, fontSize: 11 },
});

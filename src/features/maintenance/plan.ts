import type { MaintenanceScheduleRecord } from '@/features/data/firestore-data';

type Recommendation = Omit<MaintenanceScheduleRecord, 'id'>;
type RecordValue = Record<string, unknown>;

const titleKeys = new Set(['nome', 'titulo', 'servico', 'manutencao', 'item', 'descricao', 'operation', 'service', 'name', 'title']);
const kmKeys = new Set(['km', 'quilometragem', 'intervalokm', 'intervaloquilometragem', 'quilometros', 'mileage', 'kilometers', 'kilometres']);
const monthKeys = new Set(['mes', 'meses', 'intervalomeses', 'intervalotempo', 'tempo', 'months', 'month']);

function normalizeKey(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]/g, '');
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string') return null;
  const match = value.match(/[\d][\d.\s]*/);
  if (!match) return null;
  const parsed = Number(match[0].replace(/[.\s]/g, ''));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function intervalsFromText(value: string): { km: number | null; months: number | null } {
  const kmMatch = value.match(/([\d][\d.\s]*)\s*(?:mil\s*)?(?:km|quil[oô]metros?)/i);
  const monthMatch = value.match(/([\d]+)\s*(?:mes(?:es)?|months?)/i);
  const km = kmMatch ? readNumber(kmMatch[1]) : null;
  const months = monthMatch ? readNumber(monthMatch[1]) : null;
  return { km, months };
}

function humanize(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\w/, (letter) => letter.toLocaleUpperCase('pt-BR'));
}

function recordTitle(record: RecordValue, fallback: string) {
  for (const [key, value] of Object.entries(record)) {
    if (titleKeys.has(normalizeKey(key)) && typeof value === 'string' && value.trim()) return value.trim();
  }
  return humanize(fallback) || '';
}

function parseRecord(record: RecordValue, fallback: string): Recommendation | null {
  const title = recordTitle(record, fallback);
  if (!title || /^(?:plano|manutencoes|revisoes|items|itens)$/i.test(title)) return null;
  let intervalKm: number | null = null;
  let intervalMonths: number | null = null;
  const notes: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    const normalized = normalizeKey(key);
    if (kmKeys.has(normalized)) intervalKm = readNumber(value) ?? intervalKm;
    if (monthKeys.has(normalized)) intervalMonths = readNumber(value) ?? intervalMonths;
    if (typeof value === 'string') {
      const intervals = intervalsFromText(value);
      intervalKm = intervalKm ?? intervals.km;
      intervalMonths = intervalMonths ?? intervals.months;
      if (!titleKeys.has(normalized) && !kmKeys.has(normalized) && !monthKeys.has(normalized)) notes.push(value.trim());
    }
  }
  if (!intervalKm && !intervalMonths) return null;
  const extraNotes = notes.filter(Boolean).slice(0, 2).join(' · ');
  return {
    title,
    dueOdometer: null,
    dueDate: null,
    intervalKm,
    intervalMonths,
    ...(extraNotes ? { notes: extraNotes } : {}),
    status: 'scheduled',
    source: 'carpedia',
    sourceName: 'Copiloto Carpedia · confira o manual do fabricante',
    sourceUrl: 'https://www.carpedia.com.br/copiloto',
    sourceUpdatedAt: new Date().toISOString(),
  };
}

export function extractMaintenanceRecommendations(data: unknown): Recommendation[] {
  const results: Recommendation[] = [];
  const seen = new Set<string>();
  const push = (item: Recommendation) => {
    const fingerprint = `${normalizeKey(item.title)}:${item.intervalKm ?? ''}:${item.intervalMonths ?? ''}`;
    if (!seen.has(fingerprint)) { seen.add(fingerprint); results.push(item); }
  };
  const answer = data && typeof data === 'object' && !Array.isArray(data) && 'answer' in data && typeof data.answer === 'string' ? data.answer : null;
  if (answer) {
    const jsonText = answer.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    try {
      const parsed = JSON.parse(jsonText) as unknown;
      if (parsed && typeof parsed === 'object') return extractMaintenanceRecommendations(parsed);
    } catch { /* Copiloto can return a readable manual table instead of JSON. */ }
    for (const line of answer.split(/\r?\n/)) {
      if (!/\d[\d.,\s]*\s*(?:km|quil[oô]metros?|mes(?:es)?|months?)/i.test(line)) continue;
      const cells = line.split('|').map((cell) => cell.trim()).filter(Boolean);
      const title = cells.length > 1 ? cells[0] : line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\s*(?:a cada\s*)?\d[\d.,\s]*\s*(?:km|quil[oô]metros?|mes(?:es)?|months?).*$/i, '').replace(/[:–—-]\s*$/, '').trim();
      if (!title || /^(?:servi[cç]o|manuten[cç][aã]o|item|quilometragem|intervalo)$/i.test(title)) continue;
      const intervals = intervalsFromText(line);
      const item = parseRecord({ title, intervalKm: intervals.km, intervalMonths: intervals.months, notes: line.trim() }, title);
      if (item) push(item);
    }
    if (results.length) return results;
  }
  const visit = (value: unknown, fallback: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${fallback} ${index + 1}`));
      return;
    }
    if (!value || typeof value !== 'object') {
      if (typeof value === 'string') {
        const intervals = intervalsFromText(value);
        if ((intervals.km || intervals.months) && fallback) {
          const item = parseRecord({ title: fallback, intervalKm: intervals.km, intervalMonths: intervals.months, notes: value }, fallback);
          if (item) push(item);
        }
      }
      return;
    }
    const record = value as RecordValue;
    const parsed = parseRecord(record, fallback);
    if (parsed) push(parsed);
    for (const [key, nested] of Object.entries(record)) visit(nested, key);
  };
  visit(data, '');
  return results;
}

export function nextOdometerOccurrence(currentOdometer: number, intervalKm: number | null): number | null {
  if (!intervalKm || !Number.isFinite(currentOdometer) || currentOdometer < 0) return null;
  return (Math.floor(currentOdometer / intervalKm) + 1) * intervalKm;
}

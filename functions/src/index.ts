import { createHmac, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { defineInt, defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { parse } from 'csv-parse/sync';

initializeApp();
const db = getFirestore();
const pagarmeKey = defineSecret('PAGARME_SECRET_KEY');
const vehicleLookupKey = defineSecret('SIMPLES_API_KEY');
const monthlyPriceCents = defineInt('PARTNER_MONTHLY_PRICE_CENTS', { default: 0 });
const region = 'southamerica-east1';
const applicationCollection = 'partnerApplications';
const campaignCollection = 'advertisements';
const fuelPriceCollection = 'fuelPrices';

export const lookupVehicleByPlate = onCall({ region, secrets: [vehicleLookupKey], timeoutSeconds: 30 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta para consultar a placa.');
  const plate = typeof request.data?.plate === 'string' ? request.data.plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : '';
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)) {
    throw new HttpsError('invalid-argument', 'Digite uma placa válida no padrão ABC1D23 ou ABC1234.');
  }
  const apiKey = vehicleLookupKey.value();
  if (!apiKey) throw new HttpsError('failed-precondition', 'A integração de consulta por placa ainda está aguardando a chave do provedor.');

  let response: Response;
  try {
    response = await fetch('https://api.simplesapi.com.br/v1/vehicle/plate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ plate }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpsError('unavailable', 'Não foi possível acessar o serviço de consulta. Tente novamente.');
  }
  if (response.status === 404) {
    throw new HttpsError('not-found', 'Não encontramos dados para essa placa. A consulta foi cobrada pelo provedor; não a repita para evitar outra cobrança.', { billable: true });
  }
  if (response.status === 422) throw new HttpsError('invalid-argument', 'A placa não passou pela validação do provedor.');
  if (!response.ok) throw new HttpsError('unavailable', response.status === 402 ? 'O saldo da consulta por placa acabou.' : 'O serviço de consulta está indisponível.');

  const payload = await response.json() as { plate?: unknown; vehicle_info?: Record<string, unknown> | null };
  const vehicle = payload.vehicle_info;
  if (!vehicle || typeof vehicle.brand !== 'string' || typeof vehicle.model !== 'string') {
    throw new HttpsError('not-found', 'Não encontramos dados para essa placa. A consulta foi cobrada pelo provedor; não a repita para evitar outra cobrança.', { billable: true });
  }
  const modelYear = vehicle.model_year;
  const manufacturingYear = vehicle.year;
  if (typeof manufacturingYear !== 'number' && typeof modelYear !== 'number') {
    throw new HttpsError('data-loss', 'O provedor não retornou o ano do veículo. Confira e preencha esse campo manualmente.');
  }
  return {
    plate,
    make: vehicle.brand,
    model: vehicle.version && typeof vehicle.version === 'string' ? `${vehicle.model} ${vehicle.version}` : vehicle.model,
    year: typeof manufacturingYear === 'number' && typeof modelYear === 'number' ? `${manufacturingYear}/${modelYear}` : String(modelYear ?? manufacturingYear),
    color: typeof vehicle.color === 'string' ? vehicle.color : '',
    fuel: typeof vehicle.fuel === 'string' ? vehicle.fuel : '',
  };
});

type FuelType = 'gasolina' | 'etanol' | 'diesel_s10' | 'diesel_s500' | 'gnv';
type FuelRow = {
  region: string;
  uf: string;
  city: string;
  cnpj: string;
  station: string;
  street: string;
  number: string;
  district: string;
  product: string;
  date: string;
  price: number;
  brand: string;
};

type PartnerApplicationInput = {
  partnerName?: unknown;
  cityRegion?: unknown;
  category?: unknown;
  title?: unknown;
  description?: unknown;
  imageUrl?: unknown;
  destinationUrl?: unknown;
};

type PartnerCampaign = {
  id: string;
  category?: string;
  cityRegion?: string;
  updatedAt?: Timestamp;
  partnerName?: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  destinationUrl?: string;
};

const categories = new Set(['Oficinas', 'Lava-jatos', 'Postos', 'Pneus', 'Autopeças']);

export const createPartnerCheckout = onRequest({ region, secrets: [pagarmeKey], cors: true }, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const price = monthlyPriceCents.value();
  if (!Number.isSafeInteger(price) || price <= 0) {
    response.status(503).json({ error: 'O plano mensal ainda está sendo configurado.' });
    return;
  }

  const input = request.body && typeof request.body === 'object' ? request.body as PartnerApplicationInput : {};
  const partnerName = boundedText(input.partnerName, 2, 80);
  const cityRegion = boundedText(input.cityRegion, 2, 100);
  const category = typeof input.category === 'string' && categories.has(input.category) ? input.category : null;
  const title = boundedText(input.title, 5, 80);
  const description = boundedText(input.description, 10, 240);
  const imageUrl = safeHttpsUrl(input.imageUrl);
  const destinationUrl = safeHttpsUrl(input.destinationUrl);
  if (!partnerName || !cityRegion || !category || !title || !description || !imageUrl || !destinationUrl) {
    response.status(400).json({ error: 'Confira os dados da empresa e do destaque.' });
    return;
  }

  const ipHash = createHash('sha256').update(request.ip ?? 'unknown').digest('hex');
  const rateLimit = db.collection('publicEndpointRateLimits').doc(`partner-checkout-${ipHash}`);
  const now = Timestamp.now();
  const mayContinue = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(rateLimit);
    const nextAllowedAt = snapshot.exists ? snapshot.get('nextAllowedAt') as Timestamp : null;
    if (nextAllowedAt && nextAllowedAt.toMillis() > now.toMillis()) return false;
    transaction.set(rateLimit, { nextAllowedAt: Timestamp.fromMillis(now.toMillis() + 30_000), updatedAt: now });
    return true;
  });
  if (!mayContinue) {
    response.status(429).json({ error: 'Aguarde um pouco antes de solicitar outro link.' });
    return;
  }

  const applicationId = randomUUID();
  const applicationRef = db.collection(applicationCollection).doc(applicationId);
  const orderCode = `cdb_${applicationId}`;
  const planId = await getOrCreateMonthlyPlan(pagarmeKey.value(), price);
  const checkout = await createPaymentLink(pagarmeKey.value(), planId, orderCode, partnerName);

  await applicationRef.set({
    partnerName, cityRegion, category, title, description, imageUrl, destinationUrl,
    orderCode,
    paymentLinkId: checkout.id,
    paymentLinkUrl: checkout.url,
    monthlyPriceCents: price,
    reviewStatus: 'pending',
    subscriptionStatus: 'pending',
    campaignStatus: 'inactive',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  response.status(200).json({ checkoutUrl: checkout.url });
});

export const pagarmeWebhook = onRequest({ region, secrets: [pagarmeKey] }, async (request, response) => {
  if (request.method !== 'POST') {
    response.status(405).send('Method not allowed');
    return;
  }

  const signature = request.get('X-Hub-Signature') ?? '';
  const rawBody = request.rawBody;
  const expected = createHmac('sha1', pagarmeKey.value()).update(rawBody).digest('hex');
  const supplied = signature.replace(/^sha1=/i, '').toLowerCase();
  if (!safeEqualHex(expected, supplied)) {
    response.status(401).send('Invalid signature');
    return;
  }

  const payload = request.body as { id?: string; type?: string; event?: string; data?: Record<string, unknown> };
  const eventType = payload.type ?? payload.event ?? '';
  const data = payload.data ?? {};
  const orderCode = findOrderCode(data);
  const subscriptionId = findString(data, ['subscription_id', 'id']);
  const applicationId = orderCode?.startsWith('cdb_') ? orderCode.slice(4) : null;
  let applicationRef = applicationId ? db.collection(applicationCollection).doc(applicationId) : null;

  if (!applicationRef && subscriptionId) {
    const matches = await db.collection(applicationCollection).where('subscriptionId', '==', subscriptionId).limit(1).get();
    if (!matches.empty) applicationRef = matches.docs[0].ref;
  }
  if (!applicationRef) {
    response.status(200).send('Event accepted');
    return;
  }

  const current = await applicationRef.get();
  if (!current.exists) {
    response.status(200).send('Application not found');
    return;
  }

  const status = findString(data, ['status'])?.toLowerCase();
  let subscriptionStatus: 'active' | 'inactive' | 'delinquent' | null = null;
  if (eventType.includes('canceled') || eventType.includes('expired') || ['canceled', 'cancelled', 'expired', 'inactive'].includes(status ?? '')) {
    subscriptionStatus = 'inactive';
  } else if (eventType.includes('payment_failed') || ['failed', 'past_due', 'unpaid'].includes(status ?? '')) {
    subscriptionStatus = 'delinquent';
  } else if (eventType.includes('paid') || eventType === 'subscription.created' || status === 'active') {
    subscriptionStatus = 'active';
  }

  if (subscriptionStatus) {
    const reviewStatus = current.get('reviewStatus');
    const campaignStatus = subscriptionStatus === 'active' && reviewStatus === 'approved' ? 'active' : 'inactive';
    await applicationRef.set({
      subscriptionStatus,
      campaignStatus,
      subscriptionId: subscriptionId ?? current.get('subscriptionId') ?? null,
      lastBillingEvent: eventType,
      lastBillingEventAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  response.status(200).send('Event accepted');
});

export const partnerSpotlight = onRequest({ region, cors: true }, async (request, response) => {
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Método não permitido.' });
    return;
  }
  const category = typeof request.query.category === 'string' ? request.query.category : 'Todos';
  const requestedRegion = typeof request.query.region === 'string' ? normalizeRegion(request.query.region) : '';
  const snapshot = await db.collection(applicationCollection)
    .where('subscriptionStatus', '==', 'active')
    .where('reviewStatus', '==', 'approved')
    .limit(50)
    .get();
  const campaign = snapshot.docs
    .map((document) => ({ id: document.id, ...document.data() }) as PartnerCampaign)
    .filter((item) => (category === 'Todos' || item.category === category)
      && (!requestedRegion || normalizeRegion(String(item.cityRegion ?? '')) === requestedRegion))
    .sort((left, right) => (right.updatedAt?.toMillis?.() ?? 0) - (left.updatedAt?.toMillis?.() ?? 0))
    .map((item) => ({
      id: item.id,
      partnerName: item.partnerName,
      title: item.title,
      description: item.description,
      imageUrl: item.imageUrl,
      destinationUrl: item.destinationUrl,
    }))[0] ?? null;
  response.set('Cache-Control', 'no-store').status(200).json({ campaign });
});

/**
 * Imports the official latest-four-weeks ANP CSVs once a day. Prices are
 * sampled weekly; this task does not imply real-time pump-price coverage.
 */
export const refreshAnpFuelPrices = onSchedule({
  region,
  schedule: 'every day 08:15',
  timeZone: 'America/Fortaleza',
  timeoutSeconds: 540,
  memory: '1GiB',
}, async () => {
  const feeds: Array<{ url: string; products: Array<[FuelType, RegExp]> }> = [
    {
      url: 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-gasolina-etanol.csv',
      products: [['gasolina', /gasolina\s*(?:comum|c\b)/i], ['etanol', /etanol\s+hidratado/i]],
    },
    {
      url: 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-diesel-gnv.csv',
      products: [['diesel_s10', /diesel.*s-?10/i], ['diesel_s500', /diesel.*s-?500/i], ['gnv', /gnv|gas\s+natural\s+veicular/i]],
    },
  ];
  let imported = 0;
  const updates: FuelRow[] = [];
  for (const feed of feeds) {
    const response = await fetch(feed.url, { headers: { Accept: 'text/csv' }, signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new Error(`ANP retornou ${response.status} para o arquivo semanal.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const csv = new TextDecoder('utf-8').decode(bytes);
    const records = parse(csv, { bom: true, columns: (headers: string[]) => headers.map(normalizeHeader), skip_empty_lines: true, relax_column_count: true, delimiter: ';', trim: true }) as Array<Record<string, string>>;
    for (const record of records) {
      const productName = readColumn(record, ['produto', 'produto pesquisado']);
      const mapping = feed.products.find(([, matcher]) => matcher.test(productName));
      if (!mapping) continue;
      const [fuel] = mapping;
      const price = parseBrazilianNumber(readColumn(record, ['valor de venda', 'preco de revenda', 'preco de venda', 'preco revenda', 'preco medio de revenda']));
      const rawDate = readColumn(record, ['data da coleta', 'data coleta', 'data final']);
      const collectedAt = parseBrazilianDate(rawDate);
      const city = readColumn(record, ['municipio', 'municipio revenda']);
      const uf = readColumn(record, ['estado sigla', 'uf', 'estado']);
      const cnpj = readColumn(record, ['cnpj da revenda', 'cnpj']);
      if (!Number.isFinite(price) || price <= 0 || !collectedAt || !city || !uf || !cnpj) continue;
      updates.push({
        region: readColumn(record, ['regiao sigla']), uf: uf.toUpperCase(), city: city.trim(), cnpj: cnpj.replace(/\D/g, ''),
        station: readColumn(record, ['revenda', 'razao social', 'nome fantasia']) || 'Posto revendedor',
        street: readColumn(record, ['nome da rua', 'logradouro']), number: readColumn(record, ['numero rua', 'numero']),
        district: readColumn(record, ['bairro']), product: fuel, date: collectedAt, price,
        brand: readColumn(record, ['bandeira']),
      });
    }
  }

  // Same station/product can appear across several sampled weeks. Keep only
  // the newest observation while preserving a stable Firestore document ID.
  const latest = new Map<string, FuelRow>();
  for (const row of updates) {
    const key = `${row.cnpj}_${row.product}`;
    const previous = latest.get(key);
    if (!previous || row.date > previous.date) latest.set(key, row);
  }
  const batchRows = [...latest.entries()];
  for (let offset = 0; offset < batchRows.length; offset += 400) {
    const batch = db.batch();
    for (const [key, row] of batchRows.slice(offset, offset + 400)) {
      const id = createHash('sha256').update(key).digest('hex');
      batch.set(db.collection(fuelPriceCollection).doc(id), {
        ...row,
        cityKey: normalizeRegion(row.city),
        collectedAt: row.date,
        importedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    imported += Math.min(400, batchRows.length - offset);
  }
  await db.collection('dataSourceStatus').doc('anpFuelPrices').set({
    source: 'Agência Nacional do Petróleo (ANP)',
    officialSourceUrl: 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas/',
    importedRows: imported,
    importedAt: FieldValue.serverTimestamp(),
    samplingFrequency: 'weekly',
  }, { merge: true });
});

export const anpFuelPrices = onRequest({ region, cors: true }, async (request, response) => {
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Método não permitido.' });
    return;
  }
  const city = typeof request.query.city === 'string' ? request.query.city.trim() : '';
  const uf = typeof request.query.uf === 'string' ? request.query.uf.toUpperCase() : '';
  const fuel = typeof request.query.fuel === 'string' ? request.query.fuel as FuelType : 'gasolina';
  const validFuels: FuelType[] = ['gasolina', 'etanol', 'diesel_s10', 'diesel_s500', 'gnv'];
  if (city.length < 2 || city.length > 80 || !/^[A-Z]{2}$/.test(uf) || !validFuels.includes(fuel)) {
    response.status(400).json({ error: 'Informe cidade, UF e combustível válidos.' });
    return;
  }

  const snapshot = await db.collection(fuelPriceCollection)
    .where('cityKey', '==', normalizeRegion(city))
    .where('uf', '==', uf)
    .where('product', '==', fuel)
    .limit(100)
    .get();
  const today = Date.now();
  const stations = snapshot.docs.map((doc) => doc.data()).filter((row) => {
    const date = parseBrazilianDate(String(row.collectedAt ?? ''));
    return date !== null && today - Date.parse(dateIso(date)) <= 35 * 24 * 60 * 60 * 1000;
  });
  stations.sort((a, b) => Number(a.price) - Number(b.price));
  const prices = stations.map((row) => Number(row.price)).filter(Number.isFinite);
  const average = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : null;
  const latestDate = stations.map((row) => String(row.collectedAt)).sort().at(-1) ?? null;
  response.set('Cache-Control', 'public, max-age=900, s-maxage=3600').status(200).json({
    source: 'ANP', city, uf, fuel,
    latestCollection: latestDate,
    stationsSurveyed: stations.length,
    averagePrice: average === null ? null : Number(average.toFixed(3)),
    stations: stations.slice(0, 30).map((row) => ({
      name: row.station,
      address: [row.street, row.number, row.district].filter(Boolean).join(', '),
      brand: row.brand,
      price: row.price,
      collectedAt: row.collectedAt,
    })),
  });
});

function normalizeHeader(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
}

function readColumn(record: Record<string, string>, possible: string[]): string {
  for (const candidate of possible) {
    const key = normalizeHeader(candidate);
    const exact = record[key];
    if (typeof exact === 'string' && exact.trim()) return exact.trim();
    const partialKey = Object.keys(record).find((header) => header === key || header.startsWith(`${key} `));
    const partial = partialKey ? record[partialKey] : undefined;
    if (typeof partial === 'string' && partial.trim()) return partial.trim();
  }
  return '';
}

function parseBrazilianNumber(value: string): number {
  return Number(value.replace(/R\$|\s/g, '').replace(/\./g, '').replace(',', '.'));
}

function parseBrazilianDate(value: string): string | null {
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

function dateIso(value: string): string {
  return `${value}T12:00:00Z`;
}

function normalizeRegion(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}

function boundedText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function safeEqualHex(expected: string, actual: string): boolean {
  if (!/^[0-9a-f]+$/i.test(actual) || actual.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'));
}

function findString(data: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (typeof data[key] === 'string') return data[key] as string;
  }
  return null;
}

function findOrderCode(data: Record<string, unknown>): string | null {
  const direct = findString(data, ['order_code', 'code']);
  if (direct) return direct;
  const metadata = data.metadata;
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const record = metadata as Record<string, unknown>;
    if (typeof record.order_code === 'string') return record.order_code;
    if (typeof record.partner_application_id === 'string') return `cdb_${record.partner_application_id}`;
  }
  return null;
}

async function getOrCreateMonthlyPlan(apiKey: string, amountCents: number): Promise<string> {
  const configRef = db.collection('billingConfiguration').doc('pagarmePartnerMonthlyPlan');
  const config = await configRef.get();
  const storedPlanId = config.get('planId');
  if (config.exists && config.get('amountCents') === amountCents && typeof storedPlanId === 'string') return storedPlanId;

  const response = await pagarmeFetch(apiKey, '/plans', {
    name: 'Destaque mensal Carro de Bolso',
    description: 'Exibição de campanha patrocinada no Carro de Bolso',
    currency: 'BRL',
    interval: 'month',
    interval_count: 1,
    billing_type: 'prepaid',
    payment_methods: ['credit_card'],
    installments: [1],
    items: [{ name: 'Destaque mensal', quantity: 1, pricing_scheme: { scheme_type: 'unit', price: amountCents } }],
  });
  if (typeof response.id !== 'string') throw new Error('O Pagar.me não retornou o ID do plano.');
  await configRef.set({ planId: response.id, amountCents, updatedAt: FieldValue.serverTimestamp() });
  return response.id;
}

async function createPaymentLink(apiKey: string, planId: string, orderCode: string, partnerName: string): Promise<{ id: string; url: string }> {
  const response = await pagarmeFetch(apiKey, '/paymentlinks', {
    type: 'subscription',
    name: `Destaque mensal - ${partnerName}`.slice(0, 64),
    order_code: orderCode,
    expires_in: 60,
    payment_settings: { accepted_payment_methods: ['credit_card'] },
    cart_settings: { recurrences: [{ plan_id: planId, start_in: 1 }] },
  });
  if (typeof response.id !== 'string' || typeof response.url !== 'string' || !response.url.startsWith('https://')) {
    throw new Error('O Pagar.me não retornou um link de checkout válido.');
  }
  return { id: response.id, url: response.url };
}

async function pagarmeFetch(apiKey: string, path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const baseUrl = apiKey.startsWith('sk_test_') ? 'https://sdx-api.pagar.me/core/v5' : 'https://api.pagar.me/core/v5';
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'CarroDeBolso/1.0',
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof payload.message === 'string' ? payload.message : `Pagar.me retornou ${response.status}.`;
    throw new Error(message);
  }
  return payload;
}

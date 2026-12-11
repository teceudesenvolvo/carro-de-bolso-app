"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.anpFuelPrices = exports.refreshAnpFuelPrices = exports.partnerSpotlight = exports.pagarmeWebhook = exports.createPartnerCheckout = exports.lookupMaintenancePlan = exports.lookupVehicleByPlate = void 0;
const node_crypto_1 = require("node:crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const sync_1 = require("csv-parse/sync");
(0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)();
const pagarmeKey = (0, params_1.defineSecret)('PAGARME_SECRET_KEY');
const vehicleLookupKey = (0, params_1.defineSecret)('SIMPLES_API_KEY');
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const monthlyPriceCents = (0, params_1.defineInt)('PARTNER_MONTHLY_PRICE_CENTS', { default: 0 });
const region = 'southamerica-east1';
const applicationCollection = 'partnerApplications';
const campaignCollection = 'advertisements';
const fuelPriceCollection = 'fuelPrices';
exports.lookupVehicleByPlate = (0, https_1.onCall)({ region, secrets: [vehicleLookupKey], timeoutSeconds: 30 }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Entre na sua conta para consultar a placa.');
    const plate = typeof request.data?.plate === 'string' ? request.data.plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : '';
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate)) {
        throw new https_1.HttpsError('invalid-argument', 'Digite uma placa válida no padrão ABC1D23 ou ABC1234.');
    }
    const apiKey = vehicleLookupKey.value();
    if (!apiKey)
        throw new https_1.HttpsError('failed-precondition', 'A integração de consulta por placa ainda está aguardando a chave do provedor.');
    let response;
    try {
        response = await fetch('https://api.simplesapi.com.br/v1/vehicle/plate', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ plate }),
            signal: AbortSignal.timeout(20_000),
        });
    }
    catch {
        throw new https_1.HttpsError('unavailable', 'Não foi possível acessar o serviço de consulta. Tente novamente.');
    }
    if (response.status === 404) {
        throw new https_1.HttpsError('not-found', 'Não encontramos dados para essa placa. A consulta foi cobrada pelo provedor; não a repita para evitar outra cobrança.', { billable: true });
    }
    if (response.status === 422)
        throw new https_1.HttpsError('invalid-argument', 'A placa não passou pela validação do provedor.');
    if (!response.ok)
        throw new https_1.HttpsError('unavailable', response.status === 402 ? 'O saldo da consulta por placa acabou.' : 'O serviço de consulta está indisponível.');
    const payload = await response.json();
    const vehicle = payload.vehicle_info;
    if (!vehicle || typeof vehicle.brand !== 'string' || typeof vehicle.model !== 'string') {
        throw new https_1.HttpsError('not-found', 'Não encontramos dados para essa placa. A consulta foi cobrada pelo provedor; não a repita para evitar outra cobrança.', { billable: true });
    }
    const modelYear = vehicle.model_year;
    const manufacturingYear = vehicle.year;
    if (typeof manufacturingYear !== 'number' && typeof modelYear !== 'number') {
        throw new https_1.HttpsError('data-loss', 'O provedor não retornou o ano do veículo. Confira e preencha esse campo manualmente.');
    }
    const fipeValue = typeof payload.fipe?.price === 'number' ? payload.fipe.price : undefined;
    return {
        plate,
        make: vehicle.brand,
        model: vehicle.version && typeof vehicle.version === 'string' ? `${vehicle.model} ${vehicle.version}` : vehicle.model,
        year: typeof manufacturingYear === 'number' && typeof modelYear === 'number' ? `${manufacturingYear}/${modelYear}` : String(modelYear ?? manufacturingYear),
        color: typeof vehicle.color === 'string' ? vehicle.color : '',
        fuel: typeof vehicle.fuel === 'string' ? vehicle.fuel : '',
        ...(fipeValue !== undefined ? {
            fipeValue,
            fipeCode: typeof payload.fipe?.code === 'string' ? payload.fipe.code : undefined,
            fipeVersion: typeof payload.fipe?.version === 'string' ? payload.fipe.version : undefined,
            fipeReference: typeof payload.fipe?.price_month === 'string' ? payload.fipe.price_month : undefined,
            fipeLevel: typeof payload.fipe?.level === 'string' ? payload.fipe.level : undefined,
            fipeAlternatives: Array.isArray(payload.fipe?.alternatives) ? payload.fipe.alternatives : undefined,
            fipeHistory: Array.isArray(payload.fipe?.price_history) ? payload.fipe.price_history : undefined,
            technicalSheet: payload.fipe?.technical_sheet && typeof payload.fipe.technical_sheet === 'object' ? payload.fipe.technical_sheet : undefined,
        } : {}),
    };
});
exports.lookupMaintenancePlan = (0, https_1.onCall)({ region, secrets: [geminiApiKey], timeoutSeconds: 90 }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError('unauthenticated', 'Entre na sua conta para consultar o plano de manutenção.');
    const vehicleId = typeof request.data?.vehicleId === 'string' ? request.data.vehicleId.trim() : '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(vehicleId))
        throw new https_1.HttpsError('invalid-argument', 'Veículo inválido para vincular o plano.');
    const apiKey = geminiApiKey.value();
    if (!apiKey)
        throw new https_1.HttpsError('failed-precondition', 'A chave Gemini ainda não está configurada no Firebase.');
    const vehicleRef = db.doc(`users/${request.auth.uid}/vehicles/${vehicleId}`);
    const idempotencyKey = stableUuid(`${request.auth.uid}:maintenance-ai:${vehicleId}`);
    const gate = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(vehicleRef);
        if (!snapshot.exists)
            throw new https_1.HttpsError('not-found', 'O veículo não foi encontrado na garagem.');
        const vehicleData = snapshot.data() ?? {};
        const make = boundedText(vehicleData.make, 1, 80);
        const model = boundedText(vehicleData.model, 1, 120);
        const year = boundedText(vehicleData.year, 4, 20);
        if (!make || !model || !year || !/^\d{4}(?:\/\d{4})?$/.test(year)) {
            throw new https_1.HttpsError('failed-precondition', 'Preencha marca, modelo e ano do veículo antes de gerar o plano.');
        }
        const generation = vehicleData.maintenancePlanGeneration;
        if (generation?.status === 'complete' && generation.provider === 'gemini' && generation.result && typeof generation.result === 'object') {
            return { cached: generation.result, make, model, year };
        }
        if (generation?.status === 'processing' && typeof generation.startedAt === 'number' && Date.now() - generation.startedAt < 5 * 60 * 1000) {
            throw new https_1.HttpsError('aborted', 'O plano deste veículo já está sendo gerado. Aguarde alguns instantes.');
        }
        transaction.set(vehicleRef, { maintenancePlanGeneration: { status: 'processing', provider: 'gemini', idempotencyKey, startedAt: Date.now() }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        return { cached: null, make, model, year };
    });
    if (gate.cached)
        return gate.cached;
    const { make, model, year } = gate;
    const prompt = [
        `Veículo cadastrado no Firestore: marca ${make}, modelo ${model}, ano informado ${year}. Pesquise o plano de manutenção oficial que corresponda a esses dados, priorizando o manual do proprietário disponibilizado pelo fabricante.`,
        'Confirme no documento que a marca, o modelo e o ano/modelo correspondem ao veículo cadastrado. Se o ano estiver no formato fabricação/modelo (por exemplo, 2017/2018), procure o manual aplicável ao ano-modelo e declare isso nas fontes ou limitações.',
        'Use a busca na web para localizar e conferir fontes primárias do fabricante. Extraia do manual os serviços previstos e intervalos explícitos por quilometragem e/ou tempo.',
        'Preserve as regras de uso severo e “o que ocorrer primeiro” somente quando a fonte consultada as declarar.',
        'Não invente intervalos, fluidos, especificações nem complete lacunas. Não trate resultados de busca, fóruns ou sites de terceiros como se fossem o manual oficial.',
        'Se não conseguir confirmar uma fonte oficial que corresponda à marca, ao modelo e ao ano/modelo, retorne items vazio e explique a limitação. Inclua título, URL e correspondência do veículo para cada fonte efetivamente consultada.',
    ].join(' ');
    let response;
    try {
        response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent', {
            method: 'POST',
            headers: {
                'x-goog-api-key': apiKey,
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                tools: [{ google_search: {} }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: 'OBJECT',
                        properties: {
                            items: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
                                        title: { type: 'STRING' }, intervalKm: { type: 'INTEGER', nullable: true },
                                        intervalMonths: { type: 'INTEGER', nullable: true }, conditions: { type: 'STRING' },
                                        manualReference: { type: 'STRING' },
                                    }, required: ['title', 'intervalKm', 'intervalMonths', 'conditions', 'manualReference'] } },
                            sources: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
                                        title: { type: 'STRING' }, url: { type: 'STRING' }, vehicleMatch: { type: 'STRING' },
                                    }, required: ['title', 'url', 'vehicleMatch'] } },
                            limitations: { type: 'ARRAY', items: { type: 'STRING' } },
                        },
                        required: ['items', 'sources', 'limitations'],
                    },
                },
            }),
            signal: AbortSignal.timeout(75_000),
        });
    }
    catch {
        await vehicleRef.set({ maintenancePlanGeneration: { status: 'failed', provider: 'gemini', idempotencyKey, error: 'Gemini indisponível' }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new https_1.HttpsError('unavailable', 'Não foi possível acessar a IA Gemini. Tente novamente.');
    }
    if (!response.ok) {
        await vehicleRef.set({ maintenancePlanGeneration: { status: 'failed', provider: 'gemini', idempotencyKey, error: `Gemini HTTP ${response.status}` }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new https_1.HttpsError(response.status === 401 || response.status === 403 ? 'failed-precondition' : response.status === 429 ? 'resource-exhausted' : 'unavailable', `A IA Gemini respondeu com erro (${response.status}).`);
    }
    let payload;
    try {
        payload = await response.json();
    }
    catch {
        await vehicleRef.set({ maintenancePlanGeneration: { status: 'failed', provider: 'gemini', idempotencyKey, error: 'Resposta Gemini inválida' }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new https_1.HttpsError('data-loss', 'A IA Gemini retornou uma resposta que o app não conseguiu ler.');
    }
    const answer = payload.candidates?.[0]?.content?.parts?.map((part) => typeof part.text === 'string' ? part.text : '').join('').trim();
    if (typeof answer !== 'string' || !answer.trim()) {
        await vehicleRef.set({ maintenancePlanGeneration: { status: 'failed', provider: 'gemini', idempotencyKey, error: 'Resposta da IA vazia' }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new https_1.HttpsError('data-loss', 'A IA Gemini não retornou um plano legível.');
    }
    let parsedAnswer;
    try {
        parsedAnswer = JSON.parse(answer);
    }
    catch {
        await vehicleRef.set({ maintenancePlanGeneration: { status: 'failed', provider: 'gemini', idempotencyKey, error: 'JSON Gemini inválido' }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new https_1.HttpsError('data-loss', 'A IA Gemini retornou um plano em formato inválido.');
    }
    const evidence = (payload.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).flatMap((chunk) => {
        const web = chunk.web;
        return typeof web?.title === 'string' && typeof web.uri === 'string' ? [{ title: web.title, url: web.uri }] : [];
    });
    const sources = Array.isArray(parsedAnswer.sources) ? parsedAnswer.sources : evidence;
    const result = {
        requestId: (0, node_crypto_1.randomUUID)(),
        data: { answer, vehicle: { make, model, year }, sources, evidence, limitations: Array.isArray(parsedAnswer.limitations) ? parsedAnswer.limitations : [], usage: payload.usageMetadata ?? null },
    };
    const receivedAt = new Date().toISOString();
    const firstSource = sources[0] && typeof sources[0] === 'object' ? sources[0] : null;
    const savedPlan = { provider: 'Google Gemini', requestId: result.requestId, data: result.data, sourceUrl: typeof firstSource?.url === 'string' ? firstSource.url : evidence[0]?.url ?? null, receivedAt };
    await vehicleRef.set({ maintenancePlan: savedPlan, maintenancePlanGeneration: { status: 'complete', provider: 'gemini', idempotencyKey, startedAt: null, result, completedAt: receivedAt }, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    return result;
});
function stableUuid(value) {
    const bytes = (0, node_crypto_1.createHash)('sha256').update(value).digest().subarray(0, 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x50;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
const categories = new Set(['Oficinas', 'Lava-jatos', 'Postos', 'Pneus', 'Autopeças']);
exports.createPartnerCheckout = (0, https_1.onRequest)({ region, secrets: [pagarmeKey], cors: true }, async (request, response) => {
    if (request.method !== 'POST') {
        response.status(405).json({ error: 'Método não permitido.' });
        return;
    }
    const price = monthlyPriceCents.value();
    if (!Number.isSafeInteger(price) || price <= 0) {
        response.status(503).json({ error: 'O plano mensal ainda está sendo configurado.' });
        return;
    }
    const input = request.body && typeof request.body === 'object' ? request.body : {};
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
    const ipHash = (0, node_crypto_1.createHash)('sha256').update(request.ip ?? 'unknown').digest('hex');
    const rateLimit = db.collection('publicEndpointRateLimits').doc(`partner-checkout-${ipHash}`);
    const now = firestore_1.Timestamp.now();
    const mayContinue = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(rateLimit);
        const nextAllowedAt = snapshot.exists ? snapshot.get('nextAllowedAt') : null;
        if (nextAllowedAt && nextAllowedAt.toMillis() > now.toMillis())
            return false;
        transaction.set(rateLimit, { nextAllowedAt: firestore_1.Timestamp.fromMillis(now.toMillis() + 30_000), updatedAt: now });
        return true;
    });
    if (!mayContinue) {
        response.status(429).json({ error: 'Aguarde um pouco antes de solicitar outro link.' });
        return;
    }
    const applicationId = (0, node_crypto_1.randomUUID)();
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
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    response.status(200).json({ checkoutUrl: checkout.url });
});
exports.pagarmeWebhook = (0, https_1.onRequest)({ region, secrets: [pagarmeKey] }, async (request, response) => {
    if (request.method !== 'POST') {
        response.status(405).send('Method not allowed');
        return;
    }
    const signature = request.get('X-Hub-Signature') ?? '';
    const rawBody = request.rawBody;
    const expected = (0, node_crypto_1.createHmac)('sha1', pagarmeKey.value()).update(rawBody).digest('hex');
    const supplied = signature.replace(/^sha1=/i, '').toLowerCase();
    if (!safeEqualHex(expected, supplied)) {
        response.status(401).send('Invalid signature');
        return;
    }
    const payload = request.body;
    const eventType = payload.type ?? payload.event ?? '';
    const data = payload.data ?? {};
    const orderCode = findOrderCode(data);
    const subscriptionId = findString(data, ['subscription_id', 'id']);
    const applicationId = orderCode?.startsWith('cdb_') ? orderCode.slice(4) : null;
    let applicationRef = applicationId ? db.collection(applicationCollection).doc(applicationId) : null;
    if (!applicationRef && subscriptionId) {
        const matches = await db.collection(applicationCollection).where('subscriptionId', '==', subscriptionId).limit(1).get();
        if (!matches.empty)
            applicationRef = matches.docs[0].ref;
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
    let subscriptionStatus = null;
    if (eventType.includes('canceled') || eventType.includes('expired') || ['canceled', 'cancelled', 'expired', 'inactive'].includes(status ?? '')) {
        subscriptionStatus = 'inactive';
    }
    else if (eventType.includes('payment_failed') || ['failed', 'past_due', 'unpaid'].includes(status ?? '')) {
        subscriptionStatus = 'delinquent';
    }
    else if (eventType.includes('paid') || eventType === 'subscription.created' || status === 'active') {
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
            lastBillingEventAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    response.status(200).send('Event accepted');
});
exports.partnerSpotlight = (0, https_1.onRequest)({ region, cors: true }, async (request, response) => {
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
        .map((document) => ({ id: document.id, ...document.data() }))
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
exports.refreshAnpFuelPrices = (0, scheduler_1.onSchedule)({
    region,
    schedule: 'every day 08:15',
    timeZone: 'America/Fortaleza',
    timeoutSeconds: 540,
    memory: '1GiB',
}, async () => {
    const feeds = [
        {
            url: 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-gasolina-etanol.csv',
            products: [['gasolina', /^gasolina(?:\s*(?:comum|c))?$/i], ['etanol', /etanol(?:\s+hidratado)?$/i]],
        },
        {
            url: 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-diesel-gnv.csv',
            // ANP labels vary between "Diesel S-500", "Óleo Diesel B S 500"
            // and other punctuation/spacing variants in the published CSVs.
            products: [['diesel_s10', /diesel.*s\s*-?\s*10/i], ['diesel_s500', /diesel.*s\s*-?\s*500/i], ['gnv', /gnv|gas\s+natural\s+veicular/i]],
        },
    ];
    let imported = 0;
    const updates = [];
    for (const feed of feeds) {
        const response = await fetch(feed.url, { headers: { Accept: 'text/csv' }, signal: AbortSignal.timeout(120_000) });
        if (!response.ok)
            throw new Error(`ANP retornou ${response.status} para o arquivo semanal.`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const csv = new TextDecoder('utf-8').decode(bytes);
        const records = (0, sync_1.parse)(csv, { bom: true, columns: (headers) => headers.map(normalizeHeader), skip_empty_lines: true, relax_column_count: true, delimiter: ';', trim: true });
        for (const record of records) {
            const productName = readColumn(record, ['produto', 'produto pesquisado']);
            const mapping = feed.products.find(([, matcher]) => matcher.test(productName));
            if (!mapping)
                continue;
            const [fuel] = mapping;
            const price = parseBrazilianNumber(readColumn(record, ['valor de venda', 'preco de revenda', 'preco de venda', 'preco revenda', 'preco medio de revenda']));
            const rawDate = readColumn(record, ['data da coleta', 'data coleta', 'data final']);
            const collectedAt = parseBrazilianDate(rawDate);
            const city = readColumn(record, ['municipio', 'municipio revenda']);
            const uf = readColumn(record, ['estado sigla', 'uf', 'estado']);
            const cnpj = readColumn(record, ['cnpj da revenda', 'cnpj']);
            if (!Number.isFinite(price) || price <= 0 || !collectedAt || !city || !uf || !cnpj)
                continue;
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
    const latest = new Map();
    for (const row of updates) {
        const key = `${row.cnpj}_${row.product}`;
        const previous = latest.get(key);
        if (!previous || row.date > previous.date)
            latest.set(key, row);
    }
    const batchRows = [...latest.entries()];
    for (let offset = 0; offset < batchRows.length; offset += 400) {
        const batch = db.batch();
        for (const [key, row] of batchRows.slice(offset, offset + 400)) {
            const id = (0, node_crypto_1.createHash)('sha256').update(key).digest('hex');
            batch.set(db.collection(fuelPriceCollection).doc(id), {
                ...row,
                cityKey: normalizeRegion(row.city),
                collectedAt: row.date,
                importedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        await batch.commit();
        imported += Math.min(400, batchRows.length - offset);
    }
    const recentRows = [...latest.values()].filter((row) => Date.now() - Date.parse(dateIso(row.date)) <= 35 * 24 * 60 * 60 * 1000);
    const stateGroups = new Map();
    for (const row of recentRows) {
        const key = `${row.uf}_${row.product}`;
        stateGroups.set(key, [...(stateGroups.get(key) ?? []), row]);
    }
    for (const [key, rows] of stateGroups) {
        const prices = rows.map((row) => row.price);
        const stations = [...rows].sort((a, b) => a.price - b.price).slice(0, 30).map((row) => ({
            name: row.station,
            address: [row.street, row.number, row.district].filter(Boolean).join(', '),
            city: row.city,
            brand: row.brand,
            price: row.price,
            collectedAt: row.date,
        }));
        await db.collection('fuelPriceStateSummaries').doc(key).set({
            uf: rows[0].uf,
            fuel: rows[0].product,
            latestCollection: rows.map((row) => row.date).sort().at(-1) ?? null,
            stationsSurveyed: rows.length,
            averagePrice: Number((prices.reduce((sum, price) => sum + price, 0) / prices.length).toFixed(3)),
            stations,
            importedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    await db.collection('dataSourceStatus').doc('anpFuelPrices').set({
        source: 'Agência Nacional do Petróleo (ANP)',
        officialSourceUrl: 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas/',
        importedRows: imported,
        importedAt: firestore_1.FieldValue.serverTimestamp(),
        samplingFrequency: 'weekly',
    }, { merge: true });
});
exports.anpFuelPrices = (0, https_1.onRequest)({ region, cors: true }, async (request, response) => {
    if (request.method !== 'GET') {
        response.status(405).json({ error: 'Método não permitido.' });
        return;
    }
    const city = typeof request.query.city === 'string' ? request.query.city.trim() : '';
    const uf = typeof request.query.uf === 'string' ? request.query.uf.toUpperCase() : '';
    const fuel = typeof request.query.fuel === 'string' ? request.query.fuel : 'gasolina';
    const validFuels = ['gasolina', 'etanol', 'diesel_s10', 'diesel_s500', 'gnv'];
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
    if (stations.length === 0) {
        const summary = await db.collection('fuelPriceStateSummaries').doc(`${uf}_${fuel}`).get();
        const stateData = summary.data();
        if (stateData && Number(stateData.stationsSurveyed) > 0) {
            response.set('Cache-Control', 'public, max-age=900, s-maxage=3600').status(200).json({
                source: 'ANP', city, uf, fuel, scope: 'state',
                latestCollection: stateData.latestCollection ?? null,
                stationsSurveyed: stateData.stationsSurveyed ?? 0,
                averagePrice: stateData.averagePrice ?? null,
                stations: stateData.stations ?? [],
            });
            return;
        }
        const stateSnapshot = await db.collection(fuelPriceCollection)
            .where('uf', '==', uf)
            .where('product', '==', fuel)
            .limit(1000)
            .get();
        const stateStations = stateSnapshot.docs.map((doc) => doc.data()).filter((row) => {
            const date = parseBrazilianDate(String(row.collectedAt ?? ''));
            return date !== null && today - Date.parse(dateIso(date)) <= 35 * 24 * 60 * 60 * 1000;
        });
        if (stateStations.length > 0) {
            stateStations.sort((a, b) => Number(a.price) - Number(b.price));
            const statePrices = stateStations.map((row) => Number(row.price)).filter(Number.isFinite);
            response.set('Cache-Control', 'public, max-age=900, s-maxage=3600').status(200).json({
                source: 'ANP', city, uf, fuel, scope: 'state',
                latestCollection: stateStations.map((row) => String(row.collectedAt)).sort().at(-1) ?? null,
                stationsSurveyed: stateStations.length,
                averagePrice: statePrices.length ? Number((statePrices.reduce((sum, price) => sum + price, 0) / statePrices.length).toFixed(3)) : null,
                stations: stateStations.slice(0, 30).map((row) => ({
                    name: row.station,
                    address: [row.street, row.number, row.district].filter(Boolean).join(', '),
                    city: row.city,
                    brand: row.brand,
                    price: row.price,
                    collectedAt: row.collectedAt,
                })),
            });
            return;
        }
        response.set('Cache-Control', 'public, max-age=900, s-maxage=3600').status(200).json({
            source: 'ANP', city, uf, fuel, scope: 'state', latestCollection: null,
            stationsSurveyed: 0, averagePrice: null, stations: [],
        });
        return;
    }
    stations.sort((a, b) => Number(a.price) - Number(b.price));
    const prices = stations.map((row) => Number(row.price)).filter(Number.isFinite);
    const average = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : null;
    const latestDate = stations.map((row) => String(row.collectedAt)).sort().at(-1) ?? null;
    response.set('Cache-Control', 'public, max-age=900, s-maxage=3600').status(200).json({
        source: 'ANP', city, uf, fuel, scope: 'city',
        latestCollection: latestDate,
        stationsSurveyed: stations.length,
        averagePrice: average === null ? null : Number(average.toFixed(3)),
        stations: stations.slice(0, 30).map((row) => ({
            name: row.station,
            address: [row.street, row.number, row.district].filter(Boolean).join(', '),
            city: row.city,
            brand: row.brand,
            price: row.price,
            collectedAt: row.collectedAt,
        })),
    });
});
function normalizeHeader(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
}
function readColumn(record, possible) {
    for (const candidate of possible) {
        const key = normalizeHeader(candidate);
        const exact = record[key];
        if (typeof exact === 'string' && exact.trim())
            return exact.trim();
        const partialKey = Object.keys(record).find((header) => header === key || header.startsWith(`${key} `));
        const partial = partialKey ? record[partialKey] : undefined;
        if (typeof partial === 'string' && partial.trim())
            return partial.trim();
    }
    return '';
}
function parseBrazilianNumber(value) {
    return Number(value.replace(/R\$|\s/g, '').replace(/\./g, '').replace(',', '.'));
}
function parseBrazilianDate(value) {
    const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match)
        return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
    return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}
function dateIso(value) {
    return `${value}T12:00:00Z`;
}
function normalizeRegion(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}
function boundedText(value, min, max) {
    if (typeof value !== 'string')
        return null;
    const trimmed = value.trim();
    return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}
function safeHttpsUrl(value) {
    if (typeof value !== 'string' || value.length > 2048)
        return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' ? url.toString() : null;
    }
    catch {
        return null;
    }
}
function safeEqualHex(expected, actual) {
    if (!/^[0-9a-f]+$/i.test(actual) || actual.length !== expected.length)
        return false;
    return (0, node_crypto_1.timingSafeEqual)(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'));
}
function findString(data, keys) {
    for (const key of keys) {
        if (typeof data[key] === 'string')
            return data[key];
    }
    return null;
}
function findOrderCode(data) {
    const direct = findString(data, ['order_code', 'code']);
    if (direct)
        return direct;
    const metadata = data.metadata;
    if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
        const record = metadata;
        if (typeof record.order_code === 'string')
            return record.order_code;
        if (typeof record.partner_application_id === 'string')
            return `cdb_${record.partner_application_id}`;
    }
    return null;
}
async function getOrCreateMonthlyPlan(apiKey, amountCents) {
    const configRef = db.collection('billingConfiguration').doc('pagarmePartnerMonthlyPlan');
    const config = await configRef.get();
    const storedPlanId = config.get('planId');
    if (config.exists && config.get('amountCents') === amountCents && typeof storedPlanId === 'string')
        return storedPlanId;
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
    if (typeof response.id !== 'string')
        throw new Error('O Pagar.me não retornou o ID do plano.');
    await configRef.set({ planId: response.id, amountCents, updatedAt: firestore_1.FieldValue.serverTimestamp() });
    return response.id;
}
async function createPaymentLink(apiKey, planId, orderCode, partnerName) {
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
async function pagarmeFetch(apiKey, path, body) {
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
    const payload = await response.json();
    if (!response.ok) {
        const message = typeof payload.message === 'string' ? payload.message : `Pagar.me retornou ${response.status}.`;
        throw new Error(message);
    }
    return payload;
}

import {
  addDoc, collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/config/firebase';

export type VehicleRecord = {
  id: string;
  make: string;
  model: string;
  year: string;
  plate: string;
  currentOdometer: number;
  color: string;
  fipeValue?: number;
  fipeCode?: string;
  fipeReference?: string;
  fipeVersion?: string;
  fipeLevel?: string;
  fipeAlternatives?: FipeAlternative[];
  maintenancePlan?: Record<string, unknown>;
  fipeHistory?: unknown[];
  technicalSheet?: Record<string, unknown>;
};

export type PlateVehicleLookup = Pick<VehicleRecord, 'make' | 'model' | 'year' | 'color'> & {
  plate: string;
  version?: string;
  fuel?: string;
  fipeValue?: number;
  fipeCode?: string;
  fipeReference?: string;
  fipeVersion?: string;
  fipeLevel?: string;
  fipeAlternatives?: FipeAlternative[];
  fipeHistory?: unknown[];
  technicalSheet?: Record<string, unknown>;
};

export type FipeAlternative = {
  code?: string;
  version?: string;
  price?: number;
  level?: string;
};

export type MaintenancePlanResult = { requestId?: string; data: Record<string, unknown>; receipt?: unknown };
export type MaintenanceScheduleRecord = {
  id: string;
  title: string;
  dueOdometer: number | null;
  dueDate: string | null;
  intervalKm: number | null;
  intervalMonths: number | null;
  notes?: string;
  status: 'scheduled' | 'completed' | 'dismissed';
  source: 'carpedia' | 'manual';
  sourceName?: string;
  sourceUrl?: string;
  sourceUpdatedAt?: string;
  completedAt?: string;
  completedOdometer?: number;
  receiptPath?: string;
  receiptName?: string;
  receiptContentType?: string;
  notificationIds?: string[];
};

export type ExpenseRecord = {
  id: string;
  vehicleId: string;
  category: string;
  amountCents: number;
  date: string;
  description: string;
};

export type PartnerCustomerRecord = { id: string; name: string; vehicle: string; phone: string };
export type PartnerQuoteRecord = { id: string; customerName: string; service: string; amountCents: number; description: string; status: 'Rascunho' | 'Enviado' | 'Aprovado' | 'Recusado' };
export type PartnerSaleRecord = { id: string; customerName: string; amountCents: number; status: 'Pendente' | 'Paga' | 'Cancelada'; payment: 'Pix' | 'Cartão' | 'Dinheiro' };

function database() {
  if (!db) throw new Error('Firebase não está configurado. Confira as variáveis EXPO_PUBLIC_FIREBASE_* no .env.');
  return db;
}

export async function ensureUserProfile(user: { uid: string; displayName: string | null; email: string | null; photoURL: string | null }) {
  const reference = doc(database(), 'users', user.uid);
  const existing = await getDoc(reference);
  await setDoc(reference, {
    displayName: user.displayName ?? '',
    email: user.email ?? '',
    photoURL: user.photoURL ?? null,
    updatedAt: serverTimestamp(),
    ...(!existing.exists() ? { createdAt: serverTimestamp() } : {}),
  }, { merge: true });
}

export async function updateUserContact(uid: string, phone: string) {
  await setDoc(doc(database(), 'users', uid), { phone, updatedAt: serverTimestamp() }, { merge: true });
}

export async function lookupVehicleByPlate(plate: string): Promise<PlateVehicleLookup> {
  if (!functions) throw new Error('Consulta por placa indisponível: Firebase não está configurado.');
  const call = httpsCallable<{ plate: string }, PlateVehicleLookup>(functions, 'lookupVehicleByPlate');
  const result = await call({ plate });
  return result.data;
}

export async function lookupMaintenancePlan(vehicleId: string, make: string, model: string, year: string): Promise<MaintenancePlanResult> {
  if (!functions) throw new Error('Consulta de manutenção indisponível: Firebase não está configurado.');
  const call = httpsCallable<{ vehicleId: string; make: string; model: string; year: string }, MaintenancePlanResult>(functions, 'lookupMaintenancePlan');
  const result = await call({ vehicleId, make, model, year });
  return result.data;
}

export async function addVehicle(uid: string, input: Omit<VehicleRecord, 'id'>): Promise<string> {
  const reference = await addDoc(collection(database(), 'users', uid, 'vehicles'), {
    ...input,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return reference.id;
}

export async function getVehicle(uid: string, vehicleId: string): Promise<VehicleRecord | null> {
  const snapshot = await getDoc(doc(database(), 'users', uid, 'vehicles', vehicleId));
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as VehicleRecord) : null;
}

export async function saveMaintenancePlan(uid: string, vehicleId: string, plan: Record<string, unknown>) {
  await setDoc(doc(database(), 'users', uid, 'vehicles', vehicleId), {
    maintenancePlan: plan,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function saveGeneratedMaintenanceItems(uid: string, vehicleId: string, items: Omit<MaintenanceScheduleRecord, 'id'>[]) {
  await Promise.all(items.map((item, index) => {
    const stablePart = item.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'item';
    const reference = doc(database(), 'users', uid, 'vehicles', vehicleId, 'maintenanceSchedule', `carpedia-${stablePart}-${item.intervalKm ?? 'km'}-${item.intervalMonths ?? 'meses'}-${index}`);
    return setDoc(reference, { ...item, updatedAt: serverTimestamp(), createdAt: serverTimestamp() }, { merge: true });
  }));
}

export function subscribeMaintenanceSchedule(uid: string, vehicleId: string, onData: (items: MaintenanceScheduleRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const reference = query(collection(database(), 'users', uid, 'vehicles', vehicleId, 'maintenanceSchedule'), orderBy('dueOdometer', 'asc'));
  return onSnapshot(reference, (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as MaintenanceScheduleRecord)), onError);
}

export async function addMaintenanceScheduleItem(uid: string, vehicleId: string, item: Omit<MaintenanceScheduleRecord, 'id'>) {
  const reference = await addDoc(collection(database(), 'users', uid, 'vehicles', vehicleId, 'maintenanceSchedule'), {
    ...item,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return reference.id;
}

export async function updateMaintenanceScheduleItem(uid: string, vehicleId: string, itemId: string, patch: Partial<Omit<MaintenanceScheduleRecord, 'id'>>) {
  await setDoc(doc(database(), 'users', uid, 'vehicles', vehicleId, 'maintenanceSchedule', itemId), {
    ...patch,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export function subscribeVehicles(uid: string, onData: (vehicles: VehicleRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const reference = query(collection(database(), 'users', uid, 'vehicles'), orderBy('updatedAt', 'desc'));
  return onSnapshot(reference, (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as VehicleRecord)), onError);
}

export async function addExpense(uid: string, input: Omit<ExpenseRecord, 'id'>): Promise<string> {
  const reference = await addDoc(collection(database(), 'users', uid, 'expenses'), {
    ...input,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return reference.id;
}

export function subscribeExpenses(uid: string, onData: (expenses: ExpenseRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const reference = query(collection(database(), 'users', uid, 'expenses'), orderBy('date', 'desc'));
  return onSnapshot(reference, (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as ExpenseRecord)), onError);
}

export async function addPartnerCustomer(uid: string, input: Omit<PartnerCustomerRecord, 'id'>): Promise<string> {
  const reference = await addDoc(collection(database(), 'users', uid, 'partnerCustomers'), { ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return reference.id;
}

export async function addPartnerQuote(uid: string, input: Omit<PartnerQuoteRecord, 'id'>): Promise<string> {
  const reference = await addDoc(collection(database(), 'users', uid, 'partnerQuotes'), { ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return reference.id;
}

export async function addPartnerSale(uid: string, input: Omit<PartnerSaleRecord, 'id'>): Promise<string> {
  const reference = await addDoc(collection(database(), 'users', uid, 'partnerSales'), { ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return reference.id;
}

export function subscribePartnerCustomers(uid: string, onData: (items: PartnerCustomerRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(database(), 'users', uid, 'partnerCustomers'), orderBy('name')), (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as PartnerCustomerRecord)), onError);
}

export function subscribePartnerQuotes(uid: string, onData: (items: PartnerQuoteRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(database(), 'users', uid, 'partnerQuotes'), orderBy('createdAt', 'desc')), (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as PartnerQuoteRecord)), onError);
}

export function subscribePartnerSales(uid: string, onData: (items: PartnerSaleRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(database(), 'users', uid, 'partnerSales'), orderBy('createdAt', 'desc')), (snapshot) => onData(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as PartnerSaleRecord)), onError);
}

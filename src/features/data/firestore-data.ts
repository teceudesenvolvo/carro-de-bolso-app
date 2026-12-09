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
};

export type PlateVehicleLookup = Pick<VehicleRecord, 'make' | 'model' | 'year' | 'color'> & { plate: string; version?: string; fuel?: string };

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

import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import { storage } from '@/config/firebase';
import * as FileSystem from 'expo-file-system/legacy';

export type MaintenanceReceipt = {
  path: string;
  name: string;
  contentType: string;
};

function bucket() {
  if (!storage) throw new Error('Armazenamento indisponível. Confira o Firebase Storage deste projeto.');
  return storage;
}

export async function uploadMaintenanceReceipt(uid: string, vehicleId: string, maintenanceId: string, file: { uri: string; name: string; contentType: string }): Promise<MaintenanceReceipt> {
  const response = await fetch(file.uri);
  if (!response.ok) throw new Error('Não foi possível ler o anexo selecionado.');
  const blob = await response.blob();
  if (blob.size > 20 * 1024 * 1024) throw new Error('A nota fiscal deve ter no máximo 20 MB.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'nota-fiscal';
  const path = `users/${uid}/vehicles/${vehicleId}/maintenanceReceipts/${maintenanceId}/${Date.now()}-${safeName}`;
  await uploadBytes(ref(bucket(), path), blob, { contentType: file.contentType });
  return { path, name: file.name, contentType: file.contentType };
}

export async function downloadMaintenanceReceipt(path: string, name: string): Promise<string> {
  const bytes = await getBytes(ref(bucket(), path), 20 * 1024 * 1024);
  if (!FileSystem.cacheDirectory) throw new Error('A pasta temporária do dispositivo não está disponível.');
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'nota-fiscal';
  const target = `${FileSystem.cacheDirectory}maintenance-${Date.now()}-${safeName}`;
  await FileSystem.writeAsStringAsync(target, arrayBufferToBase64(bytes), { encoding: FileSystem.EncodingType.Base64 });
  return target;
}

export async function deleteMaintenanceReceipt(path: string): Promise<void> {
  await deleteObject(ref(bucket(), path));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const output: string[] = [];
  const chunkSize = 3 * 8192;
  for (let start = 0; start < bytes.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, bytes.length);
    let encoded = '';
    for (let index = start; index < end; index += 3) {
      const first = bytes[index] ?? 0;
      const hasSecond = index + 1 < end;
      const hasThird = index + 2 < end;
      const second = hasSecond ? bytes[index + 1] : 0;
      const third = hasThird ? bytes[index + 2] : 0;
      const combined = (first << 16) | (second << 8) | third;
      encoded += alphabet[(combined >> 18) & 63] + alphabet[(combined >> 12) & 63]
        + (hasSecond ? alphabet[(combined >> 6) & 63] : '=')
        + (hasThird ? alphabet[combined & 63] : '=');
    }
    output.push(encoded);
  }
  return output.join('');
}

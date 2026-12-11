import { Linking, Platform } from 'react-native';

export type Coordinates = { latitude: number; longitude: number };
export type ServiceCategory = 'Todos' | 'Oficinas' | 'Lava-jatos' | 'Postos' | 'Pneus' | 'Autopeças';

export type NearbyPlace = {
  id: string;
  name: string;
  address: string;
  types: string[];
  mapsUrl?: string;
  coordinates?: Coordinates;
  distanceMeters?: number;
  rating?: number;
  userRatingCount?: number;
  phoneNumber?: string;
  websiteUri?: string;
  openNow?: boolean;
  weekdayDescriptions?: string[];
};

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  types?: string[];
  googleMapsUri?: string;
  location?: Coordinates;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  regularOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
};


const googleTypes: Record<Exclude<ServiceCategory, 'Todos'>, string[]> = {
  Oficinas: ['car_repair'],
  'Lava-jatos': ['car_wash'],
  Postos: ['gas_station'],
  Pneus: ['tire_shop'],
  Autopeças: ['auto_parts_store'],
};

const allTypes = Object.values(googleTypes).flat();
const placesApiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY;
const androidCertSha1 = process.env.EXPO_PUBLIC_ANDROID_CERT_SHA1;

export function getPlaceCategory(category: ServiceCategory): string[] {
  return category === 'Todos' ? allTypes : googleTypes[category];
}

function requestHeaders(): Record<string, string> {
  if (!placesApiKey) throw new Error('Configure a chave restrita da Places API para buscar locais.');
  if (Platform.OS === 'web') throw new Error('A busca de locais está disponível no app iOS e Android.');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': placesApiKey,
    'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.types,places.googleMapsUri,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours',
  };

  if (Platform.OS === 'ios') {
    headers['X-Ios-Bundle-Identifier'] = 'br.com.blutecnologias.carrodebolso';
  } else if (Platform.OS === 'android') {
    if (!androidCertSha1) throw new Error('Configure o SHA-1 do certificado Android para habilitar a busca segura.');
    headers['X-Android-Package'] = 'br.com.blutecnologias.carrodebolso';
    headers['X-Android-Cert'] = androidCertSha1.replace(/:/g, '').toUpperCase();
  }

  return headers;
}

export async function searchNearbyServices(
  center: Coordinates,
  radiusMeters: number,
  category: ServiceCategory,
  signal: AbortSignal,
): Promise<NearbyPlace[]> {
  const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: requestHeaders(),
    signal,
    body: JSON.stringify({
      includedTypes: getPlaceCategory(category),
      maxResultCount: 20,
      rankPreference: 'DISTANCE',
      languageCode: 'pt-BR',
      regionCode: 'BR',
      locationRestriction: { circle: { center, radius: radiusMeters } },
    }),
  });

  const data = await response.json() as { places?: GooglePlace[]; error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? `A busca de locais falhou (${response.status}).`);

  return (data.places ?? []).flatMap((place): NearbyPlace[] => {
    if (!place.id || !place.displayName?.text) return [];
    const distanceMeters = place.location ? distanceBetween(center, place.location) : undefined;
    return [{
      id: place.id,
      name: place.displayName.text,
      address: place.formattedAddress ?? '',
      types: place.types ?? [],
      mapsUrl: place.googleMapsUri,
      coordinates: place.location,
      distanceMeters,
      rating: place.rating,
      userRatingCount: place.userRatingCount,
      phoneNumber: place.nationalPhoneNumber,
      websiteUri: place.websiteUri,
      openNow: place.regularOpeningHours?.openNow,
      weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions,
    }];
  }).sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity));
}

export async function searchServicesByText(query: string, category: ServiceCategory, signal: AbortSignal): Promise<NearbyPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) throw new Error('Digite uma cidade, bairro ou CEP com pelo menos 3 caracteres.');
  const categoryQuery = category === 'Todos' ? 'serviços automotivos' : category.toLocaleLowerCase('pt-BR');
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: requestHeaders(),
    signal,
    body: JSON.stringify({
      textQuery: `${categoryQuery} em ${trimmed}`,
      includedType: category === 'Todos' ? undefined : googleTypes[category][0],
      strictTypeFiltering: category !== 'Todos',
      maxResultCount: 20,
      languageCode: 'pt-BR',
      regionCode: 'BR',
    }),
  });
  const data = await response.json() as { places?: GooglePlace[]; error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? `A busca de locais falhou (${response.status}).`);
  return (data.places ?? []).flatMap((place): NearbyPlace[] => {
    if (!place.id || !place.displayName?.text) return [];
    return [{
      id: place.id,
      name: place.displayName.text,
      address: place.formattedAddress ?? '',
      types: place.types ?? [],
      mapsUrl: place.googleMapsUri,
      coordinates: place.location,
      rating: place.rating,
      userRatingCount: place.userRatingCount,
      phoneNumber: place.nationalPhoneNumber,
      websiteUri: place.websiteUri,
      openNow: place.regularOpeningHours?.openNow,
      weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions,
    }];
  });
}

export function distanceLabel(distanceMeters?: number): string {
  if (distanceMeters === undefined) return '';
  const km = distanceMeters / 1000;
  return km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${Math.round(km)} km`;
}

export async function openPlaceInMaps(url?: string): Promise<void> {
  if (!url || !/^https:\/\//i.test(url)) return;
  await Linking.openURL(url);
}

function distanceBetween(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(to.latitude - from.latitude);
  const dLng = radians(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

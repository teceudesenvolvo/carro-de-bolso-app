export type Fuel = 'gasolina' | 'etanol' | 'diesel_s10' | 'diesel_s500' | 'gnv';
export type AnpFuelPrices = {
  source: 'ANP';
  city: string;
  uf: string;
  scope: 'city' | 'state';
  fuel: Fuel;
  latestCollection: string | null;
  stationsSurveyed: number;
  averagePrice: number | null;
  stations: Array<{ name: string; address: string; city?: string; brand: string; price: number; collectedAt: string }>;
};

// The endpoint is public and has no secret. Keep the project's deployed
// function as a default so the app does not silently depend on a local .env.
const endpoint = process.env.EXPO_PUBLIC_ANP_FUEL_PRICES_URL
  || 'https://southamerica-east1-carro-de-bolso-bdc68.cloudfunctions.net/anpFuelPrices';

export async function fetchAnpFuelPrices(city: string, uf: string, fuel: Fuel, signal: AbortSignal): Promise<AnpFuelPrices> {
  if (!endpoint) throw new Error('A consulta de preços ANP ainda não está configurada no backend.');
  const url = new URL(endpoint);
  url.searchParams.set('city', city);
  url.searchParams.set('uf', uf);
  url.searchParams.set('fuel', fuel);
  // Avoid a cached empty response from before a scheduled ANP import.
  url.searchParams.set('_refresh', String(Date.now()));
  const response = await fetch(url.toString(), { signal, headers: { 'Cache-Control': 'no-cache' } });
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLocaleLowerCase().includes('application/json')) {
    throw new Error(`O serviço de preços respondeu em formato inesperado (HTTP ${response.status}). Verifique se a função anpFuelPrices está publicada.`);
  }
  const payload = await response.json() as AnpFuelPrices | { error?: string };
  if (!response.ok) throw new Error('error' in payload ? payload.error : `Falha ao consultar preços (${response.status}).`);
  return payload as AnpFuelPrices;
}

export function formatAnpDate(value: string | null): string {
  if (!value) return 'sem data recente';
  const [year, month, day] = value.split('-');
  return day && month && year ? `${day}/${month}/${year}` : value;
}

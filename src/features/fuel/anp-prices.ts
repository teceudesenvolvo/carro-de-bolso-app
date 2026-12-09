export type Fuel = 'gasolina' | 'etanol' | 'diesel_s10' | 'diesel_s500' | 'gnv';
export type AnpFuelPrices = {
  source: 'ANP';
  city: string;
  uf: string;
  fuel: Fuel;
  latestCollection: string | null;
  stationsSurveyed: number;
  averagePrice: number | null;
  stations: Array<{ name: string; address: string; brand: string; price: number; collectedAt: string }>;
};

const endpoint = process.env.EXPO_PUBLIC_ANP_FUEL_PRICES_URL;

export async function fetchAnpFuelPrices(city: string, uf: string, fuel: Fuel, signal: AbortSignal): Promise<AnpFuelPrices> {
  if (!endpoint) throw new Error('A consulta de preços ANP ainda não está configurada no backend.');
  const url = new URL(endpoint);
  url.searchParams.set('city', city);
  url.searchParams.set('uf', uf);
  url.searchParams.set('fuel', fuel);
  const response = await fetch(url.toString(), { signal });
  const payload = await response.json() as AnpFuelPrices | { error?: string };
  if (!response.ok) throw new Error('error' in payload ? payload.error : `Falha ao consultar preços (${response.status}).`);
  return payload as AnpFuelPrices;
}

export function formatAnpDate(value: string | null): string {
  if (!value) return 'sem data recente';
  const [year, month, day] = value.split('-');
  return day && month && year ? `${day}/${month}/${year}` : value;
}

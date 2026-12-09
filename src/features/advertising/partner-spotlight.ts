import type { ServiceCategory } from '@/features/services/places';

export type PartnerSpotlight = {
  id: string;
  partnerName: string;
  title: string;
  description: string;
  imageUrl: string;
  destinationUrl: string;
};

type Coordinates = { latitude: number; longitude: number };
const endpoint = process.env.EXPO_PUBLIC_PARTNER_SPOTLIGHT_URL;

/**
 * The server must return only campaigns whose monthly subscription is paid and
 * active. It receives coarse location only; Google Places results never enter
 * the advertising endpoint.
 */
export async function fetchPartnerSpotlight(
  center: Coordinates,
  category: ServiceCategory,
  signal: AbortSignal,
  region?: string,
): Promise<PartnerSpotlight | null> {
  if (!endpoint) return null;
  const url = new URL(endpoint);
  url.searchParams.set('lat', center.latitude.toFixed(2));
  url.searchParams.set('lng', center.longitude.toFixed(2));
  url.searchParams.set('category', category);
  if (region) url.searchParams.set('region', region);

  const response = await fetch(url.toString(), { signal });
  if (!response.ok) throw new Error(`Não foi possível carregar o destaque (${response.status}).`);
  const payload = await response.json() as { campaign?: Partial<PartnerSpotlight> | null };
  const campaign = payload.campaign;
  if (!campaign?.id || !campaign.partnerName || !campaign.title || !campaign.description
      || !campaign.imageUrl || !campaign.destinationUrl || !/^https:\/\//i.test(campaign.imageUrl)
      || !/^https:\/\//i.test(campaign.destinationUrl)) return null;
  return campaign as PartnerSpotlight;
}

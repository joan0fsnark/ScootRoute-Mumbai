import type { LatLng } from '@/services/routing';

export function parsePoint(value: string, knownPlaces: readonly { name: string; point: LatLng }[]): LatLng | null {
  const match = knownPlaces.find(place => place.name.toLowerCase() === value.trim().toLowerCase());
  if (match) return match.point;
  const parts = value.trim().match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
  if (!parts) return null;
  const latitude = Number(parts[1]), longitude = Number(parts[2]);
  return Math.abs(latitude) <= 85 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

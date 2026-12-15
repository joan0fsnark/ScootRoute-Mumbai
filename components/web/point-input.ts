import type { LatLng } from '@/services/routing';

const coordinatePair = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/;

function readCoordinates(value: string): LatLng | null {
  const parts = value.trim().match(coordinatePair);
  return parts ? { latitude: Number(parts[1]), longitude: Number(parts[2]) } : null;
}

function isMapCoordinate({ latitude, longitude }: LatLng): boolean {
  return Math.abs(latitude) <= 85 && Math.abs(longitude) <= 180;
}

export function hasOutOfRangeCoordinates(value: string): boolean {
  const point = readCoordinates(value);
  return point !== null && !isMapCoordinate(point);
}

export function parsePoint(value: string, knownPlaces: readonly { name: string; point: LatLng }[]): LatLng | null {
  const match = knownPlaces.find(place => place.name.toLowerCase() === value.trim().toLowerCase());
  if (match) return match.point;
  const point = readCoordinates(value);
  return point && isMapCoordinate(point) ? point : null;
}

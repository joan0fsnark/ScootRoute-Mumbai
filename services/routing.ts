import polyline from '@mapbox/polyline';
import axios from 'axios';

import { Platform } from 'react-native';

const defaultOrigin = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const configuredOrigin = process.env.EXPO_PUBLIC_ROUTING_API_ORIGIN;
const apiOrigin = configuredOrigin === 'same-origin' ? '' : configuredOrigin || defaultOrigin;
const API_BASE_URL = `${apiOrigin.replace(/\/+$/, '')}/api`;

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface AddressMatch extends LatLng {
  label: string;
}

export async function searchAddresses(query: string, country: 'IN' | 'US', signal?: AbortSignal): Promise<AddressMatch[]> {
  const { data } = await axios.post<{ matches: AddressMatch[] }>(
    `${API_BASE_URL}/address-search`, { query, country }, { signal, timeout: 7000 },
  );
  return data.matches;
}

export interface RoutePreferences {
  maxSpeedMph: number;
  avoidHills: boolean;
  avoidHighways: boolean;
}

export interface RouteResult {
  coordinates: LatLng[];
  distanceMiles: number;
  durationSeconds: number;
  minElevation?: number;
  maxElevation?: number;
  elevationProfile?: number[];
  maneuvers: {
    instruction: string;
    streetNames?: string[];
    type?: number;
    roundaboutExitCount?: number;
    distanceMiles: number;
    timeSeconds: number;
  }[];
}

export async function fetchScooterRoute(
  origin: LatLng,
  destination: LatLng,
  prefs: RoutePreferences
): Promise<RouteResult> {
  const response = await axios.post(`${API_BASE_URL}/routes/calculate`, {
    origin: { lat: origin.latitude, lon: origin.longitude },
    destination: { lat: destination.latitude, lon: destination.longitude },
    maxSpeedMph: prefs.maxSpeedMph,
    avoidHills: prefs.avoidHills,
    avoidHighways: prefs.avoidHighways,
  }, { timeout: Platform.OS === 'web' ? 45_000 : 15_000 });

  const { summary, shape, maneuvers, elevationProfile } = response.data;
  if (!Array.isArray(maneuvers) || maneuvers.some(step =>
    !step || typeof step.instruction !== 'string' || !Number.isFinite(step.distanceMiles))) {
    throw new Error('Invalid route maneuvers');
  }

  // Valhalla returns a polyline with 6-digit precision
  const decodedPoints = polyline.decode(shape, 6);

  const coordinates: LatLng[] = decodedPoints.map(([lat, lon]) => ({
    latitude: lat,
    longitude: lon,
  }));

  return {
    coordinates,
    distanceMiles: summary.distanceMiles,
    durationSeconds: summary.durationSeconds,
    minElevation: summary.minElevation,
    maxElevation: summary.maxElevation,
    elevationProfile: elevationProfile || [],
    maneuvers,
  };
}

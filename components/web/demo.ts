import type { LatLng, RouteResult } from '@/services/routing';
import mumbaiRoutingBounds from './mumbai-routing-bounds.json' with { type: 'json' };

const sanFranciscoPlaces: { name: string; point: LatLng }[] = [
  { name: 'Ferry Building', point: { latitude: 37.79548, longitude: -122.39369 } },
  { name: 'Fort Mason', point: { latitude: 37.80588, longitude: -122.43044 } },
  { name: 'Dolores Park', point: { latitude: 37.75963, longitude: -122.42694 } },
  { name: 'Ocean Beach', point: { latitude: 37.75977, longitude: -122.51067 } },
];

const sanFranciscoSample: RouteResult = {
  coordinates: [
    [37.79548, -122.39369], [37.79807, -122.39647], [37.80038, -122.39918],
    [37.80254, -122.40169], [37.80501, -122.40463], [37.80741, -122.40747],
    [37.80756, -122.41076], [37.80715, -122.41404], [37.80678, -122.41727],
    [37.80653, -122.41955], [37.80734, -122.42055], [37.80823, -122.42258],
    [37.80755, -122.42454], [37.80693, -122.42609], [37.80588, -122.43044],
  ].map(([latitude, longitude]) => ({ latitude, longitude })),
  distanceMiles: 2.6,
  durationSeconds: 960,
  elevationProfile: [3, 4, 3, 5, 5, 4, 6, 5, 5, 6, 9, 12, 16, 14, 11, 8, 9],
  maneuvers: [
    { instruction: 'Head northwest along the Embarcadero.', distanceMiles: 1.2, timeSeconds: 430 },
    { instruction: 'Continue west toward Aquatic Park.', distanceMiles: 0.8, timeSeconds: 280 },
    { instruction: 'Follow the waterfront toward Fort Mason.', distanceMiles: 0.6, timeSeconds: 250 },
  ],
};

const mumbaiPlaces: { name: string; point: LatLng }[] = [
  { name: 'Gateway of India', point: { latitude: 18.92213, longitude: 72.83303 } },
  { name: 'Chhatrapati Shivaji Maharaj Terminus', point: { latitude: 18.93989, longitude: 72.83545 } },
  { name: 'Hutatma Chowk', point: { latitude: 18.93248, longitude: 72.83176 } },
  { name: 'Churchgate Station', point: { latitude: 18.93574, longitude: 72.82736 } },
];

const mumbaiSample: RouteResult = {
  coordinates: [
    mumbaiPlaces[0].point,
    { latitude: 18.92517, longitude: 72.83175 },
    { latitude: 18.92791, longitude: 72.83123 },
    mumbaiPlaces[2].point,
    { latitude: 18.93574, longitude: 72.83295 },
    mumbaiPlaces[1].point,
  ],
  distanceMiles: 1.5,
  durationSeconds: 540,
  elevationProfile: [3, 4, 5, 6, 7, 7, 9, 8, 8, 6, 5],
  maneuvers: [
    { instruction: 'Head north from Apollo Bunder toward Kala Ghoda.', distanceMiles: 0.5, timeSeconds: 180 },
    { instruction: 'Continue toward Hutatma Chowk.', distanceMiles: 0.4, timeSeconds: 150 },
    { instruction: 'Follow the city streets toward the terminus.', distanceMiles: 0.6, timeSeconds: 210 },
  ],
};

export const isMumbai = process.env.EXPO_PUBLIC_SCOOTROUTE_DEMO === 'mumbai';
export const demoCity = isMumbai ? 'Mumbai' : 'San Francisco';
export const places = isMumbai ? mumbaiPlaces : sanFranciscoPlaces;
export const sample = isMumbai ? mumbaiSample : sanFranciscoSample;
export const defaultMapCenter = isMumbai
  ? { latitude: 25.20485, longitude: 55.27078 }
  : sanFranciscoPlaces[0].point;

export function isInMumbaiRoutingArea({ latitude, longitude }: LatLng): boolean {
  const [west, south, east, north] = mumbaiRoutingBounds;
  return latitude >= south && latitude <= north && longitude >= west && longitude <= east;
}

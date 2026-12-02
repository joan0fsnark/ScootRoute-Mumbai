import { requireOptionalNativeModule } from 'expo';
import type { LatLng } from './routing';

export interface PlaceSuggestion {
  id: string;
  title: string;
  subtitle: string;
}

export const placeSearch = requireOptionalNativeModule<{
  suggest(query: string, latitude: number, longitude: number): Promise<PlaceSuggestion[]>;
  resolve(id: string): Promise<LatLng | null>;
  pickContactAddress(): Promise<string | null>;
}>('PlaceSearch');

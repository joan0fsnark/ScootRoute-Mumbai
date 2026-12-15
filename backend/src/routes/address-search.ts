import { Router } from 'express';
import axios from 'axios';

const router = Router();
// The main public Photon instance blocks this service's cloud egress IP.
// This community instance supports the same API and rate-limits requests.
const photonUrl = process.env.SCOOTROUTE_PHOTON_URL || 'https://photon.jacosverksted.no/api/';
const searchRegions = {
  IN: { lat: 19.076, lon: 72.878, zoom: 9 },
  US: { lat: 37.775, lon: -122.419, zoom: 9 },
};
const maxConcurrentSearches = 4;
let activeSearches = 0;

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    countrycode: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    locality?: string;
    city?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
}

interface AddressMatch {
  label: string;
  latitude: number;
  longitude: number;
}

router.post('/', async (req, res) => {
  const query: string = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const country: unknown = req.body?.country;
  if (query.length < 2 || query.length > 150 || !/[\p{L}\p{N}]/u.test(query)) {
    return res.status(400).json({ error: 'Enter a street address or place name.' });
  }
  if (country !== 'IN' && country !== 'US') {
    return res.status(400).json({ error: 'Choose a supported search region.' });
  }
  if (activeSearches >= maxConcurrentSearches) {
    return res.status(429).json({ error: 'Address search is busy. Try again shortly.' });
  }
  activeSearches++;
  try {
    const response = await axios.get<{ features: PhotonFeature[] }>(photonUrl, {
      params: { q: query, countrycode: country, limit: 6, ...searchRegions[country] },
      headers: { 'User-Agent': 'ScootRoute Address Search' },
      timeout: 4000,
    });
    const matches: AddressMatch[] = [];
    for (const feature of response.data.features) {
      const { properties, geometry } = feature;
      const [longitude, latitude] = geometry.coordinates;
      if (properties.countrycode !== country || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
      const streetAddress = [properties.housenumber, properties.street].filter(Boolean).join(' ');
      const locality = properties.city || properties.county;
      const label = [...new Set([
        properties.name, streetAddress, properties.locality, properties.district,
        locality, properties.state, properties.postcode,
      ].filter(Boolean))].join(', ');
      if (label && !matches.some(match => match.label.toLowerCase() === label.toLowerCase())) {
        matches.push({ label, latitude, longitude });
      }
    }
    return res.json({ matches });
  } catch {
    return res.status(503).json({ error: 'Address search is unavailable. Try again or pick a point on the map.' });
  } finally {
    activeSearches--;
  }
});

export default router;

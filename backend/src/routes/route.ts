import { Router } from 'express';
import type { Request, Response } from 'express';
import axios from 'axios';
import { buildValhallaCosting } from '../config/costing.js';
import type { ScooterProfileOptions } from '../config/costing.js';

const router = Router();
const VALHALLA_BASE_URL = process.env.VALHALLA_URL || 'http://localhost:8002';

interface Coordinate {
  lat: number;
  lon: number;
}

interface RouteRequestBody {
  origin: Coordinate;
  destination: Coordinate;
  maxSpeedMph?: number;
  avoidHills?: boolean;
  avoidHighways?: boolean;
}

router.post('/calculate', async (req: Request<{}, {}, RouteRequestBody>, res: Response) => {
  try {
    const { origin, destination, maxSpeedMph, avoidHills, avoidHighways } = req.body;

    if (!origin?.lat || !origin?.lon || !destination?.lat || !destination?.lon) {
      return res.status(400).json({ error: 'Origin and destination coordinates are required.' });
    }

    const options: ScooterProfileOptions = {
      maxSpeedMph: maxSpeedMph ?? 30,
      avoidHills: avoidHills ?? true,
      avoidHighways: avoidHighways ?? true,
    };

    const costingConfig = buildValhallaCosting(options);

    const payload = {
      locations: [
        { lat: origin.lat, lon: origin.lon, type: 'break', radius: 250 },
        { lat: destination.lat, lon: destination.lon, type: 'break', radius: 250 },
      ],
      ...costingConfig,
      elevation_interval: 30,
    };

    const valhallaResponse = await axios.post(`${VALHALLA_BASE_URL}/route`, payload);
    const trip = valhallaResponse.data.trip;
    const leg = trip.legs[0];
    const elevations: number[] = leg.elevation ?? [];
    // Preserve the API's meter-based elevation profile when route distances are in miles.
    const elevationProfile = elevations.map((height) => trip.units === 'miles' ? height * 0.3048 : height);

    return res.json({
      summary: {
        distanceMiles: trip.summary.length,
        durationSeconds: trip.summary.time,
        minElevation: elevationProfile.length ? Math.min(...elevationProfile) : undefined,
        maxElevation: elevationProfile.length ? Math.max(...elevationProfile) : undefined,
      },
      shape: leg.shape,
      elevationProfile,
      maneuvers: leg.maneuvers.map((m: any) => ({
        instruction: m.instruction,
        streetNames: m.street_names || [],
        distanceMiles: m.length,
        timeSeconds: m.time,
        type: m.type,
      })),
    });
  } catch (error: any) {
    const status = error.response?.status || 500;
    const message = error.response?.data?.error || error.message || 'Internal Server Error';
    return res.status(status).json({ error: message });
  }
});

export default router;
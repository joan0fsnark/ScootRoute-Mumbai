import { Router } from 'express';
import type { Request, Response } from 'express';
import axios from 'axios';
import { buildValhallaCosting } from '../config/costing.js';
import type { ScooterProfileOptions } from '../config/costing.js';

const router = Router();
const VALHALLA_BASE_URL = process.env.VALHALLA_URL || 'http://localhost:8002';
const VALHALLA_TIMEOUT_MS = process.env.SCOOTROUTE_REMOTE_TILES === '1' ? 40_000 : 10_000;

interface Coordinate {
  lat: number;
  lon: number;
}

function isCoordinate(point: Coordinate | undefined): point is Coordinate {
  return point != null && Number.isFinite(point.lat) && Number.isFinite(point.lon)
    && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180;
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
    const { origin, destination, maxSpeedMph, avoidHills, avoidHighways } = req.body ?? {};

    if (!isCoordinate(origin) || !isCoordinate(destination)) {
      return res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
    }
    if ((maxSpeedMph != null && (!Number.isFinite(maxSpeedMph) || maxSpeedMph <= 0))
      || (avoidHills != null && typeof avoidHills !== 'boolean')
      || (avoidHighways != null && typeof avoidHighways !== 'boolean')) {
      return res.status(400).json({ error: 'Enter a positive scooter speed and valid routing preferences.' });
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

    const valhallaResponse = await axios.post(`${VALHALLA_BASE_URL}/route`, payload, { timeout: VALHALLA_TIMEOUT_MS });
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
        roundaboutExitCount: m.roundabout_exit_count,
      })),
    });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const detail = error.response?.data?.error;
      if (status && status >= 400 && status < 500 && typeof detail === 'string') {
        return res.status(status).json({ error: detail });
      }
      return res.status(503).json({ error: 'The routing engine is temporarily unavailable.' });
    }
    return res.status(502).json({ error: 'The routing engine returned an unreadable route.' });
  }
});

export default router;

import { Router } from 'express';
import type { Request, Response } from 'express';
import axios from 'axios';
import { highwayExclusions, highwayName, type Exclusion } from '../config/highways.js';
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

    const signal = AbortSignal.timeout(VALHALLA_TIMEOUT_MS);
    const exclusions: Exclusion[] = [];
    const noDetour = () => res.status(422).json({
      error: 'Could not find a route avoiding highways. Try different start or destination points.',
      code: 'NO_HIGHWAY_FREE_ROUTE',
    });
    let trip;
    for (let attempt = 0; ; attempt++) {
      let result;
      try {
        result = await axios.post(VALHALLA_BASE_URL + '/route', {
          ...payload, ...(exclusions.length && { exclude_locations: exclusions }),
        }, { signal });
      } catch (error) {
        if (exclusions.length && axios.isAxiosError(error) && error.response?.data?.error_code === 442) {
          return noDetour();
        }
        throw error;
      }
      trip = result.data.trip;
      if (!options.avoidHighways) break;
      if (trip.legs.length !== 1 || !trip.legs[0].shape) throw new Error('Invalid route');
      const leg = trip.legs[0];
      // Exact edge walk only. A nearest-road match could clear a parallel highway.
      let blocked: Exclusion[];
      try {
        const trace = await axios.post(VALHALLA_BASE_URL + '/trace_attributes', {
          ...costingConfig,
          encoded_polyline: leg.shape,
          shape_match: 'edge_walk',
          filters: {
            action: 'include',
            attributes: ['shape', 'edge.names', 'edge.road_class', 'edge.begin_shape_index', 'edge.end_shape_index'],
          },
        }, { signal });
        blocked = highwayExclusions(trace.data, leg.shape);
      } catch {
        return res.status(503).json({ code: 'HIGHWAY_CHECK_FAILED', error: 'Could not verify highway avoidance. Try again shortly.' });
      }
      if (!blocked.length) {
        const namedHighway = leg.maneuvers.some((m: { street_names?: string[] }) =>
          m.street_names?.some(name => highwayName.test(name)));
        if (namedHighway || leg.summary?.has_highway || trip.summary?.has_highway) return noDetour();
        break;
      }
      if (attempt >= 4) return noDetour();
      const fresh = blocked.filter(p => !exclusions.some(q => p.lat === q.lat && p.lon === q.lon));
      if (!fresh.length) return noDetour();
      exclusions.push(...fresh);
    }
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

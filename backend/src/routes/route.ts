import { Router } from 'express';
import type { Request, Response } from 'express';
import axios from 'axios';
import { assessRoads, defaultSpeeds, freewayName, highwayName, type Exclusion, type RideMode, type ScooterProfile, type RoadReport } from '../config/highways.js';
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
  scooterProfile?: ScooterProfile;
  rideMode?: RideMode;
}

router.post('/calculate', async (req: Request<{}, {}, RouteRequestBody>, res: Response) => {
  try {
    const { origin, destination, maxSpeedMph, avoidHills, avoidHighways, rideMode, scooterProfile } = req.body ?? {};

    if (!isCoordinate(origin) || !isCoordinate(destination)) {
      return res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
    }
    if ((maxSpeedMph != null && (!Number.isFinite(maxSpeedMph) || maxSpeedMph <= 0))
      || (avoidHills != null && typeof avoidHills !== 'boolean')
      || (rideMode !== undefined && !['relaxed', 'balanced', 'direct'].includes(rideMode))
      || (scooterProfile !== undefined && (typeof scooterProfile !== 'string' || !Object.hasOwn(defaultSpeeds, scooterProfile)))
      || (avoidHighways != null && typeof avoidHighways !== 'boolean')) {
      return res.status(400).json({ error: 'Enter a positive scooter speed and valid routing preferences.' });
    }

    // Older clients still get strict highway avoidance by default. Even their
    // opt-out can only allow ordinary highways, never motorway access.
    const mode = rideMode ?? (scooterProfile ? 'balanced' : avoidHighways === false ? 'direct' : undefined);
    const profile = scooterProfile ?? 'custom';
    const options: ScooterProfileOptions = {
      maxSpeedMph: Math.min(maxSpeedMph ?? defaultSpeeds[profile], profile === '50cc' ? 30 : 50),
      avoidHills: avoidHills ?? true,
      rideMode: mode,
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
      error: 'No route met the scooter restrictions. Try different start or destination points.',
      code: 'NO_HIGHWAY_FREE_ROUTE',
    });
    let trip;
    let report: RoadReport | undefined;
    let bestTrip;
    for (let attempt = 0; ; attempt++) {
      let result;
      try {
        result = await axios.post(VALHALLA_BASE_URL + '/route', {
          ...payload, ...(exclusions.length && { exclude_locations: exclusions }),
        }, { signal });
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.data?.error_code === 442) {
          break;
        }
        throw error;
      }
      trip = result.data.trip;
      if (trip.legs.length !== 1 || !trip.legs[0].shape) throw new Error('Invalid route');
      const leg = trip.legs[0];
      // Exact edge walk only. A nearest-road match could clear a parallel highway.
      let assessment;
      try {
        const trace = await axios.post(VALHALLA_BASE_URL + '/trace_attributes', {
          ...costingConfig,
          units: 'kilometers',
          encoded_polyline: leg.shape,
          shape_match: 'edge_walk',
          filters: {
            action: 'include',
            attributes: ['shape', 'edge.length', 'edge.use', 'edge.speed_limit', 'edge.names', 'edge.road_class', 'edge.begin_shape_index', 'edge.end_shape_index'],
          },
        }, { signal });
        assessment = assessRoads(trace.data, leg.shape, mode, costingConfig.costing_options.motor_scooter.top_speed);
      } catch {
        if (bestTrip) break;
        return res.status(503).json({ code: 'HIGHWAY_CHECK_FAILED', error: 'Could not verify highway avoidance. Try again shortly.' });
      }
      const candidate = assessment.report;
      if (candidate) {
        const prohibited = leg.maneuvers.some((m: { street_names?: string[] }) =>
          m.street_names?.some(name => freewayName.test(name) || (!mode && highwayName.test(name))));
        if (prohibited || leg.summary?.has_highway || trip.summary?.has_highway) break;
        if (!report || candidate.busyKm < report.busyKm || !candidate.needsConsent) {
          report = candidate;
          bestTrip = trip;
        }
        if (!candidate.needsConsent) break;
      }
      if (attempt >= 4) break;
      const fresh = assessment.exclusions.filter(p => !exclusions.some(q => p.lat === q.lat && p.lon === q.lon));
      if (!fresh.length) break;
      exclusions.push(...fresh);
    }
    if (!bestTrip) return noDetour();
    trip = bestTrip;
    const leg = trip.legs[0];
    const elevations: number[] = leg.elevation ?? [];
    // Preserve the API's meter-based elevation profile when route distances are in miles.
    const elevationProfile = elevations.map((height) => trip.units === 'miles' ? height * 0.3048 : height);

    return res.json({
      roadReport: report,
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

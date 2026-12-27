import codec from '@googlemaps/polyline-codec';

export type RideMode = 'relaxed' | 'balanced' | 'direct';
export type ScooterProfile = '50cc' | '125cc' | '150cc+' | 'custom';
export const defaultSpeeds = { '50cc': 30, '125cc': 40, '150cc+': 50, custom: 30 };

interface Edge {
  road_class: string;
  names?: string[];
  use?: string;
  speed_limit?: number;
  length: number;
  begin_shape_index: number;
  end_shape_index: number;
}

export interface Exclusion { lat: number; lon: number }
export interface RoadReport {
  busyKm: number;
  busyRanges: [number, number][];
  needsConsent: boolean;
}

export const freewayName = /\b(?:express[ -]?(?:way|highway)|freeway|motorway)s?\b|\bNE[ -]*\d+[a-z]?\b/i;
export const highwayName = /\bhighways?\b|\b(?:NH|SH|AH)[ -]*\d+[a-z]?\b/i;
const localClasses = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service_other']);

// Exact edge walks use the same polyline precision as the route. Never display
// a fallback unless the entire candidate passes the hard exclusions.
export function assessRoads(trace: { shape: string; edges: Edge[]; units: string }, routeShape: string,
  mode: RideMode | undefined, speedKmh: number) {
  if (trace?.units !== 'kilometers' || !trace.shape || !Array.isArray(trace.edges) || !trace.edges.length) {
    throw new Error('Missing road attributes');
  }
  const points = codec.decode(trace.shape, 6);
  const blocked: Edge[] = [];
  const busy: Edge[] = [];
  const busyRanges: [number, number][] = [];
  let busyKm = 0;
  let index = 0;
  for (const edge of trace.edges) {
    if (edge.begin_shape_index !== index || !Number.isInteger(edge.end_shape_index)
        || edge.end_shape_index <= index || edge.end_shape_index >= points.length
        || !Number.isFinite(edge.length) || edge.length < 0
        || typeof edge.use !== 'string'
        || (edge.speed_limit !== undefined && (!Number.isFinite(edge.speed_limit) || edge.speed_limit < 0))
        || (edge.names !== undefined && (!Array.isArray(edge.names) || edge.names.some(n => typeof n !== 'string')))) {
      throw new Error('Invalid road attributes');
    }
    index = edge.end_shape_index;
    const highway = edge.names?.some(name => highwayName.test(name));
    if (edge.road_class === 'motorway' || edge.road_class === 'trunk' || edge.use === 'ramp'
        || edge.names?.some(name => freewayName.test(name)) || (!mode && highway)) {
      blocked.push(edge);
    } else if (!localClasses.has(edge.road_class)) {
      throw new Error('Unknown road classification');
    } else if (edge.road_class === 'primary' || highway || (edge.speed_limit ?? 0) > speedKmh + 10) {
      busy.push(edge);
      busyKm += edge.length;
      const previous = busyRanges.at(-1);
      if (previous && previous[1] === edge.begin_shape_index) previous[1] = index;
      else busyRanges.push([edge.begin_shape_index, index]);
    }
  }
  if (index !== points.length - 1 || (!blocked.length && trace.shape !== routeShape)) {
    throw new Error('Incomplete road verification');
  }
  const needsConsent = mode === 'relaxed' ? busy.length > 0 : mode === 'balanced' && busyKm > 2.000001;
  const report = blocked.length ? null : { busyKm, busyRanges, needsConsent };
  // Resolve access first. Never spend the exclusion budget on comfort while
  // a prohibited road remains. Four retries of 12 stay below Valhalla's 50.
  const targets = blocked.length ? blocked : needsConsent ? busy : [];
  const count = Math.min(12, targets.length);
  const exclusions = Array.from({ length: count }, (_, i) => {
    const edge = targets[Math.floor((i + 0.5) * targets.length / count)];
    const k = Math.floor((edge.begin_shape_index + edge.end_shape_index - 1) / 2);
    const [lat, lon] = points[k];
    const [nextLat, nextLon] = points[k + 1];
    return { lat: (lat + nextLat) / 2, lon: (lon + nextLon) / 2 };
  });
  return { report, exclusions };
}

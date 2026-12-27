import codec from '@googlemaps/polyline-codec';

interface Edge {
  road_class: string;
  names?: string[];
  begin_shape_index: number;
  end_shape_index: number;
}

export interface Exclusion { lat: number; lon: number }

// India's numbered national, state and Asian highways can be mapped as primary
// roads. Valhalla's has_highway flag alone also misses trunk roads like NH48.
export const highwayName = /\b(?:highway|expressway|freeway|motorway)s?\b|\b(?:NH|SH|AH|NE)[ -]*\d+[a-z]?\b/i;
const localClasses = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service_other']);

export function highwayExclusions(trace: { shape: string; edges: Edge[] }, routeShape: string): Exclusion[] {
  if (!trace?.shape || !Array.isArray(trace.edges) || !trace.edges.length) {
    throw new Error('Missing road attributes');
  }
  const points = codec.decode(trace.shape, 6);
  const blocked: Edge[] = [];
  let index = 0;
  for (const edge of trace.edges) {
    if (edge.begin_shape_index !== index || !Number.isInteger(edge.end_shape_index)
        || edge.end_shape_index <= index || edge.end_shape_index >= points.length
        || (edge.names !== undefined && (!Array.isArray(edge.names) || edge.names.some(n => typeof n !== 'string')))) {
      throw new Error('Invalid road attributes');
    }
    index = edge.end_shape_index;
    if (edge.road_class === 'motorway' || edge.road_class === 'trunk'
        || edge.names?.some(name => highwayName.test(name))) {
      blocked.push(edge);
    } else if (!localClasses.has(edge.road_class)) {
      throw new Error('Unknown road classification');
    }
  }
  // An incomplete match may suggest exclusions but can never clear a route.
  if (index !== points.length - 1 || (!blocked.length && trace.shape !== routeShape)) {
    throw new Error('Incomplete road verification');
  }

  // Sample across the whole trip. Four retries of 12 stay under the graph's
  // 50-point exclusion limit. Mid-segment points avoid blocking intersections.
  const count = Math.min(12, blocked.length);
  return Array.from({ length: count }, (_, i) => {
    const edge = blocked[Math.floor((i + 0.5) * blocked.length / count)];
    const k = Math.floor((edge.begin_shape_index + edge.end_shape_index - 1) / 2);
    const [lat, lon] = points[k];
    const [nextLat, nextLon] = points[k + 1];
    return { lat: (lat + nextLat) / 2, lon: (lon + nextLon) / 2 };
  });
}

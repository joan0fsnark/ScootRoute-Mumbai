export interface ScooterProfileOptions {
  maxSpeedMph?: number;     // e.g. 30 mph for 50cc scooters
  avoidHills?: boolean;     // Penalizes steep incline grades
  avoidHighways?: boolean;  // Strict exclusion of motorways and freeways
}

export function buildValhallaCosting(options: ScooterProfileOptions) {
  const {
    maxSpeedMph = 30,
    avoidHills = true,
    avoidHighways = true,
  } = options;

  const topSpeedKmh = Math.round(maxSpeedMph * 1.60934);

  return {
    costing: 'motorcycle',
    costing_options: {
      motorcycle: {
        top_speed: topSpeedKmh,
        use_highways: avoidHighways ? 0.0 : 0.5,
        use_primary: 0.3, // Allow primary connections if needed
        use_hills: avoidHills ? 0.1 : 0.5,
        use_tolls: 0.0,
        include_elevation: true,
      },
    },
    directions_options: {
      units: 'miles',
    },
  };
}
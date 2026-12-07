export interface ScooterProfileOptions {
  maxSpeedMph?: number;     // e.g. 30 mph for 50cc scooters
  avoidHills?: boolean;     // Penalizes steep incline grades
  avoidHighways?: boolean;
}

export function buildValhallaCosting(options: ScooterProfileOptions) {
  const {
    maxSpeedMph = 30,
    avoidHills = true,
    avoidHighways = true,
  } = options;

  const topSpeedKmh = Math.max(20, Math.min(120, Math.round(maxSpeedMph * 1.60934)));

  return {
    costing: 'motor_scooter',
    costing_options: {
      motor_scooter: {
        top_speed: topSpeedKmh,
        exclude_highways: avoidHighways,
        use_primary: 0.3, // Allow primary connections if needed
        use_hills: avoidHills ? 0.1 : 0.5,
      },
    },
    units: 'miles',
  };
}

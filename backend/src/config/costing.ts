import type { RideMode } from './highways.js';

export interface ScooterProfileOptions {
  maxSpeedMph?: number;     // e.g. 30 mph for 50cc scooters
  avoidHills?: boolean;     // Penalizes steep incline grades
  rideMode?: RideMode;
}

export function buildValhallaCosting(options: ScooterProfileOptions) {
  const {
    maxSpeedMph = 30,
    avoidHills = true,
    rideMode = 'balanced',
  } = options;

  const topSpeedKmh = Math.max(20, Math.min(120, Math.round(maxSpeedMph * 1.60934)));

  return {
    costing: 'motor_scooter',
    costing_options: {
      motor_scooter: {
        top_speed: topSpeedKmh,
        exclude_highways: true,
        use_primary: { relaxed: 0, balanced: 0.3, direct: 0.8 }[rideMode],
        use_hills: avoidHills ? 0.1 : 0.5,
      },
    },
    units: 'miles',
  };
}

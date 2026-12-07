import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AxiosError } from 'axios';
import { routingErrorMessage } from '../components/web/routing-error.ts';
import { buildValhallaCosting } from '../backend/src/config/costing.ts';
import { parsePoint } from '../components/web/point-input.ts';
import { isInMumbaiRoutingArea, places, sample } from '../components/web/demo.ts';

test('place names and coordinates resolve without a service', () => {
  assert.deepEqual(parsePoint(` ${places[0].name.toLowerCase()} `, places), places[0].point);
  assert.deepEqual(parsePoint('37.780, -122.420', places), { latitude: 37.78, longitude: -122.42 });
  for (const invalid of ['', 'San Francisco', '90, 120', '40, -181', '1, 2, 3']) {
    assert.equal(parsePoint(invalid, places), null, invalid);
  }
});

test('scooter preferences map to speed and road costing', () => {
  const defaultProfile = buildValhallaCosting({});
  const relaxedProfile = buildValhallaCosting({ maxSpeedMph: 20, avoidHills: false, avoidHighways: false });
  assert.equal(defaultProfile.costing, 'motor_scooter');
  const defaultOptions = defaultProfile.costing_options.motor_scooter;
  const relaxedOptions = relaxedProfile.costing_options.motor_scooter;
  assert.equal(defaultOptions.top_speed, 48);
  assert.equal(relaxedOptions.top_speed, 32);
  assert.equal(buildValhallaCosting({ maxSpeedMph: 50 }).costing_options.motor_scooter.top_speed, 80);
  assert.equal(defaultOptions.exclude_highways, true);
  assert.equal(relaxedOptions.exclude_highways, false);
  assert.ok(defaultOptions.use_hills < relaxedOptions.use_hills);
  assert.equal(defaultProfile.units, 'miles');
});

test('sample geometry and legs match the demo endpoints and totals', () => {
  assert.deepEqual(sample.coordinates[0], places[0].point);
  assert.deepEqual(sample.coordinates.at(-1), places[1].point);
  assert.ok(sample.elevationProfile.length > 1);
  assert.equal(sample.maneuvers.reduce((total, step) => total + step.timeSeconds, 0), sample.durationSeconds);
  assert.ok(Math.abs(sample.maneuvers.reduce((total, step) => total + step.distanceMiles, 0) - sample.distanceMiles) < 0.0001);
});

test('reports the difference between an unavailable service and a rejected trip', () => {
  const offline = new AxiosError('Network Error', 'ERR_NETWORK');
  const timeout = new AxiosError('Timeout', 'ECONNABORTED');
  const rejected = new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 400, data: { error: 'No path could be found' },
  });
  assert.match(routingErrorMessage(offline, '50'), /reach the routing service/);
  assert.match(routingErrorMessage(timeout, '50'), /50 mph timed out/);
  assert.match(routingErrorMessage(rejected, '50'), /50 mph\. No path could be found/);
});

test('distinguishes Mumbai graph coverage from a pin without a nearby road', () => {
  assert.equal(isInMumbaiRoutingArea({ latitude: 18.92213, longitude: 72.83303 }), true);
  assert.equal(isInMumbaiRoutingArea({ latitude: 19.42075, longitude: 72.81922 }), true);
  assert.equal(isInMumbaiRoutingArea({ latitude: 19.16665, longitude: 73.24 }), true);
  assert.equal(isInMumbaiRoutingArea({ latitude: 28.6129, longitude: 77.2295 }), false);
  const unsnapped = new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 400, data: { error: 'No suitable edges near location' },
  });
  assert.match(routingErrorMessage(unsnapped, '80', 'km/h'), /nearby street or public entrance/);
});

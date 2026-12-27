import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { test } from 'node:test';
import axios from 'axios';
import express from 'express';
import codec from '@googlemaps/polyline-codec';
import { highwayExclusions } from '../src/config/highways.ts';
import router from '../src/routes/route.ts';

const shape = codec.encode([[0, 0], [0, 0.002], [0.002, 0.002]], 6);
const road = { begin_shape_index: 0, end_shape_index: 2, road_class: 'primary' };
const trace = edge => ({ shape, edges: [{ ...road, ...edge }] });

test('rejects unsigned trunk and motorway segments and highway references on primary roads', () => {
  for (const road_class of ['motorway', 'trunk']) {
    assert.equal(highwayExclusions(trace({ road_class }), shape).length, 1);
  }
  for (const name of ['NH48', 'Eastern Express Highway', 'NH 348A', 'SH-40', 'AH47', 'Mumbai Expressway']) {
    assert.equal(highwayExclusions(trace({ names: ['Local name', name] }), shape).length, 1, name);
  }
  assert.deepEqual(highwayExclusions(trace({ names: ['Churchgate Road'] }), shape), []);
});

test('incomplete, discontinuous, mismatched and unknown road data cannot clear a route', () => {
  for (const result of [{}, { shape, edges: [] }, trace({ begin_shape_index: 1 }),
    trace({ end_shape_index: 1 }), trace({ road_class: 'unknown' }), trace({ names: [null] })]) {
    assert.throws(() => highwayExclusions(result, shape));
  }
  assert.throws(() => highwayExclusions(trace({}), shape + '??'));
});

test('bounds the exclusion count and picks points inside the highway segments', () => {
  const points = Array.from({ length: 51 }, (_, i) => [0, i / 1000]);
  const geometry = codec.encode(points, 6);
  const edges = points.slice(1).map((_, i) => ({
    road_class: 'trunk', begin_shape_index: i, end_shape_index: i + 1,
  }));
  const exclusions = highwayExclusions({ shape: geometry, edges }, geometry);
  assert.equal(exclusions.length, 12);
  assert.ok(exclusions.every(p => Math.abs((p.lon * 1000) % 1 - 0.5) < 1e-6));
});

const api = express().use(express.json()).use(router);
const trip = distance => ({ trip: {
  units: 'miles', summary: { length: distance, time: 120, has_highway: false },
  legs: [{ shape, elevation: [10, 20], maneuvers: [{ instruction: 'Continue', length: distance }] }],
} });

async function calculate(t, answers, prefs = {}) {
  const calls = [];
  t.mock.method(axios, 'post', async (url, payload) => {
    calls.push([new URL(url).pathname, structuredClone(payload)]);
    const data = answers.shift();
    if (data instanceof Error) throw data;
    return { data };
  });
  const server = api.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origin: { lat: 0, lon: 0 }, destination: { lat: 0.002, lon: 0.002 }, ...prefs }),
  });
  return { calls, status: response.status, body: await response.json() };
}

const nh48 = trace({ road_class: 'trunk', names: ['NH48', 'Eastern Express Highway'] });

test('default avoidance verifies every candidate, returning only the detour', async t => {
  const { status, calls, body } = await calculate(t, [trip(1), nh48, trip(2), trace({})]);
  assert.equal(status, 200);
  assert.equal(body.summary.distanceMiles, 2);
  assert.deepEqual(calls.map(([path]) => path), ['/route', '/trace_attributes', '/route', '/trace_attributes']);
  assert.equal(calls[1][1].shape_match, 'edge_walk');
  assert.equal(calls[2][1].exclude_locations.length, 1);
  assert.equal(calls[2][1].costing_options.motor_scooter.exclude_highways, true);
});

test('repeating NH48 is refused even when the engine reports has_highway false', async t => {
  const { status, calls, body } = await calculate(t, [trip(1), nh48, trip(1), nh48]);
  assert.equal(status, 422);
  assert.equal(body.code, 'NO_HIGHWAY_FREE_ROUTE');
  assert.equal(body.shape, undefined);
  assert.equal(calls.length, 4);
});

test('failed verification never returns unchecked directions', async t => {
  const { status, body } = await calculate(t, [trip(1), new Error('trace unavailable')]);
  assert.equal(status, 503);
  assert.equal(body.code, 'HIGHWAY_CHECK_FAILED');
  assert.equal(body.maneuvers, undefined);
});

test('explicit opt-out preserves the scooter profile without extra requests', async t => {
  const { status, calls } = await calculate(t, [trip(1)], { avoidHighways: false });
  assert.equal(status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].costing, 'motor_scooter');
  assert.equal(calls[0][1].costing_options.motor_scooter.exclude_highways, false);
});

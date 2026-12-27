import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import polyline from '@mapbox/polyline';

const [, , site, ...flags] = process.argv;
assert(site && flags.every(flag => flag === '--wait' || flag === '--metro'),
  'Usage: node scripts/check-live-route.mjs <site-origin> [--wait] [--metro]');
const origin = new URL(site);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
assert(origin.protocol === 'https:' || (origin.protocol === 'http:' && local),
  'Use HTTPS for a public site.');
assert.equal(origin.href, `${origin.origin}/`, 'Supply only the site origin.');

async function request(path, options, allowNoDetour = false) {
  const response = await fetch(new URL(path, origin), {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
    ...options,
  });
  assert(response.ok || (allowNoDetour && response.status === 422), `${path} returned HTTP ${response.status}`);
  return response;
}

async function checkRoute(label, origin, destination, allowNoDetour = false, rideMode = 'balanced') {
  const started = performance.now();
  const routeResponse = await request('/api/routes/calculate', {
    method: 'POST',
    signal: AbortSignal.timeout(45_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin,
      destination,
      maxSpeedMph: 30,
      avoidHills: true,
      rideMode,
      scooterProfile: '50cc',
    }),
  }, allowNoDetour).catch(error => {
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    throw new Error(`${label} failed after ${seconds}s: ${error.cause?.message ?? error.message}`);
  });
  if (routeResponse.status === 422) {
    const refusal = await routeResponse.json();
    assert.equal(refusal.code, 'NO_HIGHWAY_FREE_ROUTE');
    assert.equal(refusal.shape, undefined);
    console.log(label + ' · no verified detour, route withheld');
    return;
  }
  const { summary, shape, maneuvers, elevationProfile, roadReport } = await routeResponse.json();
  assert(Number.isFinite(summary?.distanceMiles) && summary.distanceMiles > 0);
  assert(Number.isFinite(summary?.durationSeconds) && summary.durationSeconds > 0);
  assert(typeof shape === 'string' && polyline.decode(shape, 6).length > 1, 'Route geometry is missing.');
  assert(maneuvers?.length > 0 && maneuvers.every(step => step.instruction?.trim()), 'Directions are missing.');
  assert.ok(roadReport && Number.isFinite(roadReport.busyKm) && Array.isArray(roadReport.busyRanges));
  assert.equal(roadReport.needsConsent, rideMode === 'relaxed' ? roadReport.busyRanges.length > 0
    : rideMode === 'balanced' && roadReport.busyKm > 2.000001);
  for (const step of maneuvers) {
    for (const name of step.streetNames ?? []) {
      assert.doesNotMatch(name, /\b(?:express[ -]?(?:way|highway)|motorway|freeway|NE[ -]*\d+[a-z]?)\b/i);
    }
  }
  assert(elevationProfile?.length > 1 && elevationProfile.every(Number.isFinite), 'Elevation is missing.');
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`${label} · ${(summary.distanceMiles * 1.609344).toFixed(2)} km · ${maneuvers.length} directions · ${elevationProfile.length} elevation samples · ${seconds}s response`);
}

async function check() {
  const homepage = await request('/');
  const html = await homepage.text();
  assert.match(html, /Find my route/, 'The home page should contain the planner.');
  const mumbai = html.includes('Mumbai metro');
  await request('/planner.css');
  console.log(`Checking ${origin.origin}`);
  if (!mumbai) {
    assert(!flags.includes('--metro'), 'The metro test requires the Mumbai build.');
    await checkRoute('Ferry Building to Fort Mason', { lat: 37.79548, lon: -122.39369 }, { lat: 37.80588, lon: -122.43044 });
    return;
  }
  await checkRoute('Gateway of India to CSMT', { lat: 18.92213, lon: 72.83303 }, { lat: 18.93989, lon: 72.83545 });
  if (flags.includes('--metro')) {
    for (const mode of ['relaxed', 'balanced', 'direct']) {
      await checkRoute('Thane to Nalasopara · ' + mode, { lat: 19.18549, lon: 72.97627 }, { lat: 19.42075, lon: 72.81922 }, true, mode);
      await checkRoute('Kalyan to Badlapur · ' + mode, { lat: 19.23522, lon: 73.13449 }, { lat: 19.16665, lon: 73.24 }, false, mode);
      await checkRoute('Vashi to Panvel · ' + mode, { lat: 19.06425, lon: 72.99812 }, { lat: 18.99074, lon: 73.12322 }, false, mode);
    }
  }
}

const deadline = Date.now() + (flags.includes('--wait') ? 20 * 60_000 : 0);
while (true) {
  try {
    await check();
    break;
  } catch (error) {
    console.error(error.cause?.message ?? error.message);
    if (Date.now() >= deadline) {
      process.exitCode = 1;
      break;
    }
    await delay(20_000);
  }
}

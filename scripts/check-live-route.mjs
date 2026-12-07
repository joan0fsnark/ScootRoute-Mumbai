import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import polyline from '@mapbox/polyline';

const [, , site, mode] = process.argv;
assert(site && (mode === undefined || mode === '--wait'),
  'Usage: node scripts/check-live-route.mjs <site-origin> [--wait]');
const origin = new URL(site);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
assert(origin.protocol === 'https:' || (origin.protocol === 'http:' && local),
  'Use HTTPS for a public site.');
assert.equal(origin.href, `${origin.origin}/`, 'Supply only the site origin.');

async function request(path, options) {
  const response = await fetch(new URL(path, origin), {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
    ...options,
  });
  assert(response.ok, `${path} returned HTTP ${response.status}`);
  return response;
}

async function check() {
  const homepage = await request('/');
  const html = await homepage.text();
  assert.match(html, /Find my route/, 'The home page should contain the planner.');
  const mumbai = html.replaceAll('<!-- -->', '').includes('Explore Mumbai example');
  await request('/planner.css');
  const routeResponse = await request('/api/routes/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      // Public landmarks used in the planner's example.
      origin: mumbai ? { lat: 18.92213, lon: 72.83303 } : { lat: 37.79548, lon: -122.39369 },
      destination: mumbai ? { lat: 18.93989, lon: 72.83545 } : { lat: 37.80588, lon: -122.43044 },
      maxSpeedMph: 30,
      avoidHills: true,
      avoidHighways: true,
    }),
  });
  const { summary, shape, maneuvers, elevationProfile } = await routeResponse.json();
  assert(Number.isFinite(summary?.distanceMiles) && summary.distanceMiles > 0);
  assert(Number.isFinite(summary?.durationSeconds) && summary.durationSeconds > 0);
  assert(typeof shape === 'string' && polyline.decode(shape, 6).length > 1, 'Route geometry is missing.');
  assert(maneuvers?.length > 0 && maneuvers.every(step => step.instruction?.trim()), 'Directions are missing.');
  assert(elevationProfile?.length > 1 && elevationProfile.every(Number.isFinite), 'Elevation is missing.');
  console.log(`Verified ${origin.origin} · ${summary.distanceMiles.toFixed(2)} mi · ${maneuvers.length} directions · ${elevationProfile.length} elevation samples`);
}

const deadline = Date.now() + (mode === '--wait' ? 20 * 60_000 : 0);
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

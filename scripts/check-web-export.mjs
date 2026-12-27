import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8').replaceAll('<!-- -->', '');
assert.match(html, /Find my route/);
assert.match(html, /<button[^>]*aria-expanded="true"[^>]*aria-label="Collapse ride planner"[^>]*aria-controls="sr-planner-form"[^>]*><span[^>]*>×<\/span>/);
assert.match(html, /Center map on my location/);
assert.match(html, /Remember my decision/);
assert.match(html, /aria-label="Dismiss map hint"/);
assert.match(html, /Swap start and destination/);
assert.match(html, /src="\/scootroute-wordmark\.png"/);
assert.ok(readFileSync(new URL('../dist/scootroute-wordmark.png', import.meta.url)).length);
const isMumbai = process.env.EXPO_PUBLIC_SCOOTROUTE_DEMO === 'mumbai';
if (isMumbai) {
  assert.doesNotMatch(html, /Explore Mumbai example/);
} else {
  assert.match(html, /Explore SF example/);
}
for (const endpoint of [0, 1]) {
  const input = html.match(new RegExp(`<input[^>]*id="sr-address-input-${endpoint}"[^>]*>`))?.[0];
  assert.ok(input, 'The planner should render both address fields.');
  assert.doesNotMatch(input, /\bvalue="[^"]+"/, 'Address fields should start empty.');
}
assert.doesNotMatch(html, /Remove (start|destination) pin/, 'The map should start without endpoint pins.');
assert.match(html, /Freeways excluded in every mode/);
for (const label of ['Relaxed', 'Balanced', 'Direct', '50cc', '125cc', '150cc+', 'Custom']) assert.ok(html.includes(label));
assert.doesNotMatch(html, /<option[^>]*value="(?:35|40|45|50)"/);
for (const speed of [20, 25, 30]) {
  const label = isMumbai ? `${Math.round(speed * 1.609344)} km/h` : `${speed} mph`;
  assert.match(html, new RegExp(`<option[^>]*value="${speed}"[^>]*>${label}</option>`));
}
assert.match(html, /href="\/planner\.css"/);
assert.match(readFileSync(new URL('../dist/planner.css', import.meta.url), 'utf8'), /\.sr-workspace/);
if (process.env.EXPO_PUBLIC_ROUTING_API_ORIGIN === 'same-origin') {
  const entry = html.match(/src="(\/_expo\/static\/js\/web\/entry-[^"]+\.js)"/)?.[1];
  assert.ok(entry, 'The planner should load a browser bundle.');
  const bundle = readFileSync(new URL(`../dist${entry}`, import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /http:\/\/localhost:3000/,
    'The combined deployment must send route requests to its own origin.');
}
console.log('Static export contains the ScootRoute planner, empty endpoints, and stylesheet.');

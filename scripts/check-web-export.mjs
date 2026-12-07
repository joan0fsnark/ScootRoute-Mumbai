import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8').replaceAll('<!-- -->', '');
assert.match(html, /Find my route/);
assert.match(html, /Sample route/);
const isMumbai = process.env.EXPO_PUBLIC_SCOOTROUTE_DEMO === 'mumbai';
assert.ok(html.includes(isMumbai ? 'Gateway of India' : 'Ferry Building'));
for (const speed of [20, 25, 30, 35, 40, 45, 50]) {
  const label = isMumbai ? `${Math.round(speed * 1.609344)} km/h` : `${speed} mph`;
  assert.match(html, new RegExp(`<option[^>]*value="${speed}"[^>]*>${label}</option>`));
}
assert.match(html, /href="\/planner\.css"/);
assert.match(readFileSync(new URL('../dist/planner.css', import.meta.url), 'utf8'), /\.sr-workspace/);
if (process.env.EXPO_PUBLIC_ROUTING_API_ORIGIN === 'same-origin') {
  const entry = html.match(/src="(\/_expo\/static\/js\/web\/entry-[^"]+\.js)"/)?.[1];
  assert.ok(entry, 'The planner should load a browser bundle.');
  const bundle = readFileSync(new URL(`../dist${entry}`, import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /http:\/\/localhost:3000['"].{0,40}\/api\/routes/,
    'The combined deployment must send route requests to its own origin.');
}
console.log('Static export contains the ScootRoute planner, sample, and stylesheet.');

const { readFileSync } = require('node:fs');

const base = process.env.SCOOTROUTE_TILE_BASE_URL;
try {
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !url.pathname.split('/').some(Boolean)) {
    throw new Error();
  }
} catch {
  console.error('Set SCOOTROUTE_TILE_BASE_URL to an HTTPS URL with a versioned graph path.');
  process.exit(1);
}

const config = JSON.parse(readFileSync(process.argv[2], 'utf8'));
// Valhalla needs a writable directory for downloaded tiles on this build.
config.mjolnir.tile_dir = '/tmp/scootroute-tiles';
config.mjolnir.tile_extract = '';
config.mjolnir.tile_url = `${base.replace(/\/+$/, '')}/{tilePath}`;
config.mjolnir.tile_url_gz = false;
config.mjolnir.shortcut_caching = false;
// Loki's startup connectivity map only sees the tiles already on disk.
// With a cold remote cache, let the routing algorithm check connectivity.
config.loki.use_connectivity = false;
process.stdout.write(JSON.stringify(config));

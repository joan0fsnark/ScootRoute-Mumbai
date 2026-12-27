# ScootRoute

ScootRoute is an Expo app for planning scooter trips. The Express API asks Valhalla for routes, maneuvers, and elevation data.

The product target is a scooter navigation experience comparable to Google Maps and Waze, with routes tailored to rider speed, hills, and highway access. The India contest build supports address and place search across India and live route planning in Mumbai metro.

## Try the Mumbai demo

[Open ScootRoute](https://scootroute-mumbai.onrender.com/) · [Codex evidence pack](CODEX-EVIDENCE.md) · [Contributor instructions](AGENTS.md) · [Tests](tests/routing.test.mjs)

The first visit may take a minute while the server starts. You can try the planner from anywhere without sharing your location.

1. Choose **Gateway of India** as the start and **CSMT** as the destination in Mumbai.
2. Select a scooter speed and choose **Find my route**.
3. Check the route on the map, review the elevation profile and open **Directions**.

This is a planning demo. On December 27, the hosted Gateway of India → CSMT example returned a 2.81 km route with 13 directions and 95 elevation samples. The same smoke test confirmed that Thane → Nalasopara can still include NH48/Eastern Express Highway with highway avoidance enabled. Verify road access independently before riding.

## Rider testing

I tried to recruit test users, including riders in India who could flag local routing and place-name issues in the Mumbai demo. My recruitment posts kept getting removed, which limited how many riders I could reach. I still ran a few live user tests. Watching people try the planner and hearing their feedback firsthand was helpful.

## The biggest challenge: making “no highways” literal

For someone on a low-powered scooter, a short highway segment can be the difference between a usable route and one they can’t safely ride. I want **No highways** to be a hard rule. If ScootRoute can’t find a route that meets it, the app should explain that and withhold directions.

This is still in progress. The hosted demo’s Thane → Nalasopara regression showed why this is hard. Valhalla can report no highway on a leg that still includes an expressway classified as a trunk road. I’ve been checking the mapped edges of each candidate route, testing detours, and adding explicit refusals for cases where the search can’t verify a highway-free route.

## What contest funding would unlock

Free-tier hosting has been a major constraint. ScootRoute can search for places across India, but the hosted demo only has routing data for the Mumbai metro area. Keeping the routing graph small makes it possible to run the demo within the free tier’s resource limits. The service can also take time to wake up after inactivity.

Contest funding would let me continue development by paying for hosting that can handle larger routing datasets, building and testing the features on the roadmap, and covering developer account fees for publishing on Apple’s App Store and Google Play. My long-term goal is to expand coverage beyond Mumbai while keeping basic routing available in a usable free tier.

## After the core routing works as intended

- **Optional incidental highways.** Keep strict highway avoidance as the default. Riders who opt in can see a route that minimizes time on highways and previews exactly where those segments are.
- **Route alternatives.** Compare options by time, hills, and exposure to faster roads before choosing.
- **Live navigation.** Add GPS-triggered spoken turns and rerouting when a rider goes off course.
- **Traffic-aware ETAs and incident reporting.** Use available traffic and incident data to help riders plan around disruptions.
- **Broader coverage and mobile releases.** Expand beyond Mumbai and bring the app to iOS and Android while keeping basic routing available in a usable free tier.

## Scooter profiles and ride styles in the source build

Select **50cc**, **125cc**, **150cc+** or **Custom**, then adjust the speed for your scooter. The 50cc preset caps the routing speed at 30 mph (48 km/h). These presets are planning assumptions, not legal classifications.

| Style | How the planner handles busier streets |
| --- | --- |
| Relaxed | Looks for quiet streets and asks before including any flagged stretch. |
| Balanced (default) | Allows 2 km of flagged roads in total and asks before including more. |
| Direct | Accepts busier streets without a separate prompt. |

Amber segments indicate mapped primary roads, numbered or named highways, or roads with a posted limit more than 10 km/h above the scooter’s chosen speed. This estimates road conditions from map data. Traffic and many speed limits are unavailable. When a route exceeds the comfort setting, you can inspect the map, distance and time before choosing **Use this route** or **Keep my preferences**. Only accepting enables directions for that preview.

Every profile uses scooter routing. The server checks the entire candidate with Valhalla’s exact edge walk and rejects mapped motorways, trunk roads, ramps and recognized freeway or expressway names. Even Direct cannot override these checks. The search tries up to four detours. A refusal means no verified option was found within that search. Always check posted restrictions and local conditions.

The hosted demo still uses the earlier **Avoid highways** control. The ride styles and stricter route checks described above are available in the source build and have local test evidence. Run `npm --prefix backend ci`, `npm --prefix backend run build` and `npm --prefix backend test` to verify the backend. The Mumbai smoke check below also exercises detours and explicit refusals on the bundled graph.

## Repository layout

- `app/`, `components/`, and `services/` contain the mobile app. Run Expo and mobile dependency commands from the repository root.
- `backend/` contains the routing API, the local Valhalla setup, and the Docker Compose configuration for HTTPS deployment.

Each project has its own package manifest and lockfile so it can build independently.

## Run locally

Start Valhalla and the API from the repository root:

```bash
docker compose -f backend/docker-compose.yml up -d
npm --prefix backend ci
npm --prefix backend run dev
```

On first startup, Valhalla builds its Northern California routing data. If you already have a Valhalla data directory, set `VALHALLA_DATA_DIR` to its absolute path before starting Compose to reuse it.

In a separate terminal, start the app:

```bash
npm ci
npm start
```

The app defaults to the local API on a simulator or emulator. For a physical phone, start Expo with `EXPO_PUBLIC_ROUTING_API_ORIGIN` set to the Mac's LAN address and port 3000, or use the deployed HTTPS API origin.

## Browser planner

Use Node.js 22.18 or later. From the repository root:

```bash
npm ci
npm run web
```

Open **Explore SF example** for an illustrative waterfront ride with elevation and directions. For a live route, follow the backend setup above and choose a suggested place, enter latitude and longitude, or click the map to place a pin. Click an existing pin to clear its endpoint. A map click fills the start first, then sets or moves the destination. The form’s **Use my location** sets the start, and the map’s location control recenters the view. Both require browser permission and a secure context such as HTTPS or localhost. The default routing data covers Northern California. The basemap needs internet access.

Type a street address, landmark, neighbourhood, or PIN code into either endpoint field. Address suggestions come from Photon and OpenStreetMap. The API forwards the search text to Photon and keeps no address search history. Use `SCOOTROUTE_PHOTON_URL` to point the API at another Photon instance. The Mumbai edition filters suggestions to India without restricting them to Mumbai. Valhalla still needs a routing graph covering both selected points.

### Verify and package the web release

```bash
npm run verify:web
```

This runs the type checker, the tests, a production export, and a check of the exported page. The export is written to `dist/`. To use a deployed backend, set `EXPO_PUBLIC_ROUTING_API_ORIGIN` to its HTTPS origin **before** running the export. The value is embedded in the client bundle and must be public.

Serve the contents of `dist/` at the root of a static site or HTTP server. For a local release preview, run `python3 -m http.server 8080 --directory dist` and visit `http://localhost:8080`. The example works without the routing backend. For live calculations, verify backend `/health` and calculate a ride between the Ferry Building and Fort Mason on the deployed web build.

To serve the planner and routing API on one origin, build and run the production preview from the repository root:

```bash
EXPO_PUBLIC_ROUTING_API_ORIGIN=same-origin npm run verify:web
docker compose -f backend/docker-compose.yml up -d
npm --prefix backend run build
SCOOTROUTE_WEB_ROOT="$PWD/dist" npm --prefix backend start
```

Open `http://localhost:3000`, select **Find my route**, and check the map, directions, and elevation. For the Caddy HTTPS deployment, put the same export in `dist/` at the root of the deployment checkout before starting Compose. The API service mounts that directory and Caddy serves the planner and API through the configured hostname.

The [Codex evidence pack](CODEX-EVIDENCE.md) records the web build and the items still to verify for the challenge.

### Runnable Mac app

Unzip `ScootRoute-mac.zip` and open `ScootRoute.app`. The app bundles the web planner and serves it to its own window over loopback. It requires macOS 12 or later and supports both Apple silicon and Intel. The San Francisco example needs no routing service. Live route calculation still needs the API described above.

The local build is ad hoc signed. A downloaded copy may require a notarized distribution build to open on a judge's Mac. The browser release supports other platforms.

To build the Mac release from source, use Xcode or the Xcode command-line tools:

```bash
npm run verify:web
bash scripts/package-mac.sh
```

The archive appears at `dist-mac/ScootRoute-mac.zip`.

## Deploy the backend

Use a Linux host with Node.js 22.18 or later, Docker Compose, and a public IP. Point the new hostname at that IP and allow inbound TCP 80 and 443. On the host, run this from the checkout you want to publish:

```bash
bash scripts/deploy-web.sh scoot.pixelandwhisk.com
```

The script installs the web dependencies from the lockfile, verifies and exports the planner, builds the API with its own lockfile, and starts Caddy, Express, and Valhalla. It waits up to 20 minutes for the public HTTPS site to return a live route with directions and elevation. Valhalla keeps its routing data on a persistent volume. Preparing the Northern California graph on a fresh host can take longer than the script's wait window.

To recheck after startup, run `node scripts/check-live-route.mjs https://scoot.pixelandwhisk.com` from a checkout with dependencies installed. Before submitting the URL, open it in a browser, calculate the Ferry Building to Fort Mason ride, and check the map and directions.

### Mumbai contest demo on Render Free

The [live Mumbai planner](https://scootroute-mumbai.onrender.com/) uses the combined image with the bundled routing graph. Render can show a startup screen on the first visit after inactivity. Once the planner opens, enter **Gateway of India** as the start and **CSMT** as the destination. Select the **Bori Bunder** match if prompted, then select **Find my route**. Check that both pins and the route line appear, then open **Directions** to verify the turn-by-turn instructions.

The combined image serves the planner and API on one origin. The map starts centered on Mumbai and recenters on the rider when browser location is available. The crosshair recenters the map without setting a start pin. The planner displays kilometres, km/h, and metres. The browser and native API contract still uses miles, seconds, and metres.

Use **×** in the top-right corner of **Plan a Ride** to collapse the planner and **+** to reopen it. After calculating a route, open **Directions** and turn on **Voice directions** to read the route aloud. Mumbai offers English, Marathi, Hindi, Urdu, and Gujarati. Playback in a local language requires a matching browser or device voice.

```bash
mkdir -p "$PWD/backend/custom_files"
data="$PWD/backend/custom_files/mumbai-metro"
source_pbf="$PWD/backend/custom_files/western-zone.osm.pbf"
curl -fL https://download.geofabrik.de/asia/india/western-zone-latest.osm.pbf -o "$source_pbf"
bash scripts/prepare-mumbai-metro.sh "$source_pbf" "$data"
bash scripts/build-koyeb.sh "$data" scootroute-koyeb:mumbai
docker run --rm --memory 512000000 --memory-swap 512000000 --cpus 0.1 \
  -p 127.0.0.1:3001:3000 scootroute-koyeb:mumbai
```

Build the graph on a development computer. The script crops Geofabrik’s Western Zone OpenStreetMap extract to the same bounds the planner uses to check routing coverage. The build also packages elevation tiles and timezone data.

Check Mumbai and cross-metro routes with `node scripts/check-live-route.mjs http://localhost:3001 --metro`. The combined container listens on port **3000** and exposes **/health** for HTTP health checks. Valhalla stays on container loopback. Before submitting, run `node scripts/check-live-route.mjs https://scootroute-mumbai.onrender.com --metro` and confirm a route in the browser.

#### Fetch Mumbai routing tiles from Cloudflare R2

Create a Standard R2 bucket and connect a public HTTPS custom domain, such as `tiles.pixelandwhisk.com`. Use an R2 API token scoped to that bucket with the AWS CLI. Keep the token in your local AWS credentials. Valhalla uses anonymous reads from the public domain. The browser continues loading visible basemap images from OpenStreetMap.

From the same shell used to build the Mumbai graph, upload the uncompressed routing tiles. Keep their paths and use a new prefix for each graph build.

```bash
tiles="$(mktemp -d)"
tar -xf "$data/valhalla_tiles.tar" -C "$tiles"
aws --endpoint-url "https://<account-id>.r2.cloudflarestorage.com" \
  s3 sync "$tiles/" "s3://<bucket>/mumbai-v1/" --exclude '*' --include '*.gph'
bash scripts/build-koyeb.sh "$data" scootroute-koyeb:mumbai-r2 --remote-tiles
```

Set `SCOOTROUTE_TILE_BASE_URL=https://tiles.pixelandwhisk.com/mumbai-v1` on the service. For a local cold-start check, pass the same setting to Docker:

```bash
docker run --rm --memory 512000000 --memory-swap 512000000 --cpus 0.1 \
  -e SCOOTROUTE_TILE_BASE_URL=https://tiles.pixelandwhisk.com/mumbai-v1 \
  -p 127.0.0.1:3001:3000 scootroute-koyeb:mumbai-r2
```

Run the metro smoke check against port 3001 and look for tile downloads in the container logs. The remote image ships the Mumbai elevation data alongside Express and fetches road graph tiles from R2 as needed. The coverage check stays set to Mumbai metro during the pilot. Before expanding coverage, measure the India tile set and elevation data, then test cold routes and memory use against the hosting limits.

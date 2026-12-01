# ScootRoute

ScootRoute is an Expo app for planning scooter trips. The Express API asks Valhalla for routes, maneuvers, and elevation data.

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

## Deploy the backend

On the deployment host, point the API hostname at the host and allow inbound HTTP and HTTPS. From the repository root, set `SCOOTROUTE_HOST` to that hostname and run:

```bash
docker compose -f backend/compose.oracle.yml up -d --build
```

Caddy serves HTTPS and forwards API requests to Express. Valhalla uses persistent storage and communicates with Express over the Compose network. Verify `/health` and a real route over HTTPS before setting the app's API origin for a tester build.

### Build the combined beta image

The `koyeb` Docker target runs Express and Valhalla in one container. Pass the absolute path to an existing Valhalla data directory as a BuildKit context. The build copies the prebuilt tile archive, the elevation data, and the databases needed for routing.

```bash
docker build --platform linux/amd64 --target koyeb \
  --build-context "valhalla_data=$VALHALLA_DATA_DIR" \
  -t scootroute-koyeb:local backend
docker run --rm --memory 512000000 --memory-swap 512000000 --cpus 0.1 \
  -p 127.0.0.1:3001:3000 scootroute-koyeb:local
```

Configure the hosting service to forward HTTP to port 3000 and check `/health`. The API starts listening once Valhalla is ready. Valhalla listens inside the container on loopback.

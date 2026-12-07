# ScootRoute

- Use Node.js 22.18 or later. Install the Expo and backend projects separately using their lockfiles.
- The browser planner lives in `components/web/`, with its Expo Router entry at `app/(tabs)/index.web.tsx`. Keep the native screen in `app/(tabs)/index.tsx`.
- Keep the routing response contract in sync between `services/routing.ts` and `backend/src/routes/route.ts`. Distances are in miles, durations in seconds, and API elevation values in meters.
- Keep sample geometry, directions, and elevation labeled as illustrative. Live calculation requires the Express API and Valhalla data for the selected region.
- Run `npm run verify:web` for browser planner changes. Before shipping a live build, also calculate a real route using the intended HTTPS API and check the resulting map and directions.
- Keep endpoint credentials, rider locations, customer data, and confidential source out of fixtures, Git history, and the submission evidence.

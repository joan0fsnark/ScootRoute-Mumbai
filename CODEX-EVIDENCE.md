# ScootRoute · Codex evidence pack

## Project and timeline

ScootRoute helps low-speed scooter riders plan around hills, highways, and their scooter’s top speed. This web build brings the existing mobile routing engine to a browser. The demo opens on an illustrative Ferry Building to Fort Mason route.

The entrant had the idea and tried building it before. This submission is the first working implementation, built from scratch when the entrant began working with Codex. The August 26, 2026 commits contain the Expo starter. The first ScootRoute-specific commit in the available history is `ec3d188` on November 30, 2026, which is the earliest Git record of the rebuild. Verify the start against the workshop attendance date and the first build session before submitting.

## Web build session

Codex used a GPT-6-family model in this session. The available session metadata does not establish the exact variant or reasoning-effort setting. Earlier sessions need their own model and capability evidence.

| Stage | Work and evidence |
| --- | --- |
| Understand | Read the Expo app, browser map placeholder, API contract, and contest form. Identified the gap between a working routing MVP and a browser demo judges can open. |
| Plan | Reuse Express and Valhalla for live calculations, isolate browser UI behind the Expo web entry, and include an explicitly labeled sample that works without the routing API. |
| Build | Added browser endpoint selection, geolocation, map controls, route preferences, directions, and elevation in `components/web/` and `public/planner.css`. |
| Test | Added tests for place and coordinate inputs, Valhalla costing preferences, and sample geometry and totals. Added a smoke check for the exported planner and stylesheet. Verified the type check, all three tests, and production export. In Chrome, checked sample directions, invalid input feedback, sample reset, and map rendering. Launched the extracted Mac release and verified that the sample directions loaded in the app window. Verified the archive, local signature, and both CPU architectures. |
| Review | Checked that stale route and geolocation responses cannot overwrite newly edited endpoints, and that calculation failures and illustrative ride data are clearly labeled. |
| Document | Added browser setup and release instructions in `README.md` and contributor instructions in `AGENTS.md`. |
| Ship | Added the static web export and a universal Mac app package. Public deployment and its HTTPS smoke test remain open. |
| Automate | Added `npm run verify:web` to run TypeScript, tests, a production web export, and an export smoke check together. Added a repeatable Mac packaging script that builds both architectures, signs locally, and checks the release archive. |

Codex capabilities used here include browser inspection of the event and form, repository inspection and editing, and shell-based build and test execution.

## Live routing verification

The production web export ran on the same local origin as the Express API, backed by Valhalla 3.5.1 and the Northern California routing graph. The Ferry Building to Fort Mason route calculated at 2.883 miles and 517.546 seconds with the 30 mph scooter profile, flatter streets preferred, and highway avoidance enabled. The browser displayed the route line, seven directions, and an elevation profile derived from 156 samples. Public HTTPS verification is pending.

The India contest build packages Mumbai OpenStreetMap data from BBBike with the web planner and API in one 421 MB image. A local cold-start check capped Docker at 0.1 vCPU and 512 MB RAM with swap disabled. The Gateway of India to Chhatrapati Shivaji Maharaj Terminus ride returned 13 directions and 95 elevation samples, with peak container memory of 172 MB and no out-of-memory events. The Mumbai planner displays metric units.

The expanded graph uses a Mumbai metro crop of Geofabrik’s Western Zone OpenStreetMap extract. The local image measured 428 MB. Under a 0.1 vCPU and 512 MB RAM cap with swap disabled, the live-route check returned four rides with directions and elevation. Gateway of India to CSMT was 2.81 km, Thane to Nalasopara was 59.70 km, Kalyan to Badlapur was 15.72 km, and Vashi to Panvel was 24.59 km. Peak container memory was 76 MB during that run, with no out-of-memory events. The public Koyeb check is pending.

In the cold R2 pilot, the sampled tile matched the local graph byte for byte. Gateway of India to CSMT completed in 6.8 seconds with 13 directions and 95 elevation samples. Thane to Nalasopara returned HTTP 503 while Valhalla was still processing near the backend's 40-second deadline. The remaining two routes were not reached. The contest deployment uses the bundled graph.

The Mumbai contest build is live on [Render Free](https://scootroute-mumbai.onrender.com/) with the bundled graph. The public HTTPS metro check returned route geometry, directions, and elevation for all four rides. Response times were 1.0 seconds for Gateway of India to CSMT, 0.7 seconds for Thane to Nalasopara, 0.4 seconds for Kalyan to Badlapur, and 0.3 seconds for Vashi to Panvel. In Chrome, the Gateway of India to CSMT route showed both pins, the route line, turn-by-turn directions, and an elevation profile from 8 to 19 metres.

## December 19, 2026 · Public demo regression check (Pacific time)

Inspected the GitHub `codex/mumbai-contest` branch at `8ee4a302eb9fc2a3e9a2c370810a11c997bc6715` and exercised the actual Render HTTPS planner in a cloud Chrome browser. The service initially showed the expected cold-start page and then loaded the planner. No live rider location was supplied.

| Test route | Displayed distance | Displayed duration | Result |
| --- | ---: | ---: | --- |
| Gateway of India → CSMT | 2.8 km | 5 min | Route, 13 directions, elevation 8–19 m |
| Thane → Nalasopara | 59.7 km | 78 min | Route and directions |
| Kalyan → Badlapur | 15.7 km | 24 min | Route and directions |
| Vashi → Panvel | 24.6 km | 34 min | Route and directions |

All four requests finished without an observed 503 during this browser session, at default 48 km/h, flatter streets preferred, highways avoided. These are display-level smoke tests, not precise API latency or full route-safety verification; the R2 cold-route pilot remains a separate check.

- The map opened on Mumbai without providing location.
- The planner collapsed with the top-right × to a compact header and reopened with +.
- The voice switch displayed English, Marathi, Hindi, Urdu and Gujarati. English playback entered the Stop voice directions state; switching off hid playback controls. Actual audible output and each local-language voice on a supported device were not verified.
- Source contains the dismissible map hint, checkbox and storage preference, but the deployed version did not expose those controls. Rebuild/redeploy the updated branch and test dismissal and persistence before closing the item.
- **Routing safety blocker:** Thane to Nalasopara included the instruction “Bear left onto NH48/Eastern Express Highway” for a displayed 2.3 km segment even though Avoid highways was checked. Kalyan and Panvel routes also included roads named as state highways. Road names alone do not prove OSM road class, speed limit, or legal scooter access. Audit Valhalla edge classification and speed/access attributes, distinguish motorway/trunk/high-speed exclusions from road-name labels, and add a regression before making a safety guarantee. Do not treat successful routing as proof of scooter-safe routing.
- The remaining release checks include confirming the deployment artifact matches the current branch, running the full web verification and native-device speech check, and repeating the final live smoke test after deployment.

This session used ChatGPT with the GitHub connector for source inspection and cloud Chrome for the live browser tests. The exact model variant and reasoning setting are not established by available session metadata. No source build or unit-test suite was rerun during this check.

## Submission links and evidence still to verify

- Public GitHub repository with this code, commit history, tests, and `AGENTS.md`.
- Public link to this pack. Include any earlier workshop or MVP transcripts needed to substantiate the lifecycle work, model variants, and reasoning settings actually used.
- Public live project URL or downloadable runnable release with setup instructions.
- Actual workshop date and confirmation that the project started within its challenge window.

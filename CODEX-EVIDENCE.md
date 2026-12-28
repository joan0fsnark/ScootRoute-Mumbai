# ScootRoute · Codex evidence pack

## Start here

A route can be technically successful and still be unusable for a scooter rider. I learned that when I missed the last exit before a bridge after asking for a route that avoided highways. I remember white-knuckling it across. I built ScootRoute so a rider can ask a more useful question than “How fast can I get there?” Will this trip work on my scooter?

- [Public source and commit history](https://github.com/joan0fsnark/ScootRoute-Mumbai/commits/main/) · [AGENTS.md](AGENTS.md)
- [Live Mumbai demo](https://scootroute-mumbai.onrender.com/) · [Quick walkthrough](README.md#try-the-mumbai-demo)

| Judging criterion | Points | Evidence |
| --- | ---: | --- |
| Lifecycle Coverage and Depth | 30 | [Eight lifecycle stages](#codex-build-and-lifecycle) |
| Codex Capability Use and Fit | 25 | [Build, test, review, and release work](#codex-build-and-lifecycle) |
| Model and Reasoning-Effort Discipline | 20 | [Available model and reasoning-effort evidence](#model-and-reasoning-effort-discipline). Two project chats have verified settings. |
| Working Result and Engineering Craft | 15 | [Production smoke check](#december-27-2026--submission-day-production-check) and [local highway regression](#december-26-2026--local-highway-avoidance-regression-pacific-time) |
| Problem Worth Solving and Originality | 10 | [Project](#project), [rider testing](#rider-testing), and [the highway avoidance challenge](#the-biggest-challenge-making-no-highways-literal) |

## Try it in Mumbai

Open the demo, decline location access if you like, and allow a minute for the free server to wake up. Pick **Gateway of India** and **CSMT** in Mumbai. Select a scooter speed and choose **Find my route**. Open **Directions** and review the elevation profile.

| What to check | Hosted on December 27 | Local source check |
| --- | --- | --- |
| Gateway of India → CSMT | 2.81 km, 13 directions, 95 elevation samples | 2.81 km |
| Thane → Nalasopara with avoidance on | Still includes NH48 | Withholds directions |
| Thane → Nalasopara with avoidance off | Outside the December 27 check | Returns a route |

**Use this as a planning demo.** The hosted build can still suggest a highway with avoidance enabled. The [local regression](#december-26-2026--local-highway-avoidance-regression-pacific-time) explains how the source build handles that case and what still needs live verification.

## Challenge and submission timeline

This is a solo project entry for the GeeksforGeeks × OpenAI Build with Codex one-month challenge. I attended the workshop on November 27, 2026. The challenge page sets the deadline at one month after the workshop, so the submission deadline is December 27, 2026. The submission form gives no cutoff hour or time zone.

I explored the problem in a bootcamp nearly six years ago, using different technology. That prototype never became a working project. The project submitted here is a fresh implementation started after the workshop. Its first ScootRoute-specific commit in the public repository is [2beebf7](https://github.com/joan0fsnark/ScootRoute-Mumbai/commit/2beebf7a2a3137756c4f9447c2d7db4c387f674a) on November 30, 2026, three days after the workshop date. The public repository contains the source and commit history for this implementation.

This public copy uses a GitHub no-reply address in place of personal commit email addresses. This changed commit IDs. The original 41 commits retain their file trees, messages, timestamps and parent relationships. References below use the public IDs.

## Project

ScootRoute helps low-speed scooter riders plan around hills, highways, and their scooter’s top speed. This web build brings the existing mobile routing engine to a browser. The [Mumbai demo](https://scootroute-mumbai.onrender.com/) opens with empty endpoints. The separate San Francisco example uses illustrative geometry, directions and elevation. The August 26, 2026 commits contain the Expo starter.

## Codex build and lifecycle

I used Codex to move from a local route calculation to a public planner someone could try without installing an app. The table shows the work at each stage and the checks I used to decide what to ship.

| Stage | Work and evidence |
| --- | --- |
| Understand | Read the Expo app, browser map placeholder, API contract, and contest form. Identified the gap between a working routing MVP and a browser demo judges can open. |
| Plan | Reuse Express and Valhalla for live calculations, isolate browser UI behind the Expo web entry, and include an explicitly labeled sample that works without the routing API. |
| Build | Added browser endpoint selection, geolocation, map controls, route preferences, directions, and elevation in `components/web/` and `public/planner.css`. |
| Test | Added tests for place and coordinate inputs, Valhalla costing preferences, and sample geometry and totals. Added a smoke check for the exported planner and stylesheet. Verified TypeScript, all seven unit tests, and production export. Ran 1,000 browser and API stress checks, fixed the issues found, then passed 59 targeted Chrome checks against the repaired Mumbai build. Earlier Mac packaging and browser checks are recorded in repository history. |
| Review | Checked stale route and geolocation responses, calculation failures, and illustrative ride labeling. Stress testing exposed and helped fix malformed route handling, invalid coordinate guidance, and map controls blocked by the resizable details panel. |
| Document | Added browser setup and release instructions in `README.md` and contributor instructions in `AGENTS.md`. |
| Ship | Added the static web export and a universal Mac app package. The Mumbai planner is publicly available on Render with the bundled routing graph. Verified public HTTPS routes and browser rendering, as recorded below. |
| Automate | Added `npm run verify:web` to run TypeScript, tests, a production web export, and an export smoke check together. Added a repeatable Mac packaging script that builds both architectures, signs locally, and checks the release archive. |

Codex capabilities used here include repository inspection and editing, shell-based builds and tests, and browser testing. The repository includes the [routing tests](tests/routing.test.mjs), [contributor guidance](AGENTS.md) and [scripts](package.json).

## Model and reasoning-effort discipline

The expanded **Top chats** rows in the December 27, 2026 Usage → Analytics screenshots show these settings for two ScootRoute chats.

| Chat | Project work | Model | Reasoning effort | Speed |
| --- | --- | --- | --- | --- |
| Resume ScootRoute Work | Implementation and release work | GPT-6.2 Sol | Light | Standard |
| Draft Survey Recruitment Post | Rider outreach and demo feedback recruitment | GPT-6 Astra | Light | Standard |

These are chat-level labels. The screenshots do not break out settings by turn or show which setting was used for a particular routing investigation. The earlier “Plan Codex challenge submission” panel still reports those fields as unavailable. The examples below document how I scoped the work and chose checks appropriate to each task.

| Task | How I scoped the work | Evidence |
| --- | --- | --- |
| Planner copy and layout | Kept copy and styling edits narrow. Used the production export and targeted browser checks to verify the affected controls. | [Lifecycle evidence](#codex-build-and-lifecycle) |
| Public release verification | Used a known landmark pair as a repeatable smoke test and inspected the actual HTTPS response for directions and elevation. Followed up with the known cross-metro failure case. | [Submission-day production check](#december-27-2026--submission-day-production-check) |
| Strict highway avoidance | Investigated beyond the route summary when Valhalla reported no highway but the route included NH48. Inspected edge classifications, exercised bounded detours and refusals, and checked the same case in production. The local fix and deployed result are both recorded. | [Local highway regression](#december-26-2026--local-highway-avoidance-regression-pacific-time) |

### What I tried to recover

1. **Asked Codex twice to verify reasoning effort and token use.** The December 22 Analytics panel for “Plan Codex challenge submission” returned “Not available” for model, effort, and speed. It showed no per-message timestamps or token counts.
2. **Checked other project chats individually.** The December 27 Analytics screenshots recovered the settings for two named ScootRoute chats, listed above. The account-wide charts could not attribute usage to individual project tasks.
3. **Tried `/status` in the browser thread.** It did not return a verifiable historical reasoning-effort setting.
4. **Checked saved local Codex session records.** I matched 19 JSONL session files to the ScootRoute checkout by working directory and read the model and effort fields from turn records. This recovered the following settings. Dates are UTC. Automated approval-review entries are excluded because they do not identify the model used to build the app.

| UTC date | Recorded model | Recorded effort |
| --- | --- | --- |
| Nov 29 | `gpt-6.2-sol` | medium |
| Dec 15 | `gpt-6-luna` | medium |
| Dec 15 | `gpt-6.2-sol` | low |
| Dec 22 | `gpt-6-luna`, `gpt-6.2-astra` | medium |
| Dec 24–25 | `gpt-6.2-astra` | medium |
| Dec 27–28 | `gpt-6.3-astra` | medium |

The date table summarizes settings previously documented in this repository. The separate submission file is the place for detailed usage evidence. A recorded setting alone cannot tell me why a model was chosen. I evaluated the work by checking the result, from a targeted browser check for a layout change to examining road segments for a routing failure.

## Rider testing

I tried to recruit test users, including riders in India who could flag local routing and place-name issues in the Mumbai demo. My recruitment posts kept getting removed, which limited how many riders I could reach. I still ran a few live user tests. Watching people try the planner and hearing their feedback firsthand was helpful.

## The biggest challenge: making “no highways” literal

For someone on a low-powered scooter, a short highway segment can be the difference between a usable route and one they can’t safely ride. I want **No highways** to be a hard rule. If ScootRoute can’t find a route that meets it, the app should explain that and withhold directions.

This is still in progress. The hosted demo’s Thane → Nalasopara regression showed why this is hard. Valhalla can report no highway on a leg that still includes an expressway classified as a trunk road. I’ve been checking the mapped edges of each candidate route, testing detours, and adding explicit refusals for cases where the search can’t verify a highway-free route.

Once strict avoidance works reliably, I plan to add opt-in previews for incidental highway use, route comparisons, GPS-triggered voice prompts, rerouting and traffic-aware estimates. The [roadmap](README.md#after-the-core-routing-works-as-intended) explains how those features fit together.

## What contest funding would unlock

Free-tier hosting has been a major constraint. ScootRoute can search for places across India, but the hosted demo only has routing data for the Mumbai metro area. Keeping the routing graph small makes it possible to run the demo within the free tier’s resource limits. The service can also take time to wake up after inactivity.

Contest funding would let me continue development by paying for hosting that can handle larger routing datasets, building and testing the features on the roadmap, and covering developer account fees for publishing on Apple’s App Store and Google Play. My long-term goal is to expand coverage beyond Mumbai while keeping basic routing available in a usable free tier.

## Ride styles and freeway restrictions · local verification

I wanted flexibility on busy streets while keeping freeways off limits for a 50cc scooter. Codex inspected the Mumbai graph, compared the road classes with available posted limits, and separated hard exclusions from comfort preferences. The browser now shows flagged sections in amber. The estimates use map data and cannot establish real-time traffic or legal access.

The local Mumbai build passed 14 backend tests and eight app tests. Across 144 directed trips between four landmarks with four profiles and three modes, Relaxed offered 28 previews and returned 20 routes directly. Balanced and Direct each returned 48 routes directly. Separate metro checks withheld the Thane to Nalasopara trip in all three styles. Chrome checks covered switching profiles, declining and accepting a preview, and opening directions. The hosted demo remains on the earlier version.

## December 26, 2026 · Local highway avoidance regression (Pacific time)

Codex reproduced the NH48 issue on the bundled Mumbai graph with Valhalla 3.5.1. The leg reported `has_highway: false` while the edge data classified NH48 as trunk. SH43 appeared on primary roads. The updated server checks each candidate against road classifications and names, then requests bounded detours or withholds directions.

Local tests with avoidance enabled returned Gateway of India to CSMT (2.81 km) and rerouted Vashi to Panvel (40.25 km). Thane to Nalasopara and Kalyan to Badlapur returned an explicit refusal. Both routes calculated with avoidance disabled. All seven backend tests, eight app tests and the Mumbai production export check passed. These checks do not establish legal scooter access. The hosted image has not received this fix.

## December 27, 2026 · Submission-day production check

Render reported `mumbai-road-2bd1346` live. The public HTTPS homepage contained the route planner and dismissible map hint control. The health endpoint returned OK.

| Public API check | Result |
| --- | --- |
| Gateway of India → CSMT | HTTP 200, 2.81 km, 13 directions, 95 elevation samples |
| Thane → Nalasopara with highway avoidance enabled | HTTP 200, with a maneuver onto NH48/Eastern Express Highway |

The public demo is usable for the landmark walkthrough. The highway regression remains open in production. The stricter checks and ride styles documented above are source-build evidence only. This pass verified the deployed HTTP responses. Browser interaction, audio playback and the full metro matrix were outside this pass.

## Live routing verification

The Mumbai contest build is live on [Render Free](https://scootroute-mumbai.onrender.com/) with the bundled graph. Public HTTPS checks returned route geometry, directions, and elevation for four rides. The December 19 browser check displayed the Gateway of India to CSMT route with both pins, route line, 13 directions, and elevation from 8 to 19 metres. That check also found a route instruction onto NH48/Eastern Express Highway while “Avoid highways” was selected. Treat scooter access and highway exclusion as unresolved safety issues until Valhalla edge classification and access attributes are audited.

## December 19, 2026 · Public demo regression check (Pacific time)

Inspected the contest build corresponding to [d569101](https://github.com/joan0fsnark/ScootRoute-Mumbai/commit/d569101515012607ae5b7659c67504a0de390ba6) and exercised the actual Render HTTPS planner in a cloud Chrome browser. The service initially showed the expected cold-start page and then loaded the planner. No live rider location was supplied.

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

## Submission checklist

- [x] Solo project documented across Understand, Plan, Build, Test, Review, Document, Ship, and Automate.
- [x] Public repository has code, commit history, tests, and `AGENTS.md`.
- [x] Evidence pack is in the public repository.
- [x] Public live project URL is documented in `README.md`.
- [x] Workshop date recorded as November 27, 2026, with the one-month deadline recorded as December 27, 2026.
- [ ] Confirm the cutoff hour and time zone if organizers publish them.
- [ ] Attach or link workshop attendance evidence if the form requests it.
- [x] Record available model and effort evidence from chat analytics and local turn metadata.
- [ ] Submit the entry using the public source repository, this evidence pack, and the live demo URL. The documentation does not establish that the form has been submitted.

# CleveTour 3D — Cleveland Historical AR & Walking Guide

**CleveTour 3D** is an interactive 3D and Augmented Reality (AR) pedestrian walking tour of Cleveland, Ohio's most iconic architectural and civic landmarks. Built with **React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, D3.js, Web Audio / Web Speech / Vibration APIs, and Google Maps Platform**, it combines photorealistic 3D mapping, custom procedural Three.js landmark geometry, GPS geofencing, spatial audio, historical climate charts, arrival quizzes, and offline district pack management with ViroReact AR code export.

---

## Table of Contents

1. [Key Features](#key-features)
2. [Curated 6-Stop Cleveland Walking Trail](#curated-6-stop-cleveland-walking-trail)
3. [Tech Stack & Web APIs](#tech-stack--web-apis)
4. [Project Structure](#project-structure)
5. [Getting Started](#getting-started)
6. [Environment Variables](#environment-variables)
7. [Available Scripts & Testing](#available-scripts--testing)
8. [Offline & Fallback Resilience](#offline--fallback-resilience)

---

## Key Features

### 1. Dual-Engine 3D & AR Viewport (`Cleveland3DViewport`)
- **Three.js Procedural 3D Architectural Skyline**: Custom multi-part 3D architectural models for all 6 landmarks (Berea sandstone textures, PBR materials, Clay and Wireframe modes, skyline context trees, and walking corridor trail) with per-model visibility toggles (`Show All`, `Hide All`, individual stops) and synchronized **No Modals** clearing.
- **Google Maps Photorealistic 3D Tiles (`<Map3D>`)**: Hybrid and Satellite 3D Earth views with smooth camera fly-to presets, 360° orbit fly-around, altitude-anchored 3D historical markers, and 3D breadcrumb polylines (guarded with WebGL2 detection and automatic fallback to the Three.js engine).
- **AR Next-Landmark Breadcrumbs & Waypoint Indicator**: Projects 3D directional chevrons, a destination beacon, and a viewport **AR Waypoint** card (`Focus Path` / `Go Stop →`) toward the next walking landmark along the itinerary, clamping cleanly to viewport edges with turn-direction arrows when off-screen or behind the camera.
- **Spatial AR Lens Overlay & `.ar-lens-controls`**:
  - Toggle projected 3D historical fact nodes anchored in screen space, filterable by **Historical Era slider (`1890–2026`)** and **Fact Category** (`Architecture`, `Engineering`, `Civic History`, `Cultural Milestone`), with dismissible fact detail cards (`Close` button / `Escape`).
  - **AR Camera Feed**: Live `getUserMedia` WebRTC camera passthrough behind the 3D AR scene.
  - **Favorite (`Heart`) Toggle**: Toggle the active landmark in the global favorites list (`localStorage`-persisted and synced across all cards, headers, and the Passport).
  - **Flashlight Toggle**: Activates an evening-tour low-light enhancement layer combining a Three.js camera-aimed `SpotLight`, canvas/video brightness & exposure boost, a pointer-tracked spotlight vignette overlay, and progressive hardware camera torch constraints where supported.
  - **Magnifier Lens**: Enables a draggable, arrow-key-movable circular `2.0x / 2.5x / 3.5x` optical loupe over the AR scene that samples zoomed-in 3D geometry and live camera pixels alongside the active architectural spec.
  - **Clean Mode**: Hides all HUD overlays, drawers, compasses, and docks for an unobstructed 3D/AR view (with compact corner `Exit Clean Mode (C)` and `Restore Models` buttons).
  - **Share AR View**: Captures the live 3D canvas (compositing the live camera feed when active) and opens an instant share modal pre-filled with landmark metadata, sightline heading, GPS coordinates, social share links, clipboard copy, PNG snapshot download, and a jump-to-Postcard Studio button.
  - **Share Live Location**: Generates a temporary, expiring share link (`?liveLocation=1&landmark=<id>&lat=...&lng=...&expiresAt=...&token=...`) with selectable `15 min`, `30 min`, or `60 min` lifetimes, clipboard copy, and token regeneration. Recipients opening a valid link jump straight to that landmark and live trail position (expired links display a clear expiration notice).
  - **Reset**: Recalibrates gyroscope AR sightline tracking and resets both the Three.js and Google Maps 3D cameras back to the selected landmark's default view coordinates.
- **Keyboard Shortcuts**: Press **`H`** to collapse/expand the bottom control dock, **`C`** to toggle Clean Mode, and **`Escape`** to dismiss active modals, drawers, or Clean Mode.
- **Transparent 3D Next-Landmark Compass & Gyroscope Overlay**: Top-right 3D compass needle and lower-left gimbal driven by the `DeviceOrientationEvent` API (with manual yaw calibration slider) to guide walkers toward the next stop along the route.

### 2. Responsive Header, Walk Telemetry Modal & UI Modal Toggles (`App.tsx` + `UiModalTogglesMenu`)
- **Responsive Multi-Viewport Layout**: Single-row sticky top header across desktop, tablet, and `390px` mobile viewports, paired with a compact mobile bottom navigation bar and responsive stacked detail cards.
- **Walk Telemetry Modal**: Houses the pedestrian walk simulator, trail scrubber, live GPS sync, offline mode switch, tactile haptics telemetry, district ambient soundscape controls, and Google Places grounding strip in a dismissible modal toggled from the top bar (`Walk Telemetry`) or the UI Modals menu.
- **UI Modals Hamburger Menu (`UiModalTogglesMenu`)**: Centralized drawer with live open-modal badge counts and working switches for every interactive modal (**Walk Telemetry**, **Historical Quiz**, **Share AR View**, **Live Location Share**, **Historical Fact Card**, **3D Model Visibility Drawer**) and AR/HUD overlay (**AR Fact Pins**, **Next-Stop AR Waypoints**, **3D Gyroscope Compass**, **AR Magnifier Lens**, **Clean Viewport Mode**), plus **Close Modals** and **No Modals** actions.
- **No Modals / Restore All Toggle**: One-click button in the header and hamburger menu that closes every open modal, disables HUD overlays (entering Clean Mode), and clears all 3D architectural models, walking trails, and skyline trees away; clicking **Restore All** (or **Restore Models** in Clean Mode) restores the models and overlays.

### 3. Live Google Maps Pedestrian Guide & Offline Maps (`ClevelandWalkingMap` + `OfflineDistrictSnapshot`)
- **Pedestrian Routes & Places (New)**: Computes live walking legs and full 6-stop trail telemetry via Google Routes API, hydrates landmark photos, ratings, editorial summaries, and reviews via Places API (New), and lets users search nearby cafes, restaurants, museums, and RTA transit stations.
- **360° Street-Level Vista Split View**: Interactive azimuth/tilt panning view paired with deep links into Google Street View.
- **Google Earth 3D & Offline Topographic Vector Trail**: Dedicated 3D corridor map and a full Lake Erie / Cuyahoga River SVG vector fallback with 180m geofence rings when offline or unkeyed.
- **Static Offline District Map Snapshot (`OfflineDistrictSnapshot`)**: Rendered automatically in the **Walking Guide** section whenever **Offline Mode** is toggled on. Builds a simplified, static SVG snapshot from stored `z16` Web Mercator tile data (`z16/x/y`) for the active landmark's district (`Downtown & Public Square`, `North Coast Harbor`, or `Ohio City & Bridges`), displaying tile grid keys, streets/bridges, Lake Erie and Cuyahoga River water features, district stops, walker GPS pin, 250 m scale bar, stored tile manifest, and one-click district pack caching.

### 4. Pedestrian Telemetry, Geofencing & Haptics (`App.tsx` + `tourLogic.ts`)
- **Interactive Walk Simulator & Live GPS Sync**: Scrub continuously along the 6-stop corridor (`interpolateTrailPosition`) or sync real browser geolocation (`navigator.geolocation`).
- **Incoming Live Location Links**: Parses incoming `?liveLocation=1` query parameters (`parseTemporaryLiveLocationShareParams`) on load to automatically focus the shared landmark, place the walker at the shared coordinates, and show a dismissible active or expired link banner.
- **180m Geofence Push Notifications**: Triggers arrival alerts as the walker approaches each landmark (`evaluateProximityGeofences`), logging discoveries in the Geofence Push Notification Log.
- **Web Vibration API Tactile Haptics**: Fires distinct vibration patterns for landmark arrival, badge unlocks, and proximity alerts, accompanied by a live telemetry indicator strip.

### 5. Spatial Audio Guide, Speech Visualizer & District Soundscape
- **Web Speech API Narration (`SpeechAudioVisualizer`)**: Reads landmark histories and individual AR facts aloud at `0.9x`, `1.0x`, or `1.2x` pace with pause/resume, live word-level transcript highlighting, a real-time phonetic canvas visualizer, and Web Audio HRTF 3D spatial panning relative to user GPS vs. landmark GPS.
- **Dynamic District Ambient Soundscape (`DistrictAmbientSoundscape`)**: Procedural Web Audio API soundscapes that adapt dynamically to the active landmark's district (`City`, `Harbor`, `Industrial`).

### 6. Landmark Spotlight: 3-Day Weather Forecast, Climate Chart, Arrival Quiz & Highlight Reel
- **3-Day Landmark Weather Forecast (`LandmarkWeatherForecast`)**: Integrated into the Landmark Details Spotlight, displaying a 3-day high/low temperature (`°F / °C` unit switcher), precipitation probability, wind speed, and WMO condition outlook tailored to each landmark's exact coordinates and Cleveland micro-climate (Lake Erie shoreline vs. Downtown heat-island core vs. Cuyahoga Valley).
- **D3 Historical Climate & Best-Time Chart (`ClevelandClimateChart`)**: D3.js hourly temperature, comfort, and crowd curve highlighting the optimal times of day to visit each Cleveland landmark.
- **3-Question Historical Arrival Quiz (`LandmarkQuizModal`)**: Interactive arrival quiz awarding bonus progress (`+30%` max per landmark) toward district Passport Badges.
- **30-Second Highlight Reel (`LandmarkHighlightReel`)**: Animated canvas-rendered 30-second landmark spotlight reel with historical milestones, architectural framing, and play/pause/scrub controls.
- **Live Cleveland Weather Widget (`ClevelandWeatherWidget`)**: Fetches live Open-Meteo conditions and a 4-hour walking forecast with tailored pedestrian advisories.

### 7. Offline District Packs, ViroReact AR Export & Explorer Passport
- **Offline District Manager (`OfflineDistrictManager`)**: Download/remove offline district bundles (`Downtown Core`, `Lakefront Harbor`, `Cuyahoga & Ohio City`) with MB coverage tracking and a live **ViroReact JSX (`ViroARSceneNavigator` / `ViroNode`)** code generator for React Native mobile AR export.
- **Tourist Profile, Badges & Postcard Studio (`TouristProfileAndShare`)**: Persistent explorer profile, district digital achievement stickers, custom field notes, favorites management, and a community discovery postcard feed.

---

## Curated 6-Stop Cleveland Walking Trail

| Stop | Landmark | Year | District | Coordinates |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Terminal Tower** | 1930 | Public Square & Civic Core | `41.4984°N, 81.6937°W` |
| **02** | **The Arcade Cleveland** | 1890 | Historic Euclid Corridor | `41.4998°N, 81.6902°W` |
| **03** | **Rock & Roll Hall of Fame** | 1995 | North Coast Harbor & Lakefront | `41.5085°N, 81.6954°W` |
| **04** | **Harbor Pierhead & Lakefront** | 1911 | Lake Erie Breakwall & Script Vista | `41.5052°N, 81.7012°W` |
| **05** | **Guardians of Traffic** | 1932 | Cuyahoga Valley & Hope Bridge | `41.4888°N, 81.6958°W` |
| **06** | **West Side Market** | 1912 | Ohio City Market District | `41.4847°N, 81.7031°W` |

---

## Tech Stack & Web APIs

- **Frontend Framework**: React 19, TypeScript, Vite 8
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React icons, Motion
- **3D & Visualization**: `three` (with `OrbitControls` & `RoomEnvironment`), `d3`
- **Mapping**: `@vis.gl/react-google-maps` (`Map`, `Map3D`, `AdvancedMarker`, `Marker3D`, `Polyline3D`, Places API New, Routes API)
- **Browser APIs**:
  - `WebGL` / `WebGL2`
  - `Web Audio API` (HRTF `PannerNode` & procedural district soundscapes)
  - `Web Speech API` (`speechSynthesis` with word boundary tracking)
  - `Web Vibration API` (`navigator.vibrate`)
  - `MediaDevices.getUserMedia` (AR camera passthrough)
  - `DeviceOrientationEvent` (3D gyroscope compass alignment)
  - `Geolocation API` & `localStorage` persistence

---

## Project Structure

```text
.
├── index.html                          # HTML entry point & synced metadata
├── metadata.json                       # Applet metadata & requested browser permissions
├── package.json                        # Dependencies and npm scripts
├── tsconfig.json                       # TypeScript configuration
├── vite.config.ts                      # Vite build and dev server config
├── .env.example                        # Environment variable template
└── src
    ├── main.tsx                        # React root mount & Maps quota/billing error listeners
    ├── App.tsx                         # Global state, responsive layout, Walk Telemetry modal, No Modals toggle, localStorage
    ├── index.css                       # Global Tailwind CSS v4 import & base styles
    ├── assets/images/                  # Local landmark & texture imagery
    ├── data
    │   └── clevelandLandmarks.ts       # 6 landmarks, 13 AR nodes, offline packs, badges, quizzes
    ├── utils
    │   ├── tourLogic.ts                # Geodesic math, geofences, badges, weather, 3-day outlook, AR breadcrumbs, Web Mercator z16 snapshots, modal & model visibility helpers
    │   └── tourLogic.test.ts           # Unit test suite (Node test runner via tsx)
    └── components
        ├── Cleveland3DViewport.tsx     # Three.js + Google Map3D viewport, AR breadcrumbs, .ar-lens-controls, AR & live-location modals
        ├── ClevelandWalkingMap.tsx     # Google Maps 2D/3D, Places, Routes, 360° Vista, Offline Vector Map
        ├── ClevelandClimateChart.tsx   # D3 historical climate & best-time-to-visit visualization
        ├── ClevelandWeatherWidget.tsx  # Live Open-Meteo Cleveland weather & walking advisory
        ├── DistrictAmbientSoundscape.tsx # Dynamic Web Audio district soundscape generator
        ├── LandmarkHighlightReel.tsx   # 30-second animated canvas landmark highlight reel
        ├── LandmarkQuizModal.tsx       # 3-question arrival quiz awarding badge progress
        ├── LandmarkWeatherForecast.tsx # 3-day landmark-specific high/low weather outlook in Landmark Details Spotlight
        ├── OfflineDistrictManager.tsx  # Offline district pack downloader & ViroReact JSX exporter
        ├── OfflineDistrictSnapshot.tsx # Static stored-tile z16 district map snapshot for Walking Guide Offline Mode
        ├── SpeechAudioVisualizer.tsx   # Phonetic audio visualizer & HRTF 3D spatial speech audio
        ├── TouristProfileAndShare.tsx  # Passport badges, favorites, field notes & Postcard Studio
        └── UiModalTogglesMenu.tsx      # Hamburger menu registry for UI modals, AR overlays, Close Modals & No Modals
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ (with `npm` or `bun`)

### Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional for offline-first mode)
cp .env.example .env

# 3. Start the Vite development server on port 3000
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Environment Variables

See `.env.example` for all supported variables:

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Enables live Google Maps 2D, Photorealistic 3D Tiles (`<Map3D>`), Places API (New), and pedestrian Routes API. |
| `GOOGLE_MAPS_PLATFORM_KEY` | Optional | Alternative server/platform key fallback checked at build/runtime. |
| `GEMINI_API_KEY` | Optional | Reserved for server-side Gemini API integrations. |
| `APP_URL` | Optional | Hosted deployment URL for self-referential links. |

> **Note:** If no Google Maps API key is configured, CleveTour 3D automatically operates in **Offline-First Mode**, rendering the interactive Three.js 3D architectural skyline, offline topographic vector trail, 360° street vista simulator, climate charts, audio narration, and arrival quizzes without errors.

---

## Available Scripts & Testing

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on port `3000` (`--host=0.0.0.0`) |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Previews the production `dist/` build locally |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist/` and temporary build artifacts |
| `npx tsx --test src/utils/tourLogic.test.ts` | Executes the 35-test unit suite covering geospatial math, geofences, badges, weather forecasts, 3D compass alignment, AR breadcrumbs, quizzes, live-location links, UI modal/model visibility helpers, and offline `z16` district snapshots |

---

## Offline & Fallback Resilience

- **Safe Google Maps API Initialization**: `<APIProvider>` initializes cleanly when a valid Maps API key is configured, monitors SDK auth/loading status (`gm_authFailure` & `APILoadingStatus`), and serializes initial Places/Routes lookups with fallback caching to avoid rate-limit bursts or uncaught cross-origin `Script error.` failures.
- **WebGL2 & ErrorBoundary Guards**: Both 3D map layers (`Cleveland3DViewport` and `ClevelandWalkingMap`) probe for WebGL2 support and wrap `<Map3D>` / `<GoogleMap>` in React Error Boundaries that gracefully fall back to the Three.js architectural mesh or offline vector trail if hardware acceleration or quota limits fail.
- **Persistent Tourist State**: Favorites, visited landmarks, field notes, offline district downloads, quiz scores, haptic settings, and shared discovery postcards persist automatically in `localStorage`.

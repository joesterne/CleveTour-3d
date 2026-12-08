import {
  ARHistoricalFact,
  LandmarkBlueprint,
  LandmarkQuizQuestion,
  OfflineDistrictPack,
  PassportBadgeDefinition,
} from '../data/clevelandLandmarks';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface ProximityNotification {
  id: string;
  landmarkId: string;
  landmarkTitle: string;
  distanceMeters: number;
  headlineFact: ARHistoricalFact;
  triggeredAtIso: string;
}

/**
 * Calculates great-circle distance in meters between two WGS84 coordinates using Haversine formula.
 */
export function calculateHaversineDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000; // Earth mean radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(R * c);
}

/**
 * Calculates initial compass bearing (0-359 degrees) and 8-point cardinal label from origin to destination.
 */
export function calculateCompassBearing(
  origin: GeoPoint,
  destination: GeoPoint
): { degrees: number; cardinal: string } {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(origin.lat);
  const lat2 = toRad(destination.lat);
  const dLng = toRad(destination.lng - origin.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const rawDeg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const degrees = Math.round(rawDeg) % 360;

  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(degrees / 45) % 8;
  return { degrees, cardinal: dirs[idx] };
}

/**
 * Estimates pedestrian walking duration in minutes given distance in meters and elevation delta.
 * Uses Naismith's rule (~80m/min flat + 1 min per 10m climb).
 */
export function estimateWalkingMinutes(
  distanceMeters: number,
  elevationGainMeters = 0
): number {
  if (distanceMeters <= 0) return 0;
  const flatMinutes = distanceMeters / 78;
  const climbMinutes = Math.max(0, elevationGainMeters) / 10;
  return Math.max(1, Math.round(flatMinutes + climbMinutes));
}

/**
 * Evaluates user coordinates against all Cleveland landmarks and returns newly triggered
 * proximity push notifications for landmarks within `geofenceRadiusMeters` (default 180m)
 * that haven't been notified yet in the current session.
 */
export function evaluateProximityGeofences(
  userPosition: GeoPoint,
  landmarks: LandmarkBlueprint[],
  alreadyNotifiedIds: string[],
  geofenceRadiusMeters = 180,
  nowIso = new Date().toISOString()
): ProximityNotification[] {
  const notifiedSet = new Set(alreadyNotifiedIds);
  const alerts: ProximityNotification[] = [];

  for (const lm of landmarks) {
    if (notifiedSet.has(lm.id)) continue;
    const dist = calculateHaversineDistanceMeters(userPosition, lm.tourAnchor);
    if (dist <= geofenceRadiusMeters && lm.arFacts.length > 0) {
      alerts.push({
        id: `notif-${lm.id}-${dist}`,
        landmarkId: lm.id,
        landmarkTitle: lm.shortTitle,
        distanceMeters: dist,
        headlineFact: lm.arFacts[0],
        triggeredAtIso: nowIso,
      });
    }
  }

  return alerts.sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * Interpolates a walker's position along the ordered landmark trail for the foot-traffic simulator.
 * `progress` ranges from 0 (first landmark) to `landmarks.length - 1` (final landmark).
 */
export function interpolateTrailPosition(
  landmarks: LandmarkBlueprint[],
  progress: number
): { position: GeoPoint; nearestLandmarkId: string; segmentIndex: number } {
  if (landmarks.length === 0) {
    return {
      position: { lat: 41.4984, lng: -81.6937 },
      nearestLandmarkId: '',
      segmentIndex: 0,
    };
  }
  const clamped = Math.max(0, Math.min(landmarks.length - 1, progress));
  const segIdx = Math.min(landmarks.length - 2, Math.floor(clamped));
  const t = clamped - segIdx;

  const start = landmarks[segIdx].tourAnchor;
  const end = landmarks[Math.min(landmarks.length - 1, segIdx + 1)].tourAnchor;

  const lat = Number((start.lat + (end.lat - start.lat) * t).toFixed(6));
  const lng = Number((start.lng + (end.lng - start.lng) * t).toFixed(6));

  const nearestIdx = Math.round(clamped);
  return {
    position: { lat, lng },
    nearestLandmarkId: landmarks[nearestIdx].id,
    segmentIndex: segIdx,
  };
}

/**
 * Computes total offline storage footprint and coverage percentage for downloaded district packs.
 */
export function calculateOfflinePackStats(
  packs: OfflineDistrictPack[],
  downloadedPackIds: string[],
  totalLandmarksCount: number
): {
  downloadedMb: number;
  totalAvailableMb: number;
  offlineLandmarksCovered: number;
  coveragePercent: number;
  isLandmarkAvailableOffline: (landmarkId: string) => boolean;
} {
  const downloadedSet = new Set(downloadedPackIds);
  const coveredLandmarkIds = new Set<string>();

  let downloadedMb = 0;
  let totalAvailableMb = 0;

  for (const pack of packs) {
    const packTotal =
      pack.vectorTilesMb + pack.meshes3DMb + pack.arAudioFactsMb;
    totalAvailableMb += packTotal;
    if (downloadedSet.has(pack.id)) {
      downloadedMb += packTotal;
      for (const lid of pack.landmarkIds) {
        coveredLandmarkIds.add(lid);
      }
    }
  }

  const coveragePercent =
    totalLandmarksCount > 0
      ? Math.round((coveredLandmarkIds.size / totalLandmarksCount) * 100)
      : 0;

  return {
    downloadedMb: Number(downloadedMb.toFixed(1)),
    totalAvailableMb: Number(totalAvailableMb.toFixed(1)),
    offlineLandmarksCovered: coveredLandmarkIds.size,
    coveragePercent,
    isLandmarkAvailableOffline: (landmarkId: string) =>
      coveredLandmarkIds.has(landmarkId),
  };
}

/**
 * Filters AR historical facts by era year range and category.
 */
export function filterARFactsByEra(
  facts: ARHistoricalFact[],
  maxYear: number,
  category: string = 'ALL'
): ARHistoricalFact[] {
  return facts.filter((f) => {
    const matchesYear = f.year <= maxYear;
    const matchesCategory = category === 'ALL' || f.category === category;
    return matchesYear && matchesCategory;
  });
}

/**
 * Generates production-ready React Native + ViroReact (@reactvision/react-viro) component code
 * for the selected Cleveland landmark and its spatial AR historical fact nodes.
 */
export function generateViroReactSceneCode(landmark: LandmarkBlueprint): string {
  const nodesCode = landmark.arFacts
    .map(
      (fact, idx) => `      {/* AR Historical Fact Overlay #${idx + 1}: ${fact.title} */}
      <ViroNode
        position={[${fact.arOffset3D[0].toFixed(1)}, ${(fact.arOffset3D[1] * 0.18).toFixed(2)}, ${(fact.arOffset3D[2] * 0.18 - 2.5).toFixed(2)}]}
        dragType="FixedToWorld"
        onClick={() => onSelectFact("${fact.id}")}
      >
        <ViroFlexView
          style={styles.arCard}
          width={1.6}
          height={0.95}
          rotation={[0, 0, 0]}
        >
          <ViroText
            text="${fact.eraLabel} · ${fact.category}"
            style={styles.arEraText}
            width={1.45}
            height={0.2}
          />
          <ViroText
            text="${fact.title.replace(/"/g, '\\"')}"
            style={styles.arTitleText}
            width={1.45}
            height={0.3}
          />
          <ViroText
            text="${fact.architecturalSpec.replace(/"/g, '\\"')}"
            style={styles.arSpecText}
            width={1.45}
            height={0.25}
          />
        </ViroFlexView>
      </ViroNode>`
    )
    .join('\n\n');

  return `import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  ViroARScene,
  ViroARSceneNavigator,
  ViroNode,
  Viro3DObject,
  ViroAmbientLight,
  ViroDirectionalLight,
  ViroFlexView,
  ViroText,
  ViroTrackingStateConstants,
} from '@reactvision/react-viro';

// Landmark: ${landmark.shortTitle} (${landmark.yearCompleted})
// GPS Anchor: ${landmark.tourAnchor.lat.toFixed(4)}°N, ${Math.abs(landmark.tourAnchor.lng).toFixed(4)}°W
export function ClevelandLandmarkARScene({ onSelectFact }: { onSelectFact: (id: string) => void }) {
  const [trackingReady, setTrackingReady] = useState(false);

  return (
    <ViroARScene
      onTrackingUpdated={(state) => {
        if (state === ViroTrackingStateConstants.TRACKING_NORMAL) {
          setTrackingReady(true);
        }
      }}
    >
      <ViroAmbientLight color="#dbeafe" intensity={240} />
      <ViroDirectionalLight
        color="#fde68a"
        direction={[-0.4, -0.8, -0.3]}
        castsShadow={true}
      />

      {/* Offline-Cached 3D Architectural Mesh Anchor */}
      <ViroNode position={[0, -0.8, -3.2]}>
        <Viro3DObject
          source={require('./offline_assets/${landmark.slug}.glb')}
          scale={[0.35, 0.35, 0.35]}
          type="GLB"
        />
      </ViroNode>

${nodesCode}
    </ViroARScene>
  );
}

export default function ClevelandViroTourNavigator() {
  const [activeFactId, setActiveFactId] = useState<string | null>(null);
  return (
    <ViroARSceneNavigator
      autofocus={true}
      initialScene={{
        scene: () => <ClevelandLandmarkARScene onSelectFact={setActiveFactId} />,
      }}
      style={{ flex: 1 }}
    />
  );
}

const styles = StyleSheet.create({
  arCard: {
    backgroundColor: '#0f172ae6',
    padding: 0.08,
    flexDirection: 'column',
  },
  arEraText: {
    fontFamily: 'JetBrainsMono-Medium',
    fontSize: 10,
    color: '${landmark.accentHex}',
  },
  arTitleText: {
    fontFamily: 'Outfit-Bold',
    fontSize: 14,
    color: '#f8fafc',
  },
  arSpecText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 10,
    color: '#cbd5e1',
  },
});`;
}

export interface LandmarkQuizAttemptResult {
  landmarkId: string;
  correctCount: number;
  totalQuestions: number;
  bonusProgressPercent: number;
  passed: boolean;
  completedAtIso: string;
}

export interface PassportBadgeStatus {
  badge: PassportBadgeDefinition;
  visitedLandmarkIds: string[];
  missingLandmarkIds: string[];
  visitedCount: number;
  totalRequired: number;
  baseVisitPercent: number;
  quizBonusPercent: number;
  quizCompletedCount: number;
  progressPercent: number;
  isUnlocked: boolean;
}

export interface PassportOverallProgress {
  totalLandmarks: number;
  visitedLandmarksCount: number;
  overallProgressPercent: number;
  completedQuizzesCount: number;
  totalQuizBonusPercent: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  districtBadgesUnlockedCount: number;
  totalDistrictBadgesCount: number;
  explorerRankTitle: string;
  nextMilestoneLabel: string;
  badges: PassportBadgeStatus[];
}

/**
 * Evaluates a user's 3-question arrival quiz answers for a Cleveland landmark and
 * computes extra progress rewarded toward the district's Passport Badge.
 */
export function scoreLandmarkQuizAttempt(
  landmarkId: string,
  selectedOptionIndices: number[],
  questions: LandmarkQuizQuestion[],
  nowIso = new Date().toISOString()
): LandmarkQuizAttemptResult {
  const totalQuestions = questions.length;
  let correctCount = 0;
  questions.forEach((q, idx) => {
    if (selectedOptionIndices[idx] === q.correctIndex) {
      correctCount += 1;
    }
  });

  // Up to +25% district badge bonus for a 2-landmark district when all 3 questions are right
  const bonusProgressPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 25) : 0;

  return {
    landmarkId,
    correctCount,
    totalQuestions,
    bonusProgressPercent,
    passed: correctCount >= Math.ceil(totalQuestions / 2),
    completedAtIso: nowIso,
  };
}

/**
 * Evaluates all district and citywide Passport Badges against the user's visited landmark IDs
 * and optional arrival-quiz bonus results, returning overall progress bar metrics and
 * individual digital achievement sticker states.
 */
export function evaluatePassportBadges(
  landmarks: LandmarkBlueprint[],
  badgeDefinitions: PassportBadgeDefinition[],
  visitedIds: string[],
  quizResultsByLandmarkId?: Record<string, LandmarkQuizAttemptResult | undefined>
): PassportOverallProgress {
  const validLandmarkIds = new Set(landmarks.map((l) => l.id));
  const visitedSet = new Set(visitedIds.filter((id) => validLandmarkIds.has(id)));

  const totalLandmarks = landmarks.length;
  const visitedLandmarksCount = visitedSet.size;

  const badges: PassportBadgeStatus[] = badgeDefinitions.map((badge) => {
    const visitedLandmarkIds = badge.requiredLandmarkIds.filter((id) =>
      visitedSet.has(id)
    );
    const missingLandmarkIds = badge.requiredLandmarkIds.filter(
      (id) => !visitedSet.has(id)
    );
    const visitedCount = visitedLandmarkIds.length;
    const totalRequired = badge.requiredLandmarkIds.length;
    const baseVisitPercent =
      totalRequired > 0 ? Math.round((visitedCount / totalRequired) * 100) : 0;

    let quizBonusRaw = 0;
    let quizCompletedCount = 0;
    if (quizResultsByLandmarkId && totalRequired > 0) {
      const perLandmarkMaxBonus = 50 / totalRequired;
      badge.requiredLandmarkIds.forEach((lmId) => {
        const res = quizResultsByLandmarkId[lmId];
        if (res && res.totalQuestions > 0) {
          quizCompletedCount += 1;
          quizBonusRaw +=
            (res.correctCount / res.totalQuestions) * perLandmarkMaxBonus;
        }
      });
    }

    const quizBonusPercent = Math.round(quizBonusRaw);
    const progressPercent = Math.min(100, baseVisitPercent + quizBonusPercent);
    const isUnlocked = totalRequired > 0 && visitedCount === totalRequired;

    return {
      badge,
      visitedLandmarkIds,
      missingLandmarkIds,
      visitedCount,
      totalRequired,
      baseVisitPercent,
      quizBonusPercent,
      quizCompletedCount,
      progressPercent,
      isUnlocked,
    };
  });

  const completedQuizzesCount = quizResultsByLandmarkId
    ? Object.values(quizResultsByLandmarkId).filter(
        (r): r is LandmarkQuizAttemptResult => Boolean(r && validLandmarkIds.has(r.landmarkId))
      ).length
    : 0;

  let totalQuizCredit = 0;
  if (quizResultsByLandmarkId) {
    landmarks.forEach((lm) => {
      const res = quizResultsByLandmarkId[lm.id];
      if (res && res.totalQuestions > 0) {
        totalQuizCredit += (res.correctCount / res.totalQuestions) * 0.25;
      }
    });
  }

  const totalQuizBonusPercent =
    totalLandmarks > 0 ? Math.round((totalQuizCredit / totalLandmarks) * 100) : 0;

  const overallProgressPercent =
    totalLandmarks > 0
      ? Math.min(
          100,
          Math.round(((visitedLandmarksCount + totalQuizCredit) / totalLandmarks) * 100)
        )
      : 0;

  const unlockedBadgesCount = badges.filter((b) => b.isUnlocked).length;
  const totalBadgesCount = badges.length;

  const districtBadges = badges.filter(
    (b) => b.badge.districtId !== 'all-districts'
  );
  const districtBadgesUnlockedCount = districtBadges.filter(
    (b) => b.isUnlocked
  ).length;
  const totalDistrictBadgesCount = districtBadges.length;

  let explorerRankTitle = 'First-Step Cleveland Visitor';
  if (visitedLandmarksCount >= totalLandmarks && totalLandmarks > 0) {
    explorerRankTitle = 'Grand Cleveland Heritage Laureate';
  } else if (districtBadgesUnlockedCount >= 2) {
    explorerRankTitle = 'Cuyahoga Corridor Historian';
  } else if (districtBadgesUnlockedCount === 1) {
    explorerRankTitle = 'District Heritage Pioneer';
  } else if (visitedLandmarksCount >= 2) {
    explorerRankTitle = 'Active Footpath Explorer';
  }

  // Find closest locked district badge to guide the user
  const lockedBadges = badges
    .filter((b) => !b.isUnlocked)
    .sort((a, b) => a.missingLandmarkIds.length - b.missingLandmarkIds.length);

  let nextMilestoneLabel =
    'All 4 Cleveland Passport Digital Stickers Unlocked!';
  if (lockedBadges.length > 0) {
    const nextBadge = lockedBadges[0];
    const remaining = nextBadge.missingLandmarkIds.length;
    const nextLandmarkNames = nextBadge.missingLandmarkIds
      .map((id) => landmarks.find((l) => l.id === id)?.shortTitle || id)
      .join(' & ');
    nextMilestoneLabel = `Visit ${remaining} more spot${remaining > 1 ? 's' : ''} (${nextLandmarkNames}) to unlock "${nextBadge.badge.stickerTitle}"`;
  }

  return {
    totalLandmarks,
    visitedLandmarksCount,
    overallProgressPercent,
    completedQuizzesCount,
    totalQuizBonusPercent,
    unlockedBadgesCount,
    totalBadgesCount,
    districtBadgesUnlockedCount,
    totalDistrictBadgesCount,
    explorerRankTitle,
    nextMilestoneLabel,
    badges,
  };
}

/**
 * Detects which Passport Badges transitioned from locked to unlocked when visitedIds changes.
 */
export function detectNewlyUnlockedBadges(
  previousVisitedIds: string[],
  nextVisitedIds: string[],
  landmarks: LandmarkBlueprint[],
  badgeDefinitions: PassportBadgeDefinition[]
): PassportBadgeDefinition[] {
  const before = evaluatePassportBadges(
    landmarks,
    badgeDefinitions,
    previousVisitedIds
  );
  const after = evaluatePassportBadges(
    landmarks,
    badgeDefinitions,
    nextVisitedIds
  );

  const previouslyUnlockedIds = new Set(
    before.badges.filter((b) => b.isUnlocked).map((b) => b.badge.id)
  );

  return after.badges
    .filter((b) => b.isUnlocked && !previouslyUnlockedIds.has(b.badge.id))
    .map((b) => b.badge);
}

export interface LandmarkNarrationPayload {
  landmarkId: string;
  landmarkTitle: string;
  factId?: string;
  factTitle?: string;
  spokenText: string;
  estimatedDurationSeconds: number;
  factCount: number;
}

/**
 * Builds a natural-language Web Speech API narration script for a Cleveland landmark
 * and its historical AR facts (or a single selected fact) so tourists can listen while walking.
 */
export function buildLandmarkNarrationScript(
  landmark: LandmarkBlueprint,
  specificFact?: ARHistoricalFact | null
): LandmarkNarrationPayload {
  if (specificFact) {
    const spokenText = `${landmark.shortTitle}, ${specificFact.eraLabel}: ${specificFact.title}. ${specificFact.narrative} Architectural specification: ${specificFact.architecturalSpec}.`;
    const wordCount = spokenText.split(/\s+/).filter(Boolean).length;
    const estimatedDurationSeconds = Math.max(5, Math.round((wordCount / 145) * 60));
    return {
      landmarkId: landmark.id,
      landmarkTitle: landmark.shortTitle,
      factId: specificFact.id,
      factTitle: specificFact.title,
      spokenText,
      estimatedDurationSeconds,
      factCount: 1,
    };
  }

  const factsNarration = landmark.arFacts
    .map(
      (fact, idx) =>
        `Historical Fact ${idx + 1}, ${fact.eraLabel} — ${fact.title}: ${fact.narrative}`
    )
    .join(' ');

  const spokenText = [
    `Stop ${landmark.walkingOrder} on the Cleveland Walking Tour: ${landmark.shortTitle}, completed in ${landmark.yearCompleted} in ${landmark.districtName}.`,
    `Architectural style: ${landmark.architecturalStyle}, designed by ${landmark.architect}.`,
    landmark.summary,
    factsNarration,
    `Next walking direction: ${landmark.walkingCueToNext}`,
  ]
    .filter(Boolean)
    .join(' ');

  const wordCount = spokenText.split(/\s+/).filter(Boolean).length;
  const estimatedDurationSeconds = Math.max(10, Math.round((wordCount / 145) * 60));

  return {
    landmarkId: landmark.id,
    landmarkTitle: landmark.shortTitle,
    spokenText,
    estimatedDurationSeconds,
    factCount: landmark.arFacts.length,
  };
}

export type WeatherIconCategory =
  | 'SUN'
  | 'PARTLY_CLOUDY'
  | 'CLOUD'
  | 'FOG'
  | 'RAIN'
  | 'SNOW'
  | 'STORM';

export interface WmoWeatherDescriptor {
  code: number;
  label: string;
  iconCategory: WeatherIconCategory;
  isPrecipitation: boolean;
}

export interface HourlyWalkingForecastPoint {
  timeIso: string;
  hourLabel: string;
  temperatureF: number;
  precipitationProbability: number;
  windSpeedMph: number;
  weatherCode: number;
  conditionLabel: string;
  iconCategory: WeatherIconCategory;
}

export interface WalkingWeatherAssessment {
  walkabilityRating:
    | 'Optimal Walking Conditions'
    | 'Breezy Lakefront — Layer Up'
    | 'Wet Pavement — Waterproof Gear'
    | 'Cold & Blustery — Thermal Layers';
  walkabilityScore: number; // 0-100
  badgeTone: 'emerald' | 'amber' | 'sky' | 'rose';
  clothingTip: string;
  footwearAndGearTip: string;
  arVisibilityNote: string;
}

export interface ClevelandWeatherSnapshot {
  fetchedAtIso: string;
  sourceLabel: string;
  latitude: number;
  longitude: number;
  temperatureF: number;
  apparentTemperatureF: number;
  relativeHumidityPercent: number;
  windSpeedMph: number;
  windGustsMph: number;
  windDirectionDegrees: number;
  windCardinal: string;
  precipitationInches: number;
  precipitationProbabilityPercent: number;
  weatherCode: number;
  isDay: boolean;
  condition: WmoWeatherDescriptor;
  hourlyForecast: HourlyWalkingForecastPoint[];
}

/**
 * Converts Fahrenheit to Celsius rounded to 1 decimal place (or nearest integer).
 */
export function convertFahrenheitToCelsius(tempF: number): number {
  return Math.round(((tempF - 32) * 5) / 9);
}

/**
 * Formats a Fahrenheit temperature into either °F or °C display string.
 */
export function formatTemperatureDisplay(
  tempF: number,
  unit: 'F' | 'C'
): string {
  if (unit === 'C') {
    return `${convertFahrenheitToCelsius(tempF)}°C`;
  }
  return `${Math.round(tempF)}°F`;
}

/**
 * Converts wind azimuth degrees (0-360) into an 8-point cardinal direction.
 */
export function degreesToCardinalWind(degrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const normalized = ((degrees % 360) + 360) % 360;
  return dirs[Math.round(normalized / 45) % 8];
}

/**
 * Maps WMO Weather Interpretation Codes (WW) returned by Open-Meteo to descriptive labels and icons.
 */
export function describeWmoWeatherCode(code: number): WmoWeatherDescriptor {
  if (code === 0) {
    return {
      code,
      label: 'Clear Lake Erie Sky',
      iconCategory: 'SUN',
      isPrecipitation: false,
    };
  }
  if (code === 1 || code === 2) {
    return {
      code,
      label: 'Partly Cloudy',
      iconCategory: 'PARTLY_CLOUDY',
      isPrecipitation: false,
    };
  }
  if (code === 3) {
    return {
      code,
      label: 'Overcast Canopy',
      iconCategory: 'CLOUD',
      isPrecipitation: false,
    };
  }
  if (code >= 45 && code <= 48) {
    return {
      code,
      label: 'Lakefront Mist & Fog',
      iconCategory: 'FOG',
      isPrecipitation: false,
    };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      code,
      label: code >= 63 || code >= 81 ? 'Steady Rain Showers' : 'Light Drizzle',
      iconCategory: 'RAIN',
      isPrecipitation: true,
    };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return {
      code,
      label: 'Lake-Effect Snow Flurries',
      iconCategory: 'SNOW',
      isPrecipitation: true,
    };
  }
  if (code >= 95) {
    return {
      code,
      label: 'Thunderstorm Squall',
      iconCategory: 'STORM',
      isPrecipitation: true,
    };
  }
  return {
    code,
    label: 'Variable Cloud Cover',
    iconCategory: 'PARTLY_CLOUDY',
    isPrecipitation: false,
  };
}

/**
 * Evaluates current Cleveland weather parameters and district exposure to generate
 * actionable tourist walking preparation guidance (clothing, footwear, and AR visibility).
 */
export function evaluateWalkingPreparationAdvisory(params: {
  temperatureF: number;
  apparentTemperatureF: number;
  windSpeedMph: number;
  precipitationProbabilityPercent: number;
  weatherCode: number;
  isLakefrontDistrict?: boolean;
}): WalkingWeatherAssessment {
  const {
    temperatureF,
    apparentTemperatureF,
    windSpeedMph,
    precipitationProbabilityPercent,
    weatherCode,
    isLakefrontDistrict = false,
  } = params;

  const condition = describeWmoWeatherCode(weatherCode);
  let score = 94;

  if (condition.isPrecipitation || precipitationProbabilityPercent >= 55) {
    score -= 28;
  } else if (precipitationProbabilityPercent >= 30) {
    score -= 10;
  }

  if (windSpeedMph >= 20) {
    score -= 18;
  } else if (windSpeedMph >= 13) {
    score -= 8;
  }

  if (apparentTemperatureF < 35) {
    score -= 20;
  } else if (apparentTemperatureF < 48) {
    score -= 10;
  } else if (apparentTemperatureF > 88) {
    score -= 14;
  }

  if (isLakefrontDistrict && windSpeedMph >= 12) {
    score -= 6;
  }

  const walkabilityScore = Math.max(25, Math.min(99, Math.round(score)));

  if (condition.isPrecipitation || precipitationProbabilityPercent >= 55) {
    return {
      walkabilityRating: 'Wet Pavement — Waterproof Gear',
      walkabilityScore,
      badgeTone: 'sky',
      clothingTip:
        'Pack a hooded waterproof shell or compact wind-resistant umbrella; consider indoor historic corridors like The Arcade (1890) and West Side Market during heavier showers.',
      footwearAndGearTip:
        'Wear slip-resistant, waterproof walking shoes for wet Berea sandstone plazas and Hope Memorial Bridge sidewalks.',
      arVisibilityNote:
        'Keep a microfiber cloth handy for camera lens droplets when scanning outdoor ViroReact AR historical markers.',
    };
  }

  if (apparentTemperatureF <= 40) {
    return {
      walkabilityRating: 'Cold & Blustery — Thermal Layers',
      walkabilityScore,
      badgeTone: 'rose',
      clothingTip: `Feels like ${Math.round(apparentTemperatureF)}°F with Lake Erie wind chill. Wear an insulated coat, windproof mid-layer, warm hat, and touchscreen-friendly gloves.`,
      footwearAndGearTip:
        'Closed-toe insulated walking boots recommended for the 2.8-mile cross-town trail from Public Square to Ohio City.',
      arVisibilityNote:
        'Crisp winter air provides high contrast for 3D AR skyline overlays; cold temperatures can drain mobile batteries faster.',
    };
  }

  if (windSpeedMph >= 14 || (isLakefrontDistrict && windSpeedMph >= 10)) {
    return {
      walkabilityRating: 'Breezy Lakefront — Layer Up',
      walkabilityScore,
      badgeTone: 'amber',
      clothingTip: `Expect ${Math.round(windSpeedMph)} mph gusts off Lake Erie near North Coast Harbor. Bring a windbreaker or layered jacket over comfortable walking attire.`,
      footwearAndGearTip:
        'Supportive cushioned sneakers ideal for navigating the Pierhead Breakwall and Hope Memorial Bridge.',
      arVisibilityNote:
        'Clear horizontal sightlines across Lake Erie — brace your phone with both hands in coastal gusts for steady AR tracking.',
    };
  }

  return {
    walkabilityRating: 'Optimal Walking Conditions',
    walkabilityScore,
    badgeTone: 'emerald',
    clothingTip:
      temperatureF >= 74
        ? 'Light breathable layers, sunglasses, and sun protection for open plazas at Public Square and Mall C.'
        : 'Comfortable light layer or fleece suitable for a brisk 45-minute architectural walk across Downtown Cleveland.',
    footwearAndGearTip:
      'Dry brick and sandstone walkways across all 6 stops; standard cushioned walking shoes recommended.',
    arVisibilityNote:
      'High-visibility daylight conditions — ideal optical tracking for ViroReact 3D spatial fact nodes.',
  };
}

/**
 * Parses a raw Open-Meteo forecast API response into a structured ClevelandWeatherSnapshot.
 */
export function parseOpenMeteoForecastResponse(
  raw: any,
  fallbackCoords: GeoPoint = { lat: 41.4984, lng: -81.6937 }
): ClevelandWeatherSnapshot {
  const current = raw?.current || {};
  const hourly = raw?.hourly || {};

  const tempF =
    typeof current.temperature_2m === 'number' ? current.temperature_2m : 56;
  const apparentF =
    typeof current.apparent_temperature === 'number'
      ? current.apparent_temperature
      : tempF - 2;
  const humidity =
    typeof current.relative_humidity_2m === 'number'
      ? current.relative_humidity_2m
      : 64;
  const windSpeedMph =
    typeof current.wind_speed_10m === 'number' ? current.wind_speed_10m : 11.4;
  const windGustsMph =
    typeof current.wind_gusts_10m === 'number'
      ? current.wind_gusts_10m
      : Math.round(windSpeedMph * 1.35 * 10) / 10;
  const windDir =
    typeof current.wind_direction_10m === 'number'
      ? current.wind_direction_10m
      : 315;
  const precipIn =
    typeof current.precipitation === 'number' ? current.precipitation : 0;
  const weatherCode =
    typeof current.weather_code === 'number' ? current.weather_code : 2;
  const isDay = current.is_day !== 0;

  const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  const temps: number[] = Array.isArray(hourly.temperature_2m)
    ? hourly.temperature_2m
    : [];
  const pop: number[] = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability
    : [];
  const winds: number[] = Array.isArray(hourly.wind_speed_10m)
    ? hourly.wind_speed_10m
    : [];
  const codes: number[] = Array.isArray(hourly.weather_code)
    ? hourly.weather_code
    : [];

  const currentIsoPrefix =
    typeof current.time === 'string' ? current.time.slice(0, 13) : '';
  let startIndex = times.findIndex((t) => t.startsWith(currentIsoPrefix));
  if (startIndex < 0) startIndex = 0;

  const hourlyForecast: HourlyWalkingForecastPoint[] = [];
  for (let i = 0; i < 4; i++) {
    const idx = startIndex + i;
    if (idx >= times.length) break;
    const rawTime = times[idx];
    const hourNum = Number(rawTime.slice(11, 13));
    const ampm = hourNum >= 12 ? 'PM' : 'AM';
    const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
    const hourLabel = i === 0 ? 'Now' : `${hour12} ${ampm}`;
    const hCode = typeof codes[idx] === 'number' ? codes[idx] : weatherCode;
    const desc = describeWmoWeatherCode(hCode);

    hourlyForecast.push({
      timeIso: rawTime,
      hourLabel,
      temperatureF: Math.round(
        typeof temps[idx] === 'number' ? temps[idx] : tempF
      ),
      precipitationProbability: Math.round(
        typeof pop[idx] === 'number' ? pop[idx] : 10
      ),
      windSpeedMph: Math.round(
        typeof winds[idx] === 'number' ? winds[idx] : windSpeedMph
      ),
      weatherCode: hCode,
      conditionLabel: desc.label,
      iconCategory: desc.iconCategory,
    });
  }

  const currentPop =
    hourlyForecast.length > 0 ? hourlyForecast[0].precipitationProbability : 10;

  return {
    fetchedAtIso: new Date().toISOString(),
    sourceLabel: 'Open-Meteo Open-Source Weather API (NOAA HRRR / GFS)',
    latitude: typeof raw?.latitude === 'number' ? raw.latitude : fallbackCoords.lat,
    longitude:
      typeof raw?.longitude === 'number' ? raw.longitude : fallbackCoords.lng,
    temperatureF: Math.round(tempF),
    apparentTemperatureF: Math.round(apparentF),
    relativeHumidityPercent: Math.round(humidity),
    windSpeedMph: Number(windSpeedMph.toFixed(1)),
    windGustsMph: Number(windGustsMph.toFixed(1)),
    windDirectionDegrees: Math.round(windDir),
    windCardinal: degreesToCardinalWind(windDir),
    precipitationInches: Number(precipIn.toFixed(2)),
    precipitationProbabilityPercent: currentPop,
    weatherCode,
    isDay,
    condition: describeWmoWeatherCode(weatherCode),
    hourlyForecast,
  };
}

export type HapticEventType =
  | 'LANDMARK_ARRIVAL'
  | 'BADGE_UNLOCKED'
  | 'PROXIMITY_NOTIFICATION';

export interface HapticFeedbackPulse {
  eventType: HapticEventType;
  patternMs: number[];
  totalDurationMs: number;
  label: string;
  contextTitle: string;
  patternNotation: string;
  triggeredAtIso: string;
}

const HAPTIC_PATTERNS: Record<
  HapticEventType,
  { patternMs: number[]; label: string }
> = {
  LANDMARK_ARRIVAL: {
    // Subtle crisp two-step footstep arrival pulse (35ms buzz, 45ms pause, 55ms buzz)
    patternMs: [35, 45, 55],
    label: 'Landmark Arrival Pulse',
  },
  BADGE_UNLOCKED: {
    // Celebratory triple-crest passport stamp fanfare (50ms, 40ms pause, 50ms, 40ms pause, 110ms)
    patternMs: [50, 40, 50, 40, 110],
    label: 'Passport Badge Unlocked Haptic',
  },
  PROXIMITY_NOTIFICATION: {
    // Gentle double-tap geofence alert (25ms buzz, 35ms pause, 25ms buzz)
    patternMs: [25, 35, 25],
    label: 'Proximity Geofence Double-Tap',
  },
};

/**
 * Builds a structured Web Vibration API haptic pulse specification for a tour milestone event.
 */
export function buildHapticFeedbackPulse(
  eventType: HapticEventType,
  contextTitle: string,
  nowIso: string = new Date().toISOString()
): HapticFeedbackPulse {
  const spec = HAPTIC_PATTERNS[eventType];
  const patternMs = [...spec.patternMs];
  const totalDurationMs = patternMs.reduce((sum, ms) => sum + ms, 0);
  const patternNotation = patternMs
    .map((ms, idx) => (idx % 2 === 0 ? `${ms}ms` : `${ms}ms gap`))
    .join(' · ');

  return {
    eventType,
    patternMs,
    totalDurationMs,
    label: spec.label,
    contextTitle,
    patternNotation,
    triggeredAtIso: nowIso,
  };
}

/**
 * Executes a haptic feedback pulse via the Web Vibration API (`navigator.vibrate`)
 * when enabled, returning deterministic execution metadata for UI feedback and testing.
 */
export function triggerDeviceHapticFeedback(
  pulse: HapticFeedbackPulse,
  enabled: boolean = true,
  customVibrateFn?: ((pattern: number | number[]) => boolean) | null
): {
  didVibrate: boolean;
  apiSupported: boolean;
  pulse: HapticFeedbackPulse;
} {
  const vibrateFn =
    customVibrateFn !== undefined
      ? customVibrateFn
      : typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ? navigator.vibrate.bind(navigator)
      : null;

  const apiSupported = typeof vibrateFn === 'function';

  if (!enabled) {
    return {
      didVibrate: false,
      apiSupported,
      pulse,
    };
  }

  let didVibrate = false;
  if (apiSupported && vibrateFn) {
    try {
      didVibrate = Boolean(vibrateFn(pulse.patternMs));
    } catch {
      didVibrate = false;
    }
  }

  return {
    didVibrate,
    apiSupported,
    pulse,
  };
}

export interface GyroOrientationInput {
  alpha: number | null; // 0..360 Z-axis yaw
  beta: number | null; // -180..180 X-axis front/back pitch
  gamma: number | null; // -90..90 Y-axis left/right roll
  webkitCompassHeading?: number | null; // iOS true magnetic heading if present
}

export interface CompassSightlineAlignment {
  deviceHeadingDeg: number; // 0..359
  deviceCardinal: string;
  targetLandmarkTitle: string;
  targetBearingDeg: number; // 0..359
  targetCardinal: string;
  relativeNeedleAngleDeg: number; // -180..+180 shortest signed delta to target sight
  northNeedleAngleDeg: number; // 0..359 rotation for North needle relative to device
  pitchTiltDeg: number; // Clamped 3D perspective X-tilt for the compass dial
  rollTiltDeg: number; // Clamped 3D perspective Y-roll for the compass dial
  isAligned: boolean; // True when within ±12° of target historical sightline
  alignmentDeltaAbsDeg: number;
  alignmentInstruction: string;
}

/**
 * Computes the canonical historical sightline compass bearing (0-359°) for a landmark
 * so tourists know which direction to face when inspecting its facade and AR facts.
 */
export function computeLandmarkSightlineBearing(
  selectedLandmark: LandmarkBlueprint,
  nextLandmark?: LandmarkBlueprint | null
): { targetBearingDeg: number; targetTitle: string } {
  // Architectural facade sightline azimuths for each iconic Cleveland landmark
  const FACADE_SIGHTLINE_BEARINGS: Record<string, number> = {
    'terminal-tower': 142, // Facing SE across Public Square toward the 708-ft Beaux-Arts spire
    'the-arcade': 48, // Facing NE along the historic Euclid-Superior skylit atrium axis
    'rock-hall': 335, // Facing NNW toward I.M. Pei's glass pyramid & Lake Erie horizon
    'harbor-lighthouse': 295, // Facing WNW toward the 1911 West Pierhead Fresnel beacon
    'guardians-of-traffic': 248, // Facing WSW along the Hope Memorial Bridge sandstone pylons
    'west-side-market': 210, // Facing SSW toward the 1912 clock tower & Guastavino concourse
  };

  if (
    typeof FACADE_SIGHTLINE_BEARINGS[selectedLandmark.id] === 'number'
  ) {
    return {
      targetBearingDeg: FACADE_SIGHTLINE_BEARINGS[selectedLandmark.id],
      targetTitle: selectedLandmark.shortTitle,
    };
  }

  if (nextLandmark) {
    const bearing = calculateCompassBearing(
      selectedLandmark.tourAnchor,
      nextLandmark.tourAnchor
    );
    return {
      targetBearingDeg: bearing.degrees,
      targetTitle: nextLandmark.shortTitle,
    };
  }

  return {
    targetBearingDeg: 45,
    targetTitle: selectedLandmark.shortTitle,
  };
}

/**
 * Converts raw DeviceOrientation gyroscope angles (alpha, beta, gamma) or camera azimuth
 * into a 3D compass needle state and historical sightline alignment telemetry.
 */
export function computeGyroCompassAlignment(params: {
  gyro: GyroOrientationInput;
  targetBearingDeg: number;
  targetLandmarkTitle: string;
  alignmentThresholdDeg?: number;
}): CompassSightlineAlignment {
  const {
    gyro,
    targetBearingDeg,
    targetLandmarkTitle,
    alignmentThresholdDeg = 12,
  } = params;

  // Resolve device compass heading (0..359):
  // If webkitCompassHeading is provided, it is already clockwise from North (0..360).
  // Standard W3C DeviceOrientation alpha is counter-clockwise (0..360), so compass heading = (360 - alpha) % 360.
  let rawHeading = 0;
  if (
    typeof gyro.webkitCompassHeading === 'number' &&
    !Number.isNaN(gyro.webkitCompassHeading)
  ) {
    rawHeading = gyro.webkitCompassHeading;
  } else if (typeof gyro.alpha === 'number' && !Number.isNaN(gyro.alpha)) {
    rawHeading = (360 - (gyro.alpha % 360) + 360) % 360;
  }

  const deviceHeadingDeg = Math.round(((rawHeading % 360) + 360) % 360) % 360;
  const normalizedTargetDeg =
    Math.round(((targetBearingDeg % 360) + 360) % 360) % 360;

  const deviceCardinal = degreesToCardinalWind(deviceHeadingDeg);
  const targetCardinal = degreesToCardinalWind(normalizedTargetDeg);

  // Shortest signed angular difference from deviceHeadingDeg to normalizedTargetDeg (-180..+180)
  const rawDelta = ((normalizedTargetDeg - deviceHeadingDeg + 540) % 360) - 180;
  const relativeNeedleAngleDeg =
    rawDelta === -180 ? 180 : Math.round(rawDelta);
  const alignmentDeltaAbsDeg = Math.abs(relativeNeedleAngleDeg);
  const isAligned = alignmentDeltaAbsDeg <= alignmentThresholdDeg;

  const northNeedleAngleDeg = (360 - deviceHeadingDeg) % 360;

  // Map device beta (-180..180, typically 45..85 when holding phone viewing AR) to a 3D compass disc perspective tilt (18°..56°)
  const rawBeta = typeof gyro.beta === 'number' ? gyro.beta : 55;
  const pitchTiltDeg = Math.round(
    Math.max(18, Math.min(56, 56 - (Math.max(0, Math.min(90, rawBeta)) / 90) * 32))
  );

  // Map device gamma (-90..90) to subtle 3D roll (-24°..+24°)
  const rawGamma = typeof gyro.gamma === 'number' ? gyro.gamma : 0;
  const rollTiltDeg = Math.round(Math.max(-24, Math.min(24, rawGamma * 0.5)));

  let alignmentInstruction = `LOCKED ON SIGHTLINE — Aligned with ${targetLandmarkTitle} (${normalizedTargetDeg}° ${targetCardinal})`;
  if (!isAligned) {
    const turnDir = relativeNeedleAngleDeg > 0 ? 'Right (CW)' : 'Left (CCW)';
    alignmentInstruction = `Rotate ${alignmentDeltaAbsDeg}° ${turnDir} to align with ${targetLandmarkTitle} (${normalizedTargetDeg}° ${targetCardinal})`;
  }

  return {
    deviceHeadingDeg,
    deviceCardinal,
    targetLandmarkTitle,
    targetBearingDeg: normalizedTargetDeg,
    targetCardinal,
    relativeNeedleAngleDeg,
    northNeedleAngleDeg,
    pitchTiltDeg,
    rollTiltDeg,
    isAligned,
    alignmentDeltaAbsDeg,
    alignmentInstruction,
  };
}

export type SocialSharePlatform =
  | 'X_TWITTER'
  | 'FACEBOOK'
  | 'LINKEDIN'
  | 'REDDIT'
  | 'EMAIL';

export interface ARDiscoverySharePayload {
  landmarkId: string;
  landmarkTitle: string;
  districtName: string;
  factId: string;
  factTitle: string;
  factEraLabel: string;
  factCategory: string;
  factNarrative: string;
  architecturalSpec: string;
  cameraHeadingDeg: number;
  cameraCardinal: string;
  coordinatesLabel: string;
  shareHeadline: string;
  shareText: string;
  hashtags: string[];
  shareUrl: string;
  platformUrls: Record<SocialSharePlatform, string>;
}

/**
 * Builds a complete social media share payload and platform intent URLs for the tourist's
 * current 3D AR viewport sightline and selected historical discovery fact.
 */
export function buildARDiscoverySharePayload(params: {
  landmark: LandmarkBlueprint;
  fact?: ARHistoricalFact | null;
  cameraHeadingDeg?: number;
  baseUrl?: string;
}): ARDiscoverySharePayload {
  const {
    landmark,
    fact,
    cameraHeadingDeg = 142,
    baseUrl = 'https://clevetour3d.app',
  } = params;

  const activeFact: ARHistoricalFact =
    fact ||
    landmark.arFacts[0] || {
      id: `${landmark.id}-overview`,
      year: landmark.yearCompleted,
      eraLabel: `${landmark.yearCompleted} Heritage`,
      title: landmark.shortTitle,
      narrative: landmark.summary,
      architecturalSpec: `${landmark.architecturalStyle} · ${landmark.architect}`,
      arOffset3D: [0, 5, 0],
      category: 'Architecture',
    };

  const normalizedHeading =
    Math.round(((cameraHeadingDeg % 360) + 360) % 360) % 360;
  const cameraCardinal = degreesToCardinalWind(normalizedHeading);
  const coordinatesLabel = `${landmark.tourAnchor.lat.toFixed(4)}°N, ${Math.abs(
    landmark.tourAnchor.lng
  ).toFixed(4)}°W`;

  const hashtags = ['CleveTour3D', 'ClevelandHistory', 'ViroReactAR', 'ThisIsCLE'];
  const shareUrl = `${baseUrl.replace(/\/$/, '')}/?landmark=${encodeURIComponent(
    landmark.id
  )}&fact=${encodeURIComponent(activeFact.id)}&heading=${normalizedHeading}`;

  const shareHeadline = `Exploring ${landmark.shortTitle} in 3D AR (${activeFact.eraLabel}: ${activeFact.title})`;
  const shareText = `Exploring ${landmark.shortTitle} (${landmark.districtName}) in 3D AR! [${activeFact.eraLabel} · ${activeFact.category}] ${activeFact.title}: "${activeFact.narrative}" (Sightline ${normalizedHeading}° ${cameraCardinal} · GPS ${coordinatesLabel})`;

  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedHeadline = encodeURIComponent(shareHeadline);
  const encodedHashtags = encodeURIComponent(hashtags.join(','));

  const platformUrls: Record<SocialSharePlatform, string> = {
    X_TWITTER: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}&hashtags=${encodedHashtags}`,
    FACEBOOK: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
    LINKEDIN: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    REDDIT: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedHeadline}`,
    EMAIL: `mailto:?subject=${encodedHeadline}&body=${encodeURIComponent(
      `${shareText}\n\nExplore in 3D AR: ${shareUrl}`
    )}`,
  };

  return {
    landmarkId: landmark.id,
    landmarkTitle: landmark.shortTitle,
    districtName: landmark.districtName,
    factId: activeFact.id,
    factTitle: activeFact.title,
    factEraLabel: activeFact.eraLabel,
    factCategory: activeFact.category,
    factNarrative: activeFact.narrative,
    architecturalSpec: activeFact.architecturalSpec,
    cameraHeadingDeg: normalizedHeading,
    cameraCardinal,
    coordinatesLabel,
    shareHeadline,
    shareText,
    hashtags,
    shareUrl,
    platformUrls,
  };
}

export interface Google3DCameraPose {
  center: {
    lat: number;
    lng: number;
    altitude: number;
  };
  range: number;
  tilt: number;
  heading: number;
  roll: number;
  googleEarthUrl: string;
  googleMaps3DUrl: string;
}

export interface Google3DARPinCoord {
  factId: string;
  title: string;
  eraLabel: string;
  category: string;
  lat: number;
  lng: number;
  altitudeMeters: number;
}

/**
 * Computes the Google Maps 3D (`<gmp-map-3d>` / Photorealistic 3D Tiles) and Google Earth Web
 * camera pose (`center`, `range`, `tilt`, `heading`, `roll`) for a Cleveland landmark.
 */
export function buildGoogle3DCameraPreset(
  landmark: LandmarkBlueprint,
  overrideLocation?: GeoPoint | null
): Google3DCameraPose {
  const PRESETS: Record<
    string,
    { altitudeOffset: number; range: number; tilt: number; heading: number }
  > = {
    'terminal-tower': {
      altitudeOffset: 85,
      range: 460,
      tilt: 67.5,
      heading: 142,
    },
    'the-arcade': {
      altitudeOffset: 42,
      range: 340,
      tilt: 65,
      heading: 48,
    },
    'rock-hall': {
      altitudeOffset: 48,
      range: 420,
      tilt: 68,
      heading: 335,
    },
    'harbor-lighthouse': {
      altitudeOffset: 28,
      range: 380,
      tilt: 66,
      heading: 295,
    },
    'guardians-of-traffic': {
      altitudeOffset: 44,
      range: 440,
      tilt: 67,
      heading: 248,
    },
    'west-side-market': {
      altitudeOffset: 38,
      range: 350,
      tilt: 65,
      heading: 210,
    },
  };

  const preset = PRESETS[landmark.id] || {
    altitudeOffset: 45,
    range: 420,
    tilt: 67,
    heading: 142,
  };

  const lat = overrideLocation?.lat ?? landmark.tourAnchor.lat;
  const lng = overrideLocation?.lng ?? landmark.tourAnchor.lng;
  const altitude = Math.round(
    landmark.tourAnchor.elevationMeters + preset.altitudeOffset
  );

  // Format deep links to Google Earth Web 3D & Google Maps 3D Globe view
  const googleEarthUrl = `https://earth.google.com/web/@${lat.toFixed(
    6
  )},${lng.toFixed(6)},${landmark.tourAnchor.elevationMeters}a,${
    preset.range
  }d,35y,${preset.heading}h,${preset.tilt}t,0r`;

  const googleMaps3DUrl = `https://www.google.com/maps/@${lat.toFixed(
    6
  )},${lng.toFixed(6)},${preset.range}a,35y,${preset.heading}h,${preset.tilt}t/data=!3m1!1e3`;

  return {
    center: {
      lat,
      lng,
      altitude,
    },
    range: preset.range,
    tilt: preset.tilt,
    heading: preset.heading,
    roll: 0,
    googleEarthUrl,
    googleMaps3DUrl,
  };
}

/**
 * Projects a landmark's 3D AR Historical Fact offset (`arOffset3D`) into real-world
 * WGS84 latitude, longitude, and relative-to-ground altitude (meters) for Google Maps 3D `<Marker3D>`.
 */
export function computeARFactGeoAltitudePoint(
  landmark: LandmarkBlueprint,
  fact: ARHistoricalFact,
  overrideBaseLocation?: GeoPoint | null
): Google3DARPinCoord {
  const baseLat = overrideBaseLocation?.lat ?? landmark.tourAnchor.lat;
  const baseLng = overrideBaseLocation?.lng ?? landmark.tourAnchor.lng;
  const [sceneX, , sceneZ] = landmark.scenePosition3D;
  const [fx, fy, fz] = fact.arOffset3D;

  // Relative offset in local scene units (~8 meters per scene unit around the landmark footprint)
  const dxUnits = fx - sceneX;
  const dzUnits = fz - sceneZ;

  // Convert local meter offset to degrees latitude/longitude at Cleveland's latitude (41.5°N)
  const eastMeters = dxUnits * 8.5;
  const southMeters = dzUnits * 8.5;
  const dLat = -southMeters / 111111;
  const dLng =
    eastMeters / (111111 * Math.cos((baseLat * Math.PI) / 180));

  const lat = Number((baseLat + dLat).toFixed(6));
  const lng = Number((baseLng + dLng).toFixed(6));
  const altitudeMeters = Math.max(18, Math.round(fy * 6.5));

  return {
    factId: fact.id,
    title: fact.title,
    eraLabel: fact.eraLabel,
    category: fact.category,
    lat,
    lng,
    altitudeMeters,
  };
}

/**
 * Builds the 3D elevated polyline coordinate array connecting all Cleveland tour stops
 * for rendering via Google Maps 3D `<Polyline3D>`.
 */
export function buildGoogle3DWalkingCorridorCoordinates(
  landmarks: LandmarkBlueprint[],
  liveLocationsById?: Record<string, GeoPoint | undefined>
): Array<{ lat: number; lng: number; altitude: number }> {
  return [...landmarks]
    .sort((a, b) => a.walkingOrder - b.walkingOrder)
    .map((lm) => {
      const liveLoc = liveLocationsById?.[lm.id];
      return {
        lat: liveLoc?.lat ?? lm.tourAnchor.lat,
        lng: liveLoc?.lng ?? lm.tourAnchor.lng,
        altitude: 22, // Relative to ground so the 3D trail floats cleanly above streets
      };
    });
}

export interface WordPhoneticProfile {
  word: string;
  vowelEnergy: number; // 0..1 lower-mid vocal formant weight
  fricativeEnergy: number; // 0..1 upper-band sibilant/plosive weight
  syllableWeight: number; // 0..1 rhythmic emphasis
  isPauseBoundary: boolean; // punctuation pause / trailing breath
  spectralSeed: number; // deterministic harmonic phase seed
}

export interface SpeechBoundarySnapshot {
  charIndex: number;
  charLength: number;
  elapsedTimeMs: number;
  eventName: string;
  receivedAtMs: number;
  eventCount: number;
}

export interface ResolvedSpeechWord {
  word: string;
  charIndex: number;
  charLength: number;
  progress: number; // 0..1
  source: 'LIVE_BOUNDARY' | 'CADENCE_SYNC';
  msSinceBoundary: number;
  profile: WordPhoneticProfile;
}

export interface SpeechVisualizerFrame {
  bands: number[]; // Normalized 0..1 spectrum bar heights
  waveform: number[]; // Normalized -1..1 vocal formant ribbon samples
  rmsLevel: number; // Overall normalized 0..1 energy
  peakLevel: number; // Max band energy 0..1
  isIdle: boolean;
}

/**
 * Analyzes a spoken word's phonetic composition (vowels, fricatives/plosives,
 * syllable density, and trailing punctuation) so the canvas audio visualizer
 * reflects realistic vocal formants for each Web Speech API word boundary.
 */
export function analyzeWordPhoneticProfile(rawWord: string): WordPhoneticProfile {
  const trimmed = rawWord.trim();
  const clean = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (!clean) {
    return {
      word: trimmed,
      vowelEnergy: 0.12,
      fricativeEnergy: 0.08,
      syllableWeight: 0.1,
      isPauseBoundary: true,
      spectralSeed: 1,
    };
  }

  let vowels = 0;
  let fricatives = 0;
  let hash = 17;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    hash = (hash * 31 + ch.charCodeAt(0)) % 9973;
    if ('aeiouy'.includes(ch)) {
      vowels += 1;
    } else if ('szfvhctkpqx'.includes(ch)) {
      fricatives += 1;
    }
  }

  const len = clean.length;
  const vowelRatio = vowels / len;
  const fricativeRatio = fricatives / len;
  const vowelEnergy = Math.min(1, Math.max(0.22, vowelRatio * 1.45 + 0.25));
  const fricativeEnergy = Math.min(1, Math.max(0.14, fricativeRatio * 1.35 + 0.15));
  const syllableGroups = clean.match(/[aeiouy]+/g)?.length ?? 1;
  const syllableWeight = Math.min(1, 0.35 + syllableGroups * 0.18 + Math.min(len, 10) * 0.03);
  const isPauseBoundary = /[.,;:!?—]$/.test(trimmed);

  return {
    word: trimmed,
    vowelEnergy: Number(vowelEnergy.toFixed(3)),
    fricativeEnergy: Number(fricativeEnergy.toFixed(3)),
    syllableWeight: Number(syllableWeight.toFixed(3)),
    isPauseBoundary,
    spectralSeed: (hash % 360) / 360,
  };
}

/**
 * Resolves the active spoken word and character range from live Web Speech API
 * `onboundary` events when emitted by the browser/OS synthesizer, seamlessly
 * falling back to rate-synced text cadence when a headless or mobile voice
 * does not emit `onboundary` callbacks.
 */
export function resolveActiveNarrationWord(
  spokenText: string,
  boundarySnapshot: SpeechBoundarySnapshot | null,
  elapsedSpeakingMs: number,
  nowMs: number,
  rate: number
): ResolvedSpeechWord {
  const safeText = spokenText || '';
  const totalChars = Math.max(1, safeText.length);
  const clampedRate = Math.max(0.5, Math.min(2.0, rate || 1.0));

  // Prefer live Web Speech API onboundary events whenever present
  if (boundarySnapshot && boundarySnapshot.eventCount > 0) {
    const idx = Math.max(0, Math.min(totalChars - 1, boundarySnapshot.charIndex));
    let charLen = boundarySnapshot.charLength;
    if (!charLen || charLen <= 0) {
      const rest = safeText.slice(idx);
      const match = rest.match(/^\S+/);
      charLen = match ? match[0].length : 1;
    }
    const word = safeText.slice(idx, Math.min(totalChars, idx + charLen)).trim() || safeText.slice(idx, idx + 1);
    const msSinceBoundary = Math.max(0, nowMs - boundarySnapshot.receivedAtMs);
    const progress = Math.max(0, Math.min(1, (idx + charLen) / totalChars));

    return {
      word,
      charIndex: idx,
      charLength: charLen,
      progress: Number(progress.toFixed(4)),
      source: 'LIVE_BOUNDARY',
      msSinceBoundary,
      profile: analyzeWordPhoneticProfile(word),
    };
  }

  // Fallback cadence tracker synced accurately to spoken words & speech rate (~148 WPM * rate)
  const tokenRegex = /\S+/g;
  const tokens: Array<{ word: string; start: number; length: number; weightMs: number }> = [];
  let match: RegExpExecArray | null = tokenRegex.exec(safeText);
  const baseWordMs = 60_000 / (148 * clampedRate);

  while (match !== null) {
    const token = match[0];
    const lengthScale = 0.65 + Math.min(token.length, 12) * 0.075;
    const punctuationPauseMs = /[.!?]$/.test(token)
      ? 240 / clampedRate
      : /[,;:—]$/.test(token)
        ? 135 / clampedRate
        : 0;
    tokens.push({
      word: token,
      start: match.index,
      length: token.length,
      weightMs: baseWordMs * lengthScale + punctuationPauseMs,
    });
    match = tokenRegex.exec(safeText);
  }

  if (tokens.length === 0) {
    return {
      word: '',
      charIndex: 0,
      charLength: 0,
      progress: 0,
      source: 'CADENCE_SYNC',
      msSinceBoundary: 0,
      profile: analyzeWordPhoneticProfile(''),
    };
  }

  const totalCycleMs = tokens.reduce((acc, t) => acc + t.weightMs, 0);
  const safeElapsed = Math.max(0, elapsedSpeakingMs);
  const loopedElapsed = totalCycleMs > 0 ? safeElapsed % totalCycleMs : 0;

  let cursorMs = 0;
  let activeToken = tokens[0];
  let msIntoToken = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (loopedElapsed <= cursorMs + t.weightMs || i === tokens.length - 1) {
      activeToken = t;
      msIntoToken = Math.max(0, loopedElapsed - cursorMs);
      break;
    }
    cursorMs += t.weightMs;
  }

  const progress = Math.max(
    0,
    Math.min(1, (activeToken.start + activeToken.length) / totalChars)
  );

  return {
    word: activeToken.word,
    charIndex: activeToken.start,
    charLength: activeToken.length,
    progress: Number(progress.toFixed(4)),
    source: 'CADENCE_SYNC',
    msSinceBoundary: msIntoToken,
    profile: analyzeWordPhoneticProfile(activeToken.word),
  };
}

/**
 * Computes a single real-time frequency spectrum and vocal waveform frame
 * reacting to the current Web Speech API word boundary, phonetic formants,
 * speech rate, and pause state.
 */
export function computeSpeechVisualizerFrame(params: {
  resolvedWord: ResolvedSpeechWord;
  elapsedMs: number;
  rate: number;
  isPaused: boolean;
  bandCount?: number;
  wavePoints?: number;
}): SpeechVisualizerFrame {
  const bandCount = Math.max(8, params.bandCount ?? 36);
  const wavePoints = Math.max(16, params.wavePoints ?? 72);
  const clampedRate = Math.max(0.5, Math.min(2.0, params.rate || 1.0));
  const tSec = Math.max(0, params.elapsedMs) / 1000;

  if (params.isPaused) {
    const idleBands = Array.from({ length: bandCount }, (_, idx) => {
      const centerDist = Math.abs((idx / (bandCount - 1)) * 2 - 1);
      const subtleBreath =
        0.045 +
        (1 - centerDist) * 0.03 * (0.5 + 0.5 * Math.sin(tSec * 2.2 + idx * 0.25));
      return Number(subtleBreath.toFixed(4));
    });
    const idleWave = Array.from({ length: wavePoints }, (_, idx) => {
      const x = (idx / (wavePoints - 1)) * Math.PI * 2;
      return Number((Math.sin(x * 2 + tSec * 1.4) * 0.04).toFixed(4));
    });
    return {
      bands: idleBands,
      waveform: idleWave,
      rmsLevel: 0.04,
      peakLevel: Math.max(...idleBands),
      isIdle: true,
    };
  }

  const { profile, msSinceBoundary } = params.resolvedWord;
  // Strong vocal attack right after each word boundary, tapering smoothly until next word
  const decayTauMs = (profile.isPauseBoundary ? 220 : 380) / clampedRate;
  const boundaryImpulse = Math.exp(-Math.max(0, msSinceBoundary) / decayTauMs);
  // Natural syllable modulation inside longer words (kept lively in 0.65..1.0 range)
  const syllableOsc =
    0.82 +
    0.18 *
      Math.sin(tSec * (11.5 * clampedRate) + profile.spectralSeed * Math.PI * 2);
  const phraseEnvelope = Math.max(
    0.3,
    Math.min(
      1,
      (0.42 + 0.58 * boundaryImpulse) *
        (0.76 + 0.24 * profile.syllableWeight) *
        syllableOsc
    )
  );

  const bands: number[] = [];
  let sumSq = 0;
  let peak = 0;

  for (let i = 0; i < bandCount; i += 1) {
    const norm = i / (bandCount - 1);
    const symPos = Math.abs(norm * 2 - 1);
    const formantCenter = Math.exp(-Math.pow((symPos - 0.16) / 0.38, 2));
    const upperFormant = Math.exp(-Math.pow((symPos - 0.6) / 0.28, 2));

    const harmonicWave =
      0.5 +
      0.5 *
        Math.sin(
          tSec * (9.0 * clampedRate + (i % 5) * 1.9) +
            i * 0.58 +
            profile.spectralSeed * 12.5
        );
    const shimmer =
      0.5 +
      0.5 *
        Math.cos(
          tSec * (16.2 * clampedRate) - i * 0.92 + profile.spectralSeed * 7.3
        );

    const rawLevel =
      phraseEnvelope *
        (formantCenter *
          (0.62 + 0.52 * profile.vowelEnergy) *
          (0.58 + 0.42 * harmonicWave) +
          upperFormant *
            (0.42 + 0.68 * profile.fricativeEnergy) *
            (0.45 + 0.55 * shimmer)) +
      0.08 * (1 - symPos * 0.55);

    const clamped = Number(Math.max(0.06, Math.min(0.98, rawLevel)).toFixed(4));
    bands.push(clamped);
    sumSq += clamped * clamped;
    if (clamped > peak) peak = clamped;
  }

  const rmsLevel = Number(Math.min(1, Math.sqrt(sumSq / bandCount)).toFixed(4));

  const waveform: number[] = [];
  for (let i = 0; i < wavePoints; i += 1) {
    const u = i / (wavePoints - 1);
    const windowHann = Math.sin(u * Math.PI);
    const f1 = Math.sin(
      u * Math.PI * 6 + tSec * 14 * clampedRate + profile.spectralSeed * 6.28
    );
    const f2 = Math.sin(
      u * Math.PI * 13 - tSec * 21 * clampedRate + profile.spectralSeed * 11.1
    );
    const f3 = Math.cos(u * Math.PI * 21 + tSec * 29 * clampedRate);
    const sample =
      windowHann *
      phraseEnvelope *
      (0.55 * profile.vowelEnergy * f1 +
        0.3 * f2 +
        0.22 * profile.fricativeEnergy * f3);
    waveform.push(Number(Math.max(-1, Math.min(1, sample)).toFixed(4)));
  }

  return {
    bands,
    waveform,
    rmsLevel,
    peakLevel: Number(peak.toFixed(4)),
    isIdle: false,
  };
}

export interface SpatialAudioPosition {
  distanceMeters: number;
  bearingDeg: number;
  relativeAzimuthDeg: number; // -180..+180 (+90 = Right/East, -90 = Left/West, 0 = Ahead/North)
  cardinalDirection: string;
  pannerX: number; // Web Audio PannerNode X (+Right / -Left)
  pannerY: number; // Web Audio PannerNode Y (+Up)
  pannerZ: number; // Web Audio PannerNode Z (-Ahead / +Behind)
  stereoPan: number; // -1 (Full Left) .. +1 (Full Right)
  distanceAttenuation: number; // 0.22..1.0 gain multiplier
  lowpassCutoffHz: number; // 1200..7800 Hz atmospheric air absorption
  spatialLabel: string;
}

/**
 * Maps a landmark's GPS coordinates relative to the user's current GPS position
 * (and optional compass heading) into 3D Web Audio API HRTF PannerNode coordinates,
 * stereo pan balance, inverse-distance attenuation, and atmospheric lowpass cutoff.
 */
export function computeSpatialAudioCoordinates(
  userLocation: GeoPoint,
  landmarkLocation: GeoPoint,
  listenerHeadingDeg = 0
): SpatialAudioPosition {
  const distanceMeters = Math.round(
    calculateHaversineDistanceMeters(userLocation, landmarkLocation)
  );
  const bearingResult = calculateCompassBearing(userLocation, landmarkLocation);
  const bearingDeg = Math.round(((bearingResult.degrees % 360) + 360) % 360) % 360;

  // Compute signed relative azimuth in [-180, +180]
  const normalizedHeading = ((listenerHeadingDeg % 360) + 360) % 360;
  let relativeAzimuthDeg = bearingDeg - normalizedHeading;
  if (relativeAzimuthDeg > 180) relativeAzimuthDeg -= 360;
  if (relativeAzimuthDeg < -180) relativeAzimuthDeg += 360;
  relativeAzimuthDeg = Math.round(relativeAzimuthDeg);

  const cardinalDirection = bearingResult.cardinal;

  const distanceText =
    distanceMeters >= 1000
      ? `${(distanceMeters / 1000).toFixed(2)}km`
      : `${distanceMeters}m`;

  // On-site centered acoustic presence when within 15m of the landmark
  if (distanceMeters <= 15) {
    return {
      distanceMeters,
      bearingDeg,
      relativeAzimuthDeg: 0,
      cardinalDirection,
      pannerX: 0,
      pannerY: 0.4,
      pannerZ: -1.0,
      stereoPan: 0,
      distanceAttenuation: 1,
      lowpassCutoffHz: 7800,
      spatialLabel: `On-Site Center · ${distanceMeters}m`,
    };
  }

  // Compress real-world city distances (15m..2500m) logarithmically into Web Audio acoustic meters (1.2m..14m)
  const acousticRadius = Math.min(
    14,
    1.2 + Math.log1p(distanceMeters / 90) * 3.6
  );
  const azRad = (relativeAzimuthDeg * Math.PI) / 180;

  // Web Audio right-handed coordinate space: +X Right, +Y Up, -Z Forward
  const pannerX = Number((Math.sin(azRad) * acousticRadius).toFixed(3));
  const pannerZ = Number((-Math.cos(azRad) * acousticRadius).toFixed(3));
  const pannerY = Number(
    Math.max(0.15, 0.85 - Math.min(distanceMeters, 1800) / 3000).toFixed(3)
  );

  // Stereo pan scales smoothly with azimuth and softens slightly when very close
  const distancePanWeight = Math.min(1, distanceMeters / 80);
  const stereoPan = Number(
    Math.max(-1, Math.min(1, Math.sin(azRad) * distancePanWeight)).toFixed(3)
  );

  // Inverse-distance perceptual loudness attenuation (kept audible down to 0.22 across city distances)
  const distanceAttenuation = Number(
    Math.max(0.22, Math.min(1, 1 / (1 + distanceMeters / 520))).toFixed(3)
  );

  // Atmospheric high-frequency air absorption (warmer when farther away)
  const lowpassCutoffHz = Math.round(
    Math.max(1200, Math.min(7800, 7800 * Math.pow(distanceAttenuation, 0.95)))
  );

  let sideLabel = 'Ahead';
  if (Math.abs(relativeAzimuthDeg) <= 22) {
    sideLabel = 'Ahead';
  } else if (Math.abs(relativeAzimuthDeg) >= 158) {
    sideLabel = 'Behind';
  } else if (relativeAzimuthDeg > 22 && relativeAzimuthDeg < 115) {
    sideLabel = 'Right';
  } else if (relativeAzimuthDeg >= 115) {
    sideLabel = 'Rear-Right';
  } else if (relativeAzimuthDeg < -22 && relativeAzimuthDeg > -115) {
    sideLabel = 'Left';
  } else {
    sideLabel = 'Rear-Left';
  }

  return {
    distanceMeters,
    bearingDeg,
    relativeAzimuthDeg,
    cardinalDirection,
    pannerX,
    pannerY,
    pannerZ,
    stereoPan,
    distanceAttenuation,
    lowpassCutoffHz,
    spatialLabel: `${sideLabel} · ${distanceText} ${cardinalDirection}`,
  };
}

export type ClevelandSeasonId = 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER';

export interface ClevelandHourlyClimatePoint {
  hour24: number;
  hourLabel: string;
  avgTempF: number;
  avgPrecipProb: number;
  avgWindMph: number;
  comfortScore: number; // 0..100 historical visitability index
  isOptimalWindow: boolean;
  windowTag: string;
}

export interface BestTimeOfDaySummary {
  season: ClevelandSeasonId;
  seasonLabel: string;
  peakComfortHourLabel: string;
  peakComfortScore: number;
  morningWindowLabel: string;
  eveningWindowLabel: string;
  recommendedSummary: string;
}

/**
 * Generates Cleveland's historical NOAA-grounded hourly climate averages (6 AM – 10 PM)
 * adjusted for the landmark's micro-climate (Lake Erie shoreline breeze vs. urban canyon/valley)
 * to highlight the best times of day to visit.
 */
export function buildClevelandHistoricalClimateProfile(
  landmark: LandmarkBlueprint,
  season: ClevelandSeasonId
): ClevelandHourlyClimatePoint[] {
  const isLakefront =
    landmark.districtId === 'north-coast-harbor' ||
    landmark.id === 'rock-hall' ||
    landmark.id === 'harbor-lighthouse';
  const isValleyBridge = landmark.id === 'guardians-of-traffic';

  const SEASON_BASE: Record<
    ClevelandSeasonId,
    { lowF: number; highF: number; basePrecip: number; baseWind: number }
  > = {
    SPRING: { lowF: 43, highF: 59, basePrecip: 24, baseWind: 11.5 },
    SUMMER: { lowF: 64, highF: 81, basePrecip: 16, baseWind: 8.5 },
    AUTUMN: { lowF: 47, highF: 63, basePrecip: 18, baseWind: 10.2 },
    WINTER: { lowF: 25, highF: 36, basePrecip: 28, baseWind: 13.8 },
  };

  const cfg = SEASON_BASE[season];
  const points: ClevelandHourlyClimatePoint[] = [];

  for (let hour24 = 6; hour24 <= 22; hour24 += 1) {
    // Diurnal temperature curve peaks around 15:00 (3 PM)
    const diurnal = Math.sin(((hour24 - 6) / 16) * Math.PI * 0.92);
    const lakeTempMod = isLakefront ? (season === 'SUMMER' ? -2.2 : -1.4) : 0;
    const avgTempF = Number(
      (cfg.lowF + (cfg.highF - cfg.lowF) * diurnal + lakeTempMod).toFixed(1)
    );

    // Afternoon convective showers nudge precip chance slightly higher 13:00–16:00
    const afternoonShowerBump =
      hour24 >= 13 && hour24 <= 16 ? (season === 'SUMMER' ? 11 : 6) : 0;
    const morningCalmBonus = hour24 >= 8 && hour24 <= 11 ? -5 : 0;
    const goldenHourBonus = hour24 >= 17 && hour24 <= 19 ? -4 : 0;
    const avgPrecipProb = Math.max(
      6,
      Math.min(
        48,
        Math.round(cfg.basePrecip + afternoonShowerBump + morningCalmBonus + goldenHourBonus)
      )
    );

    // Lake Erie sea/land breeze builds lightly midday and settles toward sunset
    const windDiurnal = hour24 >= 12 && hour24 <= 16 ? 2.4 : hour24 >= 18 ? -1.4 : -0.6;
    const microWind = isLakefront ? 2.8 : isValleyBridge ? 1.8 : -0.8;
    const avgWindMph = Number(
      Math.max(4.5, cfg.baseWind + windDiurnal + microWind).toFixed(1)
    );

    // Ideal comfort centers around 64°F, low precip, gentle wind, and soft morning/golden hour glare
    const tempIdealDelta = Math.abs(avgTempF - 64);
    const tempScore = Math.max(20, 100 - tempIdealDelta * 1.45);
    const precipPenalty = avgPrecipProb * 0.85;
    const windPenalty = Math.max(0, avgWindMph - 8) * 1.6;
    const glareBonus =
      (hour24 >= 8 && hour24 <= 11) || (hour24 >= 17 && hour24 <= 19) ? 9 : 0;

    const comfortScore = Math.round(
      Math.max(25, Math.min(98, tempScore - precipPenalty * 0.45 - windPenalty + glareBonus))
    );

    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    const hourLabel = `${hour12} ${period}`;

    const isOptimalWindow =
      (hour24 >= 8 && hour24 <= 11) || (hour24 >= 17 && hour24 <= 19);

    let windowTag = 'Midday Trail';
    if (hour24 < 8) windowTag = 'Early Dawn';
    else if (hour24 >= 8 && hour24 <= 11) windowTag = 'Optimal Morning Light';
    else if (hour24 >= 17 && hour24 <= 19) windowTag = 'Golden Hour Photography';
    else if (hour24 >= 20) windowTag = 'Illuminated Skyline Evening';

    points.push({
      hour24,
      hourLabel,
      avgTempF,
      avgPrecipProb,
      avgWindMph,
      comfortScore,
      isOptimalWindow,
      windowTag,
    });
  }

  return points;
}

export function getBestTimesOfDaySummary(
  landmark: LandmarkBlueprint,
  season: ClevelandSeasonId,
  points: ClevelandHourlyClimatePoint[]
): BestTimeOfDaySummary {
  const SEASON_LABELS: Record<ClevelandSeasonId, string> = {
    SPRING: 'Spring (Apr–May)',
    SUMMER: 'Summer (Jun–Aug)',
    AUTUMN: 'Autumn (Sep–Nov)',
    WINTER: 'Winter (Dec–Mar)',
  };

  const peak = [...points].sort((a, b) => b.comfortScore - a.comfortScore)[0] || {
    hourLabel: '9 AM',
    comfortScore: 86,
  };

  const isHarbor =
    landmark.districtId === 'north-coast-harbor' ||
    landmark.id === 'rock-hall' ||
    landmark.id === 'harbor-lighthouse';

  return {
    season,
    seasonLabel: SEASON_LABELS[season],
    peakComfortHourLabel: peak.hourLabel,
    peakComfortScore: peak.comfortScore,
    morningWindowLabel: '8 AM – 11 AM (Crisp Sightlines, Calm Winds)',
    eveningWindowLabel: isHarbor
      ? '5 PM – 8 PM (Lake Erie Sunset & Spire Reflections)'
      : '4 PM – 7 PM (Warm Masonry Shadows & Low Glare)',
    recommendedSummary: `Best historical visit comfort for ${landmark.shortTitle} in ${SEASON_LABELS[season]} peaks around ${peak.hourLabel} (${peak.comfortScore}/100 index) with gentler Lake Erie winds during morning (8–11 AM) and golden-hour (5–7 PM) windows.`,
  };
}

export interface NextLandmarkCompassState {
  currentLandmarkId: string;
  nextLandmark: LandmarkBlueprint;
  distanceMeters: number;
  walkingMinutes: number;
  targetBearingDeg: number;
  targetCardinal: string;
  alignment: CompassSightlineAlignment;
}

/**
 * Resolves the next landmark in the walking path sequence after `selectedLandmark`
 * (wrapping cleanly from the final stop back to Stop 01).
 */
export function resolveNextWalkingLandmark(
  selectedLandmark: LandmarkBlueprint,
  landmarks: LandmarkBlueprint[]
): LandmarkBlueprint {
  const ordered = [...landmarks].sort((a, b) => a.walkingOrder - b.walkingOrder);
  if (ordered.length === 0) return selectedLandmark;
  const idx = ordered.findIndex((l) => l.id === selectedLandmark.id);
  if (idx < 0) return ordered[0];
  return ordered[(idx + 1) % ordered.length];
}

/**
 * Computes the transparent 3D top-right compass needle state guiding the user from their
 * current GPS coordinates toward the next landmark along the walking path.
 */
export function computeNextLandmarkCompassState(params: {
  walkerPosition: GeoPoint;
  selectedLandmark: LandmarkBlueprint;
  landmarks: LandmarkBlueprint[];
  gyro: GyroOrientationInput;
  liveLocationsById?: Record<string, GeoPoint | undefined>;
}): NextLandmarkCompassState {
  const nextLandmark = resolveNextWalkingLandmark(
    params.selectedLandmark,
    params.landmarks
  );
  const nextCoords =
    params.liveLocationsById?.[nextLandmark.id] || nextLandmark.tourAnchor;
  const distanceMeters = calculateHaversineDistanceMeters(
    params.walkerPosition,
    nextCoords
  );
  const walkingMinutes = estimateWalkingMinutes(distanceMeters, 2);
  const bearing = calculateCompassBearing(params.walkerPosition, nextCoords);

  const alignment = computeGyroCompassAlignment({
    gyro: params.gyro,
    targetBearingDeg: bearing.degrees,
    targetLandmarkTitle: nextLandmark.shortTitle,
    alignmentThresholdDeg: 12,
  });

  return {
    currentLandmarkId: params.selectedLandmark.id,
    nextLandmark,
    distanceMeters,
    walkingMinutes,
    targetBearingDeg: bearing.degrees,
    targetCardinal: bearing.cardinal,
    alignment,
  };
}

export type DistrictSoundscapeId = 'CITY' | 'HARBOR' | 'INDUSTRIAL';

export interface DistrictSoundscapeProfile {
  id: DistrictSoundscapeId;
  title: string;
  districtLabel: string;
  description: string;
  chordFrequenciesHz: number[];
  noiseFilterType: 'lowpass' | 'bandpass';
  noiseCutoffHz: number;
  noiseGain: number;
  lfoRateHz: number;
  accentCueLabel: string;
  accentFreqHz: number;
}

/**
 * Maps any Cleveland walking district ID to its dynamic Web Audio API procedural soundscape.
 */
export function getDistrictSoundscapeProfile(
  districtId: string
): DistrictSoundscapeProfile {
  if (districtId === 'north-coast-harbor') {
    return {
      id: 'HARBOR',
      title: 'Lake Erie Shoreline & Harbor',
      districtLabel: 'North Coast Harbor',
      description:
        'Rolling Lake Erie breakwater surf swells, coastal breeze shimmer, and distant West Pierhead foghorn resonance.',
      chordFrequenciesHz: [130.81, 196.0, 293.66], // C3, G3, D4 open waterfront chord
      noiseFilterType: 'lowpass',
      noiseCutoffHz: 520,
      noiseGain: 0.14,
      lfoRateHz: 0.14,
      accentCueLabel: 'Breakwall Foghorn Harmonics',
      accentFreqHz: 98.0,
    };
  }

  if (districtId === 'ohio-city-bridges') {
    return {
      id: 'INDUSTRIAL',
      title: 'Industrial Cuyahoga Valley & Bridges',
      districtLabel: 'Cuyahoga Valley & Hope Bridge',
      description:
        'Deep steel-truss valley resonance, Cuyahoga industrial mill hum, and rhythmic masonry bridge acoustic pulse.',
      chordFrequenciesHz: [82.41, 123.47, 164.81], // E2, B2, E3 deep steel valley fifths
      noiseFilterType: 'bandpass',
      noiseCutoffHz: 290,
      noiseGain: 0.16,
      lfoRateHz: 0.36,
      accentCueLabel: 'Steel Truss & Mill Resonance',
      accentFreqHz: 110.0,
    };
  }

  // Default: downtown-public-square -> City
  return {
    id: 'CITY',
    title: 'City Center & Public Square',
    districtLabel: 'Public Square & Euclid Corridor',
    description:
      'Warm downtown avenue murmur filtered beneath sandstone facades paired with subtle Terminal Tower bronze civic chimes.',
    chordFrequenciesHz: [146.83, 220.0, 329.63], // D3, A3, E4 civic harmonic drone
    noiseFilterType: 'bandpass',
    noiseCutoffHz: 680,
    noiseGain: 0.11,
    lfoRateHz: 0.22,
    accentCueLabel: 'Terminal Tower Civic Chime',
    accentFreqHz: 587.33,
  };
}

export function createDefaultModelVisibility(
  landmarks: LandmarkBlueprint[]
): Record<string, boolean> {
  const vis: Record<string, boolean> = {
    'walking-trail': true,
    'city-trees': true,
  };
  landmarks.forEach((lm) => {
    vis[lm.id] = true;
  });
  return vis;
}

export function countVisibleLandmarkModels(
  landmarks: LandmarkBlueprint[],
  visibility: Record<string, boolean>
): { visibleCount: number; totalCount: number } {
  const totalCount = landmarks.length;
  const visibleCount = landmarks.filter((lm) => visibility[lm.id] !== false).length;
  return { visibleCount, totalCount };
}

/**
 * Returns a visibility map with every 3D landmark model, walking trail,
 * and skyline context tree set to hidden (`false`).
 */
export function createClearedModelVisibility(
  landmarks: LandmarkBlueprint[]
): Record<string, boolean> {
  const vis: Record<string, boolean> = {
    'walking-trail': false,
    'city-trees': false,
  };
  landmarks.forEach((lm) => {
    vis[lm.id] = false;
  });
  return vis;
}

/**
 * Returns true when every landmark 3D model, walking trail, and skyline tree is hidden.
 */
export function areAllModelsHidden(
  landmarks: LandmarkBlueprint[],
  visibility: Record<string, boolean>
): boolean {
  if (visibility['walking-trail'] !== false || visibility['city-trees'] !== false) {
    return false;
  }
  return landmarks.every((lm) => visibility[lm.id] === false);
}

export interface TemporaryLiveLocationShareLink {
  url: string;
  landmarkId: string;
  landmarkTitle: string;
  walkerPosition: GeoPoint;
  coordinatesLabel: string;
  token: string;
  ttlMinutes: number;
  createdAtMs: number;
  expiresAtMs: number;
  expiresAtIso: string;
}

export interface ParsedLiveLocationShareParams {
  landmark: LandmarkBlueprint;
  walkerPosition: GeoPoint;
  token: string;
  expiresAtMs: number;
  isExpired: boolean;
}

/**
 * Generates a short share token and builds a temporary shareable URL
 * encoding the active landmark ID, walker coordinates, and TTL expiry.
 */
export function buildTemporaryLiveLocationShareLink(params: {
  landmarkId: string;
  landmarkTitle: string;
  walkerPosition: GeoPoint;
  baseUrl?: string;
  ttlMinutes?: number;
  nowMs?: number;
  token?: string;
}): TemporaryLiveLocationShareLink {
  const ttlMinutes = Math.max(1, Math.min(1440, Math.round(params.ttlMinutes ?? 30)));
  const createdAtMs =
    typeof params.nowMs === 'number' && Number.isFinite(params.nowMs)
      ? Math.round(params.nowMs)
      : Date.now();
  const expiresAtMs = createdAtMs + ttlMinutes * 60 * 1000;

  const rawToken =
    params.token && params.token.trim().length > 0
      ? params.token.trim()
      : `clv-${createdAtMs.toString(36).slice(-5)}-${Math.random()
          .toString(36)
          .slice(2, 7)}`;

  const lat = Number(params.walkerPosition.lat.toFixed(6));
  const lng = Number(params.walkerPosition.lng.toFixed(6));
  const latHemisphere = lat >= 0 ? 'N' : 'S';
  const lngHemisphere = lng <= 0 ? 'W' : 'E';
  const coordinatesLabel = `${Math.abs(lat).toFixed(4)}°${latHemisphere}, ${Math.abs(
    lng
  ).toFixed(4)}°${lngHemisphere}`;

  const rawBase = (params.baseUrl || 'https://clevetour3d.app/').trim();
  const cleanBase = rawBase.split('?')[0].split('#')[0] || 'https://clevetour3d.app/';

  const query = new URLSearchParams({
    liveLocation: '1',
    landmark: params.landmarkId,
    lat: lat.toFixed(6),
    lng: lng.toFixed(6),
    expiresAt: String(expiresAtMs),
    token: rawToken,
  });

  return {
    url: `${cleanBase}?${query.toString()}`,
    landmarkId: params.landmarkId,
    landmarkTitle: params.landmarkTitle,
    walkerPosition: { lat, lng },
    coordinatesLabel,
    token: rawToken,
    ttlMinutes,
    createdAtMs,
    expiresAtMs,
    expiresAtIso: new Date(expiresAtMs).toISOString(),
  };
}

/**
 * Parses and validates an incoming temporary live-location share query string.
 * Returns null if the query string does not represent a live-location share link
 * or contains invalid landmark/coordinate parameters.
 */
export function parseTemporaryLiveLocationShareParams(
  search: string,
  landmarks: LandmarkBlueprint[],
  nowMs: number = Date.now()
): ParsedLiveLocationShareParams | null {
  if (!search || !search.trim()) return null;

  const normalizedSearch = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalizedSearch);

  if (params.get('liveLocation') !== '1') return null;

  const landmarkId = params.get('landmark')?.trim() || '';
  const landmark = landmarks.find((lm) => lm.id === landmarkId);
  if (!landmark) return null;

  const lat = Number(params.get('lat'));
  const lng = Number(params.get('lng'));
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  const expiresAtMs = Number(params.get('expiresAt'));
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return null;
  }

  const token = (params.get('token') || '').trim() || 'shared';

  return {
    landmark,
    walkerPosition: { lat, lng },
    token,
    expiresAtMs,
    isExpired: nowMs > expiresAtMs,
  };
}

export interface OfflineDistrictBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface OfflineTileStreetSegment {
  id: string;
  label: string;
  kind: 'arterial' | 'promenade' | 'bridge';
  points: GeoPoint[];
}

export interface OfflineTileWaterFeature {
  id: string;
  label: string;
  kind: 'lake' | 'river';
  points: GeoPoint[];
}

export interface OfflineDistrictStoredTile {
  z: number;
  x: number;
  y: number;
  tileKey: string;
  rect: { x: number; y: number; width: number; height: number };
}

export interface OfflineDistrictSnapshotStreet {
  id: string;
  label: string;
  kind: 'arterial' | 'promenade' | 'bridge';
  polylinePoints: string;
  labelPos: { x: number; y: number };
}

export interface OfflineDistrictSnapshotWater {
  id: string;
  label: string;
  kind: 'lake' | 'river';
  svgPoints: string;
  labelPos: { x: number; y: number };
}

export interface OfflineDistrictSnapshotPin {
  landmark: LandmarkBlueprint;
  x: number;
  y: number;
  isSelected: boolean;
  distanceFromWalkerMeters: number;
  bearingCardinal: string;
}

export interface OfflineDistrictSnapshotModel {
  districtId: string;
  districtName: string;
  pack: OfflineDistrictPack;
  isPackCachedLocally: boolean;
  bounds: OfflineDistrictBounds;
  zoomLevel: number;
  storedTiles: OfflineDistrictStoredTile[];
  svgWidth: number;
  svgHeight: number;
  streets: OfflineDistrictSnapshotStreet[];
  waterFeatures: OfflineDistrictSnapshotWater[];
  landmarkPins: OfflineDistrictSnapshotPin[];
  districtTrailPoints: string;
  walkerPin: { x: number; y: number; inDistrictViewport: boolean };
  activeVectorLine: { x1: number; y1: number; x2: number; y2: number } | null;
  scaleBar: { meters: number; label: string; pixelWidth: number };
  tileCacheSummary: string;
}

interface StoredDistrictTileGeometry {
  bounds: OfflineDistrictBounds;
  zoomLevel: number;
  streets: OfflineTileStreetSegment[];
  waterFeatures: OfflineTileWaterFeature[];
}

const STORED_DISTRICT_TILE_DATA: Record<string, StoredDistrictTileGeometry> = {
  'downtown-public-square': {
    bounds: {
      minLat: 41.4955,
      maxLat: 41.5032,
      minLng: -81.6982,
      maxLng: -81.6858,
    },
    zoomLevel: 16,
    waterFeatures: [
      {
        id: 'cuyahoga-downtown-bend',
        label: 'Cuyahoga River',
        kind: 'river',
        points: [
          { lat: 41.4962, lng: -81.6981 },
          { lat: 41.4979, lng: -81.6976 },
          { lat: 41.4998, lng: -81.6979 },
        ],
      },
    ],
    streets: [
      {
        id: 'euclid-ave',
        label: 'Euclid Ave',
        kind: 'arterial',
        points: [
          { lat: 41.4991, lng: -81.6942 },
          { lat: 41.4997, lng: -81.6904 },
          { lat: 41.5003, lng: -81.6862 },
        ],
      },
      {
        id: 'superior-ave',
        label: 'Superior Ave',
        kind: 'arterial',
        points: [
          { lat: 41.4989, lng: -81.6976 },
          { lat: 41.5002, lng: -81.6938 },
          { lat: 41.5011, lng: -81.6864 },
        ],
      },
      {
        id: 'ontario-st',
        label: 'Ontario St',
        kind: 'arterial',
        points: [
          { lat: 41.4960, lng: -81.6933 },
          { lat: 41.4992, lng: -81.6935 },
          { lat: 41.5026, lng: -81.6937 },
        ],
      },
      {
        id: 'huron-rd',
        label: 'W Huron Rd',
        kind: 'promenade',
        points: [
          { lat: 41.4979, lng: -81.6966 },
          { lat: 41.4984, lng: -81.6937 },
          { lat: 41.4987, lng: -81.6905 },
        ],
      },
      {
        id: 'e9th-st',
        label: 'E 9th St',
        kind: 'arterial',
        points: [
          { lat: 41.4961, lng: -81.6876 },
          { lat: 41.5001, lng: -81.6879 },
          { lat: 41.5029, lng: -81.6881 },
        ],
      },
    ],
  },
  'north-coast-harbor': {
    bounds: {
      minLat: 41.5026,
      maxLat: 41.5122,
      minLng: -81.7052,
      maxLng: -81.6898,
    },
    zoomLevel: 16,
    waterFeatures: [
      {
        id: 'lake-erie-shoreline',
        label: 'Lake Erie Shoreline',
        kind: 'lake',
        points: [
          { lat: 41.5062, lng: -81.7052 },
          { lat: 41.5078, lng: -81.7002 },
          { lat: 41.5091, lng: -81.6952 },
          { lat: 41.5106, lng: -81.6898 },
          { lat: 41.5122, lng: -81.6898 },
          { lat: 41.5122, lng: -81.7052 },
        ],
      },
      {
        id: 'cuyahoga-harbor-mouth',
        label: 'Cuyahoga Mouth',
        kind: 'river',
        points: [
          { lat: 41.5027, lng: -81.7026 },
          { lat: 41.5046, lng: -81.7020 },
          { lat: 41.5064, lng: -81.7016 },
        ],
      },
    ],
    streets: [
      {
        id: 'erieside-ave',
        label: 'Erieside Ave',
        kind: 'promenade',
        points: [
          { lat: 41.5050, lng: -81.7010 },
          { lat: 41.5068, lng: -81.6980 },
          { lat: 41.5083, lng: -81.6946 },
          { lat: 41.5094, lng: -81.6904 },
        ],
      },
      {
        id: 'n-marginal-rd',
        label: 'N Marginal Rd',
        kind: 'arterial',
        points: [
          { lat: 41.5046, lng: -81.6994 },
          { lat: 41.5064, lng: -81.6952 },
          { lat: 41.5082, lng: -81.6902 },
        ],
      },
      {
        id: 'e9th-pier',
        label: 'E 9th Pier Promenade',
        kind: 'promenade',
        points: [
          { lat: 41.5032, lng: -81.6938 },
          { lat: 41.5066, lng: -81.6946 },
          { lat: 41.5095, lng: -81.6956 },
        ],
      },
      {
        id: 'breakwall-walk',
        label: 'West Pierhead Breakwall',
        kind: 'bridge',
        points: [
          { lat: 41.5044, lng: -81.7024 },
          { lat: 41.5052, lng: -81.7012 },
          { lat: 41.5065, lng: -81.7002 },
        ],
      },
    ],
  },
  'ohio-city-bridges': {
    bounds: {
      minLat: 41.4815,
      maxLat: 41.4918,
      minLng: -81.7076,
      maxLng: -81.6908,
    },
    zoomLevel: 16,
    waterFeatures: [
      {
        id: 'cuyahoga-valley-channel',
        label: 'Cuyahoga River Valley',
        kind: 'river',
        points: [
          { lat: 41.4916, lng: -81.6986 },
          { lat: 41.4886, lng: -81.6954 },
          { lat: 41.4854, lng: -81.6938 },
          { lat: 41.4818, lng: -81.6931 },
        ],
      },
    ],
    streets: [
      {
        id: 'hope-memorial-bridge',
        label: 'Hope Memorial Bridge',
        kind: 'bridge',
        points: [
          { lat: 41.4892, lng: -81.6915 },
          { lat: 41.4888, lng: -81.6958 },
          { lat: 41.4879, lng: -81.7008 },
          { lat: 41.4864, lng: -81.7031 },
        ],
      },
      {
        id: 'w25th-st',
        label: 'W 25th St',
        kind: 'arterial',
        points: [
          { lat: 41.4914, lng: -81.7031 },
          { lat: 41.4864, lng: -81.7031 },
          { lat: 41.4820, lng: -81.7031 },
        ],
      },
      {
        id: 'lorain-ave',
        label: 'Lorain Ave',
        kind: 'arterial',
        points: [
          { lat: 41.4833, lng: -81.7072 },
          { lat: 41.4847, lng: -81.7031 },
          { lat: 41.4872, lng: -81.6988 },
        ],
      },
      {
        id: 'carnegie-promenade',
        label: 'Carnegie Ave',
        kind: 'promenade',
        points: [
          { lat: 41.4896, lng: -81.6910 },
          { lat: 41.4890, lng: -81.6946 },
        ],
      },
    ],
  },
};

/**
 * Converts a WGS84 latitude/longitude coordinate into Web Mercator slippy-map tile coordinates (x, y) at zoom `z`.
 */
export function latLngToWebMercatorTile(
  lat: number,
  lng: number,
  zoom: number
): { z: number; x: number; y: number } {
  const z = Math.max(0, Math.min(20, Math.round(zoom)));
  const n = Math.pow(2, z);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { z, x, y };
}

/**
 * Converts Web Mercator tile (x, y, z) back to its northwest corner lat/lng coordinate.
 */
function webMercatorTileToLatLng(x: number, y: number, z: number): GeoPoint {
  const n = Math.pow(2, z);
  const lng = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

/**
 * Projects a WGS84 point into static SVG viewport coordinates within `bounds`.
 */
export function projectGeoPointToDistrictSnapshotSvg(
  point: GeoPoint,
  bounds: OfflineDistrictBounds,
  width = 640,
  height = 360,
  padding = 28
): { x: number; y: number } {
  const innerW = Math.max(1, width - padding * 2);
  const innerH = Math.max(1, height - padding * 2);
  const lngSpan = Math.max(0.0001, bounds.maxLng - bounds.minLng);
  const latSpan = Math.max(0.0001, bounds.maxLat - bounds.minLat);

  const x = padding + ((point.lng - bounds.minLng) / lngSpan) * innerW;
  const y = padding + ((bounds.maxLat - point.lat) / latSpan) * innerH;
  return {
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
  };
}

/**
 * Builds a complete, static offline district map snapshot model from stored tile data
 * for the selected landmark's district.
 */
export function buildOfflineDistrictSnapshot(params: {
  selectedLandmark: LandmarkBlueprint;
  landmarks: LandmarkBlueprint[];
  packs: OfflineDistrictPack[];
  downloadedPackIds: string[];
  walkerPosition: GeoPoint;
  svgWidth?: number;
  svgHeight?: number;
}): OfflineDistrictSnapshotModel {
  const svgWidth = params.svgWidth ?? 640;
  const svgHeight = params.svgHeight ?? 360;
  const padding = 28;

  const pack =
    params.packs.find((p) => p.id === params.selectedLandmark.districtId) ||
    params.packs.find((p) =>
      p.landmarkIds.includes(params.selectedLandmark.id)
    ) ||
    params.packs[0];

  const districtId = pack.id;
  const tileGeo =
    STORED_DISTRICT_TILE_DATA[districtId] ||
    STORED_DISTRICT_TILE_DATA['downtown-public-square'];

  const { bounds, zoomLevel } = tileGeo;
  const isPackCachedLocally = params.downloadedPackIds.includes(pack.id);

  // Enumerate stored z16 Web Mercator tiles covering the district bounds
  const nwTile = latLngToWebMercatorTile(bounds.maxLat, bounds.minLng, zoomLevel);
  const seTile = latLngToWebMercatorTile(bounds.minLat, bounds.maxLng, zoomLevel);
  const storedTiles: OfflineDistrictStoredTile[] = [];
  for (let tx = nwTile.x; tx <= seTile.x; tx++) {
    for (let ty = nwTile.y; ty <= seTile.y; ty++) {
      const tileNw = webMercatorTileToLatLng(tx, ty, zoomLevel);
      const tileSe = webMercatorTileToLatLng(tx + 1, ty + 1, zoomLevel);
      const p1 = projectGeoPointToDistrictSnapshotSvg(
        tileNw,
        bounds,
        svgWidth,
        svgHeight,
        padding
      );
      const p2 = projectGeoPointToDistrictSnapshotSvg(
        tileSe,
        bounds,
        svgWidth,
        svgHeight,
        padding
      );
      storedTiles.push({
        z: zoomLevel,
        x: tx,
        y: ty,
        tileKey: `z${zoomLevel}/${tx}/${ty}`,
        rect: {
          x: p1.x,
          y: p1.y,
          width: Math.max(1, Number((p2.x - p1.x).toFixed(1))),
          height: Math.max(1, Number((p2.y - p1.y).toFixed(1))),
        },
      });
    }
  }

  const streets: OfflineDistrictSnapshotStreet[] = tileGeo.streets.map((st) => {
    const projected = st.points.map((pt) =>
      projectGeoPointToDistrictSnapshotSvg(pt, bounds, svgWidth, svgHeight, padding)
    );
    const mid = projected[Math.floor(projected.length / 2)] || { x: 0, y: 0 };
    return {
      id: st.id,
      label: st.label,
      kind: st.kind,
      polylinePoints: projected.map((p) => `${p.x},${p.y}`).join(' '),
      labelPos: { x: mid.x, y: Number((mid.y - 7).toFixed(1)) },
    };
  });

  const waterFeatures: OfflineDistrictSnapshotWater[] = tileGeo.waterFeatures.map(
    (wf) => {
      const projected = wf.points.map((pt) =>
        projectGeoPointToDistrictSnapshotSvg(
          pt,
          bounds,
          svgWidth,
          svgHeight,
          padding
        )
      );
      const avgX =
        projected.reduce((acc, p) => acc + p.x, 0) / Math.max(1, projected.length);
      const avgY =
        projected.reduce((acc, p) => acc + p.y, 0) / Math.max(1, projected.length);
      return {
        id: wf.id,
        label: wf.label,
        kind: wf.kind,
        svgPoints: projected.map((p) => `${p.x},${p.y}`).join(' '),
        labelPos: {
          x: Number(avgX.toFixed(1)),
          y: Number(avgY.toFixed(1)),
        },
      };
    }
  );

  const districtLandmarks = params.landmarks
    .filter(
      (lm) => lm.districtId === districtId || pack.landmarkIds.includes(lm.id)
    )
    .sort((a, b) => a.walkingOrder - b.walkingOrder);

  const landmarkPins: OfflineDistrictSnapshotPin[] = districtLandmarks.map(
    (lm) => {
      const pt = projectGeoPointToDistrictSnapshotSvg(
        lm.tourAnchor,
        bounds,
        svgWidth,
        svgHeight,
        padding
      );
      return {
        landmark: lm,
        x: pt.x,
        y: pt.y,
        isSelected: lm.id === params.selectedLandmark.id,
        distanceFromWalkerMeters: calculateHaversineDistanceMeters(
          params.walkerPosition,
          lm.tourAnchor
        ),
        bearingCardinal: calculateCompassBearing(
          params.walkerPosition,
          lm.tourAnchor
        ).cardinal,
      };
    }
  );

  const districtTrailPoints = landmarkPins
    .map((pin) => `${pin.x},${pin.y}`)
    .join(' ');

  const inDistrictViewport =
    params.walkerPosition.lat >= bounds.minLat - 0.0015 &&
    params.walkerPosition.lat <= bounds.maxLat + 0.0015 &&
    params.walkerPosition.lng >= bounds.minLng - 0.0015 &&
    params.walkerPosition.lng <= bounds.maxLng + 0.0015;

  const rawWalkerPt = projectGeoPointToDistrictSnapshotSvg(
    params.walkerPosition,
    bounds,
    svgWidth,
    svgHeight,
    padding
  );
  const clampedWalkerPt = {
    x: Math.max(18, Math.min(svgWidth - 18, rawWalkerPt.x)),
    y: Math.max(18, Math.min(svgHeight - 18, rawWalkerPt.y)),
    inDistrictViewport,
  };

  const selectedPin = landmarkPins.find((p) => p.isSelected);
  const activeVectorLine =
    selectedPin && inDistrictViewport
      ? {
          x1: clampedWalkerPt.x,
          y1: clampedWalkerPt.y,
          x2: selectedPin.x,
          y2: selectedPin.y,
        }
      : null;

  // Compute physical 250m scale bar length in SVG pixels
  const midLat = (bounds.minLat + bounds.maxLat) / 2;
  const spanMeters = calculateHaversineDistanceMeters(
    { lat: midLat, lng: bounds.minLng },
    { lat: midLat, lng: bounds.maxLng }
  );
  const innerW = svgWidth - padding * 2;
  const scaleMeters = 250;
  const pixelWidth = Math.max(
    40,
    Math.min(180, Math.round((scaleMeters / Math.max(1, spanMeters)) * innerW))
  );

  return {
    districtId,
    districtName: pack.name,
    pack,
    isPackCachedLocally,
    bounds,
    zoomLevel,
    storedTiles,
    svgWidth,
    svgHeight,
    streets,
    waterFeatures,
    landmarkPins,
    districtTrailPoints,
    walkerPin: clampedWalkerPt,
    activeVectorLine,
    scaleBar: {
      meters: scaleMeters,
      label: `${scaleMeters} m`,
      pixelWidth,
    },
    tileCacheSummary: `${storedTiles.length} stored z${zoomLevel} tiles · ${pack.vectorTilesMb} MB vector bundle`,
  };
}

export interface ARBreadcrumbNode {
  id: string;
  stepIndex: number;
  totalSteps: number;
  fraction: number;
  isDestination: boolean;
  scenePosition3D: [number, number, number];
  geoPosition: { lat: number; lng: number; altitudeMeters: number };
  distanceRemainingMeters: number;
  label: string;
}

export interface ARBreadcrumbTrailModel {
  fromLandmarkId: string;
  toLandmark: LandmarkBlueprint;
  distanceMeters: number;
  walkingMinutes: number;
  bearingDeg: number;
  cardinal: string;
  waypoints: ARBreadcrumbNode[];
}

export interface ViewportWaypointProjection {
  x: number;
  y: number;
  isOnScreen: boolean;
  isBehindCamera: boolean;
  arrowRotationDeg: number;
}

/**
 * Generates an ordered series of AR breadcrumb waypoints (3D scene + WGS84 geo altitude)
 * guiding the user from the active landmark toward the next walking landmark in the itinerary.
 */
export function buildARBreadcrumbTrail(params: {
  currentLandmark: LandmarkBlueprint;
  landmarks: LandmarkBlueprint[];
  walkerPosition?: GeoPoint;
  liveLocationsById?: Record<string, GeoPoint | undefined>;
  stepCount?: number;
}): ARBreadcrumbTrailModel {
  const { currentLandmark, landmarks } = params;
  const toLandmark = resolveNextWalkingLandmark(currentLandmark, landmarks);
  const stepCount = Math.max(2, Math.min(8, Math.round(params.stepCount ?? 4)));

  const startGeo =
    params.walkerPosition ||
    params.liveLocationsById?.[currentLandmark.id] ||
    currentLandmark.tourAnchor;
  const endGeo =
    params.liveLocationsById?.[toLandmark.id] || toLandmark.tourAnchor;

  const distanceMeters = calculateHaversineDistanceMeters(startGeo, endGeo);
  const walkingMinutes = estimateWalkingMinutes(distanceMeters, 2);
  const bearing = calculateCompassBearing(startGeo, endGeo);

  const [sx, sy, sz] = currentLandmark.scenePosition3D;
  const [ex, ey, ez] = toLandmark.scenePosition3D;

  const waypoints: ARBreadcrumbNode[] = [];
  for (let i = 1; i <= stepCount; i++) {
    const fraction = i / stepCount;
    const isDestination = i === stepCount;

    const px = Number((sx + (ex - sx) * fraction).toFixed(3));
    const pz = Number((sz + (ez - sz) * fraction).toFixed(3));
    const baseY = sy + (ey - sy) * fraction;
    const py = isDestination
      ? Number(Math.max(5.5, ey + 6.5).toFixed(3))
      : Number((baseY + 2.4 + Math.sin(fraction * Math.PI) * 1.4).toFixed(3));

    const lat = Number(
      (startGeo.lat + (endGeo.lat - startGeo.lat) * fraction).toFixed(6)
    );
    const lng = Number(
      (startGeo.lng + (endGeo.lng - startGeo.lng) * fraction).toFixed(6)
    );
    const altitudeMeters = Math.round(24 + fraction * 44);
    const distanceRemainingMeters = Math.max(
      0,
      Math.round(distanceMeters * (1 - fraction))
    );

    waypoints.push({
      id: `breadcrumb-${currentLandmark.id}-to-${toLandmark.id}-${i}`,
      stepIndex: i,
      totalSteps: stepCount,
      fraction: Number(fraction.toFixed(3)),
      isDestination,
      scenePosition3D: [px, py, pz],
      geoPosition: { lat, lng, altitudeMeters },
      distanceRemainingMeters,
      label: isDestination
        ? `Stop 0${toLandmark.walkingOrder}: ${toLandmark.shortTitle}`
        : `${distanceRemainingMeters}m to ${toLandmark.shortTitle}`,
    });
  }

  return {
    fromLandmarkId: currentLandmark.id,
    toLandmark,
    distanceMeters,
    walkingMinutes,
    bearingDeg: bearing.degrees,
    cardinal: bearing.cardinal,
    waypoints,
  };
}

/**
 * Projects a 3D NDC point onto viewport pixel bounds, clamping off-screen or behind-camera
 * targets cleanly onto the padded viewport perimeter with an accurate directional arrow angle.
 */
export function projectWaypointToViewportBounds(params: {
  ndcX: number;
  ndcY: number;
  inFront: boolean;
  width: number;
  height: number;
  marginX?: number;
  marginYTop?: number;
  marginYBottom?: number;
}): ViewportWaypointProjection {
  const width = Math.max(240, params.width);
  const height = Math.max(240, params.height);
  const marginX = Math.min(width * 0.35, params.marginX ?? 116);
  const marginYTop = Math.min(height * 0.35, params.marginYTop ?? 148);
  const marginYBottom = Math.min(height * 0.35, params.marginYBottom ?? 192);

  const rawSx = (params.ndcX * 0.5 + 0.5) * width;
  const rawSy = (-(params.ndcY * 0.5) + 0.5) * height;

  const isOnScreen =
    params.inFront &&
    rawSx >= marginX &&
    rawSx <= width - marginX &&
    rawSy >= marginYTop &&
    rawSy <= height - marginYBottom;

  const cx = width / 2;
  const cy = height / 2;
  // Flip vector if behind camera so edge indicator points toward turning direction
  const dx = params.inFront ? rawSx - cx : -(rawSx - cx);
  const dy = params.inFront ? rawSy - cy : -(rawSy - cy);

  const arrowRotationDeg =
    Math.hypot(dx, dy) < 0.001
      ? 0
      : Math.round((Math.atan2(dx, -dy) * 180) / Math.PI);

  if (isOnScreen) {
    return {
      x: Math.round(rawSx),
      y: Math.round(rawSy),
      isOnScreen: true,
      isBehindCamera: false,
      arrowRotationDeg,
    };
  }

  const halfW = Math.max(12, width / 2 - marginX);
  const minY = marginYTop;
  const maxY = Math.max(minY + 12, height - marginYBottom);
  const halfHTop = Math.max(12, cy - minY);
  const halfHBottom = Math.max(12, maxY - cy);

  let scale = 1;
  if (Math.abs(dx) > 0.001) {
    scale = Math.min(scale, halfW / Math.abs(dx));
  }
  if (dy < -0.001) {
    scale = Math.min(scale, halfHTop / Math.abs(dy));
  } else if (dy > 0.001) {
    scale = Math.min(scale, halfHBottom / Math.abs(dy));
  }

  // Push all the way to the boundary if behind camera or outside bounds
  if (!params.inFront || scale === 1) {
    const maxScaleX = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
    const maxScaleY =
      dy < -0.001
        ? halfHTop / Math.abs(dy)
        : dy > 0.001
        ? halfHBottom / Math.abs(dy)
        : Number.POSITIVE_INFINITY;
    const edgeScale = Math.min(maxScaleX, maxScaleY);
    scale = Number.isFinite(edgeScale) ? edgeScale : 1;
  }

  const clampedX = Math.max(marginX, Math.min(width - marginX, cx + dx * scale));
  const clampedY = Math.max(minY, Math.min(maxY, cy + dy * scale));

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
    isOnScreen: false,
    isBehindCamera: !params.inFront,
    arrowRotationDeg,
  };
}

export interface LandmarkDailyWeatherForecastDay {
  dayIndex: 0 | 1 | 2;
  dayLabel: string;
  dateLabel: string;
  highTempF: number;
  lowTempF: number;
  precipitationProbabilityPercent: number;
  windSpeedMph: number;
  weatherCode: number;
  condition: WmoWeatherDescriptor;
}

export interface Landmark3DayWeatherOutlook {
  landmarkId: string;
  landmarkTitle: string;
  districtName: string;
  latitude: number;
  longitude: number;
  elevationMeters: number;
  season: ClevelandSeasonId;
  seasonLabel: string;
  microClimateLabel: string;
  climateNote: string;
  days: LandmarkDailyWeatherForecastDay[];
}

/**
 * Maps a Date (defaults to now) to Cleveland's meteorological season.
 */
export function getClevelandSeasonFromDate(
  date: Date = new Date()
): ClevelandSeasonId {
  const month = date.getMonth(); // 0 = Jan ... 11 = Dec
  if (month >= 2 && month <= 4) return 'SPRING';
  if (month >= 5 && month <= 7) return 'SUMMER';
  if (month >= 8 && month <= 10) return 'AUTUMN';
  return 'WINTER';
}

const SEASON_DISPLAY_LABELS: Record<ClevelandSeasonId, string> = {
  SPRING: 'Spring',
  SUMMER: 'Summer',
  AUTUMN: 'Autumn',
  WINTER: 'Winter',
};

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Computes a deterministic 3-day high/low temperature and condition outlook
 * for a landmark's exact Cleveland coordinates and micro-climate using the
 * NOAA-grounded Cleveland historical climate profile.
 */
export function buildLandmark3DayWeatherForecast(
  landmark: LandmarkBlueprint,
  options?: {
    season?: ClevelandSeasonId;
    referenceDate?: Date;
  }
): Landmark3DayWeatherOutlook {
  const referenceDate = options?.referenceDate ?? new Date();
  const season = options?.season ?? getClevelandSeasonFromDate(referenceDate);
  const hourly = buildClevelandHistoricalClimateProfile(landmark, season);

  const temps = hourly.map((p) => p.avgTempF);
  const baseLowF = Math.min(...temps);
  const baseHighF = Math.max(...temps);
  const avgPrecip =
    hourly.reduce((sum, p) => sum + p.avgPrecipProb, 0) / Math.max(1, hourly.length);
  const avgWind =
    hourly.reduce((sum, p) => sum + p.avgWindMph, 0) / Math.max(1, hourly.length);

  const isLakefront =
    landmark.districtId === 'north-coast-harbor' ||
    landmark.id === 'rock-hall' ||
    landmark.id === 'harbor-lighthouse';
  const isValleyBridge = landmark.id === 'guardians-of-traffic';
  const isMarketCorridor = landmark.id === 'west-side-market';

  // Fine-grained elevation & latitude adjustment from landmark tourAnchor
  const elevationDeltaF = -((landmark.tourAnchor.elevationMeters - 190) * 0.04);
  const lakeLatitudeCoolingF =
    (landmark.tourAnchor.lat - 41.498) * (season === 'SUMMER' ? -110 : -55);

  const microClimateLabel = isLakefront
    ? 'Lake Erie Shoreline Micro-Climate'
    : isValleyBridge
    ? 'Cuyahoga Valley Bridge Corridor'
    : isMarketCorridor
    ? 'Ohio City Elevated Terrace'
    : 'Downtown Civic Heat-Island Core';

  const climateNote = isLakefront
    ? 'Lake Erie onshore winds cool daytime peaks slightly and lift shoreline mist & gust potential.'
    : isValleyBridge
    ? 'Exposed river-valley span funnels crosswinds and cools overnight lows slightly below downtown streets.'
    : isMarketCorridor
    ? 'West-side ridge experiences crisp morning breezes with clear architectural visibility.'
    : 'Dense limestone & masonry blocks buffer lake gusts and hold slightly warmer afternoon highs.';

  // Deterministic 3-day synoptic curve anchored around the landmark's climate profile
  const dayProfiles = [
    { tempShiftF: 1.4, lowShiftF: 0.6, precipShift: -4, windShiftMph: -1.1 },
    { tempShiftF: -1.1, lowShiftF: -0.8, precipShift: 9, windShiftMph: 2.2 },
    { tempShiftF: 2.3, lowShiftF: 1.0, precipShift: -6, windShiftMph: -0.4 },
  ];

  // Subtle stop-specific offset so consecutive landmarks show realistic local variation
  const orderPhase = ((landmark.walkingOrder % 3) - 1) * 0.7;

  const days: LandmarkDailyWeatherForecastDay[] = ([0, 1, 2] as const).map((dayIdx) => {
    const targetDate = new Date(referenceDate.getTime());
    targetDate.setDate(referenceDate.getDate() + dayIdx);

    const dayLabel =
      dayIdx === 0
        ? 'Today'
        : dayIdx === 1
        ? 'Tomorrow'
        : WEEKDAY_SHORT[targetDate.getDay()];
    const dateLabel = `${MONTH_SHORT[targetDate.getMonth()]} ${targetDate.getDate()}`;

    const profile = dayProfiles[dayIdx];
    const lakePrecipBoost = isLakefront ? 6 : isValleyBridge ? 2 : 0;
    const precipProb = Math.max(
      5,
      Math.min(
        78,
        Math.round(avgPrecip + profile.precipShift + lakePrecipBoost + (dayIdx === 1 ? 4 : 0))
      )
    );

    const windSpeedMph = Number(
      Math.max(
        4.0,
        avgWind + profile.windShiftMph + (isLakefront ? 1.8 : isValleyBridge ? 1.2 : -0.4)
      ).toFixed(1)
    );

    const rawHighF = Math.round(
      baseHighF + profile.tempShiftF + elevationDeltaF + lakeLatitudeCoolingF + orderPhase
    );
    const overnightDropOffset = isLakefront ? 2.5 : isValleyBridge ? 4.2 : 3.2;
    const rawLowF = Math.round(
      baseLowF - overnightDropOffset + profile.lowShiftF + elevationDeltaF * 0.6
    );
    const highTempF = Math.max(rawHighF, rawLowF + 6);
    const lowTempF = Math.min(rawLowF, highTempF - 6);

    let weatherCode = 1; // Partly Cloudy default
    if (season === 'WINTER' && precipProb >= 30 && highTempF <= 38) {
      weatherCode = 71; // Lake-Effect Snow Flurries
    } else if (precipProb >= 38) {
      weatherCode = 63; // Steady Rain Showers
    } else if (precipProb >= 29) {
      weatherCode = 51; // Light Drizzle
    } else if (precipProb >= 23) {
      weatherCode = isLakefront ? 45 : 3; // Lakefront Mist & Fog vs Overcast Canopy
    } else if (precipProb <= 14) {
      weatherCode = 0; // Clear Lake Erie Sky
    } else {
      weatherCode = 2; // Partly Cloudy
    }

    return {
      dayIndex: dayIdx,
      dayLabel,
      dateLabel,
      highTempF,
      lowTempF,
      precipitationProbabilityPercent: precipProb,
      windSpeedMph,
      weatherCode,
      condition: describeWmoWeatherCode(weatherCode),
    };
  });

  return {
    landmarkId: landmark.id,
    landmarkTitle: landmark.shortTitle,
    districtName: landmark.districtName,
    latitude: landmark.tourAnchor.lat,
    longitude: landmark.tourAnchor.lng,
    elevationMeters: landmark.tourAnchor.elevationMeters,
    season,
    seasonLabel: SEASON_DISPLAY_LABELS[season],
    microClimateLabel,
    climateNote,
    days,
  };
}

export interface UiModalToggleSummaryInput {
  walkTelemetryModalOpen?: boolean;
  quizModalOpen: boolean;
  arShareModalOpen: boolean;
  liveLocationModalOpen: boolean;
  factDialogOpen: boolean;
  modelVisibilityDrawerOpen: boolean;
  arLensActive: boolean;
  arWaypointsEnabled: boolean;
  gyroCompassVisible: boolean;
  magnifierActive: boolean;
  cleanMode: boolean;
}

export interface UiModalStatusSummary {
  activeModalCount: number;
  hasAnyOpenModal: boolean;
  activeOverlayCount: number;
}

/**
 * Summarizes currently open UI modals/dialogs and active AR HUD overlays
 * for the header hamburger toggles menu.
 */
export function summarizeUiModalStates(
  input: UiModalToggleSummaryInput
): UiModalStatusSummary {
  const modalFlags = [
    Boolean(input.walkTelemetryModalOpen),
    input.quizModalOpen,
    input.arShareModalOpen,
    input.liveLocationModalOpen,
    input.factDialogOpen,
    input.modelVisibilityDrawerOpen,
  ];
  const overlayFlags = input.cleanMode
    ? []
    : [
        input.arLensActive,
        input.arWaypointsEnabled,
        input.gyroCompassVisible,
        input.magnifierActive,
      ];

  const activeModalCount = modalFlags.filter(Boolean).length;
  const activeOverlayCount = overlayFlags.filter(Boolean).length;

  return {
    activeModalCount,
    hasAnyOpenModal: activeModalCount > 0,
    activeOverlayCount,
  };
}













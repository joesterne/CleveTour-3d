import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHaversineDistanceMeters,
  calculateCompassBearing,
  estimateWalkingMinutes,
  evaluateProximityGeofences,
  interpolateTrailPosition,
  calculateOfflinePackStats,
  filterARFactsByEra,
  generateViroReactSceneCode,
  evaluatePassportBadges,
  detectNewlyUnlockedBadges,
  buildLandmarkNarrationScript,
  convertFahrenheitToCelsius,
  formatTemperatureDisplay,
  describeWmoWeatherCode,
  evaluateWalkingPreparationAdvisory,
  parseOpenMeteoForecastResponse,
  buildHapticFeedbackPulse,
  triggerDeviceHapticFeedback,
  computeLandmarkSightlineBearing,
  computeGyroCompassAlignment,
  buildARDiscoverySharePayload,
  buildGoogle3DCameraPreset,
  computeARFactGeoAltitudePoint,
  buildGoogle3DWalkingCorridorCoordinates,
  analyzeWordPhoneticProfile,
  resolveActiveNarrationWord,
  computeSpeechVisualizerFrame,
  computeSpatialAudioCoordinates,
  scoreLandmarkQuizAttempt,
  buildClevelandHistoricalClimateProfile,
  getBestTimesOfDaySummary,
  resolveNextWalkingLandmark,
  computeNextLandmarkCompassState,
  getDistrictSoundscapeProfile,
  createDefaultModelVisibility,
  createClearedModelVisibility,
  areAllModelsHidden,
  countVisibleLandmarkModels,
  buildTemporaryLiveLocationShareLink,
  parseTemporaryLiveLocationShareParams,
  latLngToWebMercatorTile,
  projectGeoPointToDistrictSnapshotSvg,
  buildOfflineDistrictSnapshot,
  buildARBreadcrumbTrail,
  projectWaypointToViewportBounds,
  getClevelandSeasonFromDate,
  buildLandmark3DayWeatherForecast,
  summarizeUiModalStates,
} from './tourLogic';
import {
  CLEVELAND_LANDMARKS,
  LANDMARK_HISTORICAL_QUIZZES,
  OFFLINE_DISTRICT_PACKS,
  CLEVELAND_PASSPORT_BADGES,
} from '../data/clevelandLandmarks';

test('calculateHaversineDistanceMeters computes accurate distance between Terminal Tower and The Arcade', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0].tourAnchor;
  const theArcade = CLEVELAND_LANDMARKS[1].tourAnchor;
  const distance = calculateHaversineDistanceMeters(terminalTower, theArcade);
  // ~330m straight-line distance across Public Square / Euclid Ave
  assert.ok(distance > 250 && distance < 450, `Expected ~330m, got ${distance}m`);
});

test('calculateCompassBearing returns NE bearing from Terminal Tower to The Arcade', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0].tourAnchor;
  const theArcade = CLEVELAND_LANDMARKS[1].tourAnchor;
  const bearing = calculateCompassBearing(terminalTower, theArcade);
  assert.equal(bearing.cardinal, 'NE');
  assert.ok(bearing.degrees >= 35 && bearing.degrees <= 75);
});

test('estimateWalkingMinutes calculates pedestrian walk time with Naismith elevation adjustment', () => {
  assert.equal(estimateWalkingMinutes(0), 0);
  assert.equal(estimateWalkingMinutes(450, 5), 6);
  assert.equal(estimateWalkingMinutes(950, 0), 12);
});

test('evaluateProximityGeofences triggers push notification only when inside geofence and not yet notified', () => {
  const nearRockHall = { lat: 41.5082, lng: -81.6951 };
  const alertsFirst = evaluateProximityGeofences(
    nearRockHall,
    CLEVELAND_LANDMARKS,
    [],
    180
  );
  assert.equal(alertsFirst.length, 1);
  assert.equal(alertsFirst[0].landmarkId, 'rock-hall');
  assert.ok(alertsFirst[0].distanceMeters < 100);

  // Deduplication check when already notified
  const alertsSecond = evaluateProximityGeofences(
    nearRockHall,
    CLEVELAND_LANDMARKS,
    ['rock-hall'],
    180
  );
  assert.equal(alertsSecond.length, 0);
});

test('interpolateTrailPosition smoothly interpolates coordinates along the Cleveland walking path', () => {
  const startStep = interpolateTrailPosition(CLEVELAND_LANDMARKS, 0);
  assert.equal(startStep.nearestLandmarkId, 'terminal-tower');

  const midStep = interpolateTrailPosition(CLEVELAND_LANDMARKS, 2.1);
  assert.equal(midStep.nearestLandmarkId, 'rock-hall');
  assert.ok(midStep.position.lat > 41.5);
});

test('calculateOfflinePackStats computes MB totals and landmark offline coverage accurately', () => {
  const stats = calculateOfflinePackStats(
    OFFLINE_DISTRICT_PACKS,
    ['downtown-public-square', 'ohio-city-bridges'],
    CLEVELAND_LANDMARKS.length
  );
  assert.equal(stats.offlineLandmarksCovered, 4);
  assert.equal(stats.coveragePercent, 67);
  assert.equal(stats.isLandmarkAvailableOffline('terminal-tower'), true);
  assert.equal(stats.isLandmarkAvailableOffline('rock-hall'), false);
  assert.ok(stats.downloadedMb > 50);
});

test('filterARFactsByEra filters historical facts by year slider and category', () => {
  const facts = CLEVELAND_LANDMARKS[0].arFacts; // 1930, 1931, 1894
  const pre1900 = filterARFactsByEra(facts, 1900, 'ALL');
  assert.equal(pre1900.length, 1);
  assert.equal(pre1900[0].year, 1894);

  const engOnly = filterARFactsByEra(facts, 2026, 'Engineering');
  assert.equal(engOnly.length, 1);
  assert.equal(engOnly[0].year, 1930);
});

test('generateViroReactSceneCode outputs valid ViroARSceneNavigator and ViroNode JSX for landmark', () => {
  const code = generateViroReactSceneCode(CLEVELAND_LANDMARKS[4]); // Guardians of Traffic
  assert.ok(code.includes('ViroARSceneNavigator'));
  assert.ok(code.includes('Guardians of Traffic'));
  assert.ok(code.includes('1932 Berea Stone Carving'));
});

test('evaluatePassportBadges calculates district sticker unlocks and visual progress percentages accurately', () => {
  // 1 of 2 visited in Downtown district -> 17% overall, 50% Downtown badge, 0 unlocked
  const initialProgress = evaluatePassportBadges(
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES,
    ['terminal-tower']
  );
  assert.equal(initialProgress.visitedLandmarksCount, 1);
  assert.equal(initialProgress.totalLandmarks, 6);
  assert.equal(initialProgress.overallProgressPercent, 17);
  assert.equal(initialProgress.unlockedBadgesCount, 0);
  assert.equal(initialProgress.badges[0].progressPercent, 50);
  assert.equal(initialProgress.badges[0].isUnlocked, false);
  assert.deepEqual(initialProgress.badges[0].missingLandmarkIds, ['the-arcade']);

  // Visit both landmarks in Downtown district -> Downtown sticker unlocks!
  const downtownProgress = evaluatePassportBadges(
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES,
    ['terminal-tower', 'the-arcade']
  );
  assert.equal(downtownProgress.visitedLandmarksCount, 2);
  assert.equal(downtownProgress.overallProgressPercent, 33);
  assert.equal(downtownProgress.unlockedBadgesCount, 1);
  assert.equal(downtownProgress.districtBadgesUnlockedCount, 1);
  assert.equal(downtownProgress.badges[0].isUnlocked, true);
  assert.equal(downtownProgress.badges[0].progressPercent, 100);
  assert.equal(downtownProgress.explorerRankTitle, 'District Heritage Pioneer');

  // Visit all 6 landmarks -> All 3 district stickers + Grand Laureate sticker unlock (4 of 4)
  const fullProgress = evaluatePassportBadges(
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES,
    CLEVELAND_LANDMARKS.map((l) => l.id)
  );
  assert.equal(fullProgress.overallProgressPercent, 100);
  assert.equal(fullProgress.unlockedBadgesCount, 4);
  assert.equal(fullProgress.districtBadgesUnlockedCount, 3);
  assert.equal(fullProgress.explorerRankTitle, 'Grand Cleveland Heritage Laureate');
});

test('detectNewlyUnlockedBadges identifies only newly unlocked district or master stickers on state transition', () => {
  const newlyUnlocked = detectNewlyUnlockedBadges(
    ['terminal-tower'],
    ['terminal-tower', 'the-arcade'],
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES
  );
  assert.equal(newlyUnlocked.length, 1);
  assert.equal(newlyUnlocked[0].id, 'badge-downtown-public-square');

  // Completing the final landmark unlocks both the 3rd district badge AND the Grand Master Crest
  const masterUnlock = detectNewlyUnlockedBadges(
    [
      'terminal-tower',
      'the-arcade',
      'rock-hall',
      'harbor-lighthouse',
      'guardians-of-traffic',
    ],
    [
      'terminal-tower',
      'the-arcade',
      'rock-hall',
      'harbor-lighthouse',
      'guardians-of-traffic',
      'west-side-market',
    ],
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES
  );
  assert.equal(masterUnlock.length, 2);
  assert.deepEqual(
    masterUnlock.map((b) => b.id),
    ['badge-ohio-city-bridges', 'badge-cleveland-grand-laureate']
  );
});

test('buildLandmarkNarrationScript generates complete spoken history script for landmark and individual facts', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0];
  const fullPayload = buildLandmarkNarrationScript(terminalTower);
  assert.equal(fullPayload.landmarkId, 'terminal-tower');
  assert.equal(fullPayload.factCount, 3);
  assert.ok(fullPayload.spokenText.includes('Terminal Tower'));
  assert.ok(fullPayload.spokenText.includes('52 Stories Over the Cuyahoga Valley'));
  assert.ok(fullPayload.spokenText.includes('Great Lakes Maritime Strobe'));
  assert.ok(fullPayload.spokenText.includes("Soldiers' and Sailors' Monument"));
  assert.ok(fullPayload.estimatedDurationSeconds >= 20);

  const singleFactPayload = buildLandmarkNarrationScript(
    terminalTower,
    terminalTower.arFacts[0]
  );
  assert.equal(singleFactPayload.factId, 'tt-fact-1');
  assert.equal(singleFactPayload.factCount, 1);
  assert.ok(singleFactPayload.spokenText.includes('1930 Dedication'));
  assert.ok(singleFactPayload.spokenText.includes('Height: 215.8m'));
});

test('describeWmoWeatherCode and formatTemperatureDisplay map weather codes and convert units accurately', () => {
  assert.equal(convertFahrenheitToCelsius(32), 0);
  assert.equal(convertFahrenheitToCelsius(68), 20);
  assert.equal(formatTemperatureDisplay(59, 'F'), '59°F');
  assert.equal(formatTemperatureDisplay(59, 'C'), '15°C');

  const clear = describeWmoWeatherCode(0);
  assert.equal(clear.label, 'Clear Lake Erie Sky');
  assert.equal(clear.iconCategory, 'SUN');
  assert.equal(clear.isPrecipitation, false);

  const rain = describeWmoWeatherCode(63);
  assert.equal(rain.label, 'Steady Rain Showers');
  assert.equal(rain.iconCategory, 'RAIN');
  assert.equal(rain.isPrecipitation, true);
});

test('evaluateWalkingPreparationAdvisory produces tailored Cleveland walking advisories for rain, wind, cold, and mild conditions', () => {
  const optimal = evaluateWalkingPreparationAdvisory({
    temperatureF: 65,
    apparentTemperatureF: 64,
    windSpeedMph: 7,
    precipitationProbabilityPercent: 10,
    weatherCode: 1,
    isLakefrontDistrict: false,
  });
  assert.equal(optimal.walkabilityRating, 'Optimal Walking Conditions');
  assert.equal(optimal.badgeTone, 'emerald');
  assert.ok(optimal.walkabilityScore >= 85);

  const rainy = evaluateWalkingPreparationAdvisory({
    temperatureF: 52,
    apparentTemperatureF: 49,
    windSpeedMph: 14,
    precipitationProbabilityPercent: 75,
    weatherCode: 61,
    isLakefrontDistrict: false,
  });
  assert.equal(rainy.walkabilityRating, 'Wet Pavement — Waterproof Gear');
  assert.ok(rainy.clothingTip.includes('The Arcade'));

  const lakefrontWind = evaluateWalkingPreparationAdvisory({
    temperatureF: 58,
    apparentTemperatureF: 55,
    windSpeedMph: 16,
    precipitationProbabilityPercent: 15,
    weatherCode: 2,
    isLakefrontDistrict: true,
  });
  assert.equal(lakefrontWind.walkabilityRating, 'Breezy Lakefront — Layer Up');
  assert.equal(lakefrontWind.badgeTone, 'amber');
});

test('parseOpenMeteoForecastResponse normalizes Open-Meteo JSON into ClevelandWeatherSnapshot with 4-hour walking window', () => {
  const sampleApiPayload = {
    latitude: 41.4984,
    longitude: -81.6937,
    current: {
      time: '2026-11-18T11:00',
      temperature_2m: 48.4,
      apparent_temperature: 43.2,
      relative_humidity_2m: 68,
      precipitation: 0,
      weather_code: 2,
      wind_speed_10m: 12.6,
      wind_direction_10m: 315,
      wind_gusts_10m: 18.2,
      is_day: 1,
    },
    hourly: {
      time: [
        '2026-11-18T10:00',
        '2026-11-18T11:00',
        '2026-11-18T12:00',
        '2026-11-18T13:00',
        '2026-11-18T14:00',
      ],
      temperature_2m: [46.1, 48.4, 50.2, 51.8, 51.0],
      precipitation_probability: [10, 15, 20, 25, 20],
      wind_speed_10m: [11.0, 12.6, 13.4, 14.1, 13.0],
      weather_code: [1, 2, 2, 3, 2],
    },
  };

  const parsed = parseOpenMeteoForecastResponse(sampleApiPayload);
  assert.equal(parsed.temperatureF, 48);
  assert.equal(parsed.apparentTemperatureF, 43);
  assert.equal(parsed.windCardinal, 'NW');
  assert.equal(parsed.condition.label, 'Partly Cloudy');
  assert.equal(parsed.hourlyForecast.length, 4);
  assert.equal(parsed.hourlyForecast[0].hourLabel, 'Now');
  assert.equal(parsed.hourlyForecast[1].hourLabel, '12 PM');
  assert.equal(parsed.precipitationProbabilityPercent, 15);
});

test('buildHapticFeedbackPulse and triggerDeviceHapticFeedback generate distinct Vibration API patterns for landmark arrival, badge unlock, and proximity alerts', () => {
  const recordedPatterns: Array<number | number[]> = [];
  const mockVibrate = (pattern: number | number[]) => {
    recordedPatterns.push(pattern);
    return true;
  };

  // 1. Landmark Arrival pulse ([35, 45, 55])
  const arrivalPulse = buildHapticFeedbackPulse(
    'LANDMARK_ARRIVAL',
    'The Arcade Cleveland',
    '2026-11-18T12:00:00Z'
  );
  assert.deepEqual(arrivalPulse.patternMs, [35, 45, 55]);
  assert.equal(arrivalPulse.totalDurationMs, 135);
  assert.equal(arrivalPulse.label, 'Landmark Arrival Pulse');
  assert.equal(arrivalPulse.patternNotation, '35ms · 45ms gap · 55ms');

  const arrivalResult = triggerDeviceHapticFeedback(
    arrivalPulse,
    true,
    mockVibrate
  );
  assert.equal(arrivalResult.didVibrate, true);
  assert.equal(arrivalResult.apiSupported, true);
  assert.deepEqual(recordedPatterns[0], [35, 45, 55]);

  // 2. Passport Badge Unlocked pulse ([50, 40, 50, 40, 110])
  const badgePulse = buildHapticFeedbackPulse(
    'BADGE_UNLOCKED',
    'Public Square Pioneer',
    '2026-11-18T12:01:00Z'
  );
  assert.deepEqual(badgePulse.patternMs, [50, 40, 50, 40, 110]);
  assert.equal(badgePulse.totalDurationMs, 290);
  const badgeResult = triggerDeviceHapticFeedback(
    badgePulse,
    true,
    mockVibrate
  );
  assert.equal(badgeResult.didVibrate, true);
  assert.deepEqual(recordedPatterns[1], [50, 40, 50, 40, 110]);

  // 3. Proximity Geofence Notification pulse ([25, 35, 25])
  const proximityPulse = buildHapticFeedbackPulse(
    'PROXIMITY_NOTIFICATION',
    'Rock & Roll Hall of Fame (45m)',
    '2026-11-18T12:02:00Z'
  );
  assert.deepEqual(proximityPulse.patternMs, [25, 35, 25]);
  assert.equal(proximityPulse.totalDurationMs, 85);
  const proximityResult = triggerDeviceHapticFeedback(
    proximityPulse,
    true,
    mockVibrate
  );
  assert.equal(proximityResult.didVibrate, true);
  assert.deepEqual(recordedPatterns[2], [25, 35, 25]);

  // 4. Disabled haptics suppresses navigator.vibrate call
  const mutedResult = triggerDeviceHapticFeedback(
    arrivalPulse,
    false,
    mockVibrate
  );
  assert.equal(mutedResult.didVibrate, false);
  assert.equal(recordedPatterns.length, 3);
});

test('computeLandmarkSightlineBearing and computeGyroCompassAlignment calculate 3D compass needle angles and sightline lock accurately', () => {
  const arcadeSight = computeLandmarkSightlineBearing(CLEVELAND_LANDMARKS[1]); // The Arcade (48° NE)
  assert.equal(arcadeSight.targetBearingDeg, 48);
  assert.equal(arcadeSight.targetTitle, 'The Arcade Cleveland');

  // Case 1: Phone gyroscope alpha = 312° -> compass heading = (360 - 312) = 48° NE -> exact sightline lock!
  const locked = computeGyroCompassAlignment({
    gyro: { alpha: 312, beta: 60, gamma: 10 },
    targetBearingDeg: arcadeSight.targetBearingDeg,
    targetLandmarkTitle: arcadeSight.targetTitle,
  });
  assert.equal(locked.deviceHeadingDeg, 48);
  assert.equal(locked.deviceCardinal, 'NE');
  assert.equal(locked.relativeNeedleAngleDeg, 0);
  assert.equal(locked.isAligned, true);
  assert.ok(locked.alignmentInstruction.includes('LOCKED ON SIGHTLINE'));
  assert.ok(locked.pitchTiltDeg >= 18 && locked.pitchTiltDeg <= 56);
  assert.equal(locked.rollTiltDeg, 5);

  // Case 2: Phone facing 10° N while target is 48° NE -> need to rotate 38° Right (CW)
  const offRight = computeGyroCompassAlignment({
    gyro: { alpha: 350, beta: 45, gamma: -12 },
    targetBearingDeg: 48,
    targetLandmarkTitle: 'The Arcade Cleveland',
  });
  assert.equal(offRight.deviceHeadingDeg, 10);
  assert.equal(offRight.relativeNeedleAngleDeg, 38);
  assert.equal(offRight.isAligned, false);
  assert.ok(offRight.alignmentInstruction.includes('Rotate 38° Right (CW)'));

  // Case 3: iOS webkitCompassHeading override across 0°/360° wrap-around (facing 15° N, target 335° NNW -> -40° Left CCW)
  const wrapLeft = computeGyroCompassAlignment({
    gyro: { alpha: 0, beta: 50, gamma: 0, webkitCompassHeading: 15 },
    targetBearingDeg: 335,
    targetLandmarkTitle: 'Rock & Roll Hall of Fame',
  });
  assert.equal(wrapLeft.deviceHeadingDeg, 15);
  assert.equal(wrapLeft.relativeNeedleAngleDeg, -40);
  assert.equal(wrapLeft.isAligned, false);
  assert.ok(wrapLeft.alignmentInstruction.includes('Rotate 40° Left (CCW)'));
});

test('buildARDiscoverySharePayload generates social media intent URLs and formatted 3D AR sightline caption', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0];
  const fact = terminalTower.arFacts[0];
  const payload = buildARDiscoverySharePayload({
    landmark: terminalTower,
    fact,
    cameraHeadingDeg: 142,
    baseUrl: 'https://clevetour3d.app',
  });

  assert.equal(payload.landmarkId, 'terminal-tower');
  assert.equal(payload.factId, 'tt-fact-1');
  assert.equal(payload.cameraHeadingDeg, 142);
  assert.equal(payload.cameraCardinal, 'SE');
  assert.ok(payload.shareText.includes('Terminal Tower'));
  assert.ok(payload.shareText.includes('52 Stories Over the Cuyahoga Valley'));
  assert.ok(payload.shareText.includes('Sightline 142° SE'));
  assert.ok(payload.platformUrls.X_TWITTER.startsWith('https://twitter.com/intent/tweet?'));
  assert.ok(payload.platformUrls.FACEBOOK.startsWith('https://www.facebook.com/sharer/sharer.php?'));
  assert.ok(payload.platformUrls.LINKEDIN.startsWith('https://www.linkedin.com/sharing/share-offsite/?'));
  assert.ok(payload.platformUrls.REDDIT.startsWith('https://www.reddit.com/submit?'));
  assert.ok(payload.platformUrls.EMAIL.startsWith('mailto:?subject='));
});

test('buildGoogle3DCameraPreset, computeARFactGeoAltitudePoint, and buildGoogle3DWalkingCorridorCoordinates compute Google Maps 3D and Google Earth coordinates accurately', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0];
  const cameraPreset = buildGoogle3DCameraPreset(terminalTower);

  assert.equal(cameraPreset.center.lat, 41.4984);
  assert.equal(cameraPreset.center.lng, -81.6937);
  assert.equal(cameraPreset.center.altitude, 286); // 201m ASL + 85m offset
  assert.equal(cameraPreset.range, 460);
  assert.equal(cameraPreset.tilt, 67.5);
  assert.equal(cameraPreset.heading, 142);
  assert.ok(cameraPreset.googleEarthUrl.startsWith('https://earth.google.com/web/@41.498400,-81.693700'));
  assert.ok(cameraPreset.googleMaps3DUrl.startsWith('https://www.google.com/maps/@41.498400,-81.693700'));

  const factPin = computeARFactGeoAltitudePoint(
    terminalTower,
    terminalTower.arFacts[0]
  );
  assert.equal(factPin.factId, 'tt-fact-1');
  assert.ok(Math.abs(factPin.lat - 41.4984) < 0.002);
  assert.ok(Math.abs(factPin.lng - -81.6937) < 0.002);
  assert.ok(factPin.altitudeMeters >= 50);

  const corridor = buildGoogle3DWalkingCorridorCoordinates(CLEVELAND_LANDMARKS);
  assert.equal(corridor.length, 6);
  assert.equal(corridor[0].lat, 41.4984);
  assert.equal(corridor[0].altitude, 22);
});

test('analyzeWordPhoneticProfile, resolveActiveNarrationWord, and computeSpeechVisualizerFrame react to Web Speech API output and pause states', () => {
  // 1. Phonetic profiling distinguishes vowel-heavy vs fricative-heavy words and punctuation pauses
  const vowelWord = analyzeWordPhoneticProfile('Ohio');
  const fricativeWord = analyzeWordPhoneticProfile('skyscrapers.');
  assert.ok(vowelWord.vowelEnergy > fricativeWord.vowelEnergy);
  assert.ok(fricativeWord.fricativeEnergy > vowelWord.fricativeEnergy);
  assert.equal(fricativeWord.isPauseBoundary, true);
  assert.equal(vowelWord.isPauseBoundary, false);

  const sampleScript = 'Stop 1 on the Cleveland Walking Tour: Terminal Tower rises fifty-two stories.';

  // 2. Live Web Speech API onboundary snapshot takes precedence over cadence fallback
  const liveResolved = resolveActiveNarrationWord(
    sampleScript,
    {
      charIndex: 38,
      charLength: 8,
      elapsedTimeMs: 2100,
      eventName: 'word',
      receivedAtMs: 10_000,
      eventCount: 7,
    },
    2100,
    10_045,
    1.0
  );
  assert.equal(liveResolved.source, 'LIVE_BOUNDARY');
  assert.equal(liveResolved.word, 'Terminal');
  assert.equal(liveResolved.charIndex, 38);
  assert.equal(liveResolved.msSinceBoundary, 45);
  assert.ok(liveResolved.progress > 0.5 && liveResolved.progress < 0.8);

  // 3. Fallback cadence sync works deterministically when OS voice does not emit onboundary
  const cadenceEarly = resolveActiveNarrationWord(sampleScript, null, 120, 10_120, 1.0);
  const cadenceLater = resolveActiveNarrationWord(sampleScript, null, 2400, 12_400, 1.2);
  assert.equal(cadenceEarly.source, 'CADENCE_SYNC');
  assert.equal(cadenceEarly.word, 'Stop');
  assert.ok(cadenceLater.progress > cadenceEarly.progress);

  // 4. Visualizer frame spikes on fresh word boundary and decays cleanly to calm idle when paused
  const activeFrame = computeSpeechVisualizerFrame({
    resolvedWord: liveResolved,
    elapsedMs: 2145,
    rate: 1.0,
    isPaused: false,
    bandCount: 36,
    wavePoints: 72,
  });
  assert.equal(activeFrame.bands.length, 36);
  assert.equal(activeFrame.waveform.length, 72);
  assert.equal(activeFrame.isIdle, false);
  assert.ok(activeFrame.rmsLevel > 0.15, `Expected active RMS > 0.15, got ${activeFrame.rmsLevel}`);
  assert.ok(activeFrame.peakLevel > 0.35, `Expected active peak > 0.35, got ${activeFrame.peakLevel}`);

  const pausedFrame = computeSpeechVisualizerFrame({
    resolvedWord: liveResolved,
    elapsedMs: 2500,
    rate: 1.0,
    isPaused: true,
    bandCount: 36,
    wavePoints: 72,
  });
  assert.equal(pausedFrame.isIdle, true);
  assert.ok(pausedFrame.rmsLevel < activeFrame.rmsLevel);
  assert.ok(pausedFrame.peakLevel < 0.12);
});

test('computeSpatialAudioCoordinates maps landmark GPS relative to user GPS into Web Audio HRTF 3D panner coordinates', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0].tourAnchor;
  const theArcade = CLEVELAND_LANDMARKS[1].tourAnchor; // ~330m NE
  const westSideMarket = CLEVELAND_LANDMARKS[5].tourAnchor; // ~1713m SW

  // 1. On-site landmark (0m distance) centers pan and maximizes presence
  const onSite = computeSpatialAudioCoordinates(terminalTower, terminalTower, 0);
  assert.equal(onSite.distanceMeters, 0);
  assert.equal(onSite.stereoPan, 0);
  assert.equal(onSite.pannerX, 0);
  assert.equal(onSite.distanceAttenuation, 1);
  assert.equal(onSite.lowpassCutoffHz, 7800);
  assert.ok(onSite.spatialLabel.includes('On-Site Center'));

  // 2. Landmark to NE (The Arcade) pans right (+X) and ahead (-Z) when facing North
  const arcadeSpatial = computeSpatialAudioCoordinates(terminalTower, theArcade, 0);
  assert.ok(arcadeSpatial.distanceMeters > 250 && arcadeSpatial.distanceMeters < 450);
  assert.equal(arcadeSpatial.cardinalDirection, 'NE');
  assert.ok(arcadeSpatial.pannerX > 0, `Expected pannerX > 0 for NE, got ${arcadeSpatial.pannerX}`);
  assert.ok(arcadeSpatial.pannerZ < 0, `Expected pannerZ < 0 (ahead) for NE, got ${arcadeSpatial.pannerZ}`);
  assert.ok(arcadeSpatial.stereoPan > 0.4, `Expected right-ear pan > 0.4, got ${arcadeSpatial.stereoPan}`);
  assert.ok(arcadeSpatial.distanceAttenuation < 1 && arcadeSpatial.distanceAttenuation > 0.4);

  // 3. Distant landmark to SW (West Side Market) pans left (-X) and behind (+Z) with stronger rolloff & lower cutoff
  const marketSpatial = computeSpatialAudioCoordinates(terminalTower, westSideMarket, 0);
  assert.ok(marketSpatial.distanceMeters > 1400);
  assert.equal(marketSpatial.cardinalDirection, 'SW');
  assert.ok(marketSpatial.pannerX < 0, `Expected pannerX < 0 for SW, got ${marketSpatial.pannerX}`);
  assert.ok(marketSpatial.pannerZ > 0, `Expected pannerZ > 0 (behind) for SW, got ${marketSpatial.pannerZ}`);
  assert.ok(marketSpatial.stereoPan < -0.3);
  assert.ok(marketSpatial.distanceAttenuation < arcadeSpatial.distanceAttenuation);
  assert.ok(marketSpatial.lowpassCutoffHz < arcadeSpatial.lowpassCutoffHz);

  // 4. Rotating listener heading toward the landmark's bearing aligns it directly ahead (pannerX ~ 0, pannerZ < 0)
  const facingArcade = computeSpatialAudioCoordinates(
    terminalTower,
    theArcade,
    arcadeSpatial.bearingDeg
  );
  assert.equal(facingArcade.relativeAzimuthDeg, 0);
  assert.equal(facingArcade.stereoPan, 0);
  assert.equal(facingArcade.pannerX, 0);
  assert.ok(facingArcade.pannerZ < 0);
});

test('scoreLandmarkQuizAttempt awards district badge bonus progress when user answers arrival quiz correctly', () => {
  const ttQuestions = LANDMARK_HISTORICAL_QUIZZES['terminal-tower'];
  assert.equal(ttQuestions.length, 3);

  const perfectAttempt = scoreLandmarkQuizAttempt(
    'terminal-tower',
    ttQuestions.map((q) => q.correctIndex),
    ttQuestions
  );
  assert.equal(perfectAttempt.correctCount, 3);
  assert.equal(perfectAttempt.bonusProgressPercent, 25);
  assert.equal(perfectAttempt.passed, true);

  // Without quiz: 1/2 visited in Downtown = 50% badge progress
  const baseBadge = evaluatePassportBadges(
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES,
    ['terminal-tower']
  );
  assert.equal(baseBadge.badges[0].progressPercent, 50);

  // With 3/3 quiz score on Terminal Tower: 50% visit + 25% bonus = 75% badge progress!
  const boostedBadge = evaluatePassportBadges(
    CLEVELAND_LANDMARKS,
    CLEVELAND_PASSPORT_BADGES,
    ['terminal-tower'],
    { 'terminal-tower': perfectAttempt }
  );
  assert.equal(boostedBadge.badges[0].baseVisitPercent, 50);
  assert.equal(boostedBadge.badges[0].quizBonusPercent, 25);
  assert.equal(boostedBadge.badges[0].progressPercent, 75);
  assert.equal(boostedBadge.completedQuizzesCount, 1);
  assert.ok(boostedBadge.overallProgressPercent > baseBadge.overallProgressPercent);
});

test('buildClevelandHistoricalClimateProfile produces hourly curves highlighting optimal times of day to visit', () => {
  const summerHarbor = buildClevelandHistoricalClimateProfile(
    CLEVELAND_LANDMARKS[2], // Rock Hall lakefront
    'SUMMER'
  );
  assert.equal(summerHarbor.length, 17); // 6 AM to 10 PM
  const morning9am = summerHarbor.find((pt) => pt.hour24 === 9)!;
  const afternoon3pm = summerHarbor.find((pt) => pt.hour24 === 15)!;
  assert.equal(morning9am.isOptimalWindow, true);
  assert.ok(afternoon3pm.avgTempF > morning9am.avgTempF);

  const summary = getBestTimesOfDaySummary(
    CLEVELAND_LANDMARKS[2],
    'SUMMER',
    summerHarbor
  );
  assert.ok(summary.peakComfortScore >= 60);
  assert.ok(summary.recommendedSummary.includes('Rock & Roll Hall of Fame'));
});

test('computeNextLandmarkCompassState guides user from current stop to next landmark on walking path', () => {
  const tt = CLEVELAND_LANDMARKS[0];
  const nextAfterTt = resolveNextWalkingLandmark(tt, CLEVELAND_LANDMARKS);
  assert.equal(nextAfterTt.id, 'the-arcade');

  // Wrap around from final stop (West Side Market) back to Stop 01 (Terminal Tower)
  const wsm = CLEVELAND_LANDMARKS[5];
  const nextAfterWsm = resolveNextWalkingLandmark(wsm, CLEVELAND_LANDMARKS);
  assert.equal(nextAfterWsm.id, 'terminal-tower');

  const state = computeNextLandmarkCompassState({
    walkerPosition: tt.tourAnchor,
    selectedLandmark: tt,
    landmarks: CLEVELAND_LANDMARKS,
    gyro: { alpha: 0, beta: 55, gamma: 0, webkitCompassHeading: null }, // Facing North (0°)
  });
  assert.equal(state.nextLandmark.id, 'the-arcade');
  assert.equal(state.targetCardinal, 'NE');
  assert.ok(state.alignment.relativeNeedleAngleDeg > 25 && state.alignment.relativeNeedleAngleDeg < 80);
});

test('getDistrictSoundscapeProfile shifts dynamically between City, Harbor, and Industrial districts', () => {
  const city = getDistrictSoundscapeProfile('downtown-public-square');
  const harbor = getDistrictSoundscapeProfile('north-coast-harbor');
  const industrial = getDistrictSoundscapeProfile('ohio-city-bridges');

  assert.equal(city.id, 'CITY');
  assert.equal(harbor.id, 'HARBOR');
  assert.equal(industrial.id, 'INDUSTRIAL');
  assert.ok(city.noiseCutoffHz !== harbor.noiseCutoffHz);
  assert.ok(industrial.chordFrequenciesHz[0] < city.chordFrequenciesHz[0]);
});

test('createDefaultModelVisibility and countVisibleLandmarkModels track toggles across all 6 landmarks', () => {
  const vis = createDefaultModelVisibility(CLEVELAND_LANDMARKS);
  assert.equal(countVisibleLandmarkModels(CLEVELAND_LANDMARKS, vis).visibleCount, 6);

  vis['terminal-tower'] = false;
  vis['rock-hall'] = false;
  const counts = countVisibleLandmarkModels(CLEVELAND_LANDMARKS, vis);
  assert.equal(counts.visibleCount, 4);
  assert.equal(counts.totalCount, 6);
});

test('buildTemporaryLiveLocationShareLink and parseTemporaryLiveLocationShareParams encode/decode landmark, coordinates, and expiry', () => {
  const nowMs = 1_750_000_000_000;
  const targetLandmark = CLEVELAND_LANDMARKS[4]; // Guardians of Traffic
  const walkerPosition = { lat: 41.488812, lng: -81.695843 };

  const link = buildTemporaryLiveLocationShareLink({
    landmarkId: targetLandmark.id,
    landmarkTitle: targetLandmark.shortTitle,
    walkerPosition,
    baseUrl: 'http://localhost:3000/?foo=old#hash',
    ttlMinutes: 30,
    nowMs,
    token: 'tok-abc12',
  });

  assert.equal(link.landmarkId, 'guardians-of-traffic');
  assert.equal(link.expiresAtMs, nowMs + 30 * 60 * 1000);
  assert.equal(link.token, 'tok-abc12');
  assert.ok(link.url.startsWith('http://localhost:3000/?'));

  const searchPart = '?' + link.url.split('?')[1];
  const validParsed = parseTemporaryLiveLocationShareParams(
    searchPart,
    CLEVELAND_LANDMARKS,
    nowMs + 5 * 60 * 1000
  );
  assert.ok(validParsed);
  assert.equal(validParsed.landmark.id, 'guardians-of-traffic');
  assert.equal(validParsed.walkerPosition.lat, 41.488812);
  assert.equal(validParsed.walkerPosition.lng, -81.695843);
  assert.equal(validParsed.token, 'tok-abc12');
  assert.equal(validParsed.isExpired, false);

  const expiredParsed = parseTemporaryLiveLocationShareParams(
    searchPart,
    CLEVELAND_LANDMARKS,
    nowMs + 31 * 60 * 1000
  );
  assert.ok(expiredParsed);
  assert.equal(expiredParsed.isExpired, true);

  // Reject malformed coordinates or unknown landmark IDs
  assert.equal(
    parseTemporaryLiveLocationShareParams(
      '?liveLocation=1&landmark=unknown-id&lat=41.5&lng=-81.7&expiresAt=' +
        (nowMs + 60000),
      CLEVELAND_LANDMARKS,
      nowMs
    ),
    null
  );
  assert.equal(
    parseTemporaryLiveLocationShareParams(
      '?liveLocation=1&landmark=terminal-tower&lat=999&lng=-81.7&expiresAt=' +
        (nowMs + 60000),
      CLEVELAND_LANDMARKS,
      nowMs
    ),
    null
  );
});

test('latLngToWebMercatorTile computes deterministic z16 Web Mercator tile indices for Downtown Cleveland', () => {
  const terminalTower = CLEVELAND_LANDMARKS[0].tourAnchor;
  const tile = latLngToWebMercatorTile(
    terminalTower.lat,
    terminalTower.lng,
    16
  );

  assert.equal(tile.z, 16);
  // Cleveland sits around x ~ 17890..17900, y ~ 24450..24465 at zoom 16
  assert.ok(tile.x >= 17885 && tile.x <= 17905, `Unexpected x tile ${tile.x}`);
  assert.ok(tile.y >= 24445 && tile.y <= 24470, `Unexpected y tile ${tile.y}`);
});

test('projectGeoPointToDistrictSnapshotSvg maps geographic bounds inside SVG padding', () => {
  const bounds = {
    minLat: 41.495,
    maxLat: 41.505,
    minLng: -81.7,
    maxLng: -81.685,
  };
  const nw = projectGeoPointToDistrictSnapshotSvg(
    { lat: bounds.maxLat, lng: bounds.minLng },
    bounds,
    640,
    360,
    28
  );
  const se = projectGeoPointToDistrictSnapshotSvg(
    { lat: bounds.minLat, lng: bounds.maxLng },
    bounds,
    640,
    360,
    28
  );

  assert.equal(nw.x, 28);
  assert.equal(nw.y, 28);
  assert.equal(se.x, 612);
  assert.equal(se.y, 332);
});

test('buildOfflineDistrictSnapshot builds stored-tile static snapshot per district with cache status and scale bar', () => {
  const downtownSnapshot = buildOfflineDistrictSnapshot({
    selectedLandmark: CLEVELAND_LANDMARKS[0], // Terminal Tower (downtown-public-square)
    landmarks: CLEVELAND_LANDMARKS,
    packs: OFFLINE_DISTRICT_PACKS,
    downloadedPackIds: ['downtown-public-square'],
    walkerPosition: CLEVELAND_LANDMARKS[0].tourAnchor,
  });

  assert.equal(downtownSnapshot.districtId, 'downtown-public-square');
  assert.equal(downtownSnapshot.zoomLevel, 16);
  assert.equal(downtownSnapshot.isPackCachedLocally, true);
  assert.ok(downtownSnapshot.storedTiles.length >= 2);
  assert.ok(
    downtownSnapshot.storedTiles.every((t) => t.tileKey.startsWith('z16/'))
  );
  assert.equal(downtownSnapshot.landmarkPins.length, 2);
  assert.equal(
    downtownSnapshot.landmarkPins.find((p) => p.isSelected)?.landmark.id,
    'terminal-tower'
  );
  assert.ok(downtownSnapshot.streets.length >= 4);
  assert.ok(downtownSnapshot.waterFeatures.length >= 1);
  assert.equal(downtownSnapshot.walkerPin.inDistrictViewport, true);
  assert.ok(downtownSnapshot.activeVectorLine !== null);
  assert.equal(downtownSnapshot.scaleBar.meters, 250);
  assert.ok(
    downtownSnapshot.scaleBar.pixelWidth >= 40 &&
      downtownSnapshot.scaleBar.pixelWidth <= 180
  );

  // Switch to North Coast Harbor landmark while pack is not yet cached locally
  const harborSnapshot = buildOfflineDistrictSnapshot({
    selectedLandmark: CLEVELAND_LANDMARKS[2], // Rock Hall (north-coast-harbor)
    landmarks: CLEVELAND_LANDMARKS,
    packs: OFFLINE_DISTRICT_PACKS,
    downloadedPackIds: ['downtown-public-square'],
    walkerPosition: CLEVELAND_LANDMARKS[0].tourAnchor,
  });

  assert.equal(harborSnapshot.districtId, 'north-coast-harbor');
  assert.equal(harborSnapshot.isPackCachedLocally, false);
  assert.equal(harborSnapshot.landmarkPins.length, 2);
  assert.equal(
    harborSnapshot.landmarkPins.find((p) => p.isSelected)?.landmark.id,
    'rock-hall'
  );
  assert.ok(
    harborSnapshot.waterFeatures.some((wf) => wf.kind === 'lake'),
    'Expected Lake Erie water feature in North Coast Harbor snapshot'
  );

  // Switch to Ohio City & Cuyahoga Bridges landmark
  const bridgeSnapshot = buildOfflineDistrictSnapshot({
    selectedLandmark: CLEVELAND_LANDMARKS[4], // Guardians of Traffic (ohio-city-bridges)
    landmarks: CLEVELAND_LANDMARKS,
    packs: OFFLINE_DISTRICT_PACKS,
    downloadedPackIds: ['downtown-public-square', 'ohio-city-bridges'],
    walkerPosition: CLEVELAND_LANDMARKS[4].tourAnchor,
  });

  assert.equal(bridgeSnapshot.districtId, 'ohio-city-bridges');
  assert.equal(bridgeSnapshot.isPackCachedLocally, true);
  assert.equal(bridgeSnapshot.landmarkPins.length, 2);
  assert.ok(
    bridgeSnapshot.streets.some((st) => st.kind === 'bridge'),
    'Expected Hope Memorial Bridge geometry in Ohio City snapshot'
  );
});

test('buildARBreadcrumbTrail interpolates 3D & geo waypoints toward next walking landmark including stop wrap-around', () => {
  const trailFromTt = buildARBreadcrumbTrail({
    currentLandmark: CLEVELAND_LANDMARKS[0], // Stop 01 Terminal Tower
    landmarks: CLEVELAND_LANDMARKS,
    stepCount: 4,
  });

  assert.equal(trailFromTt.fromLandmarkId, 'terminal-tower');
  assert.equal(trailFromTt.toLandmark.id, 'the-arcade');
  assert.equal(trailFromTt.cardinal, 'NE');
  assert.ok(trailFromTt.distanceMeters > 250 && trailFromTt.distanceMeters < 450);
  assert.equal(trailFromTt.waypoints.length, 4);

  // Waypoints advance monotonically from Stop 01 (0,0,0) toward Stop 02 (24,0,-10)
  assert.deepEqual(trailFromTt.waypoints[0].scenePosition3D[0], 6);
  assert.deepEqual(trailFromTt.waypoints[1].scenePosition3D[0], 12);
  assert.deepEqual(trailFromTt.waypoints[2].scenePosition3D[0], 18);
  assert.deepEqual(trailFromTt.waypoints[3].scenePosition3D[0], 24);
  assert.equal(trailFromTt.waypoints[3].isDestination, true);
  assert.equal(trailFromTt.waypoints[3].distanceRemainingMeters, 0);
  assert.ok(trailFromTt.waypoints[0].distanceRemainingMeters > trailFromTt.waypoints[2].distanceRemainingMeters);
  assert.ok(trailFromTt.waypoints[3].label.includes('Stop 02'));

  // Final stop (West Side Market) wraps cleanly back to Stop 01 (Terminal Tower)
  const wrapTrail = buildARBreadcrumbTrail({
    currentLandmark: CLEVELAND_LANDMARKS[5],
    landmarks: CLEVELAND_LANDMARKS,
    stepCount: 3,
  });
  assert.equal(wrapTrail.toLandmark.id, 'terminal-tower');
  assert.equal(wrapTrail.waypoints.length, 3);
  assert.equal(wrapTrail.waypoints[2].isDestination, true);
});

test('projectWaypointToViewportBounds keeps on-screen targets exact and clamps off-screen or behind-camera waypoints cleanly', () => {
  const onScreen = projectWaypointToViewportBounds({
    ndcX: 0.1,
    ndcY: 0.0,
    inFront: true,
    width: 1000,
    height: 600,
  });
  assert.equal(onScreen.isOnScreen, true);
  assert.equal(onScreen.isBehindCamera, false);
  assert.equal(onScreen.x, 550);
  assert.equal(onScreen.y, 300);

  const offRight = projectWaypointToViewportBounds({
    ndcX: 1.8,
    ndcY: 0.0,
    inFront: true,
    width: 1000,
    height: 600,
    marginX: 100,
  });
  assert.equal(offRight.isOnScreen, false);
  assert.equal(offRight.isBehindCamera, false);
  assert.equal(offRight.x, 900);
  assert.equal(offRight.arrowRotationDeg, 90);

  const behindLeft = projectWaypointToViewportBounds({
    ndcX: 0.8,
    ndcY: 0.0,
    inFront: false,
    width: 1000,
    height: 600,
    marginX: 100,
  });
  assert.equal(behindLeft.isOnScreen, false);
  assert.equal(behindLeft.isBehindCamera, true);
  assert.equal(behindLeft.x, 100);
  assert.equal(behindLeft.arrowRotationDeg, -90);
});

test('getClevelandSeasonFromDate maps calendar months to Cleveland meteorological seasons', () => {
  assert.equal(getClevelandSeasonFromDate(new Date('2026-01-15T12:00:00')), 'WINTER');
  assert.equal(getClevelandSeasonFromDate(new Date('2026-04-15T12:00:00')), 'SPRING');
  assert.equal(getClevelandSeasonFromDate(new Date('2026-07-15T12:00:00')), 'SUMMER');
  assert.equal(getClevelandSeasonFromDate(new Date('2026-10-15T12:00:00')), 'AUTUMN');
  assert.equal(getClevelandSeasonFromDate(new Date('2026-12-07T12:00:00')), 'WINTER');
});

test('buildLandmark3DayWeatherForecast generates deterministic 3-day high/low outlook grounded in Cleveland climate and landmark micro-climate', () => {
  const terminalTower = CLEVELAND_LANDMARKS.find((l) => l.id === 'terminal-tower')!;
  const rockHall = CLEVELAND_LANDMARKS.find((l) => l.id === 'rock-hall')!;
  const refDate = new Date('2026-10-14T10:00:00');

  const dtForecast = buildLandmark3DayWeatherForecast(terminalTower, {
    referenceDate: refDate,
  });
  const lakeForecast = buildLandmark3DayWeatherForecast(rockHall, {
    referenceDate: refDate,
  });

  assert.equal(dtForecast.landmarkId, 'terminal-tower');
  assert.equal(dtForecast.season, 'AUTUMN');
  assert.equal(dtForecast.days.length, 3);
  assert.equal(dtForecast.days[0].dayLabel, 'Today');
  assert.equal(dtForecast.days[1].dayLabel, 'Tomorrow');
  assert.equal(dtForecast.days[2].dayLabel, 'Fri');

  for (const day of dtForecast.days) {
    assert.ok(day.highTempF > day.lowTempF, `Expected high (${day.highTempF}) > low (${day.lowTempF})`);
    assert.ok(day.precipitationProbabilityPercent >= 5 && day.precipitationProbabilityPercent <= 80);
    assert.ok(day.windSpeedMph >= 4);
    assert.ok(day.condition.label.length > 0);
  }

  // Lakefront Rock & Roll Hall of Fame carries stronger winds & lakefront micro-climate label
  assert.ok(lakeForecast.microClimateLabel.includes('Lake Erie'));
  assert.ok(
    lakeForecast.days[0].windSpeedMph > dtForecast.days[0].windSpeedMph,
    `Expected lakefront wind (${lakeForecast.days[0].windSpeedMph}) > downtown wind (${dtForecast.days[0].windSpeedMph})`
  );

  // Summer vs Winter temperature contrast for the same landmark
  const summerForecast = buildLandmark3DayWeatherForecast(terminalTower, {
    season: 'SUMMER',
    referenceDate: new Date('2026-07-10T10:00:00'),
  });
  const winterForecast = buildLandmark3DayWeatherForecast(terminalTower, {
    season: 'WINTER',
    referenceDate: new Date('2026-01-10T10:00:00'),
  });
  assert.ok(summerForecast.days[0].highTempF >= winterForecast.days[0].highTempF + 35);
});

test('summarizeUiModalStates counts open UI modals and active overlays accurately', () => {
  const closed = summarizeUiModalStates({
    walkTelemetryModalOpen: false,
    quizModalOpen: false,
    arShareModalOpen: false,
    liveLocationModalOpen: false,
    factDialogOpen: false,
    modelVisibilityDrawerOpen: false,
    arLensActive: true,
    arWaypointsEnabled: true,
    gyroCompassVisible: true,
    magnifierActive: false,
    cleanMode: false,
  });
  assert.equal(closed.activeModalCount, 0);
  assert.equal(closed.hasAnyOpenModal, false);
  assert.equal(closed.activeOverlayCount, 3);

  const openAndClean = summarizeUiModalStates({
    walkTelemetryModalOpen: true,
    quizModalOpen: true,
    arShareModalOpen: true,
    liveLocationModalOpen: false,
    factDialogOpen: true,
    modelVisibilityDrawerOpen: false,
    arLensActive: true,
    arWaypointsEnabled: true,
    gyroCompassVisible: true,
    magnifierActive: true,
    cleanMode: true,
  });
  assert.equal(openAndClean.activeModalCount, 4);
  assert.equal(openAndClean.hasAnyOpenModal, true);
  assert.equal(openAndClean.activeOverlayCount, 0);
});

test('createClearedModelVisibility hides all 3D landmarks, trail, and trees and areAllModelsHidden detects cleared state', () => {
  const defaults = createDefaultModelVisibility(CLEVELAND_LANDMARKS);
  assert.equal(areAllModelsHidden(CLEVELAND_LANDMARKS, defaults), false);

  const cleared = createClearedModelVisibility(CLEVELAND_LANDMARKS);
  assert.equal(areAllModelsHidden(CLEVELAND_LANDMARKS, cleared), true);
  assert.equal(countVisibleLandmarkModels(CLEVELAND_LANDMARKS, cleared).visibleCount, 0);
  assert.equal(cleared['walking-trail'], false);
  assert.equal(cleared['city-trees'], false);

  const partiallyRestored = { ...cleared, 'terminal-tower': true };
  assert.equal(areAllModelsHidden(CLEVELAND_LANDMARKS, partiallyRestored), false);
});













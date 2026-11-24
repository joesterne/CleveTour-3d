import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, VolumeX } from 'lucide-react';
import {
  GeoPoint,
  ResolvedSpeechWord,
  SpatialAudioPosition,
  SpeechBoundarySnapshot,
  computeSpatialAudioCoordinates,
  computeSpeechVisualizerFrame,
  resolveActiveNarrationWord,
} from '../utils/tourLogic';

interface SpeechAudioVisualizerProps {
  spokenText: string;
  rate: number;
  isPaused: boolean;
  startedAt: number;
  pausedAt: number | null;
  pausedAccumulatedMs: number;
  boundarySnapshot: SpeechBoundarySnapshot | null;
  userLocation: GeoPoint;
  landmarkLocation: GeoPoint;
  landmarkTitle: string;
  listenerHeadingDeg?: number;
  onActiveWordChange?: (resolved: ResolvedSpeechWord) => void;
}

const BAND_COUNT = 36;
const WAVE_POINTS = 72;

interface SpatialWebAudioNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  bedGain: GainNode;
  lowpass: BiquadFilterNode;
  panner: PannerNode;
  stereoPanner: StereoPannerNode | null;
  analyser: AnalyserNode;
  oscBase: OscillatorNode;
  oscFifth: OscillatorNode;
  freqBuffer: Uint8Array<ArrayBuffer>;
}

export const SpeechAudioVisualizer: React.FC<SpeechAudioVisualizerProps> = ({
  spokenText,
  rate,
  isPaused,
  startedAt,
  pausedAt,
  pausedAccumulatedMs,
  boundarySnapshot,
  userLocation,
  landmarkLocation,
  landmarkTitle,
  listenerHeadingDeg = 0,
  onActiveWordChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioNodesRef = useRef<SpatialWebAudioNodes | null>(null);

  const [spatialAudioEnabled, setSpatialAudioEnabled] = useState<boolean>(true);
  const [webAudioState, setWebAudioState] = useState<'active' | 'muted' | 'unavailable'>('active');

  const spatialPosition: SpatialAudioPosition = useMemo(
    () =>
      computeSpatialAudioCoordinates(
        userLocation,
        landmarkLocation,
        listenerHeadingDeg
      ),
    [userLocation, landmarkLocation, listenerHeadingDeg]
  );

  // Store latest props in refs so requestAnimationFrame & Web Audio loop run cleanly without tearing down
  const propsRef = useRef({
    spokenText,
    rate,
    isPaused,
    startedAt,
    pausedAt,
    pausedAccumulatedMs,
    boundarySnapshot,
    spatialPosition,
    spatialAudioEnabled,
    onActiveWordChange,
  });
  propsRef.current = {
    spokenText,
    rate,
    isPaused,
    startedAt,
    pausedAt,
    pausedAccumulatedMs,
    boundarySnapshot,
    spatialPosition,
    spatialAudioEnabled,
    onActiveWordChange,
  };

  // Smoothed visual buffers kept in refs (zero 60Hz React state churn)
  const smoothedBandsRef = useRef<number[]>(new Array(BAND_COUNT).fill(0.05));
  const peakCapsRef = useRef<number[]>(new Array(BAND_COUNT).fill(0.08));
  const smoothedWaveRef = useRef<number[]>(new Array(WAVE_POINTS).fill(0));
  const lastReportedKeyRef = useRef<string>('');
  const lastBadgeUpdateRef = useRef<number>(0);

  const [displayReadout, setDisplayReadout] = useState<{
    word: string;
    progressPct: number;
    source: 'LIVE_BOUNDARY' | 'CADENCE_SYNC';
    rmsPct: number;
  }>({
    word: '',
    progressPct: 0,
    source: 'CADENCE_SYNC',
    rmsPct: 0,
  });

  // Trigger a subtle spatialized acoustic syllable pulse through the Web Audio HRTF PannerNode
  const triggerSpatialWordPulse = (
    nodes: SpatialWebAudioNodes,
    resolved: ResolvedSpeechWord,
    spatial: SpatialAudioPosition
  ) => {
    const { ctx, lowpass } = nodes;
    if (ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const pulseGain = ctx.createGain();

      // Map phonetic vowel/fricative balance to a gentle harmonic resonance frequency
      const baseHz = 210 + resolved.profile.spectralSeed * 150 + resolved.profile.fricativeEnergy * 190;
      osc.type = resolved.profile.fricativeEnergy > 0.52 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseHz, now);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(120, baseHz * (0.94 + resolved.profile.vowelEnergy * 0.14)),
        now + 0.14
      );

      // Subtle, tasteful spatial cue level so it enhances rather than competes with voice narration
      const peakAmp =
        (0.022 + resolved.profile.syllableWeight * 0.026) *
        spatial.distanceAttenuation;
      pulseGain.gain.setValueAtTime(0.0001, now);
      pulseGain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakAmp), now + 0.018);
      pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(pulseGain);
      pulseGain.connect(lowpass);

      osc.start(now);
      osc.stop(now + 0.17);
      osc.onended = () => {
        osc.disconnect();
        pulseGain.disconnect();
      };
    } catch {
      // Ignore transient Web Audio scheduling errors in restricted contexts
    }
  };

  // Initialize Web Audio API HRTF 3D Spatial Graph once for the active narration session
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtxCtor) {
      setWebAudioState('unavailable');
      return;
    }

    let nodes: SpatialWebAudioNodes | null = null;
    try {
      const ctx = new AudioCtxCtor();

      // Configure Listener at origin facing North (-Z) with +Y up
      const listener = ctx.listener;
      if (listener.positionX) {
        listener.positionX.value = 0;
        listener.positionY.value = 0;
        listener.positionZ.value = 0;
        listener.forwardX.value = 0;
        listener.forwardY.value = 0;
        listener.forwardZ.value = -1;
        listener.upX.value = 0;
        listener.upY.value = 1;
        listener.upZ.value = 0;
      } else if (typeof listener.setOrientation === 'function') {
        listener.setPosition(0, 0, 0);
        listener.setOrientation(0, 0, -1, 0, 1, 0);
      }

      // 3D HRTF PannerNode positioned from landmark GPS vs user GPS
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1;
      panner.maxDistance = 28;
      panner.rolloffFactor = 1.1;
      panner.coneInnerAngle = 360;
      panner.coneOuterAngle = 360;
      panner.coneOuterGain = 1;

      const stereoPanner =
        typeof ctx.createStereoPanner === 'function'
          ? ctx.createStereoPanner()
          : null;

      // Atmospheric air-absorption lowpass filter
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.Q.value = 0.85;
      lowpass.frequency.value = propsRef.current.spatialPosition.lowpassCutoffHz;

      // Soft warm harmonic spatial bed so spatial localization is perceptible continuously
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.018;

      const oscBase = ctx.createOscillator();
      oscBase.type = 'sine';
      oscBase.frequency.value = 146.83; // D3 warm architectural drone

      const oscFifth = ctx.createOscillator();
      oscFifth.type = 'triangle';
      oscFifth.frequency.value = 220.0; // A3 harmonic fifth

      const fifthAtten = ctx.createGain();
      fifthAtten.gain.value = 0.35;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;

      // Connect graph: Oscillators -> bedGain -> lowpass -> HRTF Panner -> StereoPanner -> masterGain -> Analyser -> Destination
      oscBase.connect(bedGain);
      oscFifth.connect(fifthAtten);
      fifthAtten.connect(bedGain);
      bedGain.connect(lowpass);
      lowpass.connect(panner);
      if (stereoPanner) {
        panner.connect(stereoPanner);
        stereoPanner.connect(masterGain);
      } else {
        panner.connect(masterGain);
      }
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      oscBase.start();
      oscFifth.start();

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
          // Will resume automatically on next user interaction if autoplay blocked
        });
      }

      nodes = {
        ctx,
        masterGain,
        bedGain,
        lowpass,
        panner,
        stereoPanner,
        analyser,
        oscBase,
        oscFifth,
        freqBuffer: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      };
      audioNodesRef.current = nodes;
      setWebAudioState('active');
    } catch {
      setWebAudioState('unavailable');
    }

    return () => {
      if (nodes) {
        try {
          nodes.oscBase.stop();
          nodes.oscFifth.stop();
          nodes.ctx.close().catch(() => {});
        } catch {
          // Ignore cleanup errors
        }
        audioNodesRef.current = null;
      }
    };
  }, []);

  // Continuously sync Web Audio API PannerNode 3D coordinates, lowpass air-absorption, stereo pan, and gain
  useEffect(() => {
    const nodes = audioNodesRef.current;
    if (!nodes) return;

    const { ctx, panner, stereoPanner, lowpass, masterGain } = nodes;
    const now = ctx.currentTime;

    if (spatialAudioEnabled && !isPaused && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    try {
      // Smoothly move 3D HRTF sound source to landmark's relative GPS vector
      if (panner.positionX) {
        panner.positionX.setTargetAtTime(spatialPosition.pannerX, now, 0.08);
        panner.positionY.setTargetAtTime(spatialPosition.pannerY, now, 0.08);
        panner.positionZ.setTargetAtTime(spatialPosition.pannerZ, now, 0.08);
      } else if (typeof panner.setPosition === 'function') {
        panner.setPosition(
          spatialPosition.pannerX,
          spatialPosition.pannerY,
          spatialPosition.pannerZ
        );
      }

      if (stereoPanner) {
        stereoPanner.pan.setTargetAtTime(spatialPosition.stereoPan, now, 0.08);
      }

      lowpass.frequency.setTargetAtTime(
        spatialPosition.lowpassCutoffHz,
        now,
        0.12
      );

      const targetMasterGain =
        spatialAudioEnabled && !isPaused
          ? Math.max(0.15, spatialPosition.distanceAttenuation * 0.9)
          : 0.0001;
      masterGain.gain.setTargetAtTime(targetMasterGain, now, 0.09);

      setWebAudioState(spatialAudioEnabled ? 'active' : 'muted');
    } catch {
      // Ignore audio parameter update failures
    }
  }, [spatialPosition, spatialAudioEnabled, isPaused]);

  // Canvas 60fps render loop combining Web Speech boundary formants + live Web Audio AnalyserNode + 3D spatial stereo bias
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssWidth = Math.max(240, container.clientWidth);
    let cssHeight = 84;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      cssWidth = Math.max(240, Math.floor(rect.width));
      cssHeight = 84;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncCanvasSize())
        : null;
    resizeObserver?.observe(container);

    let rafId = 0;

    const renderFrame = () => {
      const {
        spokenText: text,
        rate: currentRate,
        isPaused: paused,
        startedAt: startTs,
        pausedAt: pauseTs,
        pausedAccumulatedMs: pauseTotal,
        boundarySnapshot: boundary,
        spatialPosition: spatial,
        spatialAudioEnabled: spatialOn,
        onActiveWordChange: notifyWord,
      } = propsRef.current;

      const nowMs = Date.now();
      const effectiveNow = paused && pauseTs ? pauseTs : nowMs;
      const elapsedSpeakingMs = Math.max(0, effectiveNow - startTs - pauseTotal);

      const resolved = resolveActiveNarrationWord(
        text,
        boundary,
        elapsedSpeakingMs,
        nowMs,
        currentRate
      );

      const targetFrame = computeSpeechVisualizerFrame({
        resolvedWord: resolved,
        elapsedMs: elapsedSpeakingMs,
        rate: currentRate,
        isPaused: paused,
        bandCount: BAND_COUNT,
        wavePoints: WAVE_POINTS,
      });

      // Notify parent & trigger spatialized Web Audio word-boundary pulse only when spoken word changes
      const wordKey = `${resolved.charIndex}:${resolved.charLength}:${resolved.source}`;
      if (wordKey !== lastReportedKeyRef.current) {
        lastReportedKeyRef.current = wordKey;
        notifyWord?.(resolved);
        if (spatialOn && !paused && audioNodesRef.current) {
          triggerSpatialWordPulse(audioNodesRef.current, resolved, spatial);
        }
      }

      // Sample real-time Web Audio AnalyserNode FFT bins when running
      const nodes = audioNodesRef.current;
      let analyserBoost = 0;
      if (nodes && spatialOn && !paused && nodes.ctx.state === 'running') {
        nodes.analyser.getByteFrequencyData(nodes.freqBuffer);
        let sum = 0;
        for (let b = 0; b < 32; b += 1) {
          sum += nodes.freqBuffer[b];
        }
        analyserBoost = Math.min(0.24, (sum / (32 * 255)) * 0.45);
      }

      // Update lightweight UI telemetry at ~5Hz
      if (nowMs - lastBadgeUpdateRef.current >= 180) {
        lastBadgeUpdateRef.current = nowMs;
        setDisplayReadout({
          word: resolved.word,
          progressPct: Math.round(resolved.progress * 100),
          source: resolved.source,
          rmsPct: Math.round(
            Math.min(1, targetFrame.rmsLevel + analyserBoost) * 100
          ),
        });
      }

      // Smoothly interpolate spectrum bars with spatial L/R stereo weighting & distance presence
      const smoothBands = smoothedBandsRef.current;
      const peakCaps = peakCapsRef.current;
      const attackAlpha = paused ? 0.14 : 0.34;
      const releaseAlpha = paused ? 0.14 : 0.18;
      const panFocus = spatialOn ? spatial.stereoPan : 0; // -1 (Left) .. +1 (Right)

      for (let i = 0; i < BAND_COUNT; i += 1) {
        const normX = (i / (BAND_COUNT - 1)) * 2 - 1; // -1 left edge .. +1 right edge
        // Spatial directional envelope gently emphasizes the ear/side where the landmark sits on the map
        const spatialBias =
          paused || !spatialOn
            ? 1
            : Math.max(
                0.55,
                Math.min(1.22, 0.88 + normX * panFocus * 0.42 + analyserBoost * 0.5)
              );

        const rawTarget = (targetFrame.bands[i] ?? 0.05) * spatialBias;
        const target = Math.max(0.04, Math.min(0.98, rawTarget));
        const curr = smoothBands[i] ?? 0.05;
        const alpha = target > curr ? attackAlpha : releaseAlpha;
        const nextVal = curr + (target - curr) * alpha;
        smoothBands[i] = nextVal;

        if (nextVal > peakCaps[i]) {
          peakCaps[i] = nextVal;
        } else {
          peakCaps[i] = Math.max(
            nextVal,
            peakCaps[i] - (paused ? 0.012 : 0.008)
          );
        }
      }

      const smoothWave = smoothedWaveRef.current;
      for (let i = 0; i < WAVE_POINTS; i += 1) {
        const target = targetFrame.waveform[i] ?? 0;
        smoothWave[i] =
          (smoothWave[i] ?? 0) + (target - (smoothWave[i] ?? 0)) * 0.28;
      }

      // Draw dark obsidian audio analyzer background
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      const bgGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
      bgGrad.addColorStop(0, '#060c1a');
      bgGrad.addColorStop(0.5, '#091428');
      bgGrad.addColorStop(1, '#060c1a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Reserve a compact right-hand 3D Spatial Radar slot on desktop widths
      const showRadar = cssWidth >= 420;
      const radarSize = showRadar ? 68 : 0;
      const radarRightPad = showRadar ? 10 : 0;
      const spectrumRightLimit = showRadar
        ? cssWidth - radarSize - radarRightPad - 12
        : cssWidth;

      // Subtle architectural dB reference grid lines across spectrum region
      const midY = cssHeight / 2;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.10)';
      ctx.lineWidth = 1;
      [0.22, 0.5, 0.78].forEach((ratio) => {
        const y = Math.round(cssHeight * ratio) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(spectrumRightLimit, y);
        ctx.stroke();
      });

      // Subtle progress sweep behind bars
      const progressX = Math.max(
        0,
        Math.min(spectrumRightLimit, spectrumRightLimit * resolved.progress)
      );
      const progressGrad = ctx.createLinearGradient(0, 0, progressX || 1, 0);
      progressGrad.addColorStop(0, 'rgba(14, 165, 233, 0.05)');
      progressGrad.addColorStop(1, 'rgba(56, 189, 248, 0.13)');
      ctx.fillStyle = progressGrad;
      ctx.fillRect(0, 0, progressX, cssHeight);

      // Draw L / R stereo acoustic field markers
      ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle =
        !paused && spatialOn && panFocus < -0.15
          ? 'rgba(251, 191, 36, 0.9)'
          : 'rgba(148, 163, 184, 0.45)';
      ctx.fillText('L', 6, 13);
      ctx.fillStyle =
        !paused && spatialOn && panFocus > 0.15
          ? 'rgba(251, 191, 36, 0.9)'
          : 'rgba(148, 163, 184, 0.45)';
      ctx.fillText('R', spectrumRightLimit - 14, 13);

      // Draw 36 symmetrical frequency spectrum bars + peak-hold caps
      const padX = 18;
      const usableW = Math.max(40, spectrumRightLimit - padX * 2);
      const step = usableW / BAND_COUNT;
      const barW = Math.max(3, Math.floor(step * 0.64));
      const maxHalfH = cssHeight * 0.39;

      for (let i = 0; i < BAND_COUNT; i += 1) {
        const amp = smoothBands[i];
        const halfH = Math.max(2, amp * maxHalfH);
        const x = padX + i * step + (step - barW) / 2;
        const yTop = midY - halfH;
        const totalH = halfH * 2;

        const barGrad = ctx.createLinearGradient(0, yTop, 0, yTop + totalH);
        if (paused) {
          barGrad.addColorStop(0, 'rgba(148, 163, 184, 0.45)');
          barGrad.addColorStop(0.5, 'rgba(100, 116, 139, 0.35)');
          barGrad.addColorStop(1, 'rgba(148, 163, 184, 0.45)');
        } else {
          barGrad.addColorStop(0, amp > 0.68 ? '#fde68a' : '#7dd3fc');
          barGrad.addColorStop(0.28, '#38bdf8');
          barGrad.addColorStop(0.5, '#0284c7');
          barGrad.addColorStop(0.72, '#38bdf8');
          barGrad.addColorStop(1, amp > 0.68 ? '#fde68a' : '#7dd3fc');
        }

        ctx.fillStyle = barGrad;
        const radius = Math.min(2.5, barW / 2);
        ctx.beginPath();
        ctx.roundRect(x, yTop, barW, totalH, radius);
        ctx.fill();

        if (!paused) {
          const capOffset = Math.max(halfH + 2, peakCaps[i] * maxHalfH + 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.fillRect(x, Math.max(2, midY - capOffset - 1.5), barW, 1.8);
          ctx.fillRect(x, Math.min(cssHeight - 4, midY + capOffset), barW, 1.8);
        }
      }

      // Draw translucent vocal formant waveform ribbon along centerline
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < WAVE_POINTS; i += 1) {
        const x = padX + (i / (WAVE_POINTS - 1)) * usableW;
        const y = midY + smoothWave[i] * (cssHeight * 0.34);
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = paused
        ? 'rgba(148, 163, 184, 0.35)'
        : 'rgba(186, 230, 253, 0.92)';
      ctx.lineWidth = paused ? 1.2 : 2;
      ctx.shadowColor = paused ? 'transparent' : 'rgba(56, 189, 248, 0.65)';
      ctx.shadowBlur = paused ? 0 : 8;
      ctx.stroke();
      ctx.restore();

      // Vertical playhead line
      ctx.strokeStyle = paused
        ? 'rgba(148, 163, 184, 0.35)'
        : 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(progressX, 2);
      ctx.lineTo(progressX, cssHeight - 2);
      ctx.stroke();

      // Compact 3D Spatial Soundfield Radar on the right side of the canvas
      if (showRadar) {
        const cx = spectrumRightLimit + 10 + radarSize / 2;
        const cy = cssHeight / 2;
        const rOuter = 28;

        // Divider line
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(spectrumRightLimit + 4, 8);
        ctx.lineTo(spectrumRightLimit + 4, cssHeight - 8);
        ctx.stroke();

        // Concentric HRTF distance rings
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1;
        [rOuter, rOuter * 0.55].forEach((r) => {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        });

        // Crosshair axes (N/S/E/W)
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.beginPath();
        ctx.moveTo(cx - rOuter, cy);
        ctx.lineTo(cx + rOuter, cy);
        ctx.moveTo(cx, cy - rOuter);
        ctx.lineTo(cx, cy + rOuter);
        ctx.stroke();

        // Listener GPS center dot
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Landmark spatial acoustic source marker plotted at relative azimuth & scaled distance
        const normDist = Math.min(1, spatial.distanceMeters / 1800);
        const dotRadius = spatial.distanceMeters <= 15 ? 0 : 6 + normDist * (rOuter - 8);
        const azRad = (spatial.relativeAzimuthDeg * Math.PI) / 180;
        const sx = cx + Math.sin(azRad) * dotRadius;
        const sy = cy - Math.cos(azRad) * dotRadius;

        // Acoustic ray from listener GPS to landmark sound source
        ctx.strokeStyle =
          spatialOn && !paused
            ? 'rgba(251, 191, 36, 0.55)'
            : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Pulsing acoustic wave halo around landmark source
        if (spatialOn && !paused) {
          const pulseR = 4 + ((nowMs % 900) / 900) * 8;
          ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - (nowMs % 900) / 900) * 0.7})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Landmark HRTF source node
        ctx.fillStyle = spatialOn && !paused ? '#fbbf24' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();

        // Tiny cardinal 'N' label
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('N', cx - 2.5, cy - rOuter - 2);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, []);

  const signalLabel = isPaused
    ? 'Narration Paused'
    : displayReadout.source === 'LIVE_BOUNDARY'
      ? 'Live Web Speech Boundary'
      : 'Web Speech Rate-Synced Cadence';

  const panPercent = Math.round(Math.abs(spatialPosition.stereoPan) * 100);
  const panDirectionTag =
    panPercent < 6
      ? 'Center'
      : spatialPosition.stereoPan > 0
        ? `Right ${panPercent}%`
        : `Left ${panPercent}%`;

  return (
    <div
      className="rounded-xl bg-slate-950/95 border border-sky-500/30 overflow-hidden"
      data-testid="speech-audio-visualizer-container"
      data-visualizer-state={isPaused ? 'paused' : 'speaking'}
      data-boundary-source={displayReadout.source}
      data-spatial-audio-enabled={spatialAudioEnabled ? 'true' : 'false'}
      data-spatial-pan={spatialPosition.stereoPan}
      data-spatial-distance-m={spatialPosition.distanceMeters}
      data-spatial-bearing-deg={spatialPosition.bearingDeg}
      data-webaudio-state={webAudioState}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/80 bg-slate-900/60 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isPaused ? 'bg-slate-500' : 'bg-sky-400 animate-pulse'
            }`}
          />
          <span className="text-sky-300 font-semibold truncate">{signalLabel}</span>
          {displayReadout.word && (
            <span
              className="text-amber-300 bg-amber-500/10 border border-amber-400/25 px-1.5 py-0.5 rounded truncate max-w-[150px]"
              data-testid="speech-visualizer-active-word"
            >
              “{displayReadout.word}”
            </span>
          )}
          <span
            className="text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-1.5 py-0.5 rounded whitespace-nowrap"
            data-testid="speech-spatial-audio-readout"
            title={`Web Audio API HRTF 3D spatial position for ${landmarkTitle} relative to your GPS coordinates (Lowpass ${spatialPosition.lowpassCutoffHz}Hz)`}
          >
            HRTF 3D · {panDirectionTag} · {spatialPosition.spatialLabel}
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-slate-400 shrink-0">
          <button
            type="button"
            onClick={() => setSpatialAudioEnabled((prev) => !prev)}
            data-testid="toggle-spatial-audio-btn"
            aria-pressed={spatialAudioEnabled}
            className={`px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              spatialAudioEnabled
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {spatialAudioEnabled ? (
              <>
                <Headphones className="w-3 h-3" />
                <span>Spatial FX: ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3 h-3" />
                <span>Spatial FX: OFF</span>
              </>
            )}
          </button>
          <span>Level {isPaused ? 0 : displayReadout.rmsPct}%</span>
          <span className="text-sky-400 font-semibold">{displayReadout.progressPct}%</span>
        </div>
      </div>

      <div ref={containerRef} className="w-full h-[84px] relative">
        <canvas
          ref={canvasRef}
          data-testid="speech-audio-visualizer-canvas"
          role="img"
          aria-label={
            isPaused
              ? `Paused Web Speech API spatial audio visualizer for ${landmarkTitle}`
              : `Live Web Audio API 3D spatial visualizer for ${landmarkTitle} (${spatialPosition.spatialLabel}, ${panDirectionTag}) at ${rate}x pace`
          }
          className="block w-full h-full"
        />
      </div>
    </div>
  );
};

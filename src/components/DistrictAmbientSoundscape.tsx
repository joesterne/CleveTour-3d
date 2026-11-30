import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Waves } from 'lucide-react';
import { LandmarkBlueprint } from '../data/clevelandLandmarks';
import { getDistrictSoundscapeProfile } from '../utils/tourLogic';

interface DistrictAmbientSoundscapeProps {
  selectedLandmark: LandmarkBlueprint;
}

interface SoundscapeEngine {
  ctx: AudioContext;
  masterGain: GainNode;
  noiseGain: GainNode;
  noiseFilter: BiquadFilterNode;
  oscillators: OscillatorNode[];
  oscGains: GainNode[];
  lfoOsc: OscillatorNode;
  lfoGain: GainNode;
  accentTimerId: number;
}

function createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Pink-ish noise filter accumulator for smooth warm wind/city/surf texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
  }
  return buffer;
}

export const DistrictAmbientSoundscape: React.FC<
  DistrictAmbientSoundscapeProps
> = ({ selectedLandmark }) => {
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.45);
  const engineRef = useRef<SoundscapeEngine | null>(null);
  const profileRef = useRef(
    getDistrictSoundscapeProfile(selectedLandmark.districtId)
  );

  const profile = getDistrictSoundscapeProfile(selectedLandmark.districtId);
  profileRef.current = profile;

  const stopEngine = () => {
    const eng = engineRef.current;
    if (!eng) return;
    window.clearInterval(eng.accentTimerId);
    try {
      eng.ctx.close();
    } catch {
      // ignore close errors
    }
    engineRef.current = null;
  };

  const triggerDistrictAccent = (eng: SoundscapeEngine) => {
    const activeProfile = profileRef.current;
    const now = eng.ctx.currentTime;
    const osc = eng.ctx.createOscillator();
    const gain = eng.ctx.createGain();
    osc.type =
      activeProfile.id === 'CITY'
        ? 'sine'
        : activeProfile.id === 'HARBOR'
        ? 'triangle'
        : 'sawtooth';
    osc.frequency.setValueAtTime(activeProfile.accentFreqHz, now);

    const filter = eng.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      activeProfile.id === 'INDUSTRIAL' ? 240 : 1200,
      now
    );

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(
      activeProfile.id === 'CITY' ? 0.045 : 0.055,
      now + 0.35
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(eng.masterGain);

    osc.start(now);
    osc.stop(now + 2.5);
  };

  const startEngine = async () => {
    if (engineRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(volume * 0.55, ctx.currentTime);
    masterGain.connect(ctx.destination);

    // Filtered Noise Layer (Surf / City Breeze / Industrial Valley)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = createNoiseBuffer(ctx, 3);
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = profile.noiseFilterType;
    noiseFilter.frequency.setValueAtTime(profile.noiseCutoffHz, ctx.currentTime);
    noiseFilter.Q.setValueAtTime(0.9, ctx.currentTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(profile.noiseGain, ctx.currentTime);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseSource.start();

    // Dynamic LFO modulating filter & noise breath
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(profile.lfoRateHz, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(110, ctx.currentTime);
    lfoOsc.connect(lfoGain);
    lfoGain.connect(noiseFilter.frequency);
    lfoOsc.start();

    // 3-Voice Harmonic Ambient Pad
    const oscillators: OscillatorNode[] = [];
    const oscGains: GainNode[] = [];
    profile.chordFrequenciesHz.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.065 : 0.035, ctx.currentTime);

      osc.connect(g);
      g.connect(masterGain);
      osc.start();
      oscillators.push(osc);
      oscGains.push(g);
    });

    const eng: SoundscapeEngine = {
      ctx,
      masterGain,
      noiseGain,
      noiseFilter,
      oscillators,
      oscGains,
      lfoOsc,
      lfoGain,
      accentTimerId: 0,
    };

    eng.accentTimerId = window.setInterval(() => {
      if (engineRef.current) {
        triggerDistrictAccent(engineRef.current);
      }
    }, 5200);

    engineRef.current = eng;
    triggerDistrictAccent(eng);
  };

  // Dynamically morph Web Audio parameters when landmark district shifts
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !enabled) return;

    const now = eng.ctx.currentTime;
    eng.noiseFilter.type = profile.noiseFilterType;
    eng.noiseFilter.frequency.exponentialRampToValueAtTime(
      Math.max(80, profile.noiseCutoffHz),
      now + 1.1
    );
    eng.noiseGain.gain.linearRampToValueAtTime(profile.noiseGain, now + 1.1);
    eng.lfoOsc.frequency.linearRampToValueAtTime(profile.lfoRateHz, now + 1.1);

    eng.oscillators.forEach((osc, idx) => {
      const nextFreq = profile.chordFrequenciesHz[idx] ?? 196;
      osc.frequency.exponentialRampToValueAtTime(nextFreq, now + 1.2);
      if (eng.oscGains[idx]) {
        const nextType =
          profile.id === 'INDUSTRIAL' && idx === 0
            ? 'sawtooth'
            : idx === 0
            ? 'triangle'
            : 'sine';
        osc.type = nextType;
      }
    });
  }, [
    enabled,
    profile.id,
    profile.noiseFilterType,
    profile.noiseCutoffHz,
    profile.noiseGain,
    profile.lfoRateHz,
    profile.chordFrequenciesHz,
  ]);

  // Smooth volume changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.masterGain.gain.linearRampToValueAtTime(
      volume * 0.55,
      eng.ctx.currentTime + 0.12
    );
  }, [volume]);

  useEffect(() => {
    return () => {
      stopEngine();
    };
  }, []);

  const handleToggle = async () => {
    if (enabled) {
      stopEngine();
      setEnabled(false);
    } else {
      await startEngine();
      setEnabled(true);
    }
  };

  return (
    <div
      data-testid="district-ambient-soundscape"
      data-soundscape-mode={profile.id}
      className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
    >
      <div className="flex flex-wrap items-center gap-2 text-slate-300">
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={enabled}
          data-testid="toggle-ambient-soundscape-btn"
          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            enabled
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
          }`}
        >
          {enabled ? (
            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>{enabled ? 'Ambient Sound: ON' : 'Ambient Sound: OFF'}</span>
        </button>

        <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
          <Waves className="w-3.5 h-3.5 text-amber-400" />
          <span data-testid="soundscape-profile-title">{profile.title}</span>
        </span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span className="text-slate-400 font-sans">
          {profile.accentCueLabel} ({profile.id})
        </span>
      </div>

      <div className="flex items-center gap-2">
        <label
          htmlFor="ambient-volume-slider"
          className="text-[11px] text-slate-400 whitespace-nowrap"
        >
          Mix {Math.round(volume * 100)}%
        </label>
        <input
          id="ambient-volume-slider"
          data-testid="ambient-volume-slider"
          type="range"
          min={0.05}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="District ambient soundscape volume"
          className="w-24 accent-emerald-400 cursor-pointer h-1.5"
        />
      </div>
    </div>
  );
};

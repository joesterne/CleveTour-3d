import React, { useEffect, useRef, useState } from 'react';
import { Film, Pause, Play, RotateCcw, Video } from 'lucide-react';
import { LandmarkBlueprint } from '../data/clevelandLandmarks';

interface LandmarkHighlightReelProps {
  landmark: LandmarkBlueprint;
  compact?: boolean;
}

const TOTAL_REEL_SECONDS = 30;

function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmark: LandmarkBlueprint,
  elapsedSec: number,
  heroImg: HTMLImageElement | null
) {
  const progress = Math.max(0, Math.min(1, elapsedSec / TOTAL_REEL_SECONDS));
  const chapterIdx = elapsedSec < 10 ? 0 : elapsedSec < 20 ? 1 : 2;
  const chapterProgress = (elapsedSec % 10) / 10;

  // Deep Slate Cinematic Canvas Base
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, width, height);

  // Subtle Photographic Ken Burns Backdrop (when hero image loaded)
  if (heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = chapterIdx === 1 ? 0.42 : 0.24;
    const scale = 1.04 + progress * 0.1;
    const drawW = width * scale;
    const drawH = height * scale;
    const dx = -((drawW - width) * (0.3 + progress * 0.5));
    const dy = -((drawH - height) * 0.4);
    ctx.drawImage(heroImg, dx, dy, drawW, drawH);
    ctx.restore();
  }

  // Atmospheric Contrast Scrim
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(9, 15, 29, 0.72)');
  scrim.addColorStop(0.5, 'rgba(9, 15, 29, 0.45)');
  scrim.addColorStop(1, 'rgba(9, 15, 29, 0.94)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Blueprint Coordinate Grid + Animated 3D Isometric Wireframe Silhouette
  ctx.save();
  const cx = width * 0.72;
  const cy = height * 0.5;
  const rotAngle = elapsedSec * 0.45;

  // Concentric 3D radar rings
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1;
  [44, 72, 98].forEach((r) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28, r, r * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Draw rotating 3D extruded prism representing landmark architectural massing
  const tiers =
    landmark.id === 'terminal-tower'
      ? [
          { w: 46, h: 24, y: 18 },
          { w: 28, h: 48, y: -12 },
          { w: 16, h: 28, y: -48 },
        ]
      : landmark.id === 'rock-hall'
      ? [
          { w: 62, h: 12, y: 22 },
          { w: 46, h: 56, y: -16 },
        ]
      : [
          { w: 56, h: 28, y: 12 },
          { w: 36, h: 36, y: -22 },
        ];

  tiers.forEach((tier, tIdx) => {
    const cos = Math.cos(rotAngle + tIdx * 0.15);
    const sin = Math.sin(rotAngle + tIdx * 0.15);
    const rx = Math.abs(cos) * tier.w * 0.65 + Math.abs(sin) * tier.w * 0.35;
    const topY = cy + tier.y - tier.h * 0.5;
    const botY = cy + tier.y + tier.h * 0.5;

    ctx.fillStyle =
      tIdx % 2 === 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(56, 189, 248, 0.18)';
    ctx.strokeStyle = tIdx % 2 === 0 ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(cx - rx, topY, rx * 2, botY - topY);
    ctx.fill();
    ctx.stroke();

    // 3D Isometric Ridge
    ctx.beginPath();
    ctx.moveTo(cx - rx, topY);
    ctx.lineTo(cx + cos * 12, topY - 10);
    ctx.lineTo(cx + rx, topY);
    ctx.stroke();
  });
  ctx.restore();

  // Chapter Copy Overlay (Left Column)
  const fact = landmark.arFacts[chapterIdx % landmark.arFacts.length] || landmark.arFacts[0];
  const chapterMeta = [
    {
      kicker: `0:00–0:10 · 3D Architectural Massing (${landmark.yearCompleted})`,
      headline: landmark.shortTitle,
      body: `${landmark.architecturalStyle} designed by ${landmark.architect}.`,
    },
    {
      kicker: `0:10–0:20 · Historical Significance (${fact.eraLabel})`,
      headline: fact.title,
      body: fact.narrative,
    },
    {
      kicker: `0:20–0:30 · ${landmark.districtName} Context`,
      headline: `Stop 0${landmark.walkingOrder} Heritage Highlight`,
      body: landmark.walkingCueToNext,
    },
  ][chapterIdx];

  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.35 + chapterProgress * 4);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText(chapterMeta.kicker, 24, 34);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px "Outfit", sans-serif';
  ctx.fillText(chapterMeta.headline.slice(0, 38), 24, 66);

  // Wrap body copy cleanly inside left 56% of frame
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
  const words = chapterMeta.body.split(' ');
  let line = '';
  let lineY = 94;
  const maxW = width * 0.54;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = `${line}${words[i]} `;
    if (ctx.measureText(testLine).width > maxW && line) {
      ctx.fillText(line.trim(), 24, lineY);
      line = `${words[i]} `;
      lineY += 18;
      if (lineY > height - 48) break;
    } else {
      line = testLine;
    }
  }
  if (line && lineY <= height - 48) {
    ctx.fillText(line.trim(), 24, lineY);
  }
  ctx.restore();

  // Bottom Timeline Progress Strip
  ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
  ctx.fillRect(24, height - 22, width - 48, 5);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(24, height - 22, (width - 48) * progress, 5);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  const secStr = String(Math.floor(elapsedSec)).padStart(2, '0');
  ctx.fillText(`0:${secStr} / 0:30`, 24, height - 30);
}

export const LandmarkHighlightReel: React.FC<LandmarkHighlightReelProps> = ({
  landmark,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setElapsedSec(0);
    setRecordingUrl(null);
    setExportNote(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      heroImgRef.current = img;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        drawReelFrame(ctx, canvas.width, canvas.height, landmark, 0, img);
      }
    };
    img.onerror = () => {
      heroImgRef.current = null;
    };
    img.src = landmark.heroImage;
    heroImgRef.current = img;
  }, [landmark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      drawReelFrame(
        ctx,
        canvas.width,
        canvas.height,
        landmark,
        elapsedSec,
        heroImgRef.current
      );
    }
  }, [landmark, elapsedSec]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setElapsedSec((prev) => {
        const next = prev + dt;
        if (next >= TOTAL_REEL_SECONDS) {
          setIsPlaying(false);
          return TOTAL_REEL_SECONDS;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const handleTogglePlay = () => {
    if (elapsedSec >= TOTAL_REEL_SECONDS) {
      setElapsedSec(0);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((p) => !p);
  };

  const handleRenderClipSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      setRecordingUrl(dataUrl);
      setExportNote(
        `Frame snapshot captured at 0:${String(Math.floor(elapsedSec)).padStart(
          2,
          '0'
        )} (Cloud AI video tool skipped: paid API key setup was declined).`
      );
    } catch {
      setExportNote(
        '30s Highlight Reel preview rendered locally in canvas (cloud AI video requires a paid API key).'
      );
    }
  };

  const activeChapterLabel =
    elapsedSec < 10
      ? 'Ch 1/3 · 3D Architecture'
      : elapsedSec < 20
      ? 'Ch 2/3 · Historical Significance'
      : 'Ch 3/3 · Urban District Context';

  return (
    <div
      data-testid={`highlight-reel-${landmark.id}`}
      className="rounded-xl bg-slate-950/90 border border-slate-800/90 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
        <span className="text-amber-400 font-semibold flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 shrink-0" />
          <span>30s Highlight Reel · {landmark.shortTitle}</span>
        </span>
        <span className="text-slate-400 truncate">{activeChapterLabel}</span>
      </div>

      <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
        <canvas
          ref={canvasRef}
          width={compact ? 480 : 640}
          height={compact ? 220 : 280}
          data-testid={`highlight-reel-canvas-${landmark.id}`}
          className="w-full h-auto block"
        />
      </div>

      {/* Interactive 30-Second Timeline & Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePlay}
          data-testid={`highlight-reel-play-${landmark.id}`}
          className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          {isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>Pause Reel</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>{elapsedSec >= TOTAL_REEL_SECONDS ? 'Replay 30s' : 'Play 30s Reel'}</span>
            </>
          )}
        </button>

        <input
          type="range"
          min={0}
          max={TOTAL_REEL_SECONDS}
          step={0.5}
          value={elapsedSec}
          onChange={(e) => setElapsedSec(Number(e.target.value))}
          aria-label={`Scrub 30-second Highlight Reel for ${landmark.shortTitle}`}
          className="flex-1 min-w-[90px] accent-amber-500 cursor-pointer h-1.5"
        />

        <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
          0:{String(Math.floor(elapsedSec)).padStart(2, '0')} / 0:30
        </span>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setElapsedSec(0);
          }}
          aria-label={`Restart Highlight Reel for ${landmark.shortTitle}`}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        {!compact && (
          <button
            type="button"
            onClick={handleRenderClipSnapshot}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Capture Frame</span>
          </button>
        )}
      </div>

      <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          Showcases 3D massing, historical significance & district corridor
        </span>
        {recordingUrl && (
          <a
            href={recordingUrl}
            download={`${landmark.slug}-highlight-frame.png`}
            className="text-emerald-400 hover:underline"
          >
            Download Frame PNG
          </a>
        )}
      </div>

      {exportNote && (
        <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
          {exportNote}
        </div>
      )}
    </div>
  );
};

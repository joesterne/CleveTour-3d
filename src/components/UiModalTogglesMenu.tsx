import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  FileText,
  Footprints,
  HelpCircle,
  Layers,
  Maximize2,
  Menu,
  Radio,
  Route,
  Share2,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { summarizeUiModalStates } from '../utils/tourLogic';

export interface UiModalTogglesMenuProps {
  landmarkTitle: string;
  walkTelemetryModalOpen: boolean;
  onToggleWalkTelemetryModal: () => void;
  quizModalOpen: boolean;
  onToggleQuizModal: () => void;
  arShareModalOpen: boolean;
  onToggleArShareModal: () => void;
  liveLocationModalOpen: boolean;
  onToggleLiveLocationModal: () => void;
  factDialogOpen: boolean;
  onToggleFactDialog: () => void;
  modelVisibilityDrawerOpen: boolean;
  onToggleModelVisibilityDrawer: () => void;
  arLensActive: boolean;
  onToggleArLens: () => void;
  arWaypointsEnabled: boolean;
  onToggleArWaypoints: () => void;
  gyroCompassVisible: boolean;
  onToggleGyroCompass: () => void;
  magnifierActive: boolean;
  onToggleMagnifier: () => void;
  cleanMode: boolean;
  onToggleCleanMode: () => void;
  onCloseAllModals: () => void;
  noModalsActive?: boolean;
  onToggleNoModals?: () => void;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  accent?: 'amber' | 'sky' | 'emerald';
}

const ToggleSwitchRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  onToggle,
  icon,
  accent = 'amber',
}) => {
  const pillActiveClass =
    accent === 'sky'
      ? 'bg-sky-500'
      : accent === 'emerald'
      ? 'bg-emerald-500'
      : 'bg-amber-500';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={id}
      onClick={onToggle}
      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
        checked
          ? 'bg-slate-900 border-slate-700 text-white hover:border-amber-500/50'
          : 'bg-slate-950/70 border-slate-800/80 text-slate-300 hover:bg-slate-900 hover:text-white'
      }`}
    >
      <div className="flex items-start gap-2 min-w-0">
        <div
          className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${
            checked
              ? 'bg-slate-800 border-slate-700 text-amber-400'
              : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold leading-tight">
            {label}
          </div>
          <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
            {description}
          </div>
        </div>
      </div>

      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? pillActiveClass : 'bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-slate-950 transition-transform ${
            checked ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
};

export const UiModalTogglesMenu: React.FC<UiModalTogglesMenuProps> = ({
  landmarkTitle,
  walkTelemetryModalOpen,
  onToggleWalkTelemetryModal,
  quizModalOpen,
  onToggleQuizModal,
  arShareModalOpen,
  onToggleArShareModal,
  liveLocationModalOpen,
  onToggleLiveLocationModal,
  factDialogOpen,
  onToggleFactDialog,
  modelVisibilityDrawerOpen,
  onToggleModelVisibilityDrawer,
  arLensActive,
  onToggleArLens,
  arWaypointsEnabled,
  onToggleArWaypoints,
  gyroCompassVisible,
  onToggleGyroCompass,
  magnifierActive,
  onToggleMagnifier,
  cleanMode,
  onToggleCleanMode,
  onCloseAllModals,
  noModalsActive = false,
  onToggleNoModals,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const summary = summarizeUiModalStates({
    walkTelemetryModalOpen,
    quizModalOpen,
    arShareModalOpen,
    liveLocationModalOpen,
    factDialogOpen,
    modelVisibilityDrawerOpen,
    arLensActive,
    arWaypointsEnabled,
    gyroCompassVisible,
    magnifierActive,
    cleanMode,
  });

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-controls="ui-modal-toggles-drawer"
        aria-label="Toggle UI modals and overlays menu"
        data-testid="hamburger-modal-menu-btn"
        className={`relative flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          menuOpen
            ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
            : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
        }`}
      >
        {menuOpen ? (
          <X className="w-4 h-4 text-amber-400" />
        ) : (
          <Menu className="w-4 h-4 text-amber-400" />
        )}
        <span className="hidden sm:inline">UI Modals</span>
        {summary.activeModalCount > 0 && (
          <span
            data-testid="hamburger-active-modal-count"
            className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-mono font-bold"
          >
            {summary.activeModalCount}
          </span>
        )}
      </button>

      {menuOpen && (
        <div
          id="ui-modal-toggles-drawer"
          role="dialog"
          aria-label="UI Modals and Overlay Toggles"
          data-testid="hamburger-modal-menu"
          className="absolute right-0 top-full mt-2 w-[348px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5.5rem)] overflow-y-auto bg-[#0f172a] border border-slate-700 rounded-2xl shadow-2xl p-3.5 space-y-2.5 z-50"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
            <div>
              <div className="text-[10.5px] font-mono text-amber-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>UI Modal & HUD Registry</span>
              </div>
              <h3 className="text-sm font-bold text-white mt-0.5">
                Modal & Overlay Toggles
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              data-testid="close-hamburger-modal-menu-btn"
              aria-label="Close UI modals menu"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Group 1: UI Modals */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>INTERACTIVE MODALS</span>
              <span className="text-amber-300">
                {summary.activeModalCount} open
              </span>
            </div>

            <div className="space-y-1.5">
              <ToggleSwitchRow
                id="modal-toggle-walk-telemetry"
                label="Walk Simulator & Telemetry"
                description="Trail scrubber, GPS, offline mode, haptics & soundscape"
                checked={walkTelemetryModalOpen}
                onToggle={() => {
                  const opening = !walkTelemetryModalOpen;
                  onToggleWalkTelemetryModal();
                  if (opening) setMenuOpen(false);
                }}
                icon={<Footprints className="w-3.5 h-3.5" />}
                accent="sky"
              />

              <ToggleSwitchRow
                id="modal-toggle-quiz"
                label="Historical Quiz Modal"
                description={`3-question arrival challenge (${landmarkTitle})`}
                checked={quizModalOpen}
                onToggle={() => {
                  const opening = !quizModalOpen;
                  onToggleQuizModal();
                  if (opening) setMenuOpen(false);
                }}
                icon={<HelpCircle className="w-3.5 h-3.5" />}
                accent="amber"
              />

              <ToggleSwitchRow
                id="modal-toggle-ar-share"
                label="Share AR View Modal"
                description="3D snapshot & social share dialog"
                checked={arShareModalOpen}
                onToggle={() => {
                  const opening = !arShareModalOpen;
                  onToggleArShareModal();
                  if (opening) setMenuOpen(false);
                }}
                icon={<Share2 className="w-3.5 h-3.5" />}
                accent="amber"
              />

              <ToggleSwitchRow
                id="modal-toggle-live-location"
                label="Live Location Share Modal"
                description="Temporary GPS & landmark link"
                checked={liveLocationModalOpen}
                onToggle={() => {
                  const opening = !liveLocationModalOpen;
                  onToggleLiveLocationModal();
                  if (opening) setMenuOpen(false);
                }}
                icon={<Radio className="w-3.5 h-3.5" />}
                accent="emerald"
              />

              <ToggleSwitchRow
                id="modal-toggle-fact-dialog"
                label="Historical Fact Detail Card"
                description="Floating AR architectural fact dialog"
                checked={!cleanMode && factDialogOpen}
                onToggle={onToggleFactDialog}
                icon={<FileText className="w-3.5 h-3.5" />}
                accent="amber"
              />

              <ToggleSwitchRow
                id="modal-toggle-model-visibility"
                label="3D Model Visibility Drawer"
                description="Per-landmark mesh & trail toggles"
                checked={!cleanMode && modelVisibilityDrawerOpen}
                onToggle={onToggleModelVisibilityDrawer}
                icon={<Eye className="w-3.5 h-3.5" />}
                accent="sky"
              />
            </div>
          </div>

          {/* Group 2: AR & HUD Overlays */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>AR LENS & HUD OVERLAYS</span>
              <span className="text-sky-300">
                {summary.activeOverlayCount} active
              </span>
            </div>

            <div className="space-y-1.5">
              <ToggleSwitchRow
                id="overlay-toggle-ar-lens"
                label="AR Fact Pin Overlays"
                description="3D historical fact markers & calibration reticle"
                checked={!cleanMode && arLensActive}
                onToggle={onToggleArLens}
                icon={<Sparkles className="w-3.5 h-3.5" />}
                accent="amber"
              />

              <ToggleSwitchRow
                id="overlay-toggle-waypoints"
                label="Next-Stop AR Waypoints"
                description="Breadcrumb trail & next landmark directional card"
                checked={!cleanMode && arWaypointsEnabled}
                onToggle={onToggleArWaypoints}
                icon={<Route className="w-3.5 h-3.5" />}
                accent="sky"
              />

              <ToggleSwitchRow
                id="overlay-toggle-gyro-compass"
                label="3D Gyroscope Compass Panel"
                description="Interactive sightline azimuth & heading dial"
                checked={!cleanMode && gyroCompassVisible}
                onToggle={onToggleGyroCompass}
                icon={<Compass className="w-3.5 h-3.5" />}
                accent="amber"
              />

              <ToggleSwitchRow
                id="overlay-toggle-magnifier"
                label="AR Detail Magnifier Lens"
                description="Movable circular architectural zoom loupe"
                checked={!cleanMode && magnifierActive}
                onToggle={onToggleMagnifier}
                icon={<ZoomIn className="w-3.5 h-3.5" />}
                accent="sky"
              />

              <ToggleSwitchRow
                id="overlay-toggle-clean-mode"
                label="Clean Viewport Mode"
                description="Temporarily hide all floating HUD controls"
                checked={cleanMode}
                onToggle={onToggleCleanMode}
                icon={<Maximize2 className="w-3.5 h-3.5" />}
                accent="amber"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onCloseAllModals}
              disabled={!summary.hasAnyOpenModal}
              data-testid="hamburger-close-all-modals-btn"
              className="flex-1 py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 disabled:pointer-events-none text-slate-200 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Close Modals ({summary.activeModalCount})
            </button>
            {onToggleNoModals && (
              <button
                type="button"
                onClick={() => {
                  if (!noModalsActive) setMenuOpen(false);
                  onToggleNoModals();
                }}
                aria-pressed={noModalsActive}
                data-testid="hamburger-no-modals-btn"
                className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  noModalsActive
                    ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/50'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>{noModalsActive ? 'Restore All' : 'No Modals'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

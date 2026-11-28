import {useEffect, useRef, useState} from 'react';
import {
  Camera,
  CameraOff,
  Circle,
  Crop,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  Square,
  SquareMousePointer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {ExportModal} from './components/ExportModal';
import {InspectorPanel} from './components/InspectorPanel';
import {LibraryView} from './components/LibraryView';
import {StagePreview} from './components/StagePreview';
import {useMediaStudio} from './hooks/useMediaStudio';
import type {CaptureMode, RecordingClip} from './types/recorder';

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const studio = useMediaStudio();
  const [activeView, setActiveView] = useState<'studio' | 'library'>('studio');
  const [exportingClipId, setExportingClipId] = useState<string | null>(null);
  const prevClipCountRef = useRef(0);

  // Automatically open ExportModal when a newly stopped recording clip is added
  useEffect(() => {
    if (studio.clips.length > prevClipCountRef.current) {
      setExportingClipId(studio.clips[0].id);
    }
    prevClipCountRef.current = studio.clips.length;
  }, [studio.clips]);

  const exportingClip: RecordingClip | undefined = studio.clips.find(
    (c) => c.id === exportingClipId
  );

  const handleCaptureModeSelect = (mode: CaptureMode) => {
    if (mode === 'region') {
      studio.setCaptureMode('region');
      if (!studio.screenStream) {
        void studio.startScreenShare('region');
      } else {
        studio.setIsEditingCrop(true);
      }
      return;
    }

    studio.setCaptureMode(mode);
    studio.setIsEditingCrop(false);
    void studio.startScreenShare(mode);
  };

  const isBusyRecording =
    studio.recordingState === 'recording' ||
    studio.recordingState === 'paused' ||
    studio.recordingState === 'countdown';

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0D11] text-slate-100">
      {/* Top Navigation Bar — 3-zone contract */}
      <header className="h-14 px-6 border-b border-white/[0.08] bg-[#0B0D11] flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            setActiveView('studio');
          }}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Kaptura
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveView('studio')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'studio'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Estudio
          </button>
          <button
            type="button"
            onClick={() => setActiveView('library')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'library'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Biblioteca {studio.clips.length > 0 ? `(${studio.clips.length})` : ''}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          {studio.recordingState === 'idle' ? (
            <button
              type="button"
              onClick={() => {
                setActiveView('studio');
                void studio.startRecording();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Circle className="w-3.5 h-3.5 fill-current" />
              Iniciar grabación
            </button>
          ) : (
            <button
              type="button"
              onClick={studio.stopRecording}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-[#0B0D11] hover:bg-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Detener grabación
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col p-4 lg:p-5 gap-4 max-w-[1600px] w-full mx-auto min-h-0">
        {studio.errorMsg && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
            <span className="flex-1 min-w-[240px]">{studio.errorMsg}</span>
            <div className="flex items-center gap-2 shrink-0">
              {studio.displayCaptureBlocked && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-500 text-white font-semibold hover:bg-rose-400 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir en nueva pestaña
                </a>
              )}
              <button
                type="button"
                onClick={() => studio.setErrorMsg(null)}
                className="p-1 rounded hover:bg-rose-500/20 text-rose-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {activeView === 'library' ? (
          <LibraryView
            clips={studio.clips}
            onOpenExport={(clip) => setExportingClipId(clip.id)}
            onDeleteClip={studio.deleteClip}
            onGoToStudio={() => setActiveView('studio')}
          />
        ) : (
          <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
            {/* Left/Center Studio Stage Column */}
            <div className="flex-1 flex flex-col gap-3 min-w-0">
              {/* Source & Capture Mode Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-[#13161D] border border-white/[0.08] rounded-xl">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Mode Segmented Control */}
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
                    {(
                      [
                        {id: 'screen', label: 'Pantalla', icon: Monitor},
                        {id: 'window', label: 'Ventana', icon: SquareMousePointer},
                        {id: 'tab', label: 'Pestaña', icon: Globe},
                        {id: 'region', label: 'Área personalizada', icon: Crop},
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      const active = studio.captureMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isBusyRecording}
                          onClick={() => handleCaptureModeSelect(m.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                            active
                              ? 'bg-[#1D222D] text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Change / Stop Screen Buttons */}
                  <button
                    type="button"
                    disabled={isBusyRecording}
                    onClick={() => studio.startScreenShare(studio.captureMode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    {studio.screenStream ? 'Cambiar fuente' : 'Elegir pantalla'}
                  </button>

                  {studio.screenStream && (
                    <button
                      type="button"
                      disabled={isBusyRecording}
                      onClick={studio.stopScreenShare}
                      title="Dejar de compartir pantalla"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] text-xs text-slate-300 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <MonitorOff className="w-3.5 h-3.5" />
                      Quitar
                    </button>
                  )}

                  {studio.screenStream && studio.captureMode === 'region' && (
                    <button
                      type="button"
                      onClick={() => studio.setIsEditingCrop(!studio.isEditingCrop)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        studio.isEditingCrop
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-blue-600/15 border-blue-500/40 text-blue-300 hover:bg-blue-600/25'
                      }`}
                    >
                      <Crop className="w-3.5 h-3.5" />
                      {studio.isEditingCrop ? 'Aplicar recorte' : 'Ajustar área'}
                    </button>
                  )}
                </div>

                {/* Quick Hardware Toggles */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={studio.toggleCamera}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      studio.cameraConfig.enabled
                        ? 'bg-blue-600/20 border-blue-500/40 text-blue-200'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {studio.cameraConfig.enabled ? (
                      <Camera className="w-3.5 h-3.5" />
                    ) : (
                      <CameraOff className="w-3.5 h-3.5" />
                    )}
                    Cámara
                  </button>

                  <button
                    type="button"
                    onClick={studio.toggleMic}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      studio.micEnabled
                        ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {studio.micEnabled ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5" />
                    )}
                    Micrófono
                  </button>

                  <button
                    type="button"
                    onClick={() => studio.setSystemMuted(!studio.systemMuted)}
                    title={
                      studio.hasSystemAudioTrack
                        ? 'Silenciar / activar audio del sistema'
                        : 'Sin audio de sistema compartido'
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      studio.hasSystemAudioTrack && !studio.systemMuted
                        ? 'bg-blue-600/15 border-blue-500/40 text-blue-200'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {studio.systemMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    Sistema
                  </button>
                </div>
              </div>

              {/* Interactive Compositor Stage */}
              <StagePreview
                screenStream={studio.screenStream}
                cameraStream={studio.cameraStream}
                screenDimensions={studio.screenDimensions}
                captureMode={studio.captureMode}
                cropRegion={studio.cropRegion}
                onChangeCropRegion={studio.setCropRegion}
                isEditingCrop={studio.isEditingCrop}
                onToggleEditCrop={studio.setIsEditingCrop}
                cameraConfig={studio.cameraConfig}
                onChangeCameraConfig={studio.setCameraConfig}
                recordingState={studio.recordingState}
                countdownValue={studio.countdownValue}
                onCancelCountdown={studio.cancelCountdown}
                onStartScreenShare={studio.startScreenShare}
                onToggleCamera={studio.toggleCamera}
              />

              {/* Transport & Recording Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-[#13161D] border border-white/[0.08] rounded-xl">
                {/* Status + Timer */}
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2.5">
                    {studio.recordingState === 'recording' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                    )}
                    <span className="font-mono text-lg font-semibold tabular-nums text-white tracking-tight">
                      {formatTimer(studio.elapsedMs)}
                    </span>
                  </div>
                  <span className="h-4 w-px bg-white/10" />
                  <span className="text-xs text-slate-400">
                    {studio.recordingState === 'idle' && 'Listo para grabar'}
                    {studio.recordingState === 'countdown' && 'Iniciando…'}
                    {studio.recordingState === 'recording' && 'Grabando en curso'}
                    {studio.recordingState === 'paused' && 'Grabación en pausa'}
                  </span>
                </div>

                {/* Transport Buttons */}
                <div className="flex items-center gap-2.5">
                  {studio.recordingState === 'idle' && (
                    <>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300 mr-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={studio.countdownEnabled}
                          onChange={(e) => studio.setCountdownEnabled(e.target.checked)}
                          className="rounded border-white/20 bg-[#0B0D11] text-blue-600 focus:ring-blue-500"
                        />
                        Cuenta regresiva 3s
                      </label>
                      <button
                        type="button"
                        onClick={() => void studio.startRecording()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Circle className="w-3.5 h-3.5 fill-current" />
                        Grabar
                      </button>
                    </>
                  )}

                  {studio.recordingState === 'countdown' && (
                    <button
                      type="button"
                      onClick={studio.cancelCountdown}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancelar inicio
                    </button>
                  )}

                  {studio.recordingState === 'recording' && (
                    <>
                      <button
                        type="button"
                        onClick={studio.pauseRecording}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Pause className="w-4 h-4" />
                        Pausar
                      </button>
                      <button
                        type="button"
                        onClick={studio.stopRecording}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#0B0D11] hover:bg-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        Detener
                      </button>
                    </>
                  )}

                  {studio.recordingState === 'paused' && (
                    <>
                      <button
                        type="button"
                        onClick={studio.resumeRecording}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Reanudar
                      </button>
                      <button
                        type="button"
                        onClick={studio.stopRecording}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#0B0D11] hover:bg-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        Detener
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right Studio Inspector */}
            <InspectorPanel
              captureMode={studio.captureMode}
              onSelectCaptureMode={handleCaptureModeSelect}
              screenStream={studio.screenStream}
              screenSourceLabel={studio.screenSourceLabel}
              screenDimensions={studio.screenDimensions}
              onStartScreenShare={(mode) => void studio.startScreenShare(mode)}
              onStopScreenShare={studio.stopScreenShare}
              cropRegion={studio.cropRegion}
              onChangeCropRegion={studio.setCropRegion}
              isEditingCrop={studio.isEditingCrop}
              onToggleEditCrop={studio.setIsEditingCrop}
              displayCaptureBlocked={studio.displayCaptureBlocked}
              isBusyRecording={isBusyRecording}
              cameraConfig={studio.cameraConfig}
              onChangeCameraConfig={studio.setCameraConfig}
              videoDevices={studio.videoDevices}
              audioDevices={studio.audioDevices}
              onRefreshDevices={studio.refreshDevices}
              onToggleCamera={studio.toggleCamera}
              onChangeCameraDevice={studio.changeCameraDevice}
              micEnabled={studio.micEnabled}
              micDeviceId={studio.micDeviceId}
              micVolume={studio.micVolume}
              onChangeMicVolume={studio.setMicVolume}
              micMuted={studio.micMuted}
              onToggleMicMute={() => studio.setMicMuted(!studio.micMuted)}
              micLevel={studio.micLevel}
              onToggleMic={studio.toggleMic}
              onChangeMicDevice={studio.changeMicDevice}
              systemAudioRequested={studio.systemAudioRequested}
              onChangeSystemAudioRequested={studio.setSystemAudioRequested}
              hasSystemAudioTrack={studio.hasSystemAudioTrack}
              systemVolume={studio.systemVolume}
              onChangeSystemVolume={studio.setSystemVolume}
              systemMuted={studio.systemMuted}
              onToggleSystemMute={() => studio.setSystemMuted(!studio.systemMuted)}
              systemLevel={studio.systemLevel}
              fps={studio.fps}
              onChangeFps={studio.setFps}
              outputResolution={studio.outputResolution}
              onChangeOutputResolution={studio.setOutputResolution}
            />
          </div>
        )}
      </main>

      {/* Screen Selection Confirmation Modal if user tries to record with only camera active */}
      {studio.needsScreenConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#13161D] border border-white/[0.1] rounded-xl p-6 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-white">
                ¿Deseas grabar también tus páginas o pantalla?
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Tienes la cámara activa, pero todavía no seleccionaste ninguna pantalla, ventana ni
                pestaña. Para dar clases grabando las páginas que visitas, elige primero qué
                compartir.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  studio.setNeedsScreenConfirm(false);
                  const stream = await studio.startScreenShare(
                    studio.captureMode === 'region' ? 'screen' : studio.captureMode
                  );
                  if (stream) {
                    void studio.startRecording(true);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Monitor className="w-4 h-4" />
                Elegir pantalla / ventana y empezar a grabar
              </button>
              <button
                type="button"
                onClick={() => void studio.startRecording(true)}
                className="w-full px-4 py-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Grabar solo mi cámara
              </button>
              <button
                type="button"
                onClick={() => studio.setNeedsScreenConfirm(false)}
                className="w-full px-4 py-2 rounded-lg text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Format Export Modal */}
      {exportingClip && (
        <ExportModal
          clip={exportingClip}
          onClose={() => setExportingClipId(null)}
          onRenameClip={studio.renameClip}
        />
      )}
    </div>
  );
}

import React, {useState} from 'react';
import {
  Camera,
  CameraOff,
  Crop,
  ExternalLink,
  FlipHorizontal2,
  Globe,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  RefreshCw,
  Sliders,
  SquareMousePointer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CameraAspect,
  CameraConfig,
  CaptureMode,
  CropRegion,
  MaskShape,
  MediaDeviceOption,
  OutputResolution,
} from '../types/recorder';
import {buildSvgMaskPath, POLYGON_PRESETS} from '../utils/maskGeometry';

interface InspectorPanelProps {
  captureMode: CaptureMode;
  onSelectCaptureMode: (mode: CaptureMode) => void;
  screenStream: MediaStream | null;
  screenSourceLabel: string;
  screenDimensions: {width: number; height: number};
  onStartScreenShare: (mode: CaptureMode) => void;
  onStopScreenShare: () => void;
  cropRegion: CropRegion;
  onChangeCropRegion: (next: CropRegion) => void;
  isEditingCrop: boolean;
  onToggleEditCrop: (editing: boolean) => void;
  displayCaptureBlocked: boolean;
  isBusyRecording: boolean;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: React.Dispatch<React.SetStateAction<CameraConfig>>;
  videoDevices: MediaDeviceOption[];
  audioDevices: MediaDeviceOption[];
  onRefreshDevices: () => void;
  onToggleCamera: () => void;
  onChangeCameraDevice: (deviceId: string) => void;
  micEnabled: boolean;
  micDeviceId: string;
  micVolume: number;
  onChangeMicVolume: (v: number) => void;
  micMuted: boolean;
  onToggleMicMute: () => void;
  micLevel: number;
  onToggleMic: () => void;
  onChangeMicDevice: (deviceId: string) => void;
  systemAudioRequested: boolean;
  onChangeSystemAudioRequested: (req: boolean) => void;
  hasSystemAudioTrack: boolean;
  systemVolume: number;
  onChangeSystemVolume: (v: number) => void;
  systemMuted: boolean;
  onToggleSystemMute: () => void;
  systemLevel: number;
  fps: 30 | 60;
  onChangeFps: (fps: 30 | 60) => void;
  outputResolution: OutputResolution;
  onChangeOutputResolution: (res: OutputResolution) => void;
}

const BORDER_COLORS = [
  {label: 'Blanco', value: '#FFFFFF'},
  {label: 'Negro', value: '#0B0D11'},
  {label: 'Carmesí', value: '#E11D48'},
  {label: 'Azul', value: '#2563EB'},
  {label: 'Esmeralda', value: '#10B981'},
];

const QUICK_POSITIONS = [
  {label: 'Sup. Izq', x: 0.16, y: 0.2},
  {label: 'Sup. Der', x: 0.84, y: 0.2},
  {label: 'Centro', x: 0.5, y: 0.5},
  {label: 'Inf. Izq', x: 0.16, y: 0.78},
  {label: 'Inf. Der', x: 0.84, y: 0.78},
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  captureMode,
  onSelectCaptureMode,
  screenStream,
  screenSourceLabel,
  screenDimensions,
  onStartScreenShare,
  onStopScreenShare,
  cropRegion,
  onChangeCropRegion,
  isEditingCrop,
  onToggleEditCrop,
  displayCaptureBlocked,
  isBusyRecording,
  cameraConfig,
  onChangeCameraConfig,
  videoDevices,
  audioDevices,
  onRefreshDevices,
  onToggleCamera,
  onChangeCameraDevice,
  micEnabled,
  micDeviceId,
  micVolume,
  onChangeMicVolume,
  micMuted,
  onToggleMicMute,
  micLevel,
  onToggleMic,
  onChangeMicDevice,
  systemAudioRequested,
  onChangeSystemAudioRequested,
  hasSystemAudioTrack,
  systemVolume,
  onChangeSystemVolume,
  systemMuted,
  onToggleSystemMute,
  systemLevel,
  fps,
  onChangeFps,
  outputResolution,
  onChangeOutputResolution,
}) => {
  const [activeTab, setActiveTab] = useState<'capture' | 'camera' | 'audio'>('capture');

  const updateCam = (patch: Partial<CameraConfig>) => {
    onChangeCameraConfig((prev) => ({...prev, ...patch}));
  };

  const applyCropPreset = (preset: 'free' | '16:9' | '9:16' | '4:3' | '1:1') => {
    if (preset === 'free') {
      onChangeCropRegion({x: 0.1, y: 0.1, width: 0.8, height: 0.8});
      return;
    }
    const screenRatio = screenDimensions.width / Math.max(1, screenDimensions.height);
    const targetRatio =
      preset === '16:9'
        ? 16 / 9
        : preset === '9:16'
          ? 9 / 16
          : preset === '4:3'
            ? 4 / 3
            : 1;

    let w = 0.72;
    let h = (w * screenRatio) / targetRatio;
    if (h > 0.84) {
      h = 0.84;
      w = (h * targetRatio) / screenRatio;
    }
    onChangeCropRegion({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      width: w,
      height: h,
    });
  };

  return (
    <aside className="w-full lg:w-[356px] shrink-0 bg-[#13161D] border border-white/[0.08] rounded-xl flex flex-col overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="p-2 border-b border-white/[0.08] bg-[#101319]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11]">
          <button
            type="button"
            onClick={() => setActiveTab('capture')}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'capture'
                ? 'bg-[#1D222D] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Captura
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'camera'
                ? 'bg-[#1D222D] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Cámara
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'audio'
                ? 'bg-[#1D222D] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Audio
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'capture' ? (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Origen de pantalla / ventana
                </h3>
                {screenStream && (
                  <button
                    type="button"
                    disabled={isBusyRecording}
                    onClick={onStopScreenShare}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <MonitorOff className="w-3 h-3" />
                    Quitar
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {(
                  [
                    {
                      id: 'screen',
                      title: 'Pantalla completa',
                      desc: 'Ideal para clases: graba todo mientras cambias entre páginas y apps.',
                      icon: Monitor,
                    },
                    {
                      id: 'window',
                      title: 'Ventana del navegador',
                      desc: 'Graba una ventana completa mientras cambias entre tus pestañas.',
                      icon: SquareMousePointer,
                    },
                    {
                      id: 'tab',
                      title: 'Pestaña / Página web',
                      desc: 'Graba una pestaña específica del navegador.',
                      icon: Globe,
                    },
                    {
                      id: 'region',
                      title: 'Área personalizada',
                      desc: 'Recorta un rectángulo exacto sobre la pantalla.',
                      icon: Crop,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const isActive = captureMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isBusyRecording}
                      onClick={() => onSelectCaptureMode(item.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        isActive
                          ? 'bg-blue-600/15 border-blue-500/50 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold inline-flex items-center gap-2">
                          <Icon className="w-4 h-4 text-blue-400" />
                          {item.title}
                        </span>
                        <span className="text-[11px] text-blue-300">
                          {isActive && screenStream ? 'Activa' : 'Elegir'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{item.desc}</p>
                    </button>
                  );
                })}
              </div>

              {screenStream ? (
                <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">Fuente conectada</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {screenDimensions.width} × {screenDimensions.height}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 truncate">
                    {screenSourceLabel || 'Pantalla compartida'}
                  </p>
                  <button
                    type="button"
                    disabled={isBusyRecording}
                    onClick={() => onStartScreenShare(captureMode)}
                    className="w-full py-2 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-40"
                  >
                    Cambiar pantalla o ventana
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isBusyRecording}
                  onClick={() => onStartScreenShare(captureMode)}
                  className="w-full py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-40"
                >
                  Seleccionar pantalla o ventana
                </button>
              )}

              {displayCaptureBlocked && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs text-amber-200">
                  <p className="leading-relaxed">
                    El entorno incrustado bloquea el selector de pantalla. Ábrelo en una pestaña
                    directa del navegador para elegir cualquier pantalla, ventana o área.
                  </p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 text-[#0B0D11] font-semibold hover:bg-amber-400 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir en nueva pestaña
                  </a>
                </div>
              )}
            </section>

            {captureMode === 'region' && (
              <>
                <div className="h-px bg-white/[0.06]" />
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Recorte de área personalizada
                    </h3>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {Math.round(cropRegion.width * screenDimensions.width)} ×{' '}
                      {Math.round(cropRegion.height * screenDimensions.height)} px
                    </span>
                  </div>

                  {screenStream && (
                    <button
                      type="button"
                      onClick={() => onToggleEditCrop(!isEditingCrop)}
                      className={`w-full py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        isEditingCrop
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#0B0D11] border-white/[0.1] text-slate-200 hover:border-white/[0.2]'
                      }`}
                    >
                      {isEditingCrop
                        ? 'Aplicar recorte actual'
                        : 'Ajustar recorte visualmente en pantalla'}
                    </button>
                  )}

                  <div className="grid grid-cols-5 gap-1">
                    {(['free', '16:9', '9:16', '4:3', '1:1'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => applyCropPreset(p)}
                        className="py-1.5 rounded bg-[#0B0D11] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-slate-300 transition-colors cursor-pointer"
                      >
                        {p === 'free' ? 'Libre' : p}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Ancho del área</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {Math.round(cropRegion.width * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        value={Math.round(cropRegion.width * 100)}
                        onChange={(e) => {
                          const w = Number(e.target.value) / 100;
                          onChangeCropRegion({
                            ...cropRegion,
                            width: w,
                            x: Math.min(cropRegion.x, 1 - w),
                          });
                        }}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Alto del área</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {Math.round(cropRegion.height * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={100}
                        value={Math.round(cropRegion.height * 100)}
                        onChange={(e) => {
                          const h = Number(e.target.value) / 100;
                          onChangeCropRegion({
                            ...cropRegion,
                            height: h,
                            y: Math.min(cropRegion.y, 1 - h),
                          });
                        }}
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                </section>
              </>
            )}
          </>
        ) : activeTab === 'camera' ? (
          <>
            {/* Camera Source Toggle & Device Dropdown */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Fuente de cámara</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos"
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      cameraConfig.enabled
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/[0.06] text-slate-300 border border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {cameraConfig.enabled ? (
                      <>
                        <Camera className="w-3.5 h-3.5" />
                        Activa
                      </>
                    ) : (
                      <>
                        <CameraOff className="w-3.5 h-3.5" />
                        Desactivada
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={cameraConfig.deviceId}
                  onChange={(e) => onChangeCameraDevice(e.target.value)}
                  className="flex-1 min-w-0 bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">Cámara predeterminada</option>
                  ) : (
                    videoDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => updateCam({mirror: !cameraConfig.mirror})}
                  title="Voltear imagen (espejo)"
                  className={`p-2 rounded-lg border text-xs transition-colors shrink-0 cursor-pointer ${
                    cameraConfig.mirror
                      ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                      : 'bg-[#0B0D11] border-white/[0.1] text-slate-400 hover:text-white'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                </button>
              </div>
            </section>

            <div className="h-px bg-white/[0.06]" />

            {/* Mask Shape Selector */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Máscara de cámara</h3>
                <span className="text-[11px] text-slate-400">
                  {cameraConfig.maskShape === 'circle'
                    ? 'Circular'
                    : cameraConfig.maskShape === 'rounded'
                      ? 'Cuadrada / Redondeada'
                      : 'Polígono'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {id: 'circle', label: 'Circular'},
                    {id: 'rounded', label: 'Cuadrada'},
                    {id: 'polygon', label: 'Polígono'},
                  ] as {id: MaskShape; label: string}[]
                ).map((shape) => {
                  const previewPath = buildSvgMaskPath(2, 2, 22, 22, {
                    maskShape: shape.id,
                    cornerRadius: shape.id === 'rounded' ? 16 : 0,
                    polygonSides: 6,
                    polygonRotation: 0,
                    polygonInset: 100,
                    polygonCornerSmooth: 6,
                  });
                  const isActive = cameraConfig.maskShape === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() => updateCam({maskShape: shape.id})}
                      className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-600/15 border-blue-500/60 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/[0.15]'
                      }`}
                    >
                      <svg width="26" height="26" viewBox="0 0 26 26">
                        <path
                          d={previewPath}
                          fill={isActive ? 'rgba(59,130,246,0.35)' : 'rgba(255,255,255,0.08)'}
                          stroke={isActive ? '#60A5FA' : '#94A3B8'}
                          strokeWidth="1.5"
                        />
                      </svg>
                      <span className="whitespace-nowrap">{shape.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Rounded Square Options */}
              {cameraConfig.maskShape === 'rounded' && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Proporción</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['1:1', '4:3', '16:9'] as CameraAspect[]).map((asp) => (
                        <button
                          key={asp}
                          type="button"
                          onClick={() => updateCam({aspect: asp})}
                          className={`py-1.5 rounded-md text-xs font-mono tabular-nums border transition-colors cursor-pointer ${
                            cameraConfig.aspect === asp
                              ? 'bg-blue-600/20 border-blue-500/50 text-white'
                              : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {asp}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Redondez de esquinas</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {cameraConfig.cornerRadius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      value={cameraConfig.cornerRadius}
                      onChange={(e) => updateCam({cornerRadius: Number(e.target.value)})}
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              )}

              {/* Customizable Polygon Options */}
              {cameraConfig.maskShape === 'polygon' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-4 gap-1.5">
                    {POLYGON_PRESETS.map((preset) => {
                      const d = buildSvgMaskPath(2, 2, 20, 20, {
                        maskShape: 'polygon',
                        cornerRadius: 0,
                        polygonSides: preset.sides,
                        polygonRotation: preset.rotation,
                        polygonInset: preset.inset,
                        polygonCornerSmooth: preset.cornerSmooth,
                      });
                      const isMatch =
                        cameraConfig.polygonSides === preset.sides &&
                        Math.abs(cameraConfig.polygonInset - preset.inset) <= 2;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          onClick={() =>
                            updateCam({
                              polygonSides: preset.sides,
                              polygonRotation: preset.rotation,
                              polygonInset: preset.inset,
                              polygonCornerSmooth: preset.cornerSmooth,
                            })
                          }
                          className={`flex flex-col items-center gap-1 py-2 px-1 rounded-md border text-[10px] transition-colors cursor-pointer ${
                            isMatch
                              ? 'bg-blue-600/15 border-blue-500/50 text-white'
                              : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <svg width="24" height="24" viewBox="0 0 24 24">
                            <path
                              d={d}
                              fill={isMatch ? 'rgba(59,130,246,0.3)' : 'rgba(255,255,255,0.08)'}
                              stroke={isMatch ? '#60A5FA' : '#94A3B8'}
                              strokeWidth="1.4"
                            />
                          </svg>
                          <span className="truncate max-w-full">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Lados / Vértices</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {cameraConfig.polygonSides}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={12}
                        step={1}
                        value={cameraConfig.polygonSides}
                        onChange={(e) => updateCam({polygonSides: Number(e.target.value)})}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Rotación</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {Math.round(cameraConfig.polygonRotation)}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={cameraConfig.polygonRotation}
                        onChange={(e) => updateCam({polygonRotation: Number(e.target.value)})}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Puntas / Profundidad interior</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {cameraConfig.polygonInset}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={35}
                        max={100}
                        step={1}
                        value={cameraConfig.polygonInset}
                        onChange={(e) => updateCam({polygonInset: Number(e.target.value)})}
                        className="w-full studio-slider"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Suavizado de vértices</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {cameraConfig.polygonCornerSmooth}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={35}
                        step={1}
                        value={cameraConfig.polygonCornerSmooth}
                        onChange={(e) => updateCam({polygonCornerSmooth: Number(e.target.value)})}
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            <div className="h-px bg-white/[0.06]" />

            {/* Size, Opacity, Border, Quick Position */}
            <section className="space-y-3.5">
              <h3 className="text-xs font-semibold text-slate-200">Tamaño, opacidad y marco</h3>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Tamaño en pantalla</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(cameraConfig.widthRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={65}
                  value={Math.round(cameraConfig.widthRatio * 100)}
                  onChange={(e) => updateCam({widthRatio: Number(e.target.value) / 100})}
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Opacidad</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(cameraConfig.opacity * 100)}
                  onChange={(e) => updateCam({opacity: Number(e.target.value) / 100})}
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Grosor de borde</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {cameraConfig.borderWidth} px
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={cameraConfig.borderWidth}
                    onChange={(e) => updateCam({borderWidth: Number(e.target.value)})}
                    className="flex-1 studio-slider"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {BORDER_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() => updateCam({borderColor: c.value})}
                        className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                          cameraConfig.borderColor === c.value
                            ? 'border-blue-400 scale-115'
                            : 'border-white/25'
                        }`}
                        style={{backgroundColor: c.value}}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Positions */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Posición rápida</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    X {Math.round(cameraConfig.x * 100)}% · Y {Math.round(cameraConfig.y * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {QUICK_POSITIONS.map((pos) => (
                    <button
                      key={pos.label}
                      type="button"
                      onClick={() => updateCam({x: pos.x, y: pos.y})}
                      className="py-1.5 px-1 rounded bg-[#0B0D11] hover:bg-white/[0.08] border border-white/[0.08] text-[10px] text-slate-300 transition-colors truncate cursor-pointer"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Microphone Source & Gain */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Micrófono</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos de audio"
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      micEnabled
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/[0.06] text-slate-300 border border-white/[0.08] hover:bg-white/[0.1]'
                    }`}
                  >
                    {micEnabled ? (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        Activo
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3.5 h-3.5" />
                        Desactivado
                      </>
                    )}
                  </button>
                </div>
              </div>

              <select
                value={micDeviceId}
                onChange={(e) => onChangeMicDevice(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              >
                {audioDevices.length === 0 ? (
                  <option value="">Micrófono predeterminado</option>
                ) : (
                  audioDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))
                )}
              </select>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={onToggleMicMute}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white cursor-pointer"
                  >
                    {micMuted ? <MicOff className="w-3.5 h-3.5 text-rose-400" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{micMuted ? 'Silenciado' : 'Ganancia de entrada'}</span>
                  </button>
                  <span className="font-mono tabular-nums text-slate-200">{micVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={micVolume}
                  onChange={(e) => onChangeMicVolume(Number(e.target.value))}
                  className="w-full studio-slider"
                />
                {/* Live Mic Level Meter */}
                <div className="h-1.5 w-full rounded-full bg-[#0B0D11] overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full transition-[width] duration-75 rounded-full"
                    style={{
                      width: `${micLevel}%`,
                      backgroundColor:
                        micLevel > 85 ? '#E11D48' : micLevel > 60 ? '#F59E0B' : '#10B981',
                    }}
                  />
                </div>
              </div>
            </section>

            <div className="h-px bg-white/[0.06]" />

            {/* System Audio Source */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Audio del equipo</h3>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={systemAudioRequested}
                    onChange={(e) => onChangeSystemAudioRequested(e.target.checked)}
                    className="rounded border-white/20 bg-[#0B0D11] text-blue-600 focus:ring-blue-500"
                  />
                  Solicitar al compartir
                </label>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {hasSystemAudioTrack
                  ? 'Pista de audio del sistema conectada y mezclándose en vivo.'
                  : 'Marca "Compartir audio del sistema" o "Compartir audio de la pestaña" al seleccionar tu pantalla o ventana.'}
              </p>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={onToggleSystemMute}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white cursor-pointer"
                  >
                    {systemMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{systemMuted ? 'Silenciado' : 'Volumen del sistema'}</span>
                  </button>
                  <span className="font-mono tabular-nums text-slate-200">{systemVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={systemVolume}
                  onChange={(e) => onChangeSystemVolume(Number(e.target.value))}
                  className="w-full studio-slider"
                />
                {/* Live System Audio Meter */}
                <div className="h-1.5 w-full rounded-full bg-[#0B0D11] overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full transition-[width] duration-75 rounded-full"
                    style={{
                      width: `${systemLevel}%`,
                      backgroundColor:
                        systemLevel > 85 ? '#E11D48' : systemLevel > 60 ? '#F59E0B' : '#3B82F6',
                    }}
                  />
                </div>
              </div>
            </section>

            <div className="h-px bg-white/[0.06]" />

            {/* Output Quality & FPS */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Calidad de grabación</h3>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">Resolución de lienzo</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {id: 'original', label: 'Original'},
                      {id: '1080p', label: '1080p'},
                      {id: '720p', label: '720p'},
                    ] as {id: OutputResolution; label: string}[]
                  ).map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => onChangeOutputResolution(res.id)}
                      className={`py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                        outputResolution === res.id
                          ? 'bg-blue-600/20 border-blue-500/50 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {res.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">Cuadros por segundo (FPS)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([30, 60] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onChangeFps(rate)}
                      className={`py-1.5 rounded-md text-xs font-mono tabular-nums border transition-colors cursor-pointer ${
                        fps === rate
                          ? 'bg-blue-600/20 border-blue-500/50 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {rate} fps
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
};

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Camera,
  Crop,
  FlipHorizontal2,
  Globe,
  Maximize2,
  Monitor,
  Move,
  PictureInPicture2,
  SquareMousePointer,
  X,
} from 'lucide-react';
import type {CameraConfig, CaptureMode, CropRegion, RecordingState} from '../types/recorder';
import {buildSvgMaskPath, getAspectNumericRatio} from '../utils/maskGeometry';

interface StagePreviewProps {
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  screenDimensions: {width: number; height: number};
  captureMode: CaptureMode;
  cropRegion: CropRegion;
  onChangeCropRegion: (next: CropRegion) => void;
  isEditingCrop: boolean;
  onToggleEditCrop: (editing: boolean) => void;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: React.Dispatch<React.SetStateAction<CameraConfig>>;
  recordingState: RecordingState;
  countdownValue: number;
  onCancelCountdown: () => void;
  onStartScreenShare: (mode: CaptureMode) => void;
  onToggleCamera: () => void;
}

type DragType =
  | {kind: 'cam-move'; startX: number; startY: number; origX: number; origY: number}
  | {kind: 'cam-resize'; corner: string; startX: number; startY: number; origWidthRatio: number}
  | {kind: 'crop-move'; startX: number; startY: number; orig: CropRegion}
  | {kind: 'crop-resize'; handle: string; startX: number; startY: number; orig: CropRegion};

export const StagePreview: React.FC<StagePreviewProps> = ({
  screenStream,
  cameraStream,
  screenDimensions,
  captureMode,
  cropRegion,
  onChangeCropRegion,
  isEditingCrop,
  onToggleEditCrop,
  cameraConfig,
  onChangeCameraConfig,
  recordingState,
  countdownValue,
  onCancelCountdown,
  onStartScreenShare,
  onToggleCamera,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const [outerSize, setOuterSize] = useState<{width: number; height: number}>({
    width: 960,
    height: 540,
  });
  const [camHovered, setCamHovered] = useState(false);
  const [activeDrag, setActiveDrag] = useState<DragType | null>(null);

  // Measure outer stage container to maintain exact aspect fit
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const {width, height} = entry.contentRect;
        if (width > 0 && height > 0) {
          setOuterSize({width, height});
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Bind streams to preview <video> elements
  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [screenStream]);

  useEffect(() => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    if (cameraStream && cameraConfig.enabled) {
      vid.srcObject = cameraStream;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [cameraStream, cameraConfig.enabled]);

  // Compute exact stage canvas aspect ratio & pixel dimensions inside outer container
  const stageSize = useMemo(() => {
    let targetRatio = 16 / 9;
    if (screenStream) {
      const baseRatio = screenDimensions.width / Math.max(1, screenDimensions.height);
      if (captureMode === 'region' && !isEditingCrop) {
        targetRatio =
          (cropRegion.width * screenDimensions.width) /
          Math.max(1, cropRegion.height * screenDimensions.height);
      } else {
        targetRatio = baseRatio;
      }
    }

    const availW = Math.max(320, outerSize.width - 24);
    const availH = Math.max(220, outerSize.height - 24);

    let w = availW;
    let h = w / targetRatio;
    if (h > availH) {
      h = availH;
      w = h * targetRatio;
    }
    return {
      width: Math.round(w),
      height: Math.round(h),
    };
  }, [
    captureMode,
    cropRegion.height,
    cropRegion.width,
    isEditingCrop,
    outerSize.height,
    outerSize.width,
    screenDimensions.height,
    screenDimensions.width,
    screenStream,
  ]);

  // Camera pixel dimensions inside stage
  const camBox = useMemo(() => {
    const w = Math.max(48, stageSize.width * cameraConfig.widthRatio);
    const ratio = getAspectNumericRatio(cameraConfig.aspect, cameraConfig.maskShape);
    const h = w / ratio;
    const cx = cameraConfig.x * stageSize.width;
    const cy = cameraConfig.y * stageSize.height;
    const scaledBorder = cameraConfig.borderWidth * (stageSize.width / 1280);
    return {w, h, cx, cy, scaledBorder};
  }, [
    cameraConfig.aspect,
    cameraConfig.borderWidth,
    cameraConfig.maskShape,
    cameraConfig.widthRatio,
    cameraConfig.x,
    cameraConfig.y,
    stageSize.height,
    stageSize.width,
  ]);

  const camSvgPath = useMemo(
    () => buildSvgMaskPath(0, 0, camBox.w, camBox.h, cameraConfig),
    [camBox.h, camBox.w, cameraConfig]
  );

  // Unified pointer move & up handlers for smooth dragging and resizing
  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!activeDrag) return;
      const dx = (e.clientX - activeDrag.startX) / Math.max(1, stageSize.width);
      const dy = (e.clientY - activeDrag.startY) / Math.max(1, stageSize.height);

      if (activeDrag.kind === 'cam-move') {
        const nextX = Math.max(0.03, Math.min(0.97, activeDrag.origX + dx));
        const nextY = Math.max(0.03, Math.min(0.97, activeDrag.origY + dy));
        onChangeCameraConfig((prev) => ({...prev, x: nextX, y: nextY}));
      } else if (activeDrag.kind === 'cam-resize') {
        const signX = activeDrag.corner.includes('r') ? 1 : -1;
        const signY = activeDrag.corner.includes('b') ? 1 : -1;
        const delta = Math.abs(dx) > Math.abs(dy) ? dx * signX * 2 : dy * signY * 2;
        const nextWidth = Math.max(0.1, Math.min(0.68, activeDrag.origWidthRatio + delta));
        onChangeCameraConfig((prev) => ({...prev, widthRatio: nextWidth}));
      } else if (activeDrag.kind === 'crop-move') {
        const {orig} = activeDrag;
        const nextX = Math.max(0, Math.min(1 - orig.width, orig.x + dx));
        const nextY = Math.max(0, Math.min(1 - orig.height, orig.y + dy));
        onChangeCropRegion({...orig, x: nextX, y: nextY});
      } else if (activeDrag.kind === 'crop-resize') {
        const {orig, handle} = activeDrag;
        let {x, y, width, height} = orig;
        const minSize = 0.12;

        if (handle.includes('l')) {
          const maxL = orig.x + orig.width - minSize;
          const newX = Math.max(0, Math.min(maxL, orig.x + dx));
          width = orig.x + orig.width - newX;
          x = newX;
        }
        if (handle.includes('r')) {
          width = Math.max(minSize, Math.min(1 - orig.x, orig.width + dx));
        }
        if (handle.includes('t')) {
          const maxT = orig.y + orig.height - minSize;
          const newY = Math.max(0, Math.min(maxT, orig.y + dy));
          height = orig.y + orig.height - newY;
          y = newY;
        }
        if (handle.includes('b')) {
          height = Math.max(minSize, Math.min(1 - orig.y, orig.height + dy));
        }
        onChangeCropRegion({x, y, width, height});
      }
    },
    [activeDrag, onChangeCameraConfig, onChangeCropRegion, stageSize.height, stageSize.width]
  );

  const handlePointerUp = useCallback(() => {
    setActiveDrag(null);
  }, []);

  useEffect(() => {
    if (!activeDrag) return;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeDrag, handlePointerMove, handlePointerUp]);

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

  const croppedPixelDims = useMemo(() => {
    const w = Math.round(cropRegion.width * screenDimensions.width);
    const h = Math.round(cropRegion.height * screenDimensions.height);
    return {w, h};
  }, [cropRegion.height, cropRegion.width, screenDimensions.height, screenDimensions.width]);

  return (
    <div
      ref={outerRef}
      className="relative flex-1 min-h-[380px] flex items-center justify-center bg-[#07080B] border border-white/[0.08] rounded-xl overflow-hidden select-none"
    >
      {/* Subtle subtle dot grid backdrop outside the stage frame */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.18]"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {/* Exact Aspect Stage Canvas */}
      <div
        className="relative bg-[#0E1117] border border-white/[0.1] rounded-lg overflow-hidden shadow-2xl"
        style={{
          width: `${stageSize.width}px`,
          height: `${stageSize.height}px`,
        }}
      >
        {/* Screen / Window / Cropped Video Layer */}
        {screenStream ? (
          captureMode === 'region' && !isEditingCrop ? (
            <div className="relative w-full h-full overflow-hidden bg-black">
              <video
                ref={screenVideoRef}
                muted
                playsInline
                autoPlay
                className="absolute max-w-none pointer-events-none"
                style={{
                  width: `${(1 / cropRegion.width) * 100}%`,
                  height: `${(1 / cropRegion.height) * 100}%`,
                  left: `-${(cropRegion.x / cropRegion.width) * 100}%`,
                  top: `-${(cropRegion.y / cropRegion.height) * 100}%`,
                }}
              />
            </div>
          ) : (
            <video
              ref={screenVideoRef}
              muted
              playsInline
              autoPlay
              className="w-full h-full object-contain bg-black pointer-events-none"
            />
          )
        ) : (
          /* Empty State when no screen/window is shared yet */
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            {!cameraConfig.enabled ? (
              <div className="max-w-lg space-y-5">
                <div className="mx-auto w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-300">
                  <Monitor className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-slate-100 tracking-tight">
                    Prepara tu escena de grabación
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Elige capturar toda tu pantalla, una ventana específica o un área recortada, y
                    combínala con tu cámara flotante en cualquier máscara.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('screen')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Monitor className="w-4 h-4" />
                    Pantalla completa
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('window')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SquareMousePointer className="w-4 h-4" />
                    Ventana
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('tab')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                    Pestaña web
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('region')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Crop className="w-4 h-4" />
                    Área personalizada
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Solo cámara
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 text-slate-400 max-w-md">
                <PictureInPicture2 className="w-7 h-7 text-slate-500" />
                <p className="text-xs text-slate-300 leading-relaxed">
                  Tu cámara está activa. Para grabar también las páginas o ventanas donde das tu
                  clase, selecciona qué deseas compartir:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('screen')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Pantalla completa
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('window')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <SquareMousePointer className="w-3.5 h-3.5" />
                    Ventana
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartScreenShare('tab')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-slate-100 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Pestaña web
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Interactive Custom Region Crop Editor Overlay */}
        {screenStream && captureMode === 'region' && isEditingCrop && (
          <div className="absolute inset-0 z-20">
            {/* Darkened surround around crop box */}
            <div
              className="absolute inset-0 bg-black/60 pointer-events-none"
              style={{
                clipPath: `polygon(
                  0% 0%, 100% 0%, 100% 100%, 0% 100%,
                  0% ${cropRegion.y * 100}%,
                  ${cropRegion.x * 100}% ${cropRegion.y * 100}%,
                  ${cropRegion.x * 100}% ${(cropRegion.y + cropRegion.height) * 100}%,
                  ${(cropRegion.x + cropRegion.width) * 100}% ${(cropRegion.y + cropRegion.height) * 100}%,
                  ${(cropRegion.x + cropRegion.width) * 100}% ${cropRegion.y * 100}%,
                  0% ${cropRegion.y * 100}%
                )`,
              }}
            />

            {/* Floating crop controls bar */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#13161D]/95 border border-white/[0.12] shadow-xl backdrop-blur-md">
              <span className="text-[11px] font-mono tabular-nums text-slate-300 px-1.5 whitespace-nowrap">
                {croppedPixelDims.w} × {croppedPixelDims.h}
              </span>
              <span className="h-3.5 w-px bg-white/10" />
              {(['free', '16:9', '9:16', '4:3', '1:1'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyCropPreset(p)}
                  className="px-2 py-1 text-[11px] font-medium rounded text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {p === 'free' ? 'Libre' : p}
                </button>
              ))}
              <span className="h-3.5 w-px bg-white/10" />
              <button
                type="button"
                onClick={() => onToggleEditCrop(false)}
                className="px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Aplicar recorte
              </button>
            </div>

            {/* Draggable & Resizable Crop Rectangle */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                setActiveDrag({
                  kind: 'crop-move',
                  startX: e.clientX,
                  startY: e.clientY,
                  orig: cropRegion,
                });
              }}
              className="absolute border-2 border-blue-500 cursor-move"
              style={{
                left: `${cropRegion.x * 100}%`,
                top: `${cropRegion.y * 100}%`,
                width: `${cropRegion.width * 100}%`,
                height: `${cropRegion.height * 100}%`,
              }}
            >
              {/* Rule-of-thirds subtle guides */}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-r border-b border-white/15" />
                <div className="border-b border-white/15" />
                <div className="border-r border-white/15" />
                <div className="border-r border-white/15" />
                <div />
              </div>

              {/* 8 Crop Resize Handles */}
              {[
                {id: 'tl', cls: '-top-1.5 -left-1.5 cursor-nwse-resize'},
                {id: 'tr', cls: '-top-1.5 -right-1.5 cursor-nesw-resize'},
                {id: 'bl', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize'},
                {id: 'br', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize'},
                {id: 't', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'},
                {id: 'b', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'},
                {id: 'l', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize'},
                {id: 'r', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize'},
              ].map((h) => (
                <div
                  key={h.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setActiveDrag({
                      kind: 'crop-resize',
                      handle: h.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: cropRegion,
                    });
                  }}
                  className={`absolute w-3 h-3 rounded-sm bg-white border border-blue-600 shadow ${h.cls}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Draggable, Resizable, Masked Camera Overlay */}
        {cameraConfig.enabled && !isEditingCrop && (
          <div
            onMouseEnter={() => setCamHovered(true)}
            onMouseLeave={() => setCamHovered(false)}
            onPointerDown={(e) => {
              e.stopPropagation();
              setActiveDrag({
                kind: 'cam-move',
                startX: e.clientX,
                startY: e.clientY,
                origX: cameraConfig.x,
                origY: cameraConfig.y,
              });
            }}
            className="absolute z-20 cursor-grab active:cursor-grabbing group"
            style={{
              left: `${camBox.cx}px`,
              top: `${camBox.cy}px`,
              width: `${camBox.w}px`,
              height: `${camBox.h}px`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {/* Masked Video + Border */}
            <div
              className="relative w-full h-full"
              style={{opacity: cameraConfig.opacity}}
            >
              <div
                className="w-full h-full overflow-hidden bg-slate-900"
                style={{
                  clipPath: `path('${camSvgPath}')`,
                }}
              >
                <video
                  ref={cameraVideoRef}
                  muted
                  playsInline
                  autoPlay
                  className="w-full h-full object-cover pointer-events-none"
                  style={{
                    transform: cameraConfig.mirror ? 'scaleX(-1)' : 'none',
                  }}
                />
              </div>

              {cameraConfig.borderWidth > 0 && (
                <svg
                  width={camBox.w}
                  height={camBox.h}
                  viewBox={`0 0 ${camBox.w} ${camBox.h}`}
                  className="absolute inset-0 pointer-events-none overflow-visible"
                >
                  <path
                    d={camSvgPath}
                    fill="none"
                    stroke={cameraConfig.borderColor}
                    strokeWidth={Math.max(1, camBox.scaledBorder)}
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </div>

            {/* Interactive Bounding Frame & Resize Handles (shown on hover or during drag) */}
            {(camHovered || activeDrag?.kind.startsWith('cam')) && (
              <div className="absolute -inset-1 border border-dashed border-blue-400/80 rounded pointer-events-none">
                {/* Quick corner floating mini actions */}
                <div
                  className="absolute -top-8 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#13161D]/95 border border-white/[0.12] shadow-lg pointer-events-auto"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <span className="inline-flex items-center gap-1 px-1 text-[10px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    <Move className="w-3 h-3 text-blue-400" />
                    {Math.round(cameraConfig.widthRatio * 100)}%
                  </span>
                  <button
                    type="button"
                    title="Voltear horizontalmente"
                    onClick={() =>
                      onChangeCameraConfig((prev) => ({...prev, mirror: !prev.mirror}))
                    }
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      cameraConfig.mirror
                        ? 'bg-blue-600/30 text-blue-300'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Restablecer posición"
                    onClick={() =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        x: 0.84,
                        y: 0.78,
                        widthRatio: 0.22,
                      }))
                    }
                    className="p-1 rounded text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Ocultar cámara"
                    onClick={onToggleCamera}
                    className="p-1 rounded text-slate-300 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {/* 4 Corner Resize Handles */}
                {[
                  {id: 'tl', cls: '-top-1.5 -left-1.5 cursor-nwse-resize'},
                  {id: 'tr', cls: '-top-1.5 -right-1.5 cursor-nesw-resize'},
                  {id: 'bl', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize'},
                  {id: 'br', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize'},
                ].map((c) => (
                  <div
                    key={c.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setActiveDrag({
                        kind: 'cam-resize',
                        corner: c.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origWidthRatio: cameraConfig.widthRatio,
                      });
                    }}
                    className={`absolute w-3 h-3 rounded-full bg-white border-2 border-blue-500 shadow pointer-events-auto ${c.cls}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Countdown Overlay */}
        {recordingState === 'countdown' && countdownValue > 0 && (
          <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
            <div className="text-7xl font-bold font-mono tabular-nums text-white tracking-tight">
              {countdownValue}
            </div>
            <p className="text-sm text-slate-300">Preparando grabación…</p>
            <button
              type="button"
              onClick={onCancelCountdown}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

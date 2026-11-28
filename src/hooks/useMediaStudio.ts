import {useCallback, useEffect, useRef, useState} from 'react';
import type {
  CameraConfig,
  CaptureMode,
  CropRegion,
  MediaDeviceOption,
  OutputResolution,
  RecordingClip,
  RecordingState,
} from '../types/recorder';
import {getAspectNumericRatio, traceCanvasMaskPath} from '../utils/maskGeometry';

const DEFAULT_CAMERA_CONFIG: CameraConfig = {
  enabled: false,
  deviceId: '',
  x: 0.84,
  y: 0.78,
  widthRatio: 0.22,
  aspect: '1:1',
  maskShape: 'circle',
  cornerRadius: 18,
  polygonSides: 6,
  polygonRotation: 0,
  polygonInset: 100,
  polygonCornerSmooth: 8,
  opacity: 1,
  mirror: true,
  borderWidth: 3,
  borderColor: '#FFFFFF',
};

const DEFAULT_CROP_REGION: CropRegion = {
  x: 0.1,
  y: 0.1,
  width: 0.8,
  height: 0.8,
};

function makeEven(n: number): number {
  const rounded = Math.round(n);
  return Math.max(2, rounded % 2 === 0 ? rounded : rounded - 1);
}

function pickSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

export function useMediaStudio() {
  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [cameraConfig, setCameraConfig] = useState<CameraConfig>(DEFAULT_CAMERA_CONFIG);
  const [cropRegion, setCropRegion] = useState<CropRegion>(DEFAULT_CROP_REGION);
  const [isEditingCrop, setIsEditingCrop] = useState<boolean>(false);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceOption[]>([]);

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [micDeviceId, setMicDeviceId] = useState<string>('');
  const [micVolume, setMicVolume] = useState<number>(100);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);

  const [systemAudioRequested, setSystemAudioRequested] = useState<boolean>(true);
  const [hasSystemAudioTrack, setHasSystemAudioTrack] = useState<boolean>(false);
  const [systemVolume, setSystemVolume] = useState<number>(100);
  const [systemMuted, setSystemMuted] = useState<boolean>(false);
  const [systemLevel, setSystemLevel] = useState<number>(0);

  const [fps, setFps] = useState<30 | 60>(30);
  const [outputResolution, setOutputResolution] = useState<OutputResolution>('1080p');
  const [countdownEnabled, setCountdownEnabled] = useState<boolean>(true);
  const [countdownValue, setCountdownValue] = useState<number>(0);

  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [displayCaptureBlocked, setDisplayCaptureBlocked] = useState<boolean>(false);
  const [screenSourceLabel, setScreenSourceLabel] = useState<string>('');
  const [needsScreenConfirm, setNeedsScreenConfirm] = useState<boolean>(false);

  const [screenDimensions, setScreenDimensions] = useState<{width: number; height: number}>({
    width: 1920,
    height: 1080,
  });

  // Refs for live compositor & recorder access without stale closures
  const cameraConfigRef = useRef(cameraConfig);
  const cropRegionRef = useRef(cropRegion);
  const captureModeRef = useRef(captureMode);
  const fpsRef = useRef(fps);
  const outputResolutionRef = useRef(outputResolution);
  const recordingStateRef = useRef(recordingState);

  cameraConfigRef.current = cameraConfig;
  cropRegionRef.current = cropRegion;
  captureModeRef.current = captureMode;
  fpsRef.current = fps;
  outputResolutionRef.current = outputResolution;
  recordingStateRef.current = recordingState;

  const screenVideoElRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoElRef = useRef<HTMLVideoElement | null>(null);
  const compositorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // AudioContext mixer refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);

  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const activeStartTimestampRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const workerRef = useRef<Worker | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  // Mount compositor video & canvas elements inside a tiny live DOM container
  // so Chromium never throttles/stops decoding when switching to other tabs/pages.
  useEffect(() => {
    const holder = document.createElement('div');
    holder.setAttribute('aria-hidden', 'true');
    holder.style.position = 'fixed';
    holder.style.right = '0';
    holder.style.bottom = '0';
    holder.style.width = '2px';
    holder.style.height = '2px';
    holder.style.opacity = '0.001';
    holder.style.pointerEvents = 'none';
    holder.style.overflow = 'hidden';
    holder.style.zIndex = '-1';

    const screenVideo = document.createElement('video');
    screenVideo.muted = true;
    screenVideo.playsInline = true;
    screenVideo.autoplay = true;
    screenVideo.width = 2;
    screenVideo.height = 2;
    screenVideoElRef.current = screenVideo;

    const camVideo = document.createElement('video');
    camVideo.muted = true;
    camVideo.playsInline = true;
    camVideo.autoplay = true;
    camVideo.width = 2;
    camVideo.height = 2;
    cameraVideoElRef.current = camVideo;

    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    canvas.style.width = '2px';
    canvas.style.height = '2px';
    compositorCanvasRef.current = canvas;

    holder.appendChild(screenVideo);
    holder.appendChild(camVideo);
    holder.appendChild(canvas);
    document.body.appendChild(holder);

    return () => {
      screenVideo.srcObject = null;
      camVideo.srcObject = null;
      holder.remove();
    };
  }, []);

  // Device enumeration
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videos: MediaDeviceOption[] = [];
      const audios: MediaDeviceOption[] = [];
      let camIndex = 1;
      let micIndex = 1;

      for (const d of devices) {
        if (d.kind === 'videoinput') {
          videos.push({
            deviceId: d.deviceId,
            label: d.label || `Cámara ${camIndex++}`,
            kind: d.kind,
          });
        } else if (d.kind === 'audioinput') {
          audios.push({
            deviceId: d.deviceId,
            label: d.label || `Micrófono ${micIndex++}`,
            kind: d.kind,
          });
        }
      }
      setVideoDevices(videos);
      setAudioDevices(audios);

      setCameraConfig((prev) => {
        if (!prev.deviceId && videos.length > 0) {
          return {...prev, deviceId: videos[0].deviceId};
        }
        return prev;
      });
      setMicDeviceId((prev) => (!prev && audios.length > 0 ? audios[0].deviceId : prev));
    } catch {
      // Ignore enumeration errors before permission
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    };
  }, [refreshDevices]);

  // Initialize or resume AudioContext mixer
  const ensureAudioMixer = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();

      const micGain = ctx.createGain();
      const micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 256;
      micGain.connect(micAnalyser);
      micGain.connect(dest);

      const sysGain = ctx.createGain();
      const sysAnalyser = ctx.createAnalyser();
      sysAnalyser.fftSize = 256;
      sysGain.connect(sysAnalyser);
      sysGain.connect(dest);

      audioCtxRef.current = ctx;
      mixedDestRef.current = dest;
      micGainRef.current = micGain;
      micAnalyserRef.current = micAnalyser;
      sysGainRef.current = sysGain;
      sysAnalyserRef.current = sysAnalyser;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Update Gain nodes smoothly
  useEffect(() => {
    if (micGainRef.current) {
      micGainRef.current.gain.value = micEnabled && !micMuted ? micVolume / 100 : 0;
    }
  }, [micEnabled, micMuted, micVolume]);

  useEffect(() => {
    if (sysGainRef.current) {
      sysGainRef.current.gain.value = !systemMuted ? systemVolume / 100 : 0;
    }
  }, [systemMuted, systemVolume]);

  // Live audio level meter loop
  useEffect(() => {
    let rafId = 0;
    const micData = new Uint8Array(128);
    const sysData = new Uint8Array(128);

    const computeLevel = (analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer>) => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let maxDev = 0;
      for (let i = 0; i < buf.length; i++) {
        const dev = Math.abs(buf[i] - 128) / 128;
        if (dev > maxDev) maxDev = dev;
      }
      return Math.min(100, Math.round(maxDev * 165));
    };

    const tick = () => {
      if (micStream && micEnabled && !micMuted) {
        setMicLevel(computeLevel(micAnalyserRef.current, micData));
      } else {
        setMicLevel(0);
      }
      if (hasSystemAudioTrack && !systemMuted) {
        setSystemLevel(computeLevel(sysAnalyserRef.current, sysData));
      } else {
        setSystemLevel(0);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [micStream, micEnabled, micMuted, hasSystemAudioTrack, systemMuted]);

  // Connect microphone stream
  const startMicStream = useCallback(
    async (targetDeviceId?: string) => {
      try {
        setErrorMsg(null);
        const ctx = ensureAudioMixer();
        if (micSourceRef.current) {
          micSourceRef.current.disconnect();
          micSourceRef.current = null;
        }
        if (micStream) {
          micStream.getTracks().forEach((t) => t.stop());
        }

        const constraints: MediaStreamConstraints = {
          audio: targetDeviceId
            ? {deviceId: {exact: targetDeviceId}, echoCancellation: true, noiseSuppression: true}
            : {echoCancellation: true, noiseSuppression: true},
          video: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        const source = ctx.createMediaStreamSource(stream);
        if (micGainRef.current) {
          source.connect(micGainRef.current);
        }
        micSourceRef.current = source;
        setMicStream(stream);
        setMicEnabled(true);
        await refreshDevices();
        return stream;
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Permiso de micrófono denegado. Habilítalo en la configuración del navegador.'
            : 'No se pudo acceder al micrófono seleccionado.';
        setErrorMsg(msg);
        setMicEnabled(false);
        return null;
      }
    },
    [ensureAudioMixer, micStream, refreshDevices]
  );

  const stopMicStream = useCallback(() => {
    if (micSourceRef.current) {
      micSourceRef.current.disconnect();
      micSourceRef.current = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      setMicStream(null);
    }
    setMicEnabled(false);
  }, [micStream]);

  // Connect camera stream
  const startCameraStream = useCallback(
    async (targetDeviceId?: string) => {
      try {
        setErrorMsg(null);
        if (cameraStream) {
          cameraStream.getTracks().forEach((t) => t.stop());
        }
        const constraints: MediaStreamConstraints = {
          video: targetDeviceId
            ? {deviceId: {exact: targetDeviceId}, width: {ideal: 1280}, height: {ideal: 720}}
            : {width: {ideal: 1280}, height: {ideal: 720}},
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cameraVideoElRef.current) {
          cameraVideoElRef.current.srcObject = stream;
          cameraVideoElRef.current.play().catch(() => {});
        }
        setCameraStream(stream);
        setCameraConfig((prev) => ({
          ...prev,
          enabled: true,
          deviceId: targetDeviceId || prev.deviceId,
        }));
        await refreshDevices();
        return stream;
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador.'
            : 'No se encontró o no se pudo iniciar la cámara seleccionada.';
        setErrorMsg(msg);
        setCameraConfig((prev) => ({...prev, enabled: false}));
        return null;
      }
    },
    [cameraStream, refreshDevices]
  );

  const stopCameraStream = useCallback(() => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    }
    if (cameraVideoElRef.current) {
      cameraVideoElRef.current.srcObject = null;
    }
    setCameraConfig((prev) => ({...prev, enabled: false}));
  }, [cameraStream]);

  const toggleCamera = useCallback(async () => {
    if (cameraConfig.enabled && cameraStream) {
      stopCameraStream();
    } else {
      await startCameraStream(cameraConfig.deviceId || undefined);
    }
  }, [cameraConfig.enabled, cameraConfig.deviceId, cameraStream, startCameraStream, stopCameraStream]);

  const changeCameraDevice = useCallback(
    async (deviceId: string) => {
      setCameraConfig((prev) => ({...prev, deviceId}));
      if (cameraConfig.enabled) {
        await startCameraStream(deviceId);
      }
    },
    [cameraConfig.enabled, startCameraStream]
  );

  const changeMicDevice = useCallback(
    async (deviceId: string) => {
      setMicDeviceId(deviceId);
      if (micEnabled) {
        await startMicStream(deviceId);
      }
    },
    [micEnabled, startMicStream]
  );

  const toggleMic = useCallback(async () => {
    if (micEnabled && micStream) {
      stopMicStream();
    } else {
      await startMicStream(micDeviceId || undefined);
    }
  }, [micEnabled, micStream, micDeviceId, startMicStream, stopMicStream]);

  // Stop screen stream helper
  const stopScreenShare = useCallback(() => {
    if (sysSourceRef.current) {
      sysSourceRef.current.disconnect();
      sysSourceRef.current = null;
    }
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
    }
    if (screenVideoElRef.current) {
      screenVideoElRef.current.srcObject = null;
    }
    setScreenSourceLabel('');
    setHasSystemAudioTrack(false);
    setIsEditingCrop(false);
  }, [screenStream]);

  // Start Screen / Window / Region share
  const startScreenShare = useCallback(
    async (mode: CaptureMode) => {
      setErrorMsg(null);
      setDisplayCaptureBlocked(false);
      setCaptureMode(mode);

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        setDisplayCaptureBlocked(true);
        setErrorMsg(
          'Tu navegador o esta vista incrustada no expone captura de pantalla (getDisplayMedia). Abre la aplicación en una pestaña independiente.'
        );
        return null;
      }

      const acquireDisplay = async (): Promise<MediaStream> => {
        const videoConstraints: MediaTrackConstraints & {displaySurface?: string} =
          mode === 'window'
            ? {displaySurface: 'window', frameRate: {ideal: fps}}
            : mode === 'tab'
              ? {displaySurface: 'browser', frameRate: {ideal: fps}}
              : mode === 'screen'
                ? {displaySurface: 'monitor', frameRate: {ideal: fps}}
                : {frameRate: {ideal: fps}};

        try {
          return await navigator.mediaDevices.getDisplayMedia({
            video: videoConstraints,
            audio: systemAudioRequested,
          });
        } catch (firstErr) {
          // Retry with plain constraints if displaySurface or audio constraint is rejected
          if (
            firstErr instanceof TypeError ||
            (firstErr instanceof DOMException &&
              (firstErr.name === 'OverconstrainedError' || firstErr.name === 'NotSupportedError'))
          ) {
            try {
              return await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: systemAudioRequested,
              });
            } catch {
              return await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false,
              });
            }
          }
          throw firstErr;
        }
      };

      try {
        // Call getDisplayMedia synchronously from user gesture before cleaning old tracks
        const stream = await acquireDisplay();
        const ctx = ensureAudioMixer();

        if (sysSourceRef.current) {
          sysSourceRef.current.disconnect();
          sysSourceRef.current = null;
        }
        if (screenStream) {
          screenStream.getTracks().forEach((t) => t.stop());
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          setScreenSourceLabel(videoTrack.label || 'Fuente de pantalla compartida');
          const settings = videoTrack.getSettings();
          if (settings.width && settings.height) {
            setScreenDimensions({width: settings.width, height: settings.height});
          }
          videoTrack.onended = () => {
            setScreenStream(null);
            setScreenSourceLabel('');
            setHasSystemAudioTrack(false);
            setIsEditingCrop(false);
            if (sysSourceRef.current) {
              sysSourceRef.current.disconnect();
              sysSourceRef.current = null;
            }
            if (
              recordingStateRef.current === 'recording' ||
              recordingStateRef.current === 'paused'
            ) {
              mediaRecorderRef.current?.stop();
            }
          };
        }

        if (screenVideoElRef.current) {
          const sv = screenVideoElRef.current;
          sv.srcObject = stream;
          const syncDims = () => {
            if (sv.videoWidth && sv.videoHeight) {
              setScreenDimensions({width: sv.videoWidth, height: sv.videoHeight});
            }
          };
          sv.onloadedmetadata = syncDims;
          sv.onresize = syncDims;
          await sv.play().catch(() => {});
        }

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length > 0) {
          const audioOnlyStream = new MediaStream(audioTracks);
          const sysSource = ctx.createMediaStreamSource(audioOnlyStream);
          if (sysGainRef.current) {
            sysSource.connect(sysGainRef.current);
          }
          sysSourceRef.current = sysSource;
          setHasSystemAudioTrack(true);
        } else {
          setHasSystemAudioTrack(false);
        }

        setScreenStream(stream);
        if (mode === 'region') {
          setIsEditingCrop(true);
        } else {
          setIsEditingCrop(false);
        }
        return stream;
      } catch (err) {
        const message = err instanceof Error ? err.message.toLowerCase() : '';
        const isPolicyBlocked =
          message.includes('permissions policy') ||
          message.includes('disallowed') ||
          message.includes('feature policy') ||
          (err instanceof DOMException && err.name === 'SecurityError');

        if (isPolicyBlocked) {
          setDisplayCaptureBlocked(true);
          setErrorMsg(
            'El contenedor de vista previa bloquea la captura de pantalla por política de permisos del navegador. Ábrelo en una pestaña independiente para elegir pantalla, ventana o área.'
          );
        } else if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setErrorMsg(
            'No se seleccionó ninguna pantalla o ventana. Vuelve a intentarlo y elige una fuente en el diálogo del navegador.'
          );
        } else {
          setErrorMsg(
            `No fue posible iniciar la captura de pantalla${err instanceof Error && err.message ? `: ${err.message}` : '.'}`
          );
        }
        return null;
      }
    },
    [ensureAudioMixer, fps, screenStream, systemAudioRequested]
  );

  // Compute target recording canvas dimensions
  const computeTargetDimensions = useCallback((): {width: number; height: number; sx: number; sy: number; sw: number; sh: number} => {
    const screenVid = screenVideoElRef.current;
    const hasScreen = Boolean(screenVid && screenVid.srcObject && screenVid.videoWidth > 0);

    let rawW = hasScreen ? screenVid!.videoWidth : 1280;
    let rawH = hasScreen ? screenVid!.videoHeight : 720;
    let sx = 0;
    let sy = 0;
    let sw = rawW;
    let sh = rawH;

    if (hasScreen && captureModeRef.current === 'region') {
      const crop = cropRegionRef.current;
      sx = Math.max(0, Math.round(crop.x * rawW));
      sy = Math.max(0, Math.round(crop.y * rawH));
      sw = Math.max(16, Math.round(crop.width * rawW));
      sh = Math.max(16, Math.round(crop.height * rawH));
      if (sx + sw > rawW) sw = rawW - sx;
      if (sy + sh > rawH) sh = rawH - sy;
    }

    const resPref = outputResolutionRef.current;
    let targetW = sw;
    let targetH = sh;

    if (resPref === '1080p') {
      const scale = Math.min(1, 1920 / sw, 1080 / sh);
      targetW = sw * scale;
      targetH = sh * scale;
    } else if (resPref === '720p') {
      const scale = Math.min(1, 1280 / sw, 720 / sh);
      targetW = sw * scale;
      targetH = sh * scale;
    }

    return {
      width: makeEven(targetW),
      height: makeEven(targetH),
      sx,
      sy,
      sw,
      sh,
    };
  }, []);

  // Draw one composited frame onto recording canvas
  const drawCompositorFrame = useCallback(() => {
    const canvas = compositorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims = computeTargetDimensions();
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }

    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#0B0D11';
    ctx.fillRect(0, 0, W, H);

    const screenVid = screenVideoElRef.current;
    if (screenVid && screenVid.srcObject) {
      if (screenVid.paused) {
        screenVid.play().catch(() => {});
      }
      if (screenVid.readyState >= 2 && screenVid.videoWidth > 0) {
        ctx.drawImage(screenVid, dims.sx, dims.sy, dims.sw, dims.sh, 0, 0, W, H);
      }
    }

    // Draw camera overlay if enabled and ready
    const camCfg = cameraConfigRef.current;
    const camVid = cameraVideoElRef.current;
    if (camCfg.enabled && camVid && camVid.srcObject) {
      if (camVid.paused) {
        camVid.play().catch(() => {});
      }
    }
    if (camCfg.enabled && camVid && camVid.srcObject && camVid.readyState >= 2 && camVid.videoWidth > 0) {
      const camW = W * camCfg.widthRatio;
      const ratio = getAspectNumericRatio(camCfg.aspect, camCfg.maskShape);
      const camH = camW / ratio;
      const cx = camCfg.x * W;
      const cy = camCfg.y * H;
      const camX = cx - camW / 2;
      const camY = cy - camH / 2;

      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, camCfg.opacity));

      traceCanvasMaskPath(ctx, camX, camY, camW, camH, camCfg);
      ctx.save();
      ctx.clip();

      // Cover-fit camera video inside mask bounding box
      const vidW = camVid.videoWidth;
      const vidH = camVid.videoHeight;
      const vidRatio = vidW / vidH;
      const boxRatio = camW / camH;

      let drawW = camW;
      let drawH = camH;
      let drawX = camX;
      let drawY = camY;

      if (vidRatio > boxRatio) {
        drawH = camH;
        drawW = camH * vidRatio;
        drawX = camX - (drawW - camW) / 2;
      } else {
        drawW = camW;
        drawH = camW / vidRatio;
        drawY = camY - (drawH - camH) / 2;
      }

      if (camCfg.mirror) {
        ctx.translate(cx, cy);
        ctx.scale(-1, 1);
        ctx.translate(-cx, -cy);
      }

      ctx.drawImage(camVid, drawX, drawY, drawW, drawH);
      ctx.restore();

      if (camCfg.borderWidth > 0) {
        traceCanvasMaskPath(ctx, camX, camY, camW, camH, camCfg);
        ctx.lineWidth = camCfg.borderWidth * (W / 1280);
        ctx.strokeStyle = camCfg.borderColor;
        ctx.stroke();
      }

      ctx.restore();
    }
  }, [computeTargetDimensions]);

  // Background-safe Web Worker frame ticker during recording
  const startWorkerLoop = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    const workerCode = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data.type === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(() => self.postMessage('tick'), e.data.interval);
        } else if (e.data.type === 'stop') {
          if (timer) clearInterval(timer);
          timer = null;
        }
      };
    `;
    const blob = new Blob([workerCode], {type: 'application/javascript'});
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    URL.revokeObjectURL(url);

    worker.onmessage = () => {
      if (recordingStateRef.current === 'recording') {
        drawCompositorFrame();
      }
    };
    worker.postMessage({type: 'start', interval: Math.round(1000 / fpsRef.current)});
    workerRef.current = worker;
  }, [drawCompositorFrame]);

  const stopWorkerLoop = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({type: 'stop'});
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  // Elapsed active recording timer
  useEffect(() => {
    if (recordingState !== 'recording') return;
    const id = window.setInterval(() => {
      const now = performance.now();
      setElapsedMs(accumulatedMsRef.current + (now - activeStartTimestampRef.current));
    }, 100);
    return () => clearInterval(id);
  }, [recordingState]);

  const beginActualRecording = useCallback(async () => {
    setErrorMsg(null);
    ensureAudioMixer();

    // Ensure mic is connected if micEnabled is on and no stream yet
    if (micEnabled && !micStream) {
      await startMicStream(micDeviceId || undefined);
    }

    // Draw initial frame so canvas stream has valid dimensions immediately
    drawCompositorFrame();
    const canvas = compositorCanvasRef.current;
    if (!canvas) return;

    const canvasStream = canvas.captureStream(fpsRef.current);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    const hasMic = Boolean(micEnabled && micStream && micStream.getAudioTracks().length > 0);
    const hasSys = Boolean(hasSystemAudioTrack);
    const hasAudio = hasMic || hasSys;

    if (hasAudio && mixedDestRef.current) {
      const audioTracks = mixedDestRef.current.stream.getAudioTracks();
      combinedTracks.push(...audioTracks);
    }

    const finalStream = new MediaStream(combinedTracks);
    const mimeType = pickSupportedMimeType();

    recordedChunksRef.current = [];
    const recorder = new MediaRecorder(finalStream, {
      mimeType,
      videoBitsPerSecond: outputResolutionRef.current === '720p' ? 4_000_000 : 8_000_000,
    });

    const captureWidth = canvas.width;
    const captureHeight = canvas.height;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stopWorkerLoop();
      canvasStream.getTracks().forEach((t) => t.stop());

      const totalDuration =
        recordingStateRef.current === 'recording'
          ? accumulatedMsRef.current + (performance.now() - activeStartTimestampRef.current)
          : accumulatedMsRef.current;

      setRecordingState('idle');
      setElapsedMs(0);

      const blob = new Blob(recordedChunksRef.current, {type: mimeType});
      if (blob.size === 0) return;

      const url = URL.createObjectURL(blob);
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const name = `Grabación ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

      const newClip: RecordingClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        blob,
        url,
        mimeType,
        durationMs: Math.max(500, Math.round(totalDuration)),
        width: captureWidth,
        height: captureHeight,
        hasAudio,
        createdAt: Date.now(),
      };

      setClips((prev) => [newClip, ...prev]);
    };

    mediaRecorderRef.current = recorder;
    accumulatedMsRef.current = 0;
    activeStartTimestampRef.current = performance.now();
    setElapsedMs(0);
    setRecordingState('recording');
    setIsEditingCrop(false);

    startWorkerLoop();
    recorder.start(500);
  }, [
    drawCompositorFrame,
    ensureAudioMixer,
    hasSystemAudioTrack,
    micDeviceId,
    micEnabled,
    micStream,
    startMicStream,
    startWorkerLoop,
    stopWorkerLoop,
  ]);

  const startRecording = useCallback(
    async (allowCameraOnly = false) => {
      if (recordingState !== 'idle') return;
      if (!screenStream && !cameraConfig.enabled) {
        setErrorMsg('Activa una pantalla, ventana, pestaña o la cámara antes de iniciar la grabación.');
        return;
      }

      if (!screenStream && cameraConfig.enabled && !allowCameraOnly) {
        setNeedsScreenConfirm(true);
        return;
      }

      setNeedsScreenConfirm(false);

      if (countdownEnabled) {
        setRecordingState('countdown');
        setCountdownValue(3);
        let remaining = 3;
        countdownTimerRef.current = window.setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            if (countdownTimerRef.current) {
              clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            setCountdownValue(0);
            void beginActualRecording();
          } else {
            setCountdownValue(remaining);
          }
        }, 1000);
      } else {
        await beginActualRecording();
      }
    },
    [beginActualRecording, cameraConfig.enabled, countdownEnabled, recordingState, screenStream]
  );

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(0);
    setRecordingState('idle');
  }, []);

  const pauseRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      accumulatedMsRef.current += performance.now() - activeStartTimestampRef.current;
      rec.pause();
      setRecordingState('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'paused') {
      activeStartTimestampRef.current = performance.now();
      rec.resume();
      setRecordingState('recording');
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (recordingState === 'countdown') {
      cancelCountdown();
      return;
    }
    const rec = mediaRecorderRef.current;
    if (rec && (rec.state === 'recording' || rec.state === 'paused')) {
      rec.stop();
    }
  }, [cancelCountdown, recordingState]);

  const deleteClip = useCallback((clipId: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === clipId);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((c) => c.id !== clipId);
    });
  }, []);

  const renameClip = useCallback((clipId: string, newName: string) => {
    setClips((prev) => prev.map((c) => (c.id === clipId ? {...c, name: newName.trim() || c.name} : c)));
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopWorkerLoop();
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      screenStream?.getTracks().forEach((t) => t.stop());
      cameraStream?.getTracks().forEach((t) => t.stop());
      micStream?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    captureMode,
    setCaptureMode,
    cameraConfig,
    setCameraConfig,
    cropRegion,
    setCropRegion,
    isEditingCrop,
    setIsEditingCrop,
    videoDevices,
    audioDevices,
    refreshDevices,
    screenStream,
    cameraStream,
    micStream,
    screenDimensions,
    startScreenShare,
    stopScreenShare,
    toggleCamera,
    startCameraStream,
    stopCameraStream,
    changeCameraDevice,
    micEnabled,
    micDeviceId,
    micVolume,
    setMicVolume,
    micMuted,
    setMicMuted,
    micLevel,
    toggleMic,
    changeMicDevice,
    systemAudioRequested,
    setSystemAudioRequested,
    hasSystemAudioTrack,
    systemVolume,
    setSystemVolume,
    systemMuted,
    setSystemMuted,
    systemLevel,
    fps,
    setFps,
    outputResolution,
    setOutputResolution,
    countdownEnabled,
    setCountdownEnabled,
    countdownValue,
    recordingState,
    elapsedMs,
    clips,
    deleteClip,
    renameClip,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelCountdown,
    errorMsg,
    setErrorMsg,
    displayCaptureBlocked,
    screenSourceLabel,
    needsScreenConfirm,
    setNeedsScreenConfirm,
  };
}

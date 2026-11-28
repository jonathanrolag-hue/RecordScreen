export type CaptureMode = 'screen' | 'window' | 'tab' | 'region';

export type MaskShape = 'circle' | 'rounded' | 'polygon';

export type CameraAspect = '1:1' | '4:3' | '16:9';

export interface CameraConfig {
  enabled: boolean;
  deviceId: string;
  /** Normalized center X (0..1) relative to stage width */
  x: number;
  /** Normalized center Y (0..1) relative to stage height */
  y: number;
  /** Camera box width as fraction of stage width (0.10..0.65) */
  widthRatio: number;
  aspect: CameraAspect;
  maskShape: MaskShape;
  /** Corner roundness percentage (0..50) for 'rounded' mask */
  cornerRadius: number;
  /** Number of primary vertices (3..12) for 'polygon' mask */
  polygonSides: number;
  /** Rotation angle in degrees (0..360) for 'polygon' mask */
  polygonRotation: number;
  /** Inner vertex radius percentage (35..100); <100 creates star/badge shapes */
  polygonInset: number;
  /** Corner smoothing percentage (0..35) for 'polygon' mask */
  polygonCornerSmooth: number;
  /** Opacity (0.1..1) */
  opacity: number;
  mirror: boolean;
  borderWidth: number;
  borderColor: string;
}

export interface CropRegion {
  /** Normalized top-left X (0..1) */
  x: number;
  /** Normalized top-left Y (0..1) */
  y: number;
  /** Normalized width (0.1..1) */
  width: number;
  /** Normalized height (0.1..1) */
  height: number;
}

export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused';

export type OutputResolution = 'original' | '1080p' | '720p';

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif' | 'mp3';

export type ExportQuality = 'high' | 'balanced' | 'compact';

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
}

export interface RecordingClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
  width: number;
  height: number;
  hasAudio: boolean;
  createdAt: number;
}

export interface PolygonPreset {
  id: string;
  label: string;
  sides: number;
  rotation: number;
  inset: number;
  cornerSmooth: number;
}

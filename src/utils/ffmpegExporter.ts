import {FFmpeg} from '@ffmpeg/ffmpeg';
import {fetchFile, toBlobURL} from '@ffmpeg/util';
import type {ExportFormat, ExportQuality} from '../types/recorder';

export interface FormatOption {
  id: ExportFormat;
  label: string;
  extension: string;
  mimeType: string;
  description: string;
  codecLabel: string;
}

export const EXPORT_FORMATS: FormatOption[] = [
  {
    id: 'mp4',
    label: 'MP4',
    extension: 'mp4',
    mimeType: 'video/mp4',
    codecLabel: 'H.264 · AAC',
    description: 'Máxima compatibilidad para redes, móviles, Windows y macOS.',
  },
  {
    id: 'webm',
    label: 'WebM',
    extension: 'webm',
    mimeType: 'video/webm',
    codecLabel: 'VP9 · Opus',
    description: 'Exportación web directa ultrarrápida y archivo ligero.',
  },
  {
    id: 'mov',
    label: 'MOV',
    extension: 'mov',
    mimeType: 'video/quicktime',
    codecLabel: 'QuickTime H.264',
    description: 'Ideal para edición en Final Cut, Premiere Pro y macOS.',
  },
  {
    id: 'mkv',
    label: 'MKV',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    codecLabel: 'Matroska H.264',
    description: 'Contenedor flexible de alta fidelidad sin pérdida de pistas.',
  },
  {
    id: 'gif',
    label: 'GIF Animado',
    extension: 'gif',
    mimeType: 'image/gif',
    codecLabel: 'Paleta adaptativa · 15 fps',
    description: 'Perfecto para demostraciones rápidas, documentación y chats.',
  },
  {
    id: 'mp3',
    label: 'Solo Audio (MP3)',
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    codecLabel: 'MP3 192 kbps',
    description: 'Extrae únicamente la pista mezclada de micrófono y sistema.',
  },
];

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadingPromise) {
    return ffmpegLoadingPromise;
  }

  ffmpegLoadingPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const coreAssetUrl = new URL('ffmpeg/ffmpeg-core.js', document.baseURI).href;
    const wasmAssetUrl = new URL('ffmpeg/ffmpeg-core.wasm', document.baseURI).href;
    const coreURL = await toBlobURL(coreAssetUrl, 'text/javascript');
    const wasmURL = await toBlobURL(wasmAssetUrl, 'application/wasm');
    await ffmpeg.load({coreURL, wasmURL});
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

export async function exportRecordingToFormat(options: {
  sourceBlob: Blob;
  sourceMimeType: string;
  hasAudio: boolean;
  targetFormat: ExportFormat;
  quality: ExportQuality;
  onProgress?: (progressPercent: number, stageText: string) => void;
}): Promise<{blob: Blob; mimeType: string; extension: string}> {
  const {sourceBlob, sourceMimeType, hasAudio, targetFormat, quality, onProgress} = options;
  const formatMeta = EXPORT_FORMATS.find((f) => f.id === targetFormat)!;

  // Fast-path: if user wants WebM and source already is WebM at high/original quality
  if (
    targetFormat === 'webm' &&
    sourceMimeType.toLowerCase().includes('webm') &&
    quality === 'high'
  ) {
    onProgress?.(100, 'Archivo WebM listo para descarga inmediata.');
    return {
      blob: sourceBlob,
      mimeType: 'video/webm',
      extension: 'webm',
    };
  }

  if (targetFormat === 'mp3' && !hasAudio) {
    throw new Error('Esta grabación no contiene pistas de audio para exportar en MP3.');
  }

  onProgress?.(5, 'Cargando motor de conversión multimedia...');
  const ffmpeg = await getFFmpeg();

  const progressHandler = ({progress}: {progress: number}) => {
    const clamped = Math.max(10, Math.min(98, Math.round(10 + progress * 88)));
    onProgress?.(clamped, `Convirtiendo a ${formatMeta.label}...`);
  };
  ffmpeg.on('progress', progressHandler);

  const inputExt = sourceMimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
  const inputName = `input_${Date.now()}.${inputExt}`;
  const outputName = `output_${Date.now()}.${formatMeta.extension}`;

  try {
    onProgress?.(8, 'Preparando pista grabada...');
    await ffmpeg.writeFile(inputName, await fetchFile(sourceBlob));

    const crfMap: Record<ExportQuality, string> = {
      high: '19',
      balanced: '24',
      compact: '29',
    };
    const crf = crfMap[quality];

    let args: string[] = [];

    if (targetFormat === 'mp4' || targetFormat === 'mov' || targetFormat === 'mkv') {
      args = [
        '-i',
        inputName,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
      ];
      if (hasAudio) {
        args.push('-c:a', 'aac', '-b:a', quality === 'compact' ? '128k' : '192k');
      } else {
        args.push('-an');
      }
      if (targetFormat === 'mp4' || targetFormat === 'mov') {
        args.push('-movflags', '+faststart');
      }
      args.push(outputName);
    } else if (targetFormat === 'webm') {
      const bitrate = quality === 'balanced' ? '2500k' : '1200k';
      args = [
        '-i',
        inputName,
        '-c:v',
        'libvpx',
        '-b:v',
        bitrate,
        '-deadline',
        'realtime',
        '-cpu-used',
        '8',
      ];
      if (hasAudio) {
        args.push('-c:a', 'libopus', '-b:a', '128k');
      } else {
        args.push('-an');
      }
      args.push(outputName);
    } else if (targetFormat === 'gif') {
      const gifWidth = quality === 'high' ? 960 : quality === 'balanced' ? 720 : 480;
      const gifFps = quality === 'high' ? 15 : quality === 'balanced' ? 12 : 10;
      args = [
        '-i',
        inputName,
        '-vf',
        `fps=${gifFps},scale=${gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`,
        '-loop',
        '0',
        outputName,
      ];
    } else if (targetFormat === 'mp3') {
      args = [
        '-i',
        inputName,
        '-vn',
        '-c:a',
        'libmp3lame',
        '-b:a',
        quality === 'compact' ? '128k' : '192k',
        outputName,
      ];
    }

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`El codificador devolvió código ${exitCode} al exportar a ${formatMeta.label}.`);
    }

    onProgress?.(99, 'Empaquetando archivo final...');
    const data = await ffmpeg.readFile(outputName);
    const uint8 = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
    const safeBuffer = new Uint8Array(uint8.byteLength);
    safeBuffer.set(uint8);
    const outBlob = new Blob([safeBuffer.buffer], {type: formatMeta.mimeType});

    onProgress?.(100, '¡Exportación completada!');
    return {
      blob: outBlob,
      mimeType: formatMeta.mimeType,
      extension: formatMeta.extension,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    try {
      await ffmpeg.deleteFile(inputName);
    } catch {
      // ignore cleanup error
    }
    try {
      await ffmpeg.deleteFile(outputName);
    } catch {
      // ignore cleanup error
    }
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

import React, {useState} from 'react';
import {Check, Download, Film, Loader2, Music, X} from 'lucide-react';
import type {ExportFormat, ExportQuality, RecordingClip} from '../types/recorder';
import {
  EXPORT_FORMATS,
  exportRecordingToFormat,
  triggerBlobDownload,
} from '../utils/ffmpegExporter';

interface ExportModalProps {
  clip: RecordingClip;
  onClose: () => void;
  onRenameClip: (id: string, name: string) => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ExportModal: React.FC<ExportModalProps> = ({clip, onClose, onRenameClip}) => {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedOnce, setExportedOnce] = useState(false);

  const handleExport = async () => {
    try {
      setExportError(null);
      setIsExporting(true);
      setProgress(2);
      setStageText('Inicializando exportación...');

      const result = await exportRecordingToFormat({
        sourceBlob: clip.blob,
        sourceMimeType: clip.mimeType,
        hasAudio: clip.hasAudio,
        targetFormat: selectedFormat,
        quality,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setStageText(msg);
        },
      });

      const safeBaseName = clip.name
        .toLowerCase()
        .replace(/[^a-z0-9áéíóúñ_-]+/gi, '-')
        .replace(/^-+|-+$/g, '');
      const filename = `${safeBaseName || 'grabacion'}.${result.extension}`;
      triggerBlobDownload(result.blob, filename);
      setExportedOnce(true);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al convertir el video. Intenta con otro formato.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#13161D] border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.08]">
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={clip.name}
              onChange={(e) => onRenameClip(clip.id, e.target.value)}
              className="w-full bg-transparent text-base font-semibold text-white focus:outline-none focus:bg-white/[0.04] rounded px-1.5 py-0.5 -ml-1.5"
            />
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              <span>{formatDuration(clip.durationMs)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {clip.width} × {clip.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(clip.blob.size)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">
                {clip.hasAudio ? 'Con audio mezclado' : 'Sin pista de audio'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-40 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Video Preview Column */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="rounded-lg overflow-hidden bg-black border border-white/[0.08] aspect-video flex items-center justify-center">
              <video
                src={clip.url}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Revisa tu grabación antes de exportar. La conversión a MP4, MOV, MKV, GIF o MP3 se
              procesa directamente en tu navegador sin subir archivos a servidores externos.
            </p>
          </div>

          {/* Export Format & Quality Column */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Formato de exportación directa
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {EXPORT_FORMATS.map((fmt) => {
                  const disabled = fmt.id === 'mp3' && !clip.hasAudio;
                  const active = selectedFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={disabled || isExporting}
                      onClick={() => setSelectedFormat(fmt.id)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-blue-600/15 border-blue-500/60 text-white'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold inline-flex items-center gap-1.5">
                          {fmt.id === 'mp3' ? (
                            <Music className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <Film className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {fmt.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {fmt.codecLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-snug">
                        {fmt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Compresión y calidad</h3>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
                {(
                  [
                    {id: 'high', label: 'Alta (Original)'},
                    {id: 'balanced', label: 'Equilibrada'},
                    {id: 'compact', label: 'Ligera (Web)'},
                  ] as {id: ExportQuality; label: string}[]
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setQuality(q.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      quality === q.id
                        ? 'bg-[#1D222D] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Progress Bar */}
            {(isExporting || exportedOnce) && (
              <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    {isExporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    {stageText || 'Descarga iniciada'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-300">{progress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-200 rounded-full ${
                      exportedOnce && !isExporting ? 'bg-emerald-500' : 'bg-blue-500'
                    }`}
                    style={{width: `${progress}%`}}
                  />
                </div>
              </div>
            )}

            {exportError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                {exportError}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/[0.08] bg-[#101319] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors disabled:opacity-40 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Exportando…
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Exportar y descargar {EXPORT_FORMATS.find((f) => f.id === selectedFormat)?.label}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

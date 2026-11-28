import React from 'react';
import {Download, Film, Trash2, Video} from 'lucide-react';
import type {RecordingClip} from '../types/recorder';

interface LibraryViewProps {
  clips: RecordingClip[];
  onOpenExport: (clip: RecordingClip) => void;
  onDeleteClip: (clipId: string) => void;
  onGoToStudio: () => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  clips,
  onOpenExport,
  onDeleteClip,
  onGoToStudio,
}) => {
  if (clips.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#13161D] border border-white/[0.08] rounded-xl">
        <div className="w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-400 mb-4">
          <Film className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-white">Aún no hay grabaciones en esta sesión</h2>
        <p className="text-sm text-slate-400 max-w-md mt-1.5 mb-5">
          Cuando detengas una grabación de pantalla o cámara, aparecerá aquí lista para reproducir y
          exportar en MP4, WebM, MOV, MKV, GIF o MP3.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <Video className="w-4 h-4" />
          Volver al estudio
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-[#13161D] border border-white/[0.08] rounded-xl p-6 overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Biblioteca de grabaciones</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {clips.length} {clips.length === 1 ? 'grabación disponible' : 'grabaciones disponibles'}{' '}
            en esta sesión
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToStudio}
          className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors cursor-pointer"
        >
          Nueva grabación
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {clips.map((clip) => (
          <div
            key={clip.id}
            className="bg-[#0B0D11] border border-white/[0.08] rounded-lg overflow-hidden flex flex-col"
          >
            <div className="aspect-video bg-black border-b border-white/[0.06]">
              <video src={clip.url} controls playsInline className="w-full h-full object-contain" />
            </div>
            <div className="p-4 flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white truncate">{clip.name}</h3>
                <div className="flex items-center gap-2 text-xs text-slate-400 mt-1 font-mono tabular-nums">
                  <span>{formatDuration(clip.durationMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {clip.width} × {clip.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(clip.blob.size)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenExport(clip)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar formato
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteClip(clip.id)}
                  title="Eliminar grabación"
                  className="p-2 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.08] text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

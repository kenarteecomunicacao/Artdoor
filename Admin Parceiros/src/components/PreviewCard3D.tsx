import React, { useState } from 'react';
import { RotateCw, ExternalLink, MapPin, Image as ImageIcon } from 'lucide-react';

interface PreviewCard3DProps {
  anuncioTitulo: string;
  criativoUrl?: string;
  ctaUrl?: string;
  marca?: string;
  selo?: string;
  bairroExemplo?: string;
}

export const PreviewCard3D: React.FC<PreviewCard3DProps> = ({
  anuncioTitulo,
  criativoUrl,
  ctaUrl,
  marca = 'Parceiro Cultural',
  selo = 'APOIO CULTURAL',
  bairroExemplo = 'Barra',
}) => {
  const [virada, setVirada] = useState(true); // Já abre mostrando o verso (anúncio) para o parceiro ver sua arte!

  return (
    <div className="flex flex-col items-center">
      <div className="scene-3d">
        <div
          onClick={() => setVirada((v) => !v)}
          className={`card-3d w-[232px] h-[400px] ${virada ? 'is-flipped' : ''}`}
        >
          {/* Frente: Obra ilustrativa (proporção fiel 2:3 + rodapé) */}
          <div className="card-face bg-[#141824] text-white shadow-xl border border-white/15 flex flex-col overflow-hidden">
            <div className="flex-1 bg-gradient-to-br from-[#1E2C3E] via-[#312E81] to-[#0F172A] flex flex-col items-center justify-center p-4 text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#F7C631] to-[#E04428] shadow-md mb-3" />
              <div className="text-sm font-bold">Obra de Arte (Frente)</div>
              <div className="text-[11px] text-slate-300 mt-1">
                Formato 2:3 • Rotacionada toda segunda-feira
              </div>
            </div>
            <div className="px-3.5 py-2.5 bg-[#0F141F] border-t border-white/10">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold truncate">Obra da Rodada</span>
                <span className="px-1.5 py-0.5 rounded bg-sky-400/15 text-sky-300 text-[9px] font-extrabold">
                  ART
                </span>
              </div>
              <div className="flex items-center justify-between mt-1 text-[10px]">
                <span className="text-sky-400 font-semibold">Artista da Mostra</span>
                <span className="text-[#F7C631] font-medium">Toque p/ virar ↻</span>
              </div>
            </div>
          </div>

          {/* Verso: Criativo vertical 3:4 + Título + Saiba mais + Bairro centralizado + selo discreto */}
          <div className="card-face card-back bg-[#FFFDF5] text-[#1E2C3E] shadow-xl border-2 border-amber-200 px-3.5 py-3 flex flex-col justify-between overflow-hidden">
            {/* Topo centralizado: Bairro */}
            <div className="flex items-center justify-center min-h-[16px] text-[10px]">
              <span className="inline-flex items-center gap-1 text-slate-600 font-semibold truncate">
                <MapPin className="w-3 h-3 text-[#E04428] shrink-0" />
                <span className="truncate">{bairroExemplo}</span>
              </span>
            </div>

            {/* Corpo central: Arte vertical 3:4 + botão CTA */}
            <div className="flex-1 flex flex-col items-center justify-center gap-2.5 py-1 min-h-0">
              <div
                className={`w-full ${
                  criativoUrl ? 'max-w-[192px]' : 'max-w-[174px]'
                } aspect-[3/4] rounded-xl overflow-hidden border border-amber-200/80 bg-white flex flex-col items-center justify-center shadow-xs shrink-0`}
              >
                {criativoUrl ? (
                  <img
                    src={criativoUrl}
                    alt={`Criativo ${marca}`}
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-amber-50/40 to-white">
                    <ImageIcon className="w-7 h-7 text-slate-300 mb-1.5" />
                    <div className="text-[10px] font-bold text-slate-500 leading-tight">
                      Arte vertical 3:4
                    </div>
                    <div className="text-[9px] text-slate-400 mt-0.5">
                      1080 × 1440 px
                    </div>
                    <div className="text-[9px] text-slate-400 mt-2 truncate max-w-full px-1">
                      {marca}
                    </div>
                  </div>
                )}
              </div>

              {!criativoUrl && anuncioTitulo ? (
                <div className="text-[11px] font-bold text-[#1E2C3E] leading-tight text-center line-clamp-2 px-1">
                  {anuncioTitulo}
                </div>
              ) : null}

              {ctaUrl && (
                <a
                  href={/^https?:\/\//i.test(ctaUrl.trim()) ? ctaUrl.trim() : `https://${ctaUrl.trim()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title={`Testar link: ${ctaUrl.trim()}`}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#E04428] hover:bg-[#C8381E] text-white text-[10px] font-bold shadow-xs transition cursor-pointer"
                >
                  Saiba mais <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>

            {/* Rodapé inferior direito: selo discreto sem negrito */}
            <div className="flex items-center justify-end">
              <span className="text-[9px] text-slate-400 font-normal uppercase tracking-[0.14em]">
                {selo}
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setVirada((v) => !v)}
        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#1E2C3E] text-[11px] font-bold text-[#1E2C3E] cursor-pointer transition"
      >
        <RotateCw className="w-3 h-3 text-[#E04428]" />
        {virada ? 'Girar p/ frente (Obra)' : 'Girar p/ verso (Seu Anúncio)'}
      </button>
    </div>
  );
};

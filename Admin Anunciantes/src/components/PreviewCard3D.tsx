import React, { useState } from 'react';
import { RotateCw, ExternalLink } from 'lucide-react';

interface PreviewCard3DProps {
  anuncioTitulo: string;
  criativoUrl?: string;
  ctaUrl?: string;
  marca?: string;
  selo?: string;
}

export const PreviewCard3D: React.FC<PreviewCard3DProps> = ({
  anuncioTitulo,
  criativoUrl,
  ctaUrl,
  marca = 'Sua Marca',
  selo = 'ANÚNCIO',
}) => {
  const [virada, setVirada] = useState(true); // Já abre mostrando o verso (anúncio) para o anunciante ver sua arte!

  return (
    <div className="flex flex-col items-center">
      <div className="scene-3d">
        <div
          onClick={() => setVirada((v) => !v)}
          className={`card-3d w-[216px] h-[304px] ${virada ? 'is-flipped' : ''}`}
        >
          {/* Frente: Obra ilustrativa */}
          <div className="card-face bg-[#1E2C3E] text-white shadow-lg border border-white/15 flex flex-col justify-between p-4">
            <span className="text-[10px] font-extrabold tracking-widest bg-black/40 px-2.5 py-0.5 rounded-full w-fit">
              OBRA DA RODADA
            </span>
            <div className="text-center space-y-1">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#F7C631] to-[#E04428]" />
              <div className="text-sm font-bold pt-2">Obra de Arte (Frente)</div>
              <div className="text-[11px] text-slate-300">Rotacionada toda segunda-feira</div>
            </div>
            <div className="text-[11px] text-[#F7C631] text-center font-semibold">Toque p/ ver seu anúncio ↻</div>
          </div>

          {/* Verso: Criativo do Anunciante / Parceiro */}
          <div className="card-face card-back bg-[#FFFDF5] text-[#1E2C3E] shadow-lg border-2 border-amber-300 flex flex-col overflow-hidden">
            <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-[10px] font-extrabold text-amber-900">
              <span>{selo}</span>
              <span className="truncate max-w-[110px]">{marca}</span>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center p-3 text-center">
              {criativoUrl ? (
                <img src={criativoUrl} alt="Prévia do criativo" className="w-full h-36 object-cover rounded-xl mb-2" />
              ) : (
                <img src="/logo-color.png" alt="Prévia" className="w-12 h-12 object-contain mb-2 opacity-80" />
              )}
              <div className="text-xs font-extrabold text-[#1E2C3E] leading-snug">
                {anuncioTitulo || 'Título / chamada do seu anúncio'}
              </div>
              {ctaUrl && (
                <span className="mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#E04428] text-white text-[10px] font-bold">
                  Saiba mais <ExternalLink className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-500 text-center">
              Ponto fixo contratado • Artdoor
            </div>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setVirada((v) => !v)}
        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-[#1E2C3E] cursor-pointer"
      >
        <RotateCw className="w-3 h-3 text-[#E04428]" />
        {virada ? 'Girar p/ frente (Obra)' : 'Girar p/ verso (Seu Anúncio)'}
      </button>
    </div>
  );
};

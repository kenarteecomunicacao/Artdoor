import React, { useState } from 'react';
import { RotateCw, MapPin, ExternalLink, Sparkles, Maximize2, X } from 'lucide-react';

interface Card3DWebProps {
  tituloObra: string;
  nomeArtista: string;
  linguagemSigla?: string;
  ehBonus?: boolean;
  arquivoUrl?: string;
  anuncioTitulo: string;
  anuncioTipo?: string;
  anuncioCta?: string;
  pontoBairro?: string;
  pontoDescricao?: string;
  onClickArtista?: () => void;
}

export const Card3DWeb: React.FC<Card3DWebProps> = ({
  tituloObra,
  nomeArtista,
  linguagemSigla = 'ART',
  ehBonus = false,
  arquivoUrl,
  anuncioTitulo,
  anuncioTipo,
  anuncioCta = 'https://artdoor-app.onrender.com',
  pontoBairro = '',
  onClickArtista,
}) => {
  const [virada, setVirada] = useState(false);
  const [ampliada, setAmpliada] = useState(false);

  return (
    <div className="w-full flex flex-col items-center">
      <div className="scene-3d w-full max-w-[280px]">
        <div
          onClick={() => setVirada((v) => !v)}
          className={`card-3d w-full aspect-[280/482] ${virada ? 'is-flipped' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Girar carta Artdoor no eixo vertical"
        >
          {/* FRENTE: OBRA DE ARTE */}
          <div className="card-face bg-[#141824] text-white shadow-2xl border border-white/15 flex flex-col">
            <div className={`relative flex-1 overflow-hidden ${arquivoUrl ? 'bg-white' : ''}`}>
              {arquivoUrl ? (
                <img src={arquivoUrl} alt={tituloObra} className="w-full h-full object-contain bg-white" />
              ) : (
                <svg
                  viewBox="0 0 272 290"
                  preserveAspectRatio="xMidYMid slice"
                  className="w-full h-full block"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <linearGradient id="siteSky" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#1E2C3E" />
                      <stop offset="55%" stopColor="#312E81" />
                      <stop offset="100%" stopColor="#0F172A" />
                    </linearGradient>
                    <linearGradient id="siteSun" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#F7C631" />
                      <stop offset="100%" stopColor="#E04428" />
                    </linearGradient>
                  </defs>
                  <rect width="272" height="290" fill="url(#siteSky)" />
                  <circle cx="190" cy="86" r="54" fill="url(#siteSun)" />
                  <path d="M -10 220 Q 85 110 185 182 T 290 152 L 290 295 L -10 295 Z" fill="#EC4899" opacity="0.82" />
                  <path d="M -10 248 Q 112 155 205 224 T 290 205 L 290 295 L -10 295 Z" fill="#0088CC" opacity="0.92" />
                  <rect x="34" y="72" width="44" height="148" rx="22" fill="#FEF3C7" opacity="0.92" />
                  <circle cx="56" cy="102" r="12" fill="#1E2C3E" />
                  <circle cx="142" cy="136" r="22" fill="none" stroke="#F7C631" strokeWidth="3.5" />
                </svg>
              )}

              {!arquivoUrl && (
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px]">
                  <span className="px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs font-extrabold tracking-wider">
                    ARTDOOR • {linguagemSigla}
                  </span>
                  {ehBonus && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F7C631] text-amber-950 font-extrabold inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> BÔNUS
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="px-3.5 py-3 bg-[#0F141F] border-t border-white/10 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold leading-snug text-white truncate">{tituloObra}</div>
                <div className="flex items-center gap-1 shrink-0">
                  {ehBonus && (
                    <span className="px-1.5 py-0.5 rounded bg-[#F7C631] text-amber-950 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5" /> BÔNUS
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded bg-sky-400/15 text-sky-300 text-[10px] font-extrabold tracking-wide">
                    {linguagemSigla}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between mt-1.5 text-xs">
                <button
                  type="button"
                  onClick={(e) => {
                    if (onClickArtista) {
                      e.stopPropagation();
                      onClickArtista();
                    }
                  }}
                  className="text-sky-400 font-semibold hover:underline cursor-pointer truncate"
                >
                  {nomeArtista}
                </button>
                <span className="text-[#F7C631] font-medium shrink-0">Toque p/ virar ↻</span>
              </div>
            </div>
          </div>

          {/* VERSO: ANÚNCIO */}
          <div className="card-face card-back bg-[#FFFDF5] text-[#1E2C3E] shadow-2xl border-2 border-amber-200 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-center min-h-[18px] text-[11px]">
              {pontoBairro && (
                <span className="inline-flex items-center gap-1 text-slate-600 font-semibold truncate max-w-full">
                  <MapPin className="w-3 h-3 text-[#E04428] shrink-0" />
                  <span className="truncate">{pontoBairro}</span>
                </span>
              )}
            </div>

            <div className="my-auto text-center space-y-4 py-2 px-1">
              <img
                src="/logotipo2-slogan-color.png"
                alt="Artdoor — Mídia com responsabilidade cultural"
                className="w-36 h-auto mx-auto object-contain"
              />
              <div className="text-sm font-bold text-[#1E2C3E] leading-snug">{anuncioTitulo}</div>
              {anuncioCta && (
                <a
                  href={anuncioCta}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-xs font-bold shadow-xs transition"
                >
                  <span>Saiba mais</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex items-center justify-end">
              <span className="text-[9px] text-slate-400 font-normal uppercase tracking-[0.14em]">
                {anuncioTipo === 'filantropico' ? 'APOIO CULTURAL' : 'ANÚNCIO'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-w-full">
        <button
          type="button"
          onClick={() => setVirada((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 hover:border-[#1E2C3E] text-xs font-bold text-[#1E2C3E] shadow-xs transition cursor-pointer text-center"
        >
          <RotateCw className="w-3.5 h-3.5 text-[#E04428] shrink-0" />
          <span>{virada ? 'Ver frente (Obra)' : 'Ver Anúncio (Verso)'}</span>
        </button>

        {arquivoUrl && (
          <button
            type="button"
            onClick={() => setAmpliada(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#1E2C3E] hover:bg-[#141f2d] text-xs font-bold text-white shadow-xs transition cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Ampliar obra</span>
          </button>
        )}
      </div>

      {/* Lightbox de leitura ampliada */}
      {ampliada && arquivoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex flex-col items-center justify-center p-4"
          onClick={() => setAmpliada(false)}
        >
          <div className="w-full max-w-lg flex items-center justify-between text-white mb-3" onClick={(e) => e.stopPropagation()}>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{tituloObra}</div>
              <div className="text-xs text-slate-300 truncate">{nomeArtista}</div>
            </div>
            <button
              type="button"
              onClick={() => setAmpliada(false)}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Fechar ampliação"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="max-h-[82vh] max-w-full overflow-auto rounded-2xl bg-white shadow-2xl p-1"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={arquivoUrl}
              alt={tituloObra}
              className="max-h-[80vh] w-auto object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};

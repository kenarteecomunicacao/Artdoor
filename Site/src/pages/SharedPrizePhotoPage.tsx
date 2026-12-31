import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, Gift, MapPin, Smartphone } from 'lucide-react';
import { apiUrl, PORTAL_URLS } from '../api';

interface SharedPrizePhotoPageProps {
  codigo: string;
  onVoltarHome: () => void;
}

export const SharedPrizePhotoPage: React.FC<SharedPrizePhotoPageProps> = ({ codigo, onVoltarHome }) => {
  const [dados, setDados] = useState<any>(null);
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(apiUrl(`/api/publico/p/${encodeURIComponent(codigo)}`));
        const json = await res.json();
        if (!res.ok) throw new Error(json.erro || 'Conquista não encontrada.');
        setDados(json);
      } catch (e: any) {
        setErro(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [codigo]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#1E2C3E] via-[#1E2C3E] to-[#F4F6F9] py-6 sm:py-8 px-3 sm:px-4 overflow-x-hidden">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-5">
          <button
            onClick={onVoltarHome}
            className="inline-flex items-center gap-2 text-xs font-bold text-white/90 hover:text-white bg-white/10 px-3.5 py-2 rounded-xl cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Ir para Artdoor.com.br
          </button>
          <img src="/logo-color.png" alt="Artdoor" className="h-9 bg-white rounded-xl p-1 shrink-0" />
        </div>

        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-8 space-y-5">
          {loading ? (
            <div className="text-center py-14 text-sm text-slate-500">Carregando conquista...</div>
          ) : erro ? (
            <div className="text-center py-12 space-y-4">
              <div className="text-lg font-bold text-[#E04428]">{erro}</div>
              <button
                onClick={onVoltarHome}
                className="px-5 py-2.5 rounded-xl bg-[#1E2C3E] text-white text-sm font-bold cursor-pointer"
              >
                Conhecer o Artdoor
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                  <Gift className="w-3.5 h-3.5 text-[#E04428]" />
                  Prêmio resgatado por {dados.ganhador}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-semibold">
                  <Eye className="w-3.5 h-3.5" /> {dados.visualizacoes} visualizações
                </span>
              </div>

              {dados.foto_url && (
                <div className="rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-lg">
                  <img
                    src={dados.foto_url}
                    alt={`${dados.premio_nome} — ${dados.hashtag}`}
                    className="w-full max-h-[520px] object-contain mx-auto"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#0088CC]">
                  {dados.hashtag}
                </div>
                <h1 className="text-2xl font-extrabold text-[#1E2C3E]">{dados.premio_nome}</h1>
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#E04428]" />
                  <span>
                    Cultura de <strong>{dados.cidade_nome}</strong> • Artdoor
                  </span>
                </div>
              </div>

              <a
                href={PORTAL_URLS.app}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3.5 px-5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                <Smartphone className="w-4 h-4" />
                Baixe o App Artdoor e aproveite a Cultura de {dados.cidade_nome}
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, MapPin, Smartphone } from 'lucide-react';
import { Card3DWeb } from '../components/Card3DWeb';
import { apiUrl, PORTAL_URLS } from '../api';

interface SharedCardPageProps {
  codigo: string;
  onVoltarHome: () => void;
}

export const SharedCardPage: React.FC<SharedCardPageProps> = ({ codigo, onVoltarHome }) => {
  const [dados, setDados] = useState<any>(null);
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        // ID anônimo persistente por dispositivo (LGPD: hash irreversível no servidor, limita a 1 clique pontuável por dispositivo)
        let vid = localStorage.getItem('artdoor_vid');
        if (!vid) {
          vid = `dev_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
          localStorage.setItem('artdoor_vid', vid);
        }
        const res = await fetch(apiUrl(`/api/publico/o/${encodeURIComponent(codigo)}?vid=${encodeURIComponent(vid)}`));
        const json = await res.json();
        if (!res.ok) throw new Error(json.erro || 'Obra não encontrada.');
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
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-5">
          <button
            onClick={onVoltarHome}
            className="inline-flex items-center gap-2 text-xs font-bold text-white/90 hover:text-white bg-white/10 px-3.5 py-2 rounded-xl cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Ir para Artdoor.com.br
          </button>
          <img src="/logo-color.png" alt="Artdoor" className="h-9 bg-white rounded-xl p-1 shrink-0" />
        </div>

        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 sm:p-10 overflow-hidden">
          {loading ? (
            <div className="text-center py-16 text-sm text-slate-500">Carregando obra compartilhada...</div>
          ) : erro ? (
            <div className="text-center py-14 space-y-4">
              <div className="text-lg font-bold text-[#E04428]">{erro}</div>
              <button
                onClick={onVoltarHome}
                className="px-5 py-2.5 rounded-xl bg-[#1E2C3E] text-white text-sm font-bold cursor-pointer"
              >
                Conhecer o Artdoor
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-8 items-center">
              <Card3DWeb
                tituloObra={dados.obra.titulo}
                nomeArtista={dados.artista.nome_artistico}
                linguagemSigla={dados.artista.linguagem_sigla}
                ehBonus={dados.obra.eh_bonus}
                arquivoUrl={dados.obra.arquivo_url}
                anuncioTitulo={dados.anuncio.titulo}
                anuncioTipo={dados.anuncio.tipo}
                anuncioCta={dados.anuncio.cta_url}
                pontoBairro={dados.ponto?.bairro || ''}
              />

              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                  <Eye className="w-3.5 h-3.5" />
                  Coletada por {dados.coletado_por} • {dados.total_visualizacoes} visualizações
                </div>

                <div>
                  <h1 className="text-2xl font-extrabold text-[#1E2C3E]">{dados.obra.titulo}</h1>
                  <p className="text-sm font-semibold text-[#0088CC] mt-1">
                    {dados.artista.nome_artistico} • {dados.artista.linguagem_nome}
                  </p>
                </div>

                {dados.ponto?.bairro && (
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#E04428]" />
                    <span>
                      Coletada no bairro <strong>{dados.ponto.bairro}</strong>
                    </span>
                  </div>
                )}

                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 flex items-start gap-3">
                  {dados.artista.foto_url && (
                    <img
                      src={dados.artista.foto_url}
                      alt={dados.artista.nome_artistico}
                      className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-xs shrink-0 bg-white"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase text-slate-500 mb-1">Sobre o Artista</div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {dados.artista.minibio || 'Artista integrante da Mostra vigente do Artdoor.'}
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <a
                    href={PORTAL_URLS.app}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3 px-5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Smartphone className="w-4 h-4" />
                    Baixe o Artdoor e encontre obras perto de você
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

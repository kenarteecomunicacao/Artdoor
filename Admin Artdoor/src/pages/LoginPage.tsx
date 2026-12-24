import React, { useState } from 'react';
import { Lock, Mail, ArrowRight } from 'lucide-react';
import { api, setToken } from '../api';
import type { UsuarioAdmin } from '../types';

interface LoginPageProps {
  onSuccess: (user: UsuarioAdmin) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const [email, setEmail] = useState('admin@artdoor.com.br');
  const [senha, setSenha] = useState('artdoor2026');
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setLoading(true);
    try {
      const data = await api<{ token: string; usuario: UsuarioAdmin }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, senha }),
      });
      setToken(data.token);
      onSuccess(data.usuario);
    } catch (err: any) {
      setErro(err.message || 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F4F6F9] via-white to-[#E8EEF4] flex items-center justify-center p-6">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden grid md:grid-cols-2">
        {/* Lado esquerdo: Identidade visual oficial */}
        <div className="p-10 flex flex-col items-center justify-center bg-gradient-to-b from-white to-[#F4F7FA] border-b md:border-b-0 md:border-r border-slate-200/70">
          <img
            src="/logotipo-slogan-color.png"
            alt="Artdoor — Mídia com responsabilidade cultural"
            className="w-72 max-w-full object-contain mb-6"
          />
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1E2C3E]/8 text-[#1E2C3E] text-xs font-semibold">
            <span>PAINEL ADMINISTRATIVO • KEN</span>
          </div>
          <p className="mt-4 text-xs text-slate-500 text-center max-w-xs leading-relaxed">
            Gestão de cidades, pontos geolocalizados, Mostras trimestrais, curadoria B.O.A., parceiros e pontuação auditável.
          </p>
        </div>

        {/* Lado direito: Formulário */}
        <div className="p-10 flex flex-col justify-center">
          <h1 className="text-2xl font-bold text-[#1E2C3E]">Acessar Admin Artdoor</h1>
          <p className="text-sm text-slate-500 mt-1">Entre com suas credenciais administrativas.</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Usuário ou E-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#1E2C3E] focus:ring-2 focus:ring-[#1E2C3E]/15 outline-none text-sm"
                  placeholder="admin@artdoor.com.br"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#1E2C3E] focus:ring-2 focus:ring-[#1E2C3E]/15 outline-none text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {erro && (
              <div className="text-xs font-medium text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm cursor-pointer disabled:opacity-60"
            >
              <span>{loading ? 'Entrando...' : 'Acessar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-400">
            Acesso local inicial pré-preenchido (<span className="font-mono text-slate-600">admin@artdoor.com.br</span> /{' '}
            <span className="font-mono text-slate-600">artdoor2026</span>).
          </div>
        </div>
      </div>
    </div>
  );
};

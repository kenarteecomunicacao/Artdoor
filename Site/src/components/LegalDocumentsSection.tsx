import React from 'react';
import { ShieldCheck, FileText, Lock, MapPinOff, UserCheck, Mail } from 'lucide-react';

export const PoliticaPrivacidadeSection: React.FC<{ onIrTermos: () => void; onIrRegulamento: () => void }> = ({
  onIrTermos,
  onIrRegulamento,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#1E2C3E] text-white rounded-3xl p-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-bold mb-3">
          <ShieldCheck className="w-4 h-4" /> CONFORMIDADE LGPD (LEI Nº 13.709/2018)
        </div>
        <h2 className="text-3xl font-extrabold">Política de Privacidade — ARTDOOR</h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed">
          Versão 2.0 (Dezembro de 2026) • Controladora: <strong>KEN</strong> • Aplicável ao Aplicativo Móvel
          ARTDOOR (Android e iOS), Site Público (<code>www.artdoor.com.br</code>), Portal do Anunciante e Portal do
          Parceiro Cultural.
        </p>
      </div>

      {/* Destaques rápidos de transparência */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <MapPinOff className="w-5 h-5 text-[#E04428]" />
          <h3 className="font-extrabold text-xs text-[#1E2C3E] uppercase">Zero histórico de trajetos</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            A geolocalização instantânea serve apenas para verificar proximidade aos Pontos de Arte e é descartada em
            seguida.
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <Lock className="w-5 h-5 text-[#0088CC]" />
          <h3 className="font-extrabold text-xs text-[#1E2C3E] uppercase">Sem venda de dados & Sem CPF</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Nunca vendemos dados pessoais. Anunciantes e parceiros recebem somente relatórios agregados e anonimizados.
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <UserCheck className="w-5 h-5 text-emerald-600" />
          <h3 className="font-extrabold text-xs text-[#1E2C3E] uppercase">Você no controle (Art. 18)</h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Gerencie notificações, ative o Modo Apenas Colecionador ou solicite exclusão/portabilidade a qualquer
            momento.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">1. Controladora e Encarregado (DPO)</h3>
          <p>
            A plataforma <strong>ARTDOOR</strong> é administrada pela <strong>KEN</strong> (Controladora de Dados). Esta
            Política observa a <strong>Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD)</strong>, o{' '}
            <strong>Marco Civil da Internet (Lei nº 12.965/2014)</strong>, o <strong>Código de Defesa do Consumidor</strong>{' '}
            e, quando aplicável, o <strong>GDPR (Regulamento UE 2016/679)</strong>.
          </p>
          <p className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#0088CC] shrink-0" />
            <span>
              <strong>Canal do Encarregado (DPO):</strong> <code>privacidade@artdoor.com.br</code> (suporte:{' '}
              <code>sistema@artdoor.com.br</code>)
            </span>
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">2. Quais Dados Pessoais Coletamos</h3>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Cadastro do Usuário/Jogador:</strong> nome completo, e-mail, senha criptografada (hash), cidade de
              participação e, opcionalmente, avatar, faixa etária e bairro (para estatísticas agregadas).
            </li>
            <li>
              <strong>Geolocalização instantânea:</strong> consultada somente com sua autorização no sistema do aparelho
              (<em>"Durante o uso"</em> ou <em>"Sempre"</em>) para detectar Pontos de Arte próximos.{' '}
              <strong>Não armazenamos histórico contínuo de deslocamento.</strong>
            </li>
            <li>
              <strong>Uso, Auditoria e Antifraude:</strong> obras coletadas no álbum, links rastreáveis, contagem de
              cliques únicos (via hash anonimizado), lançamentos do <em>Meu Extrato</em>, vouchers resgatados e
              preferências do Perfil.
            </li>
            <li>
              <strong>Pesquisas não-identificáveis:</strong> respostas voluntárias vinculadas apenas ao Ponto de Arte,
              tratadas de forma anonimizada.
            </li>
            <li>
              <strong>Dados sensíveis:</strong> a KEN <strong>não coleta dados pessoais sensíveis</strong> (art. 5º, II
              da LGPD).
            </li>
            <li>
              <strong>Anunciantes, Parceiros e Artistas:</strong> CNPJ (validado na Receita Federal), razão social,
              CNAE, endereço fiscal, dados de contato e dados bancários/fiscais estritamente necessários à execução
              contratual e emissão de NFS-e.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">3. Bases Legais e Finalidades (Art. 7º da LGPD)</h3>
          <p>
            Tratamos dados pessoais apenas sob bases legais válidas: <strong>execução de contrato</strong> (funcionamento
            do jogo, álbum, ranking mascarado e resgate de prêmios), <strong>consentimento</strong> (geolocalização e
            notificações push revogáveis a qualquer tempo), <strong>legítimo interesse e prevenção à fraude</strong>{' '}
            (bloqueio de Fake GPS, autoclique e uso duplicado de vouchers) e <strong>cumprimento de obrigação legal</strong>{' '}
            (guarda fiscal e registros do Marco Civil).
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">4. Compartilhamento e Operadores Tecnológicos</h3>
          <p>
            Não comercializamos dados pessoais. <strong>Anunciantes e Parceiros Culturais</strong> recebem somente
            relatórios <strong>100% agregados e anonimizados</strong>; na validação de vouchers, o parceiro vê apenas o
            código do cupom, o prêmio e o <strong>nome mascarado</strong> do ganhador (ex.: <em>Camila S.</em>), sem
            CPF.
          </p>
          <p>
            Utilizamos operadores essenciais de nuvem, pagamento e mensageria (ex.: Supabase, Cloudflare, Firebase,
            Asaas, Resend) sob contratos de confidencialidade e salvaguardas compatíveis com o art. 33 da LGPD. Ao
            clicar voluntariamente em links externos de anúncios, você passa a se sujeitar à política do site de destino.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">5. Segurança, Retenção e Incidentes</h3>
          <p>
            Aplicamos criptografia em trânsito (HTTPS/TLS), senhas protegidas por hash (<code>bcrypt</code>) e controle
            de acesso por linha (RLS). Os dados ficam retidos somente pelo prazo necessário à prestação do serviço e ao
            cumprimento de obrigações legais (Marco Civil: 6 meses; documentos fiscais: 5 anos). Nos termos do art. 43,
            III da LGPD, a KEN não responde por culpa exclusiva de terceiros ou do próprio usuário, comprometendo-se a
            notificar a ANPD e os titulares em caso de incidente relevante (art. 48).
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">6. Direitos do Titular (Art. 18), Cookies e Menores</h3>
          <p>
            Você pode solicitar confirmação, acesso, correção, anonimização, portabilidade, eliminação de dados ou
            revogação de consentimento pelo e-mail <code>privacidade@artdoor.com.br</code>. Utilizamos cookies e
            armazenamento local estritamente necessários à autenticação e segurança. O ranking e a premiação são
            destinados a maiores de 18 anos (art. 14 da LGPD).
          </p>
        </section>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3 text-xs font-bold">
          <button onClick={onIrTermos} className="text-[#0088CC] hover:underline cursor-pointer">
            Ler Termos de Uso do Usuário →
          </button>
          <button onClick={onIrRegulamento} className="text-[#E04428] hover:underline cursor-pointer">
            Ler Regulamento Oficial →
          </button>
        </div>
      </div>
    </div>
  );
};

export const TermosUsoSection: React.FC<{ onIrPrivacidade: () => void; onIrRegulamento: () => void }> = ({
  onIrPrivacidade,
  onIrRegulamento,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#1E2C3E] text-white rounded-3xl p-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#F7C631] text-xs font-bold mb-3">
          <FileText className="w-4 h-4" /> CONTRATO DE ADESÃO • USUÁRIO / JOGADOR
        </div>
        <h2 className="text-3xl font-extrabold">Termos de Uso — ARTDOOR</h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed">
          Versão 2.0 (Dezembro de 2026) • Administradora: <strong>KEN</strong> • Regras de utilização do aplicativo
          móvel e do site oficial <code>www.artdoor.com.br</code>.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">1. Objeto e Gratuidade</h3>
          <p>
            O <strong>ARTDOOR</strong> é uma plataforma gratuita de distribuição geolocalizada de obras de arte
            contemporâneas e em domínio público, integrada a colecionismo, compartilhamento cultural e gamificação. Não
            há taxa de adesão nem exigência de compra para participar.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">2. Elegibilidade e Cadastro</h3>
          <p>
            A participação em rankings e resgate de prêmios é destinada a pessoas físicas maiores de <strong>18 anos</strong>.
            Menores de 18 anos podem utilizar o aplicativo de forma recreativa sob autorização e supervisão de seu
            responsável legal. É proibido manter múltiplas contas por pessoa física ou ceder a conta a terceiros.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">3. Propriedade Intelectual e Condutas Proibidas</h3>
          <p>
            As obras do <strong>Banco de Obras de Arte (B.O.A.)</strong> pertencem aos seus respectivos autores (ou
            encontram-se em domínio público). É expressamente proibido ao usuário:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Fazer download avulso, extração automatizada ou exploração comercial das obras;</li>
            <li>Recortar, remover créditos do artista ou desvincular o verso publicitário da Carta Dupla Face 3D;</li>
            <li>
              Utilizar simuladores de localização (<strong>Fake GPS</strong>), bots, scripts ou{' '}
              <strong>autoclique</strong> nos links rastreáveis para fraudar coletas ou pontuações.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">4. Clube de Pontos, Drop Cultural, Ranking Honorífico e Vouchers</h3>
          <p>
            Todo crédito, débito de resgate ou bloqueio antifraude (incluindo limite de <strong>1 clique pontuável por
            dispositivo</strong> em cada obra) fica registrado na tela <strong>Meu Extrato</strong>. As trocas ocorrem na{' '}
            <strong>Vitrine do Drop Cultural</strong> (aberta toda quinta-feira às 19h, configurável pela KEN) por{' '}
            <strong>pontuação fixa e estoque limitado visível em tempo real</strong>, por ordem de resgate, debitando
            apenas o custo em pontos do item escolhido e emitindo voucher único (<code>ART-XXXXXX</code>). Caso o estoque
            se esgote, nenhum ponto é descontado.
          </p>
          <p>
            O <strong>Ranking (Hall de Colecionadores)</strong> possui caráter exclusivamente social e honorífico, sem
            vincular a entrega de recompensas à 1ª posição e sem sorteio. Os pontos de cada Mostra têm validade de 13
            rodadas (expirando na virada de Mostra, preservados os álbuns colecionados). Usuários que preferirem apenas
            colecionar e compartilhar podem ativar o <strong>Modo "Apenas Colecionador"</strong> no Perfil.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-extrabold text-[#1E2C3E]">5. Penalidades, Encerramento e Foro</h3>
          <p>
            Fraudes comprovadas sujeitam a conta à anulação de pontos irregulares, cancelamento de vouchers e suspensão
            ou exclusão definitiva. O usuário pode encerrar sua conta a qualquer momento. Aplica-se a legislação
            brasileira, com foro na comarca de <strong>Salvador/BA</strong>, ressalvado o foro do domicílio do
            consumidor quando aplicável pelo CDC.
          </p>
        </section>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3 text-xs font-bold">
          <button onClick={onIrPrivacidade} className="text-[#0088CC] hover:underline cursor-pointer">
            Ler Política de Privacidade (LGPD) →
          </button>
          <button onClick={onIrRegulamento} className="text-[#E04428] hover:underline cursor-pointer">
            Ler Regulamento Oficial →
          </button>
        </div>
      </div>
    </div>
  );
};

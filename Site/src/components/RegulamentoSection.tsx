import React from 'react';
import { ShieldCheck, FileText } from 'lucide-react';

export const RegulamentoSection: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-10 space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1E2C3E]/8 text-[#1E2C3E] text-xs font-bold mb-3">
          <FileText className="w-3.5 h-3.5 text-[#E04428]" />
          REGULAMENTO OFICIAL ATUALIZADO • KEN
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E2C3E]">Regulamento do Jogo Artdoor</h2>
        <p className="text-sm text-slate-500 mt-1">
          Mídia com responsabilidade cultural • Revisado conforme LGPD e regras da Mostra trimestral (13 rodadas).
        </p>
      </div>

      <section className="space-y-3 text-sm text-slate-700 leading-relaxed">
        <h3 className="text-base font-extrabold text-[#1E2C3E] uppercase tracking-wide">Fundamentos</h3>
        <p>
          <strong>I —</strong> O <strong>Artdoor</strong> é um jogo cultural geolocalizado criado e administrado pela{' '}
          <strong>KEN</strong>, com o objetivo de aproximar arte, cultura e educação dos usuários de dispositivos móveis.
        </p>
        <p>
          <strong>II —</strong> Integram o ecossistema do jogo: (a) o <strong>Aplicativo Artdoor</strong> (Android e iOS);
          (b) o <strong>Site Artdoor</strong> (<code>https://www.artdoor.com.br</code>), onde podem ser consultados o mapa
          de geolocalização dos artistas a cada rodada, a vitrine de prêmios, páginas públicas dos artistas e o ranking com
          dados mascarados; e (c) o <strong>B.O.A. (Banco de Obras de Arte)</strong>, composto por artistas locais
          contemporâneos e obras em domínio público.
        </p>
        <p>
          <strong>III —</strong> A participação é gratuita, livre e espontânea. Ao participar, o usuário concorda com este
          regulamento e com a Política de Privacidade (LGPD).
        </p>
        <p>
          <strong>IV —</strong> Princípios do Artdoor: respeito às leis, à pluralidade e à diversidade artística e cultural;
          <strong> isonomia</strong> entre artistas, obras, usuários e premiações; e a crença no aprimoramento humano por
          meio do acesso à arte, cultura e educação.
        </p>
      </section>

      <section className="space-y-3 text-sm text-slate-700 leading-relaxed">
        <h3 className="text-base font-extrabold text-[#1E2C3E] uppercase tracking-wide">Definições e Estrutura da Mostra</h3>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Mostra (Curadoria):</strong> Ciclo trimestral fechado de <strong>13 rodadas semanais</strong> (4 Mostras
            = 52 semanas/ano), abrangendo até 2 linguagens artísticas selecionadas por curadores independentes contratados
            pela KEN.
          </li>
          <li>
            <strong>Rodada:</strong> Período semanal de <strong>segunda-feira a domingo</strong>. A cada segunda-feira, o
            posicionamento dos artistas e suas obras nos grupos de pontos é remanejado automaticamente, garantindo igualdade
            de oportunidades.
          </li>
          <li>
            <strong>Ponto de Arte:</strong> Local geolocalizado (latitude, longitude e raio configurável) contendo{' '}
            <strong>obrigatoriamente 1 único artista</strong> (com suas 4 obras regulares colecionáveis) e{' '}
            <strong>1 único anúncio</strong> (comercial, de parceiro cultural ou institucional/filantrópico reserva).
          </li>
          <li>
            <strong>Obra Bônus (5ª obra):</strong> Ao completar as 4 obras regulares de um artista no álbum, o jogador
            desbloqueia automaticamente a 5ª obra (<em>Obra Bônus</em>) e recebe pontuação extra.
          </li>
          <li>
            <strong>Intervalo de Coleta (Cooldown):</strong> A coleta ocorre 1 obra por passagem, respeitando o intervalo
            mínimo configurável por ponto (padrão de 3 horas) e validação de presença dentro do raio.
          </li>
          <li>
            <strong>Carta Dupla Face e Proteção Autoral:</strong> Cada obra é exibida em carta dupla face (Obra na frente ↔
            Anúncio no verso). Para proteção dos direitos autorais dos artistas contemporâneos, não há download avulso de
            arquivos das obras para a galeria.
          </li>
        </ul>
      </section>

      <section className="space-y-3 text-sm text-slate-700 leading-relaxed">
        <h3 className="text-base font-extrabold text-[#1E2C3E] uppercase tracking-wide">
          Pontuação Auditável, Compartilhamento e Premiação
        </h3>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Compartilhamento via Link Rastreável (2× no 1º clique):</strong> Ao compartilhar uma obra do álbum
            (vídeo dupla face + link único), a <strong>primeira visualização única válida</strong> de outro visitante gera{' '}
            <strong>pontuação em dobro (2×)</strong>; visualizações únicas seguintes pontuam normalmente até o limite por
            obra. Auto-cliques e cliques repetidos do mesmo dispositivo são bloqueados automaticamente pelo antifraude.
          </li>
          <li>
            <strong>Extrato Auditável (<em>Ledger</em>):</strong> Toda pontuação creditada, trocada ou barrada por antifraude fica
            registrada de forma imutável e visível na tela <strong>Meu Extrato</strong> do aplicativo.
          </li>
          <li>
            <strong>Prêmios Semanais (Divulgação até Quinta-feira e Troca Voluntária):</strong> Os produtos culturais da
            rodada vigente são divulgados <strong>até quinta-feira</strong> (podendo ser anunciados antes, a critério da
            KEN). Ao final da rodada, o líder pode aceitar o produto cultural disponível trocando{' '}
            <strong>70% da pontuação acumulada</strong> (percentual editável por prêmio/rodada, permanecendo com 30%) ou
            recusar dentro do prazo para preservar 100% dos pontos visando a Mostra (passando a oferta ao colocado seguinte).
          </li>
          <li>
            <strong>Prêmio Surpresa da Mostra (13ª Rodada — Cumulativo):</strong> O prêmio principal da Mostra permanece em
            sigilo durante a disputa e é revelado apenas na <strong>derradeira (13ª) rodada</strong>, sendo concedido de
            forma <strong>cumulativa</strong> ao prêmio da rodada final — compondo o elemento estratégico de risco e
            escolha do jogo.
          </li>
          <li>
            <strong>Virada de Mostra:</strong> Ao final das 13 rodadas, a pontuação do ranking é <strong>zerada</strong>{' '}
            para que todos iniciem a nova Mostra em igualdade de condições. Os álbuns coletados e conquistas permanecem
            salvos permanentemente no perfil do jogador.
          </li>
          <li>
            <strong>Alterações na Tabela de Pontuação:</strong> Eventuais ajustes nos valores de pontuação pela KEN entram
            em vigor apenas a partir da <strong>rodada ou Mostra seguinte</strong>, nunca retroativamente.
          </li>
          <li>
            <strong>Modo "Apenas Colecionador":</strong> Quem preferir apenas colecionar e compartilhar obras sem participar
            do ranking ou premiações pode ativar essa opção livremente no Perfil, sem qualquer restrição de uso cultural.
          </li>
        </ul>
      </section>

      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-3 text-xs text-slate-600">
        <ShieldCheck className="w-5 h-5 text-[#0088CC] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[#1E2C3E]">Privacidade e LGPD:</strong> O Artdoor não armazena histórico contínuo de
          trajeto dos jogadores. A divulgação pública de ranking e ganhadores neste site utiliza exclusivamente{' '}
          <strong>nome parcial e e-mail mascarado</strong> (sem exposição de CPF), e relatórios a anunciantes são sempre
          agregados e anonimizados. Dúvidas e suporte respondidos em até 24 horas pelos canais oficiais da KEN.
        </div>
      </div>
    </div>
  );
};

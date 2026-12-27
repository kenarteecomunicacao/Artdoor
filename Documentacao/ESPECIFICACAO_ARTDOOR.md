# ARTDOOR — Documento Vivo de Especificações

> Registro contínuo das decisões de produto, identidade visual, regras de negócio, soluções técnicas e lembretes jurídicos/operacionais definidos durante o planejamento do **ARTDOOR**.

---

## 1. Identidade da Marca, Glossário e Ecossistema (5 Frentes)

### Identidade Institucional e Visual (Referência: apresentação *NOVO ADMIN*)
- **Empresa Responsável / Administradora:** **KEN**.
- **Acervo:** **B.O.A. (Banco de Obras de Arte)** — obras contemporâneas de artistas locais + obras em domínio público.
- **Domínio Oficial:** `https://www.artdoor.com.br`.
- **Logomarca:** Galo estilizado em formato de *pin* de geolocalização + tipografia **Artdoor**.
- **Slogan:** *"Mídia com responsabilidade cultural"*.
- **Paleta Base:**
  - Azul-marinho principal (corpo/logo/títulos): `#27394F`
  - Vermelho coral (crista/ações principais/destaques): `#F24C3D`
  - Amarelo ouro (bico/botões de acesso): `#FACC15`
  - Azul petróleo / Teal (links de adição e seleção ativa): `#0E9AA7`
  - Cinza-azulado suave (fundos e superfícies neutras): `#CED8DF`

### Glossário Oficial
- **Cidade (Conurbação):** Espaço geográfico composto por um município principal e seus municípios contíguos (ex.: Salvador + Região Metropolitana).
- **Ponto (Ponto de Arte):** Subdivisão espacial definida por latitude, longitude e **raio específico** (em metros), onde ficam disponíveis **1 único anúncio** (comercial, de parceiro ou reserva) e **1 único artista** com suas obras.
- **Grupo de Pontos:** Agrupamento equilibrado de pontos dentro de uma cidade (ex.: `A.001`, `A.002`...) usado na programação semanal; a soma dos pontos de todos os grupos equivale ao total de pontos da cidade (ex.: 32 grupos × N pontos).
- **Pontuação:** Resultado numérico acumulado pelas interações do usuário/jogador com o ArtDoor.
- **Rodada:** Período semanal fixo de **segunda-feira a domingo** (virada das obras sempre às **segundas-feiras**; ex.: `01-13/DEZ20`).
- **Mostra (Curadoria):** Ciclo trimestral fechado composto por **13 rodadas semanais** — **4 Mostras = 52 semanas (1 ano completo)**.

### Frentes do Sistema
1. **App Mobile (Android e iOS):** Descoberta geolocalizada (notificação + **aba Radar**), coleta no álbum, cartas dupla face, página do artista, compartilhamento em vídeo + link rastreável, **Quiz eventual**, **Pesquisa não-identificável**, opção **"Apenas Colecionador"** (sem competir no ranking), acompanhamento de ranking, tela *Meu Extrato* e resgate de prêmios.
2. **Admin ArtDoor (Webapp):** Gestão de cidades, pontos `.geojson` e grupos de pontos, mostras/curadorias, curadores, artistas/obras (B.O.A. com obra bônus), programação automática/manual das rodadas, parceiros/prêmios, **anúncios reserva (*fallback*)**, aprovação de anúncios, pontuação auditável, quizzes/pesquisas e módulos de sistema (Push, Auth, Mail).
3. **Admin Anunciantes (Webapp):** Portal de autoatendimento web para agências e anunciantes diretos escolherem pontos no mapa, subirem anúncios, pagarem (Bolepix + NFS-e automática) e baixarem relatórios em PDF.
4. **Admin Parceiros (Webapp):** Portal de autoatendimento web para parceiros culturais (teatros, cinemas, circos, casas de show, livrarias, sebos) cadastrarem prêmios por rodada, escolherem seus pontos de permuta no mapa, subirem anúncios, validarem códigos de resgate na bilheteria/balcão e baixarem relatórios em PDF.
5. **Site Público do ArtDoor (`https://www.artdoor.com.br`):** Página institucional, **mapa de geolocalização dos artistas na rodada**, vitrine dos prêmios das rodadas e da Mostra, lista pública de ganhadores/ranking com dados mascarados/parciais, páginas públicas dos artistas, regulamento e páginas web interativas dos links rastreáveis compartilhados.

---

## 2. Mecânica de Mostra, Rodadas e Geolocalização
- **Estrutura Típica de uma Mostra (Trimestral — 13 Rodadas):**
  - Código único (ex.: `DEZ20`, travado após ativação), cidade, data de início/término e **13 rodadas semanais (segunda a domingo)** geradas automaticamente (editáveis se necessário).
  - **Até 2 linguagens artísticas** (travadas após ativação) e **2 curadores** correspondentes (ex.: Artes Visuais + Literatura).
  - **Artistas e Obras (B.O.A.):** Ex. 32 artistas × **5 obras obrigatórias por artista** (= 160 obras), sendo **4 obras regulares (coletáveis nos pontos) + 1 Obra Bônus**.
  - **Regra da Obra Bônus:** Ao coletar as **4 obras regulares** de um artista, a **5ª obra (Obra Bônus)** é **desbloqueada automaticamente** no álbum do jogador e concede **pontuação extra** (valor configurável no Admin).
- **Regra por Ponto / Grupo de Pontos (por rodada):**
  - **1 único anúncio por ponto** (anunciante comercial **ou** parceiro cultural — nunca ambos juntos).
  - **Pontos sem Anunciante (Anúncios Reserva / *Fallback*):** O ponto **nunca fica inativo**; enquanto estiver sem anunciante pago/parceiro, exibe automaticamente um anúncio do **pool reserva** gerenciado no Admin ArtDoor (por padrão, **propaganda institucional do próprio ArtDoor** — divulgação do app e *"Anuncie aqui"* — com possibilidade de incluir campanhas filantrópicas/culturais). Esses pontos continuam aparecendo como **Disponíveis** no mapa do Admin Anunciantes.
  - **1 único artista** associado ao **Grupo de Pontos** naquela rodada, mudando de grupo **todas as segundas-feiras**.
- **Regra de Coleta no Ponto (Cooldown Configurável) e Aba Radar:**
  - O jogador coleta **1 obra por passagem** no ponto (priorizando obras ainda não coletadas daquele artista), por notificação em background ou navegando até o ponto pela **aba Radar** do app.
  - Intervalo mínimo (*cooldown*) por ponto configurável no Admin ArtDoor — padrão inicial: **3 horas**.
  - **Sem download avulso de obras** para a galeria do dispositivo (proteção de direitos autorais dos artistas).
- **Raio de Alcance:** Valor padrão configurável globalmente (ex.: 50 m) com possibilidade de ajuste individual por ponto.
- **Geolocalização em Background:** Atualização dinâmica das geofences mais próximas (respeitando limites nativos: 20 no iOS e 100 no Android), com validações antifraude (Fake GPS) e conformidade com a LGPD (não salvar rastro contínuo do usuário).
- **Modo "Apenas Colecionador":** Usuários que não quiserem participar da competição/ranking podem optar por apenas colecionar obras normalmente, sem aparecer em rankings.

---

## 3. A Carta Dupla Face, Página do Artista e Formatos Multimídia
- **Efeito Dupla Face (Eixo Vertical — Y):**
  - **Frente (limpa):** Obra + **Título da Obra** + **Nome Artístico do Autor**.
  - **Verso:** Anúncio do patrocinador/parceiro daquele ponto.
  - **Página do Artista (App Mobile + Site Público, alimentados pelo mesmo cadastro):**
    - **No App:** Abre nativamente ao tocar no autor na carta/álbum (Foto, Minibio, Linguagem e progresso de coleta do jogador).
    - **No Site:** Página web pública do artista acessível pelo link rastreável compartilhado e para divulgação/SEO.
- **Formatos Suportados (desde a arquitetura inicial):**
  - Artes visuais e fotografia (imagem estática, com opção de áudio/narração do artista).
  - Música, poesia falada e esquetes em áudio (capa + player curto).
  - Dança, teatro e vídeo-arte (vídeo vertical curto com áudio).
  - *Armazenamento:* Sempre via **upload de arquivo** para o storage/CDN do ArtDoor (não depender de links externos).
- **Regras de UX para Áudio/Vídeo:**
  - Respeitar o modo silencioso do dispositivo e nunca disparar áudio alto de surpresa; exibir controle claro de som.
  - Ao girar a carta para o verso (anúncio), o vídeo/áudio da obra pausa ou atenua suavemente.

---

## 4. Compartilhamento nas Redes Sociais e Link Rastreável
- **Formato Padrão de Compartilhamento:**
  - **Vídeo curto MP4** mostrando a carta girando no eixo vertical (Obra ↔ Anúncio), mantendo os dois lados inseparáveis (garantia de entrega ao anunciante).
  - **Obras sem áudio:** ~5s (1 ciclo) para WhatsApp em loop estilo GIF; ~10s (2 ciclos) para Instagram Stories/Reels e Facebook.
  - **Obras com áudio/vídeo:** Exibe a performance na frente (8–12s) e nos **últimos 3–4 segundos** gira no eixo vertical revelando o anúncio.
- **Otimização de Infraestrutura:** Vídeo compartilhável **pré-renderizado e cacheado 1 única vez por par `(Obra + Anúncio da rodada)`**.
- **Link Rastreável e Pontuação em Dobro no 1º Clique:**
  - Gera URL curta única (ex.: `artdoor.com.br/o/a8K3xP`) vinculada a `jogador`, `obra`, `anunciante`, `ponto` e `canal`.
  - Abre página web leve com a **carta interativa em 3D**, link para a página do artista e convite/download rastreável do app.
  - **Regra do 1º Clique:** A **primeira visualização única válida** daquele link credita **pontuação em dobro (2×)** (recompensando o compartilhamento confirmado + o 1º acesso); visualizações únicas subsequentes (até o teto da obra) pontuam normalmente (1×). *(Sem dependência de rastreamento de hashtags como `#artdoorsalvador`.)*

---

## 5. Admin ArtDoor (Webapp Interno — Estrutura Consolidada)
1. **Login e Seleção de Cidade (Boas-Vindas):**
   - Lista suspensa apenas das **cidades já cadastradas** no ArtDoor + botão `Cadastrar Nova Cidade (+)` (`Nome`, `UF [opcional]`, `País`, `Continente`, `Municípios contíguos`, `Data de cadastro`).
   - **Regra transversal de segurança:** Qualquer ação de exclusão exige **caixa de confirmação**.
   - **Dashboard da Cidade Selecionada:** Dados gerais automáticos (início da operação, total de pontos, municípios contíguos), histórico de curadorias, curadoria ativa, rodada ativa e atalhos rápidos.
2. **Gestão de Pontos (`.geojson`) e Grupos de Pontos:**
   - Importação de arquivo **`.geojson`** (gerando automaticamente a lista de pontos e atualizando o contador da cidade), com campos `Nome`, `Bairro (facultativo)`, `Status`, `Tamanho` e log de erro.
   - Edição individual do ponto (`Nome`, `Bairro`, `Raio específico`, `Valor R$`).
   - **Grupos de Pontos:** Criação seguindo padrão (ex.: `A.001`) com validação contra duplicidade de nome e conferência da divisão equilibrada entre os artistas.
3. **Curadoria, Linguagens, Curadores, Artistas e Obras:**
   - **Linguagens:** `Nome` e `Sigla` (máximo 2 por curadoria; travadas após ativação).
   - **Curadores:** `Nome`, `Linguagens artísticas`, `Email`, `Minibio`.
   - **Rodadas:** Divisão do período da curadoria em rodadas semanais (sugestão: geração automática com ajuste manual), com código (`01-13/DEZ20`), início e término.
   - **Artistas / Autores:** `Domínio Público / Contemporâneo`, `Nome completo` (sem separar sobrenome), `Nome artístico` (exibido no app), `Ativo/Inativo`, `Cidade`, `Data de nascimento`, `Data de falecimento (opcional)`, `Linguagens`, `Foto`, `Minibio`.
   - **Obras (validação rígida de 5 por artista):** `Título`, `Subtítulo`, `Descrição`, `Domínio Público / Contemporâneo`, `Tipo (Obra regular / Obra bônus)`, `Upload de arquivo`. **Validações obrigatórias:** impedir salvar com `< 5` ou `> 5` obras, ou sem exatamente `1 Obra Bônus` selecionada.
4. **Programação (Rodada × Grupo de Pontos × Artista):**
   - Visualização da rodada atual e associação de cada **Artista** (filtrável por linguagem) a um **Grupo de Pontos** em cada rodada.
   - **Aprovado:** Botão de **Geração Automática das Rodadas e do Rodízio** (garantindo que nenhum artista repita o mesmo grupo de pontos) + edição manual livre para ajustes.
5. **Parceiros e Prêmios:**
   - **Cadastro de Parceiros:** `Nome`, `Tipo de parceiro` extensível (teatro, cinema, circo, casa de show, livraria, sebo + adicionar novo), `Data de assinatura` e `Data de fim/renovação do contrato`.
   - **Cadastro de Prêmios:** Vinculado a uma **Rodada (semanal)** ou à **Mostra (trimestral)**, `Nome do prêmio`, `Descrição (facultativa)`, `Parceiro`, **anexo do anúncio do parceiro** e **seleção dos pontos do anúncio** — **bloqueio unificado automático** desses pontos no mapa do Admin Anunciantes.
6. **Anúncios Reserva (*Fallback*), Motor de Pontuação, Quiz e Pesquisas:**
   - **Anúncios Reserva (*Fallback*):** Pool gerenciável de anúncios institucionais do próprio **ArtDoor** (e opcionalmente campanhas filantrópicas/culturais) exibidos automaticamente nos pontos que estiverem sem anunciante pago ou parceiro, sem bloquear a venda daquele ponto no Admin Anunciantes.
   - **Motor de Pontuação Configurável e Auditável:** Lista de gatilhos nativos configuráveis (valor em pontos, limites, ativação e **multiplicador 2× do 1º clique**): coleta da obra, completar página do artista / Obra Bônus, completar álbum, visualização válida no link rastreável, divulgação do ArtDoor, download do app via link rastreável. **Alterações na tabela de pontuação entram em vigor apenas na rodada ou Mostra seguinte** (nunca retroativamente).
   - **Botão `(+)` Dinâmico:** Criação pelo Admin de **Quizzes eventuais** (sobre artes, pontuando pela participação independentemente dos acertos), **Pesquisas não-identificáveis** (para perfil dos pontos) e missões/códigos de eventos.
7. **Sistema:**
   - **Push Notification** (envio segmentado por cidade/usuário + automáticos).
   - **Autenticação e Autorização** (perfis/permissões internas).
   - **Mail** (e-mails transacionais, avisos de renovação de parceiros, premiações e faturamento).

---

## 6. Admin Anunciantes (Webapp de Autoatendimento)
- **Plataforma:** Exclusivamente web, projetado para máxima autonomia.
- **Cadastro Único (Login e Senha):** Diferencia **Agência de Publicidade** (gerencia múltiplos clientes/marcas sob o mesmo login) vs. **Anunciante Direto**.
- **Mapa Interativo de Pontos:** Inventário da cidade com status **Disponível**, **Reservado (aguardando pagamento)** e **Indisponível** (incluindo pontos ocupados por anunciantes pagos e por parceiros de prêmios).
- **Período e Precificação (Configuráveis no Admin ArtDoor):**
  - Contratação por **Mostra completa (13 rodadas)** (com desconto) ou **mínimo de X rodadas**.
  - **Quantidade mínima de pontos** configurável (ex.: 10, 50 pontos).
  - Inicialmente **valor único** por ponto, já estruturado no banco para suportar valores individuais por ponto no futuro.
- **Upload, Aprovação e Faturamento:**
  - Upload do criativo com validação automática + prévia 3D da carta girando + **aprovação rápida em 1 clique no Admin ArtDoor**.
  - **Bolepix** (boleto bancário + QR Code PIX) com reserva temporária e liberação automática se vencer sem pagamento.
  - **Emissão automática de Nota Fiscal (NFS-e)** após compensação e publicação automática na data agendada.
- **Relatórios:** Alcance e perfil agregado/anonimizado por ponto (LGPD) com **download em PDF**.

---

## 6B. Admin Parceiros (Webapp de Autoatendimento para Parceiros Culturais)
- **Plataforma:** Exclusivamente web (ao mesmo molde do Admin Anunciantes), com foco em autonomia dos parceiros culturais (teatros, cinemas, circos, casas de show, livrarias, sebos, museus e plataformas culturais/streaming).
- **Cadastro Único via CNPJ (Receita Federal) e Regulamento:** Preenchimento automático via CNPJ (Razão Social, Fantasia, CNAE, Endereço) com **bloqueio automático para CNPJs não-ativos**, além do **Regulamento de Parceria Cultural da KEN** ([REGULAMENTO_PARCEIROS.md](file:///C:/Users/Reinofy/ARTDOOR/Documentacao/REGULAMENTO_PARCEIROS.md)) acessível no portal e com aceite obrigatório no cadastro.
- **1ª Aba Unificada — Prêmios & Pontos (Sorteio Aleatório + Teto de 10%):**
  - Ao cadastrar **1 prêmio cultural** (ex.: par de ingressos, voucher livro de literatura, assinatura mensal Spotify/Prime Video) junto ao criativo do verso da carta, o sistema **sorteia aleatoriamente** os pontos livres da cidade (padrão inicial: **10 pontos por prêmio**, configurável no Admin ArtDoor) e abre automaticamente o mapa com os pontos sorteados e a caixa de quantidade informando a escolha aleatória.
  - **Teto Global de Permuta:** Limitado a **10% da quantidade de pontos da cidade por rodada** (somando todos os parceiros culturais — percentual editável no Admin ArtDoor), preservando ao menos 90% do inventário municipal para venda comercial.
  - Os pontos sorteados são bloqueados imediatamente no mapa do Admin Anunciantes (inventário unificado) e o criativo segue para aprovação em 1 clique no Admin ArtDoor.
- **2ª Aba — Validação / Baixa de Vouchers (Bilheteria / Balcão):** Tela simples (responsiva inclusive para celular da bilheteria/balcão) para digitar ou ler o código de resgate apresentado pelo ganhador, marcando o prêmio como **Utilizado** e impedindo uso duplicado.
- **3ª Aba — Relatórios (PDF):** Alcance e perfil agregado/anonimizado (LGPD) + acompanhamento de prêmios resgatados/validados, com **download em PDF**.

---

## 7. Clube de Pontos (Drop Cultural), Pontuação Auditável e Ranking Honorífico *(Caminho A Aprovado)*
- **Extrato / *Ledger* de Pontuação:** Todo crédito, débito de resgate ou rejeição antifraude (incluindo **limite de 1 clique pontuável por dispositivo em cada obra**, validado por hash irreversível de ID local + IP/User-Agent) gera lançamento imutável para auditoria no Admin e consulta na tela **"Meu Extrato"** do App.
- **Clube de Pontos & Drop Cultural Semanal (sem burocracia da Lei nº 5.768/71):**
  - **Vitrine do Drop Cultural:** Produtos culturais ofertados pelos parceiros ficam em **modo Prévia** de segunda a quinta, exibindo **custo fixo em pontos** (ex.: 300 pts) e **estoque real em tempo real** (ex.: 3 pares de ingressos).
  - **Abertura Semanal (padrão: quinta-feira às 19h, configurável no Admin ArtDoor):** A partir da abertura até domingo (ou até esgotar o estoque), qualquer usuário com saldo suficiente resgata por **ordem de solicitação** (com **trava atômica de estoque** no Supabase). O sistema debita **apenas o valor fixo do prêmio** (preservando o saldo restante) e gera o voucher `ART-XXXXXX`. Se esgotar, nenhum ponto é debitado.
  - **Lançamento Especial de Encerramento (13ª Rodada):** Recompensas especiais de maior pontuação e estoque divulgado na 13ª rodada, mantendo a estratégia de economizar pontos ao longo do trimestre.
  - **Ranking Honorífico (Hall de Colecionadores — estilo Duolingo/Strava):** Mantido no App e no Site (dados mascarados LGPD, sem CPF) com função social/honorífica, **desvinculado da entrega de prêmios**.
  - **Validade dos Pontos na Virada de Mostra:** Ao encerrar as 13 rodadas, o saldo de pontos expira (zera) para iniciar a nova Mostra em igualdade de condições; os **álbuns coletados e o histórico/conquistas permanecem salvos** permanentemente.

---

## 8. Sistema de Trocas de Repetidas *(Arquitetura Pronta — Ativação Pós-Lançamento)*
- Modelado no banco e controlado por *feature flag* (desligado na Fase 1).
- Combina: **Feira de Trocas (Match Automático)** + **Troca Direta (QR/Link)** + **Banca de Reciclagem** (mantendo o anúncio original no verso).

---

## 9. Checklist para Fase Final — Jurídico e Contratos *(Minutas Prontas em `Documentacao/Juridico/`)*
- [x] **Minutas elaboradas e auditadas (LGPD + regras atuais da KEN):** Pacote completo salvo em `Documentacao/Juridico/` (`00_RELATORIO_AUDITORIA_JURIDICA_LGPD.md`, `01_CONTRATO_TERMOS_DE_USO_USUARIO_JOGADOR.md`, `02_CONTRATO_ANUNCIANTE_EMPRESA_OU_AGENCIA.md`, `03_CONTRATO_PARCEIRO_CULTURAL_PERMUTA.md`, `04_CONTRATO_CESSAO_USO_OBRAS_ARTISTAS.md`, `05_REGULAMENTO_OFICIAL_ARTDOOR.md` e `06_POLITICA_DE_PRIVACIDADE_LGPD.md`).
- [ ] **Validação final por advogado & dados da KEN:** Preencher `[RAZÃO SOCIAL / CNPJ / ENDEREÇO DA KEN / DPO]`, validar enquadramento da premiação semanal (-70%) e do **Prêmio Surpresa da Mostra** frente ao CDC e à SPA/MF (Lei nº 5.768/71), e confirmar regime fiscal dos repasses a artistas (RPA × NF/MEI).

---

## 10. Stack Tecnológica Aprovada & Status das Fases
- **Linguagem Unificada:** TypeScript de ponta a ponta (Backend, Webapps, Site e Mobile).
- **Banco de Dados:** SQLite local na máquina para desenvolvimento imediato + `Backend/supabase/schema.sql` pronto para **Supabase (PostgreSQL + PostGIS + RLS)** na nuvem.
- **Mídia & Hospedagem Web:** Cloudflare R2 (custo zero de *egress*) + Cloudflare Pages (web) + Render/Railway (API + FFmpeg).
- **Mapas:** Leaflet / MapLibre GL + OpenStreetMap (open-source, sem cobrança por carregamento).
- **Mobile:** React Native + Expo (Android e iOS) + Firebase Cloud Messaging (Push gratuito).
- **Pagamentos & E-mail:** Asaas (Bolepix + NFS-e) + Resend (e-mail transacional).

### Status das Fases
- [x] **Fase 1 — `Backend` + `Admin ArtDoor`** (implementado, **conectado ao Supabase PostgreSQL + PostGIS** em `ztuwacuzktuskiikgibx.supabase.co` com os **2.291 pontos reais de Salvador**, 32 grupos equilibrados com data de distribuição, Mostras/13 rodadas, B.O.A. 4+1 Bônus, Programação automática com trava em Mostra ativa, Parceiros/Prêmios, Anúncios Reserva, Pontuação 2×, Auditoria *Ledger* e backup automático no GitHub `kenarteecomunicacao/Artdoor`).
- [x] **Fase 2 — `App Mobile` (Android e iOS — React Native + Expo)** (implementado e validado conectado ao Supabase PostGIS: Login/Cadastro, Radar com GPS real + simulador de Salvador, coleta com cooldown e desbloqueio automático da 5ª Obra Bônus, Álbum com Carta Dupla Face 3D girando no eixo vertical, Página do Artista, Compartilhamento com link rastreável e bônus 2× no 1º clique válido, Ranking com troca voluntária -70%, Quiz Cultural, *Meu Extrato* auditável e Modo "Apenas Colecionador").
- [x] **Fase 3 — `Site Público` (`https://www.artdoor.com.br`)** (implementado e validado conectado ao Supabase: Home institucional com Carta 3D interativa e números reais, Mapa da Rodada de Salvador com filtros por camada e artista, Galeria & Páginas dos Artistas B.O.A., Vitrine de Prêmios + Ranking/Ganhadores mascarados LGPD sem CPF, Regulamento Oficial atualizado da KEN e página pública interativa `/o/:codigo` dos links rastreáveis).
- [x] **Fase 4 — `Admin Anunciantes` + `Admin Parceiros`** (implementado e validado ponta a ponta conectado ao Supabase PostgreSQL + PostGIS: **Admin Anunciantes** com cadastro via CNPJ Receita Federal bloqueando inativos, gestão de clientes, mapa unificado de Salvador, período da Mostra Completa + virada automática para Próxima Mostra, validação técnica de criativo, Bolepix com cancelamento separado da simulação de webhook, NFS-e automática e relatório LGPD em PDF; **Admin Parceiros** com aba unificada **Prêmios & Pontos** como 1ª aba, sorteio aleatório com teto de 10% da cidade, validador antifraude de vouchers, Regulamento de Parceria Cultural e relatório PDF; **Moderação em 1 Clique** no Admin ArtDoor).
- [x] **Fase 5 — Publicação na Nuvem (Supabase + Render Global CDN + GitHub CI/CD):**
  - **API Backend:** `https://artdoor-api.onrender.com` (conectada ao Supabase PostgreSQL + PostGIS)
  - **Site Público:** `https://artdoor-site.onrender.com` (inclui `/privacidade`, `/termos`, `/regulamento` e `/o/:codigo`)
  - **Admin ArtDoor (KEN):** `https://artdoor-admin.onrender.com`
  - **Admin Anunciantes:** `https://artdoor-anunciantes.onrender.com`
  - **Admin Parceiros:** `https://artdoor-parceiros.onrender.com`

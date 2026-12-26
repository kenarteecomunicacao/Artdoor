# RELATÓRIO DE AUDITORIA JURÍDICA & LGPD — PACOTE CONTRATUAL ARTDOOR (KEN)

> **Data da revisão:** 26/12/2026  
> **Administradora:** **KEN** *(substituindo integralmente a antiga denominação "Domínio Público Produções Artísticas Ltda")*  
> **Escopo:** Auditoria dos 4 modelos originais (Contrato de Artistas, Contrato de Permuta de Parceiros, Política de Privacidade de 2021 e Regulamento) + elaboração dos 2 novos instrumentos (Contrato/Termos do Usuário-Jogador e Contrato do Anunciante Empresa/Agência).
>
> **Aviso:** Estas minutas foram estruturadas em alinhamento técnico com a **LGPD (Lei nº 13.709/2018)**, o **Marco Civil da Internet (Lei nº 12.965/2014)**, o **Código de Defesa do Consumidor (Lei nº 8.078/1990)**, a **Lei de Direitos Autorais (Lei nº 9.610/1998)** e as regras reais implementadas no sistema ARTDOOR. Recomenda-se revisão e assinatura final por advogado especializado antes da operação comercial em escala.

---

## Índice dos 6 Documentos Elaborados

| # | Documento | Arquivo | Base / Origem |
| :-: | :--- | :--- | :--- |
| 1 | **Contrato / Termos de Uso do Usuário-Jogador** | `01_CONTRATO_TERMOS_DE_USO_USUARIO_JOGADOR.md` | Novo (App Mobile + Site) |
| 2 | **Contrato Comercial do Anunciante (Empresa ou Agência)** | `02_CONTRATO_ANUNCIANTE_EMPRESA_OU_AGENCIA.md` | Novo (Admin Anunciantes) |
| 3 | **Contrato de Parceria Cultural (Permuta)** | `03_CONTRATO_PARCEIRO_CULTURAL_PERMUTA.md` | Revisado do modelo original |
| 4 | **Contrato de Cessão / Licenciamento de Obras (Artistas)** | `04_CONTRATO_CESSAO_USO_OBRAS_ARTISTAS.md` | Revisado do modelo original |
| 5 | **Regulamento Oficial do ARTDOOR** | `05_REGULAMENTO_OFICIAL_ARTDOOR.md` | Revisado do modelo anterior |
| 6 | **Política de Privacidade e Proteção de Dados (LGPD)** | `06_POLITICA_DE_PRIVACIDADE_LGPD.md` | Revisado do modelo de 27/04/2021 |

---

## Principais Falhas / Divergências Encontradas e Corrigidas

### 1. Política de Privacidade Original (27/04/2021) — Riscos Críticos na LGPD
- **Inversão de responsabilidade civil (Seção 6):** o modelo antigo dizia que a plataforma *"não se exime de responsabilidade por culpa exclusiva de terceiro (hackers) ou do usuário"*, assumindo responsabilidade objetiva indevida contrária ao **art. 43, III da LGPD**. Corrigido para refletir as excludentes legais mantendo o dever de segurança e comunicação de incidentes à ANPD e ao titular (**art. 48 da LGPD**).
- **Exposição indevida de perfil em buscadores (Seção 6 duplicada) × contradição com a Seção 7:** o texto afirmava que o perfil era compartilhado publicamente em sistemas de busca e, logo abaixo, proibia qualquer compartilhamento de dados com terceiros (incompatível com operadores essenciais de nuvem como Supabase, Cloudflare, Firebase e Asaas). Corrigido com **quadro transparente de operadores/suboperadores**, **mascaramento obrigatório no ranking** (sem CPF) e respeito ao **Modo "Apenas Colecionador"**.
- **Ausência de requisitos obrigatórios da LGPD:** incluídos **Encarregado pelo Tratamento de Dados (DPO)**, **Bases Legais (art. 7º)**, **Direitos completos do Titular (art. 18)**, **Transferência Internacional de Dados (art. 33)**, **Política de Retenção**, **Dados de Menores (art. 14)** e correção da referência ao GDPR (`2016/679` em vez de `2016/6790`).
- **Geolocalização em conformidade com Apple/Google/LGPD:** explicitado que a localização instantânea é usada exclusivamente para verificar proximidade aos Pontos de Arte e **não grava histórico contínuo de trajeto**, podendo o usuário escolher entre permissão *"Durante o uso"* ou *"Sempre"* e gerenciar preferências de notificação no Perfil.

### 2. Contrato de Cessão de Uso de Obras (Artistas)
- **Download avulso removido:** a Cláusula II antiga autorizava o usuário a fazer download da obra. Removido para proteger os direitos autorais do artista.
- **5 obras estruturadas (4 regulares + 1 Obra Bônus)** e **Mostra de 13 rodadas** (trimestre completo; 4 Mostras = 52 semanas).
- **Formatos multimídia + Content ID / ECAD:** ampliado para contemplar artes visuais, fotografia, literatura, áudio (música/poesia/esquetes) e vídeo curto (dança/teatro/vídeo-arte), com declaração expressa de titularidade livre de ônus de terceiros, gravadoras, ECAD e *Content ID*.
- **Carta Dupla Face 3D, Site Público e Redes Sociais:** a Cláusula III Parágrafo 2º antiga proibia divulgação fora do App — o que inviabilizava o Site `www.artdoor.com.br` (Página do Artista e link rastreável 3D) e o compartilhamento em vídeo dupla face pelos jogadores. Autorização agora prevista expressamente.
- **Fórmula de remuneração atualizada:** substituída a referência rígida a `/ 30` artistas e `Google AdSense/AdMobi` por fórmula transparente **`R = (F × P) / N`** baseada na receita líquida de publicidade da Mostra na cidade e no número efetivo de artistas contemporâneos participantes (ex.: 32), com repasse via PIX/TED mediante recibo/NF.
- **Revisão redacional e LGPD:** corrigidos erros materiais (*"devidamente comprados"* → *"comprovados"*, *"Leias Anticorrupção"* → *"Leis Anticorrupção"*) e incluída cláusula dedicada à LGPD.

### 3. Contrato de Permuta (Parceiro Cultural)
- **Escolha aleatória + Teto de 10% da cidade:** substituída a cláusula antiga de escolha manual e prioridade de pontos pelo regime atual: **sorteio aleatório** de pontos livres (padrão **10 pontos por prêmio cultural**, ajustável no Admin ArtDoor com aviso prévio) respeitando o **teto global de 10% do total de pontos da cidade por rodada**.
- **Especificações técnicas atualizadas:** trocado `9×16 / 1080×1920 / bmp / gif animado` pelo padrão da Carta 3D (`3:4`, recomendado **`1080 × 1440 px`**, mín. `750 × 1000 px`, `PNG / WEBP / JPG`, máx. `2 MB`, CTA `https://...`).
- **Operação digital + Validação de Vouchers + CNPJ Ativo:** incluída obrigatoriedade de **CNPJ ATIVO**, uso do **Portal do Parceiro Cultural** e baixa obrigatória do código único de voucher (`ART-XXXXXX`) na bilheteria/balcão.
- **Foto do ganhador adequada à LGPD:** registro fotográfico na entrega do prêmio passa a depender de **autorização expressa de imagem do ganhador**, nunca condicionando a entrega do prêmio.
- **Numeração e Foro corrigidos:** eliminada a lacuna da Cláusula VII e preenchida a Cláusula do Foro (Salvador/BA).

### 4. Regulamento Oficial do ARTDOOR — Adoção do Caminho A (Clube de Pontos + Drop Cultural + Ranking Honorífico)
- Atualizado para a **KEN**, **13 rodadas por Mostra**, **1 único anúncio por ponto** (com **Anúncios Reserva/Fallback** em pontos vagos), **cooldown de 3h**, **sem download**, **pontuação via link rastreável com bônus 2× no 1º clique válido e trava antifraude de 1 clique pontuável por dispositivo em cada obra**, **Extrato Auditável (Ledger)** e **Modo Apenas Colecionador**.
- **Solução definitiva frente à Lei nº 5.768/71 (SPA/MF) e ao CDC:** adotado o modelo **Clube de Pontos + Drop Cultural Semanal (quinta-feira às 19h)**, no qual cada produto cultural possui **custo fixo em pontos** e **estoque limitado visível em tempo real** (com trava atômica no banco, debitando apenas o preço do item escolhido, sem penalizar o saldo restante). O **Ranking** foi mantido em formato **Honorífico (Hall de Colecionadores, estilo Duolingo/Strava)**, desvinculado da entrega de prêmios, afastando o enquadramento de "sorteio" ou "concurso excludente" e eliminando a burocracia trimestral do SCPC/SPA-MF.

---

## Pontos Específicos para Validação Final pelo Advogado (Checklist Pré-Lançamento)
1. **Confirmação do Caminho A (Clube de Pontos + Drop Cultural):** validar a redação final do Regulamento e Termos de Uso assegurando plena conformidade com o CDC (transparência de preço em pontos, estoque em tempo real e validade de 13 rodadas dos pontos) e dispensa da autorização da SPA/MF (Lei nº 5.768/71).
2. **Qualificação societária final da KEN:** substituir os marcadores `[RAZÃO SOCIAL DA KEN]`, `[CNPJ DA KEN]`, `[ENDEREÇO DA KEN]` e `[E-MAIL DO DPO]` pelos dados definitivos do contrato social antes da publicação.
3. **Regime tributário nos repasses a artistas:** confirmar com o contador/advogado se o repasse trimestral aos artistas pessoa física será via **RPA** (com retenções legais) ou **Nota Fiscal (MEI/PJ)** conforme faixa de valor.

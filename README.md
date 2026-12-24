# ARTDOOR — Mídia com responsabilidade cultural

Projeto desenvolvido pela **KEN** para distribuição de obras de arte geolocalizadas com cartas dupla face (Obra de Arte ↔ Anúncio), curadorias trimestrais (Mostras de 13 rodadas semanais) e premiações culturais.

---

## Estrutura de Pastas

- **`App Mobile/`** — Aplicativo mobile (Android e iOS) do usuário/jogador: descoberta geolocalizada, aba Radar, álbum, cartas dupla face, página do artista, compartilhamento em vídeo + link rastreável, Quiz, Pesquisas, *Meu Extrato*, ranking e resgate de prêmios.
- **`Admin Artdoor/`** — Webapp administrativo interno: gestão de cidades/conurbações, importação de pontos (`.geojson`), grupos de pontos, Mostras/curadorias, curadores, artistas e obras (B.O.A. com Obra Bônus), programação das rodadas, parceiros/prêmios, anúncios reserva (*fallback*), aprovação de criativos, motor de pontuação auditável e módulos de sistema (Push, Auth, Mail).
- **`Admin Anunciantes/`** — Webapp de autoatendimento para agências de publicidade e anunciantes diretos: mapa de disponibilidade de pontos, upload de criativos com prévia 3D, pagamento via Bolepix com emissão automática de NFS-e e relatórios de alcance/audiência em PDF.
- **`Admin Parceiros/`** — Webapp de autoatendimento para parceiros culturais (teatros, cinemas, circos, casas de show, livrarias, sebos): cadastro de prêmios/produtos culturais por rodada, escolha dos pontos de contrapartida no mapa, upload do anúncio, validação/baixa de códigos de resgate de prêmios e relatórios em PDF.
- **`Site/`** — Site público (`https://www.artdoor.com.br`): página institucional, mapa de geolocalização dos artistas na rodada, vitrine de prêmios, lista de ganhadores (dados mascarados conforme LGPD), páginas públicas de artistas, regulamento e páginas interativas dos links rastreáveis.
- **`Backend/`** — API central, banco de dados geoespacial, motor de pontuação (*ledger* auditável), agendador de virada semanal das rodadas, pipeline de vídeos dupla face e integrações (pagamentos/Bolepix, NFS-e, notificações e e-mail).
- **`Documentacao/`** — Especificações vivas do projeto, decisões de produto, identidade visual e checklist jurídico/contratual.

---

## Documentação Principal

Consulte [ESPECIFICACAO_ARTDOOR.md](./Documentacao/ESPECIFICACAO_ARTDOOR.md) para ver todas as regras de negócio, glossário, decisões técnicas e próximos passos.

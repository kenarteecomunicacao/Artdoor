export interface PontoBaseCategoria {
  id: number | string;
  categoria?: string | null;
}

export interface ResumoCategoriaCota {
  categoria: string;
  total: number;
  apoio_cultural: number;
  comercial_total: number;
}

export interface ResultadoReservaCultural {
  culturalIds: Set<number>;
  porCategoria: ResumoCategoriaCota[];
  totalApoioCultural: number;
  totalComercial: number;
}

/**
 * Reserva exatamente `percentualCultural`% (padrão: 10%) de CADA categoria de pontos
 * de forma proporcional e geograficamente distribuída para Apoio Cultural / Parceiros.
 *
 * - Determinístico (baseado na ordem fixa por `id` dentro de cada categoria):
 *   o mesmo conjunto é respeitado tanto no Admin Anunciantes (bloqueado para venda comercial)
 *   quanto no Admin Parceiros (pool exclusivo de sorteio de permuta cultural).
 */
export function calcularReservaCulturalPorCategoria<T extends PontoBaseCategoria>(
  pontos: T[],
  percentualCultural = 10
): ResultadoReservaCultural {
  const pct = Math.max(0, Math.min(100, Number(percentualCultural) || 0));
  const grupos = new Map<string, T[]>();

  for (const p of pontos) {
    const cat = String(p.categoria || 'Outros').trim() || 'Outros';
    if (!grupos.has(cat)) grupos.set(cat, []);
    grupos.get(cat)!.push(p);
  }

  const culturalIds = new Set<number>();
  const porCategoria: ResumoCategoriaCota[] = [];
  let totalApoioCultural = 0;
  let totalComercial = 0;

  for (const [categoria, lista] of grupos.entries()) {
    const ordenada = [...lista].sort((a, b) => Number(a.id) - Number(b.id));
    const total = ordenada.length;
    const apoio = pct <= 0 ? 0 : Math.min(total, Math.max(1, Math.round((total * pct) / 100)));

    // Seleciona índices uniformemente espaçados dentro da categoria (espalha geograficamente pela cidade)
    if (apoio > 0) {
      for (let i = 0; i < apoio; i++) {
        const idx = Math.min(total - 1, Math.floor(((i + 0.5) * total) / apoio));
        culturalIds.add(Number(ordenada[idx].id));
      }
    }

    const comercial = Math.max(0, total - apoio);
    totalApoioCultural += apoio;
    totalComercial += comercial;
    porCategoria.push({
      categoria,
      total,
      apoio_cultural: apoio,
      comercial_total: comercial,
    });
  }

  porCategoria.sort((a, b) => b.total - a.total);

  return {
    culturalIds,
    porCategoria,
    totalApoioCultural,
    totalComercial,
  };
}

function embaralhar<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sorteia `qtdDesejada` pontos livres do pool de Apoio Cultural de forma balanceada
 * entre as categorias disponíveis (round-robin embaralhado por categoria).
 */
export function sortearPontosProporcionaisPorCategoria<T extends PontoBaseCategoria>(
  pontosLivresCulturais: T[],
  qtdDesejada: number
): T[] {
  if (qtdDesejada <= 0 || pontosLivresCulturais.length === 0) return [];
  if (pontosLivresCulturais.length <= qtdDesejada) return embaralhar(pontosLivresCulturais);

  const porCat = new Map<string, T[]>();
  for (const p of pontosLivresCulturais) {
    const cat = String(p.categoria || 'Outros').trim() || 'Outros';
    if (!porCat.has(cat)) porCat.set(cat, []);
    porCat.get(cat)!.push(p);
  }

  const filas = embaralhar(Array.from(porCat.values()).map((lista) => embaralhar(lista)));
  const escolhidos: T[] = [];

  let houveAvanco = true;
  while (escolhidos.length < qtdDesejada && houveAvanco) {
    houveAvanco = false;
    for (const fila of filas) {
      if (escolhidos.length >= qtdDesejada) break;
      const item = fila.pop();
      if (item) {
        escolhidos.push(item);
        houveAvanco = true;
      }
    }
  }

  return escolhidos;
}

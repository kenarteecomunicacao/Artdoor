export interface PontoBaseCategoria {
  id: number | string;
  categoria?: string | null;
}

export interface LimiteCategoriaCota {
  categoria: string;
  total: number;
  limite_apoio_cultural: number;
  limite_comercial: number;
}

export interface ResultadoLimitesPorCategoria {
  mapa: Map<string, LimiteCategoriaCota>;
  porCategoria: LimiteCategoriaCota[];
  totalApoioCultural: number;
  totalComercial: number;
}

export function normalizarCategoria(cat?: string | null): string {
  return String(cat || 'Outros').trim() || 'Outros';
}

/**
 * Calcula dinamicamente os limites de 90% comercial / 10% apoio cultural (configurável)
 * para CADA categoria, sem pré-travar nenhum ponto específico.
 *
 * - Anunciantes podem escolher QUAISQUER pontos livres de uma categoria até atingir o limite comercial (90%).
 * - Parceiros culturais sorteiam entre QUAISQUER pontos livres de cada categoria até atingir o limite cultural (10%).
 * - Como 90% + 10% = 100%, sempre sobram os 10% livres garantidos em cada categoria para Apoio Cultural.
 */
export function calcularLimitesPorCategoria<T extends PontoBaseCategoria>(
  pontos: T[],
  percentualCultural = 10
): ResultadoLimitesPorCategoria {
  const pct = Math.max(0, Math.min(100, Number(percentualCultural) || 0));
  const contagens = new Map<string, number>();

  for (const p of pontos) {
    const cat = normalizarCategoria(p.categoria);
    contagens.set(cat, (contagens.get(cat) || 0) + 1);
  }

  const mapa = new Map<string, LimiteCategoriaCota>();
  const porCategoria: LimiteCategoriaCota[] = [];
  let totalApoioCultural = 0;
  let totalComercial = 0;

  for (const [categoria, total] of contagens.entries()) {
    const limiteApoio = pct <= 0 ? 0 : Math.min(total, Math.max(1, Math.round((total * pct) / 100)));
    const limiteComercial = Math.max(0, total - limiteApoio);
    const info: LimiteCategoriaCota = {
      categoria,
      total,
      limite_apoio_cultural: limiteApoio,
      limite_comercial: limiteComercial,
    };
    mapa.set(categoria, info);
    porCategoria.push(info);
    totalApoioCultural += limiteApoio;
    totalComercial += limiteComercial;
  }

  porCategoria.sort((a, b) => b.total - a.total);

  return {
    mapa,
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
 * Sorteia `qtdDesejada` pontos livres para Parceiros Culturais distribuindo de forma
 * balanceada entre as categorias e respeitando rigorosamente o saldo restante de 10% em cada categoria.
 */
export function sortearPontosComLimitePorCategoria<T extends PontoBaseCategoria>(
  pontosLivres: T[],
  saldoApoioPorCategoria: Map<string, number>,
  qtdDesejada: number
): T[] {
  if (qtdDesejada <= 0 || pontosLivres.length === 0) return [];

  const porCat = new Map<string, T[]>();
  for (const p of pontosLivres) {
    const cat = normalizarCategoria(p.categoria);
    if ((saldoApoioPorCategoria.get(cat) || 0) <= 0) continue;
    if (!porCat.has(cat)) porCat.set(cat, []);
    porCat.get(cat)!.push(p);
  }

  const saldoRestante = new Map(saldoApoioPorCategoria);
  const filas = embaralhar(
    Array.from(porCat.entries()).map(([cat, lista]) => ({ cat, lista: embaralhar(lista) }))
  );

  const escolhidos: T[] = [];
  let houveAvanco = true;

  while (escolhidos.length < qtdDesejada && houveAvanco) {
    houveAvanco = false;
    for (const fila of filas) {
      if (escolhidos.length >= qtdDesejada) break;
      const saldoCat = saldoRestante.get(fila.cat) || 0;
      if (saldoCat <= 0 || fila.lista.length === 0) continue;
      const item = fila.lista.pop();
      if (item) {
        escolhidos.push(item);
        saldoRestante.set(fila.cat, saldoCat - 1);
        houveAvanco = true;
      }
    }
  }

  return escolhidos;
}

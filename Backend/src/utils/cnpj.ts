// Consulta oficial de CNPJ (BrasilAPI + fallback CNPJ.ws) com validação de dígitos verificadores

export interface CnaeItem {
  codigo: string;
  descricao: string;
}

export interface DadosCnpj {
  cnpj: string;
  cnpj_limpo: string;
  razao_social: string;
  nome_fantasia: string;
  situacao_cadastral: string;
  ativa: boolean;
  data_situacao_cadastral: string;
  cnae_principal: CnaeItem;
  cnaes_secundarios: CnaeItem[];
  sugere_agencia: boolean;
  sugere_tipo_parceiro: string | null;
  endereco: {
    cep: string;
    logradouro: string;
    numero: string;
    complemento: string;
    bairro: string;
    municipio: string;
    uf: string;
    completo: string;
  };
  telefone: string;
  email: string;
  fonte: 'BrasilAPI' | 'CNPJ.ws';
}

export function limparCnpj(valor: string): string {
  return String(valor || '').replace(/\D/g, '');
}

export function formatarCnpj(valor: string): string {
  const d = limparCnpj(valor).slice(0, 14);
  if (d.length !== 14) return valor;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function validarCnpj(valor: string): boolean {
  const cnpj = limparCnpj(valor);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const calcDigito = (base: string, pesos: number[]) => {
    let soma = 0;
    for (let i = 0; i < pesos.length; i++) {
      soma += Number(base[i]) * pesos[i];
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };

  const d1 = calcDigito(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigito(cnpj.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return Number(cnpj[12]) === d1 && Number(cnpj[13]) === d2;
}

function formatarCnae(cod: string | number | undefined): string {
  const d = String(cod || '').replace(/\D/g, '').padStart(7, '0');
  if (d.length !== 7 || d === '0000000') return String(cod || '');
  return `${d.slice(0, 4)}-${d.slice(4, 5)}/${d.slice(5, 7)}`;
}

function detectarAgencia(cnaes: CnaeItem[]): boolean {
  return cnaes.some((c) => {
    const d = c.codigo.replace(/\D/g, '');
    return d.startsWith('7311') || d.startsWith('7312') || d.startsWith('7319');
  });
}

function detectarTipoParceiro(cnaes: CnaeItem[]): string | null {
  for (const c of cnaes) {
    const d = c.codigo.replace(/\D/g, '');
    const desc = (c.descricao || '').toLowerCase();
    if (d.startsWith('5914') || desc.includes('cinema') || desc.includes('exibição cinematográfica')) return 'Cinema';
    if (d.startsWith('4761') && desc.includes('livro')) return 'Livraria';
    if (d.startsWith('9102') || desc.includes('museu')) return 'Museu / Centro Cultural';
    if (desc.includes('circo')) return 'Circo';
    if (d.startsWith('9003') || desc.includes('teatro') || desc.includes('artes cênicas')) return 'Teatro';
    if (d.startsWith('9001') || desc.includes('espetáculo') || desc.includes('show')) return 'Casa de Show';
  }
  return null;
}

function montarEnderecoCompleto(end: {
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  cep: string;
}): string {
  const parte1 = [end.logradouro, end.numero].filter(Boolean).join(', ');
  const parte2 = [end.complemento, end.bairro].filter(Boolean).join(' - ');
  const parte3 = [end.municipio, end.uf].filter(Boolean).join('/');
  const cep = end.cep ? `CEP ${end.cep}` : '';
  return [parte1, parte2, parte3, cep].filter(Boolean).join(' • ');
}

async function fetchJsonTimeout(url: string, ms = 8000): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'ArtDoor-KEN/1.0' },
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err: any = new Error(errBody?.message || errBody?.detalhes || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function consultarCnpjReceita(cnpjEntrada: string): Promise<DadosCnpj> {
  const limpo = limparCnpj(cnpjEntrada);
  if (!validarCnpj(limpo)) {
    const err: any = new Error('CNPJ inválido. Verifique os 14 dígitos informados.');
    err.status = 400;
    throw err;
  }

  // 1) Tenta BrasilAPI
  try {
    const d = await fetchJsonTimeout(`https://brasilapi.com.br/api/cnpj/v1/${limpo}`);
    const situacaoRaw = String(d.descricao_situacao_cadastral || (d.situacao_cadastral === 2 ? 'ATIVA' : 'INATIVA')).toUpperCase().trim();
    const ativa = situacaoRaw === 'ATIVA' || Number(d.situacao_cadastral) === 2;
    const cnaePrincipal: CnaeItem = {
      codigo: formatarCnae(d.cnae_fiscal),
      descricao: String(d.cnae_fiscal_descricao || '').trim(),
    };
    const cnaesSecundarios: CnaeItem[] = Array.isArray(d.cnaes_secundarios)
      ? d.cnaes_secundarios
          .filter((c: any) => c && (c.codigo || c.descricao))
          .map((c: any) => ({ codigo: formatarCnae(c.codigo), descricao: String(c.descricao || '').trim() }))
      : [];
    const todosCnaes = [cnaePrincipal, ...cnaesSecundarios];
    const logradouro = [d.descricao_tipo_de_logradouro, d.logradouro].filter(Boolean).join(' ').trim();
    const cepLimpo = String(d.cep || '').replace(/\D/g, '');
    const cepFmt = cepLimpo.length === 8 ? `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}` : String(d.cep || '');
    const endObj = {
      cep: cepFmt,
      logradouro,
      numero: String(d.numero || '').trim(),
      complemento: String(d.complemento || '').trim(),
      bairro: String(d.bairro || '').trim(),
      municipio: String(d.municipio || '').trim(),
      uf: String(d.uf || '').trim(),
    };
    return {
      cnpj: formatarCnpj(limpo),
      cnpj_limpo: limpo,
      razao_social: String(d.razao_social || '').trim(),
      nome_fantasia: String(d.nome_fantasia || d.razao_social || '').trim(),
      situacao_cadastral: situacaoRaw,
      ativa,
      data_situacao_cadastral: String(d.data_situacao_cadastral || ''),
      cnae_principal: cnaePrincipal,
      cnaes_secundarios: cnaesSecundarios,
      sugere_agencia: detectarAgencia(todosCnaes),
      sugere_tipo_parceiro: detectarTipoParceiro(todosCnaes),
      endereco: { ...endObj, completo: montarEnderecoCompleto(endObj) },
      telefone: String(d.ddd_telefone_1 || '').trim(),
      email: String(d.email || '').trim().toLowerCase(),
      fonte: 'BrasilAPI',
    };
  } catch (errBrasil: any) {
    if (errBrasil?.status === 404) {
      const err: any = new Error('CNPJ não encontrado na base da Receita Federal.');
      err.status = 404;
      throw err;
    }
    // 2) Fallback para CNPJ.ws
    try {
      const d = await fetchJsonTimeout(`https://publica.cnpj.ws/cnpj/${limpo}`);
      const est = d.estabelecimento || {};
      const situacaoRaw = String(est.situacao_cadastral || 'INATIVA').toUpperCase().trim();
      const ativa = situacaoRaw === 'ATIVA';
      const cnaePrincipal: CnaeItem = {
        codigo: formatarCnae(est.atividade_principal?.id),
        descricao: String(est.atividade_principal?.descricao || '').trim(),
      };
      const cnaesSecundarios: CnaeItem[] = Array.isArray(est.atividades_secundarias)
        ? est.atividades_secundarias.map((c: any) => ({
            codigo: formatarCnae(c.id),
            descricao: String(c.descricao || '').trim(),
          }))
        : [];
      const todosCnaes = [cnaePrincipal, ...cnaesSecundarios];
      const logradouro = [est.tipo_logradouro, est.logradouro].filter(Boolean).join(' ').trim();
      const cepLimpo = String(est.cep || '').replace(/\D/g, '');
      const cepFmt = cepLimpo.length === 8 ? `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}` : String(est.cep || '');
      const endObj = {
        cep: cepFmt,
        logradouro,
        numero: String(est.numero || '').trim(),
        complemento: String(est.complemento || '').trim(),
        bairro: String(est.bairro || '').trim(),
        municipio: String(est.cidade?.nome || '').trim(),
        uf: String(est.estado?.sigla || '').trim(),
      };
      const tel = [est.ddd1, est.telefone1].filter(Boolean).join(' ');
      return {
        cnpj: formatarCnpj(limpo),
        cnpj_limpo: limpo,
        razao_social: String(d.razao_social || '').trim(),
        nome_fantasia: String(est.nome_fantasia || d.razao_social || '').trim(),
        situacao_cadastral: situacaoRaw,
        ativa,
        data_situacao_cadastral: String(est.data_situacao_cadastral || ''),
        cnae_principal: cnaePrincipal,
        cnaes_secundarios: cnaesSecundarios,
        sugere_agencia: detectarAgencia(todosCnaes),
        sugere_tipo_parceiro: detectarTipoParceiro(todosCnaes),
        endereco: { ...endObj, completo: montarEnderecoCompleto(endObj) },
        telefone: tel,
        email: String(est.email || '').trim().toLowerCase(),
        fonte: 'CNPJ.ws',
      };
    } catch (errWs: any) {
      if (errWs?.status === 404) {
        const err: any = new Error('CNPJ não encontrado na base da Receita Federal.');
        err.status = 404;
        throw err;
      }
      const err: any = new Error(
        'Não foi possível consultar a Receita Federal neste momento (limite temporário ou instabilidade). Tente novamente em alguns segundos.'
      );
      err.status = 502;
      throw err;
    }
  }
}

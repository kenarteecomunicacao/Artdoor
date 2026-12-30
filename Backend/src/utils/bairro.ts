import { database } from '../database.js';

/**
 * Retorna o nome do bairro do Ponto de Arte.
 * Se ainda estiver vazio no banco (ex.: KML sem coluna bairro), consulta o OpenStreetMap/Nominatim
 * uma única vez pela coordenada (lat/lng) e grava em cache permanente em `pontos.bairro`.
 */
export async function obterOuPreencherBairroPonto(ponto: {
  id?: number | string | null;
  bairro?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
}): Promise<string> {
  const atual = String(ponto?.bairro || '').trim();
  if (atual) return atual;

  const lat = Number(ponto?.latitude);
  const lng = Number(ponto?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return '';
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1&accept-language=pt-BR`;

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Artdoor/1.1 (contato@artdoor.com.br)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) return '';
    const data: any = await res.json();
    const addr = data?.address || {};
    const bairroEncontrado = String(
      addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.city_district ||
        addr.borough ||
        addr.village ||
        ''
    ).trim();

    if (bairroEncontrado && ponto?.id) {
      await database
        .run('UPDATE pontos SET bairro = ? WHERE id = ?', [bairroEncontrado, Number(ponto.id)])
        .catch(() => {});
    }
    return bairroEncontrado;
  } catch {
    return '';
  }
}

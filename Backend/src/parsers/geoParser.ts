import { XMLParser } from 'fast-xml-parser';

export interface ParsedPoint {
  descricao: string;
  categoria: string;
  bairro: string;
  latitude: number;
  longitude: number;
}

export function parseGeoFile(fileName: string, rawContent: string): { formato: 'kml' | 'geojson'; pontos: ParsedPoint[] } {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.kml') || rawContent.trim().startsWith('<')) {
    return { formato: 'kml', pontos: parseKml(rawContent) };
  }
  return { formato: 'geojson', pontos: parseGeoJson(rawContent) };
}

function parseKml(xmlText: string): ParsedPoint[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    trimValues: true,
    isArray: (tagName) => tagName === 'Folder' || tagName === 'Placemark',
  });
  const doc = parser.parse(xmlText);
  const root = doc?.kml?.Document ?? doc?.kml ?? {};
  const result: ParsedPoint[] = [];

  const extractFromNode = (node: any, folderName: string) => {
    if (!node) return;
    if (Array.isArray(node.Placemark)) {
      for (const pm of node.Placemark) {
        const coordsRaw: string | undefined = pm?.Point?.coordinates;
        if (!coordsRaw) continue;
        const parts = String(coordsRaw).trim().split(/\s+/)[0].split(',');
        const lng = Number(parts[0]);
        const lat = Number(parts[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const nome = String(pm?.name ?? 'Ponto sem nome').trim();
        result.push({
          descricao: nome,
          categoria: folderName || 'Geral',
          bairro: '',
          latitude: lat,
          longitude: lng,
        });
      }
    }
    if (Array.isArray(node.Folder)) {
      for (const folder of node.Folder) {
        const name = String(folder?.name ?? folderName ?? 'Geral').trim();
        extractFromNode(folder, name);
      }
    }
  };

  extractFromNode(root, 'Geral');
  return result;
}

function parseGeoJson(jsonText: string): ParsedPoint[] {
  const parsed = JSON.parse(jsonText);
  const features = Array.isArray(parsed?.features) ? parsed.features : [];
  const result: ParsedPoint[] = [];

  for (const feat of features) {
    const geom = feat?.geometry;
    if (!geom || geom.type !== 'Point' || !Array.isArray(geom.coordinates)) continue;
    const lng = Number(geom.coordinates[0]);
    const lat = Number(geom.coordinates[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const props = feat?.properties ?? {};
    const descricao = String(props.name ?? props.descricao ?? props.Name ?? 'Ponto sem nome').trim();
    const categoria = String(props.categoria ?? props.folder ?? props.category ?? 'Geral').trim();
    const bairro = String(props.bairro ?? props.neighborhood ?? '').trim();
    result.push({ descricao, categoria, bairro, latitude: lat, longitude: lng });
  }
  return result;
}

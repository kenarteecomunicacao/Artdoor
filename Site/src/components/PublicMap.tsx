import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface PontoPublico {
  id: number;
  descricao: string;
  categoria: string;
  latitude: number;
  longitude: number;
  raio_metros: number;
  grupo_nome: string;
  artista_id: number | null;
  artista_nome: string;
  linguagem_sigla: string;
}

const CORES_CAT = ['#E04428', '#0088CC', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#6366F1'];

function corCat(cat: string): string {
  let h = 0;
  for (let i = 0; i < cat.length; i++) h = cat.charCodeAt(i) + ((h << 5) - h);
  return CORES_CAT[Math.abs(h) % CORES_CAT.length];
}

export const PublicMap: React.FC<{ pontos: PontoPublico[] }> = ({ pontos }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, {
      center: [-12.9714, -38.5014],
      zoom: 12,
      preferCanvas: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (pontos.length === 0) return;

    const renderer = L.canvas({ padding: 0.5 });
    const coords: Array<[number, number]> = [];

    for (const p of pontos) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
      const cor = corCat(p.categoria || 'Geral');
      L.circleMarker([p.latitude, p.longitude], {
        renderer,
        radius: pontos.length > 500 ? 4.5 : 6.5,
        color: '#ffffff',
        weight: 1,
        fillColor: cor,
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45">
            <strong>${esc(p.descricao)}</strong><br/>
            <span style="color:#0088CC;font-weight:700">${esc(p.artista_nome || 'Artista da Rodada')} ${p.linguagem_sigla ? `[${esc(p.linguagem_sigla)}]` : ''}</span><br/>
            <span>${esc(p.categoria)} • Grupo ${esc(p.grupo_nome)}</span><br/>
            <span>Raio de coleta: ${p.raio_metros}m</span>
          </div>`
        )
        .addTo(layer);
      coords.push([p.latitude, p.longitude]);
    }

    if (coords.length > 0) {
      const lats = coords.map((c) => c[0]).sort((a, b) => a - b);
      const lngs = coords.map((c) => c[1]).sort((a, b) => a - b);
      const lo = Math.floor(coords.length * 0.03);
      const hi = Math.max(lo, Math.floor(coords.length * 0.97) - 1);
      map.fitBounds(
        [
          [lats[lo], lngs[lo]],
          [lats[hi], lngs[hi]],
        ],
        { padding: [24, 24], maxZoom: 15 }
      );
    }
  }, [pontos]);

  return <div ref={ref} className="w-full h-[460px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs" />;
};

function esc(s: string) {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface PontoDisponivel {
  id: number;
  descricao: string;
  categoria: string;
  latitude: number;
  longitude: number;
  disponibilidade: 'disponivel' | 'reservado' | 'indisponivel' | 'cota_esgotada';
  perfil_audiencia?: { total_respostas: number; destaques: string[] } | null;
}

interface SelectPointsMapProps {
  pontos: PontoDisponivel[];
  selecionados: number[];
  categoriasEsgotadas?: Set<string>;
  onTogglePonto: (id: number) => void;
}

export const SelectPointsMap: React.FC<SelectPointsMapProps> = ({
  pontos,
  selecionados,
  categoriasEsgotadas,
  onTogglePonto,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const rendererRef = useRef<L.Canvas | null>(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, { center: [-12.9714, -38.5014], zoom: 12, preferCanvas: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    rendererRef.current = L.canvas({ padding: 0.5 });
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      rendererRef.current = null;
      fittedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    if (pontos.length === 0) return;

    const selSet = new Set(selecionados);
    const renderer = rendererRef.current || L.canvas({ padding: 0.5 });
    const coords: Array<[number, number]> = [];

    for (const p of pontos) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
      const selecionado = selSet.has(p.id);
      const esgotadoNaArea =
        !selecionado &&
        (p.disponibilidade === 'cota_esgotada' ||
          (p.disponibilidade === 'disponivel' && Boolean(categoriasEsgotadas?.has(p.categoria))));

      const cor = selecionado
        ? '#0088CC'
        : esgotadoNaArea
        ? '#94A3B8'
        : p.disponibilidade === 'disponivel'
        ? '#10B981'
        : p.disponibilidade === 'reservado'
        ? '#F59E0B'
        : '#EF4444';

      const marker = L.circleMarker([p.latitude, p.longitude], {
        renderer,
        radius: selecionado ? 7.5 : 5,
        color: selecionado ? '#1E2C3E' : '#ffffff',
        weight: selecionado ? 2 : 1,
        fillColor: cor,
        fillOpacity: selecionado || (p.disponibilidade === 'disponivel' && !esgotadoNaArea) ? 0.92 : 0.65,
      });

      const statusLabel = selecionado
        ? 'SELECIONADO ✓ (clique p/ remover)'
        : esgotadoNaArea
        ? 'Não há mais pontos disponíveis nessa área'
        : p.disponibilidade === 'disponivel'
        ? 'Disponível (clique p/ selecionar)'
        : p.disponibilidade === 'reservado'
        ? 'Reservado (aguardando pagamento)'
        : 'Indisponível neste período';

      const perfilHtml =
        p.perfil_audiencia && p.perfil_audiencia.destaques?.length > 0
          ? `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #e2e8f0;color:#0f172a">
               <strong style="color:#0088CC">📊 Perfil do público (${p.perfil_audiencia.total_respostas} resp. anônimas):</strong><br/>
               ${p.perfil_audiencia.destaques.join(' • ')}
             </div>`
          : '';

      marker.bindTooltip(
        `<div style="font-size:12px;line-height:1.35;max-width:250px">
          <strong>${p.descricao}</strong><br/>
          <span>${p.categoria}</span><br/>
          <strong>${statusLabel}</strong>
          ${perfilHtml}
        </div>`,
        { direction: 'top' }
      );

      if (selecionado || p.disponibilidade === 'disponivel' || p.disponibilidade === 'cota_esgotada') {
        marker.on('click', () => onTogglePonto(p.id));
      }

      marker.addTo(layer);
      coords.push([p.latitude, p.longitude]);
    }

    if (coords.length > 0 && !fittedRef.current) {
      fittedRef.current = true;
      const lats = coords.map((c) => c[0]).sort((a, b) => a - b);
      const lngs = coords.map((c) => c[1]).sort((a, b) => a - b);
      const lo = Math.floor(coords.length * 0.03);
      const hi = Math.max(lo, Math.floor(coords.length * 0.97) - 1);
      map.fitBounds(
        [
          [lats[lo], lngs[lo]],
          [lats[hi], lngs[hi]],
        ],
        { padding: [20, 20], maxZoom: 14 }
      );
    }
  }, [pontos, selecionados, categoriasEsgotadas, onTogglePonto]);

  return <div ref={ref} className="w-full h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100" />;
};

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface PontoDisponivel {
  id: number;
  descricao: string;
  categoria: string;
  latitude: number;
  longitude: number;
  disponibilidade: 'disponivel' | 'reservado' | 'indisponivel';
}

interface SelectPointsMapProps {
  pontos: PontoDisponivel[];
  selecionados: number[];
  somenteLeitura?: boolean;
  onTogglePonto?: (id: number) => void;
}

export const SelectPointsMap: React.FC<SelectPointsMapProps> = ({
  pontos,
  selecionados,
  somenteLeitura = false,
  onTogglePonto,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const rendererRef = useRef<L.Canvas | null>(null);
  const fittedKeyRef = useRef('');

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const renderer = L.canvas({ padding: 0.5 });
    const map = L.map(ref.current, { center: [-12.9714, -38.5014], zoom: 12, preferCanvas: true, renderer });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    rendererRef.current = renderer;
    layerRef.current = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 120);
    return () => {
      map.remove();
      mapRef.current = null;
      rendererRef.current = null;
      layerRef.current = null;
      fittedKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    const renderer = rendererRef.current;
    if (!map || !layer || !renderer) return;
    layer.clearLayers();
    if (pontos.length === 0) return;

    const selSet = new Set(selecionados);
    const coordsAll: Array<[number, number]> = [];
    const coordsSel: Array<[number, number]> = [];

    // Desenha primeiro os pontos de fundo e depois os sorteados/selecionados por cima
    const ordenados = [...pontos].sort((a, b) => Number(selSet.has(a.id)) - Number(selSet.has(b.id)));

    for (const p of ordenados) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
      const selecionado = selSet.has(p.id);

      const cor = selecionado
        ? '#E04428'
        : p.disponibilidade === 'disponivel'
        ? '#10B981'
        : p.disponibilidade === 'reservado'
        ? '#F59E0B'
        : '#94A3B8';

      const marker = L.circleMarker([p.latitude, p.longitude], {
        renderer,
        radius: selecionado ? 9 : 4,
        color: selecionado ? '#1E2C3E' : '#ffffff',
        weight: selecionado ? 2.5 : 0.8,
        fillColor: cor,
        fillOpacity: selecionado ? 0.98 : somenteLeitura ? 0.35 : 0.75,
      });

      const statusLabel = selecionado
        ? somenteLeitura
          ? 'SORTEADO ALEATORIAMENTE PARA SUA PERMUTA ★'
          : 'SELECIONADO ✓'
        : p.disponibilidade === 'disponivel'
        ? 'Livre na cidade'
        : p.disponibilidade === 'reservado'
        ? 'Reservado (anunciante)'
        : 'Ocupado nesta rodada';

      marker.bindTooltip(
        `<div style="font-size:12px;line-height:1.35">
          <strong>${p.descricao}</strong><br/>
          <span>${p.categoria}</span><br/>
          <strong>${statusLabel}</strong>
        </div>`,
        { direction: 'top' }
      );

      if (!somenteLeitura && onTogglePonto && p.disponibilidade === 'disponivel') {
        marker.on('click', () => onTogglePonto(p.id));
      }

      marker.addTo(layer);
      coordsAll.push([p.latitude, p.longitude]);
      if (selecionado) coordsSel.push([p.latitude, p.longitude]);
    }

    const fitKey = `${pontos.length}:${selecionados.join(',')}`;
    if (fitKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fitKey;
      if (coordsSel.length > 0) {
        map.fitBounds(coordsSel as L.LatLngBoundsExpression, { padding: [36, 36], maxZoom: 14 });
      } else if (coordsAll.length > 0) {
        const lats = coordsAll.map((c) => c[0]).sort((a, b) => a - b);
        const lngs = coordsAll.map((c) => c[1]).sort((a, b) => a - b);
        const lo = Math.floor(coordsAll.length * 0.03);
        const hi = Math.max(lo, Math.floor(coordsAll.length * 0.97) - 1);
        map.fitBounds(
          [
            [lats[lo], lngs[lo]],
            [lats[hi], lngs[hi]],
          ],
          { padding: [20, 20], maxZoom: 14 }
        );
      }
    }
  }, [pontos, selecionados, somenteLeitura, onTogglePonto]);

  return <div ref={ref} className="w-full h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100" />;
};

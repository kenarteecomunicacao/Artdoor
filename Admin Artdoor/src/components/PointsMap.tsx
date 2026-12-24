import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Ponto } from '../types';

const PALETA_CATEGORIAS = [
  '#E04428',
  '#0088CC',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#F97316',
  '#6366F1',
  '#64748B',
];

export function corCategoria(cat: string): string {
  let hash = 0;
  for (let i = 0; i < cat.length; i++) {
    hash = cat.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETA_CATEGORIAS[Math.abs(hash) % PALETA_CATEGORIAS.length];
}

interface PointsMapProps {
  pontos: Ponto[];
  altura?: string;
  pontoSelecionado?: Ponto | null;
  onSelectPonto?: (ponto: Ponto) => void;
}

export const PointsMap: React.FC<PointsMapProps> = ({
  pontos,
  altura = '430px',
  pontoSelecionado = null,
  onSelectPonto,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-12.9714, -38.5014], // Salvador padrão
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
    const renderer = L.canvas({ padding: 0.5 });

    if (pontos.length === 0) return;

    const validCoords: Array<[number, number]> = [];
    for (const p of pontos) {
      if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue;
      const cor = corCategoria(p.categoria || 'Geral');
      const marker = L.circleMarker([p.latitude, p.longitude], {
        renderer,
        radius: pontos.length > 500 ? 4.5 : 6.5,
        color: '#ffffff',
        weight: 1,
        fillColor: cor,
        fillOpacity: 0.88,
      });

      marker.bindTooltip(
        `<div style="font-size:12px;line-height:1.35">
          <strong>${escapeHtml(p.descricao)}</strong><br/>
          <span>${escapeHtml(p.categoria || 'Geral')}</span><br/>
          <span>Grupo: ${escapeHtml(p.grupo_nome || 'Sem grupo')} • Raio: ${p.raio_metros}m</span>
        </div>`,
        { direction: 'top' }
      );

      if (onSelectPonto) {
        marker.on('click', () => onSelectPonto(p));
      }

      marker.addTo(layer);
      validCoords.push([p.latitude, p.longitude]);
    }

    if (validCoords.length > 0 && !pontoSelecionado) {
      // Usa percentis (5% a 95%) para evitar que eventuais pontos com coordenadas incorretas afastem o zoom da cidade
      const lats = validCoords.map((c) => c[0]).sort((a, b) => a - b);
      const lngs = validCoords.map((c) => c[1]).sort((a, b) => a - b);
      const low = Math.floor(validCoords.length * 0.03);
      const high = Math.max(low, Math.floor(validCoords.length * 0.97) - 1);
      const bounds = L.latLngBounds([
        [lats[low], lngs[low]],
        [lats[high], lngs[high]],
      ]);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
      }
    }
  }, [pontos, onSelectPonto, pontoSelecionado]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }

    if (pontoSelecionado) {
      const latLng: [number, number] = [pontoSelecionado.latitude, pontoSelecionado.longitude];
      map.setView(latLng, 17, { animate: true });
      circleRef.current = L.circle(latLng, {
        radius: Number(pontoSelecionado.raio_metros) || 50,
        color: '#E04428',
        fillColor: '#E04428',
        fillOpacity: 0.18,
        weight: 2,
      }).addTo(map);
    }
  }, [pontoSelecionado]);

  return (
    <div
      ref={containerRef}
      style={{ height: altura }}
      className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
    />
  );
};

function escapeHtml(text: string): string {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

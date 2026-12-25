import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CORES } from '../theme';

export interface PontoRadar {
  id: number;
  descricao: string;
  categoria: string;
  latitude: number;
  longitude: number;
  raio_metros: number;
  distancia_metros: number;
  dentro_do_raio: boolean;
  artista?: { nome_artistico: string; linguagem_sigla: string; coletadas: number } | null;
}

interface RadarMapProps {
  userLat: number;
  userLng: number;
  pontos: PontoRadar[];
}

export const RadarMap: React.FC<RadarMapProps> = ({ userLat, userLng, pontos }) => {
  const [expandido, setExpandido] = useState(false);

  const htmlMapa = useMemo(() => {
    const pontosJson = JSON.stringify(
      pontos.map((p) => ({
        id: p.id,
        descricao: p.descricao,
        categoria: p.categoria,
        lat: p.latitude,
        lng: p.longitude,
        raio: p.raio_metros || 50,
        dist: p.distancia_metros,
        dentro: p.dentro_do_raio,
        artista: p.artista ? `${p.artista.nome_artistico} [${p.artista.linguagem_sigla}]` : 'Ponto de Arte',
      }))
    );

    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .user-dot {
      width: 16px; height: 16px; border-radius: 50%;
      background: #0088CC; border: 3px solid #fff;
      box-shadow: 0 0 0 6px rgba(0,136,204,0.28);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const uLat = ${Number(userLat)};
    const uLng = ${Number(userLng)};
    const pontos = ${pontosJson};

    const map = L.map('map', { zoomControl: true }).setView([uLat, uLng], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19
    }).addTo(map);

    // Posicao do jogador
    const userIcon = L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
    L.marker([uLat, uLng], { icon: userIcon, zIndexOffset: 1000 })
      .bindPopup('<strong>Você está aqui</strong>')
      .addTo(map);

    // Pontos de arte proximos + circulo de raio
    pontos.forEach((p) => {
      const cor = p.dentro ? '#10B981' : '#E04428';
      L.circle([p.lat, p.lng], {
        radius: p.raio,
        color: cor,
        fillColor: cor,
        fillOpacity: p.dentro ? 0.16 : 0.08,
        weight: p.dentro ? 2 : 1,
      }).addTo(map);

      L.circleMarker([p.lat, p.lng], {
        radius: p.dentro ? 8 : 6,
        color: '#ffffff',
        weight: 2,
        fillColor: cor,
        fillOpacity: 0.95,
      })
        .bindPopup(
          '<div style="font-size:12px;line-height:1.4">' +
            '<strong>' + p.descricao + '</strong><br/>' +
            '<span style="color:#0088CC;font-weight:600">' + p.artista + '</span><br/>' +
            '<span>' + p.dist + 'm • Raio: ' + p.raio + 'm ' + (p.dentro ? '✅ Dentro do raio!' : '') + '</span>' +
          '</div>'
        )
        .addTo(map);
    });
  </script>
</body>
</html>`;
  }, [userLat, userLng, pontos]);

  const altura = expandido ? 360 : 225;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: CORES.blue }]} />
            <Text style={styles.legendText}>Você</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: CORES.success }]} />
            <Text style={styles.legendText}>No raio</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: CORES.coral }]} />
            <Text style={styles.legendText}>Próximos</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.expandBtn} onPress={() => setExpandido((v) => !v)}>
          <Ionicons name={expandido ? 'contract-outline' : 'expand-outline'} size={14} color={CORES.navy} />
          <Text style={styles.expandText}>{expandido ? 'Reduzir' : 'Ampliar'}</Text>
        </TouchableOpacity>
      </View>

      {Platform.OS === 'web' ? (
        <View style={[styles.mapWrap, { height: altura }]}>
          {React.createElement('iframe', {
            title: 'Mapa Radar Artdoor',
            srcDoc: htmlMapa,
            style: { width: '100%', height: '100%', border: 'none' },
          })}
        </View>
      ) : (
        /* Radar espacial nativo leve (posições relativas em metros ao redor do usuário) */
        <View style={[styles.nativeRadar, { height: altura }]}>
          <View style={styles.ringOuter} />
          <View style={styles.ringInner} />
          <View style={styles.userCenter} />
          {pontos.slice(0, 12).map((p) => {
            const dy = (p.latitude - userLat) * 111320;
            const dx = (p.longitude - userLng) * 111320 * Math.cos((userLat * Math.PI) / 180);
            const scale = 90 / 400; // 400m -> 90px
            const left = Math.max(-88, Math.min(88, dx * scale));
            const top = Math.max(-88, Math.min(88, -dy * scale));
            return (
              <View
                key={p.id}
                style={[
                  styles.radarDot,
                  {
                    backgroundColor: p.dentro_do_raio ? CORES.success : CORES.coral,
                    transform: [{ translateX: left }, { translateY: top }],
                  },
                ]}
              />
            );
          })}
          <Text style={styles.nativeHint}>Radar espacial • Anel interno ≈ 50m</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: CORES.border,
    overflow: 'hidden',
    marginBottom: 14,
  },
  header: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 11, fontWeight: '700', color: CORES.muted },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  expandText: { fontSize: 11, fontWeight: '700', color: CORES.navy },
  mapWrap: { width: '100%', backgroundColor: '#E2E8F0' },
  nativeRadar: {
    width: '100%',
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringOuter: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  ringInner: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1.5,
    borderColor: 'rgba(16,185,129,0.55)',
    backgroundColor: 'rgba(16,185,129,0.08)',
  },
  userCenter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: CORES.blue,
    borderWidth: 2,
    borderColor: '#FFF',
  },
  radarDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFF',
  },
  nativeHint: { position: 'absolute', bottom: 8, fontSize: 10, color: '#94A3B8' },
});

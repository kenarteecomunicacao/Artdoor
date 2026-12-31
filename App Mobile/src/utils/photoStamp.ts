import { Asset } from 'expo-asset';

export function gerarCodigoFotoPremio(): string {
  const rand = Math.random().toString(16).slice(2, 10).padEnd(8, '0');
  return `p${rand}`;
}

/**
 * Abre a câmera nativa do celular (usarCamera = true) ou a galeria de fotos (usarCamera = false)
 * no ambiente Web/PWA (iOS Safari, Android Chrome e Desktop).
 */
export function selecionarFotoDispositivoWeb(usarCamera: boolean): Promise<File | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (usarCamera) {
      input.setAttribute('capture', 'environment');
    }
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      resolve(file);
    };
    input.onchange = () => {
      const f = input.files?.[0] || null;
      finish(f);
    };
    input.oncancel = () => finish(null);
    input.click();
  });
}

function carregarImagemHtml(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Aplica automaticamente na foto tirada pelo jogador:
 * 1) Marca d'água oficial do Galo Artdoor no canto superior direito;
 * 2) Faixa discreta translúcida inferior com a hashtag da cidade (#artdoorsalvador) e o link rastreável.
 */
export async function carimbarFotoPremioWeb(
  file: File,
  opts: { hashtag: string; linkCurto: string }
): Promise<{ blob: Blob; dataUrl: string }> {
  const objUrl = URL.createObjectURL(file);
  try {
    const foto = await carregarImagemHtml(objUrl);

    // Redimensiona mantendo proporção original (máximo 1080px no lado maior)
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(foto.naturalWidth || 1080, foto.naturalHeight || 1080));
    const width = Math.max(320, Math.round((foto.naturalWidth || 1080) * scale));
    const height = Math.max(320, Math.round((foto.naturalHeight || 1080) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Navegador não suporta processamento de imagem.');

    // Desenha a foto original
    ctx.drawImage(foto, 0, 0, width, height);

    // 1) Marca d'água do Galo Artdoor no canto superior direito
    try {
      const logoAsset = Asset.fromModule(require('../../assets/logo-color.png'));
      const logoSrc = logoAsset.uri || '/logo-color.png';
      const logoImg = await carregarImagemHtml(logoSrc);
      const logoSize = Math.round(Math.min(width, height) * 0.16);
      const margin = Math.round(Math.min(width, height) * 0.045);
      const xLogo = width - logoSize - margin;
      const yLogo = margin;

      ctx.save();
      // Disco translúcido suave atrás do galo para garantir contraste em fundos claros ou escuros
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = Math.round(logoSize * 0.18);
      ctx.beginPath();
      ctx.arc(xLogo + logoSize / 2, yLogo + logoSize / 2, logoSize * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      const aspect = (logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1);
      let drawW = logoSize * 0.9;
      let drawH = drawW / aspect;
      if (drawH > logoSize * 0.9) {
        drawH = logoSize * 0.9;
        drawW = drawH * aspect;
      }
      ctx.drawImage(
        logoImg,
        xLogo + (logoSize - drawW) / 2,
        yLogo + (logoSize - drawH) / 2,
        drawW,
        drawH
      );
      ctx.restore();
    } catch {
      // Fallback sutil em texto caso asset não carregue
      ctx.save();
      ctx.fillStyle = 'rgba(30, 44, 62, 0.78)';
      ctx.fillRect(width - 140, 20, 120, 32);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ARTDOOR', width - 80, 42);
      ctx.restore();
    }

    // 2) Faixa inferior bem suave com #artdoor<Cidade> em destaque e link rastreável quase transparente (marca d'água sutil)
    const barH = Math.max(66, Math.round(height * 0.125));
    const grad = ctx.createLinearGradient(0, height - barH * 1.35, 0, height);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.34)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.56)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, height - barH * 1.35, width, barH * 1.35);

    const padX = Math.round(width * 0.042);
    const fontHash = Math.max(17, Math.round(width * 0.038));
    const fontLink = Math.max(10, Math.round(width * 0.02));

    ctx.save();
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';

    // Hashtag visual limpa em amarelo Artdoor com leve sombra
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 4;
    ctx.font = `800 ${fontHash}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#F7C631';
    ctx.fillText(opts.hashtag, padX, height - Math.round(barH * 0.38));

    // Link rastreável quase transparente (marca d'água bem discreta — 26% opacidade)
    const linkVisivel = opts.linkCurto.replace(/^https?:\/\//i, '');
    ctx.shadowBlur = 1;
    ctx.font = `300 ${fontLink}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.fillText(linkVisivel, padX, height - Math.round(barH * 0.12));
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao gerar arquivo JPEG da foto.'))),
        'image/jpeg',
        0.88
      );
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

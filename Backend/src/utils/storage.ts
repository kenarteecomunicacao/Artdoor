import crypto from 'node:crypto';
import type { Request } from 'express';
import { database } from '../database.js';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://ztuwacuzktuskiikgibx.supabase.co').replace(/\/+$/, '');
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'artdoor-media';

let bucketGarantido = false;

async function garantirBucketSupabase(): Promise<boolean> {
  if (!SUPABASE_SERVICE_KEY) return false;
  if (bucketGarantido) return true;
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
        apikey: SUPABASE_SERVICE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: SUPABASE_BUCKET,
        name: SUPABASE_BUCKET,
        public: true,
        file_size_limit: 52428800,
      }),
    });
    // 200/201 criado ou 409/400 já existente
    if (res.ok || res.status === 409 || res.status === 400) {
      bucketGarantido = true;
      return true;
    }
  } catch (err) {
    console.warn('Aviso ao garantir bucket Supabase Storage:', err);
  }
  return false;
}

function limparNome(originalname: string): string {
  return String(originalname || 'arquivo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(-80);
}

function getPublicApiBase(req?: Request): string {
  if (process.env.PUBLIC_API_URL) {
    return process.env.PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (req) {
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return 'https://artdoor-api.onrender.com';
}

export interface UploadMidiaResultado {
  url: string;
  chave: string;
  nome_original: string;
  tamanho: number;
  mimetype: string;
  destino: 'supabase_storage' | 'supabase_db';
}

/**
 * Salva mídia permanentemente no Supabase:
 * 1) Se SUPABASE_SERVICE_ROLE_KEY estiver configurada -> envia ao Supabase Storage (CDN público).
 * 2) Caso contrário -> grava permanentemente na tabela `arquivos_midia` do Supabase PostgreSQL (zero perda no Render!).
 */
export async function salvarMidiaPermanente(params: {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  pasta: 'obras' | 'anuncios' | 'parceiros' | 'geral';
  req?: Request;
}): Promise<UploadMidiaResultado> {
  const safeName = limparNome(params.originalname);
  const rand = crypto.randomBytes(4).toString('hex');
  const chave = `${params.pasta}_${Date.now()}_${rand}_${safeName}`;
  const mimetype = params.mimetype || 'application/octet-stream';
  const tamanho = params.buffer.length;

  // 1) Tenta Supabase Storage oficial se a chave Service Role estiver disponível
  if (SUPABASE_SERVICE_KEY) {
    const okBucket = await garantirBucketSupabase();
    if (okBucket) {
      const objectPath = `${params.pasta}/${chave}`;
      try {
        const upRes = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${objectPath}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
            apikey: SUPABASE_SERVICE_KEY,
            'Content-Type': mimetype,
            'x-upsert': 'true',
          },
          body: new Uint8Array(params.buffer),
        });
        if (upRes.ok) {
          const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/${objectPath}`;
          return {
            url: publicUrl,
            chave,
            nome_original: params.originalname,
            tamanho,
            mimetype,
            destino: 'supabase_storage',
          };
        }
        console.warn('Supabase Storage retornou status', upRes.status, '— usando fallback permanente Supabase DB.');
      } catch (err) {
        console.warn('Falha ao enviar para Supabase Storage — usando fallback permanente Supabase DB:', err);
      }
    }
  }

  // 2) Fallback 100% permanente no Supabase PostgreSQL (tabela `arquivos_midia`)
  const base64 = params.buffer.toString('base64');
  await database.run(
    `INSERT INTO arquivos_midia (chave, pasta, nome_original, mimetype, tamanho_bytes, conteudo_base64)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [chave, params.pasta, params.originalname, mimetype, tamanho, base64]
  );

  const apiBase = getPublicApiBase(params.req);
  return {
    url: `${apiBase}/api/midia/${encodeURIComponent(chave)}`,
    chave,
    nome_original: params.originalname,
    tamanho,
    mimetype,
    destino: 'supabase_db',
  };
}

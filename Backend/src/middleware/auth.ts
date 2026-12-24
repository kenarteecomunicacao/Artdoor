import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const JWT_SECRET = process.env.JWT_SECRET || 'artdoor-ken-segredo-local-trocar-em-producao';

export interface AuthPayload {
  id: number;
  nome: string;
  email: string;
  perfil: string;
}

export interface AuthRequest extends Request {
  user?: AuthPayload;
}

export function gerarToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export function exigirAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ erro: 'Autenticação necessária.' });
    return;
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada ou token inválido.' });
  }
}

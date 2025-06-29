import jwt from 'jsonwebtoken';

// Chave secreta para assinar os tokens JWT
// Em produção, isso deve estar em uma variável de ambiente
const JWT_SECRET = process.env.JWT_SECRET || 'chamaChef_secret_key_2024';

// Tempo de expiração do token (24 horas)
const JWT_EXPIRES_IN = '24h';

export interface JwtPayload {
  userId: string;
  email: string;
  userType: string;
}

/**
 * Gera um token JWT para o usuário
 */
export function generateToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verifica e decodifica um token JWT
 */
export function verifyToken(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    return decoded;
  } catch (error) {
    console.error('[JWT] Token inválido:', error);
    return null;
  }
}

/**
 * Middleware para verificar autenticação
 */
export function authenticateToken(req: any, res: any, next: any) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Token de acesso requerido'
    });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return res.status(403).json({
      success: false,
      message: 'Token inválido ou expirado'
    });
  }

  req.user = payload;
  next();
}

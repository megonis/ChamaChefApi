import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';

const router = Router();

// Utilitário para gerar código de 6 dígitos
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Configuração do Nodemailer (ajuste conforme seu provedor)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// POST /api/forgot-password
router.post('/forgot-password', async (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email é obrigatório.' });

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  // Sempre retorna success, mesmo se não existir (por segurança)
  if (!user) return res.json({ success: true });

  const code = generateCode();
  // Atualiza usando o tipo "unchecked" para evitar erro de propriedade desconhecida
  await prisma.user.update({
    where: { email },
    data: {
      resetCode: code,
      resetCodeExpires: new Date(Date.now() + 15 * 60000),
    } as any,
  });

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Código de redefinição de senha',
      text: `Seu código de redefinição é: ${code}`,
    });
    res.json({ success: true });
  } catch (error) {
    console.error('[FORGOT PASSWORD] Erro ao enviar e-mail:', error);
    res.status(500).json({ success: false, error: 'Erro ao enviar e-mail. Verifique as credenciais e permissões.' });
  }
});

// POST /api/verify-reset-code
router.post('/verify-reset-code', async (req: Request, res: Response) => {
  const { email, code } = req.body;
  if (!email || !code) return res.status(400).json({ error: 'Email e código são obrigatórios.' });

  const user = await prisma.user.findUnique({ where: { email } }) as any;
  if (!user || !user.resetCode || !user.resetCodeExpires) return res.json({ valid: false });
  if (user.resetCode !== code) return res.json({ valid: false });
  if (new Date() > user.resetCodeExpires) return res.json({ valid: false });

  res.json({ valid: true });
});

// POST /api/reset-password
router.post('/reset-password', async (req: Request, res: Response) => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword) return res.status(400).json({ error: 'Dados obrigatórios faltando.' });

  const user = await prisma.user.findUnique({ where: { email } }) as any;
  if (!user || !user.resetCode || !user.resetCodeExpires) return res.status(400).json({ error: 'Código inválido.' });
  if (user.resetCode !== code) return res.status(400).json({ error: 'Código inválido.' });
  if (new Date() > user.resetCodeExpires) return res.status(400).json({ error: 'Código expirado.' });

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { email },
    data: {
      password: hashed,
      resetCode: null,
      resetCodeExpires: null,
    } as any,
  });

  res.json({ success: true });
});

export default router;

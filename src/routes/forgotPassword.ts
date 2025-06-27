import express from 'express';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';

const router = express.Router();

// Utilitário para gerar código de 6 dígitos
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Configuração do Nodemailer com logs detalhados
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  logger: true,
  debug: true,
});

// POST /api/forgot-password
router.post('/forgot-password', async (req: express.Request, res: express.Response) => {
  console.log('[FORGOT PASSWORD] Iniciando processo de redefinição de senha');
  console.log('[FORGOT PASSWORD] EMAIL_USER:', process.env.EMAIL_USER);
  console.log('[FORGOT PASSWORD] EMAIL_PASS configurado:', !!process.env.EMAIL_PASS);
  
  const { email } = req.body;
  console.log('[FORGOT PASSWORD] Email recebido:', email);
  
  if (!email) return res.status(400).json({ error: 'Email é obrigatório.' });

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  console.log('[FORGOT PASSWORD] Usuário encontrado:', !!user);
  
  // Sempre retorna success, mesmo se não existir (por segurança)
  if (!user) return res.json({ success: true });

  const code = generateCode();
  console.log('[FORGOT PASSWORD] Código gerado:', code);
  
  // Atualiza usando o tipo "unchecked" para evitar erro de propriedade desconhecida
  await prisma.user.update({
    where: { email },
    data: {
      resetCode: code,
      resetCodeExpires: new Date(Date.now() + 15 * 60000),
    } as any,
  });
  console.log('[FORGOT PASSWORD] Código salvo no banco de dados');

  try {
    console.log('[FORGOT PASSWORD] Tentando enviar e-mail...');
    const info = await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Código de redefinição de senha - ChamaChef',
      text: `Seu código de redefinição de senha é: ${code}\n\nEste código expira em 15 minutos.`,
      html: `
        <h2>Redefinição de Senha - ChamaChef</h2>
        <p>Seu código de redefinição de senha é:</p>
        <h1 style="color: #007bff; font-size: 32px; text-align: center;">${code}</h1>
        <p>Este código expira em 15 minutos.</p>
        <p>Se você não solicitou esta redefinição, ignore este e-mail.</p>
      `,
    });
    console.log('[FORGOT PASSWORD] E-mail enviado com sucesso:', info.messageId);
    res.json({ success: true });
  } catch (error) {
    console.error('[FORGOT PASSWORD] Erro ao enviar e-mail:', error);
    res.status(500).json({ success: false, error: 'Erro ao enviar e-mail. Verifique as credenciais e permissões.' });
  }
});

// POST /api/verify-reset-code
router.post('/verify-reset-code', async (req: express.Request, res: express.Response) => {
  const { email, code } = req.body;
  if (!email || !code) return res.status(400).json({ error: 'Email e código são obrigatórios.' });

  const user = await prisma.user.findUnique({ where: { email } }) as any;
  if (!user || !user.resetCode || !user.resetCodeExpires) return res.json({ valid: false });
  if (user.resetCode !== code) return res.json({ valid: false });
  if (new Date() > user.resetCodeExpires) return res.json({ valid: false });

  res.json({ valid: true });
});

// POST /api/reset-password
router.post('/reset-password', async (req: express.Request, res: express.Response) => {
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

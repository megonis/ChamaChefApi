import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

const router = Router();

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  // Log de chegada da requisição
  console.log('[LOGIN] Requisição recebida:', { email: req.body?.email, timestamp: new Date().toISOString() });

  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'Email e senha são obrigatórios.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      console.log('[LOGIN] Usuário não encontrado:', email);
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      console.log('[LOGIN] Senha incorreta para:', email);
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    console.log('[LOGIN] Login realizado com sucesso para:', email);
    res.status(200).json({
      message: 'Login realizado com sucesso!',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        userType: user.userType,
      },
    });
  } catch (error) {
    console.error('[LOGIN] Erro inesperado:', error);
    res.status(500).json({ error: 'Erro interno no servidor.' });
  }
});

export default router;
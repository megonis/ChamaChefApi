import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();

router.get('/users/search', async (req: Request, res: Response) => {
  try {
    const query = (req.query.q as string)?.trim() ?? '';
    const userType = (req.query.userType as string)?.trim();
    const limitParam = Number(req.query.limit ?? 20);
    const limit = Number.isNaN(limitParam) ? 20 : Math.min(Math.max(limitParam, 1), 50);

    if (!query) {
      return res.status(400).json({ error: 'Informe o parametro q com o termo buscado.' });
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { establishmentName: { contains: query, mode: 'insensitive' } },
        ],
        ...(userType ? { userType } : {}),
      },
      orderBy: { name: 'asc' },
      take: limit,
      select: {
        id: true,
        name: true,
        establishmentName: true,
        city: true,
        profilePicture: true,
        userType: true,
        interest: true,
      },
    });

    return res.status(200).json({ results: users, count: users.length });
  } catch (error) {
    console.error('Erro ao buscar usuarios:', error);
    return res.status(500).json({ error: 'Erro ao buscar usuarios.' });
  }
});

export default router;

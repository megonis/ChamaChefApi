import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();

// Rota GET / - COM userType ✅
router.get('/', async (req: Request, res: Response) => {
  try {
    const posts = await prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            profilePicture: true,
            coverPicture: true,
            city: true,
            userType: true,
            interest: true,
          }
        }
      }
    });
    
    return res.status(200).json(posts);
  } catch (error) {
    console.error('Erro ao buscar posts:', error);
    return res.status(500).json({ error: 'Erro ao buscar posts' });
  }
});

export default router;

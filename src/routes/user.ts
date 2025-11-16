import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();

// Function to calculate age from birthDate
const calculateAge = (birthDate: Date): number => {
  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDifference = today.getMonth() - birth.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
};

router.get('/users/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        birthDate: true,
        city: true,
        userType: true,
        interest: true,
        profilePicture: true,
        coverPicture: true,
      },
    });

    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'Usuário não encontrado.' 
      });
    }

    const age = calculateAge(user.birthDate);

    const userProfile = {
      id: user.id,
      name: user.name,
      bio: user.interest || '',
      city: user.city,
      age: age,
      userType: user.userType,
      profilePicture: user.profilePicture,
      coverPicture: user.coverPicture,
    };

    return res.status(200).json(userProfile);
  } catch (error) {
    console.error('Erro ao buscar perfil do usuário:', error);
    return res.status(500).json({ 
      success: false,
      message: 'Erro interno do servidor.' 
    });
  }
});

router.get('/users/:id/reviews', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const reviews = await prisma.review.findMany({
      where: { revieweeId: id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        reviewer: { select: { id: true, name: true, profilePicture: true } },
      },
    });

    res.status(200).json({
      success: true,
      reviews,
    });
  } catch (error) {
    console.error('Erro ao listar avaliações do usuário:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao buscar avaliações do usuário.',
    });
  }
});

router.delete('/users/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existingUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: 'Usuário não encontrado.',
      });
    }

    // Ensure all user generated data goes away before removing the account
    await prisma.$transaction(async (tx) => {
      // Comments / likes / flames they created on other posts
      await tx.review.deleteMany({
        where: {
          OR: [{ reviewerId: id }, { revieweeId: id }],
        },
      });
      await tx.comment.deleteMany({ where: { userId: id } });
      await tx.like.deleteMany({ where: { userId: id } });
      await tx.flame.deleteMany({ where: { userId: id } });

      // Engagement from other users on this user's posts
      const postsByUser = await tx.post.findMany({
        where: { userId: id },
        select: { id: true },
      });
      const postIds = postsByUser.map((p) => p.id);

      if (postIds.length) {
        await tx.comment.deleteMany({ where: { postId: { in: postIds } } });
        await tx.like.deleteMany({ where: { postId: { in: postIds } } });
        await tx.flame.deleteMany({ where: { postId: { in: postIds } } });
      }

      await tx.post.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
    });

    return res.status(200).json({
      success: true,
      message: 'Conta excluída com sucesso.',
    });
  } catch (error) {
    console.error('Erro ao deletar conta:', error);
    return res.status(500).json({
      success: false,
      message: 'Erro interno ao deletar conta.',
    });
  }
});

export default router;

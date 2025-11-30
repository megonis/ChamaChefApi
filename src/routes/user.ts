import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken } from '../lib/jwt';
import {
  ROLE_TAGS,
  INTEREST_TAGS,
  normalizeTagInput,
  isRoleTag,
  isInterestTag,
} from '../constants/tagOptions';

const router = Router();

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
    userType: string;
  };
}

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
        establishmentName: true,
        userType: true,
        role: true,
        interest: true,
        bio: true,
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
      bio: user.bio ?? '',
      city: user.city,
      establishmentName: user.establishmentName ?? null,
      age,
      userType: user.userType,
      role: user.role ? user.role.toUpperCase() : null,
      interest: user.interest ? user.interest.toUpperCase() : null,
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

router.put(
  '/users/:id/profile',
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { id } = req.params;
      const { role, interest, bio, city, name, phone, establishmentName } = req.body as {
        role?: string;
        interest?: string;
        bio?: string;
        city?: string;
        name?: string;
        phone?: string;
        establishmentName?: string;
      };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (authUserId !== id) {
        res.status(403).json({ success: false, message: 'Você só pode atualizar o próprio perfil.' });
        return;
      }

      const normalizedRole = role ? normalizeTagInput(role) : undefined;
      const normalizedInterest = interest ? normalizeTagInput(interest) : undefined;

      if (role && (!normalizedRole || !isRoleTag(normalizedRole))) {
        res.status(400).json({
          success: false,
          message: `Role inválido. Use um dos valores: ${ROLE_TAGS.join(', ')}`,
        });
        return;
      }

      if (interest && (!normalizedInterest || !isInterestTag(normalizedInterest))) {
        res.status(400).json({
          success: false,
          message: `Interest inválido. Use um dos valores: ${INTEREST_TAGS.join(', ')}`,
        });
        return;
      }

      const data: Record<string, any> = {};
      if (normalizedRole) data.role = normalizedRole;
      if (normalizedInterest) data.interest = normalizedInterest;
      if (typeof bio === 'string') data.bio = bio;
      if (typeof city === 'string') data.city = city;
      if (typeof name === 'string') data.name = name;
      if (typeof phone === 'string') data.phone = phone;
      if (typeof establishmentName === 'string') {
        const trimmed = establishmentName.trim();
        data.establishmentName = trimmed.length > 0 ? trimmed : null;
      }

      if (Object.keys(data).length === 0) {
        res.status(400).json({
          success: false,
          message: 'Envie ao menos um campo para atualizar.',
        });
        return;
      }

      const updatedUser = await prisma.user.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          establishmentName: true,
          profilePicture: true,
          coverPicture: true,
          userType: true,
          city: true,
          role: true,
          interest: true,
          bio: true,
          phone: true,
        },
      });

      res.status(200).json({
        success: true,
        user: updatedUser,
      });
    } catch (error) {
      console.error('Erro ao atualizar perfil do usuário:', error);
      res.status(500).json({
        success: false,
        message: 'Erro interno ao atualizar perfil.',
      });
    }
  },
);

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
        reviewer: {
      select: {
        id: true,
        name: true,
        establishmentName: true,
        profilePicture: true,
        userType: true,
        role: true,
        interest: true,
      },
    },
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

router.delete(
  '/users/:id',
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { id } = req.params;

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (authUserId !== id) {
        res
          .status(403)
          .json({ success: false, message: 'Você só pode excluir a sua própria conta.' });
        return;
      }

      const existingUser = await prisma.user.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existingUser) {
        res.status(404).json({
          success: false,
          message: 'Usuário não encontrado.',
        });
        return;
      }

      await prisma.$transaction(async (tx) => {
        const [postsByUser, conversations, negotiations] = await Promise.all([
          tx.post.findMany({ where: { userId: id }, select: { id: true } }),
          tx.conversation.findMany({
            where: { OR: [{ userOneId: id }, { userTwoId: id }] },
            select: { id: true },
          }),
          tx.negotiation.findMany({
            where: { OR: [{ chefId: id }, { publisherId: id }] },
            select: { id: true },
          }),
        ]);

        const postIds = postsByUser.map((post) => post.id);
        const conversationIds = conversations.map((conversation) => conversation.id);
        const negotiationIds = negotiations.map((negotiation) => negotiation.id);

        const reviewDeleteFilters =
          negotiationIds.length > 0
            ? [
                { reviewerId: id },
                { revieweeId: id },
                { negotiationId: { in: negotiationIds } },
              ]
            : [{ reviewerId: id }, { revieweeId: id }];

        await tx.review.deleteMany({
          where: { OR: reviewDeleteFilters },
        });

        await tx.comment.deleteMany({ where: { userId: id } });
        await tx.like.deleteMany({ where: { userId: id } });
        await tx.flame.deleteMany({ where: { userId: id } });

        if (postIds.length) {
          await tx.comment.deleteMany({ where: { postId: { in: postIds } } });
          await tx.like.deleteMany({ where: { postId: { in: postIds } } });
          await tx.flame.deleteMany({ where: { postId: { in: postIds } } });
          await tx.contract.deleteMany({ where: { postId: { in: postIds } } });
        }

        if (conversationIds.length) {
          await tx.message.deleteMany({ where: { conversationId: { in: conversationIds } } });
          await tx.contract.deleteMany({ where: { conversationId: { in: conversationIds } } });
        }

        if (negotiationIds.length) {
          await tx.contract.deleteMany({ where: { negotiationId: { in: negotiationIds } } });
          await tx.negotiation.deleteMany({ where: { id: { in: negotiationIds } } });
        }

        if (conversationIds.length) {
          await tx.conversation.deleteMany({ where: { id: { in: conversationIds } } });
        }

        await tx.post.deleteMany({ where: { userId: id } });
        await tx.contract.deleteMany({ where: { senderId: id } });
        await tx.user.delete({ where: { id } });
      });

      res.status(200).json({
        success: true,
        message: 'Conta excluída com sucesso.',
      });
    } catch (error) {
      console.error('Erro ao deletar conta:', error);
      res.status(500).json({
        success: false,
        message: 'Erro interno ao deletar conta.',
      });
    }
  },
);

export default router;

import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken } from '../lib/jwt';

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
    userType: string;
  };
}

const router = Router();

const participantSelect = {
  id: true,
  name: true,
  profilePicture: true,
};

const deriveStatus = (
  negotiationStatus: 'PENDING' | 'CONTRACTED' | 'CANCELLED',
  contractStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED',
) => {
  if (contractStatus === 'ACCEPTED' || negotiationStatus === 'CONTRACTED') {
    return 'EM_ANDAMENTO';
  }

  if (negotiationStatus === 'CANCELLED' || contractStatus === 'DECLINED') {
    return 'CONCLUIDA';
  }

  return 'INTERESSE';
};

router.use(authenticateToken);

router.get('/negotiations', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const authUserId = req.user?.userId;

    if (!authUserId) {
      res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
      return;
    }

    const negotiations = await prisma.negotiation.findMany({
      where: {
        OR: [{ chefId: authUserId }, { publisherId: authUserId }],
      },
      include: {
        post: { select: { id: true, caption: true } },
        chef: { select: participantSelect },
        publisher: { select: participantSelect },
        contracts: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        conversations: {
          orderBy: { lastMessageAt: 'desc' },
          take: 1,
          select: { id: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formatted = negotiations.map((negotiation) => {
      const latestContract = negotiation.contracts[0] ?? null;
      const conversationId = negotiation.conversations[0]?.id ?? null;
      const postCaption = negotiation.postCaption ?? negotiation.post?.caption ?? null;
      const status = deriveStatus(
        negotiation.status,
        latestContract ? latestContract.status : undefined,
      );

      return {
        id: negotiation.id,
        postId: negotiation.postId,
        postCaption,
        role: negotiation.role,
        interest: negotiation.interest,
        chef: negotiation.chef,
        publisher: negotiation.publisher,
        status,
        createdAt: negotiation.createdAt,
        updatedAt: negotiation.updatedAt,
        contractId: latestContract?.id ?? null,
        contractStatus: latestContract?.status ?? null,
        conversationId,
      };
    });

    res.json({ success: true, negotiations: formatted });
  } catch (error) {
    console.error('Erro ao listar negociações:', error);
    res.status(500).json({
      success: false,
      message: 'Erro interno ao buscar negociações.',
    });
  }
});

export default router;

import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticateToken } from '../lib/jwt';
import { resolvePostContext } from '../lib/postContext';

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
  establishmentName: true,
  profilePicture: true,
  role: true,
  interest: true,
};

const deriveStatus = (
  negotiationStatus: 'PENDING' | 'CONTRACTED' | 'CANCELLED' | 'COMPLETED',
  contractStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED',
  hasBothReviews = false,
) => {
  if (negotiationStatus === 'CANCELLED') {
    return 'CONCLUIDA';
  }

  if (negotiationStatus === 'COMPLETED' || hasBothReviews) {
    return 'CONCLUIDA';
  }

  if (contractStatus === 'ACCEPTED' || negotiationStatus === 'CONTRACTED') {
    return 'EM_ANDAMENTO';
  }

  if (contractStatus === 'DECLINED') {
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
        post: { select: { id: true, caption: true, tags: true } },
        chef: { select: participantSelect },
        publisher: { select: participantSelect },
        contracts: {
          orderBy: { updatedAt: 'desc' },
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
        reviews: { select: { reviewerId: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formatted = negotiations.map((negotiation) => {
      const latestContract = negotiation.contracts[0] ?? null;
      const conversationId = negotiation.conversations[0]?.id ?? null;
      const postCaption = negotiation.postCaption ?? negotiation.post?.caption ?? null;
      const postContext = resolvePostContext(negotiation.post);
      const reviewedByChef = negotiation.reviews.some(
        (review) => review.reviewerId === negotiation.chefId,
      );
      const reviewedByPublisher = negotiation.reviews.some(
        (review) => review.reviewerId === negotiation.publisherId,
      );
      const hasBothReviews = reviewedByChef && reviewedByPublisher;
      const status = deriveStatus(
        negotiation.status,
        latestContract ? latestContract.status : undefined,
        hasBothReviews,
      );

      const resolvedRole = negotiation.role ?? postContext.role ?? null;
      const resolvedInterest = negotiation.interest ?? postContext.interest ?? null;
      const chef = negotiation.chef
        ? {
            ...negotiation.chef,
            role: resolvedRole ?? negotiation.chef.role,
            interest: resolvedInterest ?? negotiation.chef.interest,
          }
        : null;
      const publisher = negotiation.publisher
        ? {
            ...negotiation.publisher,
            role: resolvedRole ?? negotiation.publisher.role,
            interest: resolvedInterest ?? negotiation.publisher.interest,
          }
        : null;

      return {
        id: negotiation.id,
        postId: negotiation.postId,
        postCaption,
        role: resolvedRole,
        interest: resolvedInterest,
        chef,
        publisher,
        status,
        createdAt: negotiation.createdAt,
        updatedAt: negotiation.updatedAt,
        contractId: latestContract?.id ?? null,
        contractStatus: latestContract?.status ?? null,
        conversationId,
        reviewedByChef,
        reviewedByPublisher,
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

router.post(
  '/negotiations/:id/reviews',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { id } = req.params;
      const { rating, comment } = req.body as { rating?: number; comment?: string };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      const normalizedRating = Number(rating);
      if (!Number.isFinite(normalizedRating) || normalizedRating < 1 || normalizedRating > 5) {
        res.status(400).json({ success: false, message: 'rating deve ser um número entre 1 e 5.' });
        return;
      }

      const negotiation = await prisma.negotiation.findUnique({
        where: { id },
        select: {
          id: true,
          chefId: true,
          publisherId: true,
          status: true,
        },
      });

      if (!negotiation) {
        res.status(404).json({ success: false, message: 'Negociação não encontrada.' });
        return;
      }

      if (authUserId !== negotiation.chefId && authUserId !== negotiation.publisherId) {
        res.status(403).json({
          success: false,
          message: 'Você não participa desta negociação.',
        });
        return;
      }

      const existingReview = await prisma.review.findUnique({
        where: { negotiationId_reviewerId: { negotiationId: id, reviewerId: authUserId } },
        select: { id: true },
      });

      if (existingReview) {
        res.status(409).json({
          success: false,
          message: 'Avaliação já enviada para esta negociação.',
        });
        return;
      }

      const activeContract = await prisma.contract.findFirst({
        where: { negotiationId: id, status: 'ACCEPTED' },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });

      if (!activeContract) {
        res.status(400).json({
          success: false,
          message: 'Só é possível avaliar negociações com contrato em andamento.',
        });
        return;
      }

      const revieweeId =
        authUserId === negotiation.chefId ? negotiation.publisherId : negotiation.chefId;

      const result = await prisma.$transaction(async (tx) => {
        const createdReview = await tx.review.create({
          data: {
            negotiationId: id,
            contractId: activeContract.id,
            reviewerId: authUserId,
            revieweeId,
            rating: normalizedRating,
            comment,
          },
        });

        const reviews = await tx.review.findMany({
          where: { negotiationId: id },
          select: { reviewerId: true },
        });

        const reviewedByChef = reviews.some((r) => r.reviewerId === negotiation.chefId);
        const reviewedByPublisher = reviews.some((r) => r.reviewerId === negotiation.publisherId);

        let negotiationStatus = negotiation.status;
        if (reviewedByChef && reviewedByPublisher && negotiation.status !== 'COMPLETED') {
          await tx.negotiation.update({
            where: { id },
            data: { status: 'COMPLETED' },
          });
          negotiationStatus = 'COMPLETED';
        }

        return { createdReview, reviewedByChef, reviewedByPublisher, negotiationStatus };
      });

      res.status(201).json({
        success: true,
        review: result.createdReview,
        reviewedByChef: result.reviewedByChef,
        reviewedByPublisher: result.reviewedByPublisher,
        negotiationStatus: result.negotiationStatus,
      });
    } catch (error) {
      console.error('Erro ao registrar avaliação:', error);
      res.status(500).json({
        success: false,
        message: 'Erro interno ao salvar avaliação.',
      });
    }
  },
);

export default router;

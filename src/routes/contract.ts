import { Router, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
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
const userSelect = {
  id: true,
  name: true,
  profilePicture: true,
  userType: true,
  city: true,
};

const contractInclude: Prisma.ContractInclude = {
  sender: { select: userSelect },
  negotiation: {
    include: {
      post: { select: { id: true, caption: true, tags: true } },
      chef: { select: userSelect },
      publisher: { select: userSelect },
    },
  },
};

const formatNegotiationForContract = (negotiation: any) => {
  if (!negotiation) return negotiation;
  const postContext = resolvePostContext(negotiation.post);
  const role = negotiation.role ?? postContext.role ?? null;
  const interest = negotiation.interest ?? postContext.interest ?? null;

  return {
    ...negotiation,
    role,
    interest,
    chef: negotiation.chef
      ? {
          ...negotiation.chef,
          role: role ?? negotiation.chef.role,
          interest: interest ?? negotiation.chef.interest,
        }
      : null,
    publisher: negotiation.publisher
      ? {
          ...negotiation.publisher,
          role: role ?? negotiation.publisher.role,
          interest: interest ?? negotiation.publisher.interest,
        }
      : null,
  };
};

const formatContractResponse = (contract: any) => {
  if (!contract) return contract;
  return {
    ...contract,
    negotiation: formatNegotiationForContract(contract.negotiation),
  };
};

const ensureUserInConversation = async (conversationId: string, userId: string) => {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userOneId: true,
      userTwoId: true,
      negotiationId: true,
      contextPostId: true,
      contextRole: true,
      contextInterest: true,
      contextPostCaption: true,
      negotiation: {
        select: {
          id: true,
          postId: true,
          role: true,
          interest: true,
          postCaption: true,
        },
      },
    },
  });

  if (!conversation) {
    return { conversation: null, belongs: false };
  }

  const belongs =
    conversation.userOneId === userId || conversation.userTwoId === userId;

  return { conversation, belongs };
};

router.use(authenticateToken);

router.post(
  '/contracts',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { conversationId, interest, role, workDate, workAddress, description } =
        req.body as {
          conversationId?: string;
          interest?: string;
          role?: string;
          workDate?: string;
          workAddress?: string;
          description?: string;
        };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (!conversationId || !workDate || !workAddress) {
        res.status(400).json({
          success: false,
          message: 'conversationId, workDate e workAddress são obrigatórios.',
        });
        return;
      }

      const parsedWorkDate = new Date(workDate);
      if (Number.isNaN(parsedWorkDate.getTime())) {
        res.status(400).json({
          success: false,
          message: 'workDate inválido. Utilize um ISO string.',
        });
        return;
      }

      const { conversation, belongs } = await ensureUserInConversation(
        conversationId,
        authUserId,
      );

      if (!conversation) {
        res.status(404).json({ success: false, message: 'Conversa não encontrada.' });
        return;
      }

      if (!belongs) {
        res.status(403).json({
          success: false,
          message: 'Você não participa desta conversa.',
        });
        return;
      }

      const negotiationContext = conversation.negotiation ?? null;
      const resolvedInterest =
        interest ?? negotiationContext?.interest ?? conversation.contextInterest ?? undefined;
      const resolvedRole =
        role ?? negotiationContext?.role ?? conversation.contextRole ?? undefined;
      const derivedPostId = negotiationContext?.postId ?? conversation.contextPostId ?? undefined;

      if (!resolvedInterest || !resolvedRole) {
        res.status(400).json({
          success: false,
          message:
            'Não foi possível determinar interest e role para este contrato. Informe-os no corpo ou vincule a conversa a uma publicação.',
        });
        return;
      }

      if (!derivedPostId) {
        res.status(400).json({
          success: false,
          message: 'A conversa não está vinculada a nenhuma publicação.',
        });
        return;
      }

      const contract = await prisma.contract.create({
        data: {
          conversationId,
          senderId: authUserId,
          postId: derivedPostId,
          negotiationId: negotiationContext?.id,
          interest: resolvedInterest,
          role: resolvedRole,
          workDate: parsedWorkDate,
          workAddress,
          description,
        },
        include: contractInclude,
      });

      const formattedContract = formatContractResponse(contract);

      res.status(201).json({
        success: true,
        contract: formattedContract,
      });
    } catch (error) {
      console.error('Erro ao criar contrato:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao criar contrato.' });
    }
  },
);

router.get(
  '/contracts/:conversationId',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { conversationId } = req.params;

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      const { conversation, belongs } = await ensureUserInConversation(
        conversationId,
        authUserId,
      );

      if (!conversation) {
        res.status(404).json({ success: false, message: 'Conversa não encontrada.' });
        return;
      }

      if (!belongs) {
        res.status(403).json({
          success: false,
          message: 'Você não participa desta conversa.',
        });
        return;
      }

      const contracts = await prisma.contract.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
        include: contractInclude,
      });

      const formattedContracts = contracts.map(formatContractResponse);

      res.status(200).json({
        success: true,
        contracts: formattedContracts,
      });
    } catch (error) {
      console.error('Erro ao listar contratos:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao listar contratos.' });
    }
  },
);

router.patch(
  '/contracts/:id',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { id } = req.params;
      const { status } = req.body as { status?: 'PENDING' | 'ACCEPTED' | 'DECLINED' };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (!status || !['PENDING', 'ACCEPTED', 'DECLINED'].includes(status)) {
        res.status(400).json({
          success: false,
          message: 'Status inválido.',
        });
        return;
      }

      const contract = await prisma.contract.findUnique({
        where: { id },
        include: {
          conversation: {
            select: { id: true, userOneId: true, userTwoId: true },
          },
          negotiation: { select: { id: true, status: true } },
        },
      });

      if (!contract) {
        res.status(404).json({ success: false, message: 'Contrato não encontrado.' });
        return;
      }

      const belongs =
        contract.conversation.userOneId === authUserId ||
        contract.conversation.userTwoId === authUserId;

      if (!belongs) {
        res.status(403).json({
          success: false,
          message: 'Você não participa desta conversa.',
        });
        return;
      }

      const updatedContract = await prisma.contract.update({
        where: { id },
        data: { status },
        include: contractInclude,
      });
      const formattedContract = formatContractResponse(updatedContract);

      if (contract.negotiationId) {
        if (status === 'ACCEPTED') {
          await prisma.negotiation.update({
            where: { id: contract.negotiationId },
            data: { status: 'CONTRACTED' },
          });
        } else if (status === 'DECLINED') {
          const otherAccepted = await prisma.contract.findFirst({
            where: {
              negotiationId: contract.negotiationId,
              status: 'ACCEPTED',
              id: { not: id },
            },
            select: { id: true },
          });

          if (!otherAccepted) {
            await prisma.negotiation.update({
              where: { id: contract.negotiationId },
              data: { status: 'CANCELLED' },
            });
          }
        }
      }

      res.status(200).json({
        success: true,
        contract: formattedContract,
      });
    } catch (error) {
      console.error('Erro ao atualizar contrato:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao atualizar contrato.' });
    }
  },
);

export default router;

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
  establishmentName: true,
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

const deriveContractStatusLabel = (
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED',
): string => {
  if (status === 'ACCEPTED') {
    return 'EM_ANDAMENTO';
  }
  if (status === 'DECLINED') {
    return 'NEGOCIACAO_RECUSADA';
  }
  return 'AGUARDANDO_RESPOSTA';
};

const formatContractResponse = (contract: any) => {
  if (!contract) return contract;
  return {
    ...contract,
    negotiationId: contract.negotiationId ?? contract.negotiation?.id ?? null,
    statusLabel: deriveContractStatusLabel(contract.status),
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

const mapNegotiationToConversationContext = (negotiation: any) => ({
  negotiationId: negotiation.id,
  contextPostId: negotiation.postId,
  contextRole: negotiation.role ?? null,
  contextInterest: negotiation.interest ?? null,
  contextPostCaption: negotiation.postCaption ?? null,
});

const normalizeUserType = (value?: string | null) => {
  if (!value) return null;
  return value.toString().trim().toLowerCase();
};

const resolveNegotiationForConversation = async (conversation: any) => {
  if (conversation.negotiation) {
    return conversation.negotiation;
  }

  const participantIds = [conversation.userOneId, conversation.userTwoId];
  const participants = await prisma.user.findMany({
    where: { id: { in: participantIds } },
    select: { id: true, userType: true },
  });

  let post: { id: string; userId: string; caption: string | null; tags: string[] } | null =
    null;
  let chefId: string | null = null;
  let publisherId: string | null = null;

  if (conversation.contextPostId) {
    post = await prisma.post.findUnique({
      where: { id: conversation.contextPostId },
      select: { id: true, userId: true, caption: true, tags: true },
    });
    if (post && participantIds.includes(post.userId)) {
      publisherId = post.userId;
      chefId = participantIds.find((id) => id !== publisherId) ?? null;
    }
  }

  if (!chefId || !publisherId) {
    const chefParticipant = participants.find((participant) => {
      const normalized = normalizeUserType(participant.userType);
      return normalized === 'chef';
    });
    const publisherParticipant = participants.find((participant) => {
      const normalized = normalizeUserType(participant.userType);
      return normalized === 'contratante' || normalized === 'estabelecimento';
    });

    chefId = chefId ?? chefParticipant?.id ?? null;
    publisherId = publisherId ?? publisherParticipant?.id ?? null;
  }

  if ((!chefId || !publisherId) && participantIds.length === 2) {
    chefId = chefId ?? participantIds[0];
    publisherId = publisherId ?? participantIds[1];
  }

  if (!chefId || !publisherId) {
    return null;
  }

  const ensuredChefId = chefId as string;
  const ensuredPublisherId = publisherId as string;

  const findNegotiation = async (postId?: string | null) => {
    return prisma.negotiation.findFirst({
      where: {
        OR: [
          ...(ensuredChefId && ensuredPublisherId
            ? [
                { chefId: ensuredChefId, publisherId: ensuredPublisherId },
                { chefId: ensuredPublisherId, publisherId: ensuredChefId },
              ]
            : []),
        { chefId: { in: participantIds }, publisherId: { in: participantIds } },
        ],
        ...(postId ? { postId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  };

  let negotiation = null;
  if (conversation.contextPostId) {
    negotiation = await findNegotiation(conversation.contextPostId);
  }

  if (!negotiation) {
    negotiation = await findNegotiation();
  }

  if (!negotiation && post) {
    const postContext = resolvePostContext(post);
    negotiation = await prisma.negotiation.create({
      data: {
        postId: post.id,
        chefId: ensuredChefId,
        publisherId: ensuredPublisherId,
        role: postContext.role ?? null,
        interest: postContext.interest ?? null,
        postCaption: post.caption ?? null,
      },
    });
  }

  if (negotiation) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: mapNegotiationToConversationContext(negotiation),
    });
  }

  return negotiation;
};

router.use(authenticateToken);

router.post(
  '/contracts',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { conversationId, workDate, workAddress, description } = req.body as {
        conversationId?: string;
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
      const ensuredNegotiation =
        negotiationContext ?? (await resolveNegotiationForConversation(conversation));

      const contract = await prisma.contract.create({
        data: {
          conversationId,
          senderId: authUserId,
          negotiationId: ensuredNegotiation?.id ?? null,
          interest: null,
          role: null,
          workDate: parsedWorkDate,
          workAddress,
          description: description ?? null,
        } as Prisma.ContractUncheckedCreateInput,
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
          },
          negotiation: { select: { id: true, status: true, postId: true } },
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

      let ensuredNegotiation =
        contract.negotiation ??
        contract.conversation.negotiation ??
        null;

      if (!ensuredNegotiation) {
        ensuredNegotiation = await resolveNegotiationForConversation(contract.conversation);
      }

      const updatedContract = await prisma.contract.update({
        where: { id },
        data: {
          status,
          ...(ensuredNegotiation ? { negotiationId: ensuredNegotiation.id } : {}),
        },
        include: contractInclude,
      });
      const formattedContract = formatContractResponse(updatedContract);

      const negotiationId =
        updatedContract.negotiationId ??
        ensuredNegotiation?.id ??
        contract.negotiationId ??
        null;

      if (negotiationId) {
        if (status === 'ACCEPTED') {
          await prisma.negotiation.update({
            where: { id: negotiationId },
            data: { status: 'CONTRACTED' },
          });
        } else if (status === 'DECLINED') {
          const otherAccepted = await prisma.contract.findFirst({
            where: {
              negotiationId,
              status: 'ACCEPTED',
              id: { not: id },
            },
            select: { id: true },
          });

          if (!otherAccepted) {
            await prisma.negotiation.update({
              where: { id: negotiationId },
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

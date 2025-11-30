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

const parseLimit = (value: any, fallback = 20) => {
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return fallback;
  return Math.min(Math.max(numeric, 1), 50);
};

const conversationInclude: Prisma.ConversationInclude = {
  userOne: { select: userSelect },
  userTwo: { select: userSelect },
  messages: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    include: { sender: { select: userSelect } },
  },
};

const formatConversation = (conversation: any) => ({
  id: conversation.id,
  isGroup: false,
  createdAt: conversation.createdAt,
  lastMessageAt: conversation.lastMessageAt,
  participants: [conversation.userOne, conversation.userTwo].map((user: any) => ({
    id: user.id,
    name: user.name,
    establishmentName: user.establishmentName,
    city: user.city,
    profilePicture: user.profilePicture,
    userType: user.userType,
  })),
  lastMessage: conversation.messages[0]
    ? {
        id: conversation.messages[0].id,
        content: conversation.messages[0].content,
        attachmentUrl: conversation.messages[0].attachmentUrl,
        createdAt: conversation.messages[0].createdAt,
        readAt: conversation.messages[0].readAt,
        sender: conversation.messages[0].sender
          ? {
              id: conversation.messages[0].sender.id,
              name: conversation.messages[0].sender.name,
              profilePicture: conversation.messages[0].sender.profilePicture,
            }
          : null,
      }
    : null,
  context: conversation.contextPostId
    ? {
        negotiationId: conversation.negotiationId,
        postId: conversation.contextPostId,
        role: conversation.contextRole,
        interest: conversation.contextInterest,
        postCaption: conversation.contextPostCaption,
      }
    : null,
});

const getConversationContextUpdate = (negotiation: any) => ({
  negotiationId: negotiation.id,
  contextPostId: negotiation.postId,
  contextRole: negotiation.role ?? null,
  contextInterest: negotiation.interest ?? null,
  contextPostCaption: negotiation.postCaption ?? null,
});

const ensureUserInConversation = async (conversationId: string, userId: string) => {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, userOneId: true, userTwoId: true },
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
  '/conversations',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { participantId, participantIds, postId } = req.body as {
        participantId?: string;
        participantIds?: string[];
        postId?: string;
      };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      const otherParticipant =
        participantId ??
        participantIds?.find((id) => id && id !== authUserId) ??
        null;

      if (!otherParticipant) {
        res.status(400).json({
          success: false,
          message: 'Informe o usuário com quem deseja conversar.',
        });
        return;
      }

      if (otherParticipant === authUserId) {
        res.status(400).json({
          success: false,
          message: 'Não é possível iniciar conversa consigo mesmo.',
        });
        return;
      }

      const [userOneId, userTwoId] = [authUserId, otherParticipant].sort();

      let negotiation: any = null;

      if (postId) {
        const post = await prisma.post.findUnique({
          where: { id: postId },
          select: { id: true, userId: true, caption: true, tags: true },
        });

        if (!post) {
          res.status(404).json({
            success: false,
            message: 'Publicação não encontrada.',
          });
          return;
        }

        if (post.userId !== authUserId && post.userId !== otherParticipant) {
          res.status(400).json({
            success: false,
            message: 'O post informado não pertence aos participantes.',
          });
          return;
        }

        const { role, interest } = resolvePostContext(post);
        const desiredNegotiationFields = {
          role: role ?? null,
          interest: interest ?? null,
          postCaption: post.caption,
        };

        negotiation =
          (await prisma.negotiation.findFirst({
            where: {
              postId,
              OR: [
                { chefId: authUserId, publisherId: otherParticipant },
                { chefId: otherParticipant, publisherId: authUserId },
              ],
            },
          })) ??
          (await prisma.negotiation.create({
            data: {
              postId,
              chefId: post.userId === authUserId ? otherParticipant : authUserId,
              publisherId: post.userId,
              ...desiredNegotiationFields,
            },
          }));

        if (
          negotiation &&
          (negotiation.role !== desiredNegotiationFields.role ||
            negotiation.interest !== desiredNegotiationFields.interest ||
            negotiation.postCaption !== desiredNegotiationFields.postCaption)
        ) {
          negotiation = await prisma.negotiation.update({
            where: { id: negotiation.id },
            data: desiredNegotiationFields,
          });
        }
      }

      const existingConversation = await prisma.conversation.findUnique({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
        include: conversationInclude,
      });

      if (existingConversation) {
        let hydratedConversation = existingConversation;

        if (negotiation) {
          const contextNeedsUpdate =
            existingConversation.negotiationId !== negotiation.id ||
            existingConversation.contextRole !== (negotiation.role ?? null) ||
            existingConversation.contextInterest !== (negotiation.interest ?? null) ||
            existingConversation.contextPostCaption !== (negotiation.postCaption ?? null) ||
            existingConversation.contextPostId !== negotiation.postId;

          if (contextNeedsUpdate) {
            hydratedConversation = await prisma.conversation.update({
              where: { id: existingConversation.id },
              data: getConversationContextUpdate(negotiation),
              include: conversationInclude,
            });
          }
        }

        res.status(200).json({
          success: true,
          conversation: formatConversation(hydratedConversation),
        });
        return;
      }

      const conversation = await prisma.conversation.create({
        data: {
          userOneId,
          userTwoId,
          ...(negotiation ? getConversationContextUpdate(negotiation) : {}),
        },
        include: conversationInclude,
      });

      res.status(201).json({
        success: true,
        conversation: formatConversation(conversation),
      });
    } catch (error) {
      console.error('Erro ao criar conversa:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao criar conversa.' });
    }
  },
);

router.get(
  '/conversations',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { cursor, limit } = req.query;

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      const take = parseLimit(limit, 20);
      const conversations = await prisma.conversation.findMany({
        where: {
          OR: [{ userOneId: authUserId }, { userTwoId: authUserId }],
        },
        orderBy: { lastMessageAt: 'desc' },
        take,
        ...(cursor
          ? {
              cursor: { id: cursor as string },
              skip: 1,
            }
          : {}),
        include: conversationInclude,
      });

      res.status(200).json({
        success: true,
        conversations: conversations.map(formatConversation),
      });
    } catch (error) {
      console.error('Erro ao listar conversas:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao buscar conversas.' });
    }
  },
);

router.get(
  '/conversations/:id/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { id } = req.params;
      const { cursor, limit } = req.query;

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      const { conversation, belongs } = await ensureUserInConversation(id, authUserId);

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

      const take = parseLimit(limit, 30);
      const messages = await prisma.message.findMany({
        where: { conversationId: id },
        orderBy: { createdAt: 'desc' },
        take,
        ...(cursor
          ? {
              cursor: { id: cursor as string },
              skip: 1,
            }
          : {}),
        include: { sender: { select: userSelect } },
      });

      res.status(200).json({
        success: true,
        messages,
      });
    } catch (error) {
      console.error('Erro ao buscar mensagens:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao buscar mensagens.' });
    }
  },
);

router.post(
  '/messages',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { conversationId, content, attachmentUrl } = req.body as {
        conversationId?: string;
        content?: string;
        attachmentUrl?: string;
      };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (!conversationId) {
        res.status(400).json({
          success: false,
          message: 'conversationId é obrigatório.',
        });
        return;
      }

      if (!content && !attachmentUrl) {
        res.status(400).json({
          success: false,
          message: 'Envie conteúdo ou um anexo.',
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

      const message = await prisma.message.create({
        data: {
          conversationId,
          senderId: authUserId,
          content,
          attachmentUrl,
        },
        include: {
          sender: { select: userSelect },
        },
      });

      await prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });

      res.status(201).json({
        success: true,
        message,
      });
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
      res
        .status(500)
        .json({ success: false, message: 'Erro interno ao enviar mensagem.' });
    }
  },
);

router.post(
  '/messages/read',
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const authUserId = req.user?.userId;
      const { conversationId, messageIds } = req.body as {
        conversationId?: string;
        messageIds?: string[];
      };

      if (!authUserId) {
        res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
        return;
      }

      if (!conversationId || !Array.isArray(messageIds) || messageIds.length === 0) {
        res.status(400).json({
          success: false,
          message: 'conversationId e messageIds são obrigatórios.',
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

      const readAt = new Date();
      const result = await prisma.message.updateMany({
        where: {
          conversationId,
          id: { in: messageIds },
          senderId: { not: authUserId },
          readAt: null,
        },
        data: { readAt },
      });

      res.status(200).json({
        success: true,
        updated: result.count,
        readAt,
      });
    } catch (error) {
      console.error('Erro ao marcar mensagens como lidas:', error);
      res.status(500).json({
        success: false,
        message: 'Erro interno ao atualizar mensagens.',
      });
    }
  },
);

export default router;

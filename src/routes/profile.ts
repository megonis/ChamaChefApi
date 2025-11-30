import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import multer from 'multer';
import { uploadToGCS, deleteFromGCS } from '../lib/gcs';
import { authenticateToken } from '../lib/jwt';
import {
  INTEREST_TAGS,
  ROLE_TAGS,
  isInterestTag,
  isRoleTag,
} from '../constants/tagOptions';

const router = Router();

type TagPayloadValue = string | null | undefined;

const normalizePayloadTag = (value: TagPayloadValue) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed.toUpperCase();
};

const normalizeTagOutput = (value?: string | null) => {
  if (!value) return null;
  return value.toUpperCase();
};

const sendError = (
  res: Response,
  status: number,
  payload: { message: string; code?: string },
) => res.status(status).json(payload);

// Configure Multer for file uploads in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB file size limit
});

// Route to update user profile pictures (profile and cover)
router.put(
  '/profile/picture',
  authenticateToken,
  upload.fields([
    { name: 'profilePicture', maxCount: 1 },
    { name: 'coverPicture', maxCount: 1 },
  ]),
  async (req: any, res) => {
    try {
      const { userId } = req.user;
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };

      if (!files || Object.keys(files).length === 0) {
        return res.status(400).json({ message: 'Nenhum arquivo de imagem enviado.' });
      }

      const dataToUpdate: { profilePicture?: string; coverPicture?: string } = {};

      // Upload profile picture if it exists
      if (files.profilePicture?.[0]) {
        try {
          const profilePictureUrl = await uploadToGCS(files.profilePicture[0]);
          dataToUpdate.profilePicture = profilePictureUrl;
        } catch (uploadError) {
          console.error('Erro ao fazer upload da foto de perfil para GCS:', uploadError);
          return res.status(500).json({ message: 'Erro ao fazer upload da foto de perfil.', error: (uploadError as Error).message });
        }
      }

      // Upload cover picture if it exists
      if (files.coverPicture?.[0]) {
        try {
          const coverPictureUrl = await uploadToGCS(files.coverPicture[0]);
          dataToUpdate.coverPicture = coverPictureUrl;
        } catch (uploadError) {
          console.error('Erro ao fazer upload da foto de capa para GCS:', uploadError);
          return res.status(500).json({ message: 'Erro ao fazer upload da foto de capa.' });
        }
      }
      
      if (Object.keys(dataToUpdate).length === 0) {
        return res.status(400).json({ message: 'Nenhum arquivo válido foi processado.' });
      }

      // Update user in the database and select only safe fields to return
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: dataToUpdate,
        select: {
          id: true,
          name: true,
          email: true,
          profilePicture: true,
          coverPicture: true,
          userType: true,
          city: true,
          createdAt: true,
        },
      });

      res.status(200).json({
        message: 'Perfil atualizado com sucesso!',
        user: updatedUser,
      });
    } catch (error) {
      console.error('Erro ao atualizar o perfil:', error);
      res.status(500).json({ message: 'Ocorreu um erro no servidor ao atualizar o perfil.', error: (error as Error).message });
    }
  }
);

// Route to delete user profile or cover picture
router.delete(
  '/profile/picture/:field',
  authenticateToken,
  async (req: any, res) => {
    try {
      const { field } = req.params;
      const { userId } = req.user;

      // 1. Validate field parameter
      if (field !== 'profilePicture' && field !== 'coverPicture') {
        return res.status(400).json({ 
          error: 'Campo inválido. Use profilePicture ou coverPicture' 
        });
      }

      // 2. Find current user
      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        return res.status(404).json({ error: 'Usuário não encontrado' });
      }

      // 3. Delete file from GCS if exists
      const currentFileUrl = user[field as keyof typeof user];
      if (currentFileUrl && typeof currentFileUrl === 'string') {
        await deleteFromGCS(currentFileUrl);
      }

      // 4. Update database - set field to null
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          [field]: null,
        },
        select: {
          id: true,
          name: true,
          email: true,
          profilePicture: true,
          coverPicture: true,
          userType: true,
          city: true,
          createdAt: true,
        },
      });

      // 5. Return success response
      const pictureType = field === 'profilePicture' ? 'Foto de perfil' : 'Foto de capa';
      return res.status(200).json({
        user: updatedUser,
        message: `${pictureType} removida com sucesso`,
      });
    } catch (error) {
      console.error('Erro ao remover foto:', error);
      return res.status(500).json({ 
        error: 'Erro ao remover foto',
        details: (error as Error).message 
      });
    }
  }
);

const updateProfileTags = async (
  userId: string,
  payload: { role?: TagPayloadValue; interest?: TagPayloadValue },
  res: Response,
) => {
  const { role, interest } = payload;

  const hasRole = Object.prototype.hasOwnProperty.call(payload, 'role');
  const hasInterest = Object.prototype.hasOwnProperty.call(payload, 'interest');

  if (!hasRole && !hasInterest) {
    return sendError(res, 400, {
      message: 'Envie role e/ou interest para atualizar ou limpar.',
      code: 'NO_TAGS_PROVIDED',
    });
  }

  const normalizedRole = normalizePayloadTag(role);
  const normalizedInterest = normalizePayloadTag(interest);

  if (hasRole) {
    if (role !== undefined && role !== null && typeof role !== 'string') {
      return sendError(res, 400, {
        message: 'Campo role deve ser uma string ou null.',
        code: 'INVALID_ROLE',
      });
    }

    if (normalizedRole && !isRoleTag(normalizedRole)) {
      return sendError(res, 400, {
        message: `Role invalido. Use um dos valores: ${ROLE_TAGS.join(', ')}`,
        code: 'INVALID_ROLE',
      });
    }
  }

  if (hasInterest) {
    if (interest !== undefined && interest !== null && typeof interest !== 'string') {
      return sendError(res, 400, {
        message: 'Campo interest deve ser uma string ou null.',
        code: 'INVALID_INTEREST',
      });
    }

    if (normalizedInterest && !isInterestTag(normalizedInterest)) {
      return sendError(res, 400, {
        message: `Interest invalido. Use um dos valores: ${INTEREST_TAGS.join(', ')}`,
        code: 'INVALID_INTEREST',
      });
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { userType: true },
  });

  if (!user) {
    return sendError(res, 404, { message: 'Usuario nao encontrado.', code: 'USER_NOT_FOUND' });
  }

  if (user.userType.trim().toUpperCase() !== 'CHEF') {
    return sendError(res, 403, {
      message: 'Somente perfis de Chef podem atualizar role e interest.',
      code: 'CHEF_ONLY',
    });
  }

  const updateData: Record<string, string | null> = {};
  if (hasRole) {
    updateData.role = normalizedRole ?? null;
  }
  if (hasInterest) {
    updateData.interest = normalizedInterest ?? null;
  }

  const tryUpdate = async (data: Record<string, string | null>) =>
    prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        profilePicture: true,
        coverPicture: true,
        userType: true,
        city: true,
        role: true,
        interest: true,
      },
    });

  try {
    const updatedUser = await tryUpdate(updateData as any);
    return res.status(200).json({
      message: 'Tags atualizadas com sucesso.',
      user: {
        ...updatedUser,
        role: normalizeTagOutput(updatedUser.role),
        interest: normalizeTagOutput(updatedUser.interest),
      },
    });
  } catch (error: any) {
    const isNullConstraint =
      (typeof error?.code === 'string' && error.code === 'P2011') ||
      (typeof error?.message === 'string' && error.message.toLowerCase().includes('null constraint'));
    const isClearingAttempt =
      (hasRole && updateData.role === null) || (hasInterest && updateData.interest === null);

    // Mesmo que o código/ mensagem não case, se for tentativa de limpar, tenta fallback com string vazia.
    if (isClearingAttempt) {
      try {
        const fallbackData: Record<string, string> = {};
        if (hasRole && updateData.role === null) fallbackData.role = '';
        if (hasInterest && updateData.interest === null) fallbackData.interest = '';

        const updatedUser = await tryUpdate(fallbackData);
        return res.status(200).json({
          message: 'Tags atualizadas com sucesso.',
          user: {
            ...updatedUser,
            role: normalizeTagOutput(updatedUser.role),
            interest: normalizeTagOutput(updatedUser.interest),
          },
        });
      } catch (fallbackError) {
        // Se o fallback falhar, propaga o erro original mais contexto
        console.error('Erro ao aplicar fallback de limpeza de tags:', fallbackError);
      }
    }

    throw error;
  }
};

router.post('/profile/tags', authenticateToken, async (req: any, res) => {
  try {
    const { userId } = req.user;
    return await updateProfileTags(
      userId,
      req.body as { role?: TagPayloadValue; interest?: TagPayloadValue },
      res,
    );
  } catch (error) {
    console.error('Erro ao adicionar tags ao perfil:', error);
    return res.status(500).json({
      message: 'Erro ao adicionar tags ao perfil.',
      error: (error as Error).message,
    });
  }
});

router.delete('/profile/tags', authenticateToken, async (req: any, res) => {
  try {
    const { userId } = req.user;
    return await updateProfileTags(userId, { role: null, interest: null }, res);
  } catch (error) {
    console.error('Erro ao limpar tags do perfil:', error);
    return res.status(500).json({
      message: 'Erro ao limpar tags do perfil.',
      error: (error as Error).message,
    });
  }
});

export default router;

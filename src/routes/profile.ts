import { Router } from 'express';
import { prisma } from '../lib/prisma';
import multer from 'multer';
import { uploadToGCS, deleteFromGCS } from '../lib/gcs';
import { authenticateToken } from '../lib/jwt';

const router = Router();

// Configure Multer for file uploads in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB file size limit
});

// Route to update user profile pictures (profile and cover)
router.put(
  '/picture',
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
  '/picture/:field',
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

export default router;

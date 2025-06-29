import { Router, Request, Response } from 'express';
import { authenticateToken } from '../lib/jwt';

const router = Router();

router.get('/profile', authenticateToken, async (req: any, res: Response): Promise<void> => {
  try {
    const { userId, email, userType } = req.user;
    res.status(200).json({
      success: true,
      message: 'Perfil do usuário',
      user: {
        userId,
        email,
        userType
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erro interno do servidor'
    });
  }
});

export default router;

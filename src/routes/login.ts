import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { generateToken } from '../lib/jwt';

const router = Router();

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // 1. VALIDAR DADOS OBRIGATÓRIOS
    if (!email || !password) {
      res.status(400).json({ 
        success: false,
        message: 'Email e senha são obrigatórios'
      });
      return;
    }

    // 2. VERIFICAR SE USUÁRIO EXISTE
    const user = await prisma.user.findUnique({ 
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        userType: true,
        role: true,
        interest: true,
        city: true,
        establishmentName: true,
        profilePicture: true,
        coverPicture: true
      }
    });
    
    if (!user) {
      res.status(404).json({ 
        success: false,
        message: 'Email não cadastrado'
      });
      return;
    }

    // 3. VERIFICAR SENHA
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      res.status(401).json({ 
        success: false,
        message: 'Senha incorreta'
      });
      return;
    }

    // 4. LOGIN REALIZADO COM SUCESSO
    const token = generateToken({
      userId: user.id,
      email: user.email,
      userType: user.userType
    });
    
    res.status(200).json({
  success: true,
  user: {
    id: user.id,
    name: user.name,
    establishmentName: user.establishmentName,
    email: user.email,
    profilePicture: user.profilePicture,
    coverPicture: user.coverPicture,
    userType: user.userType,
    city: user.city,
    role: user.role,
    interest: user.interest,
  },
  token,
});
    
  } catch (error) {
    res.status(500).json({ 
      success: false,
      message: 'Erro interno do servidor'
    });
  }
});

export default router;

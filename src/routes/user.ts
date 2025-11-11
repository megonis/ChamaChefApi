import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

const router = Router();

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
        userType: true,
        interest: true,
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
      bio: user.interest || '',
      city: user.city,
      age: age,
      userType: user.userType,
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

export default router;

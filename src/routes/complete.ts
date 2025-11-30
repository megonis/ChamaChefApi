import { Router, RequestHandler } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { generateToken } from '../lib/jwt';

const router = Router();

const parseBRDate = (dateStr: string): Date | null => {
  const [day, month, year] = dateStr.split('/');
  if (!day || !month || !year) return null;
  const isoDateStr = `${year}-${month}-${day}`;
  const date = new Date(isoDateStr);
  return isNaN(date.getTime()) ? null : date;
};

const completeRegisterHandler: RequestHandler = async (req, res) => {
  const {
    name,
    email,
    phone,
    birthDate,
    city,
    password,
    userType,
    role,
    interest,
    establishmentName // opcional
  } = req.body;

  // Validação básica
  if (!name || !email || !phone || !birthDate || !password || !userType || !role || !interest) {
    res.status(400).json({ 
      success: false,
      message: 'Preencha todos os campos obrigatórios.' 
    });
    return;
  }

  // Validar userType canônico
  const validUserTypes = ['chef', 'contratante', 'estabelecimento'];
  if (!validUserTypes.includes(userType)) {
    res.status(400).json({ 
      success: false,
      message: 'Tipo de usuário inválido. Use: chef, contratante ou estabelecimento.' 
    });
    return;
  }

  // Validar establishmentName para estabelecimento
  if (userType === 'estabelecimento' && !establishmentName) {
    res.status(400).json({ 
      success: false,
      message: 'Nome do estabelecimento é obrigatório para tipo "estabelecimento".' 
    });
    return;
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    res.status(409).json({ 
      success: false,
      message: 'E-mail já cadastrado.' 
    });
    return;
  }

  const parsedBirthDate = birthDate.includes('/') ? parseBRDate(birthDate) : new Date(birthDate);
  if (!parsedBirthDate) {
    res.status(400).json({ 
      success: false,
      message: 'Data de nascimento inválida.' 
    });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      birthDate: parsedBirthDate,
      city: city ?? '',
      password: hashedPassword,
      userType,
      role,
      interest,
      establishmentName: establishmentName ?? null,
    }
  });

  // Gerar token JWT
  const token = generateToken({
    userId: user.id,
    email: user.email,
    userType: user.userType
  });

  res.status(201).json({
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
      createdAt: user.createdAt
    },
    token
  });
  return;
};

router.post('/register/complete', completeRegisterHandler);

export default router;

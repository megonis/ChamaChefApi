import { Router, RequestHandler } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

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
    isFirstJob,
    isFromRS,
    establishmentName
  } = req.body;

  // Validação básica
  if (!name || !email || !phone || !birthDate || !password || !userType || !role || !interest) {
    res.status(400).json({ error: 'Preencha todos os campos obrigatórios.' });
    return;
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    res.status(400).json({ error: 'E-mail já cadastrado.' });
    return;
  }

  const parsedBirthDate = birthDate.includes('/') ? parseBRDate(birthDate) : new Date(birthDate);
  if (!parsedBirthDate) {
    res.status(400).json({ error: 'Data de nascimento inválida.' });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      birthDate: parsedBirthDate,
      city: city ?? '', // pode ajustar como preferir
      password: hashedPassword,
      userType,
      role,
      interest,
      isFirstJob: Boolean(isFirstJob),
      isFromRS: Boolean(isFromRS),
      establishmentName: establishmentName ?? null,
    }
  });

  res.status(201).json({
    id: user.id,
    name: user.name,
    email: user.email,
    userType: user.userType,
  });
  return;
};

router.post('/register/complete', completeRegisterHandler);

export default router;

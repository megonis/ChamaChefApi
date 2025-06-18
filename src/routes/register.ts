import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

const router = Router();

// Converte data no formato dd/mm/yyyy para objeto Date
const parseBRDate = (dateStr: string): Date | null => {
  const [day, month, year] = dateStr.split('/');
  if (!day || !month || !year) return null;
  const isoDateStr = `${year}-${month}-${day}`;
  const date = new Date(isoDateStr);
  return isNaN(date.getTime()) ? null : date;
};

const registerHandler = async (req: Request, res: Response) => {
  const {
    name,
    email,
    phone,
    birthDate,
    city,
    password,
    userType,
  } = req.body;

  // Verifica campos obrigatórios
  if (!name || !email || !phone || !birthDate || !city || !password || !userType) {
    return res.status(400).json({ error: 'Preencha todos os campos obrigatórios.' });
  }

  // Verifica se já existe usuário com o mesmo e-mail
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return res.status(400).json({ error: 'E-mail já cadastrado.' });
  }

  // Valida e converte a data de nascimento
  const parsedBirthDate = birthDate.includes('/') ? parseBRDate(birthDate) : new Date(birthDate);
  if (!parsedBirthDate) {
    return res.status(400).json({ error: 'Data de nascimento inválida.' });
  }

  // Criptografa a senha
  const hashedPassword = await bcrypt.hash(password, 10);

  // Cria o usuário
  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      birthDate: parsedBirthDate,
      city,
      password: hashedPassword,
      userType,
      role: req.body.role ?? 'user', // default or from request
      interest: req.body.interest ?? '', // default or from request
    },
  });

  return res.status(201).json({
    id: user.id,
    name: user.name,
    email: user.email,
    userType: user.userType,
  });
};

router.post('/register', (req: Request, res: Response) => {
  registerHandler(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });
});

export default router;

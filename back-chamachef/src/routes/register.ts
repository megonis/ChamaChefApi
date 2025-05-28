import { Router, RequestHandler } from 'express';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

const router = Router();

// Função para converter data BR (dd/mm/yyyy) para Date
const parseBRDate = (dateStr: string): Date | null => {
  const [day, month, year] = dateStr.split('/');
  if (!day || !month || !year) return null;
  const isoDateStr = `${year}-${month}-${day}`;
  const date = new Date(isoDateStr);
  return isNaN(date.getTime()) ? null : date;
};

const registerHandler: RequestHandler = async (req, res) => {
  const { 
    name,
    email,
    phone,        
    birthDate,
    password,
    role,
    interest,
    isFirstJob,
    isFromRS,
  } = req.body;

  // Verifica campos obrigatórios
  if (!name || !email || !phone || !birthDate || !password || !role || !interest) {
    res.status(400).json({ error: 'Preencha todos os campos' });
    return;
  }

  // Verifica se o usuário já existe
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    res.status(400).json({ error: 'Usuário já cadastrado' });
    return;
  }

  // Converte a data de nascimento
  const parsedBirthDate = birthDate.includes('/') ? parseBRDate(birthDate) : new Date(birthDate);
  if (!parsedBirthDate) {
    res.status(400).json({ error: 'Data de nascimento inválida' });
    return;
  }

  // Criptografa a senha
  const hashed = await bcrypt.hash(password, 10);

  // Cria o usuário no banco
  const user = await prisma.user.create({
    data: { 
      name,
      email,
      phone,
      birthDate: parsedBirthDate,
      password: hashed,
      role,
      interest,
      userType: role, 
      isFirstJob: Boolean(isFirstJob),
      isFromRS: Boolean(isFromRS),
    },
  });

  // Retorno de sucesso
  res.status(201).json({ id: user.id, name: user.name, email: user.email });
};

router.post('/register', registerHandler);

export default router;

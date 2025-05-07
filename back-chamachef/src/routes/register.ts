import { Router, RequestHandler } from 'express';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

const router = Router();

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
  isFromRS, } = req.body;

  if (!name || !email || !phone || !birthDate || !password || !role || !interest) {
    res.status(400).json({ error: 'Preencha todos os campos' });
    return;
  }

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    res.status(400).json({ error: 'Usuário já cadastrado' });
    return;
  }

  const hashed = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { name,
        email,
        phone,
        birthDate: new Date(birthDate),
        password: hashed,
        role,
        interest,
        isFirstJob: Boolean(isFirstJob),
        isFromRS: Boolean(isFromRS), },
  });

  res.status(201).json({ id: user.id, name: user.name, email: user.email });
};

router.post('/register', registerHandler);

export default router;
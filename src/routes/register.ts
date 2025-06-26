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

const allowedFields = [
  'name',
  'email',
  'password',
  'birthDate',
  'phone',
  'city',
  'userType',
  'role',
  'interest',
];

const registerHandler = async (req: Request, res: Response) => {
  // Log para debug de requisições vindas do app
  console.log('Requisição recebida em /register:', req.body);
  // Extrai e valida apenas os campos permitidos, na ordem correta
  const {
    name,
    email,
    password,
    birthDate,
    phone,
    city,
    userType,
    role,
    interest,
  } = req.body;

  // Verifica se há campos extras
  const extraFields = Object.keys(req.body).filter(
    (key) => !allowedFields.includes(key)
  );
  if (extraFields.length > 0) {
    return res.status(400).json({
      error: `Campos não permitidos: ${extraFields.join(', ')}`,
      received: req.body
    });
  }

  // Verifica campos obrigatórios
  if (!name || !email || !password || !birthDate || !phone || !city || !userType || !role || !interest) {
    return res.status(400).json({ error: 'Preencha todos os campos obrigatórios.', received: req.body });
  }

  // Verifica se já existe usuário com o mesmo e-mail
  console.log('Verificando usuário existente...');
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
  console.log('Criptografando senha...');
  const hashedPassword = await bcrypt.hash(password, 10);

  // Cria o usuário
  console.log('Criando usuário...');
  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone,
      birthDate: parsedBirthDate,
      city,
      password: hashedPassword,
      userType,
      role,
      interest,
    },
  });

  console.log('Usuário criado:', user.id);

  return res.status(201).json({
    id: user.id,
    name: user.name,
    email: user.email,
    userType: user.userType,
    role: user.role,
    interest: user.interest,
  });
};

router.post('/register', (req: Request, res: Response) => {
  registerHandler(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });
});

export default router;

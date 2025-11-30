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
  'establishmentName',
];

const registerHandler = async (req: Request, res: Response) => {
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
    establishmentName,
  } = req.body;

  // Verifica se há campos extras
  const extraFields = Object.keys(req.body).filter(
    (key) => !allowedFields.includes(key)
  );
  if (extraFields.length > 0) {
    return res.status(400).json({
      error: `Campos não permitidos: ${extraFields.join(', ')}`,
    });
  }

  // Verifica campos obrigatórios
  if (!name || !email || !password || !birthDate || !phone || !city || !userType) {
    return res.status(400).json({ error: 'Preencha todos os campos obrigatórios.', received: req.body });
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

  const resolvedRole =
    typeof role === 'string' && role.trim().length > 0 ? role : 'UNSPECIFIED';
  const resolvedInterest =
    typeof interest === 'string' && interest.trim().length > 0
      ? interest
      : 'UNSPECIFIED';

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
      role: resolvedRole,
      interest: resolvedInterest,
      establishmentName: establishmentName ?? null,
    },
  });

  return res.status(201).json({
    id: user.id,
    name: user.name,
    email: user.email,
    userType: user.userType,
    establishmentName: user.establishmentName,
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

// POST /api/register/complete - Endpoint para registro completo com validação de email duplicado
router.post('/register/complete', async (req: Request, res: Response) => {
  try {
    // Extrai e valida apenas os campos permitidos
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
    establishmentName,
  } = req.body;

    // 1. VALIDAR CAMPOS OBRIGATÓRIOS
    const missingFields = [];
    if (!name) missingFields.push('name');
    if (!email) missingFields.push('email');
    if (!password) missingFields.push('password');
    if (!birthDate) missingFields.push('birthDate');
    if (!phone) missingFields.push('phone');
    if (!city) missingFields.push('city');
    if (!userType) missingFields.push('userType');
    if (missingFields.length > 0) {
      return res.status(400).json({ 
        success: false,
        error: `Preencha todos os campos obrigatórios: ${missingFields.join(', ')}`,
        missingFields 
      });
    }

    // 2. VALIDAÇÃO DE EMAIL DUPLICADO (STATUS 409 - CONFLICT)
    const existingUser = await prisma.user.findUnique({ 
      where: { email },
      select: { id: true, email: true }
    });
    
    if (existingUser) {
      return res.status(409).json({ 
        success: false,
        error: 'Email já cadastrado',
        details: 'Este email já está sendo usado por outro usuário. Por favor, use um email diferente.'
      });
    }

    // 3. VALIDAR E CONVERTER DATA DE NASCIMENTO
    const parsedBirthDate = birthDate.includes('/') ? parseBRDate(birthDate) : new Date(birthDate);
    if (!parsedBirthDate || isNaN(parsedBirthDate.getTime())) {
      return res.status(400).json({ 
        success: false,
        error: 'Data de nascimento inválida. Use o formato dd/mm/yyyy.' 
      });
    }

    // 4. CRIPTOGRAFAR SENHA
    const hashedPassword = await bcrypt.hash(password, 10);

    const resolvedRole =
      typeof role === 'string' && role.trim().length > 0 ? role : 'UNSPECIFIED';
    const resolvedInterest =
      typeof interest === 'string' && interest.trim().length > 0
        ? interest
        : 'UNSPECIFIED';

    if (
      typeof userType === 'string' &&
      userType.toLowerCase() === 'estabelecimento' &&
      (!establishmentName || String(establishmentName).trim().length === 0)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Nome do estabelecimento é obrigatório para tipo estabelecimento.',
      });
    }

    // 5. CRIAR USUÁRIO NO BANCO
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        birthDate: parsedBirthDate,
        city,
        password: hashedPassword,
        userType,
        role: resolvedRole,
        interest: resolvedInterest,
        establishmentName: establishmentName ?? null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        userType: true,
        establishmentName: true,
        role: true,
        interest: true,
        createdAt: true,
      }
    });

    // 6. RETORNAR SUCESSO
    return res.status(201).json({
      success: true,
      message: 'Usuário cadastrado com sucesso!',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        userType: user.userType,
        establishmentName: user.establishmentName,
        role: user.role,
        interest: user.interest,
        createdAt: user.createdAt,
      }
    });
    
  } catch (error) {
    console.error('[REGISTER COMPLETE] Erro interno:', error);
    return res.status(500).json({ 
      success: false,
      error: 'Erro interno do servidor',
      details: 'Ocorreu um erro inesperado. Tente novamente mais tarde.'
    });
  }
});

export default router;

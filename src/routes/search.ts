import { Router, Request, Response } from 'express'; // importa utilidades do Express para criar rotas tipadas
import { prisma } from '../lib/prisma'; // cliente Prisma que fala com o PostgreSQL

const router = Router(); // instancia um roteador isolado para este módulo

router.get('/users/search', async (req: Request, res: Response) => { // registra a rota GET /api/users/search
  try {
    const query = (req.query.q as string)?.trim() ?? ''; // termo obrigatório, removendo espaços extras
    const userType = (req.query.userType as string)?.trim(); // filtro opcional de tipo de usuário
    const limitParam = Number(req.query.limit ?? 20); // converte limit enviado pelo cliente (default 20)
    const limit = Number.isNaN(limitParam) // garante que limit seja número válido e controlado
      ? 20
      : Math.min(Math.max(limitParam, 1), 50);

    if (!query) { // impede buscas vazias que retornariam "tudo"
      return res
        .status(400)
        .json({ error: 'Informe o parametro q com o termo buscado.' });
    }

    const users = await prisma.user.findMany({ // consulta os usuários no banco
      where: {
        name: { contains: query, mode: 'insensitive' }, // busca parcial sem diferenciar maiúsculas/minúsculas
        ...(userType ? { userType } : {}), // aplica filtro por userType apenas se fornecido
      },
      orderBy: { name: 'asc' }, // resultados ordenados alfabeticamente
      take: limit, // limita quantidade para proteger recursos
      select: { // expõe apenas campos necessários ao front
        id: true,
        name: true,
        city: true,
        profilePicture: true,
        userType: true,
        interest: true,
      },
    });

    return res.status(200).json({ results: users, count: users.length }); // responde com lista e contagem
  } catch (error) {
    console.error('Erro ao buscar usuarios:', error); // loga erro para observabilidade
    return res.status(500).json({ error: 'Erro ao buscar usuarios.' }); // resposta genérica ao cliente
  }
});

export default router; // disponibiliza o router para ser usado em src/index.ts

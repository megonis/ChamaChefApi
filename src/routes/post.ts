import { Router } from 'express';
import { prisma } from '../lib/prisma';
import multer from 'multer';
import path from 'path';

const router = Router();

// Configuração do multer para salvar arquivos localmente
const upload = multer({ dest: path.join(__dirname, '../../uploads/') });

// Rota para criar nova publicação
router.post('/posts', upload.single('image'), async (req, res) => {
  const { caption, tags, userId } = req.body;
  let imageUrl: string | null = null;

  // Processar imagem (se houver)
  if (req.file) {
    imageUrl = `/uploads/${req.file.filename}`;
  }

  // Validar e converter as tags
  let parsedTags: string[] = [];
  try {
    parsedTags = tags ? JSON.parse(tags) : [];
    if (!Array.isArray(parsedTags)) throw new Error(); // Garante que seja array
  } catch (err) {
    console.error('Erro ao fazer parse das tags:', err);
    return res.status(400).json({ error: 'Formato de tags inválido. Envie como array JSON.' });
  }

  try {
    const post = await prisma.post.create({
      data: {
        caption,
        imageUrl,
        userId,
        tags: parsedTags,
      },
    });

    return res.status(201).json(post);
  } catch (err) {
    console.error('Erro ao criar publicação:', err);
    return res.status(500).json({ error: 'Erro ao criar publicação.' });
  }
});

// Rota para buscar publicações
router.get('/posts', async (req, res) => {
  try {
    const posts = await prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            name: true,
            // Exemplo: photoUrl: true
          },
        },
      },
    });

    res.status(200).json(posts);
  } catch (err) {
    console.error('Erro ao buscar publicações:', err);
    res.status(500).json({ error: 'Erro ao buscar publicações' });
  }
});

export default router;

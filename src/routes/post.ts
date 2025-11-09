import { Router } from 'express';
import { prisma } from '../lib/prisma';
import multer from 'multer';
import { Storage } from '@google-cloud/storage';
import path from 'path';

const router = Router();

/**
 * =========================
 *  Upload (Google Storage)
 * =========================
 */
const storage = new Storage();
const bucketName = 'run-sources-chamachef-southamerica-east1'; // TODO: ajuste se necessário
const bucket = storage.bucket(bucketName);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

/**
 * =========================
 *  POSTS
 * =========================
 */

// Criar publicação
router.post('/posts', upload.single('image'), async (req, res) => {
  try {
    const { caption, tags, userId } = req.body;

    // Validar/parse das tags
    let parsedTags: string[] = [];
    try {
      parsedTags = tags ? JSON.parse(tags) : [];
      if (!Array.isArray(parsedTags)) {
        return res.status(400).json({ error: 'Formato de tags inválido. Envie como array JSON.' });
      }
    } catch (err) {
      console.error('Erro ao fazer parse das tags:', err);
      return res.status(400).json({ error: 'Formato de tags inválido. Envie como array JSON.' });
    }

    let imageUrl: string | null = null;

    const createPost = async (imageUrl: string | null) => {
      try {
        const post = await prisma.post.create({
          data: { caption, imageUrl, userId, tags: parsedTags },
        });
        return res.status(201).json(post);
      } catch (err: any) {
        console.error('Erro ao criar publicação:', err?.message ?? err);
        if (err?.code === 'P2003') {
          return res.status(400).json({ error: 'userId inválido. O usuário não existe.' });
        }
        return res.status(500).json({ error: 'Erro ao criar publicação.' });
      }
    };

    // Com imagem
    if (req.file) {
      const originalName = req.file.originalname;
      const extension = path.extname(originalName);
      const newFileName = `${userId}-${Date.now()}${extension}`;

      const blob = bucket.file(newFileName);
      const blobStream = blob.createWriteStream({ resumable: false });

      blobStream.on('error', (err) => {
        console.error('Erro no upload para o GCS:', err);
        return res.status(500).json({ error: 'Erro ao fazer upload da imagem.' });
      });

      blobStream.on('finish', () => {
        imageUrl = `https://storage.googleapis.com/${bucket.name}/${blob.name}`;
        createPost(imageUrl);
      });

      blobStream.end(req.file.buffer);
    } else {
      // Sem imagem
      createPost(null);
    }
  } catch (error) {
    console.error('Erro inesperado na rota /posts:', error);
    res.status(500).json({ error: 'Ocorreu um erro inesperado.' });
  }
});

// Listar publicações (mais recentes primeiro)
router.get('/posts', async (_req, res) => {
  try {
    const posts = await prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { name: true, profilePicture: true } },
      },
    });

    res.status(200).json(posts);
  } catch (err) {
    console.error('Erro ao buscar publicações:', err);
    res.status(500).json({ error: 'Erro ao buscar publicações' });
  }
});

/**
 * =========================
 *  ENGAGEMENT (likes/flames/comments)
 * =========================
 */

// Estado agregado do post + se o usuário curtiu/tem flame
// GET /api/posts/:postId/engagement?userId=...
router.get('/posts/:postId/engagement', async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = String(req.query.userId ?? '');

    // contadores em paralelo
    const [likes, flames, comments] = await Promise.all([
      prisma.like.count({ where: { postId } }),
      prisma.flame.count({ where: { postId } }),
      prisma.comment.count({ where: { postId } }),
    ]);

    // estado do usuário (se fornecido)
    let liked = false;
    let flamed = false;

    if (userId) {
      const [likeRow, flameRow] = await Promise.all([
        prisma.like.findUnique({ where: { userId_postId: { userId, postId } } }),
        prisma.flame.findUnique({ where: { userId_postId: { userId, postId } } }),
      ]);
      liked = !!likeRow;
      flamed = !!flameRow;
    }

    res.json({ success: true, likes, flames, comments, liked, flamed });
  } catch (err) {
    console.error('Erro em GET /posts/:postId/engagement:', err);
    res.status(500).json({ success: false, error: 'Erro ao carregar engajamento' });
  }
});

// Toggle like
// POST /api/posts/:postId/like  body: { userId }
router.post('/posts/:postId/like', async (req, res) => {
  try {
    const { postId } = req.params;
    const { userId } = req.body as { userId: string };
    if (!userId) return res.status(400).json({ success: false, error: 'userId é obrigatório' });

    const key = { userId_postId: { userId, postId } };
    const exists = await prisma.like.findUnique({ where: key });

    if (exists) {
      await prisma.like.delete({ where: key });
    } else {
      await prisma.like.create({ data: { userId, postId } });
    }

    // retornar contadores atualizados + estado atual
    const [likes, flames] = await Promise.all([
      prisma.like.count({ where: { postId } }),
      prisma.flame.count({ where: { postId } }),
    ]);

    res.json({ success: true, likes, flames, liked: !exists });
  } catch (err: any) {
    if (err?.code === 'P2003') {
      return res.status(400).json({ success: false, error: 'userId ou postId inválido' });
    }
    console.error('Erro em POST /posts/:postId/like:', err);
    res.status(500).json({ success: false, error: 'Erro ao processar like' });
  }
});

// Toggle flame
// POST /api/posts/:postId/flame  body: { userId }
router.post('/posts/:postId/flame', async (req, res) => {
  try {
    const { postId } = req.params;
    const { userId } = req.body as { userId: string };
    if (!userId) return res.status(400).json({ success: false, error: 'userId é obrigatório' });

    const key = { userId_postId: { userId, postId } };
    const exists = await prisma.flame.findUnique({ where: key });

    if (exists) {
      await prisma.flame.delete({ where: key });
    } else {
      await prisma.flame.create({ data: { userId, postId } });
    }

    const [likes, flames] = await Promise.all([
      prisma.like.count({ where: { postId } }),
      prisma.flame.count({ where: { postId } }),
    ]);

    res.json({ success: true, likes, flames, flamed: !exists });
  } catch (err: any) {
    if (err?.code === 'P2003') {
      return res.status(400).json({ success: false, error: 'userId ou postId inválido' });
    }
    console.error('Erro em POST /posts/:postId/flame:', err);
    res.status(500).json({ success: false, error: 'Erro ao processar flame' });
  }
});

// Listar comentários do post
// GET /api/posts/:postId/comments
router.get('/posts/:postId/comments', async (req, res) => {
  try {
    const { postId } = req.params;
    const comments = await prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { name: true, profilePicture: true } },
      },
    });

    // front espera { user: { name }, content }
    const normalized = comments.map(c => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt,
      user: {
        name: c.user?.name ?? 'Usuário',
        profilePicture: c.user?.profilePicture ?? null,
      },
    }));

    res.json(normalized);
  } catch (err) {
    console.error('Erro em GET /posts/:postId/comments:', err);
    res.status(500).json({ error: 'Erro ao buscar comentários' });
  }
});

// Criar comentário no post
// POST /api/posts/:postId/comments   body: { userId, content }
router.post('/posts/:postId/comments', async (req, res) => {
  try {
    const { postId } = req.params;
    const { userId, content } = req.body as { userId: string; content: string };

    if (!userId) return res.status(400).json({ success: false, error: 'userId é obrigatório' });
    if (!content?.trim()) return res.status(400).json({ success: false, error: 'content é obrigatório' });

    const comment = await prisma.comment.create({
      data: { postId, userId, content: content.trim() },
      include: { user: { select: { name: true, profilePicture: true } } },
    });

    const count = await prisma.comment.count({ where: { postId } });

    res.status(201).json({
      success: true,
      comment: {
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        user: {
          name: comment.user?.name ?? 'Usuário',
          profilePicture: comment.user?.profilePicture ?? null,
        },
      },
      comments: count,
    });
  } catch (err: any) {
    if (err?.code === 'P2003') {
      return res.status(400).json({ success: false, error: 'userId ou postId inválido' });
    }
    console.error('Erro em POST /posts/:postId/comments:', err);
    res.status(500).json({ success: false, error: 'Erro ao criar comentário' });
  }
});


export default router;

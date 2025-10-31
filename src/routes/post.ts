import { Router } from 'express';
import { prisma } from '../lib/prisma';
import multer from 'multer';
import { Storage } from '@google-cloud/storage';
import path from 'path';

const router = Router();

// Initialize Google Cloud Storage
// Make sure you have set up Google Cloud authentication correctly
// (e.g., by setting the GOOGLE_APPLICATION_CREDENTIALS environment variable)
const storage = new Storage();
const bucketName = 'run-sources-chamachef-southamerica-east1'; // <-- TODO: Replace with your bucket name
const bucket = storage.bucket(bucketName);

// Configure multer for in-memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Rota para criar nova publicação
router.post('/posts', upload.single('image'), async (req, res) => {
  try {
    const { caption, tags, userId } = req.body;

    // Validar e converter as tags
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

    console.log('Request body:', req.body);
    console.log('Received userId:', userId);

    let imageUrl: string | null = null;

    const createPost = async (imageUrl: string | null) => {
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
        if (err instanceof Error) {
          console.error('Erro ao criar publicação:', err.message);
          if ('code' in err && err.code === 'P2003') {
            return res.status(400).json({ error: 'userId inválido. O usuário não existe.' });
          }
        }
        console.error('Erro ao criar publicação (objeto):', err);
        return res.status(500).json({ error: 'Erro ao criar publicação.' });
      }
    };

    // Processar imagem (se houver)
    if (req.file) {
      const originalName = req.file.originalname;
      const extension = path.extname(originalName);
      const newFileName = `${userId}-${Date.now()}${extension}`;

      const blob = bucket.file(newFileName);
      const blobStream = blob.createWriteStream({
              resumable: false,      });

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
      // If no image, create post directly
      createPost(null);
    }
  } catch (error) {
    console.error('Erro inesperado na rota /posts:', error);
    res.status(500).json({ error: 'Ocorreu um erro inesperado.' });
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

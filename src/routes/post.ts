import express from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma';

const router = express.Router();

// configura onde as imagens vão ser salvas (pasta local ou S3, etc)
const upload = multer({ dest: 'uploads/' });

router.post('/posts', upload.single('image'), async (req, res) => {
  const { content, tags, userId } = req.body;
  const imageUrl = req.file?.filename || null;

  try {
    const post = await prisma.post.create({
  data: {
    content,
  imageUrl,
  tags: tags ? JSON.parse(tags) : [],
  user: {
    connect: { id: userId },
    },
  },
});

    res.status(201).json(post);
  } catch (error) {
  console.error("Erro ao criar post:", error);
  res.status(500).json({ error: 'Erro ao criar post', details: error });
}

});

export default router;

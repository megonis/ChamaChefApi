import { Router } from 'express';

import { prisma } from '../lib/prisma';

import multer from 'multer';

import { Storage } from '@google-cloud/storage';

import path from 'path';
import {
  INTEREST_TAGS,
  ROLE_TAGS,
  normalizeTagInput,
  isInterestTag,
  isRoleTag,
  InterestTag,
  RoleTag,
} from '../constants/tagOptions';
import { resolvePostContext, resolvePostInterest, resolvePostRole } from '../lib/postContext';


const router = Router();



/**

 * =========================

 *  Upload (Google Storage)

 * =========================

 */

const storage = new Storage();

const bucketName = 'run-sources-chamachef-southamerica-east1'; // TODO: ajuste se necessÃ¡rio

const bucket = storage.bucket(bucketName);



const upload = multer({

  storage: multer.memoryStorage(),

  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB

});



const PUBLISHER_USER_TYPES = ['ESTABELECIMENTO', 'CONTRATANTE'];



const isPublisherProfile = (userType?: string | null) => {
  const normalized = normalizeTagInput(userType);
  return normalized ? PUBLISHER_USER_TYPES.includes(normalized) : false;
};


const sanitizeBaseTags = (maybeTags: string[]) =>

  maybeTags.filter((tag) => typeof tag === 'string' && tag.trim().length > 0);



const applyRoleInterestTags = (
  baseTags: string[],
  role?: RoleTag,
  interest?: InterestTag
) => {
  const filtered = baseTags.filter(

    (tag) => !tag.startsWith('ROLE:') && !tag.startsWith('INTEREST:')

  );



  if (role) filtered.push(`ROLE:${role}`);

  if (interest) filtered.push(`INTEREST:${interest}`);



  return filtered;

};



/**

 * =========================

 *  POSTS

 * =========================

 */



// Criar publicação

router.post('/posts', upload.single('image'), async (req, res) => {

  try {

    const { caption, tags, userId, roleTag, interestTag } = req.body;



    if (!userId) {

      return res.status(400).json({ error: 'userId é obrigatório.' });

    }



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



    const normalizedRole = normalizeTagInput(roleTag);
    const roleValue = isRoleTag(normalizedRole) ? normalizedRole : undefined;
    if (normalizedRole && !roleValue) {
      return res.status(400).json({
        error: `Role inválido. Use um dos valores: ${ROLE_TAGS.join(', ')}`,
      });
    }

    const normalizedInterest = normalizeTagInput(interestTag);
    const interestValue = isInterestTag(normalizedInterest) ? normalizedInterest : undefined;
    if (normalizedInterest && !interestValue) {
      return res.status(400).json({
        error: `Interest inválido. Use um dos valores: ${INTEREST_TAGS.join(', ')}`,
      });
    }


    const publisher = await prisma.user.findUnique({

      where: { id: userId },

      select: { userType: true },

    });



    if (!publisher) {

      return res.status(404).json({ error: 'Usuário não encontrado.' });

    }



    const wantsSpecialTags = Boolean(roleValue || interestValue);
    if (wantsSpecialTags && !isPublisherProfile(publisher.userType)) {
      return res.status(403).json({
        error: 'Somente Estabelecimentos ou Contratantes podem adicionar essas tags.',
      });
    }

    const cleanedBaseTags = sanitizeBaseTags(parsedTags);
    const composedTags = applyRoleInterestTags(
      cleanedBaseTags,
      wantsSpecialTags ? roleValue : undefined,
      wantsSpecialTags ? interestValue : undefined,
    );

    const createPost = async (imageUrl: string | null) => {
      try {
        const post = await prisma.post.create({
          data: {
            caption,
            imageUrl,
            userId,
            tags: composedTags,
          },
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

        const imageUrl = `https://storage.googleapis.com/${bucket.name}/${blob.name}`;

        createPost(imageUrl);

      });



      blobStream.end(req.file.buffer);

    } else {

      createPost(null);

    }

  } catch (error) {

    console.error('Erro inesperado na rota /posts:', error);

    res.status(500).json({ error: 'Ocorreu um erro inesperado.' });

  }

});

// Listar publicaÃ§Ãµes (mais recentes primeiro)

router.get('/posts', async (_req, res) => {

  try {

    const posts = await prisma.post.findMany({

      orderBy: { createdAt: 'desc' },

      include: {

        user: {
          select: {
            name: true,
            establishmentName: true,
            profilePicture: true,
            role: true,
            interest: true,
          },
        },

      },

    });



    const normalizedPosts = posts.map((post) => {
      const { role, interest } = resolvePostContext(post);
      return { ...post, role, interest };
    });

    res.status(200).json(normalizedPosts);

  } catch (err) {

    console.error('Erro ao buscar publicaÃ§Ãµes:', err);

    res.status(500).json({ error: 'Erro ao buscar publicaÃ§Ãµes' });

  }

});

router.get('/posts/:postId', async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        caption: true,
        imageUrl: true,
        createdAt: true,
        tags: true,
        user: {
          select: {
            id: true,
            name: true,
            establishmentName: true,
            profilePicture: true,
            role: true,
            interest: true,
          },
        },
      },
    });

    if (!post) {
      res.status(404).json({ success: false, message: 'Publicação não encontrada.' });
      return;
    }

    const postRole = resolvePostRole(post) ?? post.user.role ?? null;
    const postInterest = resolvePostInterest(post) ?? post.user.interest ?? null;

    res.status(200).json({
      success: true,
      post: {
        id: post.id,
        caption: post.caption,
        imageUrl: post.imageUrl,
        createdAt: post.createdAt,
        role: postRole,
        interest: postInterest,
        user: post.user,
      },
    });
  } catch (error) {
    console.error('Erro ao buscar publicação:', error);
    res.status(500).json({
      success: false,
      message: 'Erro interno ao buscar publicação.',
    });
  }
});



router.post('/posts/:postId/tags', async (req, res) => {

  try {

    const { postId } = req.params;

    const { userId, roleTag, interestTag } = req.body as {

      userId?: string;

      roleTag?: string;

      interestTag?: string;

    };



    if (!userId) {

      return res.status(400).json({ message: 'userId é obrigatório.' });

    }



    const normalizedRole = normalizeTagInput(roleTag);
    const normalizedInterest = normalizeTagInput(interestTag);
    const roleValue = isRoleTag(normalizedRole) ? normalizedRole : undefined;
    const interestValue = isInterestTag(normalizedInterest) ? normalizedInterest : undefined;

    if (normalizedRole && !roleValue) {
      return res.status(400).json({
        message: `Role inválido. Use um dos valores: ${ROLE_TAGS.join(', ')}`,
      });
    }

    if (normalizedInterest && !interestValue) {
      return res.status(400).json({
        message: `Interest inválido. Use um dos valores: ${INTEREST_TAGS.join(', ')}`,
      });
    }

    if (!roleValue && !interestValue) {
      return res.status(400).json({
        message: 'Informe ao menos uma tag de role ou interest.',
      });
    }


    const user = await prisma.user.findUnique({

      where: { id: userId },

      select: { userType: true },

    });



    if (!user) {

      return res.status(404).json({ message: 'Usuário não encontrado.' });

    }



    if (!isPublisherProfile(user.userType)) {

      return res.status(403).json({

        message: 'Somente Estabelecimentos ou Contratantes podem adicionar estas tags à publicação.',

      });

    }



    const post = await prisma.post.findUnique({

      where: { id: postId },

      select: { userId: true, tags: true },

    });



    if (!post) {

      return res.status(404).json({ message: 'Publicação não encontrada.' });

    }



    if (post.userId !== userId) {

      return res.status(403).json({

        message: 'Você não tem permissão para editar esta publicação.',

      });

    }



    const existingTags = Array.isArray(post.tags) ? sanitizeBaseTags(post.tags) : [];
    const nextTags = applyRoleInterestTags(existingTags, roleValue, interestValue);


    const updatedPost = await prisma.post.update({
      where: { id: postId },
      data: {
        tags: nextTags,
      },
      include: {
        user: {
          select: {
            name: true,
            establishmentName: true,
            profilePicture: true,
            role: true,
            interest: true,
          },
        },
      },
    });

    const negotiationsToUpdate = await prisma.negotiation.findMany({
      where: { postId },
      select: { id: true },
    });

    if (negotiationsToUpdate.length > 0) {
      const negotiationIds = negotiationsToUpdate.map((negotiation) => negotiation.id);

      await prisma.negotiation.updateMany({
        where: { id: { in: negotiationIds } },
        data: {
          role: roleValue ?? null,
          interest: interestValue ?? null,
        },
      });

      await prisma.conversation.updateMany({
        where: { negotiationId: { in: negotiationIds } },
        data: {
          contextRole: roleValue ?? null,
          contextInterest: interestValue ?? null,
        },
      });
    }



    return res.status(200).json({

      message: 'Tags adicionadas à publicação.',

      post: updatedPost,

    });

  } catch (error) {

    console.error('Erro ao adicionar tags à publicação:', error);

    return res.status(500).json({

      message: 'Erro ao adicionar tags à publicação.',

      error: (error as Error).message,

    });

  }

});



/**

 * =========================

 *  ENGAGEMENT (likes/flames/comments)

 * =========================

 */



// Estado agregado do post + se o usuÃ¡rio curtiu/tem flame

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



    // estado do usuÃ¡rio (se fornecido)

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

    if (!userId) return res.status(400).json({ success: false, error: 'userId Ã© obrigatÃ³rio' });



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

      return res.status(400).json({ success: false, error: 'userId ou postId invÃ¡lido' });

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

    if (!userId) return res.status(400).json({ success: false, error: 'userId � obrigat�rio' });

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, userId: true, caption: true, tags: true },
    });

    if (!post) {
      return res.status(404).json({ success: false, error: 'Post n�o encontrado' });
    }

    const key = { userId_postId: { userId, postId } };

    const exists = await prisma.flame.findUnique({ where: key });

    if (exists) {

      await prisma.flame.delete({ where: key });

      await prisma.negotiation.updateMany({
        where: { chefId: userId, postId },
        data: { status: 'CANCELLED' },
      });

    } else {

      await prisma.flame.create({ data: { userId, postId } });

      const roleTag = resolvePostRole(post);
      const interestTag = resolvePostInterest(post);

      await prisma.negotiation.upsert({
        where: { chefId_postId: { chefId: userId, postId } },
        update: {
          publisherId: post.userId,
          role: roleTag ?? undefined,
          interest: interestTag ?? undefined,
          postCaption: post.caption,
          status: 'PENDING',
        },
        create: {
          postId,
          chefId: userId,
          publisherId: post.userId,
          role: roleTag ?? undefined,
          interest: interestTag ?? undefined,
          postCaption: post.caption,
        },
      });

    }

    const [likes, flames] = await Promise.all([
      prisma.like.count({ where: { postId } }),
      prisma.flame.count({ where: { postId } }),
    ]);

    res.json({ success: true, likes, flames, flamed: !exists });

  } catch (err: any) {

    if (err?.code === 'P2003') {

      return res.status(400).json({ success: false, error: 'userId ou postId inv�lido' });

    }

    console.error('Erro em POST /posts/:postId/flame:', err);

    res.status(500).json({ success: false, error: 'Erro ao processar flame' });

  }

});// Listar comentÃ¡rios do post

// GET /api/posts/:postId/comments

router.get('/posts/:postId/comments', async (req, res) => {

  try {

    const { postId } = req.params;

    const comments = await prisma.comment.findMany({

      where: { postId },

      orderBy: { createdAt: 'desc' },

      include: {

        user: {
          select: {
            name: true,
            establishmentName: true,
            profilePicture: true,
            role: true,
            interest: true,
          },
        },

      },

    });



    // front espera { user: { name }, content }

    const normalized = comments.map((c) => ({
      id: c.id,
      content: c.content,
      createdAt: c.createdAt,
      user: {
        name: c.user?.name ?? 'Usuário',
        establishmentName: c.user?.establishmentName ?? null,
        profilePicture: c.user?.profilePicture ?? null,
        role: c.user?.role ?? null,
        interest: c.user?.interest ?? null,
      },
    }));

    res.json(normalized);

  } catch (err) {

    console.error('Erro em GET /posts/:postId/comments:', err);

    res.status(500).json({ error: 'Erro ao buscar comentÃ¡rios' });

  }

});



// Criar comentÃ¡rio no post

// POST /api/posts/:postId/comments   body: { userId, content }

router.post('/posts/:postId/comments', async (req, res) => {

  try {

    const { postId } = req.params;

    const { userId, content } = req.body as { userId: string; content: string };



    if (!userId) return res.status(400).json({ success: false, error: 'userId Ã© obrigatÃ³rio' });

    if (!content?.trim()) return res.status(400).json({ success: false, error: 'content Ã© obrigatÃ³rio' });



    const comment = await prisma.comment.create({

      data: { postId, userId, content: content.trim() },

      include: {
        user: {
          select: {
            name: true,
            profilePicture: true,
            role: true,
            interest: true,
          },
        },
      },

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

          role: comment.user?.role ?? null,

          interest: comment.user?.interest ?? null,

        },

      },

      comments: count,

    });

  } catch (err: any) {

    if (err?.code === 'P2003') {

      return res.status(400).json({ success: false, error: 'userId ou postId invÃ¡lido' });

    }

    console.error('Erro em POST /posts/:postId/comments:', err);

    res.status(500).json({ success: false, error: 'Erro ao criar comentÃ¡rio' });

  }

});





export default router;


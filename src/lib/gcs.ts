import { Storage } from '@google-cloud/storage';
import { v4 as uuidv4 } from 'uuid';

const storage = new Storage();

// pegue do env, com fallback
const bucketName = process.env.GCS_BUCKET || 'chamachef-profile-pictures';
const bucket = storage.bucket(bucketName);

export const uploadToGCS = async (file: Express.Multer.File): Promise<string> => {
  const uniqueFilename = `${uuidv4()}-${file.originalname}`;
  const blob = bucket.file(uniqueFilename);

  await new Promise<void>((resolve, reject) => {
    const blobStream = blob.createWriteStream({
      resumable: false,
      gzip: true,
      metadata: {
        contentType: file.mimetype,
        cacheControl: 'public, max-age=31536000',  // Opcional para CDN
      },
    });

    blobStream.on('error', reject);
    blobStream.on('finish', () => resolve());
    blobStream.end(file.buffer);
  });

  // Torna o arquivo público para que a URL funcione permanentemente
  await blob.makePublic();

  // Retorna a URL pública e permanente do arquivo
  const publicUrl = `https://storage.googleapis.com/${bucketName}/${uniqueFilename}`;

  return publicUrl; // Salve esta URL no seu banco de dados
};

export const deleteFromGCS = async (fileUrl: string): Promise<void> => {
  try {
    // Extrair o nome do arquivo da URL
    // URL format: https://storage.googleapis.com/bucket-name/filename
    const urlParts = fileUrl.split('/');
    const filename = urlParts[urlParts.length - 1];

    if (!filename) {
      throw new Error('Nome do arquivo inválido na URL');
    }

    const file = bucket.file(filename);
    
    // Verificar se o arquivo existe antes de deletar
    const [exists] = await file.exists();
    
    if (exists) {
      await file.delete();
      console.log(`Arquivo ${filename} deletado com sucesso do GCS`);
    } else {
      console.log(`Arquivo ${filename} não encontrado no GCS, pulando deleção`);
    }
  } catch (error) {
    console.error('Erro ao deletar arquivo do GCS:', error);
    // Não lançar erro para não bloquear a atualização do banco de dados
  }
};
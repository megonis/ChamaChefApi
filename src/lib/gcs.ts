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
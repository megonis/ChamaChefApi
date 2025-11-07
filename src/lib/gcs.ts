import { Storage } from '@google-cloud/storage';
import { v4 as uuidv4 } from 'uuid';

// Initialize Google Cloud Storage
const storage = new Storage();
// Crie um bucket no Google Cloud Storage com o nome 'chamachef-profile-pictures'
const bucketName = 'chamachef-profile-pictures'; 
const bucket = storage.bucket(bucketName);

/**
 * Uploads a file to Google Cloud Storage and returns the public URL.
 * @param file The file to upload, as a Multer file object.
 * @returns The public URL of the uploaded file.
 */
export const uploadToGCS = async (file: Express.Multer.File): Promise<string> => {
  const uniqueFilename = `${uuidv4()}-${file.originalname}`;
  const blob = bucket.file(uniqueFilename);

  const blobStream = blob.createWriteStream({
    resumable: false,
    gzip: true,
  });

  return new Promise((resolve, reject) => {
    blobStream.on('error', (err) => {
      reject(err);
    });

    blobStream.on('finish', () => {
      const publicUrl = `https://storage.googleapis.com/${bucket.name}/${blob.name}`;
      resolve(publicUrl);
    });

    blobStream.end(file.buffer);
  });
};

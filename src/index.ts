import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';

import registerRoutes from './routes/register';
import loginRoutes from './routes/login';
import completeRoutes from './routes/complete';
import forgotPasswordRoutes from './routes/forgotPassword';
import postRoutes from './routes/post';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use('/api', registerRoutes);
app.use('/api', loginRoutes);
app.use('/api', completeRoutes);
app.use('/api', forgotPasswordRoutes);
app.use('/api', postRoutes);

app.get('/', (_req: Request, res: Response) => {
  res.send('🚀 API online!');
});

<<<<<<< HEAD
// Health check único
app.get('/healthz', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Inicialização do servidor (Cloud Run injeta PORT)
const port = Number(process.env.PORT) || 8080; // 👈 Cloud Run injeta PORT
const host = '0.0.0.0'; // 👈 importante no Cloud Run

app.listen(port, host, () => {
  console.log(`API ouvindo em http://${host}:${port}`);
=======
// Inicialização do servidor
app.listen(3333, '192.168.0.4', () => {
  console.log('🔥 Server running at http://192.168.0.4:3333');
>>>>>>> c674508aac13967cce82ebad3e33f0541007f2bb
});
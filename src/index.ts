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
import searchRoutes from './routes/search';
import userRoutes from './routes/user';
import profileRoutes from './routes/profile';
import messageRoutes from './routes/message';
import contractRoutes from './routes/contract';
import negotiationRoutes from './routes/negotiation';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use('/api', registerRoutes);
app.use('/api', loginRoutes);
app.use('/api', completeRoutes);
app.use('/api', forgotPasswordRoutes);
app.use('/api', postRoutes);
app.use('/api', searchRoutes);
app.use('/api', userRoutes);
app.use('/api', profileRoutes);
app.use('/api', messageRoutes);
app.use('/api', contractRoutes);
app.use('/api', negotiationRoutes);

app.get('/', (_req: Request, res: Response) => {
  res.send('🚀 API online!');
});

// Health check único
app.get('/healthz', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Inicialização do servidor (Cloud Run injeta PORT)
const port = Number(process.env.PORT) || 8080; // 👈 Cloud Run injeta PORT
const host = '0.0.0.0'; // 👈 importante no Cloud Run

app.listen(port, host, () => {
  console.log(`API ouvindo em http://${host}:${port}`);
});

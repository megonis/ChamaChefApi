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


app.get('/', (req: Request, res: Response) => {
  res.send('🚀 API online!');
});

// Inicialização do servidor
app.listen(3333, '192.168.0.142', () => {
  console.log('🔥 Server running at http://192.168.0.142:3333');
});

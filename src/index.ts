import dotenv from 'dotenv';
dotenv.config();
import express, { Request, Response } from 'express';
import cors from 'cors';

import registerRoutes from './routes/register';
import loginRoutes from './routes/login';
import completeRoutes from './routes/complete';
import forgotPasswordRoutes from './routes/forgotPassword';

const app = express();
app.use(cors());
app.use(express.json());


app.use('/api', registerRoutes);
app.use('/api', loginRoutes);
app.use('/api', completeRoutes); 
app.use('/api', forgotPasswordRoutes);


app.get('/', (req: Request, res: Response) => {
  res.send('🚀 API online!');
});

// Inicialização do servidor
app.listen(3333, '0.0.0.0', () => {
  console.log('🔥 Server running at http://localhost:3333');
});

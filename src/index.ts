import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import registerRoutes from './routes/register';
import loginRoutes from './routes/login';
import completeRoutes from './routes/complete';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());


app.use('/api', registerRoutes);
app.use('/api', loginRoutes);
app.use('/api', completeRoutes); 


app.get('/', (req: Request, res: Response) => {
  res.send('🚀 API online!');
});

// Inicialização do servidor
app.listen(3333, () => {
  console.log('🔥 Server running at http://localhost:3333');
});

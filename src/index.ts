import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import registerRoutes from './routes/register';
import loginRoutes from './routes/login';



dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Rotas da aplicação
app.use('/api', registerRoutes);
app.use('/api', loginRoutes);

// Rota raiz apenas para teste da API
app.get('/', (req: Request, res: Response) => {
  res.send('🚀 API online!');
});

// Inicialização do servidor
app.listen(3333, () => {
  console.log('🔥 Server running at http://localhost:3333');
});

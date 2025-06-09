#  ChamaChef — Backend

API REST criada para gerenciar o fluxo de autenticação, cadastro e persistência de dados dos usuários do app ChamaChef, uma plataforma que conecta cozinheiros freelancers e contratantes.

---

##  Tecnologias Utilizadas

- [Node.js](https://nodejs.org/)
- [Express](https://expressjs.com/)
- [TypeScript](https://www.typescriptlang.org/)
- [Prisma ORM](https://www.prisma.io/)
- [PostgreSQL](https://www.postgresql.org/)
- [bcrypt](https://github.com/kelektiv/node.bcrypt.js)
- [dotenv](https://github.com/motdotla/dotenv)
- [CORS](https://github.com/expressjs/cors)

---

##  Funcionalidades da API

  - Cadastro de usuários
  - Com verificação de e-mail duplicado
  - Hash de senha antes de salvar
  - Campos específicos para chef e contratante
  - Login
  - Verificação de credenciais
  - Retorno com dados do usuário autenticado
- 🧩 Estrutura de roles e interesses para perfis diferentes

## 🧪 Como Rodar o Projeto

### Pré-requisitos:
- Node.js
- PostgreSQL
- Prisma CLI

### Passos:

```bash
# 1. Instale as dependências
npm install

# 2. Configure o banco de dados
# Crie um arquivo .env com:
DATABASE_URL="postgresql://usuario:senha@localhost:5432/chamachef"

# 3. Rode as migrações do Prisma
npx prisma migrate dev --name init

# 4. Inicie o servidor
npm run dev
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
- [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken)
- [dotenv](https://github.com/motdotla/dotenv)
- [CORS](https://github.com/expressjs/cors)

---

##  Funcionalidades da API

### 🔐 Autenticação e Autorização
- **Login com JWT**: Autenticação segura com tokens JWT
- **Verificação de credenciais**: Validação de email e senha
- **Controle de sessão**: Tokens com expiração configurável

### 👥 Gestão de Usuários
- **Cadastro completo**: Registro com validação de dados
- **Verificação de email duplicado**: Prevenção de contas duplicadas
- **Hash de senhas**: Criptografia bcrypt para segurança
- **Recuperação de senha**: Sistema completo de reset por email
- **Perfis específicos**: Campos customizados para chef e contratante

### 📧 Sistema de Email
- **Templates responsivos**: Emails modernos e profissionais
- **Reset de senha**: Códigos seguros com expiração
- **Validação de segurança**: Prevenção de reuso de senhas

---

## 📡 Endpoints da API

### Autenticação

#### `POST /api/login`
Realiza login do usuário e retorna token JWT.

**Request:**
```json
{
  "email": "usuario@email.com",
  "password": "minhasenha123"
}
```

**Response (200):**
```json
{
  "message": "Login realizado com sucesso",
  "user": {
    "id": "user_id_123",
    "name": "João Silva",
    "email": "usuario@email.com",
    "tipo": "chef"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Erros:**
- `401`: Email não encontrado
- `401`: Senha incorreta
- `400`: Dados inválidos
- `500`: Erro interno do servidor

### Cadastro

#### `POST /api/register/complete`
Realiza cadastro completo do usuário.

**Request:**
```json
{
  "name": "João Silva",
  "email": "joao@email.com",
  "password": "minhasenha123",
  "userType": "chef",
  "role": "cozinheiro",
  "interest": "gastronomia"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Usuário cadastrado com sucesso!",
  "user": {
    "id": "user_id_123",
    "name": "João Silva",
    "email": "joao@email.com"
  }
}
```

**Erros:**
- `409`: Email já cadastrado
- `400`: Campos obrigatórios faltando
- `500`: Erro interno

#### `GET /api/check-email?email=usuario@email.com`
Verifica se um email já está cadastrado.

**Response (200):**
```json
{
  "exists": true,
  "message": "Email verificado com sucesso"
}
```

### Recuperação de Senha

#### `POST /api/forgot-password`
Envia código de recuperação por email.

**Request:**
```json
{
  "email": "usuario@email.com"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Código de recuperação enviado com sucesso!"
}
```

**Erros:**
- `404`: Email não cadastrado
- `500`: Erro interno

#### `POST /api/reset-password`
Redefine a senha usando código de recuperação.

**Request:**
```json
{
  "email": "usuario@email.com",
  "resetCode": "123456",
  "newPassword": "novasenha123"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Senha redefinida com sucesso!"
}
```

**Erros:**
- `400`: Nova senha igual à anterior
- `401`: Código inválido ou expirado
- `404`: Email não encontrado
- `500`: Erro interno

---

## 🧪 Como Rodar o Projeto

### Pré-requisitos:
- Node.js (v16 ou superior)
- PostgreSQL
- Prisma CLI

### Passos:

```bash
# 1. Instale as dependências
npm install

# 2. Configure as variáveis de ambiente
# Copie o arquivo .env.example para .env e configure:
cp .env.example .env

# 3. Configure o banco de dados no .env
DATABASE_URL="postgresql://usuario:senha@localhost:5432/chamachef"
JWT_SECRET="sua_chave_secreta_jwt"

# 4. Rode as migrações do Prisma
npx prisma migrate dev --name init

# 5. Inicie o servidor de desenvolvimento
npm run dev
```

O servidor estará rodando em `http://localhost:3333`

---

## 🔒 Segurança

- **Senhas criptografadas** com bcrypt
- **Tokens JWT** com expiração de 24h
- **Validação de entrada** em todos os endpoints
- **Prevenção de ataques** de força bruta
- **Sanitização de dados** antes do armazenamento

---

## 📝 Estrutura do Projeto

```
src/
├── index.ts          # Ponto de entrada da aplicação
├── lib/
│   ├── prisma.ts     # Configuração do Prisma
│   └── jwt.ts        # Utilitários JWT
└── routes/
    ├── login.ts      # Endpoint de login
    ├── register.ts   # Endpoints de cadastro
    ├── forgotPassword.ts # Recuperação de senha
    ├── post.ts       # Posts/Publicações
    └── complete.ts   # Cadastro completo
```

---

## 🤝 Contribuição

1. Faça um fork do projeto
2. Crie sua feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'Add some AmazingFeature'`)
4. Push para a branch (`git push origin feature/AmazingFeature`)
5. Abra um Pull Request

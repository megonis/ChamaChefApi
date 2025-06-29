import express from 'express';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';

const router = express.Router();

// Utilitário para gerar código de 6 dígitos
function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Configuração do Nodemailer com logs detalhados
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  logger: true,
  debug: true,
});

// POST /api/forgot-password
router.post('/forgot-password', async (req: express.Request, res: express.Response) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email é obrigatório.' 
      });
    }

    // 1. VERIFICAR SE O EMAIL EXISTE NO BANCO
    const user = await prisma.user.findUnique({ 
      where: { email }, 
      select: { id: true, email: true } 
    });
    
    // 2. SE EMAIL NÃO EXISTE, RETORNAR ERRO 404
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        error: 'Email não cadastrado' 
      });
    }

    // 3. EMAIL EXISTE - GERAR CÓDIGO E PROSSEGUIR
    const code = generateCode();
    
    // 4. SALVAR CÓDIGO NO BANCO (com expiração de 15 minutos)
    await prisma.user.update({
      where: { email },
      data: {
        resetCode: code,
        resetCodeExpires: new Date(Date.now() + 15 * 60000),
      } as any,
    });

    // 5. ENVIAR EMAIL COM O CÓDIGO
    const info = await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Código de redefinição de senha - ChamaChef',
      text: `Seu código de redefinição de senha é: ${code}\n\nEste código expira em 15 minutos.`,
      html: `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Código de Verificação - ChamaChef</title>
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              background-color: #f5f5f5;
              line-height: 1.6;
              color: #333;
              padding: 20px;
            }
            
            .email-container {
              max-width: 600px;
              margin: 0 auto;
              background: #ffffff;
              border-radius: 16px;
              box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
              overflow: hidden;
            }
            
            .header {
              background: linear-gradient(135deg, #E76F51 0%, #F4A261 100%);
              padding: 40px 30px;
              text-align: center;
              color: white;
            }
            
            .logo {
              font-size: 28px;
              font-weight: 700;
              margin-bottom: 8px;
              letter-spacing: -0.5px;
            }
            
            .subtitle {
              font-size: 16px;
              opacity: 0.9;
              font-weight: 400;
            }
            
            .content {
              padding: 50px 40px;
              text-align: center;
            }
            
            .title {
              font-size: 28px;
              font-weight: 600;
              color: #1a1a1a;
              margin-bottom: 16px;
              letter-spacing: -0.5px;
            }
            
            .description {
              font-size: 16px;
              color: #666;
              margin-bottom: 40px;
              line-height: 1.6;
              max-width: 480px;
              margin-left: auto;
              margin-right: auto;
            }
            
            .code-section {
              background: #f8f9fa;
              border: 2px solid #e9ecef;
              border-radius: 12px;
              padding: 32px;
              margin: 40px 0;
              position: relative;
            }
            
            .code-label {
              font-size: 14px;
              font-weight: 600;
              color: #6c757d;
              text-transform: uppercase;
              letter-spacing: 1px;
              margin-bottom: 16px;
            }
            
            .verification-code {
              font-size: 48px;
              font-weight: 800;
              color: #E76F51;
              letter-spacing: 4px;
              font-family: 'SF Mono', 'Monaco', 'Courier New', monospace;
              margin: 16px 0;
              text-shadow: 0 2px 4px rgba(231, 111, 81, 0.1);
            }
            
            .timer-info {
              background: #fef7f0;
              border: 1px solid #E76F51;
              border-left: 4px solid #E76F51;
              border-radius: 8px;
              padding: 16px;
              margin: 32px 0;
              color: #E76F51;
              font-size: 14px;
              text-align: center;
              display: flex;
              align-items: center;
              justify-content: center;
              width: 100%;
            }
            
            .security-note {
              background: #f8f9fa;
              border-left: 4px solid #6c757d;
              padding: 20px;
              margin: 32px 0;
              border-radius: 0 8px 8px 0;
              color: #495057;
              font-size: 14px;
              text-align: left;
            }
            
            .security-note strong {
              color: #343a40;
            }
            
            .footer {
              background: #f8f9fa;
              padding: 30px;
              text-align: center;
              border-top: 1px solid #e9ecef;
            }
            
            .footer-text {
              color: #6c757d;
              font-size: 12px;
              line-height: 1.5;
            }
            
            .brand-link {
              color: #E76F51;
              text-decoration: none;
              font-weight: 600;
            }
            
            @media (max-width: 600px) {
              body {
                padding: 10px;
              }
              
              .email-container {
                border-radius: 12px;
              }
              
              .header {
                padding: 30px 20px;
              }
              
              .logo {
                font-size: 24px;
              }
              
              .content {
                padding: 30px 20px;
              }
              
              .title {
                font-size: 24px;
              }
              
              .verification-code {
                font-size: 36px;
                letter-spacing: 2px;
              }
              
              .code-section {
                padding: 24px;
              }
            }
          </style>
        </head>
        <body>
          <div class="email-container">
            <div class="header">
              <div class="logo">Deguste com segurança</div>
              <div class="subtitle">Seu código está aqui!</div>
            </div>
            
            <div class="content">
              <h1 class="title">Código de Verificação</h1>
              <p class="description">
                Para manter sua conta segura, use o código abaixo para confirmar sua identidade e redefinir a sua senha.
              </p>
              
              <div class="code-section">
                <div class="verification-code">${code}</div>
              </div>
              
              <div class="timer-info">
                ⏱️&nbsp;Este código é válido por&nbsp;<strong>15 minutos</strong>
              </div>
              
              <div class="security-note">
                <strong>🔒 Nota de Segurança:</strong><br>
                Se você não solicitou esta redefinição de senha, pode ignorar este email com segurança. Sua conta permanece protegida e nenhuma alteração será feita.
              </div>
            </div>
            
            <div class="footer">
              <p class="footer-text">
                © 2025 <span style="color: #E76F51; font-weight: 600;">ChamaChef</span><br>
                Este é um email automático. Por favor, não responda a esta mensagem.
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
    
    // 6. RETORNAR SUCESSO COM MENSAGEM
    res.status(200).json({ 
      success: true, 
      message: 'Código enviado com sucesso' 
    });
    
  } catch (error) {
    console.error('[FORGOT PASSWORD] Erro interno:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Erro interno do servidor' 
    });
  }
});

// POST /api/verify-reset-code
router.post('/verify-reset-code', async (req: express.Request, res: express.Response) => {
  const { email, code } = req.body;
  if (!email || !code) return res.status(400).json({ error: 'Email e código são obrigatórios.' });

  const user = await prisma.user.findUnique({ where: { email } }) as any;
  if (!user || !user.resetCode || !user.resetCodeExpires) return res.json({ valid: false });
  if (user.resetCode !== code) return res.json({ valid: false });
  if (new Date() > user.resetCodeExpires) return res.json({ valid: false });

  res.json({ valid: true });
});

// POST /api/reset-password
router.post('/reset-password', async (req: express.Request, res: express.Response) => {
  console.log('[RESET PASSWORD] Iniciando processo de redefinição de senha');
  
  try {
    const { email, code, newPassword } = req.body;
    
    // 1. VALIDAR DADOS OBRIGATÓRIOS
    if (!email || !code || !newPassword) {
      return res.status(400).json({ 
        success: false, 
        error: 'Dados obrigatórios faltando.' 
      });
    }

    // 2. BUSCAR USUÁRIO E VALIDAR CÓDIGO
    const user = await prisma.user.findUnique({ 
      where: { email },
      select: { 
        id: true, 
        email: true, 
        password: true, 
        resetCode: true, 
        resetCodeExpires: true 
      }
    }) as any;
    
    if (!user || !user.resetCode || !user.resetCodeExpires) {
      return res.status(400).json({ 
        success: false, 
        error: 'Código inválido.' 
      });
    }
    
    if (user.resetCode !== code) {
      return res.status(400).json({ 
        success: false, 
        error: 'Código inválido.' 
      });
    }
    
    if (new Date() > user.resetCodeExpires) {
      return res.status(400).json({ 
        success: false, 
        error: 'Código expirado.' 
      });
    }

    // 3. NOVA VALIDAÇÃO: Verificar se a nova senha é igual à atual
    console.log('[RESET PASSWORD] Verificando se nova senha é diferente da atual...');
    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    
    if (isSamePassword) {
      console.log('[RESET PASSWORD] Nova senha é igual à atual - rejeitando');
      return res.status(400).json({ 
        success: false, 
        error: 'A nova senha deve ser diferente da senha atual.' 
      });
    }
    
    console.log('[RESET PASSWORD] Nova senha é diferente da atual - prosseguindo');

    // 4. HASH DA NOVA SENHA E ATUALIZAÇÃO
    const hashed = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { email },
      data: {
        password: hashed,
        resetCode: null,
        resetCodeExpires: null,
      } as any,
    });

    console.log('[RESET PASSWORD] Senha atualizada com sucesso');
    res.status(200).json({ 
      success: true, 
      message: 'Senha redefinida com sucesso.' 
    });
    
  } catch (error) {
    console.error('[RESET PASSWORD] Erro interno:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Erro interno do servidor.' 
    });
  }
});

// POST /api/check-email - Verificar se email já existe no banco
router.post('/check-email', async (req: express.Request, res: express.Response) => {
  console.log('[CHECK EMAIL] Iniciando verificação de email');
  
  try {
    const { email } = req.body;
    
    // 1. VALIDAR SE EMAIL FOI FORNECIDO
    if (!email) {
      console.log('[CHECK EMAIL] Email não fornecido');
      return res.status(400).json({ 
        error: 'Email é obrigatório' 
      });
    }

    // 2. VERIFICAR SE EMAIL EXISTE NO BANCO DE DADOS
    console.log('[CHECK EMAIL] Verificando existência do email no banco...');
    const existingUser = await prisma.user.findUnique({ 
      where: { email },
      select: { id: true } // Só precisamos saber se existe, não precisamos dos dados
    });
    
    const emailExists = !!existingUser;
    console.log('[CHECK EMAIL] Email existe:', emailExists);

    // 3. RETORNAR RESULTADO
    return res.status(200).json({
      exists: emailExists
    });
    
  } catch (error) {
    console.error('[CHECK EMAIL] Erro interno:', error);
    return res.status(500).json({ 
      error: 'Erro interno do servidor' 
    });
  }
});

export default router;

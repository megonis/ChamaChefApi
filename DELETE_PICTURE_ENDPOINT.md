# Endpoint DELETE - Remover Fotos de Perfil/Capa

## ✅ Implementação Concluída

O endpoint para remover fotos de perfil e capa foi implementado com sucesso!

---

## 📍 Rota Implementada

```
DELETE /api/profile/picture/:field
```

### Parâmetros
- `:field` - pode ser `profilePicture` ou `coverPicture`

### Headers Obrigatórios
```
Authorization: Bearer {SEU_TOKEN_JWT}
```

---

## 🔧 Como Funciona

1. **Valida o campo** - Aceita apenas `profilePicture` ou `coverPicture`
2. **Autentica o usuário** - Verifica o token JWT
3. **Busca o usuário** - Localiza no banco de dados
4. **Deleta do GCS** - Remove o arquivo do Google Cloud Storage
5. **Atualiza o banco** - Define o campo como `null`
6. **Retorna sucesso** - Envia os dados atualizados

---

## 📝 Exemplos de Uso

### Remover Foto de Perfil

```bash
curl -X DELETE http://localhost:8080/api/profile/picture/profilePicture \
  -H "Authorization: Bearer SEU_TOKEN_JWT_AQUI"
```

### Remover Foto de Capa

```bash
curl -X DELETE http://localhost:8080/api/profile/picture/coverPicture \
  -H "Authorization: Bearer SEU_TOKEN_JWT_AQUI"
```

---

## 📤 Respostas

### ✅ Sucesso (200)

```json
{
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "João Silva",
    "email": "joao@example.com",
    "profilePicture": null,
    "coverPicture": "https://storage.googleapis.com/...",
    "userType": "CHEF",
    "city": "São Paulo",
    "createdAt": "2025-01-01T00:00:00.000Z"
  },
  "message": "Foto de perfil removida com sucesso"
}
```

### ❌ Campo Inválido (400)

```json
{
  "error": "Campo inválido. Use profilePicture ou coverPicture"
}
```

### ❌ Não Autenticado (401)

```json
{
  "error": "Token não fornecido"
}
```

### ❌ Usuário Não Encontrado (404)

```json
{
  "error": "Usuário não encontrado"
}
```

### ❌ Erro do Servidor (500)

```json
{
  "error": "Erro ao remover foto",
  "details": "Mensagem de erro específica"
}
```

---

## 🧪 Testando com Postman/Insomnia

1. **Método**: DELETE
2. **URL**: `http://localhost:8080/api/profile/picture/profilePicture`
3. **Headers**:
   - `Authorization`: `Bearer SEU_TOKEN`
4. **Enviar requisição**

---

## 🎯 Integração com Frontend

O frontend já está preparado! Ele faz a requisição assim:

```typescript
const { data } = await api.delete(`/profile/picture/${fieldToRemove}`, {
  headers: {
    Authorization: `Bearer ${token}`,
  },
});
```

Onde `fieldToRemove` é:
- `'profilePicture'` → Remove foto de perfil
- `'coverPicture'` → Remove foto de capa

---

## 🔐 Segurança

✅ **Autenticação JWT obrigatória**  
✅ **Validação de campo rigorosa**  
✅ **Usuário só remove suas próprias fotos**  
✅ **Deleção do arquivo no Google Cloud Storage**  
✅ **Tratamento de erros completo**  

---

## 📁 Arquivos Modificados

1. **`src/lib/gcs.ts`** - Adicionada função `deleteFromGCS()`
2. **`src/routes/profile.ts`** - Adicionado endpoint DELETE

---

## ✨ Funcionalidades

- ✅ Remove foto de perfil
- ✅ Remove foto de capa
- ✅ Deleta arquivo do Google Cloud Storage
- ✅ Atualiza banco de dados (campo = null)
- ✅ Frontend exibe imagem padrão automaticamente
- ✅ Logs de erro detalhados
- ✅ Não bloqueia se arquivo já foi deletado

---

## 🚀 Próximos Passos

1. Testar o endpoint com Postman/Insomnia
2. Testar integração com o frontend
3. Verificar se imagens padrão aparecem corretamente
4. Monitorar logs de erro

---

## 💡 Observações

- Quando o campo é `null`, o frontend exibe automaticamente a imagem padrão
- Para foto de perfil: `3DCCHEF.png`
- Para foto de capa: placeholder cinza
- A deleção do GCS não bloqueia a atualização do banco (fail-safe)

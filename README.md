# OrbitaCRM

Sistema de CRM Multi-tenant desenvolvido como SaaS B2B. Permite que empresas gerenciem Leads, Contatos, Funis de Venda, Tarefas e Times em uma interface moderna e responsiva.

Licença: **AGPL-3.0**

---

## Funcionalidades

### Core & Multi-tenancy
- **Multi-tenant:** cada empresa (Tenant) tem dados completamente isolados
- **Autenticação:** JWT (7 dias) + bcrypt
- **Papéis de usuário:** Owner, Admin, Supervisor, Agent
- **Super Admin:** painel dedicado com impersonação de tenants
- **White-label:** logo, cores, CSS e domínio por tenant (via painel Super Admin)
- **SSO/OAuth:** configuração por tenant (Google, Azure AD, SAML)

### Gestão Comercial
- **Leads:** captura, qualificação e importação em massa (CSV)
- **Funis de Venda (Pipeline):** Kanban com Drag & Drop, visibilidade por time/usuário/privado
- **Contatos & Empresas:** visão 360° com histórico vinculado
- **Propostas:** criação e envio de propostas comerciais

### Produtividade
- **Tarefas:** lista e Kanban com status (A fazer, Em andamento, Concluído)
- **Times:** agrupamento de usuários com gestão de membros
- **Chat interno:** mensagens entre usuários do tenant

### Analytics
- **Dashboard:** KPIs em tempo real
- **Relatórios:** gráficos de vendas, ranking de vendedores, taxa de conversão

### Integrações
- **Webhooks:** endpoint para criação automática de contatos via eventos externos
- **WhatsApp (Evolution API):** planejado para próxima fase
- **Telefonia:** desabilitada temporariamente (código preservado)

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Backend | Node.js + Fastify + TypeScript |
| ORM | **Prisma 5** (PostgreSQL) |
| Frontend | Next.js (App Router) + TypeScript + CSS Modules |
| Banco | PostgreSQL 16 |
| Containers | Docker + Docker Compose |

---

## Pré-requisitos

- **Docker** e **Docker Compose** instalados e em execução
- **Git**
- Para desenvolvimento local sem Docker: Node.js 20+ e PostgreSQL 16

---

## Instalação — Desenvolvimento Local (Docker)

### 1. Clonar o repositório

```bash
git clone https://git.ledcloud.com.br/LED_Cloud/orbita-crm.git
cd orbita-crm
```

### 2. Configurar variáveis de ambiente

Crie o arquivo `.env` na raiz do projeto:

```env
# Banco de dados
DB_USER=postgres
DB_PASS=SuaSenhaSeguraDoBanco123!
DB_NAME=crm_db
DATABASE_URL=postgresql://postgres:SuaSenhaSeguraDoBanco123!@db:5432/crm_db

# Aplicação
NODE_ENV=development
JWT_SECRET=uma_chave_secreta_longa_e_aleatoria_minimo_32_chars
FRONTEND_URL=http://localhost:3001
NEXT_PUBLIC_API_URL=http://localhost:3000
```

> **Nota Prisma CLI:** crie também `backend/.env` apontando para `localhost` (usado somente para comandos `prisma migrate`/`prisma studio` rodando fora do container):
>
> ```env
> DATABASE_URL="postgresql://postgres:SuaSenhaSeguraDoBanco123!@localhost:5432/crm_db"
> ```

### 3. Subir os containers

```bash
docker compose up --build
```

Serviços disponíveis:

| Serviço | URL |
|---------|-----|
| Frontend | http://localhost:3001 |
| Backend (API) | http://localhost:3000 |
| PostgreSQL | localhost:5432 |

> No primeiro start o banco é criado automaticamente via scripts em `database/`.

---

## Instalação — Produção

### 1. Clonar e configurar

```bash
git clone https://git.ledcloud.com.br/LED_Cloud/orbita-crm.git
cd orbita-crm
```

Crie `.env` com valores de produção:

```env
DB_USER=postgres
DB_PASS=SENHA_FORTE_PRODUCAO
DB_NAME=crm_db
DATABASE_URL=postgresql://postgres:SENHA_FORTE_PRODUCAO@db:5432/crm_db

NODE_ENV=production
JWT_SECRET=CHAVE_JWT_PRODUCAO_64_CHARS_MINIMO_ALEATORIA
FRONTEND_URL=https://seudominio.com
NEXT_PUBLIC_API_URL=https://api.seudominio.com
```

### 2. Build de produção

```bash
docker compose -f docker-compose.yml build
```

O Dockerfile do backend executa automaticamente:
```dockerfile
RUN apk add --no-cache openssl   # necessário para o Prisma no Alpine Linux
RUN npx prisma generate           # gera o Prisma Client
```

### 3. Subir em produção

```bash
docker compose up -d
```

### 4. Verificar logs

```bash
docker compose logs -f backend
# Deve exibir: Server listening at http://0.0.0.0:3000
```

---

## Criar o Primeiro Usuário (Super Admin)

### Via API pública

```bash
curl -X POST http://localhost:3000/api/public/register \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Minha Empresa",
    "name": "Seu Nome",
    "email": "seu@email.com",
    "password": "SuaSenhaForte123!"
  }'
```

Isso cria o tenant + usuário com role `owner`.

### Promover a Super Admin

Após criar o usuário, execute no banco:

```bash
# Usando Docker
docker exec -it orbita-crm-db-1 psql -U postgres -d crm_db -c \
  "UPDATE users SET is_super_admin = true WHERE email = 'seu@email.com' RETURNING id, name, email, role, is_super_admin;"
```

Ou via `prisma studio` (ambiente de desenvolvimento):

```bash
cd backend
npx prisma studio
# Abre interface web em http://localhost:5555
# Edite o campo is_super_admin do usuário
```

### Acessar o painel Super Admin

1. Faça login em http://localhost:3001
2. Clique no botão **"Painel Admin"** no menu lateral (visível apenas para super admins)
3. Uma nova aba abre com o painel completo em `/admin`

---

## Migrações de Banco de Dados

### Aplicar migrações pendentes

```bash
# Dentro do container
docker exec -it orbita-crm-db-1 psql -U postgres -d crm_db \
  -f /docker-entrypoint-initdb.d/001_initial.sql

# Ou localmente (requer backend/.env configurado)
cd backend
npx prisma db push          # aplica schema atual sem histórico
# ou
npx prisma migrate deploy   # aplica migrations versionadas (produção)
```

### Introspectar banco existente

```bash
cd backend
npx prisma db pull    # atualiza schema.prisma a partir do banco
npx prisma generate   # regenera o client
```

---

## Estrutura de Pastas

```
.
├── backend/
│   ├── prisma/
│   │   └── schema.prisma     # Schema Prisma (28 models)
│   ├── src/
│   │   ├── db/
│   │   │   └── client.ts     # Singleton PrismaClient
│   │   ├── middleware/        # Auth JWT
│   │   ├── routes/            # 21 rotas da API
│   │   └── server.ts
│   └── Dockerfile
├── frontend/
│   ├── src/app/
│   │   ├── dashboard/         # App principal
│   │   ├── admin/             # Painel Super Admin
│   │   └── ...
│   └── Dockerfile
├── database/
│   └── *.sql                  # Scripts de migração (001–023)
├── docker-compose.yml
└── .env
```

---

## Variáveis de Ambiente — Referência Completa

| Variável | Descrição | Exemplo |
|----------|-----------|---------|
| `DB_USER` | Usuário PostgreSQL | `postgres` |
| `DB_PASS` | Senha PostgreSQL | `SenhaForte123!` |
| `DB_NAME` | Nome do banco | `crm_db` |
| `DATABASE_URL` | URL completa Prisma | `postgresql://user:pass@host:5432/db` |
| `JWT_SECRET` | Segredo JWT (mín. 32 chars) | string aleatória longa |
| `NODE_ENV` | Ambiente | `development` ou `production` |
| `FRONTEND_URL` | URL do frontend (CORS) | `http://localhost:3001` |
| `NEXT_PUBLIC_API_URL` | URL da API (frontend) | `http://localhost:3000` |

---

## Apoie o projeto

Se o OrbitaCRM foi útil para você, considere um café:

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-biasolileonardo-orange?logo=buy-me-a-coffee)](https://buymeacoffee.com/biasolileonardo)

---

## Licença

[AGPL-3.0](LICENSE) — Código aberto, distribuição livre com atribuição e compartilhamento nas mesmas condições.

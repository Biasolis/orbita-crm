# Estágio de Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build 
# (Certifique-se que existe um script "build": "tsc" no package.json do backend)

# Estágio de Execução
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV production

COPY package.json package-lock.json* ./
# Instala apenas dependências de produção
RUN npm ci --only=production

# Copia os arquivos compilados da etapa anterior
COPY --from=builder /app/dist ./dist
# Copia a pasta de scripts (se necessário em prod)
COPY --from=builder /app/src/scripts ./src/scripts 

EXPOSE 3000

# Rodar o código compilado JS
CMD ["node", "dist/server.js"]
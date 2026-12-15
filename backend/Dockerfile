FROM node:20-alpine

RUN apk add --no-cache openssl

WORKDIR /app

# Instala dependências
COPY package.json package-lock.json* ./
RUN npm install

# Copia o código fonte
COPY . .

# Gera o Prisma Client para a plataforma do container
RUN npx prisma generate

# Expõe a porta e roda em modo de desenvolvimento
EXPOSE 3000
CMD ["npm", "run", "dev"]
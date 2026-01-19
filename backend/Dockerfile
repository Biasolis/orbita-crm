FROM node:20-alpine

WORKDIR /app

# Instala dependências
COPY package.json package-lock.json* ./
RUN npm install

# Copia o código fonte
COPY . .

# Expõe a porta e roda em modo de desenvolvimento
EXPOSE 3000
CMD ["npm", "run", "dev"]
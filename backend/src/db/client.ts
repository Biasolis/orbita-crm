import { Pool } from 'pg';

// O NeonDB exige SSL. 
// A string de conexão já possui "?sslmode=require", então removemos o "ssl: false".
// Para garantir compatibilidade com Neon, podemos forçar ssl: true se for produção ou se a URL pedir.

const isProduction = process.env.NODE_ENV === 'production';
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
  // Ajuste para aceitar SSL do NeonDB (e outros bancos em nuvem)
  ssl: connectionString?.includes('sslmode=require') ? true : undefined,
  
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err, client) => {
  console.error('❌ Erro inesperado no client do Banco de Dados', err);
  // Não mata o processo em dev para evitar crash total se a internet oscilar
  if (isProduction) process.exit(-1);
});

export const db = {
  query: (text: string, params?: any[]) => pool.query(text, params),
  getClient: () => pool.connect(),
};
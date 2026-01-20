import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function callRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  // --- 1. Listar Histórico ---
  app.get('/', async (request, reply) => {
    const userId = request.user!.userId;
    const tenantId = request.user!.tenantId;

    try {
      // Busca o log e faz JOIN com contatos para trazer o nome
      const query = `
        SELECT 
          c.id,
          c.direction,
          c.status,
          c.duration,
          c.started_at,
          c.phone_number as dialed_number, -- Número discado original
          ct.id as contact_id,
          ct.name as contact_name,
          ct.phone as contact_phone
        FROM call_logs c
        LEFT JOIN contacts ct ON c.contact_id = ct.id
        WHERE c.tenant_id = $1 AND (c.user_id = $2 OR c.user_id IS NULL)
        ORDER BY c.started_at DESC
        LIMIT 50
      `;
      const result = await db.query(query, [tenantId, userId]);
      return result.rows;
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao buscar histórico.' });
    }
  });

  // --- 2. Salvar Chamada (Inteligente) ---
  app.post('/', async (request, reply) => {
    try {
      const schema = z.object({
        direction: z.enum(['inbound', 'outbound']),
        status: z.enum(['answered', 'missed', 'failed']),
        duration: z.number().default(0),
        contact_id: z.string().uuid().optional(),
        phone_number: z.string().optional(),
      });
      
      const data = schema.parse(request.body);
      const userId = request.user!.userId;
      const tenantId = request.user!.tenantId;

      let finalContactId = data.contact_id;

      // SE não veio ID do contato, mas veio número, tenta achar o contato no banco
      if (!finalContactId && data.phone_number) {
        // Limpa o número para busca (remove caracteres não numéricos)
        const cleanPhone = data.phone_number.replace(/\D/g, '');
        // Busca flexível (pode ajustar conforme sua formatação de banco)
        const contactRes = await db.query(
            `SELECT id FROM contacts 
             WHERE tenant_id = $1 AND (
                regexp_replace(phone, '\\D','','g') LIKE '%' || $2 || '%' OR 
                regexp_replace(mobile, '\\D','','g') LIKE '%' || $2 || '%'
             ) LIMIT 1`,
            [tenantId, cleanPhone]
        );
        
        if (contactRes.rows.length > 0) {
            finalContactId = contactRes.rows[0].id;
        }
      }

      // Insere o log vinculando ao contato (se achou)
      const query = `
        INSERT INTO call_logs (
            tenant_id, user_id, contact_id, direction, status, duration, started_at, phone_number
        )
        VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
        RETURNING id
      `;
      
      await db.query(query, [
        tenantId, 
        userId, 
        finalContactId || null, 
        data.direction, 
        data.status, 
        data.duration,
        data.phone_number
      ]);

      return { success: true };
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao salvar chamada.' });
    }
  });
}
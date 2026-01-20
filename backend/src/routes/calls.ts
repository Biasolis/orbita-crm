import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function callRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  // --- 1. Listar Histórico de Chamadas ---
  app.get('/', async (request, reply) => {
    const userId = request.user!.userId;
    const tenantId = request.user!.tenantId;

    try {
      const query = `
        SELECT 
          c.id,
          c.direction, -- 'inbound', 'outbound'
          c.status,    -- 'answered', 'missed'
          c.duration,
          c.started_at,
          c.contact_id,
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

  // --- 2. Salvar Log de Chamada (Ao desligar) ---
  app.post('/', async (request, reply) => {
    try {
      const schema = z.object({
        direction: z.enum(['inbound', 'outbound']),
        status: z.enum(['answered', 'missed', 'failed']),
        duration: z.number().default(0),
        contact_id: z.string().uuid().optional(),
        phone_number: z.string().optional(), // Caso não tenha contato salvo
      });
      
      const data = schema.parse(request.body);
      const userId = request.user!.userId;
      const tenantId = request.user!.tenantId;

      const query = `
        INSERT INTO call_logs (tenant_id, user_id, contact_id, direction, status, duration, started_at)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        RETURNING id
      `;
      
      await db.query(query, [
        tenantId, 
        userId, 
        data.contact_id || null, 
        data.direction, 
        data.status, 
        data.duration
      ]);

      return { success: true };
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao salvar chamada.' });
    }
  });
}
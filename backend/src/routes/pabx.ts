import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function pabxRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  // --- TRONCOS (SIP TRUNKS) ---
  
  // Listar Troncos
  app.get('/trunks', async (req, reply) => {
    const tenantId = req.user!.tenantId;
    try {
      const res = await db.query("SELECT * FROM sip_trunks WHERE tenant_id = $1 ORDER BY created_at DESC", [tenantId]);
      return res.rows;
    } catch (err) { return reply.status(500).send(err); }
  });

  // Criar Tronco
  app.post('/trunks', async (req, reply) => {
    const schema = z.object({
      name: z.string(),
      provider_host: z.string(),
      username: z.string(),
      secret: z.string(),
      port: z.number().default(5060)
    });
    const data = schema.parse(req.body);
    const tenantId = req.user!.tenantId;

    try {
      await db.query(
        `INSERT INTO sip_trunks (tenant_id, name, provider_host, username, secret, port) VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenantId, data.name, data.provider_host, data.username, data.secret, data.port]
      );
      return { success: true };
    } catch (err) { return reply.status(500).send(err); }
  });

  // Deletar Tronco
  app.delete('/trunks/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await db.query("DELETE FROM sip_trunks WHERE id = $1 AND tenant_id = $2", [id, req.user!.tenantId]);
    return { success: true };
  });


  // --- RAMAIS (EXTENSIONS) ---

  // Listar Ramais (com dados do usuário)
  app.get('/extensions', async (req, reply) => {
    const tenantId = req.user!.tenantId;
    const query = `
      SELECT e.*, u.name as user_name, u.email as user_email 
      FROM extensions e
      LEFT JOIN users u ON e.user_id = u.id
      WHERE e.tenant_id = $1
      ORDER BY e.extension_number ASC
    `;
    const res = await db.query(query, [tenantId]);
    return res.rows;
  });

  // Criar/Editar Ramal
  app.post('/extensions', async (req, reply) => {
    const schema = z.object({
      user_id: z.string().uuid().optional(),
      extension_number: z.string().min(3),
      sip_password: z.string().min(4)
    });
    const data = schema.parse(req.body);
    const tenantId = req.user!.tenantId;

    try {
      // Verifica duplicidade
      const check = await db.query("SELECT id FROM extensions WHERE tenant_id = $1 AND extension_number = $2", [tenantId, data.extension_number]);
      if (check.rows.length > 0) return reply.status(400).send({ error: 'Ramal já existe.' });

      await db.query(
        `INSERT INTO extensions (tenant_id, user_id, extension_number, sip_password) VALUES ($1, $2, $3, $4)`,
        [tenantId, data.user_id || null, data.extension_number, data.sip_password]
      );
      return { success: true };
    } catch (err) { return reply.status(500).send(err); }
  });

  app.delete('/extensions/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await db.query("DELETE FROM extensions WHERE id = $1 AND tenant_id = $2", [id, req.user!.tenantId]);
    return { success: true };
  });
}
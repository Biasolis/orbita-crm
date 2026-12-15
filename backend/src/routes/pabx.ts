import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function pabxRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get('/trunks', async (req, reply) => {
    const tenantId = req.user!.tenantId;
    try {
      return await prisma.sip_trunks.findMany({ where: { tenant_id: tenantId }, orderBy: { created_at: 'desc' } });
    } catch (err) { return reply.status(500).send(err); }
  });

  app.post('/trunks', async (req, reply) => {
    const data = z.object({ name: z.string(), provider_host: z.string(), username: z.string(), secret: z.string(), port: z.number().default(5060) }).parse(req.body);
    const tenantId = req.user!.tenantId;
    try {
      await prisma.sip_trunks.create({ data: { tenant_id: tenantId, name: data.name, provider_host: data.provider_host, username: data.username, secret: data.secret, port: data.port } });
      return { success: true };
    } catch (err) { return reply.status(500).send(err); }
  });

  app.delete('/trunks/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await prisma.sip_trunks.deleteMany({ where: { id, tenant_id: req.user!.tenantId } });
    return { success: true };
  });

  app.get('/extensions', async (req, reply) => {
    const tenantId = req.user!.tenantId;
    const exts = await prisma.extensions.findMany({ where: { tenant_id: tenantId }, include: { users: { select: { name: true, email: true } } }, orderBy: { extension_number: 'asc' } });
    return exts.map(e => ({ ...e, user_name: e.users?.name, user_email: e.users?.email }));
  });

  app.post('/extensions', async (req, reply) => {
    const data = z.object({ user_id: z.string().uuid().optional(), extension_number: z.string().min(3), sip_password: z.string().min(4) }).parse(req.body);
    const tenantId = req.user!.tenantId;
    try {
      const exists = await prisma.extensions.findFirst({ where: { tenant_id: tenantId, extension_number: data.extension_number } });
      if (exists) return reply.status(400).send({ error: 'Ramal já existe.' });
      await prisma.extensions.create({ data: { tenant_id: tenantId, user_id: data.user_id ?? null, extension_number: data.extension_number, sip_password: data.sip_password } });
      return { success: true };
    } catch (err) { return reply.status(500).send(err); }
  });

  app.delete('/extensions/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await prisma.extensions.deleteMany({ where: { id, tenant_id: req.user!.tenantId } });
    return { success: true };
  });
}

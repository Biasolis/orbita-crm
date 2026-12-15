import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function tenantRoutes(app: FastifyInstance) {

  app.post('/', async (request, reply) => {
    const data = z.object({
      name: z.string().min(3),
      company_legal_name: z.string().optional(),
      company_document: z.string().optional(),
      primary_color: z.string().regex(/^#[0-9A-F]{6}$/i).optional().default('#000000'),
      logo_url: z.string().url().optional(),
    }).parse(request.body);

    try {
      const tenant = await prisma.tenants.create({
        data: {
          name: data.name,
          company_legal_name: data.company_legal_name ?? data.name,
          company_document: data.company_document,
          primary_color: data.primary_color,
          logo_url: data.logo_url,
        },
        select: { id: true, name: true, created_at: true },
      });
      return reply.status(201).send({ message: 'Tenant created successfully', tenant, next_step: 'Create admin user' });
    } catch {
      return reply.status(500).send({ error: 'Internal Server Error' });
    }
  });

  app.register(async (p) => {
    p.addHook('onRequest', authenticate);

    p.get('/current', async (request, reply) => {
      const tenantId = request.user?.tenantId;
      const tenant = await prisma.tenants.findUnique({ where: { id: tenantId } });
      if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });
      return tenant;
    });

    p.put('/current', async (request, reply) => {
      const tenantId = request.user?.tenantId!;
      const data = z.object({
        name: z.string().min(3).optional(),
        company_legal_name: z.string().optional(),
        company_document: z.string().optional(),
        primary_color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
        logo_url: z.string().url().optional().or(z.literal('')),
        chatwoot_url: z.string().url().optional().or(z.literal('')),
        chatwoot_access_token: z.string().optional().or(z.literal('')),
        round_robin_active: z.boolean().optional(),
      }).parse(request.body);

      const updateData: any = {};
      Object.entries(data).forEach(([k, v]) => { if (v !== undefined) updateData[k] = v; });
      if (!Object.keys(updateData).length) return reply.send({ message: 'Nothing to update' });

      try {
        const updated = await prisma.tenants.update({ where: { id: tenantId }, data: updateData });
        return updated;
      } catch {
        return reply.status(500).send({ error: 'Failed to update settings' });
      }
    });
  });
}

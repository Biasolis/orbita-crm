import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function companyRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request) => {
    const tenantId = request.user?.tenantId!;
    const companies = await prisma.companies.findMany({
      where: { tenant_id: tenantId },
      include: { _count: { select: { contacts: true } } },
      orderBy: { name: 'asc' },
    });
    return companies.map(c => ({ ...c, contact_count: c._count.contacts, _count: undefined }));
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      name: z.string().min(2),
      document_number: z.string().optional(),
      website: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    try {
      const company = await prisma.companies.create({ data: { tenant_id: tenantId, ...data } });
      return reply.status(201).send(company);
    } catch {
      return reply.status(500).send({ error: 'Failed to create company' });
    }
  });

  app.put('/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      name: z.string().min(2),
      document_number: z.string().optional(),
      website: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    try {
      const result = await prisma.companies.updateMany({ where: { id, tenant_id: tenantId }, data });
      if (result.count === 0) return reply.status(404).send({ error: 'Company not found' });
      return prisma.companies.findUnique({ where: { id } });
    } catch {
      return reply.status(500).send({ error: 'Failed to update company' });
    }
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    try {
      const linked = await prisma.contacts.count({ where: { company_id: id } });
      if (linked > 0) return reply.status(400).send({ error: 'Cannot delete company with linked contacts.' });

      const result = await prisma.companies.deleteMany({ where: { id, tenant_id: tenantId } });
      if (result.count === 0) return reply.status(404).send({ error: 'Company not found' });
      return { message: 'Company deleted' };
    } catch {
      return reply.status(500).send({ error: 'Failed to delete company' });
    }
  });
}

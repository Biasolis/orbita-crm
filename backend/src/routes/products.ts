import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function productRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request) => {
    const { tenantId } = request.user!;
    const { search } = request.query as { search?: string };

    return prisma.products.findMany({
      where: {
        tenant_id: tenantId,
        ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { description: { contains: search, mode: 'insensitive' } }] } : {}),
      },
      orderBy: { name: 'asc' },
    });
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      name: z.string().min(2),
      description: z.string().optional(),
      price: z.number().min(0),
      active: z.boolean().default(true),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    const product = await prisma.products.create({ data: { tenant_id: tenantId, name: data.name, description: data.description ?? '', price: data.price, active: data.active } });
    return reply.status(201).send(product);
  });

  app.put('/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      price: z.number().optional(),
      active: z.boolean().optional(),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    const result = await prisma.products.updateMany({ where: { id, tenant_id: tenantId }, data });
    if (result.count === 0) return reply.status(404).send({ error: 'Product not found' });
    return prisma.products.findUnique({ where: { id } });
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    const usedInProposals = await prisma.proposal_items.count({ where: { product_id: id } });
    if (usedInProposals > 0) {
      await prisma.products.updateMany({ where: { id, tenant_id: tenantId }, data: { active: false } });
      return { message: 'Produto arquivado (já utilizado em propostas).' };
    }

    const result = await prisma.products.deleteMany({ where: { id, tenant_id: tenantId } });
    if (result.count === 0) return reply.status(404).send({ error: 'Product not found' });
    return { message: 'Deleted successfully' };
  });
}

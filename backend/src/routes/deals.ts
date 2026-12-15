import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';
import { emailService } from '../services/email';

export async function dealRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.post('/', async (request, reply) => {
    const data = z.object({
      title: z.string().min(1),
      contact_id: z.string().uuid(),
      stage_id: z.string().uuid(),
      value: z.number().optional().default(0),
      expected_close_date: z.string().optional(),
      description: z.string().optional(),
      user_id: z.union([z.string().uuid(), z.literal(''), z.null()]).optional(),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    let userId = data.user_id === '' ? null : data.user_id;
    if (request.user?.role === 'agent') userId = request.user.userId;
    else if (!userId) userId = request.user?.userId ?? null;

    try {
      const deal = await prisma.deals.create({
        data: {
          tenant_id: tenantId,
          contact_id: data.contact_id,
          stage_id: data.stage_id,
          title: data.title,
          value: data.value,
          expected_close_date: data.expected_close_date ? new Date(data.expected_close_date) : null,
          description: data.description ?? '',
          user_id: userId,
        },
      });
      return reply.status(201).send(deal);
    } catch {
      return reply.status(500).send({ error: 'Failed to create deal' });
    }
  });

  app.get('/', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';
    const { pipeline_id } = z.object({ pipeline_id: z.string().uuid().optional() }).parse(request.query);

    const where: any = { tenant_id: tenantId };
    if (isAgent) where.user_id = userId;
    if (pipeline_id) where.stages = { pipeline_id };

    try {
      const deals = await prisma.deals.findMany({
        where,
        include: {
          contacts: { select: { name: true } },
          stages: { select: { name: true } },
          users: { select: { name: true, email: true } },
        },
        orderBy: { created_at: 'desc' },
      });
      return deals.map(d => ({
        ...d,
        contact_name: d.contacts?.name,
        stage_name: d.stages?.name,
        user_name: d.users?.name,
        user_email: d.users?.email,
      }));
    } catch {
      return reply.status(500).send({ error: 'Failed to fetch deals' });
    }
  });

  app.put('/:id/move', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { stage_id } = z.object({ stage_id: z.string().uuid() }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (isAgent) where.user_id = userId;

    try {
      const result = await prisma.deals.updateMany({ where, data: { stage_id, updated_at: new Date() } });
      if (result.count === 0) return reply.status(404).send({ error: 'Deal not found or permission denied' });

      const deal = await prisma.deals.findUnique({ where: { id } });

      if (deal?.contact_id) {
        const [stage, contact] = await Promise.all([
          prisma.stages.findUnique({ where: { id: stage_id }, select: { name: true } }),
          prisma.contacts.findUnique({ where: { id: deal.contact_id }, select: { email: true, name: true } }),
        ]);
        if (contact?.email && stage) {
          const emailBody = `<div style="font-family:Arial,sans-serif;padding:20px"><h3>Olá, ${contact.name}!</h3><p>O status do projeto <strong>"${deal.title}"</strong> foi atualizado.</p><p><strong>Nova Etapa:</strong> ${stage.name}</p></div>`;
          emailService.send(tenantId, contact.email, `Atualização: ${deal.title}`, emailBody).catch(() => {});
        }
      }

      return deal;
    } catch {
      return reply.status(500).send({ error: 'Failed to move deal' });
    }
  });

  app.put('/:id', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      title: z.string().min(1).optional(),
      value: z.number().optional(),
      contact_id: z.string().uuid().optional(),
      description: z.string().optional(),
      user_id: z.union([z.string().uuid(), z.literal(''), z.null()]).optional(),
    }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (isAgent) where.user_id = userId;

    try {
      const updateData: any = { updated_at: new Date() };
      if (data.title !== undefined) updateData.title = data.title;
      if (data.value !== undefined) updateData.value = data.value;
      if (data.contact_id !== undefined) updateData.contact_id = data.contact_id;
      if (data.description !== undefined) updateData.description = data.description;
      if (!isAgent && data.user_id !== undefined) updateData.user_id = data.user_id === '' ? null : data.user_id;

      const result = await prisma.deals.updateMany({ where, data: updateData });
      if (result.count === 0) return reply.status(404).send({ error: 'Deal not found or permission denied' });
      return prisma.deals.findUnique({ where: { id } });
    } catch {
      return reply.status(500).send({ error: 'Failed to update deal' });
    }
  });

  app.delete('/:id', async (request, reply) => {
    if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permission denied.' });
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    try {
      const result = await prisma.deals.deleteMany({ where: { id, tenant_id: tenantId } });
      if (result.count === 0) return reply.status(404).send({ error: 'Deal not found' });
      return { message: 'Deal deleted successfully' };
    } catch {
      return reply.status(500).send({ error: 'Failed to delete deal' });
    }
  });

  app.get('/:id/comments', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const dealWhere: any = { id, tenant_id: tenantId };
    if (role === 'agent') dealWhere.user_id = userId;

    const deal = await prisma.deals.findFirst({ where: dealWhere });
    if (!deal) return reply.status(404).send({ error: 'Deal not found' });

    const comments = await prisma.deal_comments.findMany({
      where: { deal_id: id },
      include: { users: { select: { name: true } } },
      orderBy: { created_at: 'asc' },
    });
    return comments.map(c => ({ ...c, user_name: c.users?.name }));
  });

  app.post('/:id/comments', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { content } = z.object({ content: z.string().min(1) }).parse(request.body);

    const dealWhere: any = { id, tenant_id: tenantId };
    if (role === 'agent') dealWhere.user_id = userId;

    const deal = await prisma.deals.findFirst({ where: dealWhere });
    if (!deal) return reply.status(404).send({ error: 'Deal not found' });

    const comment = await prisma.deal_comments.create({
      data: { deal_id: id, user_id: userId, content },
      select: { id: true, content: true, created_at: true },
    });
    return { ...comment, user_name: request.user?.email };
  });
}

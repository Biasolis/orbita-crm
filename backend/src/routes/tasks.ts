import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function taskRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';

    const { status, lead_id, contact_id, search } = z.object({
      status: z.enum(['pending', 'in_progress', 'completed', 'all']).default('pending'),
      lead_id: z.string().uuid().optional(),
      contact_id: z.string().uuid().optional(),
      search: z.string().optional(),
    }).parse(request.query);

    const where: any = { tenant_id: tenantId };
    if (isAgent) where.user_id = userId;
    if (status !== 'all') where.status = status;
    if (lead_id) where.lead_id = lead_id;
    if (contact_id) where.contact_id = contact_id;
    if (search) where.title = { contains: search, mode: 'insensitive' };

    try {
      const tasks = await prisma.tasks.findMany({
        where,
        include: {
          contacts: { select: { name: true } },
          leads: { select: { name: true } },
          users: { select: { name: true } },
        },
        orderBy: [{ due_date: 'asc' }, { created_at: 'desc' }],
      });
      return tasks.map(t => ({ ...t, contact_name: t.contacts?.name, lead_name: t.leads?.name, user_name: t.users?.name }));
    } catch {
      return reply.status(500).send({ error: 'Failed to fetch tasks' });
    }
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      due_date: z.string().optional(),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
      contact_id: z.string().uuid().optional(),
      lead_id: z.string().uuid().optional(),
      status: z.enum(['pending', 'in_progress', 'completed']).default('pending'),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    const userId = request.user?.userId;

    try {
      const task = await prisma.tasks.create({
        data: {
          tenant_id: tenantId,
          user_id: userId,
          title: data.title,
          description: data.description ?? '',
          due_date: data.due_date ? new Date(data.due_date) : null,
          priority: data.priority,
          contact_id: data.contact_id ?? null,
          lead_id: data.lead_id ?? null,
          status: data.status,
        },
      });

      if (data.lead_id) {
        await prisma.lead_logs.create({ data: { lead_id: data.lead_id, user_id: userId, action: 'task_created', details: { title: data.title } } });
      }

      return reply.status(201).send(task);
    } catch {
      return reply.status(500).send({ error: 'Failed to create task' });
    }
  });

  app.put('/:id', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      due_date: z.string().optional(),
      priority: z.enum(['low', 'medium', 'high']),
      contact_id: z.string().uuid().optional(),
      lead_id: z.string().uuid().optional(),
      status: z.enum(['pending', 'in_progress', 'completed']).optional(),
    }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (isAgent) where.user_id = userId;

    try {
      const result = await prisma.tasks.updateMany({
        where,
        data: {
          title: data.title,
          description: data.description ?? '',
          due_date: data.due_date ? new Date(data.due_date) : null,
          priority: data.priority,
          contact_id: data.contact_id ?? null,
          lead_id: data.lead_id ?? null,
          ...(data.status ? { status: data.status } : {}),
        },
      });
      if (result.count === 0) return reply.status(404).send({ error: 'Task not found' });
      return prisma.tasks.findUnique({ where: { id } });
    } catch {
      return reply.status(500).send({ error: 'Failed to update task' });
    }
  });

  app.patch('/:id/status', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { status } = z.object({ status: z.enum(['pending', 'in_progress', 'completed']) }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    try {
      const result = await prisma.tasks.updateMany({ where, data: { status } });
      if (result.count === 0) return reply.status(404).send({ error: 'Task not found' });
      return { id, status };
    } catch {
      return reply.status(500).send({ error: 'Error updating task status' });
    }
  });

  app.delete('/:id', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    try {
      const result = await prisma.tasks.deleteMany({ where });
      if (result.count === 0) return reply.status(404).send({ error: 'Task not found or permission denied' });
      return { message: 'Deleted successfully' };
    } catch {
      return reply.status(500).send({ error: 'Error deleting task' });
    }
  });
}

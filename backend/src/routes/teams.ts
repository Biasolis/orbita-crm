import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function teamRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request) => {
    const tenantId = request.user?.tenantId!;
    const teams = await prisma.teams.findMany({
      where: { tenant_id: tenantId },
      include: {
        users: { select: { name: true } },
        _count: { select: { team_members: true } },
      },
      orderBy: { name: 'asc' },
    });
    return teams.map(t => ({ ...t, created_by_name: t.users?.name, member_count: t._count.team_members }));
  });

  app.get('/:id/members', async (request) => {
    const tenantId = request.user?.tenantId!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const members = await prisma.team_members.findMany({
      where: { team_id: id, users: { tenant_id: tenantId } },
      include: { users: { select: { id: true, name: true, email: true, role: true } } },
      orderBy: { users: { name: 'asc' } },
    });
    return members.map(m => ({ id: m.users!.id, name: m.users!.name, email: m.users!.email, role: m.users!.role, added_at: m.added_at }));
  });

  app.post('/', async (request, reply) => {
    if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

    const data = z.object({ name: z.string().min(2), description: z.string().optional() }).parse(request.body);
    const tenantId = request.user?.tenantId!;
    const userId = request.user?.userId;

    const team = await prisma.teams.create({ data: { tenant_id: tenantId, name: data.name, description: data.description ?? null, created_by: userId } });
    return reply.status(201).send(team);
  });

  app.put('/:id', async (request, reply) => {
    if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({ name: z.string().min(2).optional(), description: z.string().optional() }).parse(request.body);
    const tenantId = request.user?.tenantId!;

    const result = await prisma.teams.updateMany({ where: { id, tenant_id: tenantId }, data: { ...data, updated_at: new Date() } });
    if (result.count === 0) return reply.status(404).send({ error: 'Team not found' });
    return prisma.teams.findUnique({ where: { id } });
  });

  app.delete('/:id', async (request, reply) => {
    if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    const result = await prisma.teams.deleteMany({ where: { id, tenant_id: tenantId } });
    if (result.count === 0) return reply.status(404).send({ error: 'Team not found' });
    return { message: 'Team deleted' };
  });

  app.post('/:id/members', async (request, reply) => {
    if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { user_id } = z.object({ user_id: z.string().uuid() }).parse(request.body);
    const tenantId = request.user?.tenantId!;

    const team = await prisma.teams.findFirst({ where: { id, tenant_id: tenantId } });
    if (!team) return reply.status(404).send({ error: 'Team not found' });

    const user = await prisma.users.findFirst({ where: { id: user_id, tenant_id: tenantId } });
    if (!user) return reply.status(404).send({ error: 'User not found' });

    await prisma.team_members.upsert({
      where: { team_id_user_id: { team_id: id, user_id } },
      create: { team_id: id, user_id },
      update: {},
    });
    return reply.status(201).send({ message: 'Member added' });
  });

  app.delete('/:id/members/:userId', async (request, reply) => {
    if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

    const { id, userId } = z.object({ id: z.string().uuid(), userId: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    const team = await prisma.teams.findFirst({ where: { id, tenant_id: tenantId } });
    if (!team) return reply.status(404).send({ error: 'Team not found' });

    await prisma.team_members.deleteMany({ where: { team_id: id, user_id: userId } });
    return { message: 'Member removed' };
  });
}

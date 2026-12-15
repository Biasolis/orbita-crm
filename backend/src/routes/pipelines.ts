import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function pipelineRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request, reply) => {
    const tenantId = request.user?.tenantId!;
    const userId = request.user?.userId!;
    const role = request.user?.role!;
    const { team_id, owner_id } = request.query as { team_id?: string; owner_id?: string };

    try {
      let pipelines: any[];

      if (['owner', 'admin'].includes(role)) {
        const where: any = { tenant_id: tenantId };
        if (team_id) where.team_id = team_id;
        if (owner_id) where.owner_id = owner_id;

        pipelines = await prisma.pipelines.findMany({
          where,
          include: {
            users: { select: { name: true } },
            teams: { select: { name: true } },
            stages: { orderBy: { order: 'asc' } },
          },
          orderBy: { created_at: 'asc' },
        });
      } else {
        // supervisor/agent: visibilidade restrita
        pipelines = await prisma.$queryRaw(Prisma.sql`
          SELECT p.*, u.name as owner_name, t.name as team_name
          FROM pipelines p
          LEFT JOIN users u ON u.id = p.owner_id
          LEFT JOIN teams t ON t.id = p.team_id
          WHERE p.tenant_id = ${Prisma.raw(`'${tenantId}'`)}
          AND (
            p.visibility = 'all'
            OR p.owner_id = ${Prisma.raw(`'${userId}'`)}
            OR p.team_id IN (SELECT team_id FROM team_members WHERE user_id = ${Prisma.raw(`'${userId}'`)})
          )
          ORDER BY p.created_at ASC
        `);

        for (const pipe of pipelines as any[]) {
          pipe.stages = await prisma.stages.findMany({ where: { pipeline_id: pipe.id }, orderBy: { order: 'asc' } });
        }
        return pipelines;
      }

      return pipelines.map(p => ({
        ...p,
        owner_name: p.users?.name ?? null,
        team_name: p.teams?.name ?? null,
      }));
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Failed to fetch pipelines' });
    }
  });

  app.post('/', async (request, reply) => {
    const role = request.user?.role!;
    if (!['owner', 'admin'].includes(role)) return reply.status(403).send({ error: 'Permissão negada.' });

    const schema = z.object({
      name: z.string().min(1),
      visibility: z.enum(['all', 'team', 'private']).default('all'),
      team_id: z.string().uuid().nullable().optional(),
      owner_id: z.string().uuid().nullable().optional(),
    });

    const data = schema.parse(request.body);
    const tenantId = request.user?.tenantId!;

    const pipeline = await prisma.pipelines.create({
      data: {
        name: data.name,
        visibility: data.visibility,
        team_id: data.team_id ?? null,
        owner_id: data.owner_id ?? null,
        tenant_id: tenantId,
      },
    });
    return pipeline;
  });

  app.put('/:id', async (request, reply) => {
    const role = request.user?.role!;
    if (!['owner', 'admin'].includes(role)) return reply.status(403).send({ error: 'Permissão negada.' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const schema = z.object({
      name: z.string().min(1).optional(),
      visibility: z.enum(['all', 'team', 'private']).optional(),
      team_id: z.string().uuid().nullable().optional(),
      owner_id: z.string().uuid().nullable().optional(),
    });

    const data = schema.parse(request.body);
    const tenantId = request.user?.tenantId!;

    const existing = await prisma.pipelines.findFirst({ where: { id, tenant_id: tenantId } });
    if (!existing) return reply.status(404).send({ error: 'Pipeline not found' });

    const pipeline = await prisma.pipelines.update({ where: { id }, data });
    return pipeline;
  });

  app.delete('/:id', async (request, reply) => {
    const role = request.user?.role!;
    if (!['owner', 'admin'].includes(role)) return reply.status(403).send({ error: 'Permissão negada.' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    const existing = await prisma.pipelines.findFirst({ where: { id, tenant_id: tenantId } });
    if (!existing) return reply.status(404).send({ error: 'Pipeline not found' });

    try {
      await prisma.pipelines.delete({ where: { id } });
      return { message: 'Pipeline deleted' };
    } catch (error: any) {
      if (error.code === 'P2003') return reply.status(400).send({ error: 'Cannot delete pipeline containing deals.' });
      return reply.status(500).send({ error: 'Failed to delete pipeline' });
    }
  });

  app.put('/stages', async (request, reply) => {
    if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permissão negada.' });

    const { stages } = z.object({
      stages: z.array(z.object({ id: z.string().uuid(), name: z.string().min(1), order: z.number() })),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;

    try {
      await prisma.$transaction(
        stages.map(s =>
          prisma.$executeRaw(Prisma.sql`
            UPDATE stages SET name = ${s.name}, "order" = ${s.order}
            FROM pipelines p
            WHERE stages.pipeline_id = p.id AND stages.id = ${Prisma.raw(`'${s.id}'`)} AND p.tenant_id = ${Prisma.raw(`'${tenantId}'`)}
          `)
        )
      );
      return { message: 'Stages updated' };
    } catch {
      return reply.status(500).send({ error: 'Failed to update stages' });
    }
  });

  app.post('/:id/stages', async (request, reply) => {
    if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permissão negada.' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { name } = z.object({ name: z.string().min(1) }).parse(request.body);
    const tenantId = request.user?.tenantId!;

    const pipeline = await prisma.pipelines.findFirst({ where: { id, tenant_id: tenantId } });
    if (!pipeline) return reply.status(404).send({ error: 'Pipeline not found' });

    const max = await prisma.stages.aggregate({ where: { pipeline_id: id }, _max: { order: true } });
    const nextOrder = (max._max.order ?? 0) + 1;

    const stage = await prisma.stages.create({ data: { pipeline_id: id, name, order: nextOrder } });
    return stage;
  });

  app.delete('/stages/:id', async (request, reply) => {
    if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permissão negada.' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    const stage = await prisma.stages.findFirst({ where: { id, pipelines: { tenant_id: tenantId } } });
    if (!stage) return reply.status(404).send({ error: 'Stage not found or permission denied' });

    try {
      await prisma.stages.delete({ where: { id } });
      return { message: 'Stage deleted' };
    } catch (error: any) {
      if (error.code === 'P2003') return reply.status(400).send({ error: 'Cannot delete stage containing deals.' });
      return reply.status(500).send({ error: 'Failed to delete stage' });
    }
  });
}

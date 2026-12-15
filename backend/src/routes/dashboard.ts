import { FastifyInstance } from 'fastify';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/summary', async (request, reply) => {
    const { tenantId, userId, role } = request.user!;
    const isAgent = role === 'agent';

    const userFilter = isAgent ? { user_id: userId } : {};

    try {
      const [activeLeads, pendingTasks, openProposals, pipelineValueAgg, agenda, recentLeads] = await Promise.all([
        prisma.leads.count({ where: { tenant_id: tenantId, status: { in: ['new', 'in_progress'] }, ...userFilter } }),
        prisma.tasks.count({ where: { tenant_id: tenantId, status: 'pending', ...userFilter } }),
        prisma.proposals.count({ where: { tenant_id: tenantId, status: { in: ['draft', 'sent'] }, ...userFilter } }),
        prisma.proposals.aggregate({ where: { tenant_id: tenantId, status: 'sent', ...userFilter }, _sum: { total_amount: true } }),
        prisma.tasks.findMany({
          where: { tenant_id: tenantId, status: 'pending', ...userFilter },
          select: { id: true, title: true, due_date: true, priority: true },
          orderBy: { due_date: 'asc' },
          take: 5,
        }),
        prisma.leads.findMany({
          where: { tenant_id: tenantId, ...userFilter },
          select: { id: true, name: true, company_name: true, status: true, created_at: true },
          orderBy: { created_at: 'desc' },
          take: 5,
        }),
      ]);

      return {
        stats: {
          active_leads: activeLeads,
          pending_tasks: pendingTasks,
          open_proposals: openProposals,
          pipeline_value: Number(pipelineValueAgg._sum.total_amount ?? 0),
        },
        agenda,
        recent_leads: recentLeads,
      };
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Failed to load dashboard' });
    }
  });
}

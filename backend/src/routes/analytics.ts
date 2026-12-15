import { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function analyticsRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/dashboard', async (request, reply) => {
    const { tenantId } = request.user!;

    try {
      const [leadsRaw, proposalsRaw, agentsRaw] = await Promise.all([
        prisma.leads.groupBy({ by: ['status'], where: { tenant_id: tenantId }, _count: { status: true } }),
        prisma.proposals.groupBy({ by: ['status'], where: { tenant_id: tenantId }, _sum: { total_amount: true } }),
        prisma.$queryRaw<{ id: string; name: string; converted_leads: bigint; completed_tasks: bigint }[]>(
          Prisma.sql`
            SELECT u.id, u.name,
              COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'converted') as converted_leads,
              COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') as completed_tasks
            FROM users u
            LEFT JOIN leads l ON l.user_id = u.id AND l.tenant_id = ${tenantId}::uuid
            LEFT JOIN tasks t ON t.user_id = u.id AND t.tenant_id = ${tenantId}::uuid
            WHERE u.tenant_id = ${tenantId}::uuid AND u.role IN ('agent', 'admin', 'owner')
            GROUP BY u.id, u.name
            ORDER BY converted_leads DESC
            LIMIT 5
          `
        ),
      ]);

      const leadCounts = { new: 0, in_progress: 0, converted: 0, lost: 0, total: 0 };
      leadsRaw.forEach(r => {
        const c = r._count.status;
        if (r.status === 'new') leadCounts.new = c;
        if (r.status === 'in_progress') leadCounts.in_progress = c;
        if (r.status === 'converted') leadCounts.converted = c;
        if (r.status === 'lost') leadCounts.lost = c;
        leadCounts.total += c;
      });

      const revenue = { sent: 0, accepted: 0, rejected: 0 };
      proposalsRaw.forEach(r => {
        const val = Number(r._sum.total_amount ?? 0);
        if (r.status === 'sent') revenue.sent = val;
        if (r.status === 'accepted') revenue.accepted = val;
        if (r.status === 'rejected') revenue.rejected = val;
      });

      const conversionRate = leadCounts.total > 0
        ? ((leadCounts.converted / leadCounts.total) * 100).toFixed(1)
        : '0.0';

      return {
        leads: leadCounts,
        revenue,
        conversionRate,
        agents: agentsRaw.map(a => ({ ...a, converted_leads: Number(a.converted_leads), completed_tasks: Number(a.completed_tasks) })),
      };
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Failed to fetch analytics' });
    }
  });
}

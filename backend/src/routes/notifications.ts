import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function notificationRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request) => {
    const { userId, tenantId } = request.user!;
    const { unreadOnly } = request.query as { unreadOnly?: string };

    return prisma.notifications.findMany({
      where: { user_id: userId, tenant_id: tenantId, ...(unreadOnly === 'true' ? { is_read: false } : {}) },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });

  app.patch('/:id/read', async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { userId } = request.user!;
    await prisma.notifications.updateMany({ where: { id, user_id: userId }, data: { is_read: true } });
    return { success: true };
  });

  app.patch('/read-all', async (request) => {
    const { userId, tenantId } = request.user!;
    await prisma.notifications.updateMany({ where: { user_id: userId, tenant_id: tenantId, is_read: false }, data: { is_read: true } });
    return { success: true };
  });
}

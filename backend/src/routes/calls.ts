import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function callRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request, reply) => {
    const { userId, tenantId } = request.user!;
    try {
      const logs = await prisma.call_logs.findMany({
        where: { tenant_id: tenantId, OR: [{ user_id: userId }, { user_id: null }] },
        include: { contacts: { select: { id: true, name: true, phone: true } } },
        orderBy: { started_at: 'desc' },
        take: 50,
      });
      return logs.map(l => ({ ...l, contact_id: l.contacts?.id, contact_name: l.contacts?.name, contact_phone: l.contacts?.phone, dialed_number: l.phone_number }));
    } catch {
      return reply.status(500).send({ error: 'Erro ao buscar histórico.' });
    }
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      direction: z.enum(['inbound', 'outbound']),
      status: z.enum(['answered', 'missed', 'failed']),
      duration: z.number().default(0),
      contact_id: z.string().uuid().optional(),
      phone_number: z.string().optional(),
    }).parse(request.body);

    const { userId, tenantId } = request.user!;

    try {
      let contactId = data.contact_id ?? null;

      if (!contactId && data.phone_number) {
        const clean = data.phone_number.replace(/\D/g, '');
        const contacts = await prisma.$queryRaw<{ id: string }[]>(
          Prisma.sql`SELECT id FROM contacts WHERE tenant_id = ${tenantId}::uuid AND (regexp_replace(phone,'\\D','','g') LIKE ${`%${clean}%`} OR regexp_replace(mobile,'\\D','','g') LIKE ${`%${clean}%`}) LIMIT 1`
        );
        if (contacts.length > 0) contactId = contacts[0].id;
      }

      await prisma.call_logs.create({ data: { tenant_id: tenantId, user_id: userId, contact_id: contactId, direction: data.direction, status: data.status, duration: data.duration, started_at: new Date(), phone_number: data.phone_number } });
      return { success: true };
    } catch {
      return reply.status(500).send({ error: 'Erro ao salvar chamada.' });
    }
  });
}

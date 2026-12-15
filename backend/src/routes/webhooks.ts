import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';

export async function webhookRoutes(app: FastifyInstance) {

  app.post('/chatwoot/:token', async (request, reply) => {
    const { token } = z.object({ token: z.string().uuid() }).parse(request.params);
    const payload = z.object({
      event: z.string(),
      name: z.string().optional(),
      email: z.string().optional(),
      phone_number: z.string().optional(),
      sender: z.any().optional(),
    }).passthrough().parse(request.body);

    try {
      const tenant = await prisma.tenants.findFirst({ where: { webhook_token: token }, select: { id: true } });
      if (!tenant) return reply.status(403).send({ error: 'Invalid Webhook Token' });

      const tenantId = tenant.id;

      if (payload.event === 'contact_created' || payload.event === 'contact_updated') {
        const name = (payload as any).name || (payload as any).sender?.name || 'Sem Nome';
        const email = (payload as any).email || (payload as any).sender?.email;
        const phone = (payload as any).phone_number || (payload as any).sender?.phone_number;

        let existing = null;
        if (email) existing = await prisma.contacts.findFirst({ where: { email, tenant_id: tenantId } });
        if (!existing && phone) existing = await prisma.contacts.findFirst({ where: { mobile: phone, tenant_id: tenantId } });

        if (!existing) {
          await prisma.contacts.create({ data: { tenant_id: tenantId, name, email: email ?? null, mobile: phone ?? null, custom_attributes: { source: 'Chatwoot Webhook' } } });
        }
      }

      return reply.status(200).send({ received: true });
    } catch (error) {
      console.error('[Webhook Error]', error);
      return reply.status(200).send({ error: 'Processing failed' });
    }
  });
}

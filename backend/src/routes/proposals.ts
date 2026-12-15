import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';
import { emailService } from '../services/email';

export async function proposalRoutes(app: FastifyInstance) {

  // ── Rota pública ──────────────────────────────────────────────────────────────
  app.get('/:id/public', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const proposal = await prisma.proposals.findUnique({
      where: { id },
      include: {
        tenants: { select: { name: true, logo_url: true, primary_color: true, company_legal_name: true, company_document: true } },
        contacts: { select: { name: true, email: true } },
        users: { select: { name: true, email: true } },
        proposal_items: { orderBy: { id: 'asc' } },
      },
    });
    if (!proposal) return reply.status(404).send({ error: 'Proposta não encontrada.' });
    return { ...proposal, tenant_name: proposal.tenants?.name, contact_name: proposal.contacts?.name, user_name: proposal.users?.name, items: proposal.proposal_items };
  });

  app.post('/:id/public/accept', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const p = await prisma.proposals.findUnique({ where: { id }, select: { status: true } });
    if (!p) return reply.status(404).send({ error: 'Not found' });
    if (['accepted', 'rejected'].includes(p.status!)) return reply.status(400).send({ error: 'Proposta já foi respondida.' });
    await prisma.proposals.update({ where: { id }, data: { status: 'accepted', updated_at: new Date() } });
    return { message: 'Proposta aceita com sucesso!' };
  });

  app.post('/:id/public/reject', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const p = await prisma.proposals.findUnique({ where: { id }, select: { status: true } });
    if (!p) return reply.status(404).send({ error: 'Not found' });
    if (['accepted', 'rejected'].includes(p.status!)) return reply.status(400).send({ error: 'Proposta já foi respondida.' });
    await prisma.proposals.update({ where: { id }, data: { status: 'rejected', updated_at: new Date() } });
    return { message: 'Proposta rejeitada.' };
  });

  // ── Rotas protegidas ──────────────────────────────────────────────────────────
  app.register(async (p) => {
    p.addHook('onRequest', authenticate);

    p.get('/', async (request) => {
      const { tenantId, role, userId } = request.user!;
      const where: any = { tenant_id: tenantId };
      if (role === 'agent') where.user_id = userId;

      const proposals = await prisma.proposals.findMany({
        where,
        include: { contacts: { select: { name: true } }, deals: { select: { title: true } } },
        orderBy: { created_at: 'desc' },
      });
      return proposals.map(pr => ({ ...pr, contact_name: pr.contacts?.name, deal_title: pr.deals?.title }));
    });

    p.post('/', async (request, reply) => {
      const data = z.object({
        title: z.string().min(1),
        deal_id: z.string().uuid().optional(),
        contact_id: z.string().uuid().optional(),
        valid_until: z.string().optional(),
        notes: z.string().optional(),
        items: z.array(z.object({
          product_id: z.string().uuid().optional(),
          description: z.string().min(1),
          quantity: z.number().min(0.1),
          unit_price: z.number().min(0),
        })).min(1),
      }).parse(request.body);

      const tenantId = request.user?.tenantId!;
      const userId = request.user?.userId;
      const totalAmount = data.items.reduce((acc, i) => acc + i.quantity * i.unit_price, 0);

      try {
        const proposal = await prisma.$transaction(async (tx) => {
          const p = await tx.proposals.create({
            data: {
              tenant_id: tenantId, user_id: userId,
              deal_id: data.deal_id ?? null, contact_id: data.contact_id ?? null,
              title: data.title, valid_until: data.valid_until ? new Date(data.valid_until) : null,
              notes: data.notes ?? '', total_amount: totalAmount, status: 'draft',
            },
          });
          for (const item of data.items) {
            await tx.proposal_items.create({
              data: { proposal_id: p.id, product_id: item.product_id ?? null, description: item.description, quantity: item.quantity, unit_price: item.unit_price, total_price: item.quantity * item.unit_price },
            });
          }
          return p;
        });
        return reply.status(201).send({ message: 'Proposta criada', id: proposal.id });
      } catch {
        return reply.status(500).send({ error: 'Falha ao criar proposta' });
      }
    });

    p.patch('/:id/status', async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const { status } = z.object({ status: z.enum(['draft', 'sent', 'accepted', 'rejected']) }).parse(request.body);
      const { tenantId } = request.user!;

      try {
        const proposal = await prisma.proposals.update({
          where: { id },
          data: { status, updated_at: new Date() },
        });

        if (status === 'sent' && proposal.contact_id) {
          const contact = await prisma.contacts.findUnique({ where: { id: proposal.contact_id }, select: { email: true, name: true } });
          if (contact?.email) {
            const link = `${process.env.FRONTEND_URL || 'http://localhost:3001'}/proposal/${proposal.id}`;
            const html = `<div style="font-family:Arial,sans-serif;padding:20px"><h2>Olá, ${contact.name}!</h2><p>Nova proposta: <strong>${proposal.title}</strong> — R$ ${Number(proposal.total_amount).toFixed(2)}</p><a href="${link}" style="background:#2563eb;color:white;padding:10px 20px;text-decoration:none;border-radius:5px">Ver Proposta</a></div>`;
            emailService.send(tenantId, contact.email, `Nova Proposta: ${proposal.title}`, html).catch(() => {});
          }
        }
        return proposal;
      } catch {
        return reply.status(500).send({ error: 'Erro ao atualizar status.' });
      }
    });

    p.delete('/:id', async (request, reply) => {
      if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permissão negada.' });
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const tenantId = request.user?.tenantId!;

      const result = await prisma.proposals.deleteMany({ where: { id, tenant_id: tenantId } });
      if (result.count === 0) return reply.status(404).send({ error: 'Proposta não encontrada.' });
      return { message: 'Deletada com sucesso.' };
    });
  });
}

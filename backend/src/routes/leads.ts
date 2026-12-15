import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function leadRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/pool', async (request) => {
    const { tenantId } = request.user!;
    return prisma.leads.findMany({ where: { tenant_id: tenantId, status: 'new', user_id: null }, orderBy: { created_at: 'desc' } });
  });

  app.get('/mine', async (request) => {
    const { tenantId, userId } = request.user!;
    return prisma.leads.findMany({ where: { tenant_id: tenantId, user_id: userId, status: 'in_progress' }, orderBy: { captured_at: 'desc' } });
  });

  app.get('/converted', async (request) => {
    const { tenantId } = request.user!;
    return prisma.leads.findMany({ where: { tenant_id: tenantId, status: 'converted' }, orderBy: { converted_at: 'desc' } });
  });

  app.get('/lost', async (request) => {
    const { tenantId } = request.user!;
    return prisma.leads.findMany({ where: { tenant_id: tenantId, status: 'lost' }, orderBy: { created_at: 'desc' } });
  });

  app.get('/:id/logs', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { tenantId } = request.user!;

    const lead = await prisma.leads.findFirst({ where: { id, tenant_id: tenantId } });
    if (!lead) return reply.status(404).send({ error: 'Lead not found' });

    const logs = await prisma.lead_logs.findMany({
      where: { lead_id: id },
      include: { users: { select: { name: true } } },
      orderBy: { created_at: 'desc' },
    });
    return logs.map(l => ({ ...l, user_name: l.users?.name }));
  });

  app.post('/:id/claim', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { tenantId, userId } = request.user!;

    try {
      const result = await prisma.leads.updateMany({
        where: { id, tenant_id: tenantId, user_id: null },
        data: { user_id: userId, status: 'in_progress', captured_at: new Date() },
      });
      if (result.count === 0) return reply.status(409).send({ error: 'Este lead já foi pego ou não está disponível.' });

      await prisma.lead_logs.create({ data: { lead_id: id, user_id: userId, action: 'claimed' } });
      const lead = await prisma.leads.findUnique({ where: { id } });
      return { message: 'Lead capturado com sucesso!', lead };
    } catch {
      return reply.status(500).send({ error: 'Failed to claim lead' });
    }
  });

  app.post('/:id/lose', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { reason } = z.object({ reason: z.string().min(1) }).parse(request.body);
    const { tenantId, userId, role } = request.user!;

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    const result = await prisma.leads.updateMany({ where, data: { status: 'lost', loss_reason: reason } });
    if (result.count === 0) return reply.status(404).send({ error: 'Lead not found or permission denied' });

    await prisma.lead_logs.create({ data: { lead_id: id, user_id: userId, action: 'lost', details: { reason } } });
    return { message: 'Lead marked as lost' };
  });

  app.post('/:id/convert', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { tenantId, userId, role } = request.user!;

    const leadWhere: any = { id, tenant_id: tenantId };
    if (role === 'agent') leadWhere.user_id = userId;

    try {
      const result = await prisma.$transaction(async (tx) => {
        const lead = await tx.leads.findFirst({ where: leadWhere });
        if (!lead) throw new Error('Lead not found or permission denied');
        if (lead.status === 'converted') throw new Error('Lead already converted');

        let companyId: string | null = null;
        if (lead.company_name) {
          const company = await tx.companies.create({ data: { tenant_id: tenantId, user_id: userId, name: lead.company_name, website: lead.website, address: lead.address } });
          companyId = company.id;
        }

        const contact = await tx.contacts.create({
          data: { tenant_id: tenantId, user_id: userId, name: lead.name, email: lead.email, phone: lead.phone, mobile: lead.mobile, company_id: companyId, address: lead.address },
        });

        await tx.leads.update({ where: { id }, data: { status: 'converted', converted_at: new Date() } });
        await tx.lead_logs.create({ data: { lead_id: id, user_id: userId, action: 'converted', details: { contact_id: contact.id } } });

        return { contact_id: contact.id, company_id: companyId };
      });

      return { message: 'Lead converted successfully', ...result };
    } catch (error: any) {
      return reply.status(500).send({ error: error.message || 'Failed to convert lead' });
    }
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      name: z.string().min(2),
      email: z.string().email().optional().or(z.literal('')),
      phone: z.string().optional(),
      mobile: z.string().optional(),
      company_name: z.string().optional(),
      position: z.string().optional(),
      website: z.string().optional(),
      address: z.string().optional(),
      source: z.string().optional(),
      notes: z.string().optional(),
    }).parse(request.body);

    const { tenantId, userId } = request.user!;

    try {
      const lead = await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenants.findUnique({ where: { id: tenantId }, select: { round_robin_active: true } });
        const isRR = tenant?.round_robin_active === true;

        let assignedUserId: string | null = null;
        let status = 'new';
        let capturedAt: Date | null = null;

        if (isRR) {
          // FOR UPDATE SKIP LOCKED needs raw SQL
          const agents = await tx.$queryRaw<{ id: string }[]>(
            Prisma.sql`SELECT id FROM users WHERE tenant_id = ${tenantId}::uuid AND role IN ('agent','admin','owner') ORDER BY last_lead_assigned_at ASC NULLS FIRST LIMIT 1 FOR UPDATE SKIP LOCKED`
          );
          if (agents.length > 0) {
            assignedUserId = agents[0].id;
            status = 'in_progress';
            capturedAt = new Date();
            await tx.users.update({ where: { id: assignedUserId }, data: { last_lead_assigned_at: new Date() } });
          }
        }

        const lead = await tx.leads.create({
          data: {
            tenant_id: tenantId,
            user_id: assignedUserId,
            status,
            captured_at: capturedAt,
            name: data.name,
            email: data.email || null,
            phone: data.phone,
            mobile: data.mobile,
            company_name: data.company_name,
            position: data.position,
            website: data.website,
            address: data.address,
            source: data.source,
          },
        });

        await tx.lead_logs.create({ data: { lead_id: lead.id, user_id: userId, action: 'created', details: { source: 'manual' } } });

        if (assignedUserId) {
          await tx.lead_logs.create({ data: { lead_id: lead.id, user_id: assignedUserId, action: 'claimed', details: { method: 'round_robin_auto' } } });
          await tx.notifications.create({ data: { tenant_id: tenantId, user_id: assignedUserId, title: 'Novo Lead Atribuído 🚀', message: 'Você recebeu um novo lead via distribuição automática.', link: '/dashboard/leads/mine' } });
        }

        return lead;
      });

      return reply.status(201).send(lead);
    } catch {
      return reply.status(500).send({ error: 'Failed to create lead' });
    }
  });

  app.post('/import', async (request, reply) => {
    if (request.user!.role === 'agent') return reply.status(403).send({ error: 'Apenas administradores podem importar leads.' });

    const { leads } = z.object({
      leads: z.array(z.object({
        name: z.string().min(1),
        email: z.string().optional(),
        phone: z.string().optional(),
        mobile: z.string().optional(),
        company_name: z.string().optional(),
        position: z.string().optional(),
        address: z.string().optional(),
        website: z.string().optional(),
        source: z.string().optional(),
      })),
    }).parse(request.body);

    const { tenantId } = request.user!;
    let insertedCount = 0;

    try {
      await prisma.$transaction(async (tx) => {
        for (const lead of leads) {
          if (lead.email) {
            const exists = await tx.leads.findFirst({ where: { email: lead.email, tenant_id: tenantId } });
            if (exists) continue;
          }
          await tx.leads.create({ data: { tenant_id: tenantId, user_id: null, status: 'new', name: lead.name, email: lead.email ?? null, phone: lead.phone ?? null, mobile: lead.mobile ?? null, company_name: lead.company_name ?? null, position: lead.position ?? null, address: lead.address ?? null, website: lead.website ?? null, source: lead.source ?? 'Importado via CSV' } });
          insertedCount++;
        }
      });
      return { message: 'Import successful', count: insertedCount };
    } catch {
      return reply.status(500).send({ error: 'Failed to import leads' });
    }
  });

  app.put('/:id', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      name: z.string().optional(),
      email: z.string().optional(),
      phone: z.string().optional(),
      mobile: z.string().optional(),
      company_name: z.string().optional(),
      position: z.string().optional(),
      website: z.string().optional(),
      address: z.string().optional(),
      notes: z.string().optional(),
    }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    const updateData: any = {};
    Object.entries(data).forEach(([k, v]) => { if (v !== undefined) updateData[k] = v; });
    if (!Object.keys(updateData).length) return reply.send({ message: 'No changes' });

    const result = await prisma.leads.updateMany({ where, data: updateData });
    if (result.count === 0) return reply.status(404).send({ error: 'Lead not found or permission denied' });
    return prisma.leads.findUnique({ where: { id } });
  });

  app.delete('/:id', async (request, reply) => {
    if (request.user!.role === 'agent') return reply.status(403).send({ error: 'Vendedores não podem excluir leads.' });
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { tenantId } = request.user!;
    await prisma.leads.deleteMany({ where: { id, tenant_id: tenantId } });
    return { message: 'Deleted' };
  });
}

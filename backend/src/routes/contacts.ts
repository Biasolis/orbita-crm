import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function contactRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.get('/', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const isAgent = role === 'agent';

    const { page, limit, search } = z.object({
      page: z.string().transform(Number).default('1'),
      limit: z.string().transform(Number).default('50'),
      search: z.string().optional(),
    }).parse(request.query);

    const offset = (page - 1) * limit;

    const where: any = { tenant_id: tenantId };
    if (isAgent) where.user_id = userId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.contacts.findMany({
        where,
        include: { companies: { select: { name: true } } },
        orderBy: { created_at: 'desc' },
        skip: offset,
        take: limit,
      }),
      prisma.contacts.count({ where }),
    ]);

    return reply.send({
      data: data.map(c => ({ ...c, company_name: c.companies?.name ?? null })),
      page, limit, total,
    });
  });

  app.get('/:id/summary', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    const contact = await prisma.contacts.findFirst({
      where,
      include: { companies: { select: { name: true } } },
    });
    if (!contact) return reply.status(404).send({ error: 'Contact not found' });

    const [deals, tasks] = await Promise.all([
      prisma.deals.findMany({
        where: { contact_id: id },
        include: { stages: { select: { name: true } } },
        orderBy: { created_at: 'desc' },
      }),
      prisma.tasks.findMany({ where: { contact_id: id }, orderBy: { due_date: 'asc' } }),
    ]);

    return { contact: { ...contact, company_name: contact.companies?.name }, deals, tasks };
  });

  app.post('/', async (request, reply) => {
    const data = z.object({
      name: z.string().min(2),
      email: z.string().email().optional().or(z.literal('')),
      phone: z.string().optional(),
      mobile: z.string().optional(),
      document_number: z.string().optional(),
      company_id: z.string().uuid().optional().or(z.literal('')),
      zip_code: z.string().optional(),
      address: z.string().optional(),
      number: z.string().optional(),
      neighborhood: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      custom_attributes: z.record(z.any()).optional().default({}),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    const userId = request.user?.userId;

    try {
      const tenant = await prisma.tenants.findUnique({ where: { id: tenantId }, include: { plans: { select: { max_contacts: true } } } });
      if (tenant?.plans?.max_contacts) {
        const count = await prisma.contacts.count({ where: { tenant_id: tenantId } });
        if (count >= tenant.plans.max_contacts) {
          return reply.status(403).send({ error: `Limite de contatos atingido. Atualize seu plano.` });
        }
      }

      const contact = await prisma.contacts.create({
        data: {
          tenant_id: tenantId,
          user_id: userId,
          name: data.name,
          email: data.email || null,
          phone: data.phone,
          mobile: data.mobile,
          document_number: data.document_number,
          company_id: data.company_id || null,
          zip_code: data.zip_code,
          address: data.address,
          number: data.number,
          neighborhood: data.neighborhood,
          city: data.city,
          state: data.state,
          custom_attributes: data.custom_attributes,
        },
      });
      return reply.status(201).send(contact);
    } catch {
      return reply.status(500).send({ error: 'Internal Server Error' });
    }
  });

  app.post('/import', async (request, reply) => {
    const { contacts } = z.object({
      contacts: z.array(z.object({
        name: z.string().min(1),
        email: z.string().optional(),
        phone: z.string().optional(),
        mobile: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
      })),
    }).parse(request.body);

    const tenantId = request.user?.tenantId!;
    const userId = request.user?.userId;
    let insertedCount = 0;

    try {
      await prisma.$transaction(async (tx) => {
        for (const c of contacts) {
          if (c.email) {
            const exists = await tx.contacts.findFirst({ where: { email: c.email, tenant_id: tenantId } });
            if (exists) continue;
          }
          await tx.contacts.create({ data: { tenant_id: tenantId, user_id: userId, name: c.name, email: c.email ?? null, phone: c.phone ?? null, mobile: c.mobile ?? null, city: c.city ?? null, state: c.state ?? null } });
          insertedCount++;
        }
      });
      return { message: 'Import successful', count: insertedCount };
    } catch {
      return reply.status(500).send({ error: 'Failed to import contacts' });
    }
  });

  app.put('/:id', async (request, reply) => {
    const { tenantId, role, userId } = request.user!;
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      name: z.string().min(2),
      email: z.string().email().optional().or(z.literal('')),
      phone: z.string().optional(),
      mobile: z.string().optional(),
      document_number: z.string().optional(),
      company_id: z.string().uuid().optional().or(z.literal('')),
      city: z.string().optional(),
      state: z.string().optional(),
    }).parse(request.body);

    const where: any = { id, tenant_id: tenantId };
    if (role === 'agent') where.user_id = userId;

    try {
      const result = await prisma.contacts.updateMany({
        where,
        data: { ...data, email: data.email || null, company_id: data.company_id || null },
      });
      if (result.count === 0) return reply.status(404).send({ error: 'Contact not found or permission denied' });
      return prisma.contacts.findUnique({ where: { id } });
    } catch {
      return reply.status(500).send({ error: 'Failed to update contact' });
    }
  });

  app.delete('/:id', async (request, reply) => {
    if (request.user?.role === 'agent') return reply.status(403).send({ error: 'Permission denied.' });

    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenantId = request.user?.tenantId!;

    try {
      const result = await prisma.contacts.deleteMany({ where: { id, tenant_id: tenantId } });
      if (result.count === 0) return reply.status(404).send({ error: 'Contact not found' });
      return { message: 'Contact deleted' };
    } catch {
      return reply.status(500).send({ error: 'Failed to delete contact' });
    }
  });
}

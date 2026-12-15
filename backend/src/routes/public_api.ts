import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/client';

export async function publicApiRoutes(app: FastifyInstance) {

  app.post('/register-tenant', async (request, reply) => {
    const data = z.object({
      company_name: z.string().min(2),
      user_name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      plan_id: z.string().uuid().optional(),
    }).parse(request.body);

    try {
      const existing = await prisma.users.findUnique({ where: { email: data.email } });
      if (existing) return reply.status(409).send({ error: 'Email already registered' });

      let planId = data.plan_id;
      if (!planId) {
        const cheapest = await prisma.plans.findFirst({ orderBy: { price: 'asc' }, select: { id: true } });
        if (cheapest) planId = cheapest.id;
      }

      const hash = await bcrypt.hash(data.password, 10);

      const result = await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenants.create({ data: { name: data.company_name, plan_id: planId ?? null, status: 'active' } });

        const pipeline = await tx.pipelines.create({ data: { tenant_id: tenant.id, name: 'Funil de Vendas' } });

        const stages = [
          { name: 'Novo Lead', order: 1 },
          { name: 'Em Contato', order: 2 },
          { name: 'Proposta Enviada', order: 3 },
          { name: 'Negociação', order: 4 },
          { name: 'Fechado (Ganho)', order: 5 },
          { name: 'Perdido', order: 6 },
        ];
        for (const s of stages) {
          await tx.stages.create({ data: { pipeline_id: pipeline.id, name: s.name, order: s.order } });
        }

        await tx.users.create({ data: { tenant_id: tenant.id, name: data.user_name, email: data.email, password_hash: hash, role: 'owner', is_super_admin: false } });

        return { tenant_id: tenant.id };
      });

      return reply.status(201).send({ message: 'Account created successfully', ...result, redirect_url: '/login' });
    } catch (error: any) {
      console.error(error);
      return reply.status(500).send({ error: error.message || 'Registration failed' });
    }
  });
}

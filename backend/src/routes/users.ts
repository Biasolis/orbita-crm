import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function userRoutes(app: FastifyInstance) {

  // ── Rota pública: criação de usuário (sign-up / provisionamento) ──────────────
  app.post('/', async (request, reply) => {
    const data = z.object({
      tenant_id: z.string().uuid(),
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      role: z.enum(['owner', 'admin', 'supervisor', 'agent', 'user']).default('user'),
      chatwoot_user_id: z.number().optional(),
    }).parse(request.body);

    try {
      const existing = await prisma.users.findUnique({ where: { email: data.email } });
      if (existing) return reply.status(409).send({ error: 'User with this email already exists' });

      const hash = await bcrypt.hash(data.password, 10);
      const user = await prisma.users.create({
        data: { tenant_id: data.tenant_id, name: data.name, email: data.email, password_hash: hash, role: data.role, chatwoot_user_id: data.chatwoot_user_id ?? null },
        select: { id: true, name: true, email: true, role: true, created_at: true },
      });
      return reply.status(201).send({ message: 'User created successfully', user });
    } catch (error: any) {
      console.error(error);
      if (error.code === 'P2003') return reply.status(400).send({ error: 'Invalid tenant_id.' });
      return reply.status(500).send({ error: 'Internal Server Error' });
    }
  });

  // ── Rotas protegidas ──────────────────────────────────────────────────────────
  app.register(async (p) => {
    p.addHook('onRequest', authenticate);

    p.get('/me', async (request, reply) => {
      const { userId } = request.user!;
      const user = await prisma.users.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, role: true, created_at: true, last_lead_assigned_at: true },
      });
      if (!user) return reply.status(404).send({ error: 'User not found' });
      return user;
    });

    p.put('/me', async (request, reply) => {
      const { userId } = request.user!;
      const data = z.object({
        name: z.string().min(2).optional(),
        email: z.string().email().optional(),
        password: z.string().min(6).optional(),
        current_password: z.string().optional(),
      }).parse(request.body);

      try {
        if (data.password) {
          if (!data.current_password) return reply.status(400).send({ error: 'Senha atual é obrigatória.' });
          const user = await prisma.users.findUnique({ where: { id: userId }, select: { password_hash: true } });
          const valid = await bcrypt.compare(data.current_password, user!.password_hash);
          if (!valid) return reply.status(403).send({ error: 'Senha atual incorreta.' });
        }

        const updateData: any = {};
        if (data.name) updateData.name = data.name;
        if (data.email) updateData.email = data.email;
        if (data.password) updateData.password_hash = await bcrypt.hash(data.password, 10);

        if (!Object.keys(updateData).length) return reply.send({ message: 'No changes' });

        const updated = await prisma.users.update({ where: { id: userId }, data: updateData, select: { id: true, name: true, email: true } });
        return updated;
      } catch (error: any) {
        if (error.code === 'P2002') return reply.status(409).send({ error: 'Email já está em uso.' });
        return reply.status(500).send({ error: 'Failed to update profile' });
      }
    });

    p.get('/', async (request, reply) => {
      const tenantId = request.user?.tenantId;
      const users = await prisma.users.findMany({
        where: { tenant_id: tenantId },
        select: { id: true, name: true, email: true, role: true, created_at: true },
        orderBy: { name: 'asc' },
      });
      return users;
    });

    p.post('/invite', async (request, reply) => {
      if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied.' });

      const data = z.object({
        name: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(6),
        role: z.enum(['admin', 'supervisor', 'agent']).default('agent'),
      }).parse(request.body);

      const tenantId = request.user?.tenantId!;

      try {
        // Check plan user limit
        const tenant = await prisma.tenants.findUnique({ where: { id: tenantId }, include: { plans: { select: { max_users: true } } } });
        if (tenant?.plans?.max_users) {
          const count = await prisma.users.count({ where: { tenant_id: tenantId } });
          if (count >= tenant.plans.max_users) return reply.status(403).send({ error: 'Limite de usuários atingido.' });
        }

        const existing = await prisma.users.findUnique({ where: { email: data.email } });
        if (existing) return reply.status(409).send({ error: 'Email already used.' });

        const hash = await bcrypt.hash(data.password, 10);
        const user = await prisma.users.create({
          data: { tenant_id: tenantId, name: data.name, email: data.email, password_hash: hash, role: data.role },
          select: { id: true, name: true, email: true, role: true, created_at: true },
        });
        return reply.status(201).send(user);
      } catch {
        return reply.status(500).send({ error: 'Failed to add member' });
      }
    });

    p.put('/:id', async (request, reply) => {
      if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const data = z.object({
        name: z.string().min(2).optional(),
        email: z.string().email().optional(),
        role: z.enum(['admin', 'supervisor', 'agent']).optional(),
        password: z.string().min(6).optional(),
      }).parse(request.body);

      const tenantId = request.user?.tenantId;

      try {
        const updateData: any = {};
        if (data.name) updateData.name = data.name;
        if (data.email) updateData.email = data.email;
        if (data.role) updateData.role = data.role;
        if (data.password) updateData.password_hash = await bcrypt.hash(data.password, 10);

        if (!Object.keys(updateData).length) return reply.send({ message: 'No changes' });

        const updated = await prisma.users.updateMany({
          where: { id, tenant_id: tenantId },
          data: updateData,
        });
        if (updated.count === 0) return reply.status(404).send({ error: 'User not found' });
        return prisma.users.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true } });
      } catch {
        return reply.status(500).send({ error: 'Failed to update user' });
      }
    });

    p.delete('/:id', async (request, reply) => {
      if (!['owner', 'admin'].includes(request.user?.role!)) return reply.status(403).send({ error: 'Permission denied' });

      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      if (id === request.user?.userId) return reply.status(400).send({ error: 'Cannot delete yourself' });

      const tenantId = request.user?.tenantId;
      try {
        const result = await prisma.users.deleteMany({ where: { id, tenant_id: tenantId } });
        if (result.count === 0) return reply.status(404).send({ error: 'User not found' });
        return { message: 'User removed successfully' };
      } catch {
        return reply.status(500).send({ error: 'Failed to remove user' });
      }
    });
  });
}

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function chatRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request, reply) => {
    const { userId, tenantId } = request.user!;
    try {
      const rows = await prisma.$queryRaw<any[]>(Prisma.sql`
        SELECT
          cg.id, cg.name, cg.is_private, cg.created_at, cg.created_by,
          (SELECT row_to_json(u) FROM (SELECT u.id, u.name, u.email FROM chat_members cm2 JOIN users u ON u.id = cm2.user_id WHERE cm2.group_id = cg.id AND cm2.user_id != ${userId}::uuid LIMIT 1) u) as other_user,
          (SELECT content FROM chat_messages m WHERE m.group_id = cg.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
          (SELECT created_at FROM chat_messages m WHERE m.group_id = cg.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at
        FROM chat_groups cg
        JOIN chat_members cm ON cm.group_id = cg.id
        WHERE cm.user_id = ${userId}::uuid AND cg.tenant_id = ${tenantId}::uuid
        ORDER BY last_message_at DESC NULLS LAST
      `);
      return rows;
    } catch {
      return reply.status(500).send({ error: 'Erro ao listar conversas' });
    }
  });

  app.get('/:groupId/messages', async (request, reply) => {
    const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
    try {
      const messages = await prisma.chat_messages.findMany({
        where: { group_id: groupId },
        include: { users: { select: { name: true } } },
        orderBy: { created_at: 'asc' },
        take: 100,
      });
      return messages.map(m => ({ id: m.id, content: m.content, created_at: m.created_at, sender_id: m.sender_id, sender_name: m.users?.name }));
    } catch {
      return reply.status(500).send({ error: 'Erro ao buscar mensagens' });
    }
  });

  app.post('/private', async (request, reply) => {
    const { targetUserId } = z.object({ targetUserId: z.string().uuid() }).parse(request.body);
    const { userId, tenantId } = request.user!;
    try {
      const existing = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT cg.id FROM chat_groups cg
        JOIN chat_members cm1 ON cm1.group_id = cg.id AND cm1.user_id = ${userId}::uuid
        JOIN chat_members cm2 ON cm2.group_id = cg.id AND cm2.user_id = ${targetUserId}::uuid
        WHERE cg.is_private = TRUE AND cg.tenant_id = ${tenantId}::uuid LIMIT 1
      `);
      if (existing.length > 0) return { id: existing[0].id };

      const result = await prisma.$transaction(async (tx) => {
        const group = await tx.chat_groups.create({ data: { tenant_id: tenantId, is_private: true, created_by: userId } });
        await tx.chat_members.createMany({ data: [{ group_id: group.id, user_id: userId }, { group_id: group.id, user_id: targetUserId }] });
        return group;
      });
      return { id: result.id };
    } catch {
      return reply.status(500).send({ error: 'Falha ao criar chat' });
    }
  });

  app.post('/:groupId/messages', async (request, reply) => {
    const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
    const { content } = z.object({ content: z.string().min(1) }).parse(request.body);
    const { userId } = request.user!;
    try {
      const msg = await prisma.chat_messages.create({ data: { group_id: groupId, sender_id: userId, content }, include: { users: { select: { name: true } } } });
      const payload = { id: msg.id, content, sender_id: userId, sender_name: msg.users?.name ?? 'Unknown', created_at: msg.created_at, group_id: groupId };
      if ((app as any).io) (app as any).io.to(`group_${groupId}`).emit('receive_message', payload);
      return payload;
    } catch {
      return reply.status(500).send({ error: 'Erro ao enviar mensagem' });
    }
  });

  app.delete('/:groupId', async (request, reply) => {
    const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
    const { userId, tenantId, role } = request.user!;
    try {
      const group = await prisma.chat_groups.findFirst({ where: { id: groupId, tenant_id: tenantId } });
      if (!group) return reply.status(404).send({ error: 'Conversa não encontrada' });
      if (role !== 'owner' && role !== 'admin' && group.created_by !== userId) return reply.status(403).send({ error: 'Permissão negada' });
      await prisma.chat_groups.delete({ where: { id: groupId } });
      if ((app as any).io) (app as any).io.to(`group_${groupId}`).emit('chat_deleted', { groupId });
      return { success: true };
    } catch {
      return reply.status(500).send({ error: 'Erro ao deletar conversa' });
    }
  });
}

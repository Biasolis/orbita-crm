import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/client';
import { authenticate } from '../middleware/auth';

export async function chatRoutes(app: FastifyInstance) {
  
  app.addHook('preHandler', authenticate);

  // --- 1. Listar Conversas ---
  app.get('/', async (request, reply) => {
    const user = request.user;
    if (!user || !user.userId) return reply.status(401).send({ error: 'User ID not found' });

    const userId = user.userId;
    const tenantId = user.tenantId;

    try {
      const query = `
        SELECT 
          cg.id, cg.name, cg.is_private, cg.created_at, cg.created_by,
          (
            SELECT json_build_object('id', u.id, 'name', u.name, 'email', u.email)
            FROM chat_members cm2
            JOIN users u ON u.id = cm2.user_id
            WHERE cm2.group_id = cg.id AND cm2.user_id != $1
            LIMIT 1
          ) as other_user,
          (
            SELECT content FROM chat_messages m 
            WHERE m.group_id = cg.id ORDER BY m.created_at DESC LIMIT 1
          ) as last_message,
           (
            SELECT created_at FROM chat_messages m 
            WHERE m.group_id = cg.id ORDER BY m.created_at DESC LIMIT 1
          ) as last_message_at
        FROM chat_groups cg
        JOIN chat_members cm ON cm.group_id = cg.id
        WHERE cm.user_id = $1 AND cg.tenant_id = $2
        ORDER BY last_message_at DESC NULLS LAST
      `;
      const result = await db.query(query, [userId, tenantId]);
      return result.rows;
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao listar conversas' });
    }
  });

  // --- 2. Histórico de Mensagens ---
  app.get('/:groupId/messages', async (request, reply) => {
    try {
      const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
      const query = `
        SELECT m.id, m.content, m.created_at, m.sender_id, u.name as sender_name
        FROM chat_messages m
        LEFT JOIN users u ON u.id = m.sender_id
        WHERE m.group_id = $1
        ORDER BY m.created_at ASC
        LIMIT 100
      `;
      const result = await db.query(query, [groupId]);
      return result.rows;
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao buscar mensagens' });
    }
  });

  // --- 3. Criar Conversa Privada ---
  app.post('/private', async (request, reply) => {
    try {
      const { targetUserId } = z.object({ targetUserId: z.string().uuid() }).parse(request.body);
      const userId = request.user!.userId;
      const tenantId = request.user!.tenantId;

      const checkQuery = `
        SELECT cg.id FROM chat_groups cg
        JOIN chat_members cm1 ON cm1.group_id = cg.id AND cm1.user_id = $1
        JOIN chat_members cm2 ON cm2.group_id = cg.id AND cm2.user_id = $2
        WHERE cg.is_private = TRUE AND cg.tenant_id = $3
      `;
      const existing = await db.query(checkQuery, [userId, targetUserId, tenantId]);
      if (existing.rows.length > 0) return { id: existing.rows[0].id };

      await db.query('BEGIN');
      const groupRes = await db.query(
        `INSERT INTO chat_groups (tenant_id, is_private, created_by) VALUES ($1, TRUE, $2) RETURNING id`, 
        [tenantId, userId]
      );
      const groupId = groupRes.rows[0].id;
      await db.query(
        `INSERT INTO chat_members (group_id, user_id) VALUES ($1, $2), ($1, $3)`,
        [groupId, userId, targetUserId]
      );
      await db.query('COMMIT');
      return { id: groupId };
    } catch (err) {
      await db.query('ROLLBACK');
      console.error(err);
      return reply.status(500).send({ error: 'Falha ao criar chat' });
    }
  });

  // --- 4. Enviar Mensagem ---
  app.post('/:groupId/messages', async (request, reply) => {
    try {
      const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
      const { content } = z.object({ content: z.string().min(1) }).parse(request.body);
      const userId = request.user!.userId;

      const insertQuery = `
        INSERT INTO chat_messages (group_id, sender_id, content)
        VALUES ($1, $2, $3)
        RETURNING id, created_at
      `;
      const result = await db.query(insertQuery, [groupId, userId, content]);
      const newMessage = result.rows[0];
      const userRes = await db.query('SELECT name FROM users WHERE id = $1', [userId]);

      const messagePayload = {
        id: newMessage.id,
        content,
        sender_id: userId,
        sender_name: userRes.rows[0]?.name || 'Unknown',
        created_at: newMessage.created_at,
        group_id: groupId
      };

      if (app.io) app.io.to(`group_${groupId}`).emit('receive_message', messagePayload);
      return messagePayload;
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Erro ao enviar mensagem' });
    }
  });

  // --- 5. DELETAR CONVERSA (NOVO) ---
  app.delete('/:groupId', async (request, reply) => {
    try {
        const { groupId } = z.object({ groupId: z.string().uuid() }).parse(request.params);
        const userId = request.user!.userId;
        const tenantId = request.user!.tenantId;
        const userRole = request.user!.role; // Assumindo que o role vem no token

        // Verifica permissão: Só o Dono (created_by) ou Admin pode deletar
        const groupCheck = await db.query(
            "SELECT created_by FROM chat_groups WHERE id = $1 AND tenant_id = $2", 
            [groupId, tenantId]
        );

        if (groupCheck.rowCount === 0) {
            return reply.status(404).send({ error: 'Conversa não encontrada' });
        }

        const group = groupCheck.rows[0];
        
        // Se não for admin E não for o criador, bloqueia
        // Nota: Ajuste a lógica de 'role' conforme seu enum real ('admin', 'owner', etc)
        if (userRole !== 'owner' && userRole !== 'admin' && group.created_by !== userId) {
            return reply.status(403).send({ error: 'Permissão negada para excluir esta conversa.' });
        }

        await db.query("DELETE FROM chat_groups WHERE id = $1", [groupId]);

        // Notifica via socket para remover da lista em tempo real
        if (app.io) {
            app.io.to(`group_${groupId}`).emit('chat_deleted', { groupId });
        }

        return { success: true };
    } catch (error) {
        console.error(error);
        return reply.status(500).send({ error: 'Erro ao deletar conversa' });
    }
  });
}
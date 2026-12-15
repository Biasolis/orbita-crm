import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../db/client';

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', async (request, reply) => {
    try {
      const { email, password } = z.object({
        email: z.string().email(),
        password: z.string(),
      }).parse(request.body);

      const user = await prisma.users.findUnique({ where: { email } });

      if (!user) return reply.status(401).send({ error: 'E-mail não encontrado ou senha inválida' });
      if (!user.password_hash) return reply.status(401).send({ error: 'Método de autenticação inválido' });

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) return reply.status(401).send({ error: 'Senha incorreta' });

      const token = jwt.sign(
        { userId: user.id, email: user.email, role: user.role, tenantId: user.tenant_id, isSuperAdmin: user.is_super_admin ?? false },
        process.env.JWT_SECRET || 'secret',
        { expiresIn: '7d' }
      );

      return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role, is_super_admin: user.is_super_admin ?? false, avatar_url: null } };

    } catch (error: any) {
      console.error('🚨 ERRO NO LOGIN:', error);
      if (error instanceof z.ZodError) return reply.status(400).send({ error: 'Dados inválidos', details: error.errors });
      return reply.status(500).send({ error: 'Erro interno no servidor.' });
    }
  });
}

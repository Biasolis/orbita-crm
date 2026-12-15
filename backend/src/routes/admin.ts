import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { prisma } from '../db/client';
import { authenticate } from '../middleware/auth';
import { getFingerprint } from '../lib/fingerprint';

export async function adminRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);

  app.addHook('onRequest', async (request, reply) => {
    const { userId } = request.user!;
    const user = await prisma.users.findUnique({ where: { id: userId }, select: { is_super_admin: true } });
    if (!user?.is_super_admin) return reply.status(403).send({ error: 'Acesso restrito ao Super Admin.' });
  });

  // ── Stats ──────────────────────────────────────────────────────────────────────
  app.get('/stats', async () => {
    const [totalTenants, totalUsers, activeSubs] = await Promise.all([
      prisma.tenants.count(),
      prisma.users.count(),
      prisma.tenants.count({ where: { plan_id: { not: null }, status: 'active' } }),
    ]);
    return { total_tenants: totalTenants, total_users: totalUsers, active_subscriptions: activeSubs };
  });

  // ── Plans ──────────────────────────────────────────────────────────────────────
  app.get('/plans', async () => prisma.plans.findMany({ orderBy: { price: 'asc' } }));

  app.post('/plans', async (request, reply) => {
    const data = z.object({
      name: z.string(),
      description: z.string().optional(),
      price: z.coerce.number(),
      max_users: z.coerce.number().nullable().optional(),
      max_leads: z.coerce.number().nullable().optional(),
      max_contacts: z.coerce.number().nullable().optional(),
      max_emails_month: z.coerce.number().nullable().optional(),
      whatsapp_quota_monthly: z.coerce.number().nullable().optional(),
      active: z.boolean().default(true),
    }).parse(request.body);

    const plan = await prisma.plans.create({
      data: {
        name: data.name,
        description: data.description,
        price: data.price,
        max_users: data.max_users === 0 ? null : data.max_users,
        max_leads: data.max_leads === 0 ? null : data.max_leads,
        max_contacts: data.max_contacts === 0 ? null : data.max_contacts,
        max_emails_month: data.max_emails_month === 0 ? null : data.max_emails_month,
        whatsapp_quota_monthly: data.whatsapp_quota_monthly === 0 ? null : data.whatsapp_quota_monthly,
        active: data.active,
      },
    });
    return reply.status(201).send(plan);
  });

  app.put('/plans/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const data = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      price: z.coerce.number().optional(),
      max_users: z.coerce.number().nullable().optional(),
      max_emails_month: z.coerce.number().nullable().optional(),
      whatsapp_quota_monthly: z.coerce.number().nullable().optional(),
      active: z.boolean().optional(),
    }).parse(request.body);

    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.max_users !== undefined) updateData.max_users = data.max_users === 0 ? null : data.max_users;
    if (data.max_emails_month !== undefined) updateData.max_emails_month = data.max_emails_month === 0 ? null : data.max_emails_month;
    if (data.whatsapp_quota_monthly !== undefined) updateData.whatsapp_quota_monthly = data.whatsapp_quota_monthly === 0 ? null : data.whatsapp_quota_monthly;
    if (data.active !== undefined) updateData.active = data.active;

    await prisma.plans.update({ where: { id }, data: updateData });
    return { message: 'Plan updated' };
  });

  app.delete('/plans/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const inUse = await prisma.tenants.count({ where: { plan_id: id } });
    if (inUse > 0) return reply.status(400).send({ error: 'Este plano está sendo usado por empresas ativas.' });
    await prisma.plans.delete({ where: { id } });
    return { message: 'Plan deleted' };
  });

  // ── Tenants ────────────────────────────────────────────────────────────────────
  app.get('/tenants', async () => {
    const tenants = await prisma.tenants.findMany({
      include: {
        plans: { select: { name: true } },
        users: { where: { role: 'owner' }, select: { email: true, name: true }, take: 1 },
      },
      orderBy: { created_at: 'desc' },
    });
    return tenants.map(t => ({
      ...t,
      plan_name: t.plans?.name,
      owner_email: t.users[0]?.email,
      owner_name: t.users[0]?.name,
    }));
  });

  app.get('/tenants/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const tenant = await prisma.tenants.findUnique({
      where: { id },
      include: {
        plans: { select: { name: true } },
        users: { where: { role: 'owner' }, select: { email: true, name: true }, take: 1 },
        _count: { select: { users: true } },
      },
    });
    if (!tenant) return reply.status(404).send({ error: 'Tenant not found' });
    return { ...tenant, plan_name: tenant.plans?.name, owner_email: tenant.users[0]?.email, owner_name: tenant.users[0]?.name, user_count: tenant._count.users };
  });

  app.post('/tenants', async (request, reply) => {
    const data = z.object({
      name: z.string().min(2),
      owner_name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      plan_id: z.union([z.string().uuid(), z.literal(''), z.null()]).optional(),
    }).parse(request.body);

    try {
      const existing = await prisma.users.findUnique({ where: { email: data.email } });
      if (existing) return reply.status(400).send({ error: 'Email já cadastrado no sistema.' });

      const planId = data.plan_id === '' ? null : data.plan_id;
      const hash = await bcrypt.hash(data.password, 10);

      await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenants.create({ data: { name: data.name, plan_id: planId, status: 'active' } });

        const pipeline = await tx.pipelines.create({ data: { tenant_id: tenant.id, name: 'Funil de Vendas' } });

        const stages = ['Novo Lead', 'Em Contato', 'Proposta', 'Negociação', 'Ganho', 'Perdido'];
        for (let i = 0; i < stages.length; i++) {
          await tx.stages.create({ data: { pipeline_id: pipeline.id, name: stages[i], order: i + 1 } });
        }

        await tx.users.create({ data: { tenant_id: tenant.id, name: data.owner_name, email: data.email, password_hash: hash, role: 'owner' } });
      });

      return reply.status(201).send({ message: 'Empresa criada com sucesso' });
    } catch (error: any) {
      return reply.status(400).send({ error: error.message || 'Falha ao criar empresa' });
    }
  });

  app.put('/tenants/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z.object({
      name: z.string().optional(),
      status: z.enum(['active', 'suspended']).optional(),
      plan_id: z.union([z.string().uuid(), z.literal(''), z.null()]).optional(),
    }).parse(request.body);

    const data: any = {};
    if (body.name) data.name = body.name;
    if (body.status) data.status = body.status;
    if (body.plan_id !== undefined) data.plan_id = body.plan_id === '' ? null : body.plan_id;

    if (!Object.keys(data).length) return reply.send({ message: 'No changes' });
    await prisma.tenants.update({ where: { id }, data });
    return { message: 'Tenant updated' };
  });

  app.post('/tenants/:id/impersonate', async (request, reply) => {
    const { id: tenantId } = z.object({ id: z.string().uuid() }).parse(request.params);

    const owner = await prisma.users.findFirst({
      where: { tenant_id: tenantId, role: 'owner' },
      select: { id: true, name: true, email: true, role: true, tenant_id: true },
    });
    if (!owner) return reply.status(404).send({ error: 'Nenhum owner encontrado para este tenant.' });

    const token = jwt.sign(
      { userId: owner.id, email: owner.email, role: owner.role, tenantId: owner.tenant_id, isSuperAdmin: false, impersonated: true },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '8h' }
    );
    return { token, user: { id: owner.id, name: owner.name, email: owner.email, role: owner.role, is_super_admin: false } };
  });

  app.delete('/tenants/:id', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    try {
      await prisma.$transaction(async (tx) => {
        await tx.lead_logs.deleteMany({ where: { leads: { tenant_id: id } } });
        await tx.tasks.deleteMany({ where: { tenant_id: id } });

        const deals = await tx.deals.findMany({ where: { tenant_id: id }, select: { id: true } });
        if (deals.length > 0) {
          await tx.deal_comments.deleteMany({ where: { deal_id: { in: deals.map(d => d.id) } } });
        }
        await tx.deals.deleteMany({ where: { tenant_id: id } });

        await tx.proposal_items.deleteMany({ where: { proposals: { tenant_id: id } } });
        await tx.proposals.deleteMany({ where: { tenant_id: id } });

        const pipes = await tx.pipelines.findMany({ where: { tenant_id: id }, select: { id: true } });
        if (pipes.length > 0) {
          await tx.stages.deleteMany({ where: { pipeline_id: { in: pipes.map(p => p.id) } } });
        }
        await tx.pipelines.deleteMany({ where: { tenant_id: id } });

        await tx.leads.deleteMany({ where: { tenant_id: id } });
        await tx.contacts.deleteMany({ where: { tenant_id: id } });
        await tx.companies.deleteMany({ where: { tenant_id: id } });
        await tx.notifications.deleteMany({ where: { tenant_id: id } });
        await tx.team_members.deleteMany({ where: { teams: { tenant_id: id } } });
        await tx.teams.deleteMany({ where: { tenant_id: id } });
        await tx.users.deleteMany({ where: { tenant_id: id } });
        await tx.tenants.delete({ where: { id } });
      });
      return { message: 'Tenant deleted completely' };
    } catch (error) {
      console.error(error);
      return reply.status(500).send({ error: 'Failed to delete tenant' });
    }
  });

  // ── Per-tenant WhatsApp config ─────────────────────────────────────────────────
  app.get('/tenants/:id/whatsapp', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const t = await prisma.tenants.findUnique({
      where: { id },
      select: { whatsapp_enabled: true, whatsapp_instance: true, whatsapp_api_url: true, whatsapp_monthly_quota: true },
    });
    if (!t) return reply.status(404).send({ error: 'Tenant not found' });
    return t;
  });

  app.put('/tenants/:id/whatsapp', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z.object({
      whatsapp_enabled: z.boolean().optional(),
      whatsapp_instance: z.string().optional(),
      whatsapp_api_url: z.string().optional(),
      whatsapp_api_key: z.string().optional(),
      whatsapp_monthly_quota: z.number().nullable().optional(),
    }).parse(request.body);

    await prisma.tenants.update({ where: { id }, data: body as any });
    return { message: 'WhatsApp config updated' };
  });

  // ── System Config helpers ──────────────────────────────────────────────────────
  async function getConfig(keys: string[]): Promise<Record<string, string>> {
    const rows = await prisma.system_config.findMany({ where: { key: { in: keys } } });
    const result: Record<string, string> = {};
    for (const r of rows) result[r.key] = r.value ?? '';
    return result;
  }

  async function setConfig(map: Record<string, string>) {
    for (const [key, value] of Object.entries(map)) {
      await prisma.system_config.upsert({
        where: { key },
        update: { value, updated_at: new Date() },
        create: { key, value },
      });
    }
  }

  // ── White-brand ────────────────────────────────────────────────────────────────
  app.get('/whitebrand', async () => {
    return getConfig(['brand_name', 'brand_logo_url', 'brand_primary_color', 'brand_secondary_color', 'brand_favicon_url', 'brand_custom_css', 'brand_hide_powered_by']);
  });

  app.put('/whitebrand', async (request, reply) => {
    const body = z.object({
      brand_name: z.string().optional(),
      brand_logo_url: z.string().optional(),
      brand_primary_color: z.string().optional(),
      brand_secondary_color: z.string().optional(),
      brand_favicon_url: z.string().optional(),
      brand_custom_css: z.string().optional(),
      brand_hide_powered_by: z.string().optional(),
    }).parse(request.body);

    await setConfig(Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Record<string, string>);
    return { message: 'Brand updated' };
  });

  // ── License ────────────────────────────────────────────────────────────────────
  app.get('/license', async () => {
    const fp = getFingerprint();
    const lic = await prisma.license_info.findFirst();
    return { fingerprint: fp, license: lic };
  });

  app.post('/license/activate', async (request, reply) => {
    const { license_key } = z.object({ license_key: z.string().min(10) }).parse(request.body);
    const fp = getFingerprint();

    // Validate against license server
    try {
      const licenseServerUrl = process.env.LICENSE_SERVER_URL || 'https://license.orbitacrm.com.br';
      const res = await fetch(`${licenseServerUrl}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ license_key, fingerprint: fp }),
      });

      if (!res.ok) {
        const err = await res.json() as any;
        return reply.status(400).send({ error: err.error || 'Licença inválida' });
      }

      const data = await res.json() as any;

      await prisma.license_info.upsert({
        where: { id: (await prisma.license_info.findFirst())?.id ?? '00000000-0000-0000-0000-000000000000' },
        update: {
          license_key,
          fingerprint: fp,
          features: data.features ?? [],
          status: 'active',
          issued_at: data.issued_at ? new Date(data.issued_at) : null,
          expires_at: data.expires_at ? new Date(data.expires_at) : null,
          activated_at: new Date(),
          updated_at: new Date(),
        },
        create: {
          license_key,
          fingerprint: fp,
          features: data.features ?? [],
          status: 'active',
          issued_at: data.issued_at ? new Date(data.issued_at) : null,
          expires_at: data.expires_at ? new Date(data.expires_at) : null,
          activated_at: new Date(),
        },
      });

      return { message: 'Licença ativada com sucesso', features: data.features };
    } catch (err) {
      // Offline mode — store key but mark as pending validation
      await prisma.license_info.upsert({
        where: { id: (await prisma.license_info.findFirst())?.id ?? '00000000-0000-0000-0000-000000000000' },
        update: { license_key, fingerprint: fp, status: 'pending', updated_at: new Date() },
        create: { license_key, fingerprint: fp, status: 'pending' },
      });
      return reply.status(202).send({ message: 'Chave salva. Validação será feita quando o servidor de licença estiver acessível.', status: 'pending' });
    }
  });

  // ── SMTP ───────────────────────────────────────────────────────────────────────
  app.get('/smtp', async () => {
    return getConfig(['smtp_host', 'smtp_port', 'smtp_user', 'smtp_secure', 'smtp_from_name', 'smtp_from_email']);
  });

  app.put('/smtp', async (request, reply) => {
    const body = z.object({
      smtp_host: z.string().optional(),
      smtp_port: z.string().optional(),
      smtp_user: z.string().optional(),
      smtp_pass: z.string().optional(),
      smtp_secure: z.string().optional(),
      smtp_from_name: z.string().optional(),
      smtp_from_email: z.string().optional(),
    }).parse(request.body);

    await setConfig(Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Record<string, string>);
    return { message: 'SMTP config saved' };
  });

  app.post('/smtp/test', async (request, reply) => {
    const { to } = z.object({ to: z.string().email() }).parse(request.body);
    const cfg = await getConfig(['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_secure', 'smtp_from_name', 'smtp_from_email']);

    if (!cfg.smtp_host) return reply.status(400).send({ error: 'SMTP não configurado' });

    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtp_host,
        port: parseInt(cfg.smtp_port || '587'),
        secure: cfg.smtp_secure === 'true',
        auth: { user: cfg.smtp_user, pass: cfg.smtp_pass },
      });

      await transporter.sendMail({
        from: `"${cfg.smtp_from_name || 'Orbita CRM'}" <${cfg.smtp_from_email || cfg.smtp_user}>`,
        to,
        subject: 'Teste de SMTP — Orbita CRM',
        html: '<p>Se você recebeu este e-mail, o SMTP está configurado corretamente.</p>',
      });

      return { message: 'E-mail de teste enviado com sucesso' };
    } catch (err: any) {
      return reply.status(500).send({ error: `Falha no envio: ${err.message}` });
    }
  });

  // ── Evolution API (WhatsApp global) ───────────────────────────────────────────
  app.get('/evo', async () => {
    return getConfig(['evo_api_url', 'evo_api_key']);
  });

  app.put('/evo', async (request, reply) => {
    const body = z.object({
      evo_api_url: z.string().optional(),
      evo_api_key: z.string().optional(),
    }).parse(request.body);

    await setConfig(Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Record<string, string>);
    return { message: 'EVO API config saved' };
  });

  app.get('/evo/instances', async (request, reply) => {
    const cfg = await getConfig(['evo_api_url', 'evo_api_key']);
    if (!cfg.evo_api_url) return reply.status(400).send({ error: 'EVO API não configurada' });

    try {
      const res = await fetch(`${cfg.evo_api_url}/instance/fetchInstances`, {
        headers: { apikey: cfg.evo_api_key },
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return reply.status(500).send({ error: `Erro ao conectar com EVO API: ${err.message}` });
    }
  });
}

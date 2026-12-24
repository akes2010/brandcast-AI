// Usage: ADMIN_EMAIL=you@example.com node packages/db/promote-admin.js   (user must already be registered)
const { PrismaClient } = require('@prisma/client');
(async () => {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase(); if (!email) throw new Error('Set ADMIN_EMAIL');
  const p = new PrismaClient(); const u = await p.user.update({ where: { email }, data: { isSuperAdmin: true } });
  await p.auditLog.create({ data: { actorId: u.id, action: 'admin.promote_cli' } }); console.log('Promoted', u.email); await p.$disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });

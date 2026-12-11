import { sql, ensureTables, userFromReq, isOwner, newInviteCode, send } from './_lib.js';

// Só o dono do app (primeira conta) gerencia convites.
// GET    /api/invites                 -> { invites: [{ code, note, used_by_name, created_at, used_at }] }
// POST   /api/invites { note }        -> { code }
// DELETE /api/invites?code=XXXX       -> apaga um convite ainda não usado
export default async function handler(req, res) {
  try {
    await ensureTables();
    const user = await userFromReq(req);
    if (!user) return send(res, 401, { error: 'Sessão expirada. Entre de novo.' });
    if (!(await isOwner(user.id))) return send(res, 403, { error: 'Só o dono do app pode convidar pessoas.' });

    if (req.method === 'GET') {
      const invites = await sql`SELECT i.code, i.note, u.username AS used_by_name, i.created_at, i.used_at
        FROM md_invites i LEFT JOIN md_users u ON u.id = i.used_by
        WHERE i.created_by = ${user.id} ORDER BY i.created_at DESC LIMIT 100`;
      return send(res, 200, { invites });
    }
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const note = String(b.note || '').trim().slice(0, 60) || null;
      const code = newInviteCode();
      await sql`INSERT INTO md_invites (code, created_by, note) VALUES (${code}, ${user.id}, ${note})`;
      return send(res, 200, { code });
    }
    if (req.method === 'DELETE') {
      const code = String(req.query.code || '').toUpperCase();
      await sql`DELETE FROM md_invites WHERE code = ${code} AND created_by = ${user.id} AND used_by IS NULL`;
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'Método não permitido' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Erro no servidor.' });
  }
}

import { sql, ensureTables, hashPassword, checkPassword, newToken, userFromReq, isOwner, send } from './_lib.js';

// GET    /api/auth           -> { needsSetup, user }
// POST   /api/auth {action:'register'|'login', username, password, invite?} -> { token, username, owner }
// Depois da primeira conta, só se cadastra quem tiver um código de convite válido.
// DELETE /api/auth           -> encerra a sessão atual
export default async function handler(req, res) {
  try {
    await ensureTables();

    if (req.method === 'GET') {
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM md_users`;
      const user = await userFromReq(req);
      return send(res, 200, { needsSetup: n === 0, user: user ? user.username : null, owner: user ? await isOwner(user.id) : false });
    }

    if (req.method === 'DELETE') {
      const user = await userFromReq(req);
      if (user) await sql`DELETE FROM md_sessions WHERE token = ${user.token}`;
      return send(res, 200, { ok: true });
    }

    if (req.method !== 'POST') return send(res, 405, { error: 'Método não permitido' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) return send(res, 400, { error: 'Usuário deve ter de 3 a 30 letras, números, ponto, traço ou sublinhado.' });
    if (password.length < 6 || password.length > 200) return send(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });

    let userId;
    if (body.action === 'register') {
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM md_users`;
      const invite = String(body.invite || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (n > 0) {
        if (!invite) return send(res, 403, { error: 'Para criar conta você precisa de um código de convite.' });
        const [inv] = await sql`SELECT code FROM md_invites WHERE code = ${invite} AND used_by IS NULL`;
        if (!inv) { await new Promise(r => setTimeout(r, 600)); return send(res, 403, { error: 'Convite inválido ou já usado.' }); }
      }
      const exists = await sql`SELECT 1 FROM md_users WHERE username = ${username}`;
      if (exists.length) return send(res, 409, { error: 'Esse usuário já existe. Escolha outro.' });
      const [row] = await sql`INSERT INTO md_users (username, pass) VALUES (${username}, ${hashPassword(password)}) RETURNING id`;
      userId = row.id;
      if (n > 0) {
        const used = await sql`UPDATE md_invites SET used_by = ${userId}, used_at = now() WHERE code = ${invite} AND used_by IS NULL RETURNING code`;
        if (!used.length) { await sql`DELETE FROM md_users WHERE id = ${userId}`; return send(res, 403, { error: 'Convite inválido ou já usado.' }); }
      }
    } else if (body.action === 'login') {
      const [row] = await sql`SELECT id, pass FROM md_users WHERE username = ${username}`;
      if (!row || !checkPassword(password, row.pass)) {
        await new Promise(r => setTimeout(r, 600));
        return send(res, 401, { error: 'Usuário ou senha incorretos.' });
      }
      userId = row.id;
    } else {
      return send(res, 400, { error: 'Ação inválida.' });
    }

    const token = newToken();
    await sql`INSERT INTO md_sessions (token, user_id, expires_at) VALUES (${token}, ${userId}, now() + interval '180 days')`;
    await sql`DELETE FROM md_sessions WHERE expires_at < now()`;
    return send(res, 200, { token, username, owner: await isOwner(userId) });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Erro no servidor. Verifique a configuração do banco (DATABASE_URL).' });
  }
}

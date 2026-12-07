import { sql, ensureTables, userFromReq, send } from './_lib.js';

// GET /api/data                 -> { docs: [{ id, body, updated_at }] }
// PUT /api/data {id, body}      -> salva um documento ("config" ou "m-AAAA-MM")
// PUT /api/data {docs:[{id,body}], replace:true} -> importação: substitui tudo
const ID_RE = /^(config|m-\d{4}-\d{2})$/;
const MAX = 256 * 1024;

export default async function handler(req, res) {
  try {
    await ensureTables();
    const user = await userFromReq(req);
    if (!user) return send(res, 401, { error: 'Sessão expirada. Entre de novo.' });

    if (req.method === 'GET') {
      const docs = await sql`SELECT id, body, updated_at FROM md_docs WHERE user_id = ${user.id}`;
      return send(res, 200, { docs });
    }

    if (req.method !== 'PUT') return send(res, 405, { error: 'Método não permitido' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const list = Array.isArray(b.docs) ? b.docs : [{ id: b.id, body: b.body }];
    if (!list.length || list.length > 600) return send(res, 400, { error: 'Nada para salvar.' });
    for (const d of list) {
      if (!ID_RE.test(String(d.id))) return send(res, 400, { error: 'Documento inválido: ' + d.id });
      if (!d.body || typeof d.body !== 'object' || Array.isArray(d.body)) return send(res, 400, { error: 'Conteúdo inválido.' });
      if (JSON.stringify(d.body).length > MAX) return send(res, 413, { error: 'Documento grande demais.' });
    }
    if (b.replace === true) await sql`DELETE FROM md_docs WHERE user_id = ${user.id}`;
    for (const d of list) {
      await sql`INSERT INTO md_docs (user_id, id, body, updated_at) VALUES (${user.id}, ${d.id}, ${JSON.stringify(d.body)}::jsonb, now())
        ON CONFLICT (user_id, id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`;
    }
    return send(res, 200, { ok: true, saved: list.length });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Erro no servidor ao salvar.' });
  }
}

# Meu Dinheiro

Controle financeiro pessoal em forma de PWA (app instalável pelo navegador): entradas, gastos, plano por porcentagem, contas fixas e parcelas, metas, investimentos, empréstimos com aviso e patrimônio acumulado.

## Estrutura

- `public/` — o app (index.html, manifest, service worker e ícones)
- `api/auth.js` — login e criação da conta (só a primeira conta pode ser criada)
- `api/data.js` — leitura e gravação dos dados
- `api/_lib.js` — conexão com o banco Neon e criação automática das tabelas (`md_users`, `md_sessions`, `md_docs`)

## Configuração na Vercel

1. Importe este repositório na Vercel (Framework: **Other**, sem comando de build).
2. Em **Settings → Environment Variables**, crie `DATABASE_URL` com a connection string do Neon.
3. Faça o deploy, abra o link e crie seu usuário e senha no primeiro acesso.

Para liberar outra pessoa, gere um convite em "Conta → Convidar pessoa" no app (só a primeira conta, a do dono, vê essa opção).

## Atualizar o app

Ao mudar arquivos de `public/`, aumente `VERSION` em `public/sw.js` para os celulares baixarem a versão nova.

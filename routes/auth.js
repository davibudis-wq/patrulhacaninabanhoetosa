const express = require('express');
const crypto = require('crypto');
const router = express.Router();

// ⚠️ ALTERE AQUI SE QUISER MUDAR USUÁRIO E SENHA DO ADMIN
const ADMIN_USER = 'marina';
const ADMIN_PASS = '684budis';

// Token fixo derivado para funcionar em serverless do Vercel
const SECRET = 'petbanho-admin-secret-2026';
const TOKEN_VALIDO = crypto
  .createHmac('sha256', SECRET)
  .update(ADMIN_USER + ':' + ADMIN_PASS)
  .digest('hex');

function autenticarAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (token && token === TOKEN_VALIDO) {
    return next();
  }

  return res.status(401).json({ erro: 'Não autorizado. Faça login novamente.' });
}

router.post('/login', (req, res) => {
  const { usuario, senha } = req.body || {};

  const u = String(usuario || '').trim();
  const s = String(senha || '');

  if (u === ADMIN_USER && s === ADMIN_PASS) {
    return res.json({ ok: true, token: TOKEN_VALIDO, usuario: ADMIN_USER });
  }

  return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
});

router.get('/verificar', autenticarAdmin, (req, res) => {
  res.json({ ok: true });
});

module.exports = { router, autenticarAdmin };

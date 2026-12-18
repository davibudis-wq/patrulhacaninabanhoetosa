const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const storage = require('../services/storage');

const MAX_AVALIACOES = 50;

router.get('/', async (req, res) => {
  const lista = await storage.lerAvaliacoes();
  res.json(Array.isArray(lista) ? lista.slice(-MAX_AVALIACOES).reverse() : []);
});

router.post('/', async (req, res) => {
  const { nome, estrelas, texto } = req.body || {};
  const n = String(nome || '').trim();
  const t = String(texto || '').trim();
  const e = Number(estrelas);

  if (!n || !t) return res.status(400).json({ erro: 'Informe nome e comentário.' });
  if (!e || e < 1 || e > 5) return res.status(400).json({ erro: 'Nota deve ser de 1 a 5.' });
  if (n.length > 60 || t.length > 400) return res.status(400).json({ erro: 'Texto muito longo.' });

  const av = {
    id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2),
    nome: n,
    estrelas: Math.round(e),
    texto: t,
    criadoEm: new Date().toISOString()
  };

  await storage.comLock(async () => {
    const lista = await storage.lerAvaliacoes();
    lista.push(av);
    await storage.salvarAvaliacoes(lista);
  });

  res.status(201).json(av);
});

module.exports = router;

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const storage = require('../services/storage');
const { autenticarAdmin } = require('./auth');

const MAX_ITENS = 40;
const MAX_BYTES_IMG = 1.8 * 1024 * 1024; // ~1.8MB por imagem (já vem compactada)

router.get('/', async (req, res) => {
  const lista = await storage.lerGaleria();
  res.json(Array.isArray(lista) ? [...lista].reverse() : []);
});

router.post('/', autenticarAdmin, async (req, res) => {
  const { pet, servico, antes, depois } = req.body || {};

  if (!antes && !depois) {
    return res.status(400).json({ erro: 'Envie ao menos a foto "Antes" ou "Depois".' });
  }
  if (antes && String(antes).length > MAX_BYTES_IMG) {
    return res.status(400).json({ erro: 'Foto "Antes" muito grande.' });
  }
  if (depois && String(depois).length > MAX_BYTES_IMG) {
    return res.status(400).json({ erro: 'Foto "Depois" muito grande.' });
  }

  const item = {
    id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2),
    pet: String(pet || 'Pet').trim().slice(0, 50),
    servico: String(servico || '').trim().slice(0, 80),
    antes: antes || '',
    depois: depois || '',
    criadoEm: new Date().toISOString()
  };

  const salvo = await storage.comLock(async () => {
    const lista = await storage.lerGaleria();
    lista.push(item);
    const cortada = lista.slice(-MAX_ITENS);
    await storage.salvarGaleria(cortada);
    return item;
  });

  res.status(201).json(salvo);
});

router.delete('/:id', autenticarAdmin, async (req, res) => {
  const r = await storage.comLock(async () => {
    const lista = await storage.lerGaleria();
    const i = lista.findIndex(x => String(x.id) === String(req.params.id));
    if (i === -1) return { erro: 'Foto não encontrada.' };
    lista.splice(i, 1);
    await storage.salvarGaleria(lista);
    return { ok: true };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json(r);
});

module.exports = router;

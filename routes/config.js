const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const configEstatica = require('../services/config');
const storage = require('../services/storage');
const agenda = require('../services/agenda');
const { autenticarAdmin } = require('./auth');

function novoId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now() + '-' + Math.random().toString(36).slice(2);
}

// ---------- PÚBLICOS (usados pelo site do cliente) ----------
router.get('/servicos', (req, res) => res.json(configEstatica.servicos));

router.get('/config', async (req, res) => {
  const dinamica = await storage.lerConfig();
  const normalizada = agenda.normalizarConfigAgenda(dinamica);
  res.json({
    ...configEstatica,
    ...normalizada
  });
});

// ---------- PROTEGIDOS (somente admin logado) ----------
router.get('/agenda/config', autenticarAdmin, async (req, res) => {
  const bruta = await storage.lerConfig();
  const normalizada = agenda.normalizarConfigAgenda(bruta);
  res.json({ config: normalizada, bruta: bruta || {} });
});

router.put('/agenda/config', autenticarAdmin, async (req, res) => {
  const { horarioFuncionamento, diasFuncionamento, datasFechadas } = req.body || {};

  const r = await storage.comLock(async () => {
    const atual = agenda.normalizarConfigAgenda(await storage.lerConfig());

    if (horarioFuncionamento && typeof horarioFuncionamento === 'object') {
      atual.horarioFuncionamento = {
        inicio: horarioFuncionamento.inicio || atual.horarioFuncionamento.inicio,
        fim: horarioFuncionamento.fim || atual.horarioFuncionamento.fim,
        intervaloMin: Number(horarioFuncionamento.intervaloMin) || atual.horarioFuncionamento.intervaloMin
      };
    }

    if (Array.isArray(diasFuncionamento)) {
      atual.diasFuncionamento = diasFuncionamento
        .map(Number)
        .filter(n => !isNaN(n) && n >= 0 && n <= 6);
    }

    if (Array.isArray(datasFechadas)) {
      atual.datasFechadas = datasFechadas.filter(d => agenda.dataValida(d));
    }

    await storage.salvarConfig(atual);
    return atual;
  });

  res.json({ ok: true, config: r });
});

router.post('/agenda/bloqueios', autenticarAdmin, async (req, res) => {
  const { data, hora, motivo, diaTodo } = req.body || {};
  if (!data || !agenda.dataValida(data)) {
    return res.status(400).json({ erro: 'Data inválida.' });
  }
  if (!diaTodo && !hora) {
    return res.status(400).json({ erro: 'Informe a hora ou marque dia todo.' });
  }

  const bloco = await storage.comLock(async () => {
    const cfg = agenda.normalizarConfigAgenda(await storage.lerConfig());
    const b = {
      id: novoId(),
      data,
      hora: diaTodo ? 'DIA_TODO' : hora,
      diaTodo: Boolean(diaTodo),
      motivo: motivo || (diaTodo ? 'Dia fechado' : 'Horário bloqueado')
    };
    cfg.bloqueios.push(b);
    await storage.salvarConfig(cfg);
    return b;
  });

  res.status(201).json(bloco);
});

router.delete('/agenda/bloqueios/:id', autenticarAdmin, async (req, res) => {
  const r = await storage.comLock(async () => {
    const cfg = agenda.normalizarConfigAgenda(await storage.lerConfig());
    const i = cfg.bloqueios.findIndex(b => String(b.id) === String(req.params.id));
    if (i === -1) return { erro: 'Bloqueio não encontrado.' };
    cfg.bloqueios.splice(i, 1);
    await storage.salvarConfig(cfg);
    return { ok: true };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json(r);
});

router.post('/agenda/extras', autenticarAdmin, async (req, res) => {
  const { data, hora } = req.body || {};
  if (!data || !agenda.dataValida(data)) {
    return res.status(400).json({ erro: 'Data inválida.' });
  }
  if (!hora || !/^\d{2}:\d{2}$/.test(hora)) {
    return res.status(400).json({ erro: 'Hora inválida. Use HH:MM.' });
  }

  const extra = await storage.comLock(async () => {
    const cfg = agenda.normalizarConfigAgenda(await storage.lerConfig());
    const e = { id: novoId(), data, hora };
    cfg.horariosExtras.push(e);
    await storage.salvarConfig(cfg);
    return e;
  });

  res.status(201).json(extra);
});

router.delete('/agenda/extras/:id', autenticarAdmin, async (req, res) => {
  const r = await storage.comLock(async () => {
    const cfg = agenda.normalizarConfigAgenda(await storage.lerConfig());
    const i = cfg.horariosExtras.findIndex(e => String(e.id) === String(req.params.id));
    if (i === -1) return { erro: 'Horário extra não encontrado.' };
    cfg.horariosExtras.splice(i, 1);
    await storage.salvarConfig(cfg);
    return { ok: true };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json(r);
});

module.exports = router;

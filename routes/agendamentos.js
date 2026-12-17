const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const config = require('../services/config');
const storage = require('../services/storage');
const agenda = require('../services/agenda');
const whatsapp = require('../services/whatsapp');
const calendar = require('../services/calendar');
const { autenticarAdmin } = require('./auth');

// ---------- HORÁRIOS DISPONÍVEIS (PÚBLICO — usado pelo site do cliente) ----------
router.get('/horarios', async (req, res) => {
  const { data, servicoId } = req.query;
  if (!data || !servicoId) {
    return res.status(400).json({ erro: 'Informe data e servicoId.' });
  }
  const servico = config.servicos.find(s => s.id === servicoId);
  if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
  if (!agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });

  const lista = await storage.ler();
  const cfgDinamica = await storage.lerConfig();
  const resultado = agenda.slotsDisponiveis(data, servico, lista, cfgDinamica);

  res.json({
    fechado: resultado.fechado,
    slots: resultado.slots || []
  });
});

// ---------- CRIAR AGENDAMENTO (PÚBLICO — usado pelo site e pelo admin manual) ----------
router.post('/', async (req, res) => {
  const { servicoId, data, hora, tutor, telefone, pet, porte, observacoes } = req.body || {};

  if (!servicoId || !data || !hora || !tutor || !telefone || !pet) {
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });
  }
  const servico = config.servicos.find(s => s.id === servicoId);
  if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
  if (!agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });

  const cfgDinamica = await storage.lerConfig();

  const resultado = await storage.comLock(async () => {
    const lista = await storage.ler();
    const resSlots = agenda.slotsDisponiveis(data, servico, lista, cfgDinamica);

    if (resSlots.fechado) {
      return { erro: 'Não atendemos nesse dia/horário.' };
    }

    const slot = (resSlots.slots || []).find(s => s.hora === hora);
    if (!slot || !slot.disponivel) {
      return { erro: slot?.motivo || 'Horário indisponível.' };
    }

    const ag = {
      id: crypto.randomUUID ? crypto.randomUUID() : (Date.now() + '-' + Math.random().toString(36).slice(2)),
      servicoId,
      servico: servico.nome,
      duracao: servico.duracao,
      preco: servico.preco,
      data,
      hora,
      tutor,
      telefone: whatsapp.normalizarTelefone(telefone),
      pet,
      porte: porte || '',
      observacoes: observacoes || '',
      status: 'pendente',
      criadoEm: new Date().toISOString()
    };

    lista.push(ag);
    await storage.salvar(lista);
    return { ag };
  });

  if (resultado.erro) return res.status(409).json({ erro: resultado.erro });

  const ag = resultado.ag;
  calendar.criarEvento(ag).catch(() => {});

  let notificacao;
  try {
    notificacao = await whatsapp.enviarConfirmacao(ag);
  } catch (e) {
    console.error('Falha ao enviar WhatsApp:', e.message);
    notificacao = { ok: false, erro: e.message };
  }

  res.status(201).json({ agendamento: ag, whatsapp: notificacao });
});

// ---------- LISTAR TODOS (PROTEGIDO — só admin) ----------
router.get('/', autenticarAdmin, async (req, res) => {
  const lista = await storage.ler();
  const { data, status } = req.query;
  let f = Array.isArray(lista) ? lista : [];
  if (data) f = f.filter(a => a.data === data);
  if (status) f = f.filter(a => a.status === status);
  f.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  res.json(f);
});

// ---------- ATUALIZAR STATUS (PROTEGIDO) ----------
router.patch('/:id', autenticarAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const permitidos = ['pendente', 'confirmado', 'concluido', 'cancelado'];

  if (!id) return res.status(400).json({ erro: 'ID não informado.' });
  if (!permitidos.includes(status)) {
    return res.status(400).json({ erro: 'Status inválido.' });
  }

  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const idx = lista.findIndex(a => String(a.id) === String(id));
    if (idx === -1) return { erro: 'Agendamento não encontrado.' };

    lista[idx].status = status;
    lista[idx].atualizadoEm = new Date().toISOString();

    await storage.salvar(lista);
    return { ag: lista[idx] };
  });

  if (r.erro) return res.status(404).json({ erro: r.erro });

  if (status === 'cancelado') calendar.cancelarEvento(r.ag).catch(() => {});
  res.json(r.ag);
});

// ---------- REENVIAR WHATSAPP (PROTEGIDO) ----------
router.post('/:id/notificar', autenticarAdmin, async (req, res) => {
  const lista = await storage.ler();
  const ag = lista.find(a => String(a.id) === String(req.params.id));
  if (!ag) return res.status(404).json({ erro: 'Agendamento não encontrado.' });
  try {
    const r = await whatsapp.enviarConfirmacao(ag);
    res.json(r);
  } catch (e) {
    res.status(500).json({ ok: false, erro: e.message });
  }
});

// ---------- EXCLUIR 1 AGENDAMENTO (PROTEGIDO) ----------
router.delete('/:id', autenticarAdmin, async (req, res) => {
  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const i = lista.findIndex(a => String(a.id) === String(req.params.id));
    if (i === -1) return { erro: 'Agendamento não encontrado.' };
    const [removido] = lista.splice(i, 1);
    await storage.salvar(lista);
    return { removido };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json({ ok: true });
});

module.exports = router;

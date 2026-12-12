const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const config = require('../services/config');
const storage = require('../services/storage');
const agenda = require('../services/agenda');
const whatsapp = require('../services/whatsapp');
const calendar = require('../services/calendar');

router.get('/', async (req, res) => {
  const lista = await storage.ler();
  const { data, status } = req.query;
  let f = lista;
  if (data) f = f.filter(a => a.data === data);
  if (status) f = f.filter(a => a.status === status);
  f.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  res.json(f);
});

router.get('/horarios', async (req, res) => {
  const { data, servicoId } = req.query;
  if (!data || !servicoId) {
    return res.status(400).json({ erro: 'Informe data e servicoId.' });
  }
  const servico = config.servicos.find(s => s.id === servicoId);
  if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
  if (!agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });
  if (!agenda.diaAberto(data)) return res.json({ slots: [], fechado: true });

  const lista = await storage.ler();
  res.json({ slots: agenda.slotsDisponiveis(data, servico, lista) });
});

router.post('/', async (req, res) => {
  const { servicoId, data, hora, tutor, telefone, pet, porte, observacoes } = req.body || {};

  if (!servicoId || !data || !hora || !tutor || !telefone || !pet) {
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });
  }
  const servico = config.servicos.find(s => s.id === servicoId);
  if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
  if (!agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });
  if (!agenda.diaAberto(data)) return res.status(400).json({ erro: 'Não atendemos nesse dia.' });

  const resultado = await storage.comLock(async () => {
    const lista = await storage.ler();
    const slots = agenda.slotsDisponiveis(data, servico, lista);
    const slot = slots.find(s => s.hora === hora);
    if (!slot || !slot.disponivel) return { erro: 'Horário indisponível.' };

    const ag = {
      id: crypto.randomUUID(),
      servicoId, servico: servico.nome,
      duracao: servico.duracao, preco: servico.preco,
      data, hora,
      tutor, telefone: whatsapp.normalizarTelefone(telefone),
      pet, porte: porte || '', observacoes: observacoes || '',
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

router.patch('/:id', async (req, res) => {
  const { status } = req.body || {};
  const permitidos = ['pendente', 'confirmado', 'concluido', 'cancelado'];
  if (!permitidos.includes(status)) {
    return res.status(400).json({ erro: 'Status inválido.' });
  }
  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const ag = lista.find(a => a.id === req.params.id);
    if (!ag) return { erro: 'Agendamento não encontrado.' };
    ag.status = status;
    await storage.salvar(lista);
    return { ag };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });

  if (status === 'cancelado') calendar.cancelarEvento(r.ag).catch(() => {});
  res.json(r.ag);
});

router.post('/:id/notificar', async (req, res) => {
  const lista = await storage.ler();
  const ag = lista.find(a => a.id === req.params.id);
  if (!ag) return res.status(404).json({ erro: 'Agendamento não encontrado.' });
  try {
    const r = await whatsapp.enviarConfirmacao(ag);
    res.json(r);
  } catch (e) {
    res.status(500).json({ ok: false, erro: e.message });
  }
});

router.delete('/:id', async (req, res) => {
  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const i = lista.findIndex(a => a.id === req.params.id);
    if (i === -1) return { erro: 'Agendamento não encontrado.' };
    const [removido] = lista.splice(i, 1);
    await storage.salvar(lista);
    return { removido };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json({ ok: true });
});

module.exports = router;
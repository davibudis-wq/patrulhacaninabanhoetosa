const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const config = require('../services/config');
const storage = require('../services/storage');
const agenda = require('../services/agenda');
const whatsapp = require('../services/whatsapp');
const calendar = require('../services/calendar');
const { autenticarAdmin } = require('./auth');

/* ===== HELPERS ===== */
function resolverServicos(ids) {
  if (!Array.isArray(ids)) ids = [ids];
  return ids.map(id => config.servicos.find(s => s.id === id)).filter(Boolean);
}

function limparNomeServico(nome) {
  return String(nome || '')
    .replace(/\s*\(\s*a\s*partir\s*de[^)]*\)\s*/gi, '')
    .replace(/\s*a\s*partir\s*de\s*R\$.*$/gi, '')
    .trim();
}

function calcularTotal(servs) {
  const duracao = servs.reduce((s, x) => s + Number(x.duracao || 0), 0);
  const preco = servs.reduce((s, x) => s + (Number(x.preco) || 0), 0);
  const nome = servs.map(s => limparNomeServico(s.nome)).join(' + ');
  return { duracao, preco, nome };
}

function montarEnderecoCompleto(d) {
  const cep = String(d.cep || '').replace(/\D/g, '');
  const cepFmt = cep.length === 8 ? `${cep.slice(0,5)}-${cep.slice(5)}` : cep;
  return [
    `${d.endereco || ''}, ${d.numero || ''}${d.complemento ? ' - ' + d.complemento : ''}`.trim(),
    d.bairro || '',
    d.cidade || '',
    cepFmt ? `CEP ${cepFmt}` : ''
  ].filter(Boolean).join(' - ');
}

/* ===== PÚBLICOS ===== */

router.get('/horarios', async (req, res) => {
  const { data } = req.query;
  let ids = req.query.servicoIds;

  if (!ids && req.query.servicoId) ids = req.query.servicoId;
  if (typeof ids === 'string') ids = ids.split(',').filter(Boolean);
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ erro: 'Informe os serviços.' });
  if (!data || !agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });

  const servs = resolverServicos(ids);
  if (!servs.length) return res.status(404).json({ erro: 'Serviço não encontrado.' });

  const total = calcularTotal(servs);
  const lista = await storage.ler();
  const cfgDinamica = await storage.lerConfig();
  const r = agenda.slotsDisponiveis(data, total.duracao, lista, cfgDinamica);
  res.json({ fechado: r.fechado, slots: r.slots || [] });
});

router.post('/', async (req, res) => {
  const {
    servicoIds, servicoId, data, hora,
    tutor, telefone, pet, porte, observacoes,
    cep, endereco, numero, complemento, bairro, cidade
  } = req.body || {};

  let ids = servicoIds || (servicoId ? [servicoId] : null);
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ erro: 'Escolha ao menos 1 serviço.' });

  const servs = resolverServicos(ids);
  if (!servs.length) return res.status(404).json({ erro: 'Serviços inválidos.' });
  if (!data || !hora || !tutor || !telefone || !pet) {
    return res.status(400).json({ erro: 'Preencha os campos obrigatórios.' });
  }
  if (!agenda.dataValida(data)) return res.status(400).json({ erro: 'Data inválida.' });

  const cepLimpo = String(cep || '').replace(/\D/g, '');
  if (cepLimpo.length !== 8) return res.status(400).json({ erro: 'CEP inválido. Informe 8 dígitos.' });
  if (!String(endereco || '').trim()) return res.status(400).json({ erro: 'Informe a rua/avenida.' });
  if (!String(numero || '').trim()) return res.status(400).json({ erro: 'Informe o número.' });
  if (!String(bairro || '').trim()) return res.status(400).json({ erro: 'Informe o bairro.' });
  if (!String(cidade || '').trim()) return res.status(400).json({ erro: 'Informe a cidade.' });

  const total = calcularTotal(servs);
  const cfgDinamica = await storage.lerConfig();

  const enderecoCompleto = montarEnderecoCompleto({
    cep: cepLimpo, endereco, numero, complemento, bairro, cidade
  });

  const resultado = await storage.comLock(async () => {
    const lista = await storage.ler();
    const resSlots = agenda.slotsDisponiveis(data, total.duracao, lista, cfgDinamica);
    if (resSlots.fechado) return { erro: 'Não atendemos nesse dia/horário.' };
    const slot = (resSlots.slots || []).find(s => s.hora === hora);
    if (!slot || !slot.disponivel) return { erro: slot?.motivo || 'Horário indisponível.' };

    const ag = {
      id: crypto.randomUUID ? crypto.randomUUID() : (Date.now() + '-' + Math.random().toString(36).slice(2)),
      servicoIds: servs.map(s => s.id),
      servicoId: servs[0].id,
      servico: total.nome,
      duracao: total.duracao,
      preco: total.preco,
      data, hora,
      tutor,
      telefone: whatsapp.normalizarTelefone(telefone),
      pet,
      porte: porte || '',
      observacoes: observacoes || '',
      cep: cepLimpo,
      endereco: String(endereco || '').trim(),
      numero: String(numero || '').trim(),
      complemento: String(complemento || '').trim(),
      bairro: String(bairro || '').trim(),
      cidade: String(cidade || '').trim(),
      enderecoCompleto,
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
  try { notificacao = await whatsapp.enviarConfirmacao(ag); }
  catch (e) { notificacao = { ok: false, erro: e.message }; }

  res.status(201).json({ agendamento: ag, whatsapp: notificacao });
});

/* ===== CANCELAMENTO PÚBLICO ===== */

router.get('/publico/:id', async (req, res) => {
  const lista = await storage.ler();
  const ag = lista.find(a => String(a.id) === String(req.params.id));
  if (!ag) return res.status(404).json({ erro: 'Não encontrado.' });
  res.json({
    id: ag.id, pet: ag.pet, data: ag.data, hora: ag.hora,
    servico: ag.servico, status: ag.status,
    enderecoCompleto: ag.enderecoCompleto || ''
  });
});

router.post('/publico/:id/cancelar', async (req, res) => {
  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const idx = lista.findIndex(a => String(a.id) === String(req.params.id));
    if (idx === -1) return { erro: 'Não encontrado.' };
    if (lista[idx].status === 'cancelado') return { erro: 'Já foi cancelado.' };
    if (lista[idx].status === 'concluido') return { erro: 'Já foi finalizado.' };
    lista[idx].status = 'cancelado';
    lista[idx].atualizadoEm = new Date().toISOString();
    lista[idx].canceladoPorCliente = true;
    await storage.salvar(lista);
    return { ag: lista[idx] };
  });
  if (r.erro) return res.status(400).json({ erro: r.erro });
  res.json({ ok: true });
});

/* ===== PROTEGIDOS (admin) ===== */

router.get('/', autenticarAdmin, async (req, res) => {
  const lista = await storage.ler();
  const { data, status } = req.query;
  let f = Array.isArray(lista) ? lista : [];
  if (data) f = f.filter(a => a.data === data);
  if (status) f = f.filter(a => a.status === status);
  f.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  res.json(f);
});

router.patch('/:id', autenticarAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const permitidos = ['pendente', 'confirmado', 'concluido', 'cancelado'];
  if (!permitidos.includes(status)) return res.status(400).json({ erro: 'Status inválido.' });

  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const idx = lista.findIndex(a => String(a.id) === String(id));
    if (idx === -1) return { erro: 'Não encontrado.' };
    lista[idx].status = status;
    lista[idx].atualizadoEm = new Date().toISOString();
    await storage.salvar(lista);
    return { ag: lista[idx] };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  if (status === 'cancelado') calendar.cancelarEvento(r.ag).catch(() => {});
  res.json(r.ag);
});

router.post('/:id/notificar', autenticarAdmin, async (req, res) => {
  const lista = await storage.ler();
  const ag = lista.find(a => String(a.id) === String(req.params.id));
  if (!ag) return res.status(404).json({ erro: 'Não encontrado.' });
  try { res.json(await whatsapp.enviarConfirmacao(ag)); }
  catch (e) { res.status(500).json({ ok: false, erro: e.message }); }
});

router.delete('/:id', autenticarAdmin, async (req, res) => {
  const r = await storage.comLock(async () => {
    const lista = await storage.ler();
    const i = lista.findIndex(a => String(a.id) === String(req.params.id));
    if (i === -1) return { erro: 'Não encontrado.' };
    lista.splice(i, 1);
    await storage.salvar(lista);
    return { ok: true };
  });
  if (r.erro) return res.status(404).json({ erro: r.erro });
  res.json({ ok: true });
});

module.exports = router;

const express = require('express');
const router = express.Router();
const storage = require('../services/storage');
const { autenticarAdmin } = require('./auth');

router.get('/', autenticarAdmin, async (req, res) => {
  const { inicio, fim, mes } = req.query;
  let ini = inicio;
  let f = fim;

  if (mes && /^\d{4}-\d{2}$/.test(mes)) {
    const [ano, m] = mes.split('-').map(Number);
    const ultimoDia = new Date(ano, m, 0).getDate();
    ini = `${mes}-01`;
    f = `${mes}-${String(ultimoDia).padStart(2, '0')}`;
  }

  const lista = await storage.ler();
  let filtrados = Array.isArray(lista) ? lista : [];

  if (ini) filtrados = filtrados.filter(a => a.data >= ini);
  if (f) filtrados = filtrados.filter(a => a.data <= f);

  const ativos = filtrados.filter(a => a.status !== 'cancelado');
  const concluidos = filtrados.filter(a => a.status === 'concluido');
  const confirmados = filtrados.filter(a => a.status === 'confirmado');
  const pendentes = filtrados.filter(a => a.status === 'pendente');
  const cancelados = filtrados.filter(a => a.status === 'cancelado');

  const somaPreco = (arr) => arr.reduce((s, a) => s + (Number(a.preco) || 0), 0);

  const porServico = {};
  ativos.forEach(a => {
    const key = a.servico || 'Outros';
    if (!porServico[key]) porServico[key] = { qtd: 0, total: 0 };
    porServico[key].qtd += 1;
    porServico[key].total += Number(a.preco) || 0;
  });

  const porDia = {};
  ativos.forEach(a => {
    const d = a.data || 'Sem data';
    if (!porDia[d]) porDia[d] = { qtd: 0, total: 0 };
    porDia[d].qtd += 1;
    porDia[d].total += Number(a.preco) || 0;
  });

  res.json({
    periodo: { inicio: ini || null, fim: f || null },
    totais: {
      agendamentos: filtrados.length,
      ativos: ativos.length,
      concluidos: concluidos.length,
      confirmados: confirmados.length,
      pendentes: pendentes.length,
      cancelados: cancelados.length,
      faturamentoAtivos: somaPreco(ativos),
      faturamentoConcluidos: somaPreco(concluidos),
      faturamentoConfirmados: somaPreco(confirmados),
      ticketMedio: ativos.length ? somaPreco(ativos) / ativos.length : 0
    },
    porServico: Object.entries(porServico)
      .map(([servico, v]) => ({ servico, ...v }))
      .sort((a, b) => b.total - a.total),
    porDia: Object.entries(porDia)
      .map(([data, v]) => ({ data, ...v }))
      .sort((a, b) => a.data.localeCompare(b.data))
  });
});

module.exports = router;

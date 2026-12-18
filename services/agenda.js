const configEstatica = require('./config');

function toMin(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function toHHMM(min) {
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' +
         String(min % 60).padStart(2, '0');
}

function dataValida(data) {
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && !isNaN(Date.parse(data + 'T12:00:00'));
}

function normalizarConfigAgenda(cfgDinamica) {
  const base = {
    horarioFuncionamento: { ...configEstatica.horarioFuncionamento },
    diasFuncionamento: [...configEstatica.diasFuncionamento],
    datasFechadas: [], bloqueios: [], horariosExtras: []
  };
  if (!cfgDinamica || typeof cfgDinamica !== 'object') return base;

  return {
    horarioFuncionamento: { ...base.horarioFuncionamento, ...(cfgDinamica.horarioFuncionamento || {}) },
    diasFuncionamento: Array.isArray(cfgDinamica.diasFuncionamento)
      ? cfgDinamica.diasFuncionamento.map(Number)
      : base.diasFuncionamento,
    datasFechadas: Array.isArray(cfgDinamica.datasFechadas) ? cfgDinamica.datasFechadas : [],
    bloqueios: Array.isArray(cfgDinamica.bloqueios) ? cfgDinamica.bloqueios : [],
    horariosExtras: Array.isArray(cfgDinamica.horariosExtras) ? cfgDinamica.horariosExtras : []
  };
}

function diaAberto(data, cfgAgenda) {
  const cfg = cfgAgenda ? normalizarConfigAgenda(cfgAgenda) : normalizarConfigAgenda(null);
  if (cfg.datasFechadas.includes(data)) return false;
  const d = new Date(data + 'T12:00:00');
  return cfg.diasFuncionamento.includes(d.getDay());
}

/**
 * Aceita `duracaoOuServico` como número OU objeto {duracao}.
 */
function slotsDisponiveis(data, duracaoOuServico, agendamentos, cfgDinamica) {
  const duracao = typeof duracaoOuServico === 'number'
    ? duracaoOuServico
    : Number(duracaoOuServico?.duracao || 60);

  const cfgAgenda = normalizarConfigAgenda(cfgDinamica);
  const abertoNormal = diaAberto(data, cfgAgenda);
  const cfg = cfgAgenda.horarioFuncionamento;
  const inicioDia = toMin(cfg.inicio);
  const fimDia = toMin(cfg.fim);
  const intervalo = Number(cfg.intervaloMin) || 60;

  const doDia = (agendamentos || []).filter(a => a.data === data && a.status !== 'cancelado');
  const extrasDia = cfgAgenda.horariosExtras.filter(e => e.data === data);

  const horas = [];
  const standardSet = new Set();

  if (abertoNormal) {
    for (let m = inicioDia; m + duracao <= fimDia; m += intervalo) {
      const h = toHHMM(m);
      horas.push(h);
      standardSet.add(h);
    }
  }
  extrasDia.forEach(e => { if (e.hora && !horas.includes(e.hora)) horas.push(e.hora); });
  const horasOrdenadas = [...new Set(horas)].sort();

  if (!horasOrdenadas.length) return { fechado: true, slots: [] };

  const bloqueiosDia = cfgAgenda.bloqueios.filter(b => b.data === data);
  const bloqueioDiaTodo = bloqueiosDia.some(b => b.hora === 'DIA_TODO' || b.diaTodo === true);

  const slots = horasOrdenadas.map(hora => {
    const bloq = bloqueiosDia.find(b => b.hora === 'DIA_TODO' || b.diaTodo === true || b.hora === hora);
    const inicio = toMin(hora);
    const fim = inicio + duracao;
    const conflita = doDia.some(a => {
      const ai = toMin(a.hora);
      const af = ai + (Number(a.duracao) || 60);
      return inicio < af && fim > ai;
    });
    const bloqueado = Boolean(bloq) || bloqueioDiaTodo;
    const disponivel = !conflita && !bloqueado;

    let motivo = '';
    if (bloqueado) motivo = (bloq && bloq.motivo) || 'Bloqueado pela loja';
    else if (conflita) motivo = 'Horário já ocupado';

    return { hora, disponivel, bloqueado, conflito: conflita, extra: !standardSet.has(hora), motivo };
  });

  return { fechado: false, slots };
}

module.exports = { toMin, toHHMM, dataValida, normalizarConfigAgenda, diaAberto, slotsDisponiveis };

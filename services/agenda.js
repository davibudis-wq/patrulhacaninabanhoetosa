const config = require('./config');

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function toHHMM(min) {
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' +
         String(min % 60).padStart(2, '0');
}

function dataValida(data) {
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && !isNaN(Date.parse(data + 'T12:00:00'));
}

function diaAberto(data) {
  const d = new Date(data + 'T12:00:00');
  return config.diasFuncionamento.includes(d.getDay());
}

function slotsDisponiveis(data, servico, agendamentos) {
  const cfg = config.horarioFuncionamento;
  const inicioDia = toMin(cfg.inicio);
  const fimDia = toMin(cfg.fim);
  const doDia = agendamentos.filter(a => a.data === data && a.status !== 'cancelado');
  const slots = [];

  for (let m = inicioDia; m + servico.duracao <= fimDia; m += cfg.intervaloMin) {
    const inicio = m;
    const fim = m + servico.duracao;
    const conflita = doDia.some(a => {
      const ai = toMin(a.hora);
      const af = ai + a.duracao;
      return inicio < af && fim > ai;
    });
    slots.push({ hora: toHHMM(m), disponivel: !conflita });
  }
  return slots;
}

module.exports = { toMin, toHHMM, dataValida, diaAberto, slotsDisponiveis };
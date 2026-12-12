const $ = (s) => document.querySelector(s);
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (d) => d.split('-').reverse().join('/');

function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}

async function carregar() {
  const data = $('#filtro-data').value;
  const status = $('#filtro-status').value;
  const qs = new URLSearchParams();
  if (data) qs.set('data', data);
  if (status) qs.set('status', status);

  const tbody = $('#tbody');
  tbody.innerHTML = '<tr><td colspan="7" class="aviso">Carregando...</td></tr>';
  try {
    const lista = await (await fetch('/api/agendamentos?' + qs)).json();
    render(lista);
  } catch {
    tbody.innerHTML = '<tr><td colspan="7" class="aviso">Erro ao carregar.</td></tr>';
  }
}

function render(lista) {
  const tbody = $('#tbody');
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="aviso">Nenhum agendamento.</td></tr>';
    $('#resumo').innerHTML = '';
    return;
  }
  tbody.innerHTML = lista.map(a => `
    <tr>
      <td><strong>${fmtData(a.data)}</strong><br>${a.hora}</td>
      <td>${a.pet}</td>
      <td>${a.tutor}<br><small>${a.telefone}</small></td>
      <td>${a.servico}</td>
      <td>${brl(a.preco)}</td>
      <td><span class="tag ${a.status}">${a.status}</span></td>
      <td class="acoes">
        ${a.status !== 'confirmado' ? `<button data-acao="confirmado" data-id="${a.id}" title="Confirmar">✓</button>` : ''}
        ${a.status !== 'concluido' ? `<button data-acao="concluido" data-id="${a.id}" title="Concluir">✔</button>` : ''}
        ${a.status !== 'cancelado' ? `<button data-acao="cancelado" data-id="${a.id}" title="Cancelar">✕</button>` : ''}
        <button data-acao="notificar" data-id="${a.id}" title="Reenviar WhatsApp">💬</button>
        <button data-acao="excluir" data-id="${a.id}" title="Excluir">🗑</button>
      </td>
    </tr>
  `).join('');

  const ativos = lista.filter(a => a.status !== 'cancelado');
  const total = ativos.reduce((s, a) => s + Number(a.preco), 0);
  $('#resumo').innerHTML = `
    <div class="resumo-item"><span>${ativos.length}</span> agendamentos</div>
    <div class="resumo-item"><span>${brl(total)}</span> faturamento previsto</div>
  `;
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-acao]');
  if (!btn) return;
  const { acao, id } = btn.dataset;

  if (acao === 'excluir') {
    if (!confirm('Excluir este agendamento?')) return;
    await fetch('/api/agendamentos/' + id, { method: 'DELETE' });
  } else if (acao === 'notificar') {
    const r = await fetch(`/api/agendamentos/${id}/notificar`, { method: 'POST' });
    const j = await r.json();
    alert(j.ok ? '✅ Mensagem enviada!' : '❌ ' + (j.erro || 'Falha ao enviar.'));
    return;
  } else {
    await fetch('/api/agendamentos/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: acao })
    });
  }
  carregar();
});

$('#btn-atualizar').addEventListener('click', carregar);
$('#filtro-data').addEventListener('change', carregar);
$('#filtro-status').addEventListener('change', carregar);

$('#filtro-data').value = hojeISO();
carregar();
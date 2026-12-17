const $ = (s) => document.querySelector(s);

const brl = (v) => {
  if (isNaN(Number(v))) return v || 'A consultar';
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const fmtData = (d) => {
  if (!d) return '';
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a}`;
};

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

  const container = $('#agendaContainer');
  container.innerHTML = '<div class="card"><p class="aviso">Carregando agenda...</p></div>';

  try {
    const lista = await (await fetch('/api/agendamentos?' + qs)).json();
    renderAgenda(lista);
  } catch {
    container.innerHTML = '<div class="card"><p class="aviso">Erro ao carregar agendamentos.</p></div>';
  }
}

function renderAgenda(lista) {
  const container = $('#agendaContainer');

  if (!Array.isArray(lista) || !lista.length) {
    container.innerHTML = '<div class="card"><p class="aviso">Nenhum agendamento encontrado para esse filtro.</p></div>';
    $('#resumo').innerHTML = '';
    return;
  }

  // Resumo geral (ignora cancelados e textos)
  const ativos = lista.filter(a => a.status !== 'cancelado');
  const total = ativos.reduce((s, a) => s + (Number(a.preco) || 0), 0);

  $('#resumo').innerHTML = `
    <div class="resumo-item"><span>${ativos.length}</span> agendamentos ativos</div>
    <div class="resumo-item"><span>${brl(total)}</span> total estimado</div>
  `;

  // Agrupa por DATA e depois por HORÁRIO
  const porData = {};
  lista.forEach(a => {
    const dia = a.data || 'Sem data';
    const hora = a.hora || 'Sem horário';
    if (!porData[dia]) porData[dia] = {};
    if (!porData[dia][hora]) porData[dia][hora] = [];
    porData[dia][hora].push(a);
  });

  const diasOrdenados = Object.keys(porData).sort();

  container.innerHTML = diasOrdenados.map(dia => {
    const horarios = Object.keys(porData[dia]).sort();

    return `
      <section class="agenda-dia">
        <div class="agenda-dia-header">
          <h2>📅 ${fmtData(dia)}</h2>
          <span>${horarios.length} horário(s)</span>
        </div>

        <div class="agenda-horarios">
          ${horarios.map(hora => {
            const pets = porData[dia][hora];
            return `
              <div class="agenda-horario-bloco">
                <div class="agenda-horario-titulo">
                  <span>🕐 ${hora}</span>
                  <small>${pets.length} pet(s)</small>
                </div>

                <div class="pets-grid">
                  ${pets.map(a => renderPetCard(a)).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');
}

function renderPetCard(a) {
  const telLimpo = String(a.telefone || '').replace(/\D/g, '');
  const waLink = telLimpo ? `https://wa.me/${telLimpo.startsWith('55') ? telLimpo : '55' + telLimpo}` : '#';

  return `
    <div class="pet-card-admin status-${a.status}">
      <div class="pet-card-top">
        <div>
          <strong class="pet-nome">🐶 ${a.pet || 'Pet'}</strong>
          ${a.porte ? `<span class="pet-porte">(${a.porte})</span>` : ''}
        </div>
        <span class="tag ${a.status}">${a.status}</span>
      </div>

      <div class="pet-info">
        <p><strong>Serviço:</strong> ${a.servico}</p>
        <p><strong>Valor:</strong> ${brl(a.preco)}</p>
        <p><strong>Tutor:</strong> ${a.tutor}</p>
        <p><strong>WhatsApp:</strong> <a href="${waLink}" target="_blank">${a.telefone || '-'}</a></p>
        ${a.observacoes ? `<p><strong>Obs:</strong> ${a.observacoes}</p>` : ''}
      </div>

      <div class="pet-acoes">
        ${a.status !== 'confirmado' ? `<button data-acao="confirmado" data-id="${a.id}" title="Confirmar">✓ Confirmar</button>` : ''}
        ${a.status !== 'concluido' ? `<button data-acao="concluido" data-id="${a.id}" title="Concluir">✔ Concluir</button>` : ''}
        ${a.status !== 'cancelado' ? `<button data-acao="cancelado" data-id="${a.id}" title="Cancelar só este">✕ Cancelar</button>` : `<button data-acao="pendente" data-id="${a.id}" title="Reabrir">↩ Reabrir</button>`}
        <button data-acao="notificar" data-id="${a.id}" title="Reenviar WhatsApp">💬 WhatsApp</button>
        <button data-acao="excluir" data-id="${a.id}" title="Excluir este">🗑 Excluir</button>
      </div>
    </div>
  `;
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-acao]');
  if (!btn) return;

  const acao = btn.dataset.acao;
  const id = btn.dataset.id;

  if (!id) return alert('Erro: ID do agendamento não encontrado.');

  if (acao === 'excluir') {
    if (!confirm('Excluir APENAS este agendamento?')) return;
    await fetch('/api/agendamentos/' + encodeURIComponent(id), { method: 'DELETE' });
  } else if (acao === 'notificar') {
    const r = await fetch(`/api/agendamentos/${encodeURIComponent(id)}/notificar`, { method: 'POST' });
    const j = await r.json();
    alert(j.ok ? '✅ Mensagem enviada!' : '❌ ' + (j.erro || 'Falha ao enviar.'));
    return;
  } else {
    if (acao === 'cancelado' && !confirm('Cancelar APENAS o agendamento deste pet?')) return;
    await fetch('/api/agendamentos/' + encodeURIComponent(id), {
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

$('#btn-hoje').addEventListener('click', () => {
  $('#filtro-data').value = hojeISO();
  carregar();
});

$('#btn-todos').addEventListener('click', () => {
  $('#filtro-data').value = '';
  carregar();
});

// Abre mostrando TODOS os dias (para não esconder agendamentos de outras datas)
$('#filtro-data').value = '';
carregar();

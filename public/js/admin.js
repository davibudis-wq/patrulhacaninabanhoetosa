const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

let servicosCache = [];

const brl = (v) => {
  if (isNaN(Number(v))) return v || 'A consultar';
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const fmtData = (d) => {
  if (!d) return '';
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a}`;
};

function formatarMarcadoEm(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}

/* ===== ABAS ===== */
$$('.admin-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.admin-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const target = btn.dataset.tab;
    $('#tab-agenda').classList.toggle('hidden', target !== 'tab-agenda');
    $('#tab-horarios').classList.toggle('hidden', target !== 'tab-horarios');

    if (target === 'tab-horarios') carregarConfigAgenda();
  });
});

/* ===== CARREGAR SERVIÇOS ===== */
async function carregarServicos() {
  try {
    servicosCache = await (await fetch('/api/servicos')).json();
  } catch {
    servicosCache = [];
  }

  const options = servicosCache.map(s => `<option value="${s.id}">${s.nome}</option>`).join('');
  if ($('#manServico')) $('#manServico').innerHTML = options;
  if ($('#prevServico')) $('#prevServico').innerHTML = options;
}

/* ===== AGENDA (ABA 1) ===== */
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
    renderAgenda(lista, data);
  } catch {
    container.innerHTML = '<div class="card"><p class="aviso">Erro ao carregar agendamentos.</p></div>';
  }
}

function renderAgenda(lista, dataFiltrada) {
  const container = $('#agendaContainer');

  if (!Array.isArray(lista) || !lista.length) {
    const msg = dataFiltrada
      ? `Nenhum pet marcado para <strong>${fmtData(dataFiltrada)}</strong>.`
      : 'Nenhum agendamento encontrado para esse filtro.';
    container.innerHTML = `<div class="card"><p class="aviso">${msg}</p></div>`;
    $('#resumo').innerHTML = '';
    return;
  }

  const ativos = lista.filter(a => a.status !== 'cancelado');
  const total = ativos.reduce((s, a) => s + (Number(a.preco) || 0), 0);

  $('#resumo').innerHTML = `
    <div class="resumo-item"><span>${ativos.length}</span> agendamentos ativos</div>
    <div class="resumo-item"><span>${brl(total)}</span> total estimado</div>
  `;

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
  const waLink = telLimpo
    ? `https://wa.me/${telLimpo.startsWith('55') ? telLimpo : '55' + telLimpo}`
    : '#';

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
        <p><strong>Marcado em:</strong> ${formatarMarcadoEm(a.criadoEm)}</p>
        ${a.observacoes ? `<p><strong>Obs:</strong> ${a.observacoes}</p>` : ''}
      </div>

      <div class="pet-acoes">
        ${a.status !== 'confirmado' ? `<button data-acao="confirmado" data-id="${a.id}">✓ Confirmar</button>` : ''}
        ${a.status !== 'concluido' ? `<button data-acao="concluido" data-id="${a.id}">✔ Concluir</button>` : ''}
        ${a.status !== 'cancelado'
          ? `<button data-acao="cancelado" data-id="${a.id}">✕ Cancelar</button>`
          : `<button data-acao="pendente" data-id="${a.id}">↩ Reabrir</button>`
        }
        <button data-acao="notificar" data-id="${a.id}">💬 WhatsApp</button>
        <button data-acao="excluir" data-id="${a.id}">🗑 Excluir</button>
      </div>
    </div>
  `;
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-acao]');
  if (!btn) return;

  const acao = btn.dataset.acao;
  const id = btn.dataset.id;
  if (!id) return alert('Erro: ID não encontrado.');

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

$('#btn-atualizar')?.addEventListener('click', carregar);
$('#filtro-data')?.addEventListener('change', carregar);
$('#filtro-status')?.addEventListener('change', carregar);

$('#btn-hoje')?.addEventListener('click', () => {
  $('#filtro-data').value = hojeISO();
  carregar();
});

$('#btn-todos')?.addEventListener('click', () => {
  $('#filtro-data').value = '';
  carregar();
});

/* ===== AGENDAMENTO MANUAL ===== */
$('#btnToggleManual')?.addEventListener('click', () => {
  $('#manualFormBox').classList.toggle('hidden');
});

$('#btnCancelarManual')?.addEventListener('click', () => {
  $('#manualFormBox').classList.add('hidden');
});

$('#manualForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const payload = {
    servicoId: $('#manServico').value,
    data: $('#manData').value,
    hora: $('#manHora').value,
    pet: $('#manPet').value.trim(),
    porte: $('#manPorte').value,
    tutor: $('#manTutor').value.trim(),
    telefone: $('#manTelefone').value.trim(),
    observacoes: $('#manObs').value.trim()
  };

  try {
    const r = await fetch('/api/agendamentos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Erro ao salvar.');

    alert('✅ Agendamento manual criado!');
    e.target.reset();
    $('#manualFormBox').classList.add('hidden');
    carregar();
  } catch (err) {
    alert('❌ ' + err.message);
  }
});

/* ===== CONFIG AGENDA (ABA 2) ===== */
async function carregarConfigAgenda() {
  try {
    const j = await (await fetch('/api/agenda/config')).json();
    const cfg = j.config;

    $('#cfgInicio').value = cfg.horarioFuncionamento.inicio;
    $('#cfgFim').value = cfg.horarioFuncionamento.fim;
    $('#cfgIntervalo').value = cfg.horarioFuncionamento.intervaloMin;

    $$('.dia-check').forEach(chk => {
      chk.checked = cfg.diasFuncionamento.includes(Number(chk.value));
    });

    renderBloqueios(cfg.bloqueios || []);
    renderExtras(cfg.horariosExtras || []);
  } catch {
    console.warn('Erro ao carregar config da agenda');
  }
}

$('#btnSalvarCfg')?.addEventListener('click', async () => {
  const dias = [...$$('.dia-check')]
    .filter(c => c.checked)
    .map(c => Number(c.value));

  const payload = {
    horarioFuncionamento: {
      inicio: $('#cfgInicio').value || '09:00',
      fim: $('#cfgFim').value || '17:00',
      intervaloMin: Number($('#cfgIntervalo').value) || 60
    },
    diasFuncionamento: dias
  };

  const r = await fetch('/api/agenda/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (r.ok) {
    alert('✅ Horário padrão atualizado!');
    carregarConfigAgenda();
    atualizarPreview();
  } else {
    alert('❌ Erro ao salvar.');
  }
});

$('#btnAddBloq')?.addEventListener('click', async () => {
  const data = $('#bloqData').value;
  const diaTodo = $('#bloqDiaTodo').checked;
  const hora = $('#bloqHora').value;
  const motivo = $('#bloqMotivo').value.trim();

  if (!data) return alert('Escolha a data.');
  if (!diaTodo && !hora) return alert('Escolha a hora ou marque "dia todo".');

  const r = await fetch('/api/agenda/bloqueios', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data, hora: diaTodo ? 'DIA_TODO' : hora, motivo, diaTodo })
  });

  if (r.ok) {
    alert('🚫 Bloqueio adicionado!');
    $('#bloqHora').value = '';
    $('#bloqMotivo').value = '';
    $('#bloqDiaTodo').checked = false;
    carregarConfigAgenda();
    atualizarPreview();
  } else {
    alert('❌ Erro ao bloquear.');
  }
});

$('#btnAddExtra')?.addEventListener('click', async () => {
  const data = $('#extraData').value;
  const hora = $('#extraHora').value;

  if (!data || !hora) return alert('Preencha data e horário.');

  const r = await fetch('/api/agenda/extras', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data, hora })
  });

  if (r.ok) {
    alert('⭐ Horário extra adicionado!');
    $('#extraHora').value = '';
    carregarConfigAgenda();
    atualizarPreview();
  } else {
    alert('❌ Erro ao adicionar extra.');
  }
});

function renderBloqueios(lista) {
  const box = $('#listBloqueios');
  if (!box) return;

  if (!lista.length) {
    box.innerHTML = '<p class="aviso">Nenhum bloqueio ativo.</p>';
    return;
  }

  box.innerHTML = lista.map(b => `
    <div class="item-config">
      <div>
        <strong>📅 ${fmtData(b.data)}</strong>
        — ${b.diaTodo || b.hora === 'DIA_TODO' ? 'Dia inteiro' : b.hora}
        ${b.motivo ? `<span class="muted">(${b.motivo})</span>` : ''}
      </div>
      <button type="button" class="btn-remove" data-remove-bloq="${b.id}">Remover</button>
    </div>
  `).join('');
}

function renderExtras(lista) {
  const box = $('#listExtras');
  if (!box) return;

  if (!lista.length) {
    box.innerHTML = '<p class="aviso">Nenhum horário extra ativo.</p>';
    return;
  }

  box.innerHTML = lista.map(e => `
    <div class="item-config">
      <div>
        <strong>📅 ${fmtData(e.data)}</strong> — ⭐ ${e.hora}
      </div>
      <button type="button" class="btn-remove" data-remove-extra="${e.id}">Remover</button>
    </div>
  `).join('');
}

document.addEventListener('click', async (e) => {
  const b1 = e.target.closest('[data-remove-bloq]');
  if (b1) {
    if (!confirm('Remover este bloqueio?')) return;
    await fetch('/api/agenda/bloqueios/' + encodeURIComponent(b1.dataset.removeBloq), {
      method: 'DELETE'
    });
    carregarConfigAgenda();
    atualizarPreview();
    return;
  }

  const b2 = e.target.closest('[data-remove-extra]');
  if (b2) {
    if (!confirm('Remover este horário extra?')) return;
    await fetch('/api/agenda/extras/' + encodeURIComponent(b2.dataset.removeExtra), {
      method: 'DELETE'
    });
    carregarConfigAgenda();
    atualizarPreview();
  }
});

/* ===== PRÉVIA DO DIA ===== */
async function atualizarPreview() {
  const data = $('#prevData')?.value;
  const servicoId = $('#prevServico')?.value;
  const box = $('#previewSlots');
  if (!box) return;

  if (!data || !servicoId) {
    box.innerHTML = '<p class="aviso">Escolha uma data e um serviço.</p>';
    return;
  }

  box.innerHTML = '<p class="aviso">Carregando horários...</p>';

  try {
    const r = await fetch(`/api/agendamentos/horarios?data=${data}&servicoId=${servicoId}`);
    const j = await r.json();

    if (j.fechado || !j.slots?.length) {
      box.innerHTML = '<p class="aviso">Dia fechado / sem horários padrão. Você pode adicionar um horário extra acima.</p>';
      return;
    }

    box.innerHTML = j.slots.map(s => {
      let cls = '';
      let label = `✅ ${s.hora}`;
      let title = 'Livre — clique para bloquear';

      if (s.bloqueado) {
        cls = 'slot-bloq';
        label = `🚫 ${s.hora}`;
        title = `Bloqueado: ${s.motivo || ''} — clique para desbloquear`;
      } else if (s.conflito) {
        cls = 'slot-ocup';
        label = `🐶 ${s.hora}`;
        title = 'Já possui agendamento';
      } else if (s.extra) {
        label = `⭐ ${s.hora}`;
        title = 'Horário extra — clique para bloquear';
      }

      return `<button type="button" class="slot-prev ${cls}" data-prev-hora="${s.hora}" data-bloqueado="${s.bloqueado ? '1' : '0'}" data-conflito="${s.conflito ? '1' : '0'}" title="${title}">${label}</button>`;
    }).join('');
  } catch {
    box.innerHTML = '<p class="aviso">Erro ao carregar prévia.</p>';
  }
}

$('#btnPreview')?.addEventListener('click', atualizarPreview);
$('#prevData')?.addEventListener('change', atualizarPreview);
$('#prevServico')?.addEventListener('change', atualizarPreview);

$('#previewSlots')?.addEventListener('click', async (e) => {
  const btn = e.target.closest('.slot-prev');
  if (!btn) return;

  if (btn.dataset.conflito === '1') {
    return alert('Este horário já possui um pet agendado. Cancele o agendamento na aba Agenda primeiro.');
  }

  const data = $('#prevData').value;
  const hora = btn.dataset.prevHora;
  const bloqueado = btn.dataset.bloqueado === '1';

  if (bloqueado) {
    const cfgRes = await (await fetch('/api/agenda/config')).json();
    const bl = (cfgRes.config.bloqueios || []).find(
      b => b.data === data && (b.hora === hora || b.diaTodo || b.hora === 'DIA_TODO')
    );
    if (!bl) return alert('Não encontrei o bloqueio correspondente (pode ser dia todo). Remova na lista de bloqueios.');
    if (!confirm(`Desbloquear ${fmtData(data)} às ${hora}?`)) return;
    await fetch('/api/agenda/bloqueios/' + encodeURIComponent(bl.id), { method: 'DELETE' });
  } else {
    const motivo = prompt('Motivo do bloqueio (opcional):', 'Bloqueado pela loja');
    if (motivo === null) return;
    await fetch('/api/agenda/bloqueios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, hora, motivo })
    });
  }

  carregarConfigAgenda();
  atualizarPreview();
});

/* ===== INIT ===== */
(async function initAdmin() {
  await carregarServicos();

  const hoje = hojeISO();
  if ($('#bloqData')) $('#bloqData').value = hoje;
  if ($('#extraData')) $('#extraData').value = hoje;
  if ($('#prevData')) $('#prevData').value = hoje;
  if ($('#manData')) $('#manData').value = hoje;

  // Começa mostrando o dia de hoje (você pode mudar ou clicar em "Ver todos")
  if ($('#filtro-data')) $('#filtro-data').value = hoje;
  carregar();
  carregarConfigAgenda();
})();

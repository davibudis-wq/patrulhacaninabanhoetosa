const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const TOKEN_KEY = 'petbanho_admin_token';
let token = sessionStorage.getItem(TOKEN_KEY) || '';
let servicosCache = [];
let agendamentosCache = [];
let painelIniciado = false;

/* ===== HELPER DE FETCH AUTENTICADO ===== */
async function apiFetch(url, options = {}) {
  const opts = { ...options };
  opts.headers = {
    ...(opts.headers || {}),
    Authorization: 'Bearer ' + token
  };

  const resp = await fetch(url, opts);

  if (resp.status === 401) {
    sair(false);
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  return resp;
}

/* ===== WHATSAPP DIRETO ===== */
function criarLinkWhatsApp(telefone, texto) {
  const telLimpo = String(telefone || '').replace(/\D/g, '');
  if (!telLimpo) return '';
  const numero = telLimpo.startsWith('55') ? telLimpo : '55' + telLimpo;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

/* ===== MOSTRAR / ESCONDER TELAS ===== */
function mostrarApp() {
  $('#loginScreen').classList.add('hidden');
  $('#adminApp').classList.remove('hidden');
  iniciarPainel();
}

function sair(mostrarMsg = true) {
  token = '';
  sessionStorage.removeItem(TOKEN_KEY);

  $('#adminApp').classList.add('hidden');
  $('#loginScreen').classList.remove('hidden');

  if (mostrarMsg) {
    $('#loginMsg').innerHTML = '';
    $('#loginMsg').className = 'status-msg';
    $('#loginPass').value = '';
  }
}

/* ===== LOGIN ===== */
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const msg = $('#loginMsg');
  msg.innerHTML = '';
  msg.className = 'status-msg';

  const usuario = $('#loginUser').value.trim();
  const senha = $('#loginPass').value;
  const btn = $('#btnEntrar');

  btn.disabled = true;
  btn.textContent = 'Entrando...';

  try {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, senha })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Usuário ou senha inválidos.');

    token = j.token;
    sessionStorage.setItem(TOKEN_KEY, token);
    mostrarApp();
  } catch (err) {
    msg.className = 'status-msg erro';
    msg.innerHTML = '❌ ' + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar no Painel';
  }
});

$('#btnLogout').addEventListener('click', () => {
  if (confirm('Deseja sair do painel admin?')) sair();
});

/* ===== VERIFICAR TOKEN AO ABRIR A PÁGINA ===== */
(async function verificarLogin() {
  if (!token) {
    sair(false);
    return;
  }

  try {
    const r = await fetch('/api/auth/verificar', {
      headers: { Authorization: 'Bearer ' + token }
    });

    if (r.ok) {
      mostrarApp();
    } else {
      sair(false);
    }
  } catch {
    sair(false);
  }
})();

/* ===== INICIAR PAINEL (SÓ DEPOIS DO LOGIN) ===== */
async function iniciarPainel() {
  if (painelIniciado) {
    carregar();
    carregarConfigAgenda();
    return;
  }
  painelIniciado = true;

  configurarEventos();
  await carregarServicos();

  const hoje = hojeISO();
  if ($('#bloqData')) $('#bloqData').value = hoje;
  if ($('#extraData')) $('#extraData').value = hoje;
  if ($('#prevData')) $('#prevData').value = hoje;
  if ($('#manData')) $('#manData').value = hoje;

  if ($('#filtro-data')) $('#filtro-data').value = hoje;

  carregar();
  carregarConfigAgenda();
}

/* ===== UTILITÁRIOS ===== */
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

/* ===== SERVIÇOS ===== */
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

/* ===== EVENTOS ===== */
function configurarEventos() {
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

    const r = await apiFetch('/api/agenda/config', {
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

    const r = await apiFetch('/api/agenda/bloqueios', {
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

    const r = await apiFetch('/api/agenda/extras', {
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
      const cfgRes = await (await apiFetch('/api/agenda/config')).json();
      const bl = (cfgRes.config.bloqueios || []).find(
        b => b.data === data && (b.hora === hora || b.diaTodo || b.hora === 'DIA_TODO')
      );
      if (!bl) return alert('Não encontrei o bloqueio correspondente (pode ser dia todo). Remova na lista de bloqueios.');
      if (!confirm(`Desbloquear ${fmtData(data)} às ${hora}?`)) return;
      await apiFetch('/api/agenda/bloqueios/' + encodeURIComponent(bl.id), { method: 'DELETE' });
    } else {
      const motivo = prompt('Motivo do bloqueio (opcional):', 'Bloqueado pela loja');
      if (motivo === null) return;
      await apiFetch('/api/agenda/bloqueios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, hora, motivo })
      });
    }

    carregarConfigAgenda();
    atualizarPreview();
  });

  /* ===== CLIQUES NOS CARDS DA AGENDA ===== */
  document.addEventListener('click', async (e) => {
    const btnAcao = e.target.closest('button[data-acao]');
    if (btnAcao) {
      const acao = btnAcao.dataset.acao;
      const id = btnAcao.dataset.id;
      if (!id) return alert('Erro: ID não encontrado.');

      const ag = agendamentosCache.find(x => String(x.id) === String(id));

      if (acao === 'excluir') {
        if (!confirm('Excluir APENAS este agendamento?')) return;
        await apiFetch('/api/agendamentos/' + encodeURIComponent(id), { method: 'DELETE' });
        carregar();
        return;
      }

      /* 💬 BOTÃO WHATSAPP: abre conversa direta com o tutor */
      if (acao === 'notificar') {
        if (!ag) return alert('Agendamento não encontrado.');
        const texto =
`Olá${ag.tutor ? ' ' + ag.tutor : ''}! Aqui é da Patrulha Canina Banho e Tosa 🐾

Vamos conversar sobre o agendamento do(a) *${ag.pet || 'seu pet'}*${ag.data ? ` para ${fmtData(ag.data)} às ${ag.hora}` : ''}?`;

        const link = criarLinkWhatsApp(ag.telefone, texto);
        if (!link) return alert('Telefone do tutor não encontrado.');
        window.open(link, '_blank');
        return;
      }

      if (acao === 'cancelado' && !confirm('Cancelar APENAS o agendamento deste pet?')) return;

      const r = await apiFetch('/api/agendamentos/' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: acao })
      });

      /* ✓ CONFIRMAR: abre WhatsApp com mensagem de confirmação */
      if (r.ok && acao === 'confirmado' && ag) {
        const dataFmt = fmtData(ag.data);
        const precoTexto = isNaN(Number(ag.preco))
          ? ag.preco
          : `${brl(ag.preco)} (a partir de)`;

        const textoConfirmacao =
`Olá, ${ag.tutor}! 🐾 *Patrulha Canina Banho e Tosa*

✅ Seu agendamento foi *CONFIRMADO*!

🐶 *Pet:* ${ag.pet}${ag.porte ? ` (${ag.porte})` : ''}
🛁 *Serviço:* ${ag.servico}
📅 *Data:* ${dataFmt}
🕐 *Horário:* ${ag.hora}
💰 *Valor:* ${precoTexto}${ag.observacoes ? `\n📝 *Obs:* ${ag.observacoes}` : ''}

Qualquer dúvida é só responder esta mensagem!`;

        const link = criarLinkWhatsApp(ag.telefone, textoConfirmacao);
        if (link) window.open(link, '_blank');
      }

      /* ✅ FINALIZADO: avisa o cliente que o pet está pronto para buscar */
      if (r.ok && acao === 'concluido' && ag) {
        const precoTexto = isNaN(Number(ag.preco)) ? ag.preco : brl(ag.preco);

        const textoFinalizado =
`Olá, ${ag.tutor}! 🐾 *Patrulha Canina Banho e Tosa*

✅ O banho e tosa do(a) *${ag.pet}* está *FINALIZADO* e prontinho! 🎉

🛁 *Serviço:* ${ag.servico}
💰 *Valor:* ${precoTexto}

Já pode vir buscar! Estamos te esperando. 🐶💚`;

        const link = criarLinkWhatsApp(ag.telefone, textoFinalizado);
        if (link) window.open(link, '_blank');
      }

      carregar();
      return;
    }

    const b1 = e.target.closest('[data-remove-bloq]');
    if (b1) {
      if (!confirm('Remover este bloqueio?')) return;
      await apiFetch('/api/agenda/bloqueios/' + encodeURIComponent(b1.dataset.removeBloq), {
        method: 'DELETE'
      });
      carregarConfigAgenda();
      atualizarPreview();
      return;
    }

    const b2 = e.target.closest('[data-remove-extra]');
    if (b2) {
      if (!confirm('Remover este horário extra?')) return;
      await apiFetch('/api/agenda/extras/' + encodeURIComponent(b2.dataset.removeExtra), {
        method: 'DELETE'
      });
      carregarConfigAgenda();
      atualizarPreview();
    }
  });
}

/* ===== CARREGAR AGENDA ===== */
async function carregar() {
  const data = $('#filtro-data').value;
  const status = $('#filtro-status').value;
  const qs = new URLSearchParams();
  if (data) qs.set('data', data);
  if (status) qs.set('status', status);

  const container = $('#agendaContainer');
  container.innerHTML = '<div class="card"><p class="aviso">Carregando agenda...</p></div>';

  try {
    const lista = await (await apiFetch('/api/agendamentos?' + qs)).json();
    agendamentosCache = Array.isArray(lista) ? lista : [];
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

  const statusLabel = a.status === 'concluido' ? 'finalizado' : a.status;

  return `
    <div class="pet-card-admin status-${a.status}">
      <div class="pet-card-top">
        <div>
          <strong class="pet-nome">🐶 ${a.pet || 'Pet'}</strong>
          ${a.porte ? `<span class="pet-porte">(${a.porte})</span>` : ''}
        </div>
        <span class="tag ${a.status}">${statusLabel}</span>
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
        ${a.status !== 'concluido' ? `<button data-acao="concluido" data-id="${a.id}">✅ Finalizado</button>` : ''}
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

/* ===== CONFIG AGENDA ===== */
async function carregarConfigAgenda() {
  try {
    const j = await (await apiFetch('/api/agenda/config')).json();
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

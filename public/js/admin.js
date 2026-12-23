const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const TOKEN_KEY = 'petbanho_admin_token';
let token = sessionStorage.getItem(TOKEN_KEY) || '';
let servicosCache = [];
let agendamentosCache = [];
let painelIniciado = false;
let ultimoCountPendentes = -1;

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
  const t = String(telefone || '').replace(/\D/g, '');
  if (!t) return '';
  const numero = t.startsWith('55') ? t : '55' + t;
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

/* ===== NOTIFICAÇÕES PUSH / ALERTAS ===== */
async function configurarNotificacoes() {
  if (!('Notification' in window)) {
    alert('Seu navegador não suporta notificações.');
    return;
  }

  try {
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      localStorage.setItem('petbanho_notif', '1');
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        reg.showNotification('🐾 Notificações ativadas!', {
          body: 'Você será avisada quando entrar um novo agendamento.',
          icon: '/imgs/logo.png'
        });
      }
      alert('✅ Notificações ativadas com sucesso!');
    } else {
      alert('❌ Permissão negada. Ative nas configurações do navegador.');
    }
  } catch {
    alert('Não foi possível ativar as notificações.');
  }
}

$('#btnNotif')?.addEventListener('click', configurarNotificacoes);

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [800, 1000].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = f;
      gain.gain.value = 0.15;
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.15);
    });
  } catch {}
}

async function checarNovos() {
  if (!token) return;

  try {
    const r = await apiFetch('/api/agendamentos?status=pendente');
    const lista = await r.json();
    const count = Array.isArray(lista) ? lista.length : 0;

    if (ultimoCountPendentes !== -1 && count > ultimoCountPendentes) {
      const novos = count - ultimoCountPendentes;
      beep();

      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const reg = await navigator.serviceWorker?.ready;
          if (reg) {
            reg.showNotification('🐾 Novo agendamento!', {
              body: `${novos} pet(s) aguardando confirmação.`,
              icon: '/imgs/logo.png',
              badge: '/imgs/logo.png'
            });
          } else {
            new Notification('🐾 Novo agendamento!', {
              body: `${novos} pet(s) aguardando confirmação.`
            });
          }
        } catch {
          new Notification('🐾 Novo agendamento!', {
            body: `${novos} pet(s) aguardando confirmação.`
          });
        }
      }
    }

    ultimoCountPendentes = count;
    const badge = $('#badgePendentes');
    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-block' : 'none';
    }
  } catch {}
}

setInterval(checarNovos, 25000);

/* ===== VERIFICAR TOKEN ===== */
(async function verificarLogin() {
  if (!token) { sair(false); return; }
  try {
    const r = await fetch('/api/auth/verificar', {
      headers: { Authorization: 'Bearer ' + token }
    });
    if (r.ok) {
      mostrarApp();
      checarNovos();
    } else {
      sair(false);
    }
  } catch {
    sair(false);
  }
})();

/* ===== INICIAR PAINEL ===== */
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
  ['bloqData', 'extraData', 'prevData', 'manData'].forEach(id => {
    const el = $('#' + id);
    if (el) el.value = hoje;
  });

  if ($('#filtro-data')) $('#filtro-data').value = hoje;

  const mesAtual = new Date().toISOString().slice(0, 7);
  if ($('#relMes')) $('#relMes').value = mesAtual;

  carregar();
  carregarConfigAgenda();
  carregarRelatorio();
  carregarGaleriaAdmin();
  checarNovos();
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

function amanhaISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}

function enderecoDoAgendamento(ag) {
  if (ag.enderecoCompleto) return ag.enderecoCompleto;
  if (!ag.endereco) return '';
  const cep = String(ag.cep || '').replace(/\D/g, '');
  const cepFmt = cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : ag.cep || '';
  return [
    `${ag.endereco}, ${ag.numero || ''}${ag.complemento ? ' - ' + ag.complemento : ''}`.trim(),
    cepFmt ? `CEP ${cepFmt}` : ''
  ].filter(Boolean).join(' - ');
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
      ['tab-agenda', 'tab-horarios', 'tab-relatorio', 'tab-galeria'].forEach(id => {
        const el = $('#' + id);
        if (el) el.classList.toggle('hidden', id !== target);
      });

      if (target === 'tab-horarios') carregarConfigAgenda();
      if (target === 'tab-relatorio') carregarRelatorio();
      if (target === 'tab-galeria') carregarGaleriaAdmin();
    });
  });

  $('#btn-atualizar')?.addEventListener('click', carregar);
  $('#filtro-data')?.addEventListener('change', carregar);
  $('#filtro-status')?.addEventListener('change', carregar);

  $('#btn-hoje')?.addEventListener('click', () => { $('#filtro-data').value = hojeISO(); carregar(); });
  $('#btn-amanha')?.addEventListener('click', () => { $('#filtro-data').value = amanhaISO(); carregar(); });
  $('#btn-todos')?.addEventListener('click', () => { $('#filtro-data').value = ''; carregar(); });

  $('#btnToggleManual')?.addEventListener('click', () => $('#manualFormBox').classList.toggle('hidden'));
  $('#btnCancelarManual')?.addEventListener('click', () => $('#manualFormBox').classList.add('hidden'));

  $('#manualForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const payload = {
      servicoId: $('#manServico').value,
      data: $('#manData').value,
      hora: $('#manHora').value,
      pet: $('#manPet').value.trim(),
      raca: 'Não informada',
      porte: $('#manPorte').value,
      tutor: $('#manTutor').value.trim(),
      telefone: $('#manTelefone').value.trim(),
      observacoes: $('#manObs').value.trim(),
      cep: '00000000',
      endereco: 'Retirada na loja',
      numero: 'S/N'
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
    const dias = [...$$('.dia-check')].filter(c => c.checked).map(c => Number(c.value));
    const payload = {
      horarioFuncionamento: {
        inicio: $('#cfgInicio').value || '09:00',
        fim: $('#cfgFim').value || '17:00',
        intervaloMin: Number($('#cfgIntervalo').value) || 60
      },
      diasFuncionamento: dias
    };
    const r = await apiFetch('/api/agenda/config', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (r.ok) { alert('✅ Salvo!'); carregarConfigAgenda(); atualizarPreview(); }
    else alert('❌ Erro.');
  });

  $('#btnAddBloq')?.addEventListener('click', async () => {
    const data = $('#bloqData').value;
    const diaTodo = $('#bloqDiaTodo').checked;
    const hora = $('#bloqHora').value;
    const motivo = $('#bloqMotivo').value.trim();
    if (!data) return alert('Escolha a data.');
    if (!diaTodo && !hora) return alert('Escolha a hora ou marque dia todo.');
    const r = await apiFetch('/api/agenda/bloqueios', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, hora: diaTodo ? 'DIA_TODO' : hora, motivo, diaTodo })
    });
    if (r.ok) {
      alert('🚫 Bloqueado!');
      $('#bloqHora').value = ''; $('#bloqMotivo').value = ''; $('#bloqDiaTodo').checked = false;
      carregarConfigAgenda(); atualizarPreview();
    } else alert('❌ Erro.');
  });

  $('#btnAddExtra')?.addEventListener('click', async () => {
    const data = $('#extraData').value;
    const hora = $('#extraHora').value;
    if (!data || !hora) return alert('Preencha data e hora.');
    const r = await apiFetch('/api/agenda/extras', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, hora })
    });
    if (r.ok) {
      alert('⭐ Extra adicionado!');
      $('#extraHora').value = '';
      carregarConfigAgenda(); atualizarPreview();
    } else alert('❌ Erro.');
  });

  $('#btnPreview')?.addEventListener('click', atualizarPreview);
  $('#prevData')?.addEventListener('change', atualizarPreview);
  $('#prevServico')?.addEventListener('change', atualizarPreview);

  $('#previewSlots')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.slot-prev');
    if (!btn) return;
    if (btn.dataset.conflito === '1') return alert('Este horário já possui um pet.');
    const data = $('#prevData').value;
    const hora = btn.dataset.prevHora;
    const bloqueado = btn.dataset.bloqueado === '1';

    if (bloqueado) {
      const cfgRes = await (await apiFetch('/api/agenda/config')).json();
      const bl = (cfgRes.config.bloqueios || []).find(b => b.data === data && (b.hora === hora || b.diaTodo || b.hora === 'DIA_TODO'));
      if (!bl) return alert('Bloqueio de dia todo. Remova na lista.');
      if (!confirm(`Desbloquear?`)) return;
      await apiFetch('/api/agenda/bloqueios/' + encodeURIComponent(bl.id), { method: 'DELETE' });
    } else {
      const motivo = prompt('Motivo:', 'Bloqueado pela loja');
      if (motivo === null) return;
      await apiFetch('/api/agenda/bloqueios', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, hora, motivo })
      });
    }
    carregarConfigAgenda(); atualizarPreview();
  });

  /* RELATÓRIO */
  $('#btnFiltrarRelatorio')?.addEventListener('click', carregarRelatorio);
  $('#btnAtualizarRelatorio')?.addEventListener('click', carregarRelatorio);

  /* GALERIA */
  $('#galAntes')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $('#galStatus').textContent = 'Processando foto ANTES...';
    try {
      const dataUrl = await comprimirImagem(file);
      $('#previewAntes').innerHTML = `<img src="${dataUrl}" alt="Antes">`;
      $('#previewAntes').dataset.dataUrl = dataUrl;
      $('#galStatus').textContent = '';
    } catch {
      $('#galStatus').textContent = 'Erro ao processar foto ANTES.';
    }
  });

  $('#galDepois')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $('#galStatus').textContent = 'Processando foto DEPOIS...';
    try {
      const dataUrl = await comprimirImagem(file);
      $('#previewDepois').innerHTML = `<img src="${dataUrl}" alt="Depois">`;
      $('#previewDepois').dataset.dataUrl = dataUrl;
      $('#galStatus').textContent = '';
    } catch {
      $('#galStatus').textContent = 'Erro ao processar foto DEPOIS.';
    }
  });

  $('#galeriaForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const pet = $('#galPet').value.trim();
    const servico = $('#galServico').value.trim();
    const antes = $('#previewAntes')?.dataset.dataUrl || '';
    const depois = $('#previewDepois')?.dataset.dataUrl || '';

    if (!pet) return alert('Informe o nome do pet.');
    if (!antes && !depois) return alert('Envie ao menos uma foto (Antes ou Depois).');

    const btn = $('#btnSalvarGaleria');
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    try {
      const r = await apiFetch('/api/galeria', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pet, servico, antes, depois })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || 'Erro ao salvar.');

      alert('✅ Fotos salvas com sucesso!');
      e.target.reset();
      $('#previewAntes').innerHTML = '';
      $('#previewDepois').innerHTML = '';
      $('#previewAntes').dataset.dataUrl = '';
      $('#previewDepois').dataset.dataUrl = '';
      carregarGaleriaAdmin();
    } catch (err) {
      alert('❌ ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 Salvar Antes & Depois';
    }
  });

  document.addEventListener('click', handleCardClick);
}

/* ===== COMPRIMIR IMAGEM NO NAVEGADOR (funciona celular e PC) ===== */
function comprimirImagem(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ===== CLIQUES NOS CARDS / LISTAS ===== */
async function handleCardClick(e) {
  const btnAcao = e.target.closest('button[data-acao]');
  if (btnAcao) {
    const acao = btnAcao.dataset.acao;
    const id = btnAcao.dataset.id;
    if (!id) return alert('ID não encontrado.');

    const ag = agendamentosCache.find(x => String(x.id) === String(id));

    if (acao === 'excluir') {
      if (!confirm('Excluir APENAS este agendamento?')) return;
      await apiFetch('/api/agendamentos/' + encodeURIComponent(id), { method: 'DELETE' });
      carregar();
      return;
    }

    if (acao === 'notificar') {
      if (!ag) return alert('Agendamento não encontrado.');
      const linkCanc = `${location.origin}/cancelar.html?id=${ag.id}`;
      const texto =
`Olá${ag.tutor ? ' ' + ag.tutor : ''}! Aqui é da Patrulha Canina Banho e Tosa 🐾

Vamos conversar sobre o agendamento do(a) *${ag.pet || 'seu pet'}*${ag.data ? ` para ${fmtData(ag.data)} às ${ag.hora}` : ''}?

🔗 Caso precise cancelar: ${linkCanc}`;
      const link = criarLinkWhatsApp(ag.telefone, texto);
      if (!link) return alert('Telefone do tutor não encontrado.');
      window.open(link, '_blank');
      return;
    }

    if (acao === 'lembrete') {
      if (!ag) return;
      const texto =
`Olá, ${ag.tutor}! 🐾 *Patrulha Canina Banho e Tosa*

Passando para lembrar do agendamento do(a) *${ag.pet}* amanhã (${fmtData(ag.data)}) às ${ag.hora}! 🛁

🛁 Serviço: ${ag.servico}

Qualquer coisa é só responder! 🐶`;
      const link = criarLinkWhatsApp(ag.telefone, texto);
      if (link) window.open(link, '_blank');
      return;
    }

    if (acao === 'cancelado' && !confirm('Cancelar APENAS este pet?')) return;

    const r = await apiFetch('/api/agendamentos/' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: acao })
    });

    if (r.ok && acao === 'confirmado' && ag) {
      const linkCanc = `${location.origin}/cancelar.html?id=${ag.id}`;
      const precoTexto = isNaN(Number(ag.preco)) ? ag.preco : `${brl(ag.preco)} (a partir de)`;
      const enderecoTexto = enderecoDoAgendamento(ag);

      const texto =
`Olá, ${ag.tutor}! 🐾 *Patrulha Canina Banho e Tosa*

✅ Seu agendamento foi *CONFIRMADO*!

🐶 *Pet:* ${ag.pet}${ag.raca ? ` (${ag.raca})` : ''}${ag.porte ? ` - Porte ${ag.porte}` : ''}
🛁 *Serviço:* ${ag.servico}
📅 *Data:* ${fmtData(ag.data)}
🕐 *Horário:* ${ag.hora}
💰 *Valor:* ${precoTexto}${enderecoTexto ? `\n🏠 *Endereço:* ${enderecoTexto}` : ''}${ag.observacoes ? `\n📝 *Obs:* ${ag.observacoes}` : ''}

🔗 Caso precise cancelar: ${linkCanc}

Qualquer dúvida é só responder!`;

      const link = criarLinkWhatsApp(ag.telefone, texto);
      if (link) window.open(link, '_blank');
    }

    if (r.ok && acao === 'concluido' && ag) {
      const precoTexto = isNaN(Number(ag.preco)) ? ag.preco : brl(ag.preco);
      const texto =
`Olá, ${ag.tutor}! 🐾 *Patrulha Canina Banho e Tosa*

✅ O banho e tosa do(a) *${ag.pet}* está *FINALIZADO* e prontinho! 🎉

🛁 *Serviço:* ${ag.servico}
💰 *Valor:* ${precoTexto}

Já pode vir buscar! Estamos te esperando. 🐶💚`;

      const link = criarLinkWhatsApp(ag.telefone, texto);
      if (link) window.open(link, '_blank');
    }

    carregar();
    return;
  }

  const b1 = e.target.closest('[data-remove-bloq]');
  if (b1) {
    if (!confirm('Remover bloqueio?')) return;
    await apiFetch('/api/agenda/bloqueios/' + encodeURIComponent(b1.dataset.removeBloq), { method: 'DELETE' });
    carregarConfigAgenda(); atualizarPreview(); return;
  }

  const b2 = e.target.closest('[data-remove-extra]');
  if (b2) {
    if (!confirm('Remover extra?')) return;
    await apiFetch('/api/agenda/extras/' + encodeURIComponent(b2.dataset.removeExtra), { method: 'DELETE' });
    carregarConfigAgenda(); atualizarPreview(); return;
  }

  const b3 = e.target.closest('[data-del-galeria]');
  if (b3) {
    if (!confirm('Excluir esta foto da galeria?')) return;
    await apiFetch('/api/galeria/' + encodeURIComponent(b3.dataset.delGaleria), { method: 'DELETE' });
    carregarGaleriaAdmin();
  }
}

/* ===== CARREGAR AGENDA ===== */
async function carregar() {
  const data = $('#filtro-data').value;
  const status = $('#filtro-status').value;
  const qs = new URLSearchParams();
  if (data) qs.set('data', data);
  if (status) qs.set('status', status);

  const container = $('#agendaContainer');
  container.innerHTML = '<div class="card"><p class="aviso">Carregando...</p></div>';

  try {
    const lista = await (await apiFetch('/api/agendamentos?' + qs)).json();
    agendamentosCache = Array.isArray(lista) ? lista : [];
    renderAgenda(lista, data);
    atualizarAvisoAmanha();
  } catch {
    container.innerHTML = '<div class="card"><p class="aviso">Erro ao carregar.</p></div>';
  }
}

async function atualizarAvisoAmanha() {
  try {
    const r = await apiFetch('/api/agendamentos?data=' + amanhaISO());
    const lista = await r.json();
    const ativos = (lista || []).filter(a => a.status !== 'cancelado');
    const box = $('#avisoAmanha');
    if (!box) return;
    if (!ativos.length) { box.classList.add('hidden'); return; }

    box.classList.remove('hidden');
    box.innerHTML = `🔔 <strong>${ativos.length} pet(s)</strong> agendado(s) para amanhã (${fmtData(amanhaISO())}) — <a href="#" id="btnVerAmanha" style="color:inherit; font-weight:800;">clique para ver</a>`;

    $('#btnVerAmanha')?.addEventListener('click', (ev) => {
      ev.preventDefault();
      $('#filtro-data').value = amanhaISO();
      carregar();
    });
  } catch {}
}

function renderAgenda(lista, dataFiltrada) {
  const container = $('#agendaContainer');

  if (!Array.isArray(lista) || !lista.length) {
    const msg = dataFiltrada
      ? `Nenhum pet marcado para <strong>${fmtData(dataFiltrada)}</strong>.`
      : 'Nenhum agendamento encontrado.';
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

  const amanha = amanhaISO();
  const diasOrdenados = Object.keys(porData).sort();

  container.innerHTML = diasOrdenados.map(dia => {
    const horarios = Object.keys(porData[dia]).sort();
    const ehAmanha = dia === amanha;

    return `
      <section class="agenda-dia">
        <div class="agenda-dia-header ${ehAmanha ? 'amanha' : ''}">
          <h2>${ehAmanha ? '🔔 ' : '📅 '}${fmtData(dia)}${ehAmanha ? ' (amanhã)' : ''}</h2>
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
                  ${pets.map(a => renderPetCard(a, ehAmanha)).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');
}

function renderPetCard(a, ehAmanha) {
  const telLimpo = String(a.telefone || '').replace(/\D/g, '');
  const waLink = telLimpo ? `https://wa.me/${telLimpo.startsWith('55') ? telLimpo : '55' + telLimpo}` : '#';
  const linkCanc = `${location.origin}/cancelar.html?id=${a.id}`;
  const statusLabel = a.status === 'concluido' ? 'finalizado' : a.status;
  const enderecoTexto = enderecoDoAgendamento(a);

  return `
    <div class="pet-card-admin status-${a.status} ${ehAmanha ? 'amanha' : ''}">
      <div class="pet-card-top">
        <div>
          <strong class="pet-nome">🐶 ${a.pet || 'Pet'}</strong>
          ${a.raca ? `<span class="pet-porte">(${a.raca}${a.porte ? `, ${a.porte}` : ''})</span>` : (a.porte ? `<span class="pet-porte">(${a.porte})</span>` : '')}
        </div>
        <span class="tag ${a.status}">${statusLabel}</span>
      </div>

      <div class="pet-info">
        <p><strong>Serviço:</strong> ${a.servico}</p>
        <p><strong>Valor:</strong> ${brl(a.preco)}</p>
        <p><strong>Tutor:</strong> ${a.tutor}</p>
        <p><strong>WhatsApp:</strong> <a href="${waLink}" target="_blank">${a.telefone || '-'}</a></p>
        ${enderecoTexto ? `<p><strong>🏠 Endereço:</strong> ${enderecoTexto}</p>` : ''}
        <p><strong>Marcado em:</strong> ${formatarMarcadoEm(a.criadoEm)}</p>
        ${a.observacoes ? `<p><strong>Obs:</strong> ${a.observacoes}</p>` : ''}
        <p style="font-size:.7rem; color:var(--muted); margin-top:4px; word-break:break-all;">
          🔗 <a href="${linkCanc}" target="_blank" style="color:var(--muted);">Link do cliente</a>
        </p>
      </div>

      <div class="pet-acoes">
        ${a.status !== 'confirmado' ? `<button data-acao="confirmado" data-id="${a.id}">✓ Confirmar</button>` : ''}
        ${a.status !== 'concluido' ? `<button data-acao="concluido" data-id="${a.id}">✅ Finalizado</button>` : ''}
        ${ehAmanha && a.status !== 'cancelado' ? `<button data-acao="lembrete" data-id="${a.id}">🔔 Lembrete</button>` : ''}
        ${a.status !== 'cancelado'
          ? `<button data-acao="cancelado" data-id="${a.id}">✕ Cancelar</button>`
          : `<button data-acao="pendente" data-id="${a.id}">↩ Reabrir</button>`}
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
  const box = $('#listBloqueios'); if (!box) return;
  if (!lista.length) { box.innerHTML = '<p class="aviso">Nenhum bloqueio.</p>'; return; }
  box.innerHTML = lista.map(b => `
    <div class="item-config">
      <div><strong>📅 ${fmtData(b.data)}</strong> — ${b.diaTodo || b.hora === 'DIA_TODO' ? 'Dia inteiro' : b.hora}${b.motivo ? ` <span class="muted">(${b.motivo})</span>` : ''}</div>
      <button type="button" class="btn-remove" data-remove-bloq="${b.id}">Remover</button>
    </div>
  `).join('');
}

function renderExtras(lista) {
  const box = $('#listExtras'); if (!box) return;
  if (!lista.length) { box.innerHTML = '<p class="aviso">Nenhum extra.</p>'; return; }
  box.innerHTML = lista.map(e => `
    <div class="item-config">
      <div><strong>📅 ${fmtData(e.data)}</strong> — ⭐ ${e.hora}</div>
      <button type="button" class="btn-remove" data-remove-extra="${e.id}">Remover</button>
    </div>
  `).join('');
}

async function atualizarPreview() {
  const data = $('#prevData')?.value;
  const servicoId = $('#prevServico')?.value;
  const box = $('#previewSlots'); if (!box) return;
  if (!data || !servicoId) { box.innerHTML = '<p class="aviso">Escolha data e serviço.</p>'; return; }
  box.innerHTML = '<p class="aviso">Carregando...</p>';
  try {
    const r = await fetch(`/api/agendamentos/horarios?data=${data}&servicoIds=${servicoId}`);
    const j = await r.json();
    if (j.fechado || !j.slots?.length) { box.innerHTML = '<p class="aviso">Sem horários.</p>'; return; }
    box.innerHTML = j.slots.map(s => {
      let cls = '', label = `✅ ${s.hora}`;
      if (s.bloqueado) { cls = 'slot-bloq'; label = `🚫 ${s.hora}`; }
      else if (s.conflito) { cls = 'slot-ocup'; label = `🐶 ${s.hora}`; }
      else if (s.extra) { label = `⭐ ${s.hora}`; }
      return `<button type="button" class="slot-prev ${cls}" data-prev-hora="${s.hora}" data-bloqueado="${s.bloqueado ? '1' : '0'}" data-conflito="${s.conflito ? '1' : '0'}">${label}</button>`;
    }).join('');
  } catch { box.innerHTML = '<p class="aviso">Erro.</p>'; }
}

/* ===== RELATÓRIO ===== */
async function carregarRelatorio() {
  const mes = $('#relMes')?.value;
  const inicio = $('#relInicio')?.value;
  const fim = $('#relFim')?.value;

  const qs = new URLSearchParams();
  if (inicio || fim) {
    if (inicio) qs.set('inicio', inicio);
    if (fim) qs.set('fim', fim);
  } else if (mes) {
    qs.set('mes', mes);
  }

  const boxResumo = $('#relResumo');
  const boxServ = $('#relPorServico');
  const boxDia = $('#relPorDia');
  if (!boxResumo) return;

  boxResumo.innerHTML = '<div class="resumo-item">Carregando relatório...</div>';

  try {
    const r = await apiFetch('/api/relatorio?' + qs);
    const j = await r.json();
    const t = j.totais || {};

    boxResumo.innerHTML = `
      <div class="resumo-item"><span>${t.agendamentos || 0}</span> agendamentos no período</div>
      <div class="resumo-item"><span>${brl(t.faturamentoAtivos || 0)}</span> faturamento (ativos)</div>
      <div class="resumo-item"><span>${brl(t.faturamentoConcluidos || 0)}</span> concluídos</div>
      <div class="resumo-item"><span>${brl(t.ticketMedio || 0)}</span> ticket médio</div>
      <div class="resumo-item"><span>${t.pendentes || 0}</span> pendentes</div>
      <div class="resumo-item"><span>${t.cancelados || 0}</span> cancelados</div>
    `;

    const servs = j.porServico || [];
    boxServ.innerHTML = servs.length
      ? servs.map(s => `
          <div class="rel-item">
            <span>${s.servico}</span>
            <strong>${s.qtd}x — ${brl(s.total)}</strong>
          </div>
        `).join('')
      : '<p class="aviso">Sem dados para o período.</p>';

    const dias = j.porDia || [];
    boxDia.innerHTML = dias.length
      ? dias.map(d => `
          <div class="rel-item">
            <span>📅 ${fmtData(d.data)}</span>
            <strong>${d.qtd} pet(s) — ${brl(d.total)}</strong>
          </div>
        `).join('')
      : '<p class="aviso">Sem dados para o período.</p>';
  } catch {
    boxResumo.innerHTML = '<div class="resumo-item">Erro ao carregar relatório.</div>';
  }
}

/* ===== GALERIA ADMIN ===== */
async function carregarGaleriaAdmin() {
  const box = $('#galeriaAdminLista');
  if (!box) return;

  box.innerHTML = '<p class="aviso">Carregando...</p>';

  try {
    const lista = await (await fetch('/api/galeria')).json();

    if (!lista.length) {
      box.innerHTML = '<p class="aviso">Nenhuma foto cadastrada ainda.</p>';
      return;
    }

    box.innerHTML = lista.map(item => `
      <div class="gal-admin-item">
        <div class="gal-admin-imgs">
          ${item.antes ? `<img src="${item.antes}" alt="Antes">` : '<span class="ad-sem-foto">Sem antes</span>'}
          ${item.depois ? `<img src="${item.depois}" alt="Depois">` : '<span class="ad-sem-foto">Sem depois</span>'}
        </div>
        <div class="gal-admin-info">
          <strong>🐶 ${item.pet || 'Pet'}</strong>
          ${item.servico ? `<span>${item.servico}</span>` : ''}
        </div>
        <button type="button" class="btn-remove" data-del-galeria="${item.id}">🗑 Excluir</button>
      </div>
    `).join('');
  } catch {
    box.innerHTML = '<p class="aviso">Erro ao carregar galeria.</p>';
  }
}

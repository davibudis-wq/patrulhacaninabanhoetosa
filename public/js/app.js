const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const WHATSAPP_LOJA = "5516988300194";

let servicos = [];
let servicosSelecionados = new Set();
let ultimoCepBuscado = '';

/* ===== UTIL ===== */
function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function limparNome(nome) {
  if (!nome) return '';
  return String(nome)
    .replace(/\s*\(\s*a\s*partir\s*de[^)]*\)\s*/gi, '')
    .replace(/\s*a\s*partir\s*de\s*R\$.*$/gi, '')
    .trim();
}

function formatarPreco(p) {
  if (isNaN(Number(p))) return p || 'Sob consulta';
  return 'A partir de ' + brl(p);
}
const fmtData = (d) => d ? d.split('-').reverse().join('/') : '';

function categorizar(s) {
  if (s.categoria) return s.categoria;
  const txt = ((s.id || '') + ' ' + (s.nome || '')).toLowerCase();
  if (txt.includes('banho') && txt.includes('tosa')) return 'Banho e Tosa';
  if (txt.includes('tosa') || txt.includes('corte') || txt.includes('unha') || txt.includes('dentaria') || txt.includes('escovacao')) return 'Cortes & Cuidados';
  if (txt.includes('banho')) return 'Banhos';
  return 'Cortes & Cuidados';
}

function linkCancelar(id) {
  return `${location.origin}/cancelar.html?id=${encodeURIComponent(id)}`;
}

/* ===== CEP ===== */
function formatarCep(v) {
  const n = String(v || '').replace(/\D/g, '').slice(0, 8);
  if (n.length <= 5) return n;
  return n.slice(0, 5) + '-' + n.slice(5);
}

async function buscarCep() {
  const input = $('#cep');
  const status = $('#cepStatus');
  if (!input) return;

  const cepLimpo = input.value.replace(/\D/g, '');
  if (cepLimpo.length !== 8) {
    if (status) { status.textContent = ''; status.className = 'cep-status'; }
    return;
  }
  if (cepLimpo === ultimoCepBuscado) return;
  ultimoCepBuscado = cepLimpo;

  if (status) { status.textContent = 'Buscando...'; status.className = 'cep-status'; }

  try {
    const r = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`);
    const j = await r.json();

    if (j.erro) {
      if (status) { status.textContent = 'CEP não encontrado.'; status.className = 'cep-status erro'; }
      ultimoCepBuscado = '';
      return;
    }

    if (j.logradouro) $('#endereco').value = j.logradouro;
    if (status) { status.textContent = ''; status.className = 'cep-status'; }
    $('#numero')?.focus();
  } catch {
    if (status) { status.textContent = 'Não foi possível buscar o CEP.'; status.className = 'cep-status erro'; }
    ultimoCepBuscado = '';
  }
}

function configurarCep() {
  const cepInput = $('#cep');
  if (!cepInput) return;
  cepInput.addEventListener('input', (e) => {
    e.target.value = formatarCep(e.target.value);
    if (e.target.value.replace(/\D/g, '').length === 8) buscarCep();
  });
  cepInput.addEventListener('blur', buscarCep);
}

/* ===== INIT ===== */
async function init() {
  try {
    let lista = await (await fetch('/api/servicos')).json();
    servicos = lista.filter(s => {
      const txt = ((s.id || '') + ' ' + (s.nome || '')).toLowerCase();
      return !txt.includes('taxi') && !txt.includes('táxi');
    });
  } catch { $('#servicos').innerHTML = '<p class="aviso">Erro ao carregar serviços.</p>'; return; }

  renderServicos();

  const dataEl = $('#data');
  dataEl.min = hojeISO();
  dataEl.value = hojeISO();
  dataEl.addEventListener('change', carregarHorarios);

  $('#form').addEventListener('submit', enviar);
  $('#servicos').addEventListener('change', onServicoChange);
  $('#formAvaliacao').addEventListener('submit', enviarAvaliacao);

  configurarCep();
  configurarGaleriaModal();
  carregarGaleria();
  carregarAvaliacoes();
  carregarMeusAgendamentos();
}

/* ===== SERVIÇOS ===== */
function renderServicos() {
  const grupos = {};
  servicos.forEach(s => { const c = categorizar(s); (grupos[c] = grupos[c] || []).push(s); });
  const ordem = ['Banhos', 'Banho e Tosa', 'Cortes & Cuidados'];
  const cats = Object.keys(grupos).sort((a, b) => {
    const ia = ordem.indexOf(a), ib = ordem.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  const icones = { 'Banhos': '🛁', 'Banho e Tosa': '✂️', 'Cortes & Cuidados': '🐾' };

  $('#servicos').innerHTML = cats.map(cat => `
    <div class="categoria-grupo">
      <h4 class="categoria-titulo">${icones[cat] || '✨'} ${cat}</h4>
      <div class="servicos-grid">
        ${grupos[cat].map(s => `
          <label class="servico-card">
            <input type="checkbox" name="servico" value="${s.id}" data-duracao="${s.duracao}" data-preco="${s.preco}">
            <div class="sc-top">
              <strong>${limparNome(s.nome)}</strong>
              <span class="preco">${formatarPreco(s.preco)}</span>
            </div>
            <span class="dur">⏱ ${s.duracao ? s.duracao + ' min' : 'Sob consulta'}</span>
          </label>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function onServicoChange(e) {
  const chk = e.target;
  if (chk.name !== 'servico') return;
  if (chk.checked) servicosSelecionados.add(chk.value);
  else servicosSelecionados.delete(chk.value);

  atualizarResumo();
  carregarHorarios();
}

function atualizarResumo() {
  const box = $('#resumoSelecao');
  if (!box) return;
  if (!servicosSelecionados.size) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }

  let dur = 0, preco = 0, nomes = [];
  servicosSelecionados.forEach(id => {
    const s = servicos.find(x => x.id === id);
    if (s) { dur += Number(s.duracao || 0); preco += Number(s.preco || 0); nomes.push(limparNome(s.nome)); }
  });

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="resumo-linha">
      <span>✅ ${servicosSelecionados.size} serviço(s) selecionado(s)</span>
      <span>⏱ ${dur} min</span>
      <span>💰 A partir de ${brl(preco)}</span>
    </div>
    <small>${nomes.join(' + ')}</small>
  `;
}

/* ===== HORÁRIOS ===== */
async function carregarHorarios() {
  const data = $('#data').value;
  const box = $('#horarios');
  $('#hora').value = '';

  if (!servicosSelecionados.size || !data) {
    box.innerHTML = '<p class="aviso">Escolha ao menos um serviço e uma data.</p>';
    return;
  }
  box.innerHTML = '<p class="aviso">Carregando...</p>';

  try {
    const ids = [...servicosSelecionados].join(',');
    const r = await fetch(`/api/agendamentos/horarios?data=${data}&servicoIds=${ids}`);
    const j = await r.json();
    if (j.fechado) { box.innerHTML = '<p class="aviso">Não atendemos nesse dia.</p>'; return; }
    const slots = j.slots || [];
    if (!slots.length) { box.innerHTML = '<p class="aviso">Sem horários disponíveis.</p>'; return; }

    box.innerHTML = slots.map(s => `
      <button type="button" class="slot ${s.disponivel ? '' : 'off'}"
        data-hora="${s.hora}" ${s.disponivel ? '' : 'disabled'} title="${s.motivo || ''}">${s.hora}</button>
    `).join('');

    box.querySelectorAll('.slot:not(.off)').forEach(b => {
      b.addEventListener('click', () => {
        box.querySelectorAll('.slot').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        $('#hora').value = b.dataset.hora;
      });
    });
  } catch { box.innerHTML = '<p class="aviso">Erro ao carregar horários.</p>'; }
}

/* ===== ENVIAR ===== */
async function enviar(e) {
  e.preventDefault();
  const msg = $('#msg');
  msg.innerHTML = '';

  if (!servicosSelecionados.size) return mostrar('Escolha ao menos um serviço.', 'erro');
  if (!$('#hora').value) return mostrar('Escolha um horário.', 'erro');
  if (!$('#raca').value) return mostrar('Escolha a raça do pet.', 'erro');

  const cepLimpo = ($('#cep')?.value || '').replace(/\D/g, '');
  if (cepLimpo.length !== 8) return mostrar('Informe um CEP válido.', 'erro');
  if (!$('#endereco').value.trim()) return mostrar('Informe a rua/avenida.', 'erro');
  if (!$('#numero').value.trim()) return mostrar('Informe o número.', 'erro');

  const payload = {
    servicoIds: [...servicosSelecionados],
    data: $('#data').value,
    hora: $('#hora').value,
    tutor: $('#tutor').value.trim(),
    telefone: $('#telefone').value.trim(),
    pet: $('#pet').value.trim(),
    raca: $('#raca').value,
    porte: $('#porte').value,
    observacoes: $('#observacoes').value.trim(),
    cep: cepLimpo,
    endereco: $('#endereco').value.trim(),
    numero: $('#numero').value.trim(),
    complemento: ($('#complemento')?.value || '').trim()
  };

  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Enviando...';

  try {
    const r = await fetch('/api/agendamentos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Erro ao agendar.');

    const ag = j.agendamento;
    const dataFmt = fmtData(ag.data);
    const precoTexto = isNaN(Number(ag.preco))
      ? ag.preco
      : `A partir de ${brl(ag.preco)} (confirmado após análise do pet)`;
    const linkCanc = linkCancelar(ag.id);

    const enderecoTexto = ag.enderecoCompleto ||
      `${ag.endereco}, ${ag.numero}${ag.complemento ? ' - ' + ag.complemento : ''} - CEP ${ag.cep}`;

    const textoZap =
`Olá! Acabei de fazer um agendamento pelo site 🐾

🐶 *Pet:* ${ag.pet}${ag.raca ? ` (${ag.raca})` : ''}${ag.porte ? ` - Porte ${ag.porte}` : ''}
🛁 *Serviço:* ${ag.servico}
📅 *Data:* ${dataFmt}
🕐 *Horário:* ${ag.hora}
💰 *Valor:* ${precoTexto}
👤 *Tutor:* ${ag.tutor}
📱 *Telefone:* ${ag.telefone}
🏠 *Endereço:* ${enderecoTexto}${ag.observacoes ? `\n📝 *Obs:* ${ag.observacoes}` : ''}

🔗 Caso precise cancelar, use: ${linkCanc}`;

    const linkZap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(textoZap)}`;

    msg.className = 'sucesso';
    msg.innerHTML = `
      <p style="font-size:1.05rem; margin-bottom:10px;">
        ✅ <strong>Agendamento recebido!</strong> Envie a mensagem no WhatsApp:
      </p>
      <div class="zap-preview">${textoZap.replace(/\n/g, '<br>')}</div>
      <a href="${linkZap}" target="_blank" class="btn-zap-enviar">📲 Abrir WhatsApp e Enviar Mensagem</a>
      <p style="font-size:0.85rem; color:#166534; margin-top:8px;">
        * O valor final será confirmado após análise do pet.
      </p>
    `;

    setTimeout(() => window.open(linkZap, '_blank'), 400);

    salvarMeuAgendamento(ag);

    e.target.reset();
    servicosSelecionados.clear();
    $('#hora').value = '';
    $('#horarios').innerHTML = '<p class="aviso">Escolha um serviço e uma data.</p>';
    $('#data').value = hojeISO();
    ultimoCepBuscado = '';
    if ($('#cepStatus')) { $('#cepStatus').textContent = ''; $('#cepStatus').className = 'cep-status'; }
    atualizarResumo();
    carregarMeusAgendamentos();
  } catch (err) {
    mostrar(err.message, 'erro');
  } finally {
    btn.disabled = false; btn.textContent = 'Confirmar agendamento 💚';
  }
}

function mostrar(txt, tipo) {
  const msg = $('#msg');
  msg.className = tipo;
  msg.innerHTML = txt;
}

/* ===== MEUS AGENDAMENTOS ===== */
const MEUS_KEY = 'petbanho_meus_agendamentos';

function salvarMeuAgendamento(ag) {
  try {
    const lista = JSON.parse(localStorage.getItem(MEUS_KEY) || '[]');
    lista.unshift({
      id: ag.id, pet: ag.pet, raca: ag.raca || '', data: ag.data, hora: ag.hora,
      servico: ag.servico, status: ag.status, preco: ag.preco,
      enderecoCompleto: ag.enderecoCompleto || ''
    });
    localStorage.setItem(MEUS_KEY, JSON.stringify(lista.slice(0, 20)));
  } catch {}
}

async function carregarMeusAgendamentos() {
  const box = $('#meusAgendamentos');
  if (!box) return;

  let lista = [];
  try { lista = JSON.parse(localStorage.getItem(MEUS_KEY) || '[]'); } catch {}

  if (!lista.length) {
    box.innerHTML = '<p class="aviso">Você ainda não fez agendamentos neste aparelho.</p>';
    return;
  }

  const atualizados = await Promise.all(lista.map(async (item) => {
    try {
      const r = await fetch(`/api/agendamentos/publico/${encodeURIComponent(item.id)}`);
      if (!r.ok) return null;
      const ag = await r.json();
      return { ...item, ...ag };
    } catch { return item; }
  }));

  const filtrados = atualizados.filter(Boolean);
  localStorage.setItem(MEUS_KEY, JSON.stringify(filtrados));

  box.innerHTML = filtrados.map(ag => {
    const badge = ag.status === 'cancelado' ? '❌ Cancelado' :
                  ag.status === 'concluido' ? '✅ Finalizado' :
                  ag.status === 'confirmado' ? '🟢 Confirmado' : '🟡 Pendente';
    const podeCancelar = ['pendente', 'confirmado'].includes(ag.status);
    return `
      <div class="meu-ag-card ${ag.status === 'cancelado' ? 'cancelado' : ''}">
        <strong>🐶 ${ag.pet}${ag.raca ? ` (${ag.raca})` : ''}</strong>
        <span class="tag ${ag.status}">${badge}</span>
        <p>${ag.servico}</p>
        <p>📅 ${fmtData(ag.data)} às ${ag.hora}</p>
        ${ag.enderecoCompleto ? `<p>🏠 ${ag.enderecoCompleto}</p>` : ''}
        ${podeCancelar ? `<button type="button" class="btn-cancelar-meu" data-id="${ag.id}">Cancelar</button>` : ''}
      </div>
    `;
  }).join('');

  box.querySelectorAll('.btn-cancelar-meu').forEach(b => {
    b.addEventListener('click', async () => {
      if (!confirm('Cancelar este agendamento?')) return;
      const r = await fetch(`/api/agendamentos/publico/${encodeURIComponent(b.dataset.id)}/cancelar`, { method: 'POST' });
      if (r.ok) { alert('✅ Cancelado!'); carregarMeusAgendamentos(); }
      else { const j = await r.json(); alert('❌ ' + (j.erro || 'Erro.')); }
    });
  });
}

/* ===== GALERIA ANTES & DEPOIS ===== */
let galeriaCache = [];

async function carregarGaleria() {
  const box = $('#galeriaAntesDepois');
  if (!box) return;

  try {
    const lista = await (await fetch('/api/galeria')).json();
    galeriaCache = Array.isArray(lista) ? lista : [];

    if (!galeriaCache.length) {
      box.innerHTML = '<p class="aviso">Nenhuma foto de Antes & Depois cadastrada ainda. 🐶</p>';
      return;
    }

    box.innerHTML = galeriaCache.map((item, idx) => `
      <div class="ad-card" data-idx="${idx}">
        <div class="ad-card-imgs">
          <div class="ad-card-side">
            ${item.antes ? `<img src="${item.antes}" alt="Antes ${item.pet}">` : `<span class="ad-sem-foto">Sem foto</span>`}
            <span class="ad-label ad-label-antes">Antes</span>
          </div>
          <div class="ad-card-side">
            ${item.depois ? `<img src="${item.depois}" alt="Depois ${item.pet}">` : `<span class="ad-sem-foto">Sem foto</span>`}
            <span class="ad-label ad-label-depois">Depois</span>
          </div>
        </div>
        <div class="ad-card-info">
          <strong>🐶 ${item.pet || 'Pet'}</strong>
          ${item.servico ? `<span>${item.servico}</span>` : ''}
        </div>
      </div>
    `).join('');

    box.querySelectorAll('.ad-card').forEach(card => {
      card.addEventListener('click', () => abrirModalAD(Number(card.dataset.idx)));
    });
  } catch {
    box.innerHTML = '<p class="aviso">Erro ao carregar galeria.</p>';
  }
}

function configurarGaleriaModal() {
  const modal = $('#adModal');
  const slider = $('#adSlider');
  const layerAntes = $('#adLayerAntes');
  const btnFechar = $('#btnFecharAd');

  if (!modal) return;

  const atualizarSlider = () => {
    if (!slider || !layerAntes) return;
    layerAntes.style.clipPath = `inset(0 ${100 - Number(slider.value)}% 0 0)`;
  };

  slider?.addEventListener('input', atualizarSlider);

  btnFechar?.addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });
}

function abrirModalAD(idx) {
  const item = galeriaCache[idx];
  if (!item) return;

  const modal = $('#adModal');
  const imgAntes = $('#adImgAntes');
  const imgDepois = $('#adImgDepois');
  const titulo = $('#adModalTitulo');
  const servico = $('#adModalServico');
  const slider = $('#adSlider');
  const layerAntes = $('#adLayerAntes');

  if (item.antes) {
    imgAntes.src = item.antes;
    imgAntes.style.display = 'block';
  } else {
    imgAntes.style.display = 'none';
  }

  if (item.depois) {
    imgDepois.src = item.depois;
    imgDepois.style.display = 'block';
  } else {
    imgDepois.style.display = 'none';
  }

  titulo.textContent = `🐶 ${item.pet || 'Pet'}`;
  servico.textContent = item.servico || '';

  if (slider) slider.value = 50;
  if (layerAntes) layerAntes.style.clipPath = 'inset(0 50% 0 0)';

  modal.classList.remove('hidden');
}

/* ===== AVALIAÇÕES ===== */
async function carregarAvaliacoes() {
  const box = $('#listaAvaliacoes');
  if (!box) return;
  try {
    const lista = await (await fetch('/api/avaliacoes')).json();
    if (!lista.length) { box.innerHTML = '<p class="aviso">Seja o primeiro a avaliar! ⭐</p>'; return; }

    box.innerHTML = lista.map(av => `
      <div class="avaliacao-card">
        <div class="av-top">
          <strong>${av.nome}</strong>
          <span class="av-estrelas">${'⭐'.repeat(av.estrelas)}</span>
        </div>
        <p>${av.texto.replace(/</g, '&lt;')}</p>
      </div>
    `).join('');
  } catch {
    box.innerHTML = '<p class="aviso">Erro ao carregar avaliações.</p>';
  }
}

async function enviarAvaliacao(e) {
  e.preventDefault();
  const nome = $('#avNome').value.trim();
  const estrelas = Number($('#avEstrelas').value);
  const texto = $('#avTexto').value.trim();

  if (!nome || !texto) return;

  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Enviando...';

  try {
    const r = await fetch('/api/avaliacoes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, estrelas, texto })
    });
    if (!r.ok) { const j = await r.json(); throw new Error(j.erro || 'Erro.'); }
    alert('✅ Obrigado pela avaliação!');
    e.target.reset();
    carregarAvaliacoes();
  } catch (err) {
    alert('❌ ' + err.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Publicar avaliação';
  }
}

init();

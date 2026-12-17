const $ = (s) => document.querySelector(s);
let servicos = [], servicoId = null;
let categoriaAtiva = null;

// ⚠️ ALTERE AQUI O NÚMERO DO WHATSAPP DA LOJA (55 + DDD + número)
const WHATSAPP_LOJA = "5516988300194";

function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}

const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function formatarPreco(preco) {
  if (isNaN(Number(preco))) return preco || 'Sob consulta';
  return 'A partir de ' + brl(preco);
}

function categorizar(s) {
  if (s.categoria) return s.categoria;
  const nome = (s.nome || '').toLowerCase();
  const id = (s.id || '').toLowerCase();

  if (id.includes('tosa') || nome.includes('tosa')) return 'Banho e Tosa';
  if (id.includes('banho') || nome.includes('banho')) return 'Banhos';
  return 'Cortes & Cuidados';
}

async function init() {
  try {
    let lista = await (await fetch('/api/servicos')).json();

    // Remove Táxi Dog caso ainda exista no config
    servicos = lista.filter(s => {
      const txt = ((s.id || '') + ' ' + (s.nome || '')).toLowerCase();
      return !txt.includes('taxi') && !txt.includes('táxi');
    });
  } catch (e) {
    $('#servicos').innerHTML = '<p class="aviso">Erro ao carregar serviços.</p>';
    return;
  }

  renderServicos();

  const dataEl = $('#data');
  dataEl.min = hojeISO();
  dataEl.value = hojeISO();
  dataEl.addEventListener('change', carregarHorarios);

  $('#form').addEventListener('submit', enviar);

  // Delegação de evento: funciona mesmo trocando de aba
  $('#servicos').addEventListener('change', (e) => {
    if (e.target.name === 'servico') {
      servicoId = e.target.value;
      carregarHorarios();
    }
  });
}

function renderServicos() {
  const grupos = {};
  servicos.forEach(s => {
    const cat = categorizar(s);
    if (!grupos[cat]) grupos[cat] = [];
    grupos[cat].push(s);
  });

  const ordem = ['Banhos', 'Banho e Tosa', 'Cortes & Cuidados'];
  const categorias = Object.keys(grupos).sort((a, b) => {
    const ia = ordem.indexOf(a);
    const ib = ordem.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  if (!categorias.length) {
    $('#servicos').innerHTML = '<p class="aviso">Nenhum serviço disponível.</p>';
    return;
  }

  // Define a primeira categoria como ativa
  if (!categoriaAtiva || !grupos[categoriaAtiva]) {
    categoriaAtiva = categorias[0];
  }

  const icones = {
    'Banhos': '🛁',
    'Banho e Tosa': '✂️',
    'Cortes & Cuidados': '🐾'
  };

  // Monta os botões das abas + área de conteúdo
  $('#servicos').innerHTML = `
    <div class="categorias-tabs">
      ${categorias.map(cat => `
        <button type="button"
                class="cat-tab ${cat === categoriaAtiva ? 'active' : ''}"
                data-cat="${cat}">
          ${icones[cat] || '✨'} ${cat}
        </button>
      `).join('')}
    </div>
    <div id="servicos-conteudo" class="categoria-conteudo"></div>
  `;

  renderCategoriaAtiva(grupos);

  // Clique nas abas
  $('#servicos').querySelectorAll('.cat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      categoriaAtiva = btn.dataset.cat;

      $('#servicos').querySelectorAll('.cat-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.cat === categoriaAtiva);
      });

      renderCategoriaAtiva(grupos);
    });
  });
}

function renderCategoriaAtiva(grupos) {
  const lista = grupos[categoriaAtiva] || [];
  const conteudo = $('#servicos-conteudo');
  if (!conteudo) return;

  conteudo.innerHTML = `
    <div class="servicos-grid">
      ${lista.map(s => `
        <label class="servico-card ${servicoId === s.id ? 'selecionado' : ''}">
          <input type="radio" name="servico" value="${s.id}" ${servicoId === s.id ? 'checked' : ''}>
          <div class="sc-top">
            <strong>${s.nome}</strong>
            <span class="preco">${formatarPreco(s.preco)}</span>
          </div>
          <span class="dur">⏱ ${s.duracao ? s.duracao + ' min' : 'Sob consulta'}</span>
          <span class="nota-analise">* Valor final confirmado após análise do pet</span>
        </label>
      `).join('')}
    </div>
  `;
}

async function carregarHorarios() {
  const data = $('#data').value;
  const box = $('#horarios');
  $('#hora').value = '';
  if (!servicoId || !data) {
    box.innerHTML = '<p class="aviso">Escolha um serviço e uma data.</p>';
    return;
  }
  box.innerHTML = '<p class="aviso">Carregando...</p>';
  try {
    const r = await fetch(`/api/agendamentos/horarios?data=${data}&servicoId=${servicoId}`);
    const j = await r.json();
    if (j.fechado) { box.innerHTML = '<p class="aviso">Não atendemos nesse dia.</p>'; return; }
    const slots = j.slots || [];
    if (!slots.length) { box.innerHTML = '<p class="aviso">Sem horários disponíveis.</p>'; return; }
    box.innerHTML = slots.map(s =>
      `<button type="button" class="slot ${s.disponivel ? '' : 'off'}"
        data-hora="${s.hora}" ${s.disponivel ? '' : 'disabled'}>${s.hora}</button>`
    ).join('');
    box.querySelectorAll('.slot:not(.off)').forEach(b => {
      b.addEventListener('click', () => {
        box.querySelectorAll('.slot').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        $('#hora').value = b.dataset.hora;
      });
    });
  } catch {
    box.innerHTML = '<p class="aviso">Erro ao carregar horários.</p>';
  }
}

async function enviar(e) {
  e.preventDefault();
  const msg = $('#msg');
  msg.innerHTML = '';
  if (!servicoId) return mostrar('Escolha um serviço.', 'erro');
  if (!$('#hora').value) return mostrar('Escolha um horário.', 'erro');

  const payload = {
    servicoId,
    data: $('#data').value,
    hora: $('#hora').value,
    tutor: $('#tutor').value.trim(),
    telefone: $('#telefone').value.trim(),
    pet: $('#pet').value.trim(),
    porte: $('#porte').value,
    observacoes: $('#observacoes').value.trim()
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
    const dataFmt = ag.data.split('-').reverse().join('/');
    const precoTexto = isNaN(Number(ag.preco))
      ? ag.preco
      : `A partir de ${brl(ag.preco)} (confirmado após análise do pet)`;

    const textoZap =
`Olá! Acabei de fazer um agendamento pelo site 🐾

🐶 *Pet:* ${ag.pet}${ag.porte ? ` (${ag.porte})` : ''}
🛁 *Serviço:* ${ag.servico}
📅 *Data:* ${dataFmt}
🕐 *Horário:* ${ag.hora}
💰 *Valor:* ${precoTexto}
👤 *Tutor:* ${ag.tutor}
📱 *Telefone:* ${ag.telefone}${ag.observacoes ? `\n📝 *Obs:* ${ag.observacoes}` : ''}`;

    const linkZap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(textoZap)}`;

    msg.className = 'sucesso';
    msg.innerHTML = `
      <p style="font-size:1.05rem; margin-bottom:10px;">
        ✅ <strong>Agendamento recebido!</strong> Envie a mensagem abaixo no WhatsApp:
      </p>
      <div class="zap-preview">${textoZap.replace(/\n/g, '<br>')}</div>
      <a href="${linkZap}" target="_blank" class="btn-zap-enviar">
        📲 Abrir WhatsApp e Enviar Mensagem
      </a>
      <p style="font-size:0.85rem; color:#166534; margin-top:8px;">
        * O valor final será confirmado após a análise do pet.
      </p>
    `;

    setTimeout(() => window.open(linkZap, '_blank'), 400);

    e.target.reset();
    servicoId = null;
    $('#hora').value = '';
    $('#horarios').innerHTML = '<p class="aviso">Escolha um serviço e uma data.</p>';
    $('#data').value = hojeISO();

    // Recarrega a aba atual para limpar o check
    renderServicos();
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

init();

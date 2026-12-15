const $ = (s) => document.querySelector(s);
let servicos = [], servicoId = null;

// ⚠️ ALTERE AQUI O NÚMERO DO WHATSAPP DA LOJA (55 + DDD + número)
const WHATSAPP_LOJA = "5516988300194";

function hojeISO() {
  const d = new Date();
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d - off).toISOString().slice(0, 10);
}
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function init() {
  try {
    servicos = await (await fetch('/api/servicos')).json();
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
  $('#servicos').addEventListener('change', (e) => {
    if (e.target.name === 'servico') {
      servicoId = e.target.value;
      carregarHorarios();
    }
  });
}

function renderServicos() {
  $('#servicos').innerHTML = servicos.map(s => `
    <label class="servico-card">
      <input type="radio" name="servico" value="${s.id}">
      <div class="sc-top">
        <strong>${s.nome}</strong>
        <span class="preco">${brl(s.preco)}</span>
      </div>
      <span class="dur">⏱ ${s.duracao} min</span>
    </label>
  `).join('');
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

    // Texto pronto para o WhatsApp
    const textoZap =
`Olá! Acabei de fazer um agendamento pelo site 🐾

🐶 *Pet:* ${ag.pet}${ag.porte ? ` (${ag.porte})` : ''}
🛁 *Serviço:* ${ag.servico}
📅 *Data:* ${dataFmt}
🕐 *Horário:* ${ag.hora}
💰 *Valor:* ${brl(ag.preco)}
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
        Se o WhatsApp não abrir sozinho, clique no botão verde acima.
      </p>
    `;

    setTimeout(() => window.open(linkZap, '_blank'), 400);

    e.target.reset();
    servicoId = null;
    $('#hora').value = '';
    $('#horarios').innerHTML = '<p class="aviso">Escolha um serviço e uma data.</p>';
    $('#data').value = hojeISO();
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

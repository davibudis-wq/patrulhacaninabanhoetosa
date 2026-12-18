const $ = (s) => document.querySelector(s);
const box = $('#box');
const params = new URLSearchParams(location.search);
const id = params.get('id');

const fmtData = (d) => d ? d.split('-').reverse().join('/') : '';

async function carregar() {
  if (!id) return mostrar('❌ Link inválido (sem código de agendamento).');

  try {
    const r = await fetch(`/api/agendamentos/publico/${encodeURIComponent(id)}`);
    if (!r.ok) return mostrar('❌ Agendamento não encontrado.');
    const ag = await r.json();
    renderInfo(ag);
  } catch {
    mostrar('❌ Erro ao carregar. Tente novamente.');
  }
}

function renderInfo(ag) {
  if (ag.status === 'cancelado') return mostrar('ℹ️ Este agendamento já foi cancelado.');
  if (ag.status === 'concluido') return mostrar('✅ Este agendamento já foi finalizado.');

  box.innerHTML = `
    <h2 style="color:var(--primaria-escura); margin-bottom:6px;">🐶 ${ag.pet}</h2>
    <p style="color:var(--muted); font-size:.9rem; margin-bottom:14px;">Confirme os dados abaixo:</p>

    <div class="zap-preview">
      <strong>Serviço:</strong> ${ag.servico}<br>
      <strong>Data:</strong> ${fmtData(ag.data)}<br>
      <strong>Horário:</strong> ${ag.hora}
    </div>

    <p style="font-size:.86rem; color:var(--muted); margin-bottom:14px;">
      Deseja realmente <strong>cancelar</strong> este agendamento? A Marina será avisada.
    </p>

    <button type="button" id="btnCancelar" class="btn-primario" style="background:linear-gradient(135deg,#dc2626,#991b1b);">
      ❌ Cancelar meu agendamento
    </button>
    <button type="button" id="btnVoltar" class="btn-secundario" style="width:100%; margin-top:10px;">
      ← Voltar sem cancelar
    </button>
    <div id="msg" style="margin-top:14px;"></div>
  `;

  $('#btnVoltar').onclick = () => { location.href = '/'; };
  $('#btnCancelar').onclick = async () => {
    if (!confirm('Tem certeza que deseja cancelar?')) return;
    const btn = $('#btnCancelar');
    btn.disabled = true;
    btn.textContent = 'Cancelando...';

    try {
      const r = await fetch(`/api/agendamentos/publico/${encodeURIComponent(id)}/cancelar`, {
        method: 'POST'
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || 'Erro ao cancelar.');
      mostrar('✅ Agendamento cancelado! Você pode fechar esta página.');
    } catch (err) {
      $('#msg').className = 'erro';
      $('#msg').textContent = '❌ ' + err.message;
      btn.disabled = false;
      btn.textContent = '❌ Cancelar meu agendamento';
    }
  };
}

function mostrar(texto) {
  box.innerHTML = `
    <p style="font-size:1.05rem; text-align:center; padding:20px 0;">${texto}</p>
    <a href="/" class="btn-primario" style="text-decoration:none; text-align:center; display:block; margin-top:10px;">
      ← Voltar ao Site
    </a>
  `;
}

carregar();

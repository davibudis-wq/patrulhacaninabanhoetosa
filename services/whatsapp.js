const MODO = (process.env.WHATSAPP_MODO || 'simulacao').toLowerCase();
const VERSAO = process.env.WHATSAPP_API_VERSION || 'v20.0';

function normalizarTelefone(tel) {
  const n = String(tel || '').replace(/\D/g, '');
  if (!n) return '';
  if (n.length === 10 || n.length === 11) return '55' + n;
  if (n.startsWith('55') && n.length >= 12) return n;
  return n;
}

function formatarData(iso) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

function brl(v) {
  return 'R$ ' + Number(v).toFixed(2).replace('.', ',');
}

function montarMensagem(ag) {
  const loja = process.env.NOME_LOJA || 'PetBanho';
  return [
    `🐾 *${loja}*`,
    ``,
    `Olá, ${ag.tutor}! Recebemos seu agendamento.`,
    ``,
    `📋 *Serviço:* ${ag.servico}`,
    `🐶 *Pet:* ${ag.pet}`,
    `📅 *Data:* ${formatarData(ag.data)}`,
    `🕐 *Horário:* ${ag.hora}`,
    `💰 *Valor:* ${brl(ag.preco)}`,
    `📌 *Status:* ${ag.status}`,
    ``,
    `Qualquer dúvida é só responder esta mensagem. 🐕`
  ].join('\n');
}

async function enviarMensagem(telefone, texto) {
  const para = normalizarTelefone(telefone);
  if (!para) throw new Error('Telefone inválido.');

  if (MODO === 'simulacao') {
    console.log('\n===== WHATSAPP (SIMULAÇÃO) =====');
    console.log('Para:', para);
    console.log(texto);
    console.log('=================================\n');
    return { ok: true, simulado: true, para };
  }

  const id = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const token = process.env.WHATSAPP_TOKEN;
  if (!id || !token) {
    throw new Error('WHATSAPP_PHONE_NUMBER_ID e WHATSAPP_TOKEN não configurados.');
  }

  const resp = await fetch(
    `https://graph.facebook.com/${VERSAO}/${id}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: para,
        type: 'text',
        text: { body: texto }
      })
    }
  );

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.error?.message || `Erro HTTP ${resp.status}`);
  }
  return { ok: true, para, resposta: json };
}

async function enviarConfirmacao(ag) {
  return enviarMensagem(ag.telefone, montarMensagem(ag));
}

module.exports = { enviarMensagem, enviarConfirmacao, normalizarTelefone, montarMensagem };
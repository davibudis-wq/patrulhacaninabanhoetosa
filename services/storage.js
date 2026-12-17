const { Redis } = require('@upstash/redis');

let redis = null;
let usandoMemoria = false;
const memCache = { dados: [], config: null };

const url =
  process.env.KV_REST_API_URL ||
  process.env.KV_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  process.env.ANDREIA_KV_REST_API_URL ||
  process.env.ANDREIA_KV_URL ||
  process.env.ANDREIA_REDIS_URL;

const token =
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  process.env.ANDREIA_KV_REST_API_TOKEN ||
  process.env.ANDREIA_REDIS_TOKEN;

if (url && token) {
  redis = new Redis({ url, token });
  console.log('📦 Storage: Redis conectado com sucesso.');
} else {
  usandoMemoria = true;
  console.warn('⚠️ Storage: MEMÓRIA (Redis não encontrado). Verifique as variáveis KV_REST_API_URL / KV_REST_API_TOKEN.');
}

const KEY_AG = 'petbanho:agendamentos';
const KEY_CFG = 'petbanho:agenda_config';

function parseSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return raw;
}

async function ler() {
  if (redis) {
    try {
      const raw = await redis.get(KEY_AG);
      const v = parseSafe(raw);
      return Array.isArray(v) ? v : [];
    } catch (e) {
      console.error('Redis ler erro:', e.message);
      return [];
    }
  }
  return memCache.dados;
}

async function salvar(lista) {
  if (redis) {
    await redis.set(KEY_AG, JSON.stringify(lista));
    return;
  }
  memCache.dados = lista;
}

async function lerConfig() {
  if (redis) {
    try {
      const raw = await redis.get(KEY_CFG);
      return parseSafe(raw);
    } catch (e) {
      console.error('Redis lerConfig erro:', e.message);
      return null;
    }
  }
  return memCache.config;
}

async function salvarConfig(cfg) {
  if (redis) {
    await redis.set(KEY_CFG, JSON.stringify(cfg));
    return;
  }
  memCache.config = cfg;
}

let fila = Promise.resolve();
function comLock(fn) {
  const r = fila.then(fn, fn);
  fila = r.catch(() => {});
  return r;
}

module.exports = {
  ler,
  salvar,
  lerConfig,
  salvarConfig,
  comLock,
  usandoMemoria
};

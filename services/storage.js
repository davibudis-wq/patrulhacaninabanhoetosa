const { Redis } = require('@upstash/redis');

let redis = null;
let usandoMemoria = false;
const memCache = { dados: [] };

const url =
  process.env.ANDREIA_KV_REST_API_URL ||
  process.env.ANDREIA_KV_URL ||
  process.env.ANDREIA_REDIS_URL ||
  process.env.KV_REST_API_URL ||
  process.env.KV_URL ||
  process.env.UPSTASH_REDIS_REST_URL;

const token =
  process.env.ANDREIA_KV_REST_API_TOKEN ||
  process.env.ANDREIA_REDIS_TOKEN ||
  process.env.KV_REST_API_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN;

if (url && token) {
  redis = new Redis({ url, token });
  console.log('📦 Storage: Redis conectado com sucesso.');
} else {
  usandoMemoria = true;
  console.warn('⚠️ Storage: MEMÓRIA (Redis não encontrado). Verifique as variáveis ANDREIA_KV_...');
}

const KEY = 'petbanho:agendamentos';

async function ler() {
  if (redis) {
    try {
      const raw = await redis.get(KEY);
      if (!raw) return [];
      if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch { return []; }
      }
      return raw;
    } catch (e) {
      console.error('Redis ler erro:', e.message);
      return [];
    }
  }
  return memCache.dados;
}

async function salvar(lista) {
  if (redis) {
    await redis.set(KEY, JSON.stringify(lista));
    return;
  }
  memCache.dados = lista;
}

let fila = Promise.resolve();
function comLock(fn) {
  const r = fila.then(fn, fn);
  fila = r.catch(() => {});
  return r;
}

module.exports = { ler, salvar, comLock, usandoMemoria };

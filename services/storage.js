const { Redis } = require('@upstash/redis');

let redis = null;
let usandoMemoria = false;
const memCache = { dados: [], config: null, avaliacoes: [] };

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
  console.log('📦 Storage: Redis conectado.');
} else {
  usandoMemoria = true;
  console.warn('⚠️ Storage: MEMÓRIA.');
}

const KEY_AG = 'petbanho:agendamentos';
const KEY_CFG = 'petbanho:agenda_config';
const KEY_AV = 'petbanho:avaliacoes';

function parseSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return null; } }
  return raw;
}

async function ler() {
  if (redis) {
    try {
      const raw = await redis.get(KEY_AG);
      const v = parseSafe(raw);
      return Array.isArray(v) ? v : [];
    } catch (e) { console.error('Redis ler:', e.message); return []; }
  }
  return memCache.dados;
}

async function salvar(lista) {
  if (redis) return redis.set(KEY_AG, JSON.stringify(lista));
  memCache.dados = lista;
}

async function lerConfig() {
  if (redis) {
    try { return parseSafe(await redis.get(KEY_CFG)); }
    catch (e) { console.error('Redis lerConfig:', e.message); return null; }
  }
  return memCache.config;
}

async function salvarConfig(cfg) {
  if (redis) return redis.set(KEY_CFG, JSON.stringify(cfg));
  memCache.config = cfg;
}

async function lerAvaliacoes() {
  if (redis) {
    try {
      const raw = await redis.get(KEY_AV);
      const v = parseSafe(raw);
      return Array.isArray(v) ? v : [];
    } catch (e) { console.error('Redis lerAval:', e.message); return []; }
  }
  return memCache.avaliacoes;
}

async function salvarAvaliacoes(lista) {
  if (redis) return redis.set(KEY_AV, JSON.stringify(lista));
  memCache.avaliacoes = lista;
}

let fila = Promise.resolve();
function comLock(fn) {
  const r = fila.then(fn, fn);
  fila = r.catch(() => {});
  return r;
}

module.exports = {
  ler, salvar, lerConfig, salvarConfig,
  lerAvaliacoes, salvarAvaliacoes,
  comLock, usandoMemoria
};

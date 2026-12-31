import React from 'react';
import { createPortal, flushSync } from 'react-dom';
import ReactDOM from 'react-dom/client';
import { criarApi, dadosDaConta, entrarComGoogle, sair, verificarAcesso } from './dados/api.js';
import { apagarCopia, chaveEstado, chaveFila, chaveImportando, guardarOrdem, lerOrdens, usuarioSalvo } from './dados/cache.js';
import { conferirAcesso, decidirTela, faltaBaixar, proximaSituacao } from './dados/portao.js';
import { avisoAntesDeImportarBackup, avisoAntesDeTrocarCiclo, cicloAtualSeraEncerrado, desistirDeTrazer, lembrarModo, lerOferta, modoLembrado, podeDesistir, pularImportacao, salvarModo, textoDoErro, trazerDados } from './dados/primeiroAcesso.js';
import { avisoDeEnvio, avisoDeIgnorados, criarSincronizador, textoDoBloqueio } from './dados/sessaoSync.js';
import { prepararRestauracao } from './dados/sincronizar.js';
import { supabase } from './dados/supabase.js';
import { Brilho, TelaEspera, TelaLogin, TelaSemAcessoAoServidor } from './telas/TelaLogin.jsx';
import { TelaModoUso } from './telas/TelaModoUso.jsx';
import { TelaTrazerDados } from './telas/TelaTrazerDados.jsx';
// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  // superfícies e texto
  bg: '#F5F5F8', bgAlt: '#EDEDF2', bgSuave: '#F8F8FB', card: '#FFFFFF', sep: '#E6E6EE', trilhoDaBarra: '#DDDFEC',
  text: '#0F172A', textSec: '#5B6678', textTer: '#5D6B82',
  // marca: ação principal, item ativo, links, foco
  marca: '#5464CE', marcaTexto: '#4250B4', marcaClara: '#EEF0FF', marcaMedia: '#BFC5FA', tinta: '#29327B',
  acento: '#F1A290', lancarTexto: '#3A1206', avisoFundo: '#1E293B',
  // estado ("No plano" veste a marca; os desvios, verde, amarelo e vermelho).
  // Verde, amarelo e vermelho são preenchimento; texto usa o tom "Text" (contraste ≥ 4,5:1).
  noPlano: '#4250B4',
  green: '#509F74', greenLight: '#EAF7F0', greenText: '#1F7A4D',
  yellow: '#DFB965', yellowLight: '#FFF7E3', yellowText: '#8A6400',
  red: '#D36C73', redLight: '#FDECEF', redText: '#C23B4B',
  // gradientes: tokens à parte, nunca recebem transparência colada
  gradTopo: 'linear-gradient(135deg, #2F50B1 0%, #4F59C6 48%, #7651CC 100%)',
  brilhoTopo: 'radial-gradient(44% 62% at 60% 0%, rgba(255,150,140,0.20) 0%, rgba(255,150,140,0) 100%)',
  gradBotao: 'linear-gradient(135deg, #3958BF 0%, #6A4FC7 100%)',
  gradLancar: 'linear-gradient(135deg, #F6CBAE 0%, #F1A589 100%)',
  // escala
  rP: 12, rM: 20, rG: 28, rPilula: 999,
  sombra: '0 8px 24px rgba(15,23,42,0.07)', sombraAlta: '0 14px 36px rgba(15,23,42,0.10)',
  sombraBotao: '0 8px 24px rgba(79,70,229,0.24)', sombraLancar: '0 8px 18px rgba(255,150,110,0.36)',
  fNav: 11, fPeq: 12, fTexto: 14, fForte: 16, fTitulo: 18, fTela: 24, fNumero: 48, toque: 44,
  font: "'DM Sans', system-ui, sans-serif",
  border: '1px solid #E6E6EE',
};

// Cor de preenchimento da marca → cor equivalente legível para texto.
const COR_DE_TEXTO = {
  [T.green]: T.greenText,
  [T.red]: T.redText,
  [T.yellow]: T.yellowText,
  [T.marca]: T.marcaTexto,
};
const textoCor = c => COR_DE_TEXTO[c] || c;
// O fundo claro que acompanha cada cor de estado; "No plano" e o neutro usam o da marca.
const fundoDoEstado = c => ({ [T.green]: T.greenLight, [T.yellow]: T.yellowLight, [T.red]: T.redLight })[c] || T.marcaClara;

// Cor com transparência: em #RRGGBB o alfa vai colado; em oklch() vai dentro dos parênteses
function comAlfa(cor, alfaHex) {
  if (/^#[0-9a-f]{6}$/i.test(cor)) return cor + alfaHex;
  if (/^oklch\([^)/]+\)$/.test(cor)) return `${cor.slice(0, -1)} / ${Math.round(parseInt(alfaHex, 16) / 255 * 100) / 100})`;
  return cor;
}

// Elementos clicáveis que não são <button> também respondem a Enter/Espaço (teclado, leitor de tela)
const aoTeclar = fn => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } };

// ─── Utilitários ──────────────────────────────────────────────────────────────
// Menos de meio centavo é zero, sem sinal (o Intl escreveria "-R$ 0,00").
const fmt = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(v) < 0.005 ? 0 : v);
const fmtDate    = d => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const diaCurto   = (d, comAno) => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(comAno && { year: 'numeric' }) });
const fmtDateKey = d => { const dt = new Date(d); return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; };

// O "hoje" de tudo o que aparece na tela: conta, data, gastos do dia, gráficos e textos mudam juntos, só quando o App
// confere a data (useDiaDoApp). O que é gravado usa a hora real. Fora do App (testes, telas de entrada), é o do relógio.
let diaDoApp = null;
function hojeDoApp() {
  return diaDoApp ? new Date(diaDoApp + 'T12:00:00') : new Date();
}
// Até a próxima conferência, em ms: logo depois da meia-noite, ou em 5 minutos (um relógio pode atrasar ou dormir com o aparelho)
function esperaDoDia(agora) {
  const meiaNoite = new Date(agora);
  meiaNoite.setHours(24, 0, 1, 0);
  return Math.min(300000, meiaNoite - agora);
}
// Confere a data na volta ao app, no toque, na tecla e pelo relógio, que só anda com o app à vista. Virou o dia: o App redesenha.
function useDiaDoApp() {
  const [dia, setDia] = React.useState(() => (diaDoApp = fmtDateKey(new Date())));
  React.useEffect(() => {
    let relogio;
    const conferir = () => {
      clearTimeout(relogio);
      const agora = new Date(), hoje = fmtDateKey(agora);
      if (hoje !== diaDoApp) { diaDoApp = hoje; setDia(hoje); }
      if (!document.hidden) relogio = setTimeout(conferir, esperaDoDia(agora));
    };
    const eventos = ['focus', 'pageshow', 'pointerdown', 'keydown'];
    conferir();
    document.addEventListener('visibilitychange', conferir);
    eventos.forEach(e => window.addEventListener(e, conferir, true));
    return () => {
      clearTimeout(relogio);
      document.removeEventListener('visibilitychange', conferir);
      eventos.forEach(e => window.removeEventListener(e, conferir, true));
      diaDoApp = null;
    };
  }, []);
  return dia;
}
// fim do dia do app

function fmtDateLabel(dateStr) {
  const hoje = hojeDoApp(); hoje.setHours(0,0,0,0);
  const ontem = new Date(hoje); ontem.setDate(ontem.getDate() - 1);
  const d = new Date(dateStr); d.setHours(0,0,0,0);
  if (d.getTime() === hoje.getTime()) return 'Hoje';
  if (d.getTime() === ontem.getTime()) return 'Ontem';
  const diff = (hoje.getTime() - d.getTime()) / 86400000;
  if (diff < 7) return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^\w/, c => c.toUpperCase());
  return fmtDate(dateStr);
}
const fmtTime    = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

// Lançamentos de outro dia ficam ao meio-dia exato (o meio-dia impede que o fuso empurre a data
// para o dia vizinho). Nesses, não existe horário real para mostrar.
function temHoraReal(iso) {
  const d = new Date(iso);
  return !(d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0);
}
// Data gravada num lançamento: hoje guarda o horário real; outro dia fica ao meio-dia.
function dataLancamentoISO(dateKey, agora = new Date()) {
  if (!dateKey || dateKey === fmtDateKey(agora)) return agora.toISOString();
  return new Date(dateKey + 'T12:00:00').toISOString();
}
// Ao editar: se o dia não mudou, mantém o horário original do lançamento.
function dataEditadaISO(originalISO, dateKey, agora = new Date()) {
  if (originalISO && dateKey === fmtDateKey(originalISO)) return originalISO;
  return dataLancamentoISO(dateKey, agora);
}

// Valor digitado → número. Aceita "1.500,00", "1500,00", "1.500" (milhar) e "1500.00" (ponto decimal).
function parseValorBR(texto) {
  const t = String(texto || '').replace(/[^0-9,.]/g, '');
  let normal;
  if (t.includes(','))                    normal = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) normal = t.replace(/\./g, '');
  else                                    normal = t;
  const v = Math.round(parseFloat(normal) * 100) / 100; // nunca fração de centavo
  return isFinite(v) && v > 0 ? v : 0;
}

// Texto que chega de uma vez (colado, ditado, arrastado) → reais, ou 0 quando não dá para ter certeza de qual é o valor.
// Lê os dois jeitos de escrever ("1.234,56" e "1,234.56"). Não adivinha com mais de um número, com sinal de menos, com três
// casas ("1,500" pode ser 1,50 ou mil e quinhentos) nem com qualquer palavra além de "R$", "reais" e "centavos": em "mil e 500",
// o número que sobra não é o valor. O menos só é aceito do jeito que o app escreve um gasto ("−R$ 14,00"). As marcas invisíveis
// que vêm junto de um texto copiado (as de direção, a de largura zero) não contam.
function valorDeTexto(texto) {
  const t = String(texto || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').replace(/\s+/g, ' ').trim().replace(/ ?[.,;!]+$/, '')
    .replace(/^[-\u2212](?=R\$ ?\d{1,3}(?:\.\d{3})*,\d{2}$)/, '');
  const emReais = v => parseValorBR(v.toFixed(2));
  const porExtenso = t.match(/^(?:R\$ ?)?(\d{1,3}(?:\.\d{3})*|\d+) rea(?:l|is),?(?: e)? (\d{1,2})(?: centavos?)?$/i);
  if (porExtenso) return emReais(Number(porExtenso[1].replace(/\./g, '')) + Number(porExtenso[2]) / 100);
  const centavos = t.match(/^(\d{1,2}) centavos?$/i);
  if (centavos) return emReais(centavos[1] / 100);
  const n = t.replace(/^\+? ?(?:R\$)? ?/i, '').replace(/ ?rea(?:l|is)$/i, '');
  const milhares = [[/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/, ' '], [/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/, '.'], [/^[1-9]\d{0,2}(?:,\d{3})+\.\d{1,2}$|^[1-9]\d{0,2}(?:,\d{3}){2,}$/, ',']];
  for (const [forma, separador] of milhares) if (forma.test(n)) return emReais(Number(n.split(separador).join('').replace(',', '.')));
  return /^\d+$|^\d*[.,]\d{1,2}$/.test(n) ? emReais(Number(n.replace(',', '.'))) : 0;
}

// crypto.randomUUID só existe em HTTPS/localhost; o fallback permite testar pelo IP da rede local.
const novoId = () => (typeof crypto !== 'undefined' && crypto.randomUUID)
  ? crypto.randomUUID()
  : 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

function baixarArquivo(nome, conteudo, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// O formato sai da largura da janela; `baixo` é a janela com pouca altura (celular deitado).
function decidirLayout(largura, altura) {
  return { formato: largura >= 1200 ? 'largo' : largura >= 768 ? 'trilho' : 'celular', baixo: altura > 0 && altura < 560 };
}

function useLayout() {
  const medir = () => ({ largura: window.innerWidth, altura: window.innerHeight });
  const [medida, setMedida] = React.useState(medir);
  React.useEffect(() => {
    const aoMudar = () => setMedida(medir());
    window.addEventListener('resize', aoMudar);
    return () => window.removeEventListener('resize', aoMudar);
  }, []);
  return { ...decidirLayout(medida.largura, medida.altura), ...medida };
}

// ─── Storage ──────────────────────────────────────────────────────────────────
const SK = 'orcamento_diario_v6';
const SK_LEGACY = 'orcamento_diario_v5';
// `chave`: SK no uso local; com login, a da pessoa (chaveEstado). A v5 só existe no uso local.
const lerSalvo = chave => localStorage.getItem(chave) ?? (chave === SK ? localStorage.getItem(SK_LEGACY) : null);
function loadState(chave = SK) {
  try {
    const raw = lerSalvo(chave);
    if (!raw) return null;
    const parsed = JSON.parse(raw) || null;
    if (parsed && chave === SK && !localStorage.getItem(SK)) {
      localStorage.setItem(SK, raw);
      localStorage.removeItem(SK_LEGACY);
    }
    return sanitizeState(parsed);
  } catch { return null; }
}
// A cópia de antes do login, para quem entrou. Só lê: loadState migraria a v5, gravando.
function lerCopiaAntiga() {
  try { return sanitizeState(JSON.parse(lerSalvo(SK))); } catch { return null; }
}
// Limpa um estado vindo do armazenamento ou de um backup: descarta lançamentos inválidos e
// corrige números, para que um arquivo malformado não quebre o app.
function sanitizeState(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const limparTx = lista => (Array.isArray(lista) ? lista : []).filter(t => {
    if (t == null || !t.tipo) return false;
    const v = Number(t.valor);
    if (!isFinite(v) || v <= 0) return false;
    t.valor = v;
    if (!t.data || isNaN(new Date(t.data).getTime())) return false;
    if (!t.id) t.id = novoId();
    t.descricao = typeof t.descricao === 'string' ? t.descricao
                : typeof t.descricao === 'number' ? String(t.descricao) : '';
    return true;
  });
  parsed.transacoes  = limparTx(parsed.transacoes);
  parsed.valorMensal = Math.max(0, Number(parsed.valorMensal) || 0);
  parsed.diasDoMes   = Math.max(1, Math.round(Number(parsed.diasDoMes) || 1));
  parsed.ciclosAnteriores = (Array.isArray(parsed.ciclosAnteriores) ? parsed.ciclosAnteriores : [])
    .filter(c => c && typeof c === 'object')
    .map(c => ({ ...c, transacoes: limparTx(c.transacoes) }));
  // Sem o campo, continua sem ele: um cache ou uma cópia de antes não dizem que não há planejado.
  const limparMapa = (campo, limpar) => {
    if (!(campo in parsed)) return;
    const mapa = parsed[campo];
    if (!mapa || typeof mapa !== 'object' || Array.isArray(mapa)) { delete parsed[campo]; return; }
    parsed[campo] = Object.fromEntries(Object.entries(mapa).map(([id, v]) => [id, limpar(v)]).filter(([, v]) => v));
  };
  limparMapa('planejadoCategorias', v => { const c = Math.round(Number(v) * 100); return c > 0 && c <= 2147483647 ? c / 100 : 0; });
  limparMapa('gruposCategorias', g => ['essencial', 'desejos'].includes(g) ? g : null);
  return parsed;
}
// Devolve false se o navegador recusar (ex.: armazenamento cheio).
function saveState(s, chave = SK) {
  try { localStorage.setItem(chave, JSON.stringify(s)); return true; } catch { return false; }
}
// Ciclos encerrados ficam todos guardados (antes só os 12 últimos, sem aviso).
const arquivarCiclo = (ciclosAnteriores, ciclo) => [...(ciclosAnteriores || []), ciclo];

// ─── Lembrete de backup ───────────────────────────────────────────────────────
// Os dados só existem neste aparelho: a cada 7 dias o painel sugere baixar uma cópia.
// Conta a partir do último backup ou, se nunca houve, do primeiro lançamento.
const SK_BACKUP = 'hd_backup';
const DIAS_ENTRE_BACKUPS = 7;
const getBackupInfo  = () => { try { return JSON.parse(localStorage.getItem(SK_BACKUP)) || {}; } catch { return {}; } };
const saveBackupInfo = info => { try { localStorage.setItem(SK_BACKUP, JSON.stringify(info)); } catch {} };

// `comConta`: com sessão os dados também ficam na conta, e o lembrete não se aplica.
function deveLembrarBackup(state, info = {}, agora = new Date(), comConta = false) {
  if (comConta) return false;
  const lancamentos = [
    ...(state?.transacoes || []),
    ...(state?.ciclosAnteriores || []).flatMap(c => c?.transacoes || []),
  ];
  if (lancamentos.length === 0) return false;
  if (info.adiadoAte && agora < new Date(info.adiadoAte)) return false;
  const referencia = info.ultimo
    ? new Date(info.ultimo).getTime()
    : Math.min(...lancamentos.map(t => new Date(t.data).getTime()));
  return agora.getTime() - referencia >= DIAS_ENTRE_BACKUPS * 86400000;
}

// ─── Háptico + Sonoro ─────────────────────────────────────────────────────────
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx || _audioCtx.state === 'closed') {
    _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return _audioCtx;
}

function haptic(type = 'light') {
  if (navigator.vibrate) {
    const map = { light: [8], medium: [25], success: [8, 40, 15], error: [35, 25, 35] };
    navigator.vibrate(map[type] || [8]);
  }
  try {
    const ctx = getAudioCtx();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    const now = ctx.currentTime;
    if (type === 'success') { o.frequency.value = 900; g.gain.setValueAtTime(0.07, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15); }
    else if (type === 'error') { o.frequency.value = 200; g.gain.setValueAtTime(0.07, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.2); }
    else { o.frequency.value = 660; g.gain.setValueAtTime(0.04, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.08); }
    o.start(); o.stop(now + 0.25);
  } catch {}
}

// ─── Categorias ───────────────────────────────────────────────────────────────
// `grupo`: para que o gasto serve, de início; a pessoa pode trocar (ver grupoDaCategoria). "Outros" não tem.
const GRUPOS = [
  { id: 'essencial', label: 'Essencial', emoji: '🧺' },
  { id: 'desejos',   label: 'Desejos',   emoji: '✨' },
];
const CATS = [
  { id: 'alimentacao', label: 'Alimentação', emoji: '🍎', grupo: 'essencial', cor: 'oklch(0.66 0.16 48)'  },
  { id: 'comer_fora',  label: 'Comer fora',  emoji: '🍽️', grupo: 'desejos',   cor: 'oklch(0.58 0.16 335)' },
  { id: 'transporte',  label: 'Transporte',  emoji: '🚌', grupo: 'essencial', cor: 'oklch(0.56 0.18 252)' },
  { id: 'moradia',     label: 'Moradia',     emoji: '🏠', grupo: 'essencial', cor: 'oklch(0.56 0.16 210)' },
  { id: 'saude',       label: 'Saúde',       emoji: '💊', grupo: 'essencial', cor: 'oklch(0.56 0.18 152)' },
  { id: 'lazer',       label: 'Lazer',       emoji: '🎮', grupo: 'desejos',   cor: 'oklch(0.56 0.20 295)' },
  { id: 'educacao',    label: 'Educação',    emoji: '📚', grupo: 'essencial', cor: 'oklch(0.58 0.18 225)' },
  { id: 'vestuario',   label: 'Vestuário',   emoji: '👕', grupo: 'desejos',   cor: 'oklch(0.60 0.18 0)'   },
  { id: 'pets',        label: 'Pets',        emoji: '🐾', grupo: 'essencial', cor: 'oklch(0.58 0.16 60)'  },
  { id: 'assinaturas', label: 'Assinaturas', emoji: '📺', grupo: 'desejos',   cor: 'oklch(0.56 0.16 272)' },
  { id: 'outros',      label: 'Outros',      emoji: '📦', cor: T.textSec              },
];
const getCat = id => CATS.find(c => c.id === id) || CATS.find(c => c.id === 'outros');

const INCOME_CATS = [
  { id: 'salario',   label: 'Salário',   emoji: '💼', cor: 'oklch(0.58 0.18 152)' },
  { id: 'freela',    label: 'Freela',    emoji: '💻', cor: 'oklch(0.56 0.18 252)' },
  { id: 'bonus',     label: 'Bônus',     emoji: '🎁', cor: 'oklch(0.66 0.16 48)'  },
  { id: 'reembolso', label: 'Reembolso', emoji: '↩️', cor: 'oklch(0.56 0.20 295)' },
  { id: 'outros_e',  label: 'Outros',    emoji: '💚', cor: T.textSec              },
];
const getIncomeCat = id => INCOME_CATS.find(c => c.id === id) || INCOME_CATS[4];
const SK_LAST_CAT = 'hd_last_cat';
const SK_LAST_INCOME_CAT = 'hd_last_income_cat';

// Uma escolha guardada que não faz falta: aparelho que recusa a leitura é como se não houvesse nenhuma
function lerPreferencia(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

// ─── Lógica central ───────────────────────────────────────────────────────────
// O primeiro dia do ciclo, à meia-noite do aparelho. Ele é guardado como instante (a meia-noite de onde o ciclo foi criado),
// mas é um dia: lida como instante, a meia-noite de Brasília cairia na véspera num aparelho a oeste. 3, 4 e 5 h em ponto,
// em UTC, são as meias-noites de Brasília, de Manaus e do Acre, e o dia certo é o de UTC.
function inicioDoCiclo(dataInicio) {
  const d = new Date(dataInicio);
  return d % 3600000 === 0 && [3, 4, 5].includes(d.getUTCHours())
    ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Do primeiro dia do ciclo até hoje, os dois à meia-noite. Sem data de início válida, o ciclo começa hoje.
function janelaDoCiclo(state) {
  const semHora = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const hojeDate = semHora(hojeDoApp());
  const inicio = inicioDoCiclo(state.dataInicio);
  return { hojeDate, inicioDate: !state.dataInicio || isNaN(inicio.getTime()) ? hojeDate : inicio };
}

// Os lançamentos que contam: os de antes do início e os de depois de hoje ficam fora dos totais.
function lancamentosDoCiclo(state) {
  const { hojeDate, inicioDate } = janelaDoCiclo(state);
  return (state.transacoes || []).filter(t => {
    if (!t || !t.data) return false;
    const d = new Date(t.data);
    const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return !isNaN(d.getTime()) && d0 <= hojeDate && d0 >= inicioDate;
  });
}

function calcStats(state) {
  const { hojeDate, inicioDate } = janelaDoCiclo(state);
  const safeDias = Math.max(1, state.diasDoMes || 1);
  // Math.round: no dia da troca do horário de verão a diferença tem 23h ou 25h
  const rawDia = Math.round((hojeDate - inicioDate) / 86400000) + 1;
  const cicloEncerrado = rawDia > safeDias;
  const diaAtual = Math.max(0, Math.min(rawDia, safeDias)); // 0: o ciclo ainda não começou, e não há cota nem margem
  const diasRestantes    = safeDias - diaAtual;
  const valorDiarioBase  = state.valorMensal / safeDias;
  const txValidas = lancamentosDoCiclo(state);
  const totalGastos      = txValidas.filter(t => t.tipo === 'gasto').reduce((s, t) => s + (Number(t.valor) || 0), 0);
  const totalEntradas      = txValidas.filter(t => t.tipo === 'extra').reduce((s, t) => s + (Number(t.valor) || 0), 0);
  const saldoTotalRestante = state.valorMensal + totalEntradas - totalGastos;
  const disponivelHoje   = valorDiarioBase * diaAtual + totalEntradas - totalGastos;

  const mediaGastoPorDia = diaAtual > 0 ? totalGastos / diaAtual : 0;
  const projecaoFinal    = mediaGastoPorDia * state.diasDoMes;
  const projecaoDiff     = (state.valorMensal + totalEntradas) - projecaoFinal;

  let metaRecuperacaoDiaria = null;
  if (disponivelHoje < 0 && diasRestantes > 0) {
    const deficitPlano = Math.abs(disponivelHoje);
    metaRecuperacaoDiaria = valorDiarioBase - (deficitPlano / diasRestantes);
  }

  const r2 = v => Math.round(v * 100) / 100;

  return {
    cicloEncerrado,
    diaAtual, diasRestantes,
    diasParaComecar: Math.max(0, 1 - rawDia),
    valorDiarioBase:       r2(valorDiarioBase),
    totalGastos:           r2(totalGastos),
    totalEntradas:         r2(totalEntradas),
    saldoTotalRestante:    r2(saldoTotalRestante),
    disponivelHoje:        r2(disponivelHoje),
    projecaoDiff:          r2(projecaoDiff),
    mediaGastoPorDia:      r2(mediaGastoPorDia),
    sobraPorDia:           valorDiarioBase - mediaGastoPorDia, // sem arredondar: é multiplicada pelos dias
    metaRecuperacaoDiaria: metaRecuperacaoDiaria != null ? r2(metaRecuperacaoDiaria) : null,
  };
}


// O total do ciclo (valor + saldo anterior) precisa ficar acima de zero: uma dívida maior que o
// valor criaria um ciclo com cota negativa.
function podeIniciarCiclo(valor, saldoAnterior, dias) {
  return valor > 0 && dias > 0 && valor + (saldoAnterior || 0) > 0;
}

function corSaldo(v, base) {
  if (v < 0) return { cor: T.red, bg: T.redLight };
  if (v < base * 0.25) return { cor: T.yellow, bg: T.yellowLight };
  return { cor: T.green, bg: T.greenLight };
}

function getStatusDiario(stats, { gastosHoje = 0, ratioMargem = 0 } = {}) {
  const base = (isFinite(stats.valorDiarioBase) && stats.valorDiarioBase > 0) ? stats.valorDiarioBase : 1;
  const margem = stats.disponivelHoje;
  const cotaDiaExcedida = gastosHoje > base;
  const isPrimeiroDia = stats.diaAtual === 1;
  const isUltimoDia  = stats.diasRestantes === 0 && !stats.cicloEncerrado;
  const semGastosHoje = gastosHoje === 0;

  // Estado 1 — saldo do período negativo (déficit acumulado)
  if (margem < 0) {
    if (stats.cicloEncerrado) {
      return {
        titulo: 'Saiu do plano (encerrado)',
        pill: 'Passou',
        frase: 'Esse ciclo encerrou além do combinado. Confira o resumo e inicie o próximo.',
        nivel: 'vermelho',
      };
    }
    if (isUltimoDia) {
      return {
        titulo: 'Saiu do plano',
        pill: 'Passou',
        frase: 'Último dia e o plano está no negativo. Use o aprendizado no próximo ciclo.',
        nivel: 'vermelho',
      };
    }
    return {
      titulo: 'Saiu do plano',
      pill: 'Passou',
      frase: 'Saiu do plano por enquanto. Os próximos dias são a chance de equilibrar.',
      nivel: 'vermelho',
    };
  }

  // Ciclo encerrado com saldo positivo
  if (stats.cicloEncerrado) {
    const pillName  = ratioMargem >= 1.5 ? 'Com folga' : ratioMargem >= 0.25 ? 'No plano' : 'Apertado';
    const nivelName = ratioMargem >= 1.5 ? 'verde'     : ratioMargem >= 0.25 ? 'azul'     : 'amarelo';
    return {
      titulo: 'Ciclo encerrado',
      pill: pillName,
      frase: 'Ciclo encerrado dentro do plano. Confira o resumo e inicie o próximo.',
      nivel: nivelName,
    };
  }

  // Estado 2 — saldo ok, mas cota do dia ultrapassada (usou folga acumulada)
  if (cotaDiaExcedida) {
    const pillName  = ratioMargem >= 1.5 ? 'Com folga' : ratioMargem >= 0.25 ? 'No plano' : 'Apertado';
    const nivelName = ratioMargem >= 1.5 ? 'verde'     : ratioMargem >= 0.25 ? 'azul'     : 'amarelo';
    let frase;
    if (ratioMargem >= 1.5) {
      frase = 'Hoje pesou mais. Mas a margem dos outros dias cobre bem.';
    } else if (ratioMargem >= 0.25) {
      frase = isUltimoDia
        ? 'Último dia e passou da cota. O plano ainda fecha no positivo.'
        : 'Passou da cota de hoje, mas o plano ainda está de pé.';
    } else {
      frase = isUltimoDia
        ? 'Último dia no limite. Tente não ultrapassar muito mais.'
        : 'Hoje foi além do esperado. A margem ficou curtinha — vale segurar.';
    }
    return { titulo: 'Cota do dia usada', pill: pillName, frase, nivel: nivelName };
  }

  // Estado 3 — saldo ok mas baixo (< 25% da cota)
  if (ratioMargem < 0.25) {
    return {
      titulo: 'Apertado',
      pill: 'Apertado',
      frase: isUltimoDia
        ? 'Último dia do ciclo com pouca margem. Praticamente chegou no combinado.'
        : 'Está apertado por hoje. Bom momento para segurar um pouco.',
      nivel: 'amarelo',
    };
  }

  // Estado 4 — No plano (0.25 ≤ ratio < 1.5)
  if (ratioMargem < 1.5) {
    let frase;
    if (isPrimeiroDia) {
      frase = 'Primeiro dia do ciclo. Ainda é cedo para sentir o ritmo.';
    } else if (isUltimoDia) {
      frase = 'Último dia e praticamente no combinado. Bom ritmo até aqui.';
    } else if (semGastosHoje) {
      frase = 'Sem gastos hoje ainda. O plano segue no caminho certo.';
    } else {
      frase = 'No ritmo certo. Dá para continuar o dia com tranquilidade.';
    }
    return { titulo: 'No plano', pill: 'No plano', frase, nivel: 'azul' };
  }

  // Estado 5 — Com folga (ratio ≥ 1.5)
  let frase;
  if (isUltimoDia) {
    frase = 'Último dia e com boa margem. O ciclo praticamente fechou dentro do plano.';
  } else if (semGastosHoje && !isPrimeiroDia) {
    frase = 'Sem gastos hoje. Você está com boa margem acumulada.';
  } else {
    frase = 'Você está com folga. Dá para gastar um pouco sem sair do plano.';
  }
  return { titulo: 'Com folga', pill: 'Com folga', frase, nivel: 'verde' };
}

// Margem prevista daqui a `dias` dias, mantendo a média de gasto atual
function projecaoMargem(stats, dias) {
  if (dias > 0 && dias === stats.diasRestantes) return stats.projecaoDiff; // o último dia é o fim do ciclo: um número só
  const v = stats.disponivelHoje + (stats.sobraPorDia ?? stats.valorDiarioBase - stats.mediaGastoPorDia) * dias;
  return Math.round(v * 100) / 100;
}

// Uso do ciclo no fechamento: `pct` é a porcentagem real; só a barra para em 100%. 100 é só quando foi tudo, ao centavo
function usoDoCiclo(totalGastos, valorMensal) {
  const razao = valorMensal > 0 ? totalGastos / valorMensal : 1;
  const pct = Math.round(razao * 100), falta = valorMensal > 0 ? emCentavos(valorMensal) - emCentavos(totalGastos) : 0;
  return { pct: pct === 100 ? 100 - Math.sign(falta) : pct, barra: Math.min(razao, 1) };
}

// A soma que chega ao "Disponível hoje" do painel, em centavos inteiros. A folga é o que falta
// para fechar a conta, então as linhas sempre somam `total`. Um centavo de diferença é só
// arredondamento: vai para a cota, sem linha de folga.
function contaDoDia(stats, gastosHoje = 0, entradasHoje = 0) {
  const centavos = v => Math.round(v * 100);
  const total    = centavos(stats.disponivelHoje);
  const gasto    = centavos(gastosHoje);
  const entradas = centavos(entradasHoje);
  const sobra    = total - centavos(stats.valorDiarioBase) - entradas + gasto;
  const folga    = Math.abs(sobra) <= 1 ? 0 : sobra;
  const cota     = total - folga - entradas + gasto;
  const linhas = [];
  if (folga !== 0) linhas.push({ id: 'folga', rotulo: folga > 0 ? 'Margem dos dias anteriores' : 'Saiu do plano nos dias anteriores', valor: folga / 100 });
  if (entradas !== 0) linhas.push({ id: 'entradas', rotulo: 'Entradas de hoje', valor: entradas / 100 });
  linhas.push({ id: 'cota', rotulo: 'Cota de hoje', valor: cota / 100 });
  linhas.push({ id: 'gasto', rotulo: 'Gasto de hoje', valor: (0 - gasto) / 100 });
  return { total: total / 100, linhas };
}

// "Uso do dia" com a mesma conta: a margem é a de lá, a entrada de hoje soma à cota, e o que passou nos outros dias sai
// dela. `base`: o que hoje tinha para gastar além da margem; `divida`: o que nem isso cobriu.
// base + margem − dívida − gasto é sempre o "Disponível hoje".
function partesDoUso(stats, gastosHoje = 0, entradasHoje = 0) {
  const { linhas } = contaDoDia(stats, gastosHoje, entradasHoje);
  const centavos = id => emCentavos(linhas.find(l => l.id === id)?.valor ?? 0);
  const folga = centavos('folga'), entradas = centavos('entradas');
  const deHoje = centavos('cota') + entradas + Math.min(0, folga);
  return { cota: stats.valorDiarioBase, base: Math.max(0, deHoje) / 100, accBufferStart: Math.max(0, folga) / 100, divida: Math.max(0, -deHoje) / 100, gastosHoje: emCentavos(gastosHoje) / 100, comEntrada: entradas > 0 };
}

// O que "Como chegamos aqui?" diz sobre a conta de `contaDoDia`. Só cita folga ou cota que as linhas
// mostram. `cota` é a real: a linha da cota pode levar um centavo de arredondamento.
function textosDaConta({ total, linhas }, cota, gastosHoje) {
  const folga       = linhas.find(l => l.id === 'folga')?.valor ?? 0;
  const temEntrada  = linhas.some(l => l.id === 'entradas');
  const acimaDaCota = Math.round(gastosHoje * 100) > Math.round(cota * 100);
  if (total < 0) return {
    titulo: 'Saiu do plano',
    subtitulo: 'Você gastou mais do que tinha disponível hoje',
    nota: acimaDaCota && folga === 0 && !temEntrada
      ? 'Você gastou mais do que o valor de hoje e não havia margem acumulada para cobrir a diferença.' : null,
  };
  return {
    titulo: 'Disponível hoje',
    subtitulo: temEntrada || folga < 0 || (acimaDaCota && folga === 0)
      ? 'É o resultado da conta abaixo'
      : acimaDaCota
        ? 'É o que sobra da margem dos dias anteriores'
        : folga > 0
          ? 'É a margem dos dias anteriores mais o que sobra da cota de hoje'
          : 'É o que ainda sobra da sua cota de hoje',
    nota: acimaDaCota && folga > 0
      ? 'Você gastou mais do que o valor de hoje, então usamos sua margem acumulada para manter o plano equilibrado.' : null,
  };
}

function getPlanRhythmStatus(stats) {
  const { mediaGastoPorDia, valorDiarioBase, projecaoDiff, cicloEncerrado, diasRestantes } = stats;

  if (!temPrevisao(stats)) {
    return {
      estado: 'cedo',
      titulo: 'Ainda cedo',
      frase: 'Use o app por alguns dias para ver se seu ritmo de gastos está no caminho certo.',
      cor: null,
      ratioRitmo: 0,
    };
  }

  const ratioRitmo = valorDiarioBase > 0 ? mediaGastoPorDia / valorDiarioBase : 0;
  const deltaDiario = mediaGastoPorDia - valorDiarioBase;

  let estado, titulo, cor;
  if (ratioRitmo <= 0.80) {
    estado = 'leve'; titulo = 'Ritmo leve'; cor = T.green;
  } else if (ratioRitmo <= 1.00) {
    estado = 'ok'; titulo = 'No ritmo'; cor = T.noPlano;
  } else if (ratioRitmo <= 1.15) {
    estado = 'atencao'; titulo = 'Atenção'; cor = T.yellow;
  } else {
    estado = 'alto'; titulo = 'Ritmo alto'; cor = T.red;
  }

  const gastando = cicloEncerrado ? 'Você gastou' : 'Você está gastando';
  let frase;
  if (ratioRitmo <= 0.80) {
    frase = `${gastando} ${fmt(Math.abs(deltaDiario))} a menos por dia que a cota diária.`;
  } else if (ratioRitmo <= 1.00) {
    frase = `Sua média ${cicloEncerrado ? 'ficou' : 'está'} dentro do combinado.`;
  } else if (projecaoDiff < 0) {
    frase = cicloEncerrado ? `Você gastou ${fmt(Math.abs(projecaoDiff))} acima do planejado neste ciclo.`
      : diasRestantes === 0 ? `Hoje é o último dia, e você está ${fmt(Math.abs(projecaoDiff))} acima do planejado.`
      : `Se continuar assim, pode passar ${fmt(Math.abs(projecaoDiff))} no fim do ciclo.`;
  } else {
    frase = `${gastando} ${fmt(deltaDiario)} a mais por dia que a cota diária.`;
  }

  return { estado, titulo, frase, cor, ratioRitmo, deltaDiario };
}

// ─── Ícones em traço ──────────────────────────────────────────────────────────
const ICONES = {
  engrenagem: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33 1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82 1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
  esq: <path d="M15 18l-6-6 6-6" />,
  dir: <path d="M9 18l6-6-6-6" />,
  baixo: <path d="M6 9l6 6 6-6" />,
  cima: <path d="M6 15l6-6 6 6" />,
  mais: <path d="M12 5v14M5 12h14" />,
  menos: <path d="M5 12h14" />,
  pessoa: <><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" /></>,
  casa: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  relogio: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  grafico: <path d="M5 20V10M12 20V4M19 20v-7" />,
  alca: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3" />,
  lapis: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  lixo: <><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></>,
  ok: <path d="M20 6L9 17l-5-5" />,
  seta: <path d="M5 12h14M13 6l6 6-6 6" />,
  agenda: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  repetir: <><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>,
  fechar: <path d="M18 6L6 18M6 6l12 12" />,
  apagar: <><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z" /><path d="M17 9.5l-5 5M12 9.5l5 5" /></>,
  texto: <path d="M5 6h14M5 12h14M5 18h9" />,
  busca: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
  cadeado: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  sino: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>,
  baixar: <><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></>,
  subir: <><path d="M12 15V3" /><path d="M7 8l5-5 5 5" /><path d="M5 21h14" /></>,
  ajuda: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8" /><path d="M12 17h.01" /></>,
  sair: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>,
  pessoas: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.8c2 .7 3.5 2.4 3.5 5.2" /></>,
  tendencia: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  onda: <><path d="M3 9c3-4 6-4 9 0s6 4 9 0" /><path d="M3 16c3-4 6-4 9 0s6 4 9 0" /></>,
  alvo: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 7.5h.01" /></>,
  carteira: <><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10.5h18" /><path d="M15.5 15h2" /></>,
  disco: <><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3" /><rect x="8" y="13" width="8" height="5" rx="1" /></>,
  pasta: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
};
function Icone({ nome, tamanho = 24, cor = 'currentColor', traco = 2 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={traco}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[nome]}</svg>
  );
}

// ─── Primitivos UI ────────────────────────────────────────────────────────────
function Card({ children, style = {}, className = '' }) {
  return <div className={className} style={{ background: T.card, borderRadius: T.rM, overflow: 'hidden', boxShadow: T.sombra, border: T.border, ...style }}>{children}</div>;
}

// `abaixo`: faixa presa junto com o cabeçalho (continua à vista quando a tela rola).
// Preso 1px acima da borda: com a rolagem entre dois pixels, o conteúdo aparecia numa fresta em cima dele.
function ScreenHeader({ title, onBack, right, abaixo }) {
  return (
    <header style={{ position: 'sticky', top: -1, zIndex: 10, paddingTop: 1, background: '#FFFFFF' }}>
      <div style={{
        background: T.card, padding: '12px 20px',
        display: 'flex', alignItems: 'center', gap: 8, borderBottom: T.border,
      }}>
        {onBack && (
          <button onClick={onBack} aria-label="Voltar" style={{
            background: 'none', border: 'none', cursor: 'pointer',
            width: T.toque, height: T.toque, borderRadius: T.rP,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginLeft: -8, flexShrink: 0,
          }}>
            <Icone nome="esq" tamanho={22} cor={T.marcaTexto} />
          </button>
        )}
        <h1 style={{ flex: 1, fontSize: T.fTitulo, fontWeight: 800, color: T.text, letterSpacing: -0.4 }}>{title}</h1>
        {right}
      </div>
      {abaixo}
    </header>
  );
}

// O aviso de baixo ({ message, action, onAction }), para a janela aberta mostrá-lo dentro dela.
const AvisoAtual = React.createContext(null);

// Toda sobreposição do app: folha embaixo no celular, janela ao centro nos outros formatos. Esc, X e clique
// fora chamam `onFechar`; quem abriu decide se fecha.
// `titulo`: o <h2> do alto (sem ele, `rotulo` é o nome lido). `abaixo`: faixa presa sob o título.
// `rodape`: botões presos embaixo. `variante` 'lado': fora do celular, janela pequena ao lado do trilho.
// O filho com `data-foco-inicial` recebe o foco ao abrir; sem ele (ou desativado), o X.
// `onTecla`: as teclas apertadas em qualquer lugar da janela, menos o Esc.
function Janela({ titulo, rotulo, onFechar, onTecla, variante = 'folha', largura = 480, abaixo = null, rodape = null, children }) {
  const { formato, baixo, altura } = useLayout();
  const idTitulo = React.useId();
  const dialogRef = React.useRef(null);
  const fecharRef = React.useRef(null);
  const apertouForaRef = React.useRef(false);
  const onFecharRef = React.useRef(onFechar);
  onFecharRef.current = onFechar;

  // useLayoutEffect: na saída, o close() precisa do elemento ainda na página para devolver o foco a quem abriu
  React.useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const quemAbriu = document.activeElement;
    const abrir = () => {
      dialog.showModal();
      (dialog.querySelector('[data-foco-inicial]:not(:disabled)') || fecharRef.current).focus();
    };
    // O Chrome não deixa segurar dois Esc seguidos: ele fecha sozinho. A janela reabre e o dono decide.
    const aoFecharSozinho = () => { abrir(); onFecharRef.current(); };
    abrir();
    dialog.addEventListener('close', aoFecharSozinho);
    return () => {
      dialog.removeEventListener('close', aoFecharSozinho);
      dialog.close();
      // O botão que abriu pode ter sumido (o do trilho, quando a janela do navegador estreita)
      if (!quemAbriu.isConnected) document.querySelector('[data-botao-da-conta]')?.focus();
    };
  }, []);

  const folha = formato === 'celular';
  const lado = variante === 'lado' && !folha;
  const respiro = lado ? 16 : folha ? 20 : 24;
  // Quase sem altura, título e botões presos tomariam a janela toda: rola o painel inteiro, não só o meio
  const rolaInteira = altura < 360;
  const fim = `calc(${baixo ? 12 : respiro}px + env(safe-area-inset-bottom))`;
  return (
    <dialog ref={dialogRef} className={lado ? 'janela janela-leve' : 'janela'} aria-modal="true"
      aria-labelledby={titulo ? idTitulo : undefined} aria-label={titulo ? undefined : rotulo}
      // O Esc do teclado passa sempre pelo dono: pelo `cancel`, o Chrome fecharia à força no segundo seguido
      onKeyDown={e => {
        if (e.key !== 'Escape') onTecla?.(e);
        if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return;
        e.preventDefault();
        if (!e.repeat) onFechar();
      }}
      // Esc que não dá para segurar (`cancelable` falso): o `close` que vem em seguida é quem chama onFechar
      onCancel={e => { e.preventDefault(); if (e.cancelable) onFechar(); }}
      // só o clique que começa e termina fora: selecionar um texto e soltar no véu não fecha
      onPointerDown={e => { apertouForaRef.current = e.target === e.currentTarget; }}
      onClick={e => { if (e.target === e.currentTarget && apertouForaRef.current) onFechar(); }}>
      <div tabIndex={-1} className="pop-in" style={{
        position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column',
        background: T.card, color: T.text, fontFamily: T.font, boxShadow: T.sombraAlta, overflowY: rolaInteira ? 'auto' : 'hidden',
        ...(folha
          ? { margin: '0 auto', maxWidth: 560, maxHeight: baixo ? '100%' : '92%', borderRadius: `${T.rG}px ${T.rG}px 0 0` }
          : lado
          ? { left: 'calc(92px + env(safe-area-inset-left))', right: 'auto', bottom: 'calc(16px + env(safe-area-inset-bottom))', width: 348, maxHeight: 'calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom))', borderRadius: T.rM }
          : { top: 0, margin: 'auto', width: `min(${largura}px, 100vw - 48px)`, height: 'fit-content', maxHeight: baixo ? '100%' : 'calc(100% - 48px)', borderRadius: T.rG }),
      }}>
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: `${folha || baixo || lado ? 12 : 20}px ${respiro}px 8px` }}>
          {titulo && <h2 id={idTitulo} style={{ flex: 1, minWidth: 0, fontSize: folha || lado ? T.fTitulo : T.fTela, fontWeight: 800, lineHeight: 1.25, letterSpacing: -0.4 }}>{titulo}</h2>}
          <button ref={fecharRef} onClick={onFechar} aria-label="Fechar" style={{
            width: T.toque, height: T.toque, flexShrink: 0, marginLeft: 'auto', border: 'none', borderRadius: T.rP,
            background: T.bgAlt, color: T.textSec, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}><Icone nome="fechar" tamanho={20} /></button>
        </div>
        {/* Por cima do texto, logo abaixo do título e da faixa `abaixo` (por isso o `order`): sem altura, não tira nenhum botão
            do lugar. Preso, para continuar à vista quando o painel inteiro rola */}
        <div style={{ position: 'sticky', top: 8, zIndex: 1, order: 1, flexShrink: 0, height: 0, padding: `0 ${respiro}px` }}>
          <Snackbar {...React.useContext(AvisoAtual)} />
        </div>
        {abaixo}
        <div style={{ order: 1, padding: `4px ${respiro}px ${rodape ? '8px' : fim}`, ...(rolaInteira ? { flexShrink: 0 } : { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }) }}>{children}</div>
        {rodape && <div style={{ order: 1, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: `8px ${respiro}px ${fim}` }}>{rodape}</div>}
      </div>
      {/* A ponta aponta para a foto, no pé do trilho; em tela baixa ela cairia no canto redondo */}
      {lado && !baixo && <div style={{
        position: 'absolute', left: 'calc(86px + env(safe-area-inset-left))', bottom: 'calc(44px + env(safe-area-inset-bottom))',
        width: 12, height: 12, background: T.card, transform: 'rotate(45deg)',
      }} />}
    </dialog>
  );
}

// Botão de janela, em toda a largura: cheio com `fundo` (texto branco: use um tom de texto), só texto sem ele.
function BotaoDeJanela({ fundo = 'none', cor = fundo === 'none' ? T.marcaTexto : '#FFFFFF', children, ...resto }) {
  return (
    <button {...resto} style={{
      width: '100%', minHeight: fundo === 'none' ? T.toque : 52, flexShrink: 0, padding: '8px 16px', border: 'none', borderRadius: T.rPilula,
      background: fundo, color: cor, cursor: resto.disabled ? 'not-allowed' : 'pointer', fontFamily: T.font, lineHeight: 1.25,
      fontSize: fundo === 'none' ? T.fTexto : T.fForte, fontWeight: fundo === 'none' ? 700 : 800,
    }}>{children}</button>
  );
}

// ─── Foto de quem está usando ─────────────────────────────────────────────────
// Foto, inicial do nome ou, sem conta, a engrenagem. `tamanho` é o diâmetro do círculo.
function Avatar({ pessoa, tamanho = 44 }) {
  const [fotoQueFalhou, setFotoQueFalhou] = React.useState(null); // o endereço: outra foto ganha nova chance
  const falhou = Boolean(pessoa?.foto_url) && fotoQueFalhou === pessoa.foto_url;
  const { tipo, url, inicial } = avatarDaPessoa(pessoa, falhou);
  const circulo = { width: tamanho, height: tamanho, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' };
  if (tipo === 'foto') return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFotoQueFalhou(url)} style={{ ...circulo, objectFit: 'cover', background: T.bgAlt }} />;
  if (tipo === 'inicial') return <span aria-hidden="true" style={{ ...circulo, background: T.marcaTexto, color: '#FFFFFF', fontFamily: T.font, fontSize: tamanho < T.toque ? T.fForte : T.fTitulo, fontWeight: 800, lineHeight: 1 }}>{inicial}</span>;
  return <span style={circulo}><Icone nome="engrenagem" /></span>;
}

// Abre "Conta e ajustes". O alvo nunca é menor que 44×44, mesmo com o círculo menor.
// `sobreFaixa`: está sobre o gradiente do topo.
function BotaoDaConta({ pessoa, onAbrir, tamanho = 44, sobreFaixa = false }) {
  const daFaixa = pessoa ? { boxShadow: '0 0 0 2px #FFFFFF' } : { background: comAlfa(T.tinta, '42'), color: '#FFFFFF' };
  return (
    <button onClick={onAbrir} data-botao-da-conta aria-label={pessoa ? 'Conta e ajustes' : 'Ajustes'} style={{
      width: Math.max(tamanho, T.toque), height: Math.max(tamanho, T.toque), flexShrink: 0, padding: 0, border: 'none', borderRadius: '50%', ...(sobreFaixa && pessoa && { outlineOffset: 5 }), // o anel do foco não encosta no da foto
      background: 'none', color: T.textSec, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <span style={{ display: 'flex', borderRadius: '50%', ...(sobreFaixa && daFaixa) }}><Avatar pessoa={pessoa} tamanho={tamanho} /></span>
    </button>
  );
}

// ─── Faixa do topo ────────────────────────────────────────────────────────────
// O gradiente da marca no alto da tela. O conteúdo que vem depois sobe `sobra - 16` sobre ele.
// Sem `titulo`, a tela põe o <h1> dela em `direita`.
// `direita`: na ponta direita; no computador, logo depois do título. `abaixo`: segunda linha. `larguraMax`: limita e centraliza as linhas; a cor vai de lado a lado.
function FaixaDoTopo({ titulo, marca = false, direita = null, abaixo = null, sobra = 96, computador = false, larguraMax = null }) {
  const { formato } = useLayout();
  const lado = { largo: 36, trilho: 24, celular: 16 }[formato]; // o mesmo respiro da grade: o título alinha com os cartões
  return (
    <header className="fundo-escuro" style={{ position: 'relative', isolation: 'isolate', background: T.gradTopo, color: '#FFFFFF', padding: `calc(${computador ? 0 : 8}px + env(safe-area-inset-top)) ${lado}px ${sobra}px`,
      // com recorte à direita (celular deitado), a cor vai até a borda e as linhas não
      ...(computador && { marginRight: 'calc(-1 * env(safe-area-inset-right))', paddingRight: `calc(${lado}px + env(safe-area-inset-right))` }),
    }}>
      <Brilho T={T} />
      <div style={{ maxWidth: larguraMax ?? 'none', margin: '0 auto' }}>
        <div style={{ height: computador ? 92 : 52, display: 'flex', alignItems: 'center', gap: 12 }}>
          {marca && <img src="/icons/icon-192.png" alt="" width="32" height="32" style={{ borderRadius: T.rP, flexShrink: 0 }} />}
          {titulo && <h1 style={{ flex: computador ? 'none' : 1, minWidth: 0, fontSize: T.fTela, fontWeight: 800, lineHeight: 1.25, letterSpacing: -0.6 }}>{titulo}</h1>}
          {direita}
        </div>
        {abaixo && <div style={{ paddingTop: 8 }}>{abaixo}</div>}
      </div>
    </header>
  );
}

// ─── Movimento ────────────────────────────────────────────────────────────────
// As animações ficam em estilos.css; aqui está o que decide se elas tocam.
const JA_TOCARAM = new Set();
// Uma animação que termina toca uma vez por abertura do app: `chave` diz qual. A resposta não muda enquanto o componente
// estiver na tela, então desenhar de novo não a recomeça, nem voltar à aba.
function useUmaVez(chave) {
  const [toca] = React.useState(() => !JA_TOCARAM.has(chave));
  React.useEffect(() => { JA_TOCARAM.add(chave); }, []);
  return toca;
}
// fim de useUmaVez

// O primeiro passo: um anel atrás de "Gastei!" enquanto não há lançamento. Acaba sozinho ou no primeiro toque ou tecla.
function AnelDoBotao({ chave }) {
  const toca = useUmaVez(chave);
  const [parou, setParou] = React.useState(false);
  React.useEffect(() => {
    if (!toca || parou) return;
    const parar = () => setParou(true);
    window.addEventListener('pointerdown', parar);
    window.addEventListener('keydown', parar);
    return () => { window.removeEventListener('pointerdown', parar); window.removeEventListener('keydown', parar); };
  }, [toca, parou]);
  return <span aria-hidden="true" className={`anel${toca && !parou ? ' anel-do-botao' : ''}`} style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: T.rPilula, background: T.marca, pointerEvents: 'none' }} />;
}

// Um desenho (nunca texto) que sobe e desce 4 px, duas vezes, e para
function Flutua({ chave, children }) {
  return <div className={useUmaVez(chave) ? 'flutua' : undefined}>{children}</div>;
}

// O valor chegou ao limite: treme uma moldura em volta dele, e o número fica parado
function TremorDaMoldura({ raio = T.rP }) {
  return <span aria-hidden="true" className="shake" style={{ position: 'absolute', inset: '-4px -6px', borderRadius: raio, border: `4px solid ${T.marcaMedia}`, pointerEvents: 'none' }} />;
}

// Uma barra dos gráficos de dias: desliza para cima dentro da coluna, com o pedaço acima da cota em `T.acento`.
// `h`: altura da barra; `altura`: a do gráfico; `linha`: a da cota.
// `suave`: o acento mais claro, sobre a cor do cartão, para não disputar com o resultado do fechamento.
function BarraDoDia({ h, altura, linha, cor, passou, escolhida, suave = false }) {
  const alto = Math.min(T.rP, h);
  const borderRadius = `${alto}px ${alto}px 0 0`;
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: 46, height: altura, margin: '0 auto' }}>
      {escolhida && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, borderRadius, boxShadow: `0 0 0 3px ${comAlfa(T.marca, '59')}` }} />}
      <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
        <div style={{ height: '100%', overflow: 'hidden', borderRadius, background: cor, transform: `translateY(${altura - h}px)`, transition: 'transform 0.4s ease' }}>
          {passou && <div style={{ height: h - linha, background: suave ? T.card : T.acento }}>{suave && <div style={{ height: '100%', background: comAlfa(T.acento, '80') }} />}</div>}
        </div>
      </div>
    </div>
  );
}

// O dia escolhido num gráfico de barras. O mouse mostra ao passar, o toque ao tocar (de novo, ou fora do gráfico, fecha) e o
// teclado pelo foco; Esc fecha. `areaRef`: a do gráfico, a mesma a cada desenho (o balão se mede por ela). `diaEm(evento)` diz o dia do ponto, ou null. `clicar` devolve o dia que o mouse pediu para abrir.
function useDiaEscolhido(areaRef, diaEm) {
  const [escolha, setEscolha] = React.useState({ dia: null }); // `como`: mouse, toque ou teclado
  const toque = React.useRef({}); // com o que e onde foi o último toque, e o dia que já estava escolhido
  const { dia, como } = escolha;
  const escolher = (novo, por) => setEscolha(antes => antes.dia === novo && antes.como === por ? antes : { dia: novo, como: por });
  React.useEffect(() => {
    if (dia === null) return;
    const aoTocar = e => { if (!areaRef.current?.contains(e.target)) escolher(null); };
    const aoTeclar = e => { if (e.key === 'Escape') escolher(null); };
    document.addEventListener('pointerdown', aoTocar);
    window.addEventListener('keydown', aoTeclar);
    return () => { document.removeEventListener('pointerdown', aoTocar); window.removeEventListener('keydown', aoTeclar); };
  }, [dia === null]);
  return {
    dia, como, escolher,
    descer: e => { toque.current = { mouse: e.pointerType === 'mouse', antes: dia, x: e.clientX, y: e.clientY, deLado: false }; },
    mover: e => {
      if (e.pointerType === 'mouse') return escolher(diaEm(e), 'mouse');
      // Com o dedo, só depois de andar de lado: no começo de uma rolagem o balão piscaria
      const t = toque.current, x = Math.abs(e.clientX - t.x);
      if (!t.deLado && !(x > 8 && x > Math.abs(e.clientY - t.y))) return;
      t.deLado = true;
      escolher(diaEm(e), 'toque');
    },
    cancelar: () => escolher(toque.current.antes ?? null, 'toque'), // a tela rolou: o toque não era no gráfico
    sair: e => { if (e.pointerType === 'mouse') escolher(null); },
    clicar: e => {
      const novo = diaEm(e);
      if (toque.current.mouse) return novo;
      if (!toque.current.deLado) escolher(novo === toque.current.antes ? null : novo, 'toque');
      return null;
    },
  };
}
// fim de useDiaEscolhido

// O que houve no dia escolhido, por cima da tela e sem empurrar nada: em cima do gráfico, embaixo dele ou, sem altura, ao lado da
// coluna do dia, para não cobrir a barra dele, "Cota" nem "Média". `centro` e `coluna`: o meio da coluna, a partir da esquerda do
// gráfico, e a largura dela; `acima`: quanto um rótulo passa do alto dele. Quem não vê ouve o mesmo pelo controle do gráfico.
function BalaoDoDia({ areaRef, centro, coluna, acima = 0, resumo, dica = null }) {
  const ref = React.useRef(null);
  // Mostra o máximo que couber: 0, tudo; 1, uma compra e quantas mais; 2, só quantas foram
  const [nivel, setNivel] = React.useState(0);
  const alturas = React.useRef({}); // a de cada nível deste conteúdo, para voltar a mostrar mais quando a tela rola e abre lugar
  const { chave, titulo, valor, comparacao } = resumo;
  const { itens, resto } = nivel === 0 ? resumo : resumoCurto(resumo);
  const conteudo = `${chave} ${dica} ${valor}`, niveis = resumo.itens.length > 0 ? [0, 1, 2] : [0];
  React.useLayoutEffect(() => {
    const por = () => {
      const area = areaRef.current, caixa = ref.current;
      if (!area || !caixa) return;
      const a = area.getBoundingClientRect(), tela = area.closest('main').getBoundingClientRect();
      const pe = area.closest('main').querySelector('.pe')?.getBoundingClientRect().top ?? tela.bottom; // o botão preso do fechamento
      const lugar = h => lugarDoValor({
        centro: a.left + centro, w: caixa.offsetWidth, h, topo: a.top - acima, pe: a.bottom, tela: { esq: tela.left, dir: tela.right, topo: tela.top, pe: Math.min(pe, tela.bottom) },
        coluna: { esq: a.left + centro - coluna / 2, dir: a.left + centro + coluna / 2 },
        rotulos: [...area.querySelectorAll('[data-rotulo]')].map(e => { const r = e.getBoundingClientRect(); return { esq: r.left, dir: r.right, topo: r.top, pe: r.bottom }; }),
      });
      if (alturas.current.conteudo !== conteudo) alturas.current = { conteudo };
      alturas.current[nivel] = caixa.offsetHeight;
      // O primeiro que cabe, ou que ainda não foi medido (e então é desenhado, medido e conferido aqui de novo)
      const certo = niveis.find(n => alturas.current[n] === undefined || lugar(alturas.current[n]).cabe) ?? niveis.at(-1);
      if (certo !== nivel) return setNivel(certo);
      const { x, y } = lugar(alturas.current[nivel]);
      caixa.style.transform = `translate(${x}px, ${y}px)`;
      caixa.style.visibility = a.bottom < tela.top || a.top > tela.bottom ? 'hidden' : 'visible';
    };
    por();
    window.addEventListener('scroll', por, true);
    window.addEventListener('resize', por);
    return () => { window.removeEventListener('scroll', por, true); window.removeEventListener('resize', por); };
  });
  const suave = comAlfa('#FFFFFF', 'D9');
  return createPortal(
    <div ref={ref} aria-hidden="true" data-balao-do-dia style={{ position: 'fixed', left: 0, top: 0, zIndex: 20, width: 256, pointerEvents: 'none', fontFamily: T.font }}>
      <div className="fade-in" style={{ padding: '12px 16px', borderRadius: T.rP, background: T.avisoFundo, color: '#FFFFFF', boxShadow: T.sombraAlta, fontSize: T.fPeq, fontWeight: 500, lineHeight: '16px' }}>
        <div style={{ fontWeight: 600, color: suave }}>{titulo}</div>
        {valor && <div style={{ marginTop: 2, fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px' }}>{valor}</div>}
        <div style={{ marginTop: valor ? 0 : 2, fontWeight: 700 }}>{comparacao}</div>
        {nivel < 2 && itens.length > 0 && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${comAlfa('#FFFFFF', '33')}`, display: 'grid', gap: nivel === 1 ? 4 : 8 }}>
            {itens.map(t => (
              <div key={t.id}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span>{t.emoji}</span>
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                  <span style={{ flexShrink: 0, fontWeight: 700 }}>{fmt(t.valor)}</span>
                </div>
                {t.passou && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, fontWeight: 700 }}>
                    <span style={{ width: 8, height: 8, margin: '0 4px', borderRadius: '50%', background: T.acento }} />Passou da cota aqui
                    {nivel === 1 && resto > 0 && <span style={{ marginLeft: 'auto', fontWeight: 500, color: suave }}>e mais {resto}</span>}
                  </div>
                )}
              </div>
            ))}
            {resto > 0 && !(nivel === 1 && itens[0].passou) && <div style={{ color: suave }}>e mais {resto}</div>}
          </div>
        )}
        {nivel === 2 && <div style={{ color: suave }}>{contar(itens.length + resto, 'gasto', 'gastos')} neste dia</div>}
        {dica && nivel === 0 && itens.length > 0 && <div style={{ marginTop: 8, color: suave }}>{dica}</div>}
      </div>
    </div>, document.body);
}

// A coluna do dia escolhido, atrás das barras: num dia sem gasto não há barra para destacar
function ColunaEscolhida() {
  return <div style={{ position: 'absolute', inset: 0, borderRadius: `${T.rP}px ${T.rP}px 0 0`, background: comAlfa(T.marca, '14') }} />;
}

// Arrastar um cartão do painel (mouse, dedo ou caneta). `alvosDe(id)`: onde ele pode ficar. `aoSoltar(id, alvo)`: alvo null se
// foi solto fora de um lugar ou cancelado (Esc, outra janela, o sistema tomou o toque). O cartão anda por `transform`, sem
// redesenhar, e nunca sai da área do painel: ela não cresce nem ganha barra de rolagem enquanto ele passa.
function useArrasto(raizRef, alvosDe, aoSoltar) {
  const [arrasto, setArrasto] = React.useState(null); // { id, alvos, alvo }
  const maoRef = React.useRef(null);
  const agora = React.useRef({});
  agora.current = { alvosDe, aoSoltar };

  const largar = valeu => {
    const mao = maoRef.current;
    if (!mao) return;
    maoRef.current = null;
    mao.soltarOuvintes();
    if (!mao.andou) return;
    setArrasto(null);
    agora.current.aoSoltar(mao.id, valeu ? mao.alvo : null);
  };

  const pegar = (id, e) => {
    if (e.button !== 0 || maoRef.current) return;
    const raiz = raizRef.current, tela = raiz.closest('main');
    const cartao = nome => raiz.querySelector(`[data-cartao="${nome}"]`);
    const mao = { id, alvos: agora.current.alvosDe(id), alvo: null, andou: false, x: e.clientX, y: e.clientY };
    const inicio = { x: e.clientX, y: e.clientY, rolagem: tela.scrollTop, fim: tela.scrollHeight - tela.clientHeight };
    const entre = (v, min, max) => Math.max(min, Math.min(max, v));
    const mexer = () => {
      if ([id, ...mao.alvos].some(nome => !cartao(nome))) return largar(false); // um cartão saiu da tela no meio do arrasto
      // Sempre debaixo do ponteiro: o que passa da borda do painel é cortado, e a tela não cresce
      const x = mao.x - inicio.x, y = mao.y - inicio.y + tela.scrollTop - inicio.rolagem, { style } = cartao(id);
      style.setProperty('--x', `${x}px`);
      style.setProperty('--y', `${y}px`);
      style.transform = `translate(${x}px, ${y}px)`;
      mao.alvo = mao.alvos.find(nome => { const r = cartao(nome).getBoundingClientRect(); return mao.x >= r.left && mao.x <= r.right && mao.y >= r.top && mao.y <= r.bottom; }) ?? null;
      setArrasto(antes => antes?.alvo === mao.alvo && antes.id === id ? antes : { id, alvos: mao.alvos, alvo: mao.alvo });
    };
    // Perto do alto ou do pé, a tela rola sozinha
    let quadro = 0;
    const rolar = () => {
      const { top, bottom } = tela.getBoundingClientRect(), antes = tela.scrollTop;
      const passo = mao.y < top + 72 ? -12 : mao.y > bottom - 72 ? 12 : 0;
      if (passo) tela.scrollTop = entre(antes + passo, 0, inicio.fim);
      if (tela.scrollTop !== antes) mexer();
      quadro = requestAnimationFrame(rolar);
    };
    const andar = ev => {
      if (ev.pointerId !== e.pointerId) return;
      mao.x = ev.clientX; mao.y = ev.clientY;
      if (!mao.andou) {
        if (Math.hypot(mao.x - inicio.x, mao.y - inicio.y) < 6) return;
        mao.andou = true;
        quadro = requestAnimationFrame(rolar);
      }
      mexer();
    };
    const soltar = ev => { if (ev.pointerId === e.pointerId) largar(ev.type === 'pointerup'); };
    const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); largar(false); } };
    const sair = ev => { if (ev.target === window) largar(false); }; // a janela, e não o botão que tinha o foco
    const ouvintes = [['pointermove', andar], ['pointerup', soltar], ['pointercancel', soltar], ['keydown', tecla], ['blur', sair]];
    ouvintes.forEach(([nome, fn]) => window.addEventListener(nome, fn, true));
    mao.soltarOuvintes = () => { cancelAnimationFrame(quadro); ouvintes.forEach(([nome, fn]) => window.removeEventListener(nome, fn, true)); };
    maoRef.current = mao;
    try { cartao(id).setPointerCapture(e.pointerId); } catch {}
  };

  React.useEffect(() => () => { maoRef.current?.soltarOuvintes(); maoRef.current = null; }, []);
  return { arrasto, pegar, cancelar: () => largar(false) };
}

// Um cartão do painel que pode mudar de lugar. Fora de "Organizar" as duas caixas não existem para o desenho nem para o mouse
// (`display: contents`): o cartão é o de sempre. No modo, o conteúdo não responde e uma barra sobre o título traz a alça e os
// botões. `barra`: a altura dela, que cobre o título e o subtítulo inteiros. `saidas`: para que lados ele pode ir. O mouse arrasta de qualquer ponto; dedo e caneta, só da alça, para a tela rolar.
const LADOS = [['cima', 'para cima', 'ArrowUp'], ['baixo', 'para baixo', 'ArrowDown'], ['esq', 'para a esquerda', 'ArrowLeft'], ['dir', 'para a direita', 'ArrowRight']];
function CartaoMovel({ id, nome, barra, organizando, flex, saidas, onMover, onPegar, arrasto, children }) {
  const naMao = arrasto?.id === id, serve = !!arrasto?.alvos.includes(id), alvo = arrasto?.alvo === id;
  const botao = { width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return (
    <div data-cartao={id} onPointerDown={organizando ? e => { if (e.pointerType === 'mouse' && !e.target.closest('[data-lado]')) onPegar(id, e); } : undefined}
      onAnimationEnd={e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('assenta'); }}
      style={organizando ? { position: 'relative', zIndex: naMao ? 2 : 'auto', minWidth: 0, display: 'flex', flexDirection: 'column', flex, cursor: naMao ? 'grabbing' : 'grab', userSelect: 'none', WebkitUserSelect: 'none' } : { display: 'contents' }}>
      <div inert={organizando ? '' : undefined} style={{ display: 'contents' }}>{children}</div>
      {organizando && (
        <>
          {/* De onde ele saiu: fica parado enquanto o cartão anda */}
          {naMao && <div data-de-onde-saiu style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: T.rM, pointerEvents: 'none', border: `2px dashed ${T.marcaMedia}`, transform: 'translate(calc(-1 * var(--x, 0px)), calc(-1 * var(--y, 0px)))' }} />}
          {(serve || naMao) && <div style={{ position: 'absolute', inset: 0, borderRadius: T.rM, pointerEvents: 'none', border: `2px ${alvo || naMao ? 'solid' : 'dashed'} ${T.marca}`, background: alvo ? comAlfa(T.marca, '25') : 'none' }} />}
          <div role="group" aria-label={nome} style={{ position: 'absolute', top: 8, left: 8, right: 8, height: barra, padding: '0 4px', borderRadius: T.rP, background: T.marcaClara, display: 'flex', alignItems: 'center' }}>
            <button data-alca aria-label={`Mover ${nome}: arraste ou use as setas do teclado`} style={{ ...botao, cursor: 'inherit', touchAction: 'none' }}
              onPointerDown={e => { if (e.pointerType !== 'mouse') onPegar(id, e); }}
              onKeyDown={e => { const lado = LADOS.find(l => l[2] === e.key)?.[0]; if (!lado) return; e.preventDefault(); if (saidas.includes(lado)) onMover(id, lado); }}>
              <Icone nome="alca" tamanho={20} />
            </button>
            <span aria-hidden="true" style={{ flex: 1, minWidth: 0, padding: '0 4px', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.25, color: T.tinta }}>{nome}</span>
            {LADOS.filter(([lado]) => saidas.includes(lado)).map(([lado, texto]) => (
              <button key={lado} data-lado={lado} aria-label={`Mover ${nome} ${texto}`} onClick={() => onMover(id, lado)} style={botao}><Icone nome={lado} tamanho={20} /></button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// A chave de ligar e desligar, sem o botão em volta
function DesenhoDaChave({ ligada }) {
  return (
    <span aria-hidden="true" style={{ display: 'block', position: 'relative', width: 52, height: 28, flexShrink: 0, borderRadius: T.rPilula, background: ligada ? T.green : T.textTer, transition: 'background 0.2s' }}>
      <span style={{
        position: 'absolute', top: 3, left: 3, width: 22, height: 22, borderRadius: '50%', background: '#FFFFFF',
        transform: ligada ? 'translateX(24px)' : 'none', transition: 'transform 0.2s cubic-bezier(.2,.8,.3,1)',
      }} />
    </span>
  );
}

// "Movimento", em Conta e ajustes: ligado de início e guardado neste aparelho, não na conta. Desligado, o brilho, os anéis e
// os desenhos que flutuam ficam parados (estilos.css). Aparelho que não guarda: vale até fechar o app.
const SK_MOVIMENTO = 'hd_movimento';
let movimentoEscolhido = null; // o que foi escolhido desde que o app abriu
function movimentoLigado() { return movimentoEscolhido ?? lerPreferencia(SK_MOVIMENTO) !== 'nao'; }
function aplicarMovimento(ligado) { document.documentElement.dataset.movimento = ligado ? 'sim' : 'nao'; }
function mudarMovimento(ligado) {
  movimentoEscolhido = ligado;
  aplicarMovimento(ligado);
  try { localStorage.setItem(SK_MOVIMENTO, ligado ? 'sim' : 'nao'); } catch {}
}
// fim da chave "Movimento"

// De que ciclo são os números da tela: no computador, ao lado do título; no celular (`emLinha`), na segunda linha da faixa
function PilulasDoCiclo({ state, stats, emLinha = false }) {
  const inicio = inicioDoCiclo(state.dataInicio);
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + state.diasDoMes - 1);
  const pilula = { flexShrink: 0, padding: '4px 12px', borderRadius: T.rPilula, background: comAlfa(T.tinta, '42'), color: '#FFFFFF', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px' };
  if (emLinha) return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 12px' }}>
      <span style={{ fontSize: T.fTexto, fontWeight: 700 }}>{state.dataInicio && !isNaN(inicio) && <>{diaCurto(inicio)} a {diaCurto(fim)}</>}</span>
      <span style={pilula}>{textoDoDiaDoCiclo(stats, state.diasDoMes)}</span>
    </div>
  );
  return (
    <>
      {state.dataInicio && !isNaN(inicio) && <span style={pilula}>Ciclo de {diaCurto(inicio)} a {diaCurto(fim)}</span>}
      <span style={pilula}>{textoDoDiaDoCiclo(stats, state.diasDoMes)}</span>
    </>
  );
}

// Etiqueta de estado: `cor` é o preenchimento do estado (T.green, T.yellow, T.red ou T.noPlano).
function PilulaDeEstado({ cor, children }) {
  const fundo = { [T.green]: T.greenLight, [T.yellow]: T.yellowLight, [T.red]: T.redLight }[cor] || T.marcaClara;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0, padding: '4px 12px', borderRadius: T.rPilula,
      background: fundo, border: `1px solid ${comAlfa(cor, '38')}`, color: textoCor(cor),
      fontSize: T.fPeq, fontWeight: 800, lineHeight: 1.25, whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
      {children}
    </span>
  );
}

// ─── Telas inteiras no gradiente (fechamento, boas-vindas) ────────────────────
const VIDRO_ESCURO = { borderRadius: T.rM, background: comAlfa(T.tinta, '42'), border: `1px solid ${comAlfa('#FFFFFF', '3D')}`, color: '#FFFFFF' };

// Branco: o gradiente do botão sumiria sobre o da tela.
function BotaoSobreGradiente({ onClick, children }) {
  return (
    <button onClick={onClick} style={{
      width: '100%', minHeight: 60, flexShrink: 0, padding: '8px 20px', borderRadius: T.rPilula, cursor: 'pointer', fontFamily: T.font, lineHeight: 1.25,
      border: 'none', background: '#FFFFFF', color: T.marcaTexto, boxShadow: T.sombraAlta, fontSize: T.fForte, fontWeight: 800,
    }}>{children}</button>
  );
}

// Nome de um campo, escrito em cima dele
const ROTULO_DE_CAMPO = { display: 'block', marginBottom: 8, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.25, color: T.textSec };

// O valor num campo de texto de verdade, para teclado físico: os dígitos entram pelos centavos, como no teclado desenhado
function CampoDeValor({ value, onChange, onConfirmar }) {
  const [raw, setRaw] = React.useState(value ? String(Math.round(value * 100)) : '');
  const [noLimite, setNoLimite] = React.useState(false);
  const inputRef = React.useRef(null);
  const limiteTimer = React.useRef(null);
  React.useEffect(() => () => clearTimeout(limiteTimer.current), []);

  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => { onChangeRef.current = onChange; });
  // useLayoutEffect: a tela recebe o valor antes da próxima tecla (um Enter logo depois do dígito)
  React.useLayoutEffect(() => { onChangeRef.current(Number(raw || 0) / 100); }, [raw]);

  function aplicar({ raw: novo, limite }) {
    clearTimeout(limiteTimer.current);
    setNoLimite(limite);
    if (limite) {
      haptic('error');
      limiteTimer.current = setTimeout(() => setNoLimite(false), 1600);
    }
    setRaw(novo);
  }

  // O cursor fica sempre no fim: um dígito no meio do número daria outro valor. Um trecho selecionado continua valendo.
  function manterNoFim({ target }) {
    const fim = target.value.length;
    if (target.selectionStart === target.selectionEnd && target.selectionStart !== fim) target.setSelectionRange(fim, fim);
  }

  return (
    <div className="campo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
      position: 'relative', height: 88, padding: '0 24px', display: 'flex', alignItems: 'center', gap: 8, background: T.card, cursor: 'text',
      border: `2px solid ${T.marca}`, borderRadius: T.rM, boxShadow: `0 0 0 4px ${T.marcaClara}`, outlineOffset: -2,
    }}>
      {noLimite && <TremorDaMoldura raio={T.rM} />}
      <span aria-hidden="true" style={{ fontSize: T.fTitulo, fontWeight: 700, color: T.textSec }}>R$</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <input
          ref={inputRef}
          className="campo-interno"
          data-foco-inicial
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          aria-label="Valor"
          placeholder="0,00"
          value={raw ? (Number(raw) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}
          onChange={({ nativeEvent, target }) => aplicar(entrouDeUmaVez(nativeEvent) ? valorColado(nativeEvent.data ?? target.value, raw) : valorDigitado(target.value, raw))}
          onPaste={e => { e.preventDefault(); aplicar(valorColado(e.clipboardData.getData('text'), raw)); }}
          onSelect={manterNoFim}
          onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); onConfirmar(); } }}
          style={{
            display: 'block', width: '100%', height: 72, padding: 0, border: 'none', background: 'none', color: T.text,
            fontSize: T.fNumero, fontWeight: 800, letterSpacing: -2, fontFamily: T.font,
          }}
        />
      </div>
      {noLimite && (
        <span role="status" style={{ flexShrink: 0, fontSize: T.fPeq, fontWeight: 600, color: T.yellowText }}>O valor máximo é R$ 99.999,99</span>
      )}
    </div>
  );
}

// ─── Planejar ─────────────────────────────────────────────────────────────────
// Um valor em reais, opcional, lido como o "Valor do ciclo": "150" são R$ 150,00. Enter passa para o campo seguinte.
function CampoDoPlanejado({ nome, valor, onMudar, focoInicial }) {
  const [focado, setFocado] = React.useState(false);
  const [texto, setTexto] = React.useState(null); // o que a pessoa digitou; antes disso, o campo acompanha `valor`, que pode chegar de outro aparelho
  const inputRef = React.useRef(null);
  const entrouRef = React.useRef(false);
  const intocado = focado && texto === null;
  React.useEffect(() => { if (intocado) inputRef.current.select(); }, [intocado, valor]); // digitar põe outro no lugar
  return (
    <div className="campo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
      width: 124, height: 48, flexShrink: 0, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 4, cursor: 'text',
      border: valor > 0 ? `1px solid ${T.marcaMedia}` : T.border, borderRadius: T.rP, background: T.card, outlineOffset: -1,
    }}>
      <span aria-hidden="true" style={{ flexShrink: 0, fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}>R$</span>
      <input
        ref={inputRef}
        className="campo-interno"
        data-campo-do-planejado
        data-foco-inicial={focoInicial || undefined}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        aria-label={`Planejado para ${nome}, em reais`}
        placeholder="0,00"
        value={texto ?? (!(valor > 0) ? '' : focado ? valor.toFixed(2).replace('.', ',') : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }))}
        onChange={e => {
          if (!entrouDeUmaVez(e.nativeEvent)) {
            const digitado = planejadoDigitado(e.target.value);
            if (!digitado) return;
            setTexto(digitado.texto);
            onMudar(digitado.valor);
            return;
          }
          const lido = valorDeTexto(e.target.value); // colado ou ditado: sem um valor certo, fica como estava
          if (!lido || lido > LIMITE_DO_PLANEJADO) return;
          setTexto(lido.toFixed(2).replace('.', ','));
          onMudar(lido);
        }}
        onMouseDown={() => { entrouRef.current = !focado; }}
        onFocus={() => setFocado(true)}
        onClick={e => { if (entrouRef.current && e.target.selectionStart === e.target.selectionEnd) e.target.select(); entrouRef.current = false; }}
        onBlur={() => { setFocado(false); setTexto(null); }}
        onKeyDown={e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const campos = [...e.target.closest('dialog').querySelectorAll('[data-campo-do-planejado]')];
          (campos[campos.indexOf(e.target) + 1] ?? { focus: () => e.target.blur() }).focus();
        }}
        style={{ flex: 1, minWidth: 0, height: 44, padding: 0, border: 'none', background: 'none', color: T.text, textAlign: 'right', fontSize: T.fForte, fontWeight: 700, fontFamily: T.font }}
      />
    </div>
  );
}

// Quanto planejar para cada categoria, e de que grupo ela é. Tudo opcional, e nada aqui muda o "Disponível hoje".
// `onSalvar(inicial, plano)` devolve `false` se o aparelho não gravou: a janela fica, com o aviso dentro dela.
function JanelaPlanejar({ state, voltarRef, onSalvar, onFechar }) {
  const { formato, largura, baixo } = useLayout();
  const computador = formato !== 'celular';
  const duas = largura >= 900;
  // Só o que a pessoa mexeu fica aqui: o resto acompanha o estado, que pode chegar de outro aparelho com a janela aberta
  const [mexido, setMexido] = React.useState({});
  const inicial = planoDoEstado(state);
  const plano = Object.fromEntries(Object.entries(inicial).map(([id, c]) => [id, { ...c, ...mexido[id] }]));
  const [perguntando, setPerguntando] = React.useState(false);
  const mudou = mudancasDoPlano(inicial, plano).length > 0;
  const mudar = (id, campo) => setMexido(m => ({ ...m, [id]: { ...m[id], ...campo } }));
  useSegurarSaida(mudou);

  function fechar() {
    if (!mudou) onFechar();
    else setPerguntando(true);
  }
  React.useLayoutEffect(() => { // o voltar do navegador (no App) usa sempre o `fechar` da última renderização
    voltarRef.current = fechar;
    return () => { voltarRef.current = null; };
  });
  function salvar() {
    setPerguntando(false);
    if (mudou) onSalvar(inicial, plano);
    else onFechar();
  }

  const total = totalDoPlano(plano);
  const passou = total - state.valorMensal;
  const resumo = (
    <div style={{ flexShrink: 0, margin: baixo ? '4px 0 8px' : `${perguntando ? 8 : 0}px ${computador ? 24 : 20}px 8px`, padding: '12px 16px', borderRadius: T.rM, background: T.marcaClara, color: T.tinta }}>
      <div aria-live="polite" aria-atomic="true" style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4 }}>
        Planejado: <strong style={{ fontSize: T.fTitulo, fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(total)}</strong> <span style={{ whiteSpace: 'nowrap' }}>de {fmt(state.valorMensal)} do ciclo</span>
        {passou > 0.004 && <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 700, textWrap: 'balance' }}>{fmt(passou)} acima do valor do ciclo. Dá para salvar assim.</span>}
      </div>
      <div aria-hidden="true" style={{ display: 'flex', height: 8, marginTop: 8, borderRadius: T.rPilula, background: T.card, overflow: 'hidden' }}>
        <div style={{ width: `${(passou > 0 ? state.valorMensal / total : total / state.valorMensal) * 100}%`, background: T.marca }} />
        {passou > 0 && <div style={{ flex: 1, background: T.acento }} />}
      </div>
    </div>
  );
  const pergunta = perguntando && (
    <PerguntaDeSaida role="alert" texto="Descartar as alterações?" emJanela={computador}>
      <button type="button" autoFocus onClick={() => setPerguntando(false)} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={onFechar} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );

  return (
    <Janela titulo="Planejar o ciclo" onFechar={fechar} largura={duas ? 880 : 560} abaixo={<>{pergunta}{!baixo && resumo}</>} rodape={computador ? (
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        <button onClick={fechar} style={{ height: 52, padding: '0 24px', border: 'none', borderRadius: T.rPilula, background: 'none', color: T.marcaTexto, fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer' }}>Cancelar</button>
        <div style={{ width: 200 }}><BotaoDeJanela fundo={T.marcaTexto} onClick={salvar}>Salvar planejado</BotaoDeJanela></div>
      </div>
    ) : <BotaoDeJanela fundo={T.marcaTexto} onClick={salvar}>Salvar planejado</BotaoDeJanela>}>
      {baixo && resumo}
      <p style={{ margin: '4px 0 8px', fontSize: T.fPeq, lineHeight: 1.5, color: T.textSec }}>Preencha só o que quiser acompanhar. Vale para este ciclo e os próximos.</p>
      {/* Em duas colunas, a ordem de leitura desce a primeira e depois a segunda */}
      <div style={{ display: 'grid', columnGap: 40, ...(duas ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoFlow: 'column', gridTemplateRows: `repeat(${Math.ceil(CATS.length / 2)}, auto)` } : { gridTemplateColumns: 'minmax(0, 1fr)' }) }}>
        {CATS.map((c, i) => (
          <div key={c.id} role="group" aria-label={c.label} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 68, padding: '8px 0', borderTop: i % (duas ? Math.ceil(CATS.length / 2) : CATS.length) ? T.border : 'none' }}>
            <span aria-hidden="true" style={{ width: 40, height: 40, flexShrink: 0, borderRadius: T.rP, background: comAlfa(c.cor, '28'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTitulo }}>{c.emoji}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.25, color: T.text }}>{c.label}</div>
              {c.grupo ? (
                <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', color: T.marcaTexto }}>
                  <select value={plano[c.id].grupo} onChange={e => { haptic('light'); mudar(c.id, { grupo: e.target.value }); }} aria-label={`Grupo de ${c.label}`} style={{
                    height: T.toque, margin: '-8px 0', padding: '0 20px 0 0', border: 'none', borderRadius: T.rP, background: 'none', appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer',
                    color: T.marcaTexto, fontSize: T.fPeq, fontWeight: 600, fontFamily: T.font,
                  }}>
                    {GRUPOS.map(g => <option key={g.id} value={g.id}>{g.emoji} {g.label}</option>)}
                  </select>
                  <span style={{ position: 'absolute', right: 0, display: 'flex', pointerEvents: 'none' }}><Icone nome="baixo" tamanho={14} /></span>
                </span>
              ) : <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>Sem grupo</div>}
            </div>
            <CampoDoPlanejado nome={c.label} valor={plano[c.id].valor} onMudar={valor => mudar(c.id, { valor })} focoInicial={computador && i === 0} />
          </div>
        ))}
      </div>
    </Janela>
  );
}

// ─── Teclado numérico reutilizável ────────────────────────────────────────────
// `raw` é o valor em centavos, como texto; `limite` avisa que não cabe mais dígito
function aplicarTecla(raw, tecla) {
  if (tecla === '⌫') return { raw: raw.slice(0, -1), limite: false };
  if (tecla === 'C') return { raw: '', limite: false };
  if (!/^[0-9]$/.test(tecla)) return { raw, limite: false };
  if (raw.length >= 7) return { raw, limite: true };
  return { raw: raw + tecla, limite: false };
}

// Onde está o foco: num campo de digitar, numa escolha já marcada (`data-escolha`: o Enter confirma o
// lançamento em vez de acioná-la de novo; numa ainda não marcada, ele a marca), em algo que o Enter aciona ou em nada
function focoDoElemento(el) {
  if (!el) return 'livre';
  const semTexto = ['button', 'submit', 'reset', 'checkbox', 'radio', 'file'];
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return 'campo';
  if (el.tagName === 'INPUT' && !semTexto.includes(el.type)) return 'campo';
  if (el.dataset && 'escolha' in el.dataset) return el.getAttribute?.('aria-pressed') === 'false' ? 'botao' : 'escolha';
  return el.tabIndex >= 0 ? 'botao' : 'livre';
}

// O que uma tecla do teclado físico faz no valor; null = a tecla não é nossa
function teclaDoValor({ key, ctrlKey, metaKey, altKey, repeat }, foco) {
  if (ctrlKey || metaKey || altKey) return null;
  if (key === 'Escape') return 'voltar';
  if (foco === 'campo') return null;
  if (key === 'Backspace') return '⌫';
  if (key === 'Enter') return (foco === 'livre' || foco === 'escolha') && !repeat ? 'confirmar' : null;
  return /^[0-9]$/.test(key) ? key : null;
}

function MoneyInput({ value, onChange, onConfirmar, onVoltar }) {
  const { largura } = useLayout();
  const [raw, setRaw] = React.useState(value ? String(Math.round(value * 100)) : '');

  const [noLimite, setNoLimite] = React.useState(false); // feedback ao passar de R$ 99.999,99
  const limiteTimer = React.useRef(null);
  React.useEffect(() => () => clearTimeout(limiteTimer.current), []);

  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => { onChangeRef.current = onChange; });

  // useLayoutEffect: a tela recebe o valor antes da próxima tecla (um Enter logo depois do dígito)
  React.useLayoutEffect(() => {
    onChangeRef.current(parseInt(raw || '0', 10) / 100);
  }, [raw]);

  function pressKey(k) {
    if (aplicarTecla(raw, k).limite) {
      haptic('error');
      setNoLimite(true);
      clearTimeout(limiteTimer.current);
      limiteTimer.current = setTimeout(() => setNoLimite(false), 1600);
      return;
    }
    haptic('light');
    setRaw(r => aplicarTecla(r, k).raw); // o limite vale mesmo com toques muito rápidos
  }

  // Teclado físico: um único ouvinte, que usa sempre as funções do desenho atual da tela
  const tecladoRef = React.useRef(null);
  tecladoRef.current = { pressKey, onConfirmar, onVoltar };
  React.useEffect(() => {
    const aoPressionar = e => {
      if (document.querySelector('[aria-modal="true"]')) return;
      const tecla = teclaDoValor(e, focoDoElemento(document.activeElement));
      if (!tecla) return;
      const teclado = tecladoRef.current;
      const acao = tecla === 'confirmar' ? teclado.onConfirmar
        : tecla === 'voltar' ? teclado.onVoltar
        : () => teclado.pressKey(tecla);
      if (!acao) return;
      e.preventDefault();
      acao();
    };
    window.addEventListener('keydown', aoPressionar);
    return () => window.removeEventListener('keydown', aoPressionar);
  }, []);

  const cents = parseInt(raw || '0', 10);
  const display = (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const pad = ['1','2','3','4','5','6','7','8','9', raw.length > 0 ? 'C' : '','0','⌫'];

  return (
    <div role="group" aria-label="Valor">
      <div style={{ textAlign: 'center', padding: '12px 24px 8px' }}>
        <div aria-live="polite" style={{
          position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, height: 52, whiteSpace: 'nowrap',
          fontSize: tamanhoDoNumero(display, T.fNumero, Math.min(largura, 560) - 40), fontWeight: 800,
          color: cents > 0 ? T.text : T.textTer, letterSpacing: -2, lineHeight: 1,
        }}>
          {noLimite && <TremorDaMoldura />}
          {display}
          <span className="cursor-do-valor" style={{ width: 3, height: '1.1em', flexShrink: 0, borderRadius: T.rPilula, background: T.marca }} />
        </div>
        {noLimite && (
          <div role="status" style={{ fontSize: T.fPeq, fontWeight: 600, color: T.yellowText, marginTop: 4 }}>
            O valor máximo é R$ 99.999,99
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, padding: '0 16px' }}>
        {pad.map((k, i) => (
          <button key={i} onClick={() => k && pressKey(k)} disabled={!k} aria-hidden={!k || undefined}
            aria-label={k === '⌫' ? 'Apagar último dígito' : k === 'C' ? 'Limpar valor' : undefined} style={{
            height: 52, borderRadius: T.rP, border: k ? T.border : 'none',
            background: k === '⌫' ? T.bgAlt : k ? T.card : 'none', color: k === '⌫' ? T.textSec : T.text,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: T.fTela, fontWeight: 700, lineHeight: 1, fontFamily: T.font, cursor: k ? 'pointer' : 'default',
          }}>{k === '⌫' ? <Icone nome="apagar" /> : k}</button>
        ))}
      </div>
    </div>
  );
}

// ─── NativeDatePicker — seletor de data com input nativo ─────────────────────
// `emLinha`: a data numa linha só, da altura dos outros campos (na janela de lançamento)
// `curto`: só o dia ("Hoje"), sem rótulo em cima, ao lado de outro campo (no lançamento do celular)
// `erro`: { id, texto } escrito sob o campo e ligado ao botão dele (`botaoRef`)
function NativeDatePicker({ label, value, onChange, minValue, maxValue, emLinha = false, curto = false, erro = null, botaoRef }) {
  const inputRef = React.useRef(null);
  const [isFocused, setIsFocused] = React.useState(false);

  function openPicker() {
    if (!inputRef.current) return;
    try {
      if (typeof inputRef.current.showPicker === 'function') {
        inputRef.current.showPicker();
      } else {
        inputRef.current.click();
      }
    } catch { inputRef.current.focus(); }
  }

  const d = value ? new Date(value + 'T12:00:00') : null;
  const monthShort = d ? d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase() : '---';
  const dayNum = d ? String(d.getDate()).padStart(2, '0') : '--';
  const weekday = d
    ? (() => { const w = d.toLocaleDateString('pt-BR', { weekday: 'long' }); return w.charAt(0).toUpperCase() + w.slice(1); })()
    : 'Selecione uma data';
  const fullDate = d
    ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
    : 'Toque para selecionar';
  const perto = value ? fmtDateLabel(value + 'T12:00:00') : '';
  const dia = ['Hoje', 'Ontem'].includes(perto) ? perto : weekday.slice(0, 3);
  const emUmaLinha = d ? `${dia}, ${d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}` : weekday;

  const emUmaPalavra = !d || dia === perto ? dia : `${dia}, ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
  const escrito = curto ? emUmaPalavra : emLinha ? emUmaLinha : `${weekday}, ${fullDate}`; // o nome começa pelo que se vê

  return (
    <div style={{ position: 'relative' }}>{/* o campo invisível rola junto com o que está à vista */}
      {!curto && <div style={ROTULO_DE_CAMPO}>{label}</div>}
      <div ref={botaoRef} role="button" tabIndex={0} aria-label={`${escrito}. ${label}${curto ? `: ${fullDate}` : ''}`} aria-describedby={erro?.id} onClick={openPicker} onKeyDown={aoTeclar(openPicker)} style={{
        minHeight: 52, padding: '8px 12px', borderRadius: T.rP, background: T.card, border: T.border,
        display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
        boxShadow: isFocused ? `0 0 0 3px ${T.marca}` : 'none', // o foco está no campo invisível
        ...(curto && { gap: 8, justifyContent: 'center', ...(perto !== 'Hoje' && { background: T.marcaClara, borderColor: T.marcaMedia }) }), // outro dia se destaca
      }}>
        {curto ? <>
          <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="agenda" tamanho={20} /></span>
          <span style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, whiteSpace: 'nowrap', color: T.marcaTexto }}>
            {emUmaPalavra}
          </span>
        </> : emLinha ? <>
          <span style={{ display: 'flex', flexShrink: 0, color: T.textSec }}><Icone nome="agenda" tamanho={20} /></span>
          <span style={{ flex: 1, minWidth: 0, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4, color: T.text }}>{emUmaLinha}</span>
          <span style={{ display: 'flex', flexShrink: 0, color: T.textTer }}><Icone nome="baixo" tamanho={20} /></span>
        </> : <>
          <div style={{
            width: 48, height: 48, borderRadius: T.rP, flexShrink: 0, background: T.marcaClara, color: T.marcaTexto,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontWeight: 800, lineHeight: 1,
          }}>
            <div style={{ fontSize: T.fPeq }}>{monthShort}</div>
            <div style={{ fontSize: T.fTitulo }}>{dayNum}</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
            <div style={{ fontSize: T.fTexto, fontWeight: 800, color: T.text }}>{weekday}</div>
            <div style={{ fontSize: T.fPeq, color: T.textSec }}>{fullDate}</div>
          </div>
          <span style={{ display: 'flex', flexShrink: 0, color: T.textTer }}><Icone nome="dir" tamanho={20} /></span>
        </>}
      </div>
      <input
        ref={inputRef}
        type="date"
        value={value}
        min={minValue}
        max={maxValue}
        onChange={e => { if (e.target.value) { haptic('light'); onChange(e.target.value); } }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1, overflow: 'hidden', pointerEvents: 'none' }}
      />
      {erro && <div id={erro.id} style={{ marginTop: 8, fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.redText }}>{erro.texto}</div>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 1 — Configuração
// ═══════════════════════════════════════════════════════════════
// `anterior`: o último ciclo encerrado, de onde saem a duração e o início sugeridos; undefined no primeiro ciclo.
// `sugerido`: o valor que já vem no campo, ou o que só é oferecido (ver valorSugerido).
// `emJanela`: "Editar ciclo" fora do celular, em duas colunas numa Janela. O App decide.
function TelaConfig({ emJanela = false, voltarRef, onIniciar, saldoAnterior = 0, onCancelar = null, initialConfig = null, anterior, sugerido = { valor: 0, oferta: 0 } }) {
  const hoje = fmtDateKey(hojeDoApp());
  const [sugestao] = React.useState(() => periodoSugerido(anterior, hoje));
  const inicial = initialConfig
    ? { valor: initialConfig.valorMensal || 0, inicio: fmtDateKey(janelaDoCiclo(initialConfig).inicioDate), dias: Math.max(1, initialConfig.diasDoMes || 1) }
    : { valor: sugerido.valor, inicio: sugestao.inicio, dias: sugestao.dias };
  const initValor = inicial.valor;

  const [valor, setValor]         = React.useState(initValor);
  const [inputText, setInputText] = React.useState(initValor > 0 ? initValor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  const [isFocused, setIsFocused] = React.useState(false);
  const [dataInicio, setDataInicio] = React.useState(inicial.inicio);
  const [dataFim, setDataFim]       = React.useState(() => somarDias(inicial.inicio, inicial.dias - 1));
  // Um período sugerido que é igual a um atalho nasce com ele marcado
  const atalhoIgual = (inicio, dias) => (!initialConfig && inicio === hoje && { 30: 'd30', 15: 'd15', 7: 'd7' }[dias]) || null;
  const [selectedChip, setSelectedChip] = React.useState(() => atalhoIgual(inicial.inicio, inicial.dias));
  const [faltouValor, setFaltouValor] = React.useState(false); // tocou no botão com o campo vazio
  const [conferirFim, setConferirFim] = React.useState(false); // tocou no botão com o fim antes do início
  const inputRef = React.useRef(null);
  const fimRef = React.useRef(null);
  const tituloRef = React.useRef(null);

  const { formato, largura, baixo } = useLayout();
  const duas = !emJanela && !initialConfig && emDuasPartes(largura); // à esquerda o que se preenche; à direita o resultado, sempre à vista
  React.useEffect(() => {
    if (emJanela) return; // a Janela dá o foco
    if (formato === 'celular' && initValor > 0) { tituloRef.current.focus(); return; } // já preenchido: o teclado cobriria o período
    const t = setTimeout(() => inputRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, []);

  const dInicio = new Date(dataInicio + 'T00:00:00');
  const dFim    = new Date(dataFim    + 'T00:00:00');
  const dias = Math.max(1, Math.round((dFim - dInicio) / 86400000) + 1);

  const temSaldoAnterior = saldoAnterior !== 0;
  const totalEfetivo = valor + saldoAnterior;
  const valorDiario  = dias > 0 ? totalEfetivo / dias : 0;
  const podeIniciar  = podeIniciarCiclo(valor, saldoAnterior, dias) && dFim >= dInicio;
  const dividaMaiorQueValor = valor > 0 && totalEfetivo <= 0;

  function handleFocus() {
    setIsFocused(true);
    setInputText(valor > 0 ? valor.toFixed(2).replace('.', ',') : '');
  }
  // Ao entrar, o valor que já está no campo fica selecionado: digitar põe outro no lugar. No clique, o cursor só assenta
  // depois de soltar o botão.
  const entrouRef = React.useRef(false);
  React.useEffect(() => { if (isFocused) inputRef.current.select(); }, [isFocused]);
  function handleBlur() {
    setIsFocused(false);
    setValor(parseValorBR(inputRef.current?.value));
  }
  function handleChange(e) {
    if (entrouDeUmaVez(e.nativeEvent)) return porDeUmaVez(e.target.value);
    const text = e.target.value.replace(/[^0-9,.]/g, '');
    setInputText(text);
    setValor(parseValorBR(text));
  }

  function porDeUmaVez(texto) { // sem um valor certo, o campo fica como estava
    const lido = valorDeTexto(texto);
    if (!lido) return;
    setValor(lido);
    setInputText(lido.toFixed(2).replace('.', ','));
  }

  const displayValue = isFocused
    ? inputText
    : (valor > 0 ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

  const porDia = fmt(valor > 0 ? valorDiario : 0);
  const noPlural = contar(dias, 'dia', 'dias');
  const atalhos = initialConfig
    ? [['mes', 'Até fim do mês'], ['d30', '30 dias'], ['proximoMes', 'Até fim do próx. mês'], ['d15', 'Quinzenal · 15 dias'], ['d7', 'Semanal · 7 dias']]
    : [['mes', 'Até fim do mês'], ['d30', 'Próx. 30 dias'], ['proximoMes', 'Próx. mês'], ['d15', 'Quinzenal · 15 dias'], ['d7', 'Semanal · 7 dias']];
  const ficamFora = initialConfig ? quantosFicamFora(initialConfig, dataInicio) : 0;
  const semValor = faltouValor && valor === 0;
  const fimAntesDoInicio = dataFim < dataInicio;
  const jaTerminou = Boolean(initialConfig) && !fimAntesDoInicio && dataFim < hoje;

  function usarOferta() {
    haptic('light');
    setValor(sugerido.oferta);
    setInputText(sugerido.oferta.toFixed(2).replace('.', ',')); // o campo pode estar com o foco
  }

  function mudarInicio(inicio) { // com a mesma duração
    haptic('light');
    setDataInicio(inicio);
    setDataFim(somarDias(inicio, dias - 1));
    setSelectedChip(atalhoIgual(inicio, dias));
  }
  // Se falta algo no valor, o toque leva até ele, com o motivo escrito ao lado
  function confirmar() {
    if (podeIniciar) return onIniciar({ valorMensal: totalEfetivo, diasDoMes: dias, dataInicio });
    if (valor > 0 && !dividaMaiorQueValor) {
      setConferirFim(true);
      fimRef.current.focus({ preventScroll: true });
      fimRef.current.scrollIntoView({ block: 'center' });
      return;
    }
    setFaltouValor(true);
    inputRef.current.focus({ preventScroll: true });
    inputRef.current.scrollIntoView({ block: 'center' });
  }

  // Só "Editar ciclo" pergunta antes de sair: num ciclo novo, voltar devolve o anterior
  const [confirmSaida, setConfirmSaida] = React.useState(false);
  const campos = (valor, inicio, fim) => ({ valor, descricao: '', categoria: '', data: `${inicio} ${fim}` });
  const comoAbriu = React.useRef(campos(inicial.valor, dataInicio, dataFim));
  const saida = perguntando => initialConfig ? saidaDoFormulario({ editando: true, inicial: comoAbriu.current, atual: campos(valor, dataInicio, dataFim), perguntando }) : 'sair';
  function handleBack() {
    const destino = saida(confirmSaida);
    if (destino === 'perguntar') setConfirmSaida(true);
    else if (destino === 'sair') onCancelar();
  }
  React.useLayoutEffect(() => {
    voltarRef.current = initialConfig ? handleBack : null;
    return () => { voltarRef.current = null; };
  });
  useSegurarSaida(confirmSaida || saida(false) === 'perguntar');
  const pergunta = confirmSaida && (
    <PerguntaDeSaida role="alert" texto="Descartar as alterações?" emJanela={emJanela}>
      <button type="button" onClick={() => { setConfirmSaida(false); if (emJanela) inputRef.current.focus(); }} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={onCancelar} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );

  const cartao = emJanela ? {} : { background: T.card, border: T.border, borderRadius: T.rM, boxShadow: T.sombra, padding: 20, marginBottom: duas ? 0 : 16 };
  const tituloDeCartao = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.3, letterSpacing: -0.4, color: T.text };
  const cabecaDeCartao = { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 };
  const iconeDeCartao = { width: 44, height: 44, borderRadius: T.rP, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: T.marcaClara, color: T.marcaTexto };
  const aviso = { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: T.rP, fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4 };
  const parcela = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.3, textAlign: 'center', color: T.textSec };
  const sinalDaConta = { fontSize: T.fTitulo, lineHeight: 1, color: T.textSec };

  const estiloDoBotao = {
    border: 'none', borderRadius: T.rPilula, cursor: 'pointer',
    background: podeIniciar ? T.gradBotao : T.bgAlt, color: podeIniciar ? '#FFFFFF' : T.textTer, boxShadow: podeIniciar ? T.sombraBotao : 'none',
    fontSize: T.fForte, fontWeight: 800, fontFamily: T.font,
  };

  const cartaoDoValor = (
  <div style={cartao}>
    <div style={cabecaDeCartao}>
      <span style={iconeDeCartao}><Icone nome="carteira" /></span>
      <div>
        <h2 style={tituloDeCartao}>Valor do ciclo</h2>
        <div style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.4 }}>Valor disponível para gastos variáveis.</div>
      </div>
    </div>
    <div className="campo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
      height: 68, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 8, background: T.card, cursor: 'text',
      border: `2px solid ${T.marca}`, borderRadius: T.rM, boxShadow: `0 0 0 4px ${T.marcaClara}`, outlineOffset: -2,
    }}>
      <span aria-hidden="true" style={{ flexShrink: 0, fontSize: T.fTitulo, fontWeight: 700, color: T.textSec }}>R$</span>
      <input
        ref={inputRef}
        className="campo-interno"
        type="text"
        inputMode="decimal"
        data-foco-inicial
        aria-label="Valor do ciclo"
        aria-invalid={semValor || undefined}
        aria-describedby={semValor ? 'falta-o-valor' : dividaMaiorQueValor ? 'divida-maior' : undefined}
        autoComplete="off"
        value={displayValue}
        onChange={handleChange}
        onMouseDown={() => { entrouRef.current = !isFocused; }}
        onFocus={handleFocus}
        onClick={e => { if (entrouRef.current && e.target.selectionStart === e.target.selectionEnd) e.target.select(); entrouRef.current = false; }}
        onBlur={handleBlur}
        onKeyDown={e => { if (e.key === 'Enter') inputRef.current?.blur(); }}
        placeholder="0,00"
        style={{
          flex: 1, minWidth: 0, height: 60, padding: 0, border: 'none', background: 'none', color: T.text,
          fontSize: T.fTela, fontWeight: 800, letterSpacing: -0.8, fontFamily: T.font,
        }}
      />
    </div>
    {duas && !anterior && !temSaldoAnterior && (
      <p style={{ marginTop: 12, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec, textWrap: 'balance' }}>
        <strong style={{ fontWeight: 700, color: T.marcaTexto }}>Como chegar nesse valor:</strong> Entradas do ciclo − Investimentos − Contas fixas = Valor do ciclo
      </p>
    )}
    {/* Só o total do ciclo anterior fica guardado: quando pode haver saldo levado nele, quem decide é a pessoa.
        Fica acima da dica, que aparece ao tirar o foco do campo e moveria o botão no meio do toque. */}
    {!initialConfig && sugerido.oferta > 0 && (
      <button aria-pressed={valor === sugerido.oferta} onClick={usarOferta} style={{
        width: '100%', minHeight: T.toque, marginTop: 12, padding: '8px 16px', borderRadius: T.rP, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4,
        background: valor === sugerido.oferta ? T.marcaClara : T.card, border: `1px solid ${valor === sugerido.oferta ? T.marca : T.marcaMedia}`, color: T.marcaTexto,
      }}>Usar {fmt(sugerido.oferta)} do ciclo anterior (pode incluir saldo levado)</button>
    )}
    {semValor ? (
      <div id="falta-o-valor" style={{ marginTop: 12, textAlign: 'center', fontSize: T.fTexto, fontWeight: 700, color: T.redText }}>
        Digite o valor do ciclo
      </div>
    ) : !isFocused && valor === 0 && (
      <div style={{ marginTop: 12, textAlign: 'center', fontSize: T.fPeq, color: T.textTer }}>
        Toque no campo para digitar o valor
      </div>
    )}
  </div>
  );

  // Dívida anterior maior que o valor: o ciclo ficaria com cota negativa
  const avisoDaDivida = dividaMaiorQueValor && (
    <div id="divida-maior" className="pop-in" role="alert" style={{ ...aviso, marginBottom: duas ? 0 : 16, background: T.redLight, color: T.redText, border: `1px solid ${comAlfa(T.red, '33')}` }}>
      <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" /></span>
      <span>
        O débito anterior ({fmt(Math.abs(saldoAnterior))}) é maior que o valor do ciclo.
        Informe um valor acima de {fmt(Math.abs(saldoAnterior))} para ter cota diária.
      </span>
    </div>
  );

  // Aparece quando o valor é preenchido; em duas partes o lugar dela já está lá
  const semCota = valor === 0 && { visibility: 'hidden' };
  const previa = (valor > 0 || duas) && !dividaMaiorQueValor && (
    <div className="pop-in" style={{
      position: 'relative', marginBottom: duas ? 0 : 16, padding: duas ? '24px 20px' : '16px 20px', textAlign: 'center', borderRadius: duas ? T.rM : T.rG,
      background: T.marcaClara, border: `1px solid ${T.marcaMedia}`, color: T.textSec,
    }}>
      {/* Sem valor não há cota: as linhas guardam o lugar delas, e nada se move quando ele chega */}
      {valor === 0 && <span style={{ position: 'absolute', inset: 0, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fForte, fontWeight: 600, lineHeight: 1.4 }}>A sua cota diária aparece aqui</span>}
      <div style={{ fontSize: T.fTexto, fontWeight: 600, ...semCota }}>Você tem por dia</div>
      <div style={{ ...semCota, ...(duas && { height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center' }), fontSize: tamanhoDoNumero(porDia, T.fNumero, emJanela ? 280 : duas ? 300 : Math.min(largura, 560) - 80), fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.15, whiteSpace: 'nowrap', color: T.marcaTexto }}>{porDia}</div>
      <div style={{ fontSize: T.fPeq, ...semCota }}>por dia durante {noPlural}</div>
      {temSaldoAnterior && (
        <div style={{ ...semCota, marginTop: 8, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4 }}>
          {[fmt(valor), `${saldoAnterior > 0 ? '+' : '−'} ${fmt(Math.abs(saldoAnterior))}`, `= ${fmt(totalEfetivo)}`].map((parte, i) => (
            <React.Fragment key={i}>{i > 0 && ' '}<span style={{ whiteSpace: 'nowrap', ...(i === 2 && { fontWeight: 800, color: T.marcaTexto }) }}>{parte}</span></React.Fragment>
          ))}
        </div>
      )}
    </div>
  );

  const avisoDeCurto = dias < 3 && !fimAntesDoInicio && (
    <div style={{ ...aviso, marginTop: duas ? 0 : 12, background: T.yellowLight, color: T.yellowText }}>
      <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
      <span>Ciclo muito curto ({noPlural}). Verifique as datas.</span>
    </div>
  );

  const cartaoDoPeriodo = (
  <div style={cartao}>
    <div style={cabecaDeCartao}>
      <span style={iconeDeCartao}><Icone nome="agenda" /></span>
      <div>
        <h2 style={tituloDeCartao}>Período do ciclo</h2>
        <div style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.4 }}>Ex: do dia que você recebe até o próximo.</div>
      </div>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: duas ? '1fr 1fr 1fr' : '1fr 1fr', gap: 8, marginBottom: 16 }}>
      {atalhos.map(([id, nome]) => {
        const marcado = selectedChip === id;
        return (
          <button key={id} aria-pressed={marcado} onClick={() => { const { inicio, fim } = periodoDoAtalho(id, hoje, initialConfig && dataInicio); setDataInicio(inicio); setDataFim(fim); haptic('light'); setSelectedChip(id); }} style={{
            minHeight: T.toque, padding: '0 8px', borderRadius: T.rPilula, border: marcado ? `2px solid ${T.marca}` : T.border,
            background: marcado ? T.marcaClara : T.card, color: marcado ? T.marcaTexto : T.tinta,
            fontSize: T.fPeq, fontWeight: marcado ? 800 : 700, fontFamily: T.font, cursor: 'pointer',
          }}>{nome}</button>
        );
      })}
    </div>

    {/* Dias entre o ciclo anterior e hoje: entram por padrão, e um toque os tira ou devolve */}
    {!initialConfig && sugestao.incluir > 0 && [sugestao.inicio, hoje].includes(dataInicio) && (
      <div style={{ ...aviso, flexWrap: 'wrap', justifyContent: 'space-between', gap: '0 12px', padding: '4px 16px', marginBottom: 16, background: T.marcaClara, color: T.tinta }}>
        <span style={{ padding: '8px 0' }}>{dataInicio === hoje ? textoDosDiasFora(sugestao.incluir) : `Para incluir os últimos ${sugestao.incluir} dias`}</span>
        <button onClick={() => mudarInicio(dataInicio === hoje ? sugestao.inicio : hoje)} style={{
          minHeight: T.toque, padding: 0, border: 'none', background: 'none', color: T.marcaTexto, cursor: 'pointer',
          fontSize: T.fTexto, fontWeight: 800, fontFamily: T.font, textDecoration: 'underline',
        }}>{dataInicio === hoje ? 'Incluir' : 'Começar hoje'}</button>
      </div>
    )}

    <div style={duas ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 } : { display: 'flex', flexDirection: 'column', gap: 16 }}>
      <NativeDatePicker
        label="Início do ciclo"
        value={dataInicio}
        onChange={v => { setDataInicio(v); setSelectedChip(null); if (v >= dataFim) { const d = new Date(v + 'T12:00:00'); d.setDate(d.getDate() + 29); setDataFim(fmtDateKey(d.toISOString())); } }}
      />
      <NativeDatePicker
        label="Fim do ciclo"
        value={dataFim}
        minValue={dataInicio}
        botaoRef={fimRef}
        erro={conferirFim && fimAntesDoInicio ? { id: 'fim-antes', texto: 'O fim do ciclo está antes do início' } : null}
        onChange={v => { setDataFim(v); setSelectedChip(null); }}
      />
    </div>
    {!duas && avisoDeCurto}
  </div>
  );

  const avisosDoPe = (
    <div aria-live="polite">
      {ficamFora > 0 && (
        <div style={{ ...aviso, marginBottom: 8, background: T.yellowLight, color: T.yellowText }}>
          <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
          <span>{contar(ficamFora, 'lançamento fica', 'lançamentos ficam')} fora do ciclo. Nada é apagado.</span>
        </div>
      )}
      {jaTerminou && (
        <div style={{ ...aviso, marginBottom: 8, background: T.yellowLight, color: T.yellowText }}>
          <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
          <span>Este período já terminou. O ciclo vai aparecer como encerrado.</span>
        </div>
      )}
    </div>
  );

  const avisoDoSaldo = temSaldoAnterior && (
    <div className="pop-in" style={{ ...aviso, marginBottom: duas ? 0 : 16, background: saldoAnterior > 0 ? T.greenLight : T.redLight, color: saldoAnterior > 0 ? T.greenText : T.redText }}>
      <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome={saldoAnterior > 0 ? 'carteira' : 'info'} /></span>
      <div>
        <div style={{ fontSize: T.fPeq, fontWeight: 600 }}>{saldoAnterior > 0 ? 'Saldo anterior' : 'Débito anterior'}</div>
        <div>{saldoAnterior > 0 ? '+' : ''}{fmt(saldoAnterior)} será {saldoAnterior > 0 ? 'somado' : 'descontado'}</div>
      </div>
    </div>
  );

  if (emJanela) return (
    <Janela titulo="Editar ciclo" onFechar={handleBack} largura={800} abaixo={pergunta} rodape={<>
      {avisosDoPe}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        <button onClick={handleBack} style={{
          height: 52, padding: '0 24px', border: 'none', borderRadius: T.rPilula, background: 'none', color: T.marcaTexto,
          fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
        }}>Cancelar</button>
        <button onClick={confirmar} style={{ ...estiloDoBotao, height: 52, padding: '0 24px' }}>Salvar alterações</button>
      </div>
    </>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, padding: '8px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{cartaoDoValor}{avisoDaDivida}{previa}</div>
        {cartaoDoPeriodo}
      </div>
    </Janela>
  );

  const porExtenso = dia => new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (duas) return (
    <div className="screen-enter" style={{ minHeight: '100%', display: 'grid', gridTemplateColumns: 'minmax(0, 11fr) minmax(0, 9fr)', fontFamily: T.font }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '20px 32px', background: T.bg }}>
        <div style={{ width: '100%', maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {onCancelar && (
              <button onClick={handleBack} aria-label="Voltar" style={{ ...iconeDeCartao, padding: 0, border: 'none', cursor: 'pointer' }}><Icone nome="esq" /></button>
            )}
            <div>
              <h1 ref={tituloRef} tabIndex={-1} style={{ fontSize: T.fTela, fontWeight: 800, color: T.text, letterSpacing: -0.6, lineHeight: 1.25 }}>Defina o valor do ciclo</h1>
              <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.4 }}>O valor planejado dividido pelos dias do ciclo vira a sua cota diária.</p>
            </div>
          </div>
          {cartaoDoValor}
          {cartaoDoPeriodo}
        </div>
      </div>

      {/* O gradiente é o da casca do App, como nas telas cheias. O cartão fica parado se a esquerda rolar */}
      <div>
        <div style={{ ...(!baixo && { position: 'sticky', top: 0 }), minHeight: 'min(100%, 100dvh)', padding: '20px 32px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ width: '100%', maxWidth: 480, margin: '0 auto', padding: 24, borderRadius: T.rG, background: T.card, boxShadow: T.sombraAlta, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {avisoDoSaldo}
            {avisoDaDivida}
            {!fimAntesDoInicio && previa}
            <div>
              {/* A região já existe antes do aviso: o leitor de tela o anuncia uma vez, quando ele aparece */}
              <div role="status">
                {fimAntesDoInicio && ( // sem período não há cota para mostrar
                  <div style={{ ...aviso, background: T.yellowLight, color: T.yellowText }}>
                    <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
                    <span>O fim do ciclo está antes do início</span>
                  </div>
                )}
              </div>
              {!fimAntesDoInicio && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>
                  <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="agenda" tamanho={20} /></span>
                  <span style={{ textWrap: 'balance' }}>{porExtenso(dataInicio)} a {porExtenso(dataFim)}</span>
                </div>
              )}
            </div>
            {avisoDeCurto}
            <button onClick={confirmar} style={{ ...estiloDoBotao, width: '100%', minHeight: 60, padding: '8px 20px' }}>Iniciar ciclo</button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ background: T.bg, minHeight: '100%', display: 'flex', flexDirection: 'column', fontFamily: T.font }} className="screen-enter tela-do-ciclo">

      {/* Na coluna central do computador, uma barra branca seria um recorte solto no meio da tela */}
      <header style={{
        position: 'sticky', top: -1, zIndex: 10, height: 57, flexShrink: 0, padding: '1px 8px 0', display: 'flex', alignItems: 'center',
        ...(largura <= 560 ? { background: T.card, borderBottom: T.border } : { background: T.bg }),
      }}>
        {onCancelar && (
          <button onClick={handleBack} aria-label="Voltar" style={{
            width: T.toque, height: T.toque, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.marcaTexto,
          }}>
            <Icone nome="esq" />
          </button>
        )}
      </header>
      {pergunta && <div style={{ position: 'sticky', top: 56, zIndex: 10 }}>{pergunta}</div>}

      <div style={{ flex: 1, padding: '20px 20px 8px' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <h1 ref={tituloRef} tabIndex={-1} style={{ fontSize: T.fTela, fontWeight: 800, color: T.text, letterSpacing: -0.6, lineHeight: 1.25 }}>
            {initialConfig ? 'Editar ciclo' : 'Defina o valor do ciclo'}
          </h1>
          <p style={{ maxWidth: 340, margin: '4px auto 0', fontSize: T.fTexto, color: T.textSec, lineHeight: 1.45 }}>
            O valor planejado dividido pelos dias do ciclo vira a sua cota diária.
          </p>
        </div>

        {avisoDoSaldo}

        {/* Card educativo — só para quem nunca teve ciclo */}
        {!anterior && !temSaldoAnterior && !initialConfig && (
          <div style={{ marginBottom: 16, padding: 16, borderRadius: T.rM, background: T.marcaClara, border: `1px solid ${T.marcaMedia}` }}>
            <div style={{ marginBottom: 12, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto }}>Como chegar nesse valor</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-evenly', flexWrap: 'wrap', gap: '8px 4px' }}>
              <div style={parcela}><span style={{ fontSize: T.fTela, lineHeight: 1.25 }}>💼</span><span>Entradas<br />do ciclo</span></div>
              <span style={sinalDaConta}>−</span>
              <div style={parcela}><span style={{ fontSize: T.fTela, lineHeight: 1.25 }}>📈</span><span>Investimentos</span></div>
              <span style={sinalDaConta}>−</span>
              <div style={parcela}><span style={{ fontSize: T.fTela, lineHeight: 1.25 }}>🏠</span><span>Contas<br />fixas</span></div>
              {/* juntos: em tela estreita, o resultado desce com o sinal dele */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={sinalDaConta}>=</span>
                <div style={{ ...parcela, color: T.marcaTexto, fontWeight: 800 }}><span style={{ fontSize: T.fTela, lineHeight: 1.25 }}>✅</span><span>Valor<br />do ciclo</span></div>
              </div>
            </div>
          </div>
        )}

        {cartaoDoValor}
        {avisoDaDivida}
        {previa}
        {cartaoDoPeriodo}
      </div>

      {/* Preso ao pé da tela, como o "Confirmar" do lançamento; em tela baixa vem no fim do conteúdo */}
      <div className="pe" style={{ padding: '8px 20px calc(16px + env(safe-area-inset-bottom))', ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1, background: T.bg }) }}>
        {!baixo && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1, background: T.sep }} />}
        {avisosDoPe}
        <button onClick={confirmar} style={{ ...estiloDoBotao, width: '100%', minHeight: 60, padding: '8px 20px' }}>{initialConfig ? 'Salvar alterações' : 'Iniciar ciclo'}</button>
      </div>
    </div>
  );
}

// ─── SpendingGauge — régua de ritmo do plano ─────────────────────────────────
// `largo`: as duas médias ao lado da régua. Só aparece quando já há previsão (`temPrevisao`).
function SpendingGauge({ stats, largo = false }) {
  const rhythm = getPlanRhythmStatus(stats);

  function mapClamped(value, inMin, inMax, outMin, outMax) {
    const clamped = Math.max(inMin, Math.min(inMax, value));
    return outMin + (clamped - inMin) / (inMax - inMin) * (outMax - outMin);
  }

  const r = rhythm.ratioRitmo;
  let pos;
  if (r <= 0.80) {
    pos = mapClamped(r, 0, 0.80, 5, 25);
  } else if (r <= 1.00) {
    pos = mapClamped(r, 0.80, 1.00, 25, 50);
  } else if (r <= 1.15) {
    pos = mapClamped(r, 1.00, 1.15, 50, 75);
  } else {
    pos = mapClamped(r, 1.15, 2, 75, 95);
  }

  const SEGS = [
    { label: 'Ritmo leve', color: T.green },
    { label: 'No ritmo',   color: T.noPlano },
    { label: 'Atenção',    color: T.yellow },
    { label: 'Ritmo alto', color: T.red },
  ];
  const si = r <= 0.80 ? 0 : r <= 1.00 ? 1 : r <= 1.15 ? 2 : 3;
  const { color } = SEGS[si];

  const titulo = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text };
  const media = (rotulo, valor, cor, alinhar) => (
    <div style={{ textAlign: alinhar, whiteSpace: 'nowrap', ...(alinhar === 'right' && { marginLeft: 'auto' }) }}>
      <div style={{ fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>{rotulo}</div>
      <div style={{ fontSize: T.fForte, fontWeight: 800, lineHeight: 1.4, color: cor }}>{fmt(valor)}/dia</div>
    </div>
  );

  return (
    <Card style={{ padding: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        {stats.cicloEncerrado ? <h2 style={titulo}>Como foi meu ritmo?</h2> : <h2 style={titulo}>Como está meu ritmo?</h2>}
        <PilulaDeEstado cor={color}>{SEGS[si].label}</PilulaDeEstado>
      </div>
      <div style={{ marginTop: 12, ...(largo && { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(max-content, 40%)', gap: 32, alignItems: 'center' }) }}>
        <div>
          {/* A régua, com o marcador em cima; os nomes das zonas ficam embaixo */}
          <div aria-hidden="true" style={{ position: 'relative', paddingTop: 16 }}>
            {/* o marcador fica na ponta direita de uma faixa do tamanho da régua, e é ela que desliza */}
            <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none', transform: `translateX(${pos - 100}%)`, transition: 'transform 0.5s cubic-bezier(.2,.8,.3,1)' }}>
              <div style={{ width: 0, height: 0, marginLeft: 'auto', marginRight: -8, borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: `10px solid ${color}` }} />
            </div>
            <div style={{ display: 'flex', gap: 3, height: 16, borderRadius: T.rPilula, overflow: 'hidden' }}>
              {SEGS.map((seg, i) => <div key={seg.label} style={{ flex: 1, background: i === si ? seg.color : comAlfa(seg.color, '55') }} />)}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginTop: 8 }}>
            {SEGS.map((seg, i) => (
              <span key={seg.label} style={{ margin: '0 -4px', textAlign: 'center', whiteSpace: 'nowrap', fontSize: T.fPeq, lineHeight: 1.25, fontWeight: i === si ? 700 : 500, color: i === si ? textoCor(seg.color) : T.textSec }}>{seg.label}</span>
            ))}
          </div>
        </div>
        <div style={{
          display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 24px',
          ...(largo ? { paddingLeft: 32, borderLeft: T.border } : { marginTop: 16, paddingTop: 16, borderTop: T.border }),
        }}>
          {media('Planejado', stats.valorDiarioBase, T.text, 'left')}
          {media('Sua média', stats.mediaGastoPorDia, textoCor(color), 'right')}
        </div>
      </div>
      <div style={{ marginTop: 16, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.5, color: T.text }}>{rhythm.frase}</div>
    </Card>
  );
}

// Link no alto de um cartão ("Ver análise"): 44 de altura sem empurrar o título.
const LINK_DE_CARTAO = {
  minHeight: T.toque, minWidth: T.toque, margin: '-12px 0', padding: 0, flexShrink: 0, border: 'none', background: 'none', cursor: 'pointer',
  fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto, textAlign: 'right',
};

// ─── WeeklyMiniChart — gráfico da semana atual (Seg–Dom) ─────────────────────
// `cresce`: ocupa a altura que sobra na coluna, com o gráfico embaixo.
function WeeklyMiniChart({ state, valorDiarioBase, onAnalise, onVerDia, altura: minima = 108, cresce = false }) {
  const [ref, largura] = useLarguraNaTela(316);
  const dias = semanaDoCiclo(state);
  const gastos = dias.map(d => d.gasto);
  const passa = v => passouDaCota(v, valorDiarioBase);
  // Em volta das barras: os nomes dos dias e, às vezes, os valores em cima delas
  const noAlto = valoresAcimaDaBarra(gastos, valorDiarioBase, largura / 7);
  const emVolta = 23 + (noAlto.some(Boolean) ? 20 : 0);
  const livre = useAlturaLivre(cresce, minima + emVolta);
  const ALTURA = livre.altura - emVolta;
  const { linha, alturas } = escalaDaSemana(gastos, valorDiarioBase, ALTURA);
  const alturaDe = i => gastos[i] > 0 ? Math.max(alturas[i], 4) : 0; // dia sem gasto não desenha barra
  const rotuloCota = `Cota ${fmt(valorDiarioBase).replace(/,00$/, '')}`;
  // O rótulo da cota fica à direita; se ali uma barra passa da linha, vai para a esquerda
  const colunas = rotuloCota.length > 12 ? 3 : 2;
  const cotaAEsquerda = gastos.slice(-colunas).some(passa) && !gastos.slice(0, colunas).some(passa);

  // Só os dias do ciclo que já chegaram têm valor para mostrar
  const visiveis = dias.map((d, i) => d.situacao === 'passou' || d.situacao === 'hoje' ? i : -1).filter(i => i >= 0);
  const primeiro = visiveis[0], ultimo = visiveis[visiveis.length - 1];
  // O alvo é o gráfico inteiro (sete barras lado a lado não teriam 44 de largura): vale a coluna do ponto
  const areaRef = React.useRef(null);
  const { dia: escolhido, como, escolher, descer, mover, cancelar, sair, clicar } = useDiaEscolhido(areaRef, e => {
    const { left, width } = areaRef.current.getBoundingClientRect();
    const i = Math.min(6, Math.max(0, Math.floor((e.clientX - left) / width * 7)));
    return visiveis.includes(i) ? i : null;
  });
  const dia = visiveis.includes(escolhido) ? escolhido : null;
  const falado = dia ?? ultimo;
  const resumoDo = i => resumoDoDia(state, dias[i], valorDiarioBase);
  const resumo = dia !== null ? resumoDo(dia) : null;
  const nomeDoDia = i => dias[i].data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const porExtenso = i => `${nomeDoDia(i)}: ${textoDoResumo(resumoDo(i))}`;
  const abrir = i => { const r = i !== null && onVerDia && resumoDo(i); if (r?.ultimo) onVerDia(r.ultimo); };
  const vazia = !gastos.some(v => v > 0);
  const legenda = [
    ...(dias.some(d => d.situacao === 'hoje') ? [['Hoje', { background: T.marca }]] : []),
    ...(dias.some(d => d.situacao === 'passou') ? [['Dias anteriores', { background: T.marcaMedia }]] : []),
    ...(gastos.some(passa) ? [['Acima da cota', { background: T.acento }]] : []),
    ...(dias.some(d => d.situacao === 'falta') ? [['Dias que faltam', { borderTop: `2px dotted ${T.textTer}` }]] : []),
  ];

  return (
    <Card style={{ padding: 20, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Esta semana</h2>
        {onAnalise && <button onClick={onAnalise} style={LINK_DE_CARTAO}>Ver análise</button>}
      </div>
      <div style={{ fontSize: T.fPeq, fontWeight: 500, color: T.textSec, marginTop: 4 }}>De segunda a domingo</div>
      <div ref={ref} style={{ marginTop: 16, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
        <div ref={livre.ref} style={livre.estilo}>
          {vazia ? (
            <div style={{ height: ALTURA, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
              <span style={{ fontSize: T.fTexto, color: T.textTer, fontWeight: 500 }}>{visiveis.length ? 'Seus gastos da semana aparecem aqui' : 'Esta semana não faz parte do ciclo'}</span>
            </div>
          ) : (
            <div ref={areaRef} style={{ position: 'relative', cursor: resumo?.ultimo && onVerDia ? 'pointer' : 'default', touchAction: 'pan-y pinch-zoom', ...(noAlto.some(Boolean) && { paddingTop: 20 }) }}
              onPointerDown={descer} onPointerMove={mover} onPointerCancel={cancelar} onPointerLeave={sair} onClick={e => abrir(clicar(e))}>
              <div role="img" aria-label={`Gastos desta semana, de segunda a domingo. ${rotuloCota} por dia. ${visiveis.map(i => `${nomeDoDia(i)}: ${fmt(gastos[i])}${passa(gastos[i]) ? ', acima da cota' : ''}`).join('; ')}.`}>
                <div style={{ position: 'relative', height: ALTURA, display: 'flex', alignItems: 'flex-end' }}>
                  {valorDiarioBase > 0 && (
                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: linha, borderTop: `1px dashed ${T.textTer}`, pointerEvents: 'none', zIndex: 1 }}>
                      <span data-rotulo style={{
                        position: 'absolute', bottom: 2, ...(cotaAEsquerda ? { left: 0 } : { right: 0 }), padding: '0 4px', borderRadius: T.rP,
                        background: T.card, color: T.textSec, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.25, whiteSpace: 'nowrap',
                      }}>{rotuloCota}</span>
                    </div>
                  )}
                  {dias.map((d, i) => {
                    const h = alturaDe(i);
                    return (
                      <div key={i} style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}>
                        {dia === i && <ColunaEscolhida />}
                        {noAlto[i] && <span style={{ position: 'absolute', bottom: h + 2, fontSize: T.fPeq, fontWeight: 700, lineHeight: '16px', whiteSpace: 'nowrap', color: T.text }}>{noAlto[i]}</span>}
                        {h > 0 && (
                          <div style={{ width: 'calc(100% - 8px)' }}>
                            <BarraDoDia h={h} altura={ALTURA} linha={linha} cor={d.situacao === 'hoje' ? T.marca : T.marcaMedia} passou={passa(gastos[i])} escolhida={dia === i} />
                          </div>
                        )}
                        {/* O chão: cheio nos dias que já contam, pontilhado nos que faltam, nenhum fora do ciclo */}
                        {d.situacao !== 'fora' && <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', borderTop: d.situacao === 'falta' ? `2px dotted ${T.textTer}` : `1px solid ${T.textTer}` }} />}
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', paddingTop: 8 }}>
                  {dias.map((d, i) => {
                    const nome = d.data.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3);
                    const hoje = d.situacao === 'hoje';
                    return <span key={i} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: T.fPeq, lineHeight: 1.25, fontWeight: hoje ? 800 : 600, color: hoje ? T.marcaTexto : T.textTer }}>{nome.charAt(0).toUpperCase() + nome.slice(1)}</span>;
                  })}
                </div>
              </div>
              {/* Teclado e leitor de tela: uma parada do Tab, e as setas trocam o dia, como em "Gasto por dia" */}
              <input type="range" className="dias-do-grafico" min={primeiro + 1} max={ultimo + 1} value={falado + 1} aria-label="Ver o gasto de cada dia da semana" aria-valuetext={porExtenso(falado)}
                onChange={e => escolher(Number(e.target.value) - 1, 'teclado')} onFocus={() => escolher(falado, 'teclado')} onBlur={() => escolher(null)}
                onKeyDown={e => { if (e.key === 'Enter') abrir(falado); else if (/^(Arrow|Home|End|Page)/.test(e.key)) escolher(falado, 'teclado'); }}
                style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '100%', margin: 0, pointerEvents: 'none' }} />
              {resumo && <BalaoDoDia areaRef={areaRef} centro={(dia + 0.5) / 7 * largura} coluna={largura / 7} resumo={resumo} dica={onVerDia && DICA_DO_BALAO[como]} />}
            </div>
          )}
        </div>
        {!vazia && <LegendaDoGrafico itens={legenda} emLinha={largura > 440} />}
      </div>
    </Card>
  );
}

// O que o gráfico não diz por escrito. `itens`: [nome, desenho]; com `background` é uma bolinha, sem ele uma linha.
function LegendaDoGrafico({ itens, emLinha = false }) {
  return (
    <div style={{ marginTop: 16, ...(emLinha ? { display: 'flex', flexWrap: 'wrap', gap: '8px 16px' } : { display: 'grid', gridTemplateColumns: 'auto auto', justifyContent: 'start', gap: '8px 24px' }) }}>
      {itens.map(([rotulo, desenho]) => (
        <div key={rotulo} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>
          <span aria-hidden="true" style={{ flexShrink: 0, ...(desenho.background ? { width: 10, height: 10, borderRadius: '50%' } : { width: 16 }), ...desenho }} />
          {rotulo}
        </div>
      ))}
    </div>
  );
}

// O que o fechamento diz do resultado: `titulo`, `verbo` e `nota` vão com o número, e `destino`, com o botão.
// `antesDoFim`: o ciclo ainda está aberto, então nada é dado como terminado. `semGasto`: não há o que elogiar.
function textosDoFechamento(resultado, antesDoFim = false, semGasto = false) {
  const titulo = antesDoFim ? 'Se você encerrar hoje' : semGasto ? 'Nenhum gasto registrado' : resultado < 0 ? 'Você saiu do plano' : 'Você ficou dentro do plano';
  if (resultado === 0) return { titulo, verbo: '', nota: 'Sem sobra e sem falta', destino: 'O próximo ciclo começa do zero.' };
  return { titulo, verbo: verboDoResultado(resultado, antesDoFim), destino: resultado > 0
    ? `Você escolhe se soma ${fmt(resultado)} ao próximo ciclo ou começa do zero.`
    : `Você escolhe se desconta ${fmt(-resultado)} do próximo ciclo ou começa do zero.` };
}

// Uma linha discreta no pé de um cartão do fechamento
function DetalheDoFechamento({ nome, children }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px', padding: '8px 0', borderTop: T.border, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>
      <span style={{ fontWeight: 500 }}>{nome}</span>
      <span style={{ minWidth: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  );
}

// Para onde foi: a parte de cada grupo e as maiores categorias, com os mesmos totais da Análise
function CartaoDosGrupos({ state, conta, compra }) {
  const doCiclo = lancamentosDoCiclo(state);
  const categorias = gastosPorCategoria(doCiclo);
  const totalCat = categorias.reduce((soma, c) => soma + c.total, 0);
  const maiores = categoriasDoFechamento(categorias);
  const grupos = gastosPorGrupo(doCiclo, state).filter(g => g.total > 0);
  const partes = porcentagensDosGrupos(grupos.map(g => g.total));
  const dasCategorias = porcentagensDoFechamento(maiores, grupos);
  const fundo = id => ({ essencial: { background: T.marca }, desejos: { background: T.marcaMedia } }[id] ?? { background: T.card, border: `2px solid ${T.marca}` }); // "Outros" vazado, como na Análise
  return (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column' }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>{conclusaoDosGrupos(grupos) ?? 'Para onde foi'}</h2>
      <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>{fmt(conta.gasto)} no total, {conta.pct}% do que você tinha</div>
      {grupos.length > 1 && (
        <>
          <div aria-hidden="true" style={{ display: 'flex', flexShrink: 0, gap: 2, height: 16, marginTop: 16, borderRadius: T.rPilula, overflow: 'hidden' }}>
            {grupos.map((g, i) => <div key={g.id} style={{ width: `${g.total / totalCat * 100}%`, minWidth: 4, borderRadius: i === grupos.length - 1 ? `0 ${T.rPilula}px ${T.rPilula}px 0` : 0, ...fundo(g.id) }} />)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 8, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>
            {grupos.map((g, i) => (
              <span key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', ...fundo(g.id) }} />
                <span>{g.label} <strong style={{ fontWeight: 800, color: T.text }}>{partes[i]}</strong></span>
              </span>
            ))}
          </div>
        </>
      )}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', margin: '8px 0' }}>
        {maiores.map((c, i) => (
          <div key={c.id} style={{ flex: '1 0 auto', maxHeight: 72, padding: '8px 0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8, fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>
              <span style={{ fontWeight: 600 }}><span aria-hidden="true">{c.emoji} </span>{c.label}</span>
              <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap', fontWeight: 700 }}>{fmt(c.total)} <span style={{ display: 'inline-block', minWidth: 32, textAlign: 'right', fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}>{dasCategorias[i]}</span></span>
            </div>
            <div style={{ height: 8, marginTop: 4, borderRadius: T.rPilula, overflow: 'hidden' }}><div style={{ ...parteDaBarra(c.total / totalCat), background: T.marca }} /></div>
          </div>
        ))}
      </div>
      {compra && <DetalheDoFechamento nome="Maior compra">{compra.descricao || getCat(compra.categoria).label}, {fmt(compra.valor)}</DetalheDoFechamento>}
    </Card>
  );
}

// Gasto contra o planejado das categorias mais usadas; `categorias` vem de `planejadoDoFechamento`
function CartaoDoPlanejado({ categorias, encerrado, style }) {
  const visiveis = categorias.slice(0, 5), resto = categorias.slice(5);
  return (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column', ...style }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>{conclusaoDoPlanejado(categorias, encerrado)}</h2>
      <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>Só as categorias em que você planejou um valor</div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginTop: 8 }}>
        {visiveis.map(({ id, emoji, label, total, conta }) => (
          <div key={id} style={{ flex: '1 0 auto', maxHeight: 88, padding: '8px 0', display: 'flex', flexDirection: 'column', justifyContent: 'center', fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 }}>
              <span style={{ fontWeight: 600 }}><span aria-hidden="true">{emoji} </span>{label}</span>
              <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap', fontWeight: 700 }}>{fmt(total)}<span style={{ fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}> de {fmt(conta.planejado)}</span></span>
            </div>
            <div style={{ position: 'relative', marginTop: 4 }}>
              <div style={{ display: 'flex', height: 8, borderRadius: T.rPilula, overflow: 'hidden', background: T.trilhoDaBarra }}>
                {conta.acima > 0 ? <><div style={{ width: `${100 / conta.uso}%`, background: T.marca }} /><div style={{ flex: 1, background: T.card }}><div style={{ height: '100%', background: comAlfa(T.acento, '80') }} /></div></>
                  : total > 0 && <div style={{ width: '100%', flexShrink: 0, ...parteDaBarra(conta.uso), background: T.marca }} />}
              </div>
              <span style={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${100 / Math.max(1, conta.uso)}% - 2px)`, width: 3, borderRadius: T.rPilula, background: T.tinta }} />
            </div>
            <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: conta.acima > 0 ? 700 : 500, color: conta.acima > 0 ? T.text : T.textSec }}>{textoDoPlanejado(conta, encerrado)}</div>
          </div>
        ))}
      </div>
      {resto.length > 0 && <div style={{ marginTop: 8, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>e mais {contar(resto.length, 'categoria', 'categorias')}{resto.every(c => !c.conta.acima) && ' dentro do planejado'}</div>}
    </Card>
  );
}

// A única ação da tela, sempre à vista, com o que ela faz com a sobra ou a falta
// `emCartao`: sem nada para rolar, a ação fica num cartão logo abaixo da mensagem.
function PeDoFechamento({ destino, encerrado, emLinha, emCartao = false, onNovoMes }) {
  return (
    <div className="pe" style={{
      position: 'sticky', bottom: 0, zIndex: 2, marginTop: 'auto', background: T.card, borderTop: T.border, display: 'flex', flexDirection: emLinha ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: emLinha ? 24 : 8,
      padding: '12px calc(16px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left))',
      ...(emCartao && { position: 'static', marginTop: 0, padding: 24, border: T.border, borderRadius: T.rG, boxShadow: T.sombra }),
    }}>
      <p style={{ maxWidth: 560, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.text, textAlign: emLinha ? 'right' : 'center', textWrap: 'balance' }}>{destino}{!encerrado && ' O ciclo continua aberto até você confirmar.'}</p>
      <button onClick={onNovoMes} style={{
        width: emLinha ? 320 : '100%', height: 56, flexShrink: 0, border: 'none', borderRadius: T.rPilula, cursor: 'pointer', background: T.gradBotao, boxShadow: T.sombraBotao,
        color: '#FFFFFF', fontFamily: T.font, fontSize: T.fTitulo, fontWeight: 800,
      }}>Iniciar próximo ciclo</button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA — Fechamento de ciclo
// ═══════════════════════════════════════════════════════════════
// Uma mensagem só, na faixa: quanto sobrou ou faltou. Embaixo, até três cartões, cada um com uma conclusão no título.
// Com o ciclo ainda aberto é uma prévia: voltar não muda nada, e quem encerra é a janela que o botão abre.
function TelaFechamentoCiclo({ state, onNovoMes, onHistorico, onVerDia, onVoltar }) {
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular', largo = formato === 'largo';
  const hojeKey = fmtDateKey(hojeDoApp());
  const stats = React.useMemo(() => calcStats(state), [state, hojeKey]);
  const economizado = stats.saldoTotalRestante;
  const encerrado = stats.cicloEncerrado;
  const semGasto = stats.totalGastos === 0;
  const positivo = economizado > 0 && !semGasto;
  const antesDoFim = !encerrado; // no último dia o ciclo ainda está aberto
  const { texto: duracao } = duracaoDoCiclo(stats);
  const faltam = notaDosDiasQueFaltam(stats);
  const { titulo, verbo, nota, destino } = textosDoFechamento(economizado, antesDoFim, semGasto);
  const conta = contaDoFechamento(state, stats);
  const parcelas = [`${fmt(conta.planejado)} planejado`, ...(conta.entradas > 0 ? [`+ ${fmt(conta.entradas)} de entradas`] : []), `− ${fmt(conta.gasto)} de gastos`];
  const valor = fmt(Math.abs(economizado));
  const trofeu = positivo && !antesDoFim; // só o ciclo completo e positivo comemora com movimento

  const { gastos: gastosDosDias } = React.useMemo(() => gastosPorDia(state, stats), [state, stats]);
  const fora = temGastoForaDosDias(state, gastosDosDias.length); // conta no resultado, mas em nenhum dia do gráfico
  const { dia: maisCaro, compra } = React.useMemo(() => destaquesDoFechamento(state, gastosDosDias), [state, gastosDosDias]);
  const dia = fora ? null : maisCaro;
  const anterior = cicloAnteriorResumido(state.ciclosAnteriores);
  const planejadas = planejadoDoFechamento(state);
  const quantosGastos = lancamentosDoCiclo(state).filter(t => t.tipo === 'gasto').length;
  const { inicioDate } = janelaDoCiclo(state);
  const dataDoDia = n => { const d = new Date(inicioDate); d.setDate(d.getDate() + n - 1); return d; };

  // O botão que abriu a tela sumiu com a de antes: o teclado e o leitor de tela começam pelo resultado
  const resultadoRef = React.useRef(null);
  React.useEffect(() => { resultadoRef.current.focus({ preventScroll: true }); }, []);

  const naFaixa = { background: 'none', border: 'none', color: '#FFFFFF', cursor: 'pointer', fontFamily: T.font, minWidth: T.toque, height: T.toque, flexShrink: 0, padding: 0, borderRadius: T.rP };
  const lado = largo ? 36 : computador ? 24 : 16;
  // No computador, sem gasto nenhum a ação vai num cartão logo abaixo da mensagem, em qualquer altura e com ou sem categoria planejada.
  // Com pouco a mostrar, a mensagem desce e os cartões ficam do tamanho do conteúdo, ao centro: esticados, seriam só vazio
  const acaoNoCartao = computador && semGasto;
  const pouco = computador && !semGasto && altura >= 700 && planejadas.length === 0 && gastosPorCategoria(lancamentosDoCiclo(state)).length <= 2;
  const respiro = acaoNoCartao ? Math.max(0, Math.round((altura - 380) / 3)) : !pouco ? 0 : Math.round((altura - 640) / 4);
  const pe = <PeDoFechamento destino={destino} encerrado={encerrado} emLinha={computador} emCartao={acaoNoCartao} onNovoMes={onNovoMes} />;
  const cartoes = pouco ? { display: 'grid', gap: 24, width: '100%', maxWidth: 1040, margin: '0 auto', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.5fr)', alignItems: 'start' } : computador
    ? { display: 'grid', gap: 24, flex: '1 0 auto', ...(largo && { maxHeight: 720 }), gridTemplateColumns: !largo ? 'repeat(2, minmax(0, 1fr))' : planejadas.length > 0 ? 'minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.5fr)' }
    : { display: 'flex', flexDirection: 'column', gap: 16 };

  return (
    <div className="fade-in tela-do-fechamento" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', background: T.bg, fontFamily: T.font }}>
      <FaixaDoTopo sobra={semGasto && !acaoNoCartao ? 32 : 72 + respiro} larguraMax={larguraDoConteudo(formato, 'fechamento')}
        direita={<>
          <button onClick={onVoltar} aria-label="Voltar" style={{ ...naFaixa, background: comAlfa(T.tinta, '42'), display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome="esq" /></button>
          <div style={{ flex: 1, minWidth: 0, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.35 }}>
            {encerrado ? <h1 style={{ fontSize: T.fForte, fontWeight: 700 }}>Ciclo encerrado</h1> : <h1 style={{ fontSize: T.fForte, fontWeight: 700 }}>Encerrar o ciclo</h1>}
            {diaCurto(inicioDate)} a {diaCurto(dataDoDia(state.diasDoMes))} <span style={{ whiteSpace: 'nowrap' }}>· {duracao}</span>
          </div>
          <button onClick={onHistorico} style={{ ...naFaixa, fontSize: T.fPeq, fontWeight: 700 }}>Ver histórico</button>
        </>}
        abaixo={
          <div ref={resultadoRef} tabIndex={-1} style={{ textAlign: 'center', paddingTop: respiro }}>
            <div role="heading" aria-level={2}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: computador ? T.fTela : T.fTitulo, fontWeight: 700, lineHeight: 1.25 }}>
                {trofeu ? <Flutua chave={`trofeu ${state.dataInicio}`}>🏆</Flutua> : null}
                {titulo}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center', columnGap: 16, fontWeight: 800 }}>
                {verbo && <span style={{ fontSize: T.fTela, lineHeight: 1.25 }}>{verbo} </span>}
                <span style={{ fontSize: tamanhoDoNumero(valor, computador && altura >= 860 ? 84 : 64, Math.min(largura, computador ? 1200 : 560) - 2 * lado), letterSpacing: '-0.03em', lineHeight: 1.125, whiteSpace: 'nowrap' }}>{valor}</span>
              </div>
              {nota && <div style={{ fontSize: T.fTitulo, fontWeight: 700, lineHeight: 1.25 }}>{nota}</div>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 8px', marginTop: 8, fontSize: computador ? T.fTexto : T.fPeq, fontWeight: 600, lineHeight: 1.5 }}>
              {parcelas.map(p => <span key={p} style={{ whiteSpace: 'nowrap' }}>{p}</span>)}
            </div>
            {faltam && <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4 }}>{faltam}</div>}
          </div>
        } />

      {acaoNoCartao && <div style={{ position: 'relative', width: '100%', maxWidth: 720 + 2 * lado, margin: '-48px auto 0', padding: `0 ${lado}px` }}>{pe}</div>}
      {!semGasto && (
        <div style={{ position: 'relative', flex: '1 0 auto', width: '100%', maxWidth: 1768 + 2 * lado, margin: '-48px auto 0', display: 'flex', flexDirection: 'column', padding: `0 calc(${lado}px + env(safe-area-inset-right)) 24px calc(${lado}px + env(safe-area-inset-left))` }}>
          <div style={cartoes}>
            <CartaoDosGrupos state={state} conta={conta} compra={compra} />
            <GraficoPorDia state={state} stats={stats} altura={computador ? 160 : 120} largo={computador} cresce={computador} conclusao={conclusaoDosDias(gastosDosDias, stats.valorDiarioBase, quantosGastos, fora)} suave onVerDia={onVerDia}>
              {(dia || anterior) && <div style={{ marginTop: 16 }}>
                {dia && <DetalheDoFechamento nome="Dia mais caro">{diaCurto(dataDoDia(dia.dia))}, {fmt(dia.gasto)}</DetalheDoFechamento>}
                {anterior && <DetalheDoFechamento nome="Ciclo anterior">média de {fmt(anterior.media)} por dia{anterior.saldo !== 0 && <>, {verboDoResultado(anterior.saldo).toLowerCase()} {fmt(Math.abs(anterior.saldo))}</>}</DetalheDoFechamento>}
              </div>}
            </GraficoPorDia>
            {planejadas.length > 0 && <CartaoDoPlanejado categorias={planejadas} encerrado={encerrado} style={computador && !largo ? { gridColumn: '1 / -1' } : {}} />}
          </div>
        </div>
      )}

      {!acaoNoCartao && pe}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CalculationBreakdownSheet — janela "Como chegamos aqui?"
// ═══════════════════════════════════════════════════════════════
function CalculationBreakdownSheet({ stats, gastosHoje, entradasHoje, cor, onClose }) {
  const conta     = contaDoDia(stats, gastosHoje, entradasHoje);
  const { total } = conta;
  const { titulo: resultTitle, subtitulo: resultSubtitle } = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);
  const resultPositive = total >= 0;
  const resultValue    = total < 0 ? `−${fmt(Math.abs(total))}` : fmt(total);

  return (
    <Janela titulo="Como chegamos aqui?" onFechar={onClose}>
      {/* RESULTADO — hero no topo, conclusão antes da prova */}
      <div style={{
        borderRadius: T.rM, padding: '16px',
        background: fundoDoEstado(cor), color: textoCor(cor),
        border: `1px solid ${comAlfa(cor, '33')}`,
        display: 'flex', alignItems: 'center', gap: 12,
        marginBottom: 12,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: textoCor(cor),
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          {resultPositive
            ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2.5 8.5l4 4 7-8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            : <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3v6M8 11.5v1" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/></svg>
          }
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: T.fTexto, fontWeight: 700 }}>{resultTitle}</div>
          <div style={{ fontSize: T.fPeq, marginTop: 1, lineHeight: '16px' }}>{resultSubtitle}</div>
        </div>
        <div style={{ fontSize: T.fForte, fontWeight: 800, flexShrink: 0 }}>{resultValue}</div>
      </div>

      <LinhasDaConta stats={stats} gastosHoje={gastosHoje} entradasHoje={entradasHoje} cor={cor} />
    </Janela>
  );
}

// As linhas de "Como chegamos aqui?": a nota, quando há, e a soma que chega ao número do painel.
// `simples`: sem ícones nem explicações, para dentro do cartão do dia no computador. `cor`: a do número grande do painel, que é este resultado.
function LinhasDaConta({ stats, gastosHoje, entradasHoje, cor, simples = false, folgada = false }) {
  const conta     = contaDoDia(stats, gastosHoje, entradasHoje);
  const { total } = conta;
  const { titulo: resultTitle, nota } = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);
  const resultValue    = total < 0 ? `−${fmt(Math.abs(total))}` : fmt(total);

  // Valor de uma linha da soma, com o sinal; zero fica sem sinal
  const comSinal = v => v === 0 ? fmt(0) : `${v > 0 ? '+' : '−'} ${fmt(Math.abs(v))}`;

  // No cartão do dia: só rótulo e valor, com o total em destaque
  if (simples) return (
    <div style={folgada ? { flex: 1, display: 'flex', flexDirection: 'column' } : undefined}>
      {conta.linhas.map(({ id, rotulo, valor }, i) => (
        <div key={id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, ...(folgada && { flex: '1 0 auto', maxHeight: 72 }), borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: 1.4 }}>
          <span style={{ fontWeight: 500, color: T.textSec }}>{rotulo}</span>
          <strong style={{ flexShrink: 0, fontWeight: 700, color: T.text }}>{comSinal(valor)}</strong>
        </div>
      ))}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, margin: '4px -12px 0', padding: '0 12px', borderRadius: T.rP,
        background: fundoDoEstado(cor), color: textoCor(cor), fontSize: T.fTexto, fontWeight: 700,
      }}>
        <span>{resultTitle}</span>
        <strong style={{ flexShrink: 0, fontSize: T.fTitulo, fontWeight: 800 }}>{resultValue}</strong>
      </div>
      {nota && <div style={{ marginTop: 12, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.45, color: T.textSec }}>{nota}</div>}
    </div>
  );

  // `marca`: o desenho de dentro do círculo
  const circulo = (fundo, cor, marca) => (
    <div style={{
      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
      background: fundo, border: `1.5px solid ${cor}`, color: textoCor(cor),
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fForte, fontWeight: 700,
    }}>{marca}</div>
  );

  const CalcRow = ({ icon, title, subtitle, value, valueColor }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: T.border }}>
      {icon}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: T.fTexto, fontWeight: 600, color: T.text }}>{title}</div>
        {subtitle && <div style={{ fontSize: T.fPeq, color: T.textSec, marginTop: 1 }}>{subtitle}</div>}
      </div>
      <div style={{ fontSize: T.fTexto, fontWeight: 700, color: textoCor(valueColor || T.text), flexShrink: 0 }}>{value}</div>
    </div>
  );

  const DESENHOS = {
    folga: conta.linhas.some(l => l.id === 'folga' && l.valor > 0)
      ? circulo(T.greenLight, T.green, <Icone nome="carteira" tamanho={18} />)
      : circulo(T.redLight, T.red, <Icone nome="cima" tamanho={18} />),
    entradas: circulo(T.greenLight, T.green, <Icone nome="mais" tamanho={18} />),
    cota: circulo(T.marcaClara, T.marca, <Icone nome="agenda" tamanho={18} />),
    gasto: circulo(T.redLight, T.red, <Icone nome="menos" tamanho={18} />),
  };
  const SUBTITULOS = {
    cota: 'Valor planejado para hoje',
    gasto: `lançamentos de hoje, ${hojeDoApp().toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'})}`,
  };

  return (
    <>
      {/* CONTEXTO — sobe para acima das linhas, só quando há nota (ver textosDaConta) */}
      {nota && (
        <div style={{
          borderRadius: T.rP, padding: '12px 16px', marginBottom: 4,
          background: T.marcaClara, border: `1px solid ${comAlfa(T.marca, '26')}`,
          display: 'flex', alignItems: 'flex-start', gap: 8,
        }}>
          <span style={{ fontSize: T.fPeq, color: T.marcaTexto, fontWeight: 800, flexShrink: 0, marginTop: 1 }}>i</span>
          <div style={{ fontSize: T.fPeq, color: T.marcaTexto, lineHeight: '17px' }}>
            {nota}
          </div>
        </div>
      )}

      {/* LINHAS DE CÁLCULO — prova da conta */}
      <div>

        {conta.linhas.map(({ id, rotulo, valor }) => (
          <CalcRow
            key={id}
            icon={DESENHOS[id]}
            title={rotulo}
            subtitle={SUBTITULOS[id]}
            value={comSinal(valor)}
            valueColor={id === 'cota' ? T.text : id === 'gasto' || valor < 0 ? T.red : T.green}
          />
        ))}

        {/* Resultado — o mesmo rótulo e valor do bloco do alto */}
        <CalcRow
          icon={circulo(fundoDoEstado(cor), cor, '=')}
          title={resultTitle}
          value={resultValue}
          valueColor={cor}
        />

      </div>
    </>
  );
}

// ─── UsoDoDiaBar — barra de uso do dia (drena direita → esquerda) ─────────────
// `cota`, `divida` e `comEntrada`: ver partesDoUso
function UsoDoDiaBar({ base, accBufferStart, gastosHoje, cota = base, divida = 0, comEntrada = false }) {
  const totalCapacity = base + accBufferStart;
  if (cota + totalCapacity === 0) return null;

  const passou       = Math.round((divida + gastosHoje - totalCapacity) * 100) > 0; // em centavos: um resto de conta não é excedente
  const emMargem     = gastosHoje > base && !passou;
  const semGastos    = gastosHoje === 0;
  const excedente    = Math.max(0, divida + gastosHoje - totalCapacity);
  const cotaRestante = Math.max(0, base - gastosHoje);
  const margRestante = Math.max(0, accBufferStart - Math.max(0, gastosHoje - base));

  // buffZonePct: posição do delimitador margem/cota (% da esquerda, fixo)
  const buffZonePct  = (accBufferStart / (totalCapacity || 1)) * 100;
  // remainingPct: onde termina a parte colorida (borda direita do restante)
  const remainingPct = Math.max(0, (totalCapacity - gastosHoje) / (totalCapacity || 1) * 100);
  const balloonColor = passou ? T.red : emMargem ? T.yellow : T.marca;
  const gastei = `Gastei ${fmt(gastosHoje)}`;
  // O balão fica centrado no fim do restante e encosta na borda em vez de sair da barra (em "passou", à esquerda)
  const meioBalao = Math.ceil(gastei.length * 3.2) + 12;
  const dentro = folga => `clamp(${folga}px, ${remainingPct}%, calc(100% - ${folga}px))`;

  const margemAcabou = emMargem && Math.round(margRestante * 100) === 0;

  const pes = passou
    ? (accBufferStart > 0
        ? [[excedente, 'excedente', T.redText], [accBufferStart, 'margem usada', T.redText], [base, comEntrada ? 'cota + entradas' : 'cota do dia', T.redText]]
        : [[excedente, 'excedente', T.redText], [0, 'margem', T.text], [0, 'restante de hoje', T.text]])
    : [
        ...(accBufferStart > 0 ? [margemAcabou ? [accBufferStart, 'margem usada', T.yellowText] : [margRestante, 'margem', textoCor(emMargem ? T.yellow : T.green)]] : []),
        [cotaRestante, 'restante de hoje', cotaRestante > 0 ? T.marcaTexto : T.text],
      ];
  const valoresLongos = pes.map(([valor]) => fmt(valor)).join('').length > 30; // três valores grandes não cabem no celular estreito

  return (
    <div>
      <div style={{ fontSize: T.fPeq, fontWeight: 700, color: T.textSec }}>Uso do dia</div>
      {semGastos && (
        <div style={{ fontSize: T.fPeq, color: T.textTer, fontWeight: 500, marginTop: 4 }}>
          Sem gastos hoje ainda
        </div>
      )}

      <div style={{ position: 'relative', marginTop: 12, paddingTop: semGastos ? 0 : 32 }}>

        {!semGastos && (
          <>
            <div style={{
              position: 'absolute', top: 0, zIndex: 5, pointerEvents: 'none', ...(passou ? { left: 0 } : { left: dentro(meioBalao), transform: 'translateX(-50%)' }),
              background: textoCor(balloonColor), color: '#FFFFFF', fontSize: T.fPeq, fontWeight: 800, lineHeight: '16px',
              padding: '4px 12px', borderRadius: T.rPilula, whiteSpace: 'nowrap',
            }}>{gastei}</div>
            <div style={{
              position: 'absolute', left: passou ? meioBalao : dentro(16), top: 23, transform: 'translateX(-50%)', pointerEvents: 'none',
              borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderTop: `6px solid ${textoCor(balloonColor)}`,
            }} />
          </>
        )}

        {/* Barra */}
        <div style={{ position: 'relative', height: 14, borderRadius: T.rPilula, overflow: 'hidden', background: T.trilhoDaBarra }}>
          {passou ? (
            accBufferStart > 0 ? (
              /* 3 zonas: excedente | folga | cota */
              <div style={{ display: 'flex', gap: 2, height: '100%', background: T.card }}>
                <div style={{ flex: excedente, background: T.redText, minWidth: 8 }} />
                <div style={{ flex: accBufferStart, background: T.red }} />
                <div style={{ flex: base, background: comAlfa(T.red, '80') }} />
              </div>
            ) : (
              /* sem reserva: apenas barra vermelha plana */
              <div style={{ position: 'absolute', inset: 0, background: T.red }} />
            )
          ) : (
            <>
              {/* Margem restante — verde (é folga); amarela só quando está sendo usada hoje */}
              {accBufferStart > 0 && (
                <div style={{
                  position: 'absolute', left: 0, top: 0, bottom: 0,
                  width: `${emMargem ? remainingPct : buffZonePct}%`,
                  background: emMargem ? T.yellow : T.green,
                }} />
              )}
              {/* Cota restante (marca) — após a zona de margem */}
              {!emMargem && cotaRestante > 0 && (
                <div style={{
                  position: 'absolute',
                  left: `${buffZonePct}%`, top: 0, bottom: 0,
                  width: `${(cotaRestante / totalCapacity) * 100}%`,
                  background: T.marca,
                }} />
              )}
              {/* Delimitador margem/cota */}
              {accBufferStart > 0 && <div style={{ position: 'absolute', left: `${buffZonePct}%`, top: 0, bottom: 0, width: 2, transform: 'translateX(-50%)', background: T.card }} />}
            </>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${pes.length}, auto)`, justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
          {pes.map(([valor, rotulo, cor], i) => (
            <div key={rotulo} style={{ textAlign: i === 0 ? 'left' : i === pes.length - 1 ? 'right' : 'center' }}>
              <div style={{ fontSize: valoresLongos ? T.fPeq : T.fTexto, fontWeight: 800, color: cor, whiteSpace: 'nowrap' }}>{fmt(valor)}</div>
              <div style={{ fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>{rotulo}</div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 2 — Painel principal  (v4 — hierarquia reestruturada)
// ═══════════════════════════════════════════════════════════════
// Molde dos avisos do painel: ícone num quadrado, título, texto e, em `children`, os botões.
function CartaoDeAviso({ icone, corDoIcone = T.marcaTexto, fundoDoIcone = T.marcaClara, titulo, texto, corDoTexto = T.textSec, children }) {
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: titulo ? 'flex-start' : 'center', textAlign: 'left' }}>
        <div aria-hidden="true" style={{ width: 40, height: 40, flexShrink: 0, borderRadius: T.rP, background: fundoDoIcone, color: corDoIcone, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTitulo }}>{icone}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {titulo && <div style={{ fontSize: T.fForte, fontWeight: 800, lineHeight: 1.25, color: T.text }}>{titulo}</div>}
          <div style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.45, color: corDoTexto, marginTop: titulo ? 4 : 0 }}>{texto}</div>
        </div>
      </div>
      {children && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>{children}</div>}
    </Card>
  );
}

function BotaoDeAviso({ principal = false, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      minHeight: T.toque, padding: '0 16px', borderRadius: T.rPilula, border: `1px solid ${principal ? T.marcaTexto : T.marcaMedia}`, cursor: 'pointer',
      background: principal ? T.marcaTexto : T.card, color: principal ? '#FFFFFF' : T.tinta, fontSize: T.fTexto, fontWeight: 800, fontFamily: T.font,
    }}>{children}</button>
  );
}

// Aviso que é um botão inteiro: só o molde aparece. O anel de foco vai por dentro: o cartão pode estar sobre a faixa do topo.
const BOTAO_DE_CARTAO = { display: 'block', width: '100%', padding: 0, border: 'none', borderRadius: T.rM, background: 'none', cursor: 'pointer', fontFamily: T.font, outlineOffset: -4 };

function LembreteBackup({ onBackup, onAdiar }) {
  return (
    <div className="fade-in" role="status">
      <CartaoDeAviso icone={<Icone nome="baixar" tamanho={20} />} titulo="Hora de guardar uma cópia"
        texto="Seus lançamentos ficam só neste aparelho. Uma cópia serve para não perder nada se trocar de celular.">
        <BotaoDeAviso principal onClick={onBackup}>Guardar uma cópia</BotaoDeAviso>
        <BotaoDeAviso onClick={onAdiar}>Agora não</BotaoDeAviso>
      </CartaoDeAviso>
    </div>
  );
}

// A importação dos dados do aparelho parou no meio: fica até terminar, porque os valores podem estar errados.
function LembreteDeTrazer({ onTerminar }) {
  return (
    <div className="fade-in" role="status">
      <CartaoDeAviso icone={<Icone nome="pasta" tamanho={20} />} corDoIcone={T.yellowText} fundoDoIcone={T.yellowLight}
        titulo="Falta trazer parte dos dados" texto="Até terminar, os valores podem estar incompletos.">
        <BotaoDeAviso principal onClick={onTerminar}>Terminar agora</BotaoDeAviso>
      </CartaoDeAviso>
    </div>
  );
}

// Lançamentos que ainda não chegaram ao banco: discreto enquanto espera, um botão quando foi recusado.
function AvisoDeEnvio({ aviso, onReenviar }) {
  return (
    <div role="status">
      {aviso.tipo === 'erro'
        ? (
          <button onClick={onReenviar} style={BOTAO_DE_CARTAO}>
            <CartaoDeAviso icone={<Icone nome="info" tamanho={20} />} corDoIcone={T.redText} fundoDoIcone={T.redLight} texto={aviso.texto} corDoTexto={T.redText} />
          </button>
        )
        : <CartaoDeAviso icone={<Icone nome="subir" tamanho={20} />} corDoIcone={T.textSec} fundoDoIcone={T.bgAlt} texto={aviso.texto} />}
    </div>
  );
}

// Largura de um elemento, medida na tela; `inicial` vale até a primeira medida.
function useLarguraNaTela(inicial) {
  const ref = React.useRef(null);
  const [largura, setLargura] = React.useState(inicial);
  React.useLayoutEffect(() => {
    const medir = () => setLargura(ref.current.clientWidth || inicial);
    medir();
    const olheiro = new ResizeObserver(medir);
    olheiro.observe(ref.current);
    return () => olheiro.disconnect();
  }, []);
  return [ref, largura];
}

// Altura que sobra para um gráfico que cresce com o cartão: `estilo` faz a caixa ocupar o resto da coluna, e a medida é a dela.
// O mínimo vem escrito, para a caixa também encolher: sem ele, o desenho dentro dela a seguraria no tamanho antigo.
function useAlturaLivre(cresce, minimo) {
  const ref = React.useRef(null);
  const [altura, setAltura] = React.useState(minimo);
  React.useLayoutEffect(() => {
    if (!cresce) return;
    const medir = () => setAltura(ref.current.clientHeight);
    medir();
    const olheiro = new ResizeObserver(medir);
    olheiro.observe(ref.current);
    return () => olheiro.disconnect();
  }, [cresce]);
  return { ref, altura: cresce ? Math.max(minimo, altura) : minimo, estilo: cresce ? { flex: `1 1 ${minimo}px`, minHeight: minimo } : {} };
}

// ─── GraficoDoCiclo — gasto acumulado contra o planejado ──────────────────────
// Sem cor de estado: quem diz se está bem ou mal são o número e a etiqueta. Só no computador.
function GraficoDoCiclo({ state, stats, cresce = false }) {
  const [ref, largura] = useLarguraNaTela(456);
  const livre = useAlturaLivre(cresce, 168);
  const altura = cresce ? livre.altura : largura > 600 ? 240 : null; // numa coluna larga, a proporção o deixaria alto demais
  const { u, topo, chao, alto, planejada, real, projetada, xHoje, yHoje, yPlanejado, rotulos, eixo } = React.useMemo(
    () => desenhoDoCiclo(pontosDoAcumulado(state, stats), stats, largura, altura), [state, stats, largura, altura]);
  const caminho = pontos => pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const encerrado = stats.cicloEncerrado;
  const chama = useUmaVez('hoje no gráfico'); // "você está aqui"
  const legenda = [['Gasto real', `3px solid ${T.marca}`], [stats.totalEntradas > 0 ? 'Planejado + entradas' : 'Planejado', `2px dashed ${T.textTer}`], ...(projetada.length ? [['No ritmo atual', `3px dotted ${T.marca}`]] : [])];
  return (
    <div style={{ marginTop: 20, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
      <div ref={e => { ref.current = e; livre.ref.current = e; }} style={livre.estilo}>
        <svg viewBox={`0 0 456 ${alto}`} role="img" aria-label="Gasto acumulado no ciclo comparado com o planejado"
          style={{ display: 'block', width: '100%', overflow: 'visible', fontFamily: T.font, fontSize: T.fPeq * u, fontWeight: 500 }}>
          <g stroke={T.sep} strokeWidth={u}>
            <path d={`M6 ${chao}H450`} />
            <path d={`M6 ${yPlanejado}H450`} strokeDasharray={`${2 * u} ${5 * u}`} />
            {!encerrado && <path d={`M${xHoje} ${topo}V${chao}`} stroke={T.marcaMedia} strokeDasharray={`${3 * u} ${4 * u}`} />}
          </g>
          <path d={`${caminho(real)}L${xHoje.toFixed(1)} ${chao}L6 ${chao}Z`} fill={comAlfa(T.marca, '14')} />
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d={caminho(planejada)} stroke={T.textTer} strokeWidth={2 * u} strokeLinecap="butt" strokeDasharray={`${6 * u} ${4 * u}`} />
            <path d={caminho(projetada)} stroke={T.marca} strokeWidth={2.5 * u} strokeDasharray={`0 ${5 * u}`} />
            <path d={caminho(real)} stroke={T.marca} strokeWidth={3 * u} />
          </g>
          {!encerrado && <circle className={`anel${chama ? ' anel-do-ponto' : ''}`} cx={xHoje} cy={yHoje} r={5.5 * u} fill={T.marca} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
          <circle cx={xHoje} cy={yHoje} r={5.5 * u} fill={T.card} stroke={T.marca} strokeWidth={3 * u} />
          {[...rotulos, ...eixo].map(r => (
            <text key={r.id} x={r.x + { start: 0, middle: r.w / 2, end: r.w }[r.ancora]} y={r.y} textAnchor={r.ancora} fill={T.textSec} stroke={T.card} strokeWidth={3 * u} strokeLinejoin="round" paintOrder="stroke">{r.antes}<tspan fontWeight="700">{r.valor}</tspan>{r.depois}</text>
          ))}
        </svg>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 16, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>
        {legenda.map(([rotulo, traco]) => (
          <span key={rotulo} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden="true" style={{ width: 16, borderTop: traco }} />{rotulo}
          </span>
        ))}
      </div>
    </div>
  );
}

function TelaPainel({ state, uid, ordensRef, onAvisar, modoOrganizar, setModoOrganizar, alternarModoRef, flashType, onRegistrarGasto, onAdicionarExtra, onHistorico, onVerDia, botaoDaConta = null, onAnalise, onEditar, onExcluir, onFechamento, lembrarBackup = false, onBackup, onAdiarBackup, avisoEnvio = null, onReenviar, onTerminarDeTrazer, contaAberta = false, onAbrirConta, onFecharConta }) {
  const hojeKey = fmtDateKey(hojeDoApp());
  const stats = React.useMemo(() => calcStats(state), [state, hojeKey]);
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular';
  const hoje = hojeDoApp();
  const dataHoje = hoje.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'long' });
  const dataHojeDisplay = (dataHoje.charAt(0).toUpperCase() + dataHoje.slice(1)).replace('.,', ',').replace(/\.(\s|$)/, '$1');
  const margemAteHoje = stats.disponivelHoje;
  const ratioMargem = stats.valorDiarioBase > 0 ? margemAteHoje / stats.valorDiarioBase : 0;
  const orcamentoUsadoPct = state.valorMensal > 0 ? (stats.totalGastos / (state.valorMensal + stats.totalEntradas)) * 100 : 0;
  const lancados = lancamentosDoCiclo(state).filter(t => fmtDateKey(t.data) === hojeKey); // antes de o ciclo começar, nenhum conta
  const gastosHoje = lancados.filter(t => t.tipo === 'gasto').reduce((s, t) => s + t.valor, 0);
  const entradasHoje = lancados.filter(t => t.tipo === 'extra').reduce((s, t) => s + t.valor, 0);
  React.useEffect(() => onFecharConta, []); // a conta não fica aberta depois que o painel sai da tela

  const statusObj = getStatusDiario(stats, { gastosHoje, ratioMargem });
  const encerrado = stats.cicloEncerrado; // não há mais "hoje": o cartão mostra o saldo, e a saída é o resumo
  const naoComecou = stats.diasParaComecar > 0; // ainda não há "hoje": o cartão diz quando começa
  const semDia = encerrado || naoComecou;
  React.useEffect(() => { if (contaAberta && semDia) onFecharConta(); }, [contaAberta, semDia]); // o dia virou com a conta aberta
  const statusLabel = naoComecou ? textoDosDiasRestantes(stats) : state.transacoes.length === 0 && !encerrado ? 'Hoje' : (statusObj.pill || 'No plano');
  const statusColor = naoComecou ? T.noPlano : { vermelho: T.red, amarelo: T.yellow, azul: T.noPlano, verde: T.green, navy: T.tinta }[statusObj.nivel] || T.noPlano;

  const corDoNumero = naoComecou || (state.transacoes.length === 0 && !encerrado) ? T.text : statusColor; // a do número grande e a do resultado da conta

  const pct          = Math.min(orcamentoUsadoPct, 100);
  const flashColor   = flashType ? T.marca : null;
  const rhythm       = getPlanRhythmStatus(stats);
  const botaoCheio = {
    height: computador ? 68 : 64, border: 'none', borderRadius: T.rPilula, cursor: 'pointer', background: T.gradBotao, boxShadow: T.sombraBotao,
    color: '#FFFFFF', fontSize: T.fTitulo, fontWeight: 800, fontFamily: T.font, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const justo = formato === 'largo' && altura < 960; // o cartão do dia mais junto, para caber em 900 px de altura
  const respiro = justo ? 20 : 32, entre = justo ? 16 : formato === 'largo' ? 32 : 24;
  // Até onde as três colunas descem juntas: o que o cartão do dia enche sem abrir vazios. São 680 fora da conta, 72 por linha dela
  // e 58 do conselho para equilibrar. Numa janela mais alta, sobra fundo embaixo das três.
  const linhasDaConta = contaDoDia(stats, gastosHoje, entradasHoje).linhas.length;
  const tetoDoPainel = encerrado ? 700 : 680 + 72 * linhasDaConta + (stats.disponivelHoje < 0 && stats.metaRecuperacaoDiaria !== null ? 58 : 0);
  const numero = naoComecou ? janelaDoCiclo(state).inicioDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) : fmt(stats.disponivelHoje);
  const tamanhoNumero = formato === 'celular'
    ? tamanhoDoNumero(numero, T.fNumero, Math.min(largura, 560) - 80)
    : tamanhoDoNumero(numero, justo ? 64 : 84, Math.floor(colunaDoDia(formato, largura)) - 2 * respiro);
  // Celular deitado, com recorte: `innerWidth` inclui os dois lados, e cada coluna perde metade deles; o número perde na mesma proporção
  const recorte = formato === 'trilho' ? (tamanhoNumero / (colunaDoDia(formato, largura) - 64) / 2).toFixed(4) : 0;
  const recentes = [...state.transacoes].sort((a, b) => new Date(b.data) - new Date(a.data));
  const larguraDaLista = formato === 'largo' ? Math.min((larguraDaGrade(largura) - 48 - colunaDoDia(formato, largura)) / 2, 520) : colunaDoDia(formato, largura);
  const estreito = larguraDaLista < 350; // ao lado dos dois botões, o valor não caberia na linha do nome
  const linhaInteira = !computador || estreito; // a linha é um botão que abre para editar, e excluir fica lá dentro
  // As três colunas vão juntas até o pé da janela, ou até a mais alta: os gráficos crescem e a lista mostra mais linhas.
  // Com o ciclo encerrado o cartão do dia é curto: "Esta semana" desce para baixo dele, e o resumo fica com a altura toda.
  const juntas = formato === 'largo' && !estreito && !naoComecou; // sem o dia, o cartão é curto: cada coluna fica do tamanho dela
  const linhas = juntas ? linhasDoPainel(Math.min(altura, tetoDoPainel + TOPO_DO_PAINEL + PE_DO_PAINEL)) : 10;
  const botaoDeLinha = {
    width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.textSec,
  };
  const pilulaDaFaixa = {
    display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0, padding: '4px 12px', borderRadius: T.rPilula,
    background: comAlfa(T.tinta, '42'), color: '#FFFFFF', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px',
  };

  // Como no Histórico: o botão que apagou some com a linha, e o foco vai para ela, se ficou, ou para a vizinha
  const telaRef = React.useRef(null);
  const vazioRef = React.useRef(null);
  const focarRef = React.useRef(null); // { id, vizinho }
  function apagarDaLista(t) {
    haptic('light');
    if (onExcluir(t.id) === false) return; // clique repetido
    const i = recentes.indexOf(t); // a que vem depois da última à vista sobe para a lista
    focarRef.current = { id: t.id, vizinho: (recentes[i + 1] || recentes[i - 1])?.id };
  }
  React.useEffect(() => {
    const alvo = focarRef.current;
    focarRef.current = null;
    if (!alvo || document.activeElement !== document.body) return;
    const linhas = [...telaRef.current.querySelectorAll('[data-lancamento]')];
    const achar = id => linhas.find(e => e.dataset.lancamento === String(id));
    (achar(alvo.id) || achar(alvo.vizinho) || vazioRef.current)?.focus();
  });

  // Os blocos da tela. No celular ficam numa coluna só; no computador, em duas ou três.

  // O que põe o número em dúvida vem antes dele, em qualquer formato
  const avisosDoNumero = (
    <>
      {onTerminarDeTrazer && <LembreteDeTrazer onTerminar={onTerminarDeTrazer} />}
      {avisoEnvio && <AvisoDeEnvio aviso={avisoEnvio} onReenviar={onReenviar} />}
    </>
  );

  const botoesDoDia = encerrado ? (
    <button onClick={onFechamento} style={{ ...botaoCheio, width: '100%' }}>Ver resumo do ciclo</button>
  ) : (
    <div style={{ display: 'flex', gap: 12 }}>
      {/* Gastei! — ação primária */}
      <div style={{ position: 'relative', isolation: 'isolate', flex: 1, minWidth: 0 }}>
        {state.transacoes.length === 0 && <AnelDoBotao chave={`primeiro gasto ${state.dataInicio}`} />}
        <button onClick={onRegistrarGasto} aria-label="Registrar gasto" style={{ ...botaoCheio, width: '100%' }}>
          Gastei!
        </button>
      </div>
      {/* Recebi — ação secundária */}
      <button onClick={onAdicionarExtra} aria-label="Registrar entrada de dinheiro" style={{
        width: computador ? 'min(150px, 45%)' : 124, height: computador ? 68 : 64, flexShrink: 0, borderRadius: T.rPilula, cursor: 'pointer',
        background: T.greenLight, border: `2px solid ${T.green}`, color: T.greenText, fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      }}>
        <Icone nome="mais" tamanho={18} />
        Recebi
      </button>
    </div>
  );

  const cartaoDoDia = (() => {
    const avail = margemAteHoje; // disponivelHoje = saldo vivo do ciclo
    const isNeg = avail < 0;
    const noTx  = state.transacoes.length === 0 && !encerrado;
    const usoDoDia = <UsoDoDiaBar {...partesDoUso(stats, gastosHoje, entradasHoje)} />;

    return (
    <div style={{
      borderRadius: T.rG, padding: computador ? respiro : 24, background: T.card, border: T.border, ...(juntas && { flex: 1, display: 'flex', flexDirection: 'column' }), ...(semDia && { flex: 'none' }),
      boxShadow: flashColor ? `0 0 0 3px ${comAlfa(flashColor, '55')}, ${T.sombraAlta}` : T.sombraAlta,
      transition: 'box-shadow 0.4s cubic-bezier(.2,.8,.3,1)',
    }}>
      <div>
        <PilulaDeEstado cor={statusColor}>{statusLabel}</PilulaDeEstado>

        <div style={{ marginTop: justo ? 8 : 12 }} aria-live="polite" aria-atomic="true">
          <div style={{ fontSize: T.fTexto, fontWeight: 600, color: T.textSec }}>
            {naoComecou ? 'O ciclo começa em' : encerrado ? 'Saldo do ciclo' : isNeg ? 'Saiu do plano' : 'Disponível hoje'}
          </div>
          <div style={{
            fontSize: recorte ? `calc(${tamanhoNumero}px - (env(safe-area-inset-left) + env(safe-area-inset-right)) * ${recorte})` : tamanhoNumero, fontWeight: 800, lineHeight: 1.125, letterSpacing: computador ? '-0.03em' : -1.5,
            whiteSpace: 'nowrap', color: textoCor(corDoNumero), transition: 'color 0.3s',
          }}>
            {isNeg ? `−${fmt(Math.abs(avail))}` : numero}
          </div>
          <div style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.textSec, marginTop: 4 }}>
            {naoComecou ? `Sua cota vai ser de ${fmt(stats.valorDiarioBase)} por dia. O que você lançar antes disso fica fora do ciclo.` : noTx ? 'Registre seu primeiro gasto para acompanhar o dia.' : statusObj.frase}
          </div>
        </div>
      </div>

      {computador
        ? <div style={{ marginTop: entre }}>{botoesDoDia}</div>
        : !semDia && <div style={{ height: 1, background: T.sep, margin: '16px 0' }} />}

      {/* Numa coluna estreita a caixa sai: com ela, três valores grandes não cabem */}
      {!semDia && (computador ? <div style={{ marginTop: entre, ...(juntas && { flex: '1 0 auto', display: 'flex', flexDirection: 'column', justifyContent: 'center' }), ...(colunaDoDia(formato, largura) >= 360 && { padding: 16, borderRadius: T.rM, background: T.bgSuave, border: T.border }) }}>{usoDoDia}</div> : usoDoDia)}

      {/* Meta de recuperação — só quando saiu do plano e ainda há dias restantes */}
      {stats.disponivelHoje < 0 && stats.metaRecuperacaoDiaria !== null && (
        <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: T.rP, background: T.marcaClara, border: `1px solid ${comAlfa(T.marca, '25')}`, display: 'flex', gap: 12 }}>
          <span style={{ flexShrink: 0, color: T.marcaTexto }}><Icone nome="alvo" tamanho={20} /></span>
          <span style={{ fontSize: T.fPeq, fontWeight: 600, color: T.tinta, lineHeight: 1.5 }}>
            {stats.metaRecuperacaoDiaria > 0
              ? `Para equilibrar, tente gastar até ${fmt(stats.metaRecuperacaoDiaria)} ${stats.diasRestantes === 1 ? 'amanhã, o último dia do ciclo' : `por dia pelos próximos ${stats.diasRestantes} dias`}.`
              : 'O que passou não se recupera até o fim do ciclo. Considere ajustar o plano.'}
          </span>
        </div>
      )}

      {/* No computador a conta fica aberta; no celular, numa folha */}
      {!semDia && (computador ? (
        // O que sobra da altura vai primeiro para as linhas da conta, até 72 cada, e o resto para a caixa "Uso do dia"
        <div style={{ marginTop: entre, ...(juntas && { flex: '1000 0 auto', display: 'flex', flexDirection: 'column', maxHeight: 80 + 72 * linhasDaConta }) }}>
          <div style={{ fontSize: T.fPeq, fontWeight: 700, color: T.textSec, marginBottom: 4 }}>Como chegamos aqui</div>
          <LinhasDaConta stats={stats} gastosHoje={gastosHoje} entradasHoje={entradasHoje} cor={corDoNumero} simples folgada={juntas} />
        </div>
      ) : (
        <button onClick={onAbrirConta} aria-label="Ver como o valor foi calculado" style={{
          display: 'block', minHeight: T.toque, margin: '8px 0 -12px', padding: 0, border: 'none', background: 'none', cursor: 'pointer',
          fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto,
        }}>
          Como chegamos aqui?
        </button>
      ))}
    </div>
    );
  })();

  const avisoDeBackup = lembrarBackup && <LembreteBackup onBackup={onBackup} onAdiar={onAdiarBackup} />;

  // Encerrado o ciclo, a semana de hoje costuma ficar fora dele: no computador o lugar dela é dos dias do ciclo inteiro
  const semana = encerrado && computador ? stats.totalGastos > 0 && <GraficoPorDia state={state} stats={stats} altura={108} cresce={formato === 'largo'} onVerDia={onVerDia} />
    : <WeeklyMiniChart state={state} valorDiarioBase={stats.valorDiarioBase} onAnalise={onAnalise} onVerDia={onVerDia} altura={formato === 'largo' && !justo ? 160 : 108} cresce={juntas} />;

  // Resumo do ciclo: ritmo + como deve fechar + quanto já foi gasto (a régua detalhada do ritmo fica na Análise)
  const apertada = categoriaMaisApertada(state);
  const resumo = (() => {
    const temProjecao = temPrevisao(stats);
    const resultado = stats.diasRestantes === 0 ? fimDoCiclo(stats) : null; // já é conhecido: a mesma frase da Análise
    const sobra = stats.projecaoDiff >= 0;
    const totalCiclo = state.valorMensal + stats.totalEntradas;
    const previsao = <strong style={{ fontWeight: 800, color: textoCor(sobra ? T.green : T.red), whiteSpace: 'nowrap' }}>{fmt(Math.abs(stats.projecaoDiff))}</strong>;
    return (
      <Card style={{ padding: 20, ...(juntas && { display: 'flex', flexDirection: 'column', flex: '2 0 auto' }) }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Resumo do ciclo</h2>
          {rhythm.estado !== 'cedo' && <PilulaDeEstado cor={rhythm.cor}>{rhythm.titulo}</PilulaDeEstado>}
        </div>
        <div style={{ marginTop: 12, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.5, color: resultado || temProjecao ? T.text : T.textSec }}>
          {resultado
            ? <>{resultado.frase} Saldo do ciclo: {!sobra && '−'}{previsao}.</>
            : temProjecao
            ? (sobra
                ? <>No ritmo atual, deve sobrar {previsao} no fim do ciclo.</>
                : <>No ritmo atual, o ciclo pode sair do plano em {previsao}.</>)
            : naoComecou ? 'O planejado já está pronto. O gasto aparece aqui quando o ciclo começar.'
            : semGastoNoCiclo(stats) ? 'Nenhum gasto registrado neste ciclo.'
            : 'Com mais alguns dias de registros, o app mostra como o ciclo deve fechar.'}
        </div>
        {formato !== 'celular' && !naoComecou && <GraficoDoCiclo state={state} stats={stats} cresce={juntas} />}
        <div role="img" aria-label={`${Math.round(pct)}% do ciclo já foi gasto`}
          style={{ height: 12, background: T.trilhoDaBarra, borderRadius: T.rPilula, overflow: 'hidden', marginTop: computador ? 20 : 12 }}>
          <div style={{ ...parteDaBarra(pct / 100), background: T.marca }} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 8px', marginTop: 8, fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}>
          <span><strong style={{ color: T.text, fontWeight: 800 }}>{fmt(stats.totalGastos)}</strong> de {fmt(totalCiclo)}{stats.totalEntradas > 0 && ' (planejado + entradas)'}</span>
          <span>{textoDosDiasRestantes(stats)}</span>
        </div>
        {/* Só a categoria mais perto do planejado, e só a partir de 80% dele */}
        {apertada && (
          <button onClick={onAnalise} style={{
            width: '100%', minHeight: T.toque, marginTop: 12, padding: '8px 12px', border: 'none', borderRadius: T.rP, background: T.marcaClara, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', fontFamily: T.font, fontSize: formato === 'celular' ? T.fPeq : T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.tinta,
          }}>
            <span aria-hidden="true" style={{ fontSize: T.fTitulo, lineHeight: 1 }}>{apertada.emoji}</span>
            <span style={{ flex: 1, minWidth: 0 }}><strong style={{ fontWeight: 700 }}>{apertada.label}:</strong> {textoDoPlanejado(apertada.conta)}{apertada.conta.acima > 0 && ' do planejado'}</span>
            <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="dir" tamanho={18} /></span>
          </button>
        )}
      </Card>
    );
  })();

  // No computador largo, o que sobra da terceira coluna vira uma dica, em vez de fundo vazio
  const comDica = juntas && !encerrado && recentes.length < linhas - 2;
  const dica = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, borderRadius: T.rM, background: T.marcaClara, color: T.tinta, textAlign: 'left', fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.5 }}>
      <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="info" tamanho={20} /></span>
      <span>{recentes.length === 0 ? 'Comece pelo que você gastou hoje. Cada lançamento atualiza o número na hora.' : 'O que você não gasta em um dia fica como margem para os próximos.'}</span>
    </div>
  );

  const movimentos = (
    <>
      {/* ── Estado vazio ─────────────────────────────────────── */}
      {state.transacoes.length === 0 && (
        <Card style={{ padding: '24px 20px', textAlign: 'center', ...(juntas && { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }) }}>
          <Flutua chave="painel vazio"><div style={{ width: 48, height: 48, margin: '0 auto 12px', borderRadius: '50%', background: T.marcaClara, color: T.marcaTexto, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome="carteira" /></div></Flutua>
          <div ref={vazioRef} tabIndex={-1} data-lista-vazia style={{ fontSize: T.fForte, fontWeight: 800, color: T.text }}>Sem lançamentos ainda</div>
          <div style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5, marginTop: 4 }}>
            {encerrado ? 'Este ciclo terminou sem nenhum registro.' : <>Toque em <strong>Gastei!</strong> ou <strong>Recebi</strong> para registrar o primeiro lançamento do dia.</>}
          </div>
          {comDica && <div style={{ marginTop: 24 }}>{dica}</div>}
        </Card>
      )}

      {/* ── Últimos lançamentos ────────────────────────────── */}
      {state.transacoes.length > 0 && (
        <Card style={{ padding: '20px 20px 12px', ...(juntas && { flex: 1, display: 'flex', flexDirection: 'column' }) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Últimos lançamentos</h2>
            <button onClick={onHistorico} style={LINK_DE_CARTAO}>Ver tudo</button>
          </div>
          {(formato === 'celular' ? recentes.slice(0, 5) : recentes.slice(0, linhas)).map((t, i) => {
            const isGasto = t.tipo === 'gasto';
            const c = isGasto ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
            const quando = fmtDateLabel(t.data) + (temHoraReal(t.data) ? `, ${fmtTime(t.data)}` : ''); // como no Histórico
            const umaLinha = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
            const nome = t.descricao || (c ? c.label : 'lançamento');
            const categoria = c ? c.label : 'Entrada';
            const movimento = (
              <>
                <span style={{
                  width: 40, height: 40, flexShrink: 0, borderRadius: T.rP, background: c ? comAlfa(c.cor, '28') : T.greenLight,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTitulo,
                }}>{c ? c.emoji : '💚'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: T.fTexto, lineHeight: 1.4 }}>
                    <span style={{ ...umaLinha, flex: 1, minWidth: 0, fontWeight: 700, color: T.text }}>{t.descricao || (c ? c.label : 'Recebimento')}</span>
                    <span style={{ flexShrink: 0, fontWeight: 800, whiteSpace: 'nowrap', color: isGasto ? T.text : T.greenText }}>{isGasto ? '−' : '+'}{fmt(t.valor)}</span>
                  </span>
                  <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: 1.4, fontWeight: 500, color: T.textSec, marginTop: 2 }}>{categoria} · <span style={{ whiteSpace: 'nowrap' }}>{quando}</span></span>
                </span>
              </>
            );
            return (
              <div key={t.id} data-lancamento={t.id} tabIndex={-1} className="linha-do-painel" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderTop: i > 0 ? T.border : 'none' }}>
                {linhaInteira ? (
                  <button aria-label={`Editar ${nome}${nome === categoria ? '' : `, ${categoria}`}, ${isGasto ? 'gasto' : 'entrada'} de ${fmt(t.valor)}, ${quando}`} onClick={() => onEditar && onEditar(t)} style={{
                    flex: 1, minWidth: 0, minHeight: T.toque, padding: 0, border: 'none', background: 'none', cursor: 'pointer',
                    fontFamily: T.font, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
                  }}>
                    {movimento}
                  </button>
                ) : (
                  <>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12 }}>{movimento}</div>
                    <button aria-label={`Editar ${nome}`} onClick={() => onEditar && onEditar(t)} style={{ ...botaoDeLinha, marginRight: -8 }}><Icone nome="lapis" tamanho={18} /></button>
                    <button aria-label={`Excluir ${nome}`} onClick={() => apagarDaLista(t)} style={{ ...botaoDeLinha, marginRight: -8 }}><Icone nome="lixo" tamanho={18} /></button>
                  </>
                )}
              </div>
            );
          })}
          {comDica && (
            <div style={{ padding: '16px 0' }}>{dica}</div>
          )}
        </Card>
      )}
    </>
  );

  // Os cartões que mudam de lugar (só no computador; a ordem é deste aparelho e de cada formato)
  const [ordens, setOrdens] = React.useState(() => ordensRef.current?.ordens ?? lerOrdens({ getItem: lerPreferencia }, uid));
  const [anuncio, setAnuncio] = React.useState('');
  const mudancaRef = React.useRef(null); // onde os cartões estavam, e onde pôr o foco
  const ordem = ordemDoPainel(ordens[formato], formato);
  const presentes = naoComecou || (encerrado && !(stats.totalGastos > 0)) ? ['resumo', 'lista'] : ORDEM_PADRAO; // sem "Gasto por dia"
  const nomesDosCartoes = { resumo: 'Resumo do ciclo', semana: encerrado ? 'Gasto por dia' : 'Esta semana', lista: 'Últimos lançamentos' };
  const mover = (id, lado) => moverCartao(ordem, formato, encerrado, presentes, id, lado);
  const saidasDe = id => LADOS.map(l => l[0]).filter(lado => mover(id, lado));
  const podeOrganizar = computador && presentes.some(id => saidasDe(id).length > 0);
  const organizando = podeOrganizar && modoOrganizar;
  const lugares = () => Object.fromEntries([...telaRef.current.querySelectorAll('[data-cartao]')].map(e => [e.dataset.cartao, e.getBoundingClientRect()]));
  // Cada cartão desliza de onde estava até o lugar dele
  const assentar = antes => telaRef.current.querySelectorAll('[data-cartao]').forEach(e => {
    e.style.transform = '';
    e.classList.remove('assenta');
    const de = antes[e.dataset.cartao], para = e.getBoundingClientRect();
    if (!de || !movimentoLigado() || (Math.abs(de.left - para.left) < 1 && Math.abs(de.top - para.top) < 1)) return;
    e.style.setProperty('--de-x', `${de.left - para.left}px`);
    e.style.setProperty('--de-y', `${de.top - para.top}px`);
    void e.offsetWidth; // para a animação recomeçar
    e.classList.add('assenta');
  });
  // Sem conseguir guardar, a ordem vale enquanto o app estiver aberto (`ordensRef`, do App: trocar de aba não a perde), e o aviso diz isso
  const recusada = () => Boolean(ordensRef.current?.recusadas[formato]);
  const avisarRecusa = () => onAvisar('⚠️ Não foi possível guardar a ordem dos cartões. Ela vale só enquanto o app estiver aberto.', null, null, 6000);
  const mudarOrdem = (nova, foco, texto) => {
    mudancaRef.current = { antes: lugares(), foco };
    const novas = { ...ordens, [formato]: nova }, jaRecusada = recusada();
    setOrdens(novas);
    const guardou = guardarOrdem({ getItem: chave => localStorage.getItem(chave), setItem: (chave, v) => localStorage.setItem(chave, v) }, uid, formato, nova);
    ordensRef.current = { ordens: novas, recusadas: { ...ordensRef.current?.recusadas, [formato]: !guardou } };
    if (!guardou && !jaRecusada) avisarRecusa(); // uma vez, e de novo em "Pronto"
    setAnuncio(texto);
  };
  const alternarModo = () => {
    setModoOrganizar(!organizando);
    if (organizando && recusada()) avisarRecusa();
    telaRef.current.querySelector('[data-organizar]')?.focus({ preventScroll: true }); // pelo voltar, o foco podia estar numa alça que some
    setAnuncio(!organizando ? 'Cada cartão tem botões para mudar de lugar.' : recusada() ? '' : 'Ordem dos cartões guardada.');
  };
  alternarModoRef.current = alternarModo;
  // Sem ter o que organizar (celular, por exemplo), ou ao sair do painel, o modo acaba: não sobra nível no histórico
  React.useEffect(() => { if (modoOrganizar && !podeOrganizar) setModoOrganizar(false); }, [modoOrganizar, podeOrganizar]);
  const porNoLugar = (id, nova) => {
    const colunas = colunasDoPainel(nova, formato, encerrado, presentes), c = colunas.findIndex(x => x.includes(id));
    mudarOrdem(nova, `[data-cartao="${id}"] [data-alca]`, `${nomesDosCartoes[id]}: coluna ${c + 1} de ${colunas.length}, ${colunas[c].indexOf(id) + (c === 0 ? 2 : 1)}º cartão.`);
  };
  React.useLayoutEffect(() => {
    const mudanca = mudancaRef.current;
    mudancaRef.current = null;
    if (!mudanca) return;
    assentar(mudanca.antes);
    const alvo = telaRef.current.querySelector(mudanca.foco);
    alvo?.focus({ preventScroll: true });
    alvo?.scrollIntoView({ block: 'nearest' });
  }, [ordens]);
  const { arrasto, pegar, cancelar } = useArrasto(telaRef, id => presentes.filter(alvo => trocarCartoes(ordem, formato, encerrado, presentes, id, alvo)), (id, alvo) => {
    const nova = alvo && trocarCartoes(ordem, formato, encerrado, presentes, id, alvo);
    if (nova) porNoLugar(id, nova);
    else { assentar(lugares()); setAnuncio(`${nomesDosCartoes[id]} ficou no mesmo lugar.`); }
  });
  React.useEffect(() => cancelar, [formato, organizando, encerrado, presentes.join(), ordem.join()]); // os cartões mudaram no meio do arrasto

  const coluna = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: formato === 'celular' ? 16 : 24 };
  const cartoes = { resumo, semana, lista: <>{movimentos}</> };
  const pesos = juntas ? { resumo: '2 0 auto', semana: encerrado ? 1 : '1 0 auto', lista: 1 } : {}; // os dos cartões: organizar não muda a altura de nenhum
  const naColuna = lista => lista.map(id => (
    <CartaoMovel key={id} id={id} nome={nomesDosCartoes[id]} barra={id === 'resumo' ? 52 : id === 'lista' && recentes.length === 0 ? 64 : 60} organizando={organizando} flex={pesos[id]}
      saidas={organizando ? saidasDe(id) : []} onMover={(qual, lado) => porNoLugar(qual, mover(qual, lado))} onPegar={pegar} arrasto={arrasto}>{cartoes[id]}</CartaoMovel>
  ));
  const [colunaUm, ...outrasColunas] = computador ? colunasDoPainel(ordem, formato, encerrado, presentes) : [[]];
  const listaNoMeio = formato === 'largo' && ordem[0] === 'lista'; // a largura da coluna vai com ela
  const botaoDaFaixa = { minHeight: T.toque, flexShrink: 0, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: T.font, display: 'flex', alignItems: 'center' };

  return (
    <div ref={telaRef} style={{ background: T.bg, minHeight: '100%', ...(organizando && { overflow: 'clip' }) }}>

      {/* A faixa é da marca em qualquer estado. "Editar ciclo" fica em "Conta e ajustes" (a foto; sem login, a engrenagem).
          No computador, a marca e a foto estão no trilho. */}
      <FaixaDoTopo titulo={formato === 'celular' ? 'Hoje Dá' : 'Hoje'} marca={!computador} computador={computador} sobra={computador ? 84 : 96}
        larguraMax={larguraDoConteudo(formato, 'painel')}
        direita={formato === 'celular' ? <>{botaoDaConta}</> : (
          <>
            {organizando
              ? <span style={{ flex: 1, minWidth: 0, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4 }}>Arraste os cartões ou use as setas deles.</span>
              : <><span style={pilulaDaFaixa}>{dataHojeDisplay}</span><span style={pilulaDaFaixa}>{textoDoDiaDoCiclo(stats, state.diasDoMes)}</span></>}
            {organizando && ordem.some((id, i) => id !== ORDEM_PADRAO[i]) && (
              <button onClick={() => mudarOrdem(ORDEM_PADRAO, '[data-organizar]', 'Cartões na ordem padrão.')} style={botaoDaFaixa}><span style={pilulaDaFaixa}>Voltar ao padrão</span></button>
            )}
            {podeOrganizar && (
              <button key="organizar" data-organizar onClick={alternarModo} style={{ ...botaoDaFaixa, marginLeft: organizando ? 0 : 'auto' }}>
                <span style={{ ...pilulaDaFaixa, ...(organizando && { background: '#FFFFFF', color: T.marcaTexto }) }}>{organizando ? 'Pronto' : 'Organizar'}</span>
              </button>
            )}
            <span aria-live="polite" style={SO_PARA_LEITOR}>{anuncio}</span>
          </>
        )}
        abaixo={formato === 'celular' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: T.fTexto, fontWeight: 700 }}>{dataHojeDisplay}</span>
            <span style={pilulaDaFaixa}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: T.acento }} />
              {textoDoDiaDoCiclo(stats, state.diasDoMes)}
            </span>
          </div>
        )} />

      {/* O primeiro bloco sobe sobre a faixa */}
      {formato === 'celular' ? (
        <div style={{ ...coluna, position: 'relative', marginTop: -80, padding: '0 16px 32px' }}>
          {avisosDoNumero}{cartaoDoDia}{botoesDoDia}{avisoDeBackup}{!naoComecou && semana}{resumo}{movimentos}
        </div>
      ) : (
        <div style={{ position: 'relative', marginTop: -68, padding: `0 ${formato === 'largo' ? 36 : 24}px calc(32px + env(safe-area-inset-bottom))` }}>
          <div style={{
            display: 'grid', gap: 24, maxWidth: larguraDoConteudo(formato, 'painel') ?? 'none', margin: '0 auto',
            gridTemplateColumns: listaNoMeio ? 'clamp(340px, 32%, 400px) min((100% - 48px - clamp(340px, 32%, 400px)) / 2, 520px) minmax(0, 1fr)' : formato === 'largo' ? 'clamp(340px, 32%, 400px) minmax(0, 1fr) min((100% - 48px - clamp(340px, 32%, 400px)) / 2, 520px)' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: juntas ? 'stretch' : 'start',
            ...(juntas && { minHeight: `min(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px, ${tetoDoPainel}px)` }),
          }}>
            <div style={coluna}>{avisosDoNumero}{cartaoDoDia}{avisoDeBackup}{naColuna(colunaUm)}</div>
            {outrasColunas.map((lista, i) => <div key={i} style={coluna}>{naColuna(lista)}</div>)}
          </div>
        </div>
      )}

      {contaAberta && !semDia && (
        <CalculationBreakdownSheet
          stats={stats}
          gastosHoje={gastosHoje}
          entradasHoje={entradasHoje}
          cor={corDoNumero}
          onClose={onFecharConta}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 3/4 — Registrar gasto / Adicionar extra (+ Editar)
// ═══════════════════════════════════════════════════════════════
// Um segundo "voltar" sem tocar na página sai do app (o Chrome não deixa segurar): o navegador confirma antes.
function useSegurarSaida(porSalvar) {
  React.useEffect(() => {
    if (!porSalvar) return;
    const segurar = e => { e.preventDefault(); e.returnValue = true; }; // returnValue: navegadores mais antigos
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [porSalvar]);
}

const BOTAO_DA_PERGUNTA = {
  minHeight: T.toque, padding: '0 16px', borderRadius: T.rPilula, border: 'none', color: '#FFFFFF',
  fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
};

const BOTAO_CONTINUAR = { ...BOTAO_DA_PERGUNTA, background: T.card, color: T.marcaTexto, border: `1px solid ${T.marca}` };
const BOTAO_DESCARTAR = { ...BOTAO_DA_PERGUNTA, background: T.redText };

// "Sair sem salvar?", sob o título do lançamento e do "Editar ciclo"
function PerguntaDeSaida({ texto, emJanela, role, children }) {
  // Quase sem altura, a janela rola inteira: a pergunta, no alto, precisa voltar à vista
  const perguntaRef = React.useRef(null);
  React.useEffect(() => { perguntaRef.current.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={perguntaRef} role={role} className="fade-in" style={{
      background: T.yellowLight, color: T.yellowText, padding: `8px ${emJanela ? 24 : 16}px`, borderBottom: `1px solid ${comAlfa(T.yellow, '66')}`,
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    }}>
      <span style={{ flex: '1 0 auto', fontSize: T.fTexto, fontWeight: 700 }}>{texto}</span>
      <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>{children}</div>
    </div>
  );
}

// Só para o leitor de tela.
const SO_PARA_LEITOR = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' };

// `emJanela`: fora do celular, o mesmo formulário numa Janela sobre a tela de onde a pessoa saiu. O App decide,
// e o que foi digitado mora aqui: continua quando a janela do navegador muda de tamanho.
function TelaEntrada({ state, tipo, onSalvar, onVoltar, voltarRef, initialData = null, minDate = null, emJanela = false, onExcluir }) {
  const { baixo } = useLayout();
  const tipoValido = (tipo === 'gasto' || tipo === 'extra') ? tipo : 'gasto';
  const isGasto = tipoValido === 'gasto';
  const isEdit  = !!initialData;
  const [valor, setValor]       = React.useState(initialData ? initialData.valor : 0);
  const [desc, setDesc]         = React.useState(initialData ? (initialData.descricao || '') : '');
  const [categoria, setCategoria] = React.useState(
    isGasto ? (initialData?.categoria || lerPreferencia(SK_LAST_CAT) || 'alimentacao') : 'outros'
  );
  const [incomeCategoria, setIncomeCategoria] = React.useState(
    !isGasto ? (initialData?.categoria || lerPreferencia(SK_LAST_INCOME_CAT) || 'outros_e') : 'outros_e'
  );
  const [saved, setSaved]       = React.useState(false);
  const [confirmSaida, setConfirmSaida] = React.useState(false);
  const [confirmExclusao, setConfirmExclusao] = React.useState(false);
  const voltaRef = React.useRef(null); // a volta marcada para depois de "Pronto, anotado"
  React.useEffect(() => () => clearTimeout(voltaRef.current), []); // já saiu: ela fecharia o próximo formulário

  const todayStr = fmtDateKey(hojeDoApp());
  const [dataLancamento, setDataLancamento] = React.useState(
    initialData?.data ? fmtDateKey(initialData.data) : todayStr
  );

  const atual = { valor, descricao: desc, categoria: isGasto ? categoria : incomeCategoria, data: dataLancamento };
  const inicial = React.useRef(atual); // o formulário como abriu

  function handleBack() {
    const destino = saidaDoFormulario({ editando: isEdit, inicial: inicial.current, atual, perguntando: confirmSaida, salvo: saved, excluindo: confirmExclusao });
    if (destino === 'perguntar') setConfirmSaida(true);
    else if (destino === 'desistirDeExcluir') desistirDeExcluir();
    else if (destino === 'sair') onVoltar();
  }
  const formRef = React.useRef(null); // só na janela
  function continuar() {
    setConfirmSaida(false);
    formRef.current?.querySelector('[data-foco-inicial]')?.focus(); // na janela, o botão some com o foco; no celular não há campo
  }
  // O voltar do navegador (no App) usa sempre o handleBack da última renderização.
  React.useLayoutEffect(() => {
    voltarRef.current = handleBack;
    return () => { voltarRef.current = null; };
  });

  const porSalvar = confirmSaida || saidaDoFormulario({ editando: isEdit, inicial: inicial.current, atual, salvo: saved }) === 'perguntar';
  useSegurarSaida(porSalvar);

  const outroDia = dataLancamento !== todayStr;

  function salvar() {
    if (saved || !valor || valor <= 0) return;
    setConfirmSaida(false);
    setConfirmExclusao(false);
    // Recusado (edição sem internet, aparelho que não grava): o formulário fica como está.
    if (onSalvar({ valor, descricao: desc.trim(), categoria: isGasto ? categoria : incomeCategoria, dataLancamento }) === false) return;
    haptic('success');
    try { localStorage.setItem(isGasto ? SK_LAST_CAT : SK_LAST_INCOME_CAT, atual.categoria); } catch {}
    setSaved(true);
    voltaRef.current = setTimeout(() => { setSaved(false); onVoltar(tipoValido); }, 350);
  }

  // Na janela, com o foco fora de um campo: Enter lança (na categoria já marcada, em vez de acioná-la) e um número vai
  // para o valor. O foco passa para o campo antes de o navegador escrever, e a tecla entra por lá, uma vez só.
  function teclaNaJanela(e) {
    if (e.defaultPrevented) return; // o campo já tratou
    const tecla = teclaDoValor(e, focoDoElemento(e.target));
    if (!tecla) return;
    if (tecla === 'confirmar') {
      e.preventDefault();
      salvar();
      return;
    }
    const campo = formRef.current.querySelector('[data-foco-inicial]');
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }
  // fim de teclaNaJanela

  const categorias = isGasto ? CATS : INCOME_CATS;
  const escolhida = isGasto ? getCat(categoria) : getIncomeCat(incomeCategoria);
  const escolher = isGasto ? setCategoria : setIncomeCategoria;
  const semValor = !valor || valor <= 0;
  // Ao lado de "Categoria", numa linha que já existe: aparece e muda sem mover nada
  const planejado = isGasto && avisoDoPlanejado(state, { id: initialData?.id, categoria, valor, data: dataEditadaISO(initialData?.data, dataLancamento) });
  const descricaoDoPlanejado = planejado ? 'planejado-da-categoria' : undefined;
  const cabecaDaCategoria = (
    <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}>
      <span id="rotulo-categoria" style={ROTULO_DE_CAMPO}>Categoria</span>
      {planejado && (
        <span id="planejado-da-categoria" style={{ ...ROTULO_DE_CAMPO, display: 'flex', alignItems: 'center', gap: 8, fontWeight: planejado.acima ? 700 : 600, color: planejado.acima ? T.text : T.marcaTexto }}>
          {planejado.acima && <span aria-hidden="true" style={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', background: T.acento }} />}
          {planejado.texto}
        </span>
      )}
      {/* Falado uma vez, quando passa: sem o valor, o texto não muda a cada algarismo */}
      <span role="status" style={SO_PARA_LEITOR}>{planejado?.acima ? `${escolhida.label}: acima do planejado` : ''}</span>
    </div>
  );

  const titulo = isEdit ? 'Editar lançamento' : (isGasto ? 'Quanto você gastou?' : 'Quanto entrou?');
  const oQueFoi = isGasto ? 'O que foi? (opcional)' : 'De onde veio? (opcional)';

  const pergunta = confirmSaida && (
    <PerguntaDeSaida role="alert" texto={isEdit ? 'Descartar as alterações?' : 'Sair sem salvar?'} emJanela={emJanela}>
      <button type="button" onClick={continuar} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={() => onVoltar()} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
  const dica = !isGasto && !isEdit && (
    <div style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.4 }}>
      Entrada extra durante o ciclo — amplia seu saldo disponível
    </div>
  );
  const botoesDasCategorias = categorias.map(c => {
    const sel = escolhida.id === c.id;
    return (
      <button key={c.id} data-escolha aria-pressed={sel} onClick={() => { escolher(c.id); haptic('light'); }} style={{
        height: emJanela ? 68 : 60, padding: '0 4px', borderRadius: T.rP, border: sel ? `2px solid ${c.cor}` : T.border,
        background: sel ? comAlfa(c.cor, '1F') : T.card, color: sel ? T.text : T.textSec, cursor: 'pointer',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
        fontSize: T.fPeq, fontWeight: sel ? 800 : 600, lineHeight: 1.25, fontFamily: T.font,
      }}>
        <span aria-hidden="true" style={{ fontSize: T.fTela, lineHeight: 1 }}>{c.emoji}</span>
        {c.label}
      </button>
    );
  });
  const campoDaDescricao = (
    <input
      id="campo-descricao"
      value={desc}
      onChange={e => setDesc(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); salvar(); } }}
      placeholder={oQueFoi}
      maxLength={40}
      enterKeyHint="done"
      aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}
      {...(emJanela && { placeholder: undefined, 'aria-label': undefined })} // o texto está no rótulo, em cima
      style={{
        display: 'block', width: '100%', minHeight: 52, padding: '0 16px', borderRadius: T.rP, border: T.border,
        background: T.card, color: T.text, fontSize: T.fTexto, fontWeight: 500, fontFamily: T.font,
      }}
    />
  );
  const campoDaData = (
    <>
      <NativeDatePicker
        label="Data do lançamento"
        value={dataLancamento}
        onChange={setDataLancamento}
        minValue={minDate && minDate <= todayStr ? minDate : undefined}
        maxValue={todayStr}
        emLinha={emJanela}
        curto={!emJanela}
      />
      {emJanela && outroDia && (
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <span style={{ display: 'inline-block', fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.25, color: T.marcaTexto, background: T.marcaClara, padding: '4px 12px', borderRadius: T.rPilula }}>
            Outro dia
          </span>
        </div>
      )}
    </>
  );
  const estiloDoConfirmar = {
    borderRadius: T.rPilula, border: 'none', cursor: semValor ? 'default' : 'pointer',
    background: saved ? T.greenText : semValor ? T.bgAlt : T.gradBotao,
    color: semValor ? T.textTer : '#FFFFFF', boxShadow: saved || semValor ? 'none' : T.sombraBotao,
    fontSize: T.fForte, fontWeight: 800, fontFamily: T.font,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const textoDoConfirmar = saved ? <><Icone nome="ok" tamanho={18} cor="#FFFFFF" /> Pronto, anotado</> : (isEdit ? 'Salvar alteração' : 'Confirmar');

  // Excluir mora aqui, longe do que se toca para salvar, e pergunta antes. Depois ainda há o "Desfazer".
  const excluirRef = React.useRef(null);
  const perguntouEm = React.useRef(0); // na pergunta, um toque antes de meio segundo é o segundo de um toque duplo
  function perguntarSeExclui(e) {
    haptic('light');
    perguntouEm.current = e.timeStamp;
    setConfirmSaida(false); // uma pergunta de cada vez
    setConfirmExclusao(true);
  }
  function desistirDeExcluir() {
    setConfirmExclusao(false);
    requestAnimationFrame(() => excluirRef.current?.focus());
  }
  const botaoExcluir = isEdit && onExcluir && !confirmExclusao && (
    <button ref={excluirRef} type="button" disabled={saved} onClick={perguntarSeExclui} style={{
      minHeight: 48, padding: '0 16px', border: 'none', borderRadius: T.rPilula, background: 'none', color: T.redText,
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
      ...(emJanela ? { marginLeft: -16, marginRight: 'auto' } : { width: 'fit-content', margin: '0 auto' }),
    }}><Icone nome="lixo" tamanho={20} /> {emJanela ? 'Excluir' : 'Excluir lançamento'}</button>
  );
  const perguntaDeExcluir = isEdit && onExcluir && confirmExclusao && (
    <div role="group" aria-labelledby="pergunta-excluir" className="fade-in"
      onClickCapture={e => { if (e.timeStamp - perguntouEm.current < 500) e.stopPropagation(); }} style={{
      width: '100%', padding: '8px 8px 8px 16px', borderRadius: T.rP, background: T.redLight, color: T.redText,
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    }}>
      <span id="pergunta-excluir" style={{ flex: '1 0 auto', fontSize: T.fTexto, fontWeight: 700 }}>Excluir este lançamento?</span>
      <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
        <button type="button" autoFocus onClick={desistirDeExcluir} style={{ ...BOTAO_DA_PERGUNTA, background: T.card, color: T.text, border: T.border }}>Cancelar</button>
        <button type="button" onClick={onExcluir} style={{ ...BOTAO_DA_PERGUNTA, background: T.redText }}>Excluir</button>
      </div>
    </div>
  );

  if (emJanela) return (
    <Janela titulo={titulo} onFechar={handleBack} onTecla={teclaNaJanela} largura={600} abaixo={pergunta} rodape={
      perguntaDeExcluir || <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {botaoExcluir}
        <button onClick={handleBack} style={{
          height: 52, padding: '0 24px', border: 'none', borderRadius: T.rPilula, background: 'none', color: T.marcaTexto,
          fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
        }}>Cancelar</button>
        <button onClick={salvar} disabled={saved || semValor} aria-describedby={descricaoDoPlanejado} style={{ ...estiloDoConfirmar, height: 52, minWidth: 168, padding: '0 24px' }}>{textoDoConfirmar}</button>
      </div>
    }>
      <div ref={formRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {dica}
        <div>
          <span style={ROTULO_DE_CAMPO}>Valor</span>
          <CampoDeValor value={valor} onChange={setValor} onConfirmar={salvar} />
        </div>
        <div role="group" aria-labelledby="rotulo-categoria" aria-describedby={descricaoDoPlanejado}>
          {cabecaDaCategoria}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${isGasto ? 6 : 5}, minmax(0, 1fr))`, gap: 8 }}>{botoesDasCategorias}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <div>
            <label htmlFor="campo-descricao" style={ROTULO_DE_CAMPO}>{oQueFoi}</label>
            {campoDaDescricao}
          </div>
          <div>{campoDaData}</div>
        </div>
      </div>
    </Janela>
  );

  return (
    <div style={{ background: T.bg, minHeight: '100%', display: 'flex', flexDirection: 'column' }} className="screen-enter">
      <ScreenHeader
        title={titulo}
        onBack={handleBack}
        abaixo={pergunta}
      />
      <div className="campos" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>

        {dica && <div style={{ padding: '16px 16px 0', textAlign: 'center' }}>{dica}</div>}
        <MoneyInput value={valor} onChange={setValor} onConfirmar={salvar} onVoltar={handleBack} />

        <div role="group" aria-labelledby="rotulo-categoria" aria-describedby={descricaoDoPlanejado} style={{ padding: '12px 16px 0' }}>
          {cabecaDaCategoria}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {botoesDasCategorias}
          </div>
        </div>

        {/* O que foi e o dia, à vista sem rolar; no celular estreito, um embaixo do outro */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '12px 16px 0' }}>
          <div style={{ flex: '999 1 200px', minWidth: 0 }}>{campoDaDescricao}</div>
          <div style={{ flex: '1 0 auto' }}>{campoDaData}</div>
        </div>

        {(botaoExcluir || perguntaDeExcluir) && <div style={{ padding: '12px 16px 0' }}>{botaoExcluir || perguntaDeExcluir}</div>}

        <div style={{ flex: 1, minHeight: 16 }} />

        {/* Preso ao pé da tela, para confirmar sem rolar; em tela baixa tomaria o lugar das teclas */}
        <div className="pe" style={{ padding: '8px 16px calc(16px + env(safe-area-inset-bottom))', ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1, background: T.bg }) }}>
          {!baixo && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1, background: T.sep }} />}
          <button onClick={salvar} disabled={saved || semValor} aria-describedby={descricaoDoPlanejado} style={{
            ...estiloDoConfirmar, width: '100%', height: 56,
          }}>
            {textoDoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 5 — Histórico
// ═══════════════════════════════════════════════════════════════
// `memoria`: a busca e o filtro, para a volta da edição encontrar a mesma lista (no celular, a tela é outra)
function TelaHistorico({ state, onExcluir, onEditar, botaoDaConta = null, memoria }) {
  const { transacoes, ciclosAnteriores = [] } = state;
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular';
  const largo = formato === 'largo';
  const aoLado = largo && transacoes.length > 0 && larguraDaGrade(largura) >= 1360; // totais e ciclos anteriores numa coluna, e a tabela com a altura toda
  const [expandido, setExpandido] = React.useState(null);
  const [busca, setBusca] = React.useState(memoria.current?.busca ?? '');
  const [confirmandoId, setConfirmandoId] = React.useState(null);
  const [filtroTipo, setFiltroTipo] = React.useState(memoria.current?.filtroTipo ?? 'todos');
  React.useEffect(() => { memoria.current = { busca, filtroTipo }; }, [busca, filtroTipo]);
  const telaRef = React.useRef(null);
  const buscaRef = React.useRef(null);
  const vazioRef = React.useRef(null);
  const focarRef = React.useRef(null); // o lançamento apagado e o vizinho dele: { id, vizinho }

  const acoesRef = React.useRef(null); // a lista fica pronta de um desenho para o outro, e as funções do App mudam
  acoesRef.current = { onExcluir, onEditar };

  // Com centenas de lançamentos, a letra aparece no campo na hora e a lista vem em seguida
  const query = React.useDeferredValue(busca).trim();
  const { dias, emOrdem } = React.useMemo(() => {
    const transacoesFiltradas = (() => {
      let res = filtroTipo === 'gastos'   ? transacoes.filter(t => t.tipo === 'gasto')
              : filtroTipo === 'entradas' ? transacoes.filter(t => t.tipo === 'extra')
              : transacoes;
      if (!query) return res;
      return res.filter(t => {
        const cat = t.tipo === 'gasto' ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
        return combinaComBusca({ descricao: t.descricao, categoria: cat?.label, valor: t.valor }, query);
      });
    })();

    const grupos = {};
    transacoesFiltradas.forEach(t => {
      const d = fmtDateKey(t.data);
      if (!grupos[d]) grupos[d] = [];
      grupos[d].push(t);
    });
    Object.values(grupos).forEach(items => items.sort((a, b) => b.data.localeCompare(a.data)));
    const dias = Object.entries(grupos).sort(([a], [b]) => b.localeCompare(a));
    return { dias, emOrdem: dias.flatMap(([, items]) => items) };
  }, [transacoes, filtroTipo, query]);

  // Os totais são os do painel. O que está fora do ciclo continua na lista, marcado, para a soma fechar.
  const stats = calcStats(state);
  const hojeKey = fmtDateKey(hojeDoApp());
  const doCiclo = React.useMemo(() => new Set(lancamentosDoCiclo(state)), [state, hojeKey]);

  function apagar(t) {
    haptic('light');
    if (acoesRef.current.onExcluir(t.id) === false) return; // clique repetido
    const i = emOrdem.indexOf(t);
    focarRef.current = { id: t.id, vizinho: (emOrdem[i + 1] || emOrdem[i - 1])?.id };
    setExpandido(null);
    setConfirmandoId(null);
  }
  // O botão usado para apagar some com a linha: o foco vai para ela, se ficou, ou para a vizinha. Na tabela, para a
  // linha em si: num botão, o Enter ainda apertado o acionaria.
  React.useEffect(() => {
    const alvo = focarRef.current;
    focarRef.current = null;
    if (!alvo || document.activeElement !== document.body) return;
    const linhas = [...telaRef.current.querySelectorAll('[data-lancamento]')];
    const achar = id => linhas.find(e => e.dataset.lancamento === String(id));
    (achar(alvo.id) || achar(alvo.vizinho) || vazioRef.current)?.focus();
  });

  const doLancamento = t => {
    const isGasto = t.tipo === 'gasto';
    const cat = isGasto ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
    return {
      nome: t.descricao || (cat ? cat.label : 'Recebimento'),
      categoria: cat ? cat.label : 'Entrada', cor: cat ? cat.cor : T.green, emoji: cat ? cat.emoji : '💚',
      hora: temHoraReal(t.data) ? fmtTime(t.data) : '',
      valor: `${isGasto ? '−' : '+'}${fmt(t.valor)}`, corDoValor: isGasto ? T.text : T.greenText,
      fora: !doCiclo.has(t),
    };
  };
  const emojiDe = ({ cor, emoji }, tamanho) => (
    <span aria-hidden="true" style={{
      width: tamanho, height: tamanho, flexShrink: 0, borderRadius: T.rP, background: comAlfa(cor, '28'),
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: tamanho < 40 ? T.fForte : T.fTitulo,
    }}>{emoji}</span>
  );
  const umaLinha = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const foraDoCiclo = <strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Fora do ciclo</strong>;

  // ── Blocos da tela ──

  // Lado a lado; com valores que não cabem, um embaixo do outro
  const totais = (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: computador ? 8 : 12 }}>
      {[['Gasto total', stats.totalGastos, T.text], ['Entradas', stats.totalEntradas, T.greenText]].map(([rotulo, valor, cor]) => (
        <div key={rotulo} style={{
          flex: '1 1 0', minWidth: 'max-content', border: T.border,
          ...(computador ? { padding: '8px 12px', borderRadius: T.rP, background: T.bgSuave } : { padding: 16, borderRadius: T.rM, background: T.card, boxShadow: T.sombraAlta }),
        }}>
          <div style={{ fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>{rotulo}</div>
          <div style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.4, letterSpacing: -0.4, color: cor }}>{fmt(valor)}</div>
        </div>
      ))}
    </div>
  );

  const filtros = (
    <div role="group" aria-label="Filtrar lançamentos" style={{ display: 'flex', flexShrink: 0, ...(computador ? { gap: 4, padding: 4, borderRadius: T.rM, background: T.bgAlt } : { gap: 8 }) }}>
      {[
        { id: 'todos',    label: 'Todos'    },
        { id: 'gastos',   label: 'Gastos'   },
        { id: 'entradas', label: 'Entradas' },
      ].map(f => {
        const ativo = filtroTipo === f.id;
        return (
          <button key={f.id} aria-pressed={ativo} onClick={() => { setFiltroTipo(f.id); setExpandido(null); }} style={{
            height: T.toque, cursor: 'pointer', fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font,
            ...(computador
              ? { padding: `0 ${largo ? 24 : 16}px`, border: 'none', borderRadius: T.rM, background: ativo ? T.card : 'none', color: ativo ? T.text : T.textSec, boxShadow: ativo ? T.sombra : 'none' }
              : { padding: '0 16px', border: ativo ? `1px solid ${T.marcaTexto}` : T.border, borderRadius: T.rPilula, background: ativo ? T.marcaTexto : T.card, color: ativo ? '#FFFFFF' : T.textSec }),
          }}>{f.label}</button>
        );
      })}
    </div>
  );

  const campoDeBusca = (
    <div className="campo" style={{
      height: 52, display: 'flex', alignItems: 'center', gap: 12, padding: `0 ${busca ? 4 : 16}px 0 16px`, borderRadius: T.rM, background: T.card,
      border: busca ? `1px solid ${T.marca}` : T.border, ...(computador && { flex: '0 1 440px', minWidth: 0 }),
    }}>
      <span style={{ display: 'flex', flexShrink: 0, color: busca ? T.marcaTexto : T.textSec }}><Icone nome="busca" tamanho={18} /></span>
      <input
        ref={buscaRef} className="campo-interno"
        value={busca}
        onChange={e => { setBusca(e.target.value); setExpandido(null); }}
        placeholder="Nome, categoria ou valor"
        aria-label="Buscar lançamentos"
        style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, border: 'none', background: 'none', textOverflow: 'ellipsis', fontSize: T.fTexto, fontWeight: 500, fontFamily: T.font, color: T.text }}
      />
      {busca && (
        <button onClick={() => { setBusca(''); buscaRef.current.focus(); }} aria-label="Limpar busca" style={{
          width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.textSec, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}><Icone nome="fechar" tamanho={18} /></button>
      )}
    </div>
  );

  // Com busca ou filtro, quanto somam os que aparecem: os totais de cima continuam sendo os do ciclo
  const filtrando = Boolean(query) || filtroTipo !== 'todos';
  const soma = (
    <p aria-live="polite" style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.text, ...(filtrando && emOrdem.length > 0 && { padding: computador ? '16px 12px 0' : '12px 4px 0' }) }}>
      {filtrando && emOrdem.length > 0 && textoDaSoma(somaDaLista(emOrdem))}
    </p>
  );

  const aviso = (icone, titulo, texto, flutua) => {
    const desenho = <div style={{ width: 48, height: 48, margin: '0 auto 12px', borderRadius: '50%', background: T.marcaClara, color: T.marcaTexto, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome={icone} /></div>;
    return (
    <div ref={vazioRef} tabIndex={-1} data-lista-vazia style={{ textAlign: 'center', padding: '40px 20px' }}>
      {flutua ? <Flutua chave="histórico vazio">{desenho}</Flutua> : desenho}
      <div style={{ fontSize: T.fForte, fontWeight: 800, color: T.text }}>{titulo}</div>
      <div style={{ fontSize: T.fTexto, lineHeight: 1.5, color: T.textSec, marginTop: 4 }}>{texto}</div>
    </div>
    );
  };
  const semMovimentos = <Card>{aviso('carteira', 'Nenhum lançamento ainda', <>Use os botões na tela principal<br/>para registrar gastos ou entradas.</>, true)}</Card>;
  const nadaEncontrado = aviso('busca', 'Nada encontrado', 'Tente outro nome, categoria ou valor.');

  // Ciclos arquivados, do mais novo para o mais antigo. Não abrem nada.
  const blocosDosCiclos = [...ciclosAnteriores].reverse().map((c, i) => {
    const positivo = (c.saldoFinal || 0) >= 0;
    return (
      <div key={i} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: computador ? 8 : 16, border: T.border, lineHeight: 1.4,
        ...(computador
          ? { flex: aoLado ? 'none' : '1 0 auto', maxWidth: 440, padding: '8px 12px', borderRadius: T.rP, background: T.bgSuave, whiteSpace: 'nowrap' }
          : { padding: '12px 16px', borderRadius: T.rM, background: T.card }),
      }}>
        <div>
          <div style={{ fontSize: computador ? T.fPeq : T.fTexto, fontWeight: 800, color: T.text }}>{c.dataInicio ? diaCurto(inicioDoCiclo(c.dataInicio)) : '?'} – {c.dataFim ? diaCurto(c.dataFim, true) : '?'}</div>
          <div style={{ fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>
            {contar(gastosDoArquivado(c), 'gasto', 'gastos')} · {fmt(c.valorMensal / Math.max(1, c.diasDoMes))}/dia
          </div>
        </div>
        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          <div style={{ fontSize: T.fTexto, fontWeight: 800, color: positivo ? T.greenText : T.redText }}>{positivo ? '+' : '−'}{fmt(Math.abs(c.saldoFinal || 0))}</div>
          <div style={{ fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>saldo final</div>
        </div>
      </div>
    );
  });

  // ── Celular: um cartão por dia ──
  const botaoDaLinha = {
    flex: 1, minWidth: 0, minHeight: T.toque, padding: '0 8px', borderRadius: T.rP, border: `1px solid ${T.marcaMedia}`, background: T.card, color: T.marcaTexto, cursor: 'pointer',
    fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, lineHeight: 1.25, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const listaPorDia = () => dias.map(([key, items]) => {
    const { gastos, entradas } = somaDaLista(items);
    return (
    <section key={key}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px', margin: '16px 4px 8px', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.textSec }}>
        <h2 style={{ fontSize: T.fTexto, fontWeight: 700 }}>{fmtDateLabel(items[0].data)}</h2>
        <span style={{ display: 'flex', gap: 12, whiteSpace: 'nowrap' }}>
          {entradas > 0 && <span style={{ color: T.greenText }}>+{fmt(entradas)}</span>}
          {gastos > 0 && <span>−{fmt(gastos)}</span>}
        </span>
      </div>
      <Card style={{ borderRadius: T.rM, padding: '0 16px', boxShadow: 'none' }}>
        {items.map((t, i) => {
          const l = doLancamento(t);
          const aberto = expandido === t.id;
          const colado = i === 0 || aberto || expandido === items[i - 1].id; // sem traço junto da linha aberta
          return (
            <div key={t.id}>
              <div style={{ height: 1, background: colado ? 'transparent' : T.sep }} />
              <div style={{ margin: aberto ? '4px -8px' : '0 -8px', borderRadius: T.rM, background: aberto ? T.marcaClara : 'none', boxShadow: aberto ? `0 0 0 1px ${T.marcaMedia}` : 'none' }}>
                <button data-lancamento={t.id} aria-expanded={aberto}
                  onClick={() => { haptic('light'); setExpandido(aberto ? null : t.id); setConfirmandoId(null); }}
                  style={{
                    width: '100%', minHeight: 52, padding: '8px', border: 'none', borderRadius: T.rM, background: 'none', cursor: 'pointer', outlineOffset: -3,
                    fontFamily: T.font, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
                  }}>
                  {emojiDe(l, 36)}
                  <span style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
                    <span style={{ ...umaLinha, display: 'block', fontSize: T.fTexto, fontWeight: 700, color: T.text }}>{l.nome}</span>
                    <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>{l.categoria}{l.hora && <> <span style={{ whiteSpace: 'nowrap' }}>· {l.hora}</span></>}{l.fora && <> · {foraDoCiclo}</>}</span>
                  </span>
                  <span style={{ flexShrink: 0, fontSize: T.fTexto, fontWeight: 800, whiteSpace: 'nowrap', color: l.corDoValor }}>{l.valor}</span>
                  <span style={{ display: 'flex', flexShrink: 0, color: aberto ? T.marcaTexto : T.textSec }}><Icone nome={aberto ? 'cima' : 'baixo'} tamanho={18} /></span>
                </button>
                {aberto && (
                  <div className="fade-in" style={{ display: 'flex', gap: 8, padding: '0 8px 8px' }}>
                    {confirmandoId !== t.id ? (
                      <>
                        <button onClick={() => { haptic('light'); acoesRef.current.onEditar(t); }} style={botaoDaLinha}><Icone nome="lapis" tamanho={18} /> Editar</button>
                        <button onClick={() => { haptic('light'); setConfirmandoId(t.id); }} style={{ ...botaoDaLinha, color: T.redText }}><Icone nome="lixo" tamanho={18} /> Excluir</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => { haptic('light'); setConfirmandoId(null); }} style={{ ...botaoDaLinha, color: T.textSec }}>Cancelar</button>
                        <button onClick={() => apagar(t)} style={{ ...botaoDaLinha, flex: 2, border: 'none', background: T.redText, color: '#FFFFFF' }}><Icone nome="lixo" tamanho={18} /> Confirmar exclusão</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </Card>
    </section>
    );
  });

  // ── Computador: uma tabela só. No `trilho`, a hora e a categoria ficam na segunda linha ──
  const titulo = { height: 40, padding: '0 12px', textAlign: 'left', fontSize: T.fPeq, fontWeight: 700, color: T.textSec, borderBottom: T.border };
  const celula = { height: 52, padding: '4px 12px', fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.text, borderBottom: T.border };
  const segundaLinha = { ...umaLinha, display: 'block', fontSize: T.fPeq, fontWeight: 500, color: T.textSec };
  const botaoDaTabela = { width: T.toque, height: T.toque, padding: 0, border: 'none', borderRadius: T.rP, color: T.textSec, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', verticalAlign: 'middle' };
  const nomes = transacoes.map(t => doLancamento(t).nome);
  const larguraDaColuna = aoLado ? descricaoNaTabelaLarga(nomes, larguraDaGrade(largura) - 340 - 24 - 48) : largo ? larguraDaDescricao(nomes) : undefined; // de todos: a busca não a move
  const tabela = () => (
    <table aria-label="Lançamentos do ciclo" className="tabela" style={{ width: '100%', marginTop: 12, tableLayout: 'fixed', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th scope="col" style={{ ...titulo, width: largo ? 200 : 132 }}>Data</th>
          <th scope="col" style={{ ...titulo, width: larguraDaColuna }}>Descrição</th>
          {largo && <th scope="col" style={titulo}>Categoria</th>}
          <th scope="col" style={{ ...titulo, width: largo ? 168 : 128, textAlign: 'right' }}>Valor</th>
          <th scope="col" style={{ ...titulo, width: 104, textAlign: 'right' }}>Ações</th>
        </tr>
      </thead>
      <tbody>
        {emOrdem.map(t => {
          const l = doLancamento(t);
          const { nome } = l;
          const dia = <strong style={{ fontWeight: 700 }}>{fmtDateLabel(t.data)}</strong>;
          return (
            <tr key={t.id} data-lancamento={t.id} tabIndex={-1}>
              <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                {largo ? <>{dia}{l.hora && <span style={{ color: T.textSec }}> · {l.hora}</span>}</> : <>{dia}{l.hora && <span style={segundaLinha}>{l.hora}</span>}</>}
              </td>
              <td style={celula}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {emojiDe(l, 32)}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ ...umaLinha, display: 'block', fontWeight: 700 }}>{nome}</span>
                    {(!largo || l.fora) && <span style={segundaLinha}>{!largo && l.categoria}{!largo && l.fora && ' · '}{l.fora && foraDoCiclo}</span>}
                  </span>
                </div>
              </td>
              {largo && (
                <td style={celula}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, flexShrink: 0, background: l.cor }} />
                    <span style={umaLinha}>{l.categoria}</span>
                  </span>
                </td>
              )}
              <td style={{ ...celula, paddingLeft: 0, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 800, color: l.corDoValor }}>{l.valor}</td>
              <td style={{ ...celula, padding: '0 8px', whiteSpace: 'nowrap' }}>
                <button aria-label={`Editar ${nome}`} onClick={() => { haptic('light'); acoesRef.current.onEditar(t); }} style={botaoDaTabela}><Icone nome="lapis" tamanho={18} /></button>
                <button aria-label={`Excluir ${nome}`} onClick={() => apagar(t)} style={botaoDaTabela}><Icone nome="lixo" tamanho={18} /></button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const lista = React.useMemo(() => computador ? tabela() : listaPorDia(), [emOrdem, doCiclo, expandido, confirmandoId, formato, hojeKey, larguraDaColuna]);

  const temMovimentos = transacoes.length > 0;
  const temCiclos = ciclosAnteriores.length > 0;

  return (
    <div ref={telaRef} style={{ background: T.bg, minHeight: '100%' }}>
      <FaixaDoTopo titulo="Histórico" computador={computador} sobra={computador ? 84 : 64} larguraMax={larguraDoConteudo(formato, 'historico')}
        direita={computador ? <PilulasDoCiclo state={state} stats={stats} /> : <>{botaoDaConta}</>} abaixo={!computador && <PilulasDoCiclo state={state} stats={stats} emLinha />} />

      {/* O primeiro bloco sobe sobre a faixa. No celular e no `trilho`, o fim da tela sobra embaixo do aviso de baixo. */}
      {!computador ? (
        <div style={{ position: 'relative', marginTop: -48, padding: '0 16px 80px' }}>
          {temMovimentos ? (
            <>
              {totais}
              <div style={{ margin: '16px 0 12px' }}>{filtros}</div>
              {campoDeBusca}
              {soma}{emOrdem.length ? lista : nadaEncontrado}
            </>
          ) : semMovimentos}
          {temCiclos && (
            <section>
              <h2 style={{ margin: '28px 4px 8px', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.textSec }}>Ciclos anteriores</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{blocosDosCiclos}</div>
            </section>
          )}
        </div>
      ) : (
        <div style={{ position: 'relative', marginTop: -68, padding: `0 ${largo ? 36 : 24}px calc(${largo ? 32 : 80}px + env(safe-area-inset-bottom))` }}>
          <div style={{
            maxWidth: larguraDoConteudo(formato, 'historico') ?? 'none', margin: '0 auto', gap: 24,
            ...(aoLado ? { display: 'grid', gridTemplateColumns: '340px minmax(0, 1fr)', alignItems: 'start' } : { display: 'flex', flexDirection: 'column' }),
          }}>
            {(temMovimentos || temCiclos) && (
              <div style={{ display: 'grid', gap: 24, ...(aoLado && ciclosAnteriores.length * 64 <= altura - 300 && { position: 'sticky', top: 24 }), gridTemplateColumns: aoLado || !temMovimentos || !temCiclos ? 'minmax(0, 1fr)' : largo ? '340px minmax(0, 1fr)' : 'minmax(0, 5fr) minmax(0, 6fr)' }}>
                {temMovimentos && (
                  <Card style={{ padding: '16px 20px 20px' }}>
                    <h2 style={{ marginBottom: 12, fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Neste ciclo</h2>
                    {totais}
                  </Card>
                )}
                {temCiclos && (
                  <Card style={{ padding: '16px 20px 12px' }}>
                    <h2 style={{ marginBottom: 12, fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Ciclos anteriores</h2>
                    <div role="region" aria-label="Ciclos anteriores" tabIndex={aoLado ? undefined : 0} style={{ display: 'flex', gap: 8, paddingBottom: 8, ...(aoLado ? { flexDirection: 'column' } : { overflowX: 'auto', scrollbarWidth: 'thin' }) }}>{blocosDosCiclos}</div>
                  </Card>
                )}
              </div>
            )}
            {temMovimentos ? (
              <Card style={{ padding: largo ? '24px 24px 20px' : '16px 16px 8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>{filtros}{campoDeBusca}</div>
                {soma}{emOrdem.length ? lista : nadaEncontrado}
              </Card>
            ) : semMovimentos}
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 6 — Análise (previsão, ritmo, gasto por dia e por categoria, próximos dias)
// ═══════════════════════════════════════════════════════════════
function TelaAnalise({ state, botaoDaConta = null, onPlanejar, onVerDia }) {
  const hojeKey = fmtDateKey(hojeDoApp());
  const stats = React.useMemo(() => calcStats(state), [state, hojeKey]);
  const categorias = React.useMemo(() => gastosPorCategoria(lancamentosDoCiclo(state)), [state, hojeKey]);
  const grupos = React.useMemo(() => gastosPorGrupo(lancamentosDoCiclo(state), state), [state, hojeKey]);
  const { formato, largura, altura, baixo } = useLayout();
  const computador = formato !== 'celular';
  const largo = formato === 'largo';
  const [catExpandida, setCatExpandida] = React.useState(null);
  const graficoRef = React.useRef(null);
  const abertaRef = React.useRef(null);
  // Com uma categoria aberta, a coluna do gráfico fica com a altura que teria com todas fechadas: ele não estica com a lista.
  // Medida sem a lista, antes de a tela ser pintada, e de novo quando a janela muda.
  const [alturaPresa, setAlturaPresa] = React.useState(null);
  React.useLayoutEffect(() => {
    const coluna = graficoRef.current, lista = abertaRef.current;
    if (!coluna || !lista) return;
    const { alignSelf, minHeight } = coluna.style;
    lista.style.display = 'none';
    Object.assign(coluna.style, { alignSelf: '', minHeight: '' });
    const medida = coluna.offsetHeight;
    lista.style.display = '';
    Object.assign(coluna.style, { alignSelf, minHeight });
    setAlturaPresa(medida);
  }, [catExpandida, largura, altura]);
  const temDados = temPrevisao(stats);
  const naoComecou = stats.diasParaComecar > 0;
  const fim = fimDoCiclo(stats);

  // ── Próximos dias: margem prevista daqui a até 7 dias (limitado ao fim do ciclo) ──
  const diasParaProjetar = Math.min(7, Math.max(0, stats.diasRestantes));
  const margemPrevista = projecaoMargem(stats, diasParaProjetar);
  // "amanhã", "no sábado (14/11)", "na próxima quinta-feira (19/11)"
  const diaPrevisto = (() => {
    if (diasParaProjetar === 1) return 'amanhã';
    const d = hojeDoApp();
    d.setDate(d.getDate() + diasParaProjetar);
    const semana = d.toLocaleDateString('pt-BR', { weekday: 'long' });
    const masculino = semana === 'sábado' || semana === 'domingo';
    const artigo = diasParaProjetar === 7 ? (masculino ? 'no próximo' : 'na próxima') : (masculino ? 'no' : 'na');
    return `${artigo} ${semana} (${fmtDate(d)})`;
  })();

  // ── Os cartões. No celular ficam numa coluna só; no computador, em duas ──

  const { projecaoDiff } = stats;
  const projecaoPos = projecaoDiff >= 0;
  const previsao = `${projecaoPos ? '+' : '−'}${fmt(Math.abs(projecaoDiff))}`;
  const corDaPrevisao = textoCor(corSaldo(projecaoDiff, stats.valorDiarioBase).cor);
  // A largura do cartão, menos o respiro dele e a borda
  const larguraDoValor = (largo ? larguraDaGrade(largura) - 24 - Math.min((larguraDaGrade(largura) - 24) * 0.4, 600) : computador ? colunaDoDia(formato, largura) : Math.min(largura, 560) - 32) - 42;
  // Um ciclo encerrado não tem próximos dias
  const proximosDias = !stats.cicloEncerrado && !naoComecou && (
    <div style={computador ? { alignSelf: 'center', paddingLeft: 24, borderLeft: T.border } : { marginTop: 16, paddingTop: 16, borderTop: T.border }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Próximos dias</h2>
      <div style={{ marginTop: 8, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.5, color: T.text }}>
        {diasParaProjetar === 0 ? 'Hoje é o último dia do ciclo.'
          : semGastoNoCiclo(stats) ? 'Ainda não há ritmo para prever sua margem.'
          : !temDados ? 'Com mais alguns dias de registros, o app mostra quanto de margem você deve ter na próxima semana.'
          : (
            <>
              Mantendo o ritmo atual, {diaPrevisto} sua margem deve estar em{' '}
              <strong style={{ fontSize: T.fForte, fontWeight: 800, whiteSpace: 'nowrap', color: textoCor(corSaldo(margemPrevista, stats.valorDiarioBase).cor) }}>{fmt(margemPrevista)}</strong>.
            </>
          )}
      </div>
    </div>
  );
  const colunas = largo ? 'minmax(0, 1fr) minmax(0, min((100% - 24px) * 0.4, 600px))' : 'minmax(0, 1fr) minmax(0, 1fr)';
  // A resposta da tela, no alto: como termina e, ao lado (embaixo, no celular), a margem dos próximos dias
  const comoTermina = (
    <Card style={{ padding: 20, boxShadow: T.sombraAlta, ...(computador && (proximosDias ? { display: 'grid', gap: 24, gridTemplateColumns: colunas } : { display: 'flex', flexDirection: 'column', justifyContent: 'center' })) }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>{fim ? fim.rotulo : 'Como o ciclo vai terminar'}</div>
        {fim ? (
          <>
            <div style={{ fontSize: tamanhoDoNumero(previsao, T.fNumero, larguraDoValor), fontWeight: 800, lineHeight: 1.125, letterSpacing: '-0.03em', whiteSpace: 'nowrap', color: corDaPrevisao }}>{previsao}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>
              <span style={{ display: 'flex', flexShrink: 0, height: 20, alignItems: 'center', color: corDaPrevisao, transform: projecaoPos ? 'none' : 'scaleY(-1)' }}><Icone nome="tendencia" tamanho={18} /></span>
              {fim.frase}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12 }}>
            <span style={{ width: 48, height: 48, flexShrink: 0, borderRadius: '50%', background: T.marcaClara, color: T.marcaTexto, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome="grafico" /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.5, color: T.text }}>{naoComecou ? `O ciclo começa em ${janelaDoCiclo(state).inicioDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}. A previsão aparece depois dos primeiros dias.` : semGastoNoCiclo(stats) ? 'Nenhum gasto registrado neste ciclo.' : 'Continue registrando por pelo menos 3 dias para uma projeção confiável.'}</div>
              <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>{textoDoDiaDoCiclo(stats, state.diasDoMes)}</div>
            </div>
          </div>
        )}
      </div>
      {proximosDias}
    </Card>
  );

  // No computador, com poucas categorias o ritmo fica em cima delas, e o gráfico sozinho ao lado; com muitas, elas já enchem a coluna.
  // As duas colunas terminam juntas: o gráfico cresce até a altura das categorias, e as linhas delas, até a do gráfico
  const poucas = categorias.length < 5;
  const encerrado = stats.cicloEncerrado;
  const alturaDaLinha = largo && !baixo ? 68 : 60;
  const alturaDoGrafico = largo && !baixo ? 240 : computador && !baixo ? 200 : 140;
  const ritmo = temDados && <SpendingGauge stats={stats} largo={largo && poucas && !encerrado} />;

  const porDia = !naoComecou && <GraficoPorDia state={state} stats={stats} altura={alturaDoGrafico} largo={largo} cresce={computador} onVerDia={onVerDia} />;

  const totalCat = categorias.reduce((s, c) => s + c.total, 0);
  // No começo do ciclo a parte de cada um muda a cada gasto: só os valores
  const cedo = totalCat === 0 || cedoParaComparar(lancamentosDoCiclo(state), stats);
  const comGasto = grupos.filter(g => g.total > 0);
  const partes = porcentagensDosGrupos(comGasto.map(g => g.total));
  const sozinhaNoGrupo = new Map(comGasto.flatMap((g, i) => { const [c, outra] = g.categorias.filter(c => c.total > 0); return outra ? [] : [[c.id, partes[i]]]; })); // a mesma porcentagem nos dois
  const linhaDaCategoria = c => {
    const aberta = catExpandida === c.id;
    const conta = contaDoPlanejado(c.total, c.planejado);
    const abre = c.lancamentos.length > 0; // só com planejado, não há o que abrir
    const estilo = {
      width: 'calc(100% + 16px)', minHeight: alturaDaLinha, flex: catExpandida ? 'none' : '1 0 auto', margin: '0 -8px', padding: 8, border: 'none', borderRadius: T.rP, background: 'none', outlineOffset: -3,
      fontFamily: T.font, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
    };
    const miolo = (
      <>
        <span aria-hidden="true" style={{ width: 40, height: 40, flexShrink: 0, borderRadius: T.rP, background: comAlfa(c.cor, '28'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTitulo }}>{c.emoji}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>
            <span style={{ marginRight: 'auto', fontWeight: 700 }}>{c.label}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'baseline', gap: 8, whiteSpace: 'nowrap' }}>
              {!conta && !cedo && <span style={{ fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}>{sozinhaNoGrupo.get(c.id) ?? porcentagem(c.total, totalCat)}</span>}
              <span style={{ fontWeight: 800 }}>{fmt(c.total)}{conta && <span style={{ fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}> de {fmt(conta.planejado)}</span>}</span>
            </span>
          </span>
          {(conta || !cedo) && (
            // A parte do gasto é uma barra solta; a do planejado enche um trilho e tem a marca do limite, que fica para trás quando ele passa
            <span style={{ position: 'relative', display: 'block', marginTop: 4 }}>
            <span style={{ display: 'flex', height: 8, borderRadius: T.rPilula, overflow: 'hidden', ...(conta && { background: T.trilhoDaBarra }) }}>
              {!conta ? <span style={{ width: '100%', flexShrink: 0, ...parteDaBarra(c.total / totalCat), background: T.marca }} />
                : conta.acima > 0 ? <><span style={{ width: `${100 / conta.uso}%`, background: T.marca }} /><span style={{ flex: 1, background: T.acento }} /></>
                : c.total > 0 && <span style={{ width: '100%', flexShrink: 0, ...parteDaBarra(conta.uso), background: T.marca }} />}
            </span>
            {conta && <span data-limite style={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${100 / Math.max(1, conta.uso)}% - 2px)`, width: 3, borderRadius: T.rPilula, background: T.tinta }} />}
            </span>
          )}
          {conta && <span style={{ display: 'block', marginTop: 4, fontSize: T.fPeq, fontWeight: conta.acima > 0 ? 700 : 500, lineHeight: 1.4, color: conta.acima > 0 ? T.text : T.textSec }}>{textoDoPlanejado(conta, encerrado)}</span>}
        </span>
        <span style={{ display: 'flex', flexShrink: 0, width: 18, color: aberta ? T.marcaTexto : T.textSec, transition: 'transform 0.2s', transform: aberta ? 'rotate(90deg)' : 'none' }}>{abre && <Icone nome="dir" tamanho={18} />}</span>
      </>
    );
    return (
      <div key={c.id} style={{ display: 'flex', flexDirection: 'column', ...(computador && { flex: catExpandida ? 'none' : '1 0 auto', maxHeight: aberta ? 'none' : 100 }) }}>
        {/* O contorno do foco fica por dentro: o cartão corta o que passa dele. Com uma categoria aberta nenhuma linha estica,
            senão as do outro grupo se espalhariam até o fim da lista */}
        {abre ? <button aria-expanded={aberta} onClick={() => { haptic('light'); setCatExpandida(aberta ? null : c.id); }} style={{ ...estilo, cursor: 'pointer' }}>{miolo}</button> : <div style={estilo}>{miolo}</div>}
        {aberta && (
          <div ref={abertaRef} className="fade-in" style={{ margin: '4px 0 8px', padding: '4px 16px', borderRadius: T.rP, background: T.bgSuave, border: T.border }}>
            {c.lancamentos.map((t, i) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: i > 0 ? T.border : 'none', lineHeight: 1.4 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: T.fTexto, fontWeight: 600, color: T.text }}>{t.descricao || c.label}</div>
                  <div style={{ fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>{new Date(t.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</div>
                </div>
                <span style={{ flexShrink: 0, fontSize: T.fTexto, fontWeight: 800, color: T.text }}>{fmt(t.valor)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
  // "Outros" não tem grupo: vazado, para não parecer um tom de Desejos
  const doGrupo = { essencial: { background: T.marca }, desejos: { background: T.marcaMedia } };
  const semGrupo = { background: T.card, border: `2px solid ${T.marca}` };
  const comNome = grupos.filter(g => g.id);
  const maisLinhas = Math.max(...comNome.map(g => g.categorias.length));
  const porCategoria = grupos.length > 0 && (
    <Card style={{ padding: '20px 20px 16px', ...(computador && { flex: 1, display: 'flex', flexDirection: 'column', gridColumn: largo ? undefined : '1 / -1' }) }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Para onde foi</h2>
        <button onClick={onPlanejar} style={LINK_DE_CARTAO}>Planejar</button>
      </div>
      <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>
        {cedo && !encerrado && 'Ainda é cedo para comparar. '}{categorias.length > 0 && <>{computador ? 'Clique' : 'Toque'} em uma categoria para ver os lançamentos</>}
      </div>
      {/* Uma barra só com a parte de cada grupo; o nome e a porcentagem estão escritos embaixo, na mesma ordem */}
      {!cedo && comNome.length > 0 && (
        <>
          <div aria-hidden="true" style={{ display: 'flex', gap: 2, height: 16, marginTop: 16, borderRadius: T.rPilula, overflow: 'hidden' }}>
            {comGasto.map((g, i) => <div key={g.id} style={{ width: `${g.total / totalCat * 100}%`, minWidth: 4, borderRadius: i === comGasto.length - 1 ? `0 ${T.rPilula}px ${T.rPilula}px 0` : 0, ...(doGrupo[g.id] ?? semGrupo) }} />)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 8, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4, color: T.textSec }}>
            {comGasto.map((g, i) => (
              <span key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', ...(doGrupo[g.id] ?? semGrupo) }} />
                <span>{g.label} <strong style={{ fontWeight: 800, color: T.text }}>{partes[i]}</strong></span>
              </span>
            ))}
          </div>
        </>
      )}
      <div style={{ display: 'grid', columnGap: 32, ...(computador && { flex: 1, gridTemplateColumns: `repeat(${Math.max(1, comNome.length)}, minmax(0, 1fr))` }) }}>
        {comNome.map(g => (
          <section key={g.id} aria-label={g.label} style={{ minWidth: 0, marginTop: 20, display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 4, paddingBottom: 8, borderBottom: T.border, fontSize: T.fForte, fontWeight: 800, lineHeight: 1.25, color: T.text }}>
              <span><span aria-hidden="true">{g.emoji} </span>{g.label}</span>
              <span style={{ whiteSpace: 'nowrap' }}>{fmt(g.total)}</span>
            </h3>
            {g.categorias.map(linhaDaCategoria)}
            {/* No grupo menor, o lugar das linhas que o outro tem a mais: as dos dois crescem juntas */}
            {computador && g.categorias.length < maisLinhas && <div style={{ flex: `${maisLinhas - g.categorias.length} 0 ${(maisLinhas - g.categorias.length) * alturaDaLinha}px` }} />}
          </section>
        ))}
      </div>
      {grupos.filter(g => !g.id).map(g => <div key="outros" style={{ marginTop: 8, ...(comNome.length > 0 && { paddingTop: 4, borderTop: T.border }) }}>{g.categorias.map(linhaDaCategoria)}</div>)}
      {!cedo && <p style={{ marginTop: 12, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>Porcentagens do que você gastou, não do salário.</p>}
    </Card>
  );

  const coluna = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: computador ? 24 : 16 };
  const colunaDoGrafico = { ...coluna, ...(!largo && { gridColumn: '1 / -1' }), ...(catExpandida !== null && alturaPresa && { alignSelf: 'start', minHeight: alturaPresa }) };

  return (
    <div style={{ background: T.bg, minHeight: '100%' }}>
      <FaixaDoTopo titulo="Análise" computador={computador} sobra={computador ? 84 : 64} larguraMax={larguraDoConteudo(formato, 'analise')}
        direita={computador ? <PilulasDoCiclo state={state} stats={stats} /> : <>{botaoDaConta}</>} abaixo={!computador && <PilulasDoCiclo state={state} stats={stats} emLinha />} />

      {/* O primeiro cartão sobe sobre a faixa */}
      {!computador ? (
        <div style={{ ...coluna, position: 'relative', marginTop: -48, padding: '0 16px 32px' }}>
          {comoTermina}{ritmo}{porDia}{porCategoria}
        </div>
      ) : (
        <div style={{ position: 'relative', marginTop: -68, padding: `0 ${largo ? 36 : 24}px calc(32px + env(safe-area-inset-bottom))` }}>
          <div style={{
            display: 'grid', gap: 24, maxWidth: larguraDoConteudo(formato, 'analise') ?? 'none', margin: '0 auto', gridTemplateColumns: colunas,
            // Com categorias para encher a coluna, os cartões de baixo vão até o pé da janela; com poucas, ficam do tamanho delas
            ...(largo && categorias.length >= 4 && { gridTemplateRows: 'auto minmax(0, 1fr)', minHeight: `calc(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px)` }),
          }}>
            {/* Encerrado, não há próximos dias: ao lado de como terminou fica o ritmo ou, sem nenhum gasto, o gráfico */}
            {encerrado ? <>{comoTermina}{ritmo}{porCategoria}<div ref={graficoRef} style={colunaDoGrafico}>{porDia}</div></> : (
              <>
                <div style={{ gridColumn: '1 / -1' }}>{comoTermina}</div>
                {porCategoria && <div style={{ ...coluna, ...(!largo && { gridColumn: '1 / -1' }) }}>{poucas && ritmo}{porCategoria}</div>}
                <div ref={graficoRef} style={{ ...colunaDoGrafico, ...(!porCategoria && { gridColumn: '1 / -1' }) }}>{!poucas && ritmo}{porDia}</div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── GraficoPorDia — uma barra por dia do ciclo, só na família da marca ───────
// Mesma escala e mesmas cores de "Esta semana". Com o ciclo encerrado, nenhum dia é hoje.
// `cresce`: `altura` é a menor, e o gráfico ocupa o que sobrar no cartão. `conclusao`: no lugar do título e do dia; `children`: embaixo da legenda. `suave`: como em `BarraDoDia`.
function GraficoPorDia({ state, stats, altura: minima, largo, cresce = false, conclusao = null, suave = false, onVerDia, children }) {
  const livre = useAlturaLivre(cresce, minima + 24); // 24: os dias escritos embaixo
  const altura = livre.altura - 24;
  const [ref, largura] = useLarguraNaTela(316);
  const { valorDiarioBase: cota, mediaGastoPorDia: media, cicloEncerrado } = stats;
  const { dias, hoje, gastos, linha, alturas, yMedia, rotulos, eixo } = React.useMemo(() => {
    const { dias, hoje, gastos } = gastosPorDia(state, stats);
    const { linha, alturas } = escalaDaSemana([...gastos, media], cota, altura);
    const yMedia = alturas.pop();
    const semCentavos = v => fmt(v).replace(/,00$/, '');
    const linhas = [...(cota > 0 ? [{ id: 'cota', texto: `Cota ${semCentavos(cota)}`, y: linha }] : []), ...(media > 0 ? [{ id: 'media', texto: `Média ${semCentavos(media)}`, y: yMedia }] : [])];
    return {
      dias, hoje, gastos, linha, alturas, yMedia, eixo: eixoDosDias(dias, hoje, cicloEncerrado, largura),
      rotulos: rotulosDasLinhas(linhas, { alturas: alturas.map((h, i) => gastos[i] > 0 ? Math.max(h, 4) : 0), linha, dias, largura, altura }),
    };
  }, [state, stats, largura, altura]);

  const passo = largura / dias;
  const vao = passo >= 24 ? 8 : passo >= 10 ? 4 : passo >= 5 ? 2 : passo >= 2 ? 1 : 0;
  const passa = v => passouDaCota(v, cota);
  const ehHoje = i => !cicloEncerrado && i === hoje - 1;
  const alturaDe = i => gastos[i] > 0 ? Math.max(alturas[i], 4) : 0; // dia sem gasto, ou que falta, não desenha barra
  const acima = gastos.filter(passa).length;
  const maior = Math.max(...gastos);
  const resumo = `${fmt(cota)} de cota e ${fmt(media)} de média. ${acima} ${acima === 1 ? 'dia' : 'dias'} acima da cota.${maior > 0 ? ` O maior gasto foi ${fmt(maior)}, no dia ${gastos.indexOf(maior) + 1}.` : ''}`;
  const legenda = [ // "Hoje", a cota e a média já estão escritos no gráfico
    ...(cicloEncerrado || hoje > 1 ? [['Dias anteriores', { background: T.marcaMedia }]] : []),
    ...(acima ? [['Acima da cota', { background: suave ? comAlfa(T.acento, '80') : T.acento }]] : []),
    ...(hoje < dias ? [['Dias que faltam', { borderTop: `2px dotted ${T.textTer}` }]] : []),
  ];

  // O dia escolhido, nunca um que falta: o resumo no balão, por extenso para o leitor de tela
  const { dia: escolhido, como, escolher, descer, mover, cancelar, sair, clicar } = useDiaEscolhido(ref, e => {
    const { left, width } = ref.current.getBoundingClientRect();
    return diaNoPonto(e.clientX - left, width, dias, hoje);
  });
  const dia = escolhido && escolhido <= hoje ? escolhido : null;
  const dataDoDia = n => { const d = janelaDoCiclo(state).inicioDate; d.setDate(d.getDate() + n - 1); return d; };
  const resumoDo = n => resumoDoDia(state, { data: dataDoDia(n), gasto: gastos[n - 1] }, cota);
  const doDia = dia && resumoDo(dia);
  const falado = dia || hoje;
  const abrir = n => { const r = n && onVerDia && resumoDo(n); if (r?.ultimo) onVerDia(r.ultimo); };

  return (
    <Card style={{ padding: 20, ...(cresce && { flex: 1, display: 'flex', flexDirection: 'column' }) }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        {conclusao ? <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>{conclusao}</h2> : <>
          <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Gasto por dia</h2>
          <span style={{ flexShrink: 0, fontSize: T.fPeq, fontWeight: 700, color: T.textSec }}>dia {stats.diaAtual} de {state.diasDoMes}</span>
        </>}
      </div>
      <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, lineHeight: 1.4, color: T.textSec }}>{conclusao ? 'Gasto de cada dia, comparado à sua cota' : 'Comparado à sua cota diária'}</div>

      {/* O alvo é o gráfico inteiro, e vale o dia mais perto: 30 barras não teriam 44 de largura. Arrastar de lado troca o dia; para cima e para baixo a tela rola */}
      <div ref={livre.ref} style={{ marginTop: 24, ...livre.estilo }}>
        <div ref={ref} style={{ position: 'relative', cursor: doDia?.ultimo && onVerDia ? 'pointer' : 'default', touchAction: 'pan-y pinch-zoom' }}
          onPointerDown={descer} onPointerMove={mover} onPointerCancel={cancelar} onPointerLeave={sair} onClick={e => abrir(clicar(e))}>
          <div role="img" aria-label={`Gasto por dia, do dia 1 ao dia ${hoje} de ${dias}: ${resumo}`}>
            <div style={{ position: 'relative', height: altura, display: 'flex', alignItems: 'flex-end' }}>
              {dia && <div style={{ position: 'absolute', left: (dia - 0.5) * passo - Math.max(passo, 8) / 2, width: Math.max(passo, 8), top: 0, bottom: 0 }}><ColunaEscolhida /></div>}
              {gastos.map((v, i) => {
                const h = alturaDe(i);
                return (
                  <div key={i} style={{ width: passo, flexShrink: 0, padding: `0 ${vao / 2}px` }}>
                    {h > 0 && <BarraDoDia h={h} altura={altura} linha={linha} cor={ehHoje(i) ? T.marca : T.marcaMedia} passou={passa(v)} escolhida={dia === i + 1} suave={suave} />}
                  </div>
                );
              })}
              {/* O chão: cheio até hoje, pontilhado nos dias que faltam */}
              <div style={{ position: 'absolute', left: 0, top: '100%', width: hoje * passo, borderTop: `1px solid ${T.textTer}` }} />
              {hoje < dias && <div style={{ position: 'absolute', left: hoje * passo, right: 0, top: '100%', borderTop: `2px dotted ${T.textTer}` }} />}
              {media > 0 && <div style={{ position: 'absolute', left: 0, right: 0, bottom: yMedia, borderTop: `2px solid ${T.marcaTexto}` }} />}
              {cota > 0 && <div style={{ position: 'absolute', left: 0, right: 0, bottom: linha, borderTop: `1px dashed ${T.textTer}` }} />}
              {rotulos.map(r => (
                <span key={r.id} data-rotulo style={{
                  position: 'absolute', bottom: r.y, ...(r.x + r.w > largura - 1 ? { right: 0 } : { left: r.x }), padding: '0 4px', borderRadius: T.rP, background: T.card,
                  fontSize: T.fPeq, fontWeight: 700, lineHeight: '15px', whiteSpace: 'nowrap', color: r.id === 'cota' ? T.textTer : T.marcaTexto,
                }}>{r.texto}</span>
              ))}
            </div>
            <div style={{ position: 'relative', height: 16, marginTop: 8, fontSize: T.fPeq, lineHeight: '16px' }}>
              {eixo.map(r => (
                <span key={r.dia} style={{
                  position: 'absolute', whiteSpace: 'nowrap', fontWeight: r.texto === 'Hoje' ? 800 : 600, color: r.texto === 'Hoje' ? T.marcaTexto : T.textTer,
                  ...(r.x === 0 ? { left: 0 } : r.x + r.w > largura - 1 ? { right: 0 } : { left: r.x + r.w / 2, transform: 'translateX(-50%)' }),
                }}>{r.texto}</span>
              ))}
            </div>
          </div>
          {/* Teclado e leitor de tela: uma parada do Tab, e as setas trocam o dia */}
          <input type="range" className="dias-do-grafico" min={1} max={hoje} value={falado} aria-label="Ver o gasto de cada dia"
            aria-valuetext={`${dataDoDia(falado).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}: ${textoDoResumo(resumoDo(falado))}`}
            onChange={e => escolher(Number(e.target.value), 'teclado')} onFocus={() => escolher(falado, 'teclado')} onBlur={() => escolher(null)}
            onKeyDown={e => { if (e.key === 'Enter') abrir(falado); else if (/^(Arrow|Home|End|Page)/.test(e.key)) escolher(falado, 'teclado'); }}
            style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: altura, margin: 0, pointerEvents: 'none' }} />
          {doDia && <BalaoDoDia areaRef={ref} centro={(dia - 0.5) * passo} coluna={Math.max(passo, 8)} acima={Math.max(0, ...rotulos.map(r => r.y + 15 - altura))} resumo={doDia} dica={onVerDia && DICA_DO_BALAO[como]} />}
        </div>
      </div>

      <LegendaDoGrafico itens={legenda} emLinha={largo} />
      {children}
    </Card>
  );
}

// ─── Diálogo reiniciar (v4 — com opção de carregar saldo) ────────────────────
function DialogReiniciar({ onConfirmar, onCancelar, saldoRestante }) {
  const temSaldo = saldoRestante !== 0;
  const saldoPos = saldoRestante > 0;

  const cor = textoCor(saldoPos ? T.green : T.red);

  return (
    <Janela titulo="Novo ciclo" onFechar={onCancelar} rodape={<>
      {temSaldo && (
        <BotaoDeJanela fundo={cor} onClick={() => onConfirmar({ carregarSaldo: true })}>
          {saldoPos ? `Levar ${fmt(saldoRestante)} para o próximo ciclo` : `Assumir dívida de ${fmt(Math.abs(saldoRestante))}`}
          <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 500, marginTop: 2 }}>
            {saldoPos ? 'Saldo será adicionado ao novo ciclo' : 'Débito será descontado do novo ciclo'}
          </span>
        </BotaoDeJanela>
      )}
      <BotaoDeJanela fundo={T.bgAlt} cor={T.text} onClick={() => onConfirmar({ carregarSaldo: false })}>
        {temSaldo ? 'Começar do zero' : 'Sim, iniciar novo ciclo'}
      </BotaoDeJanela>
      <BotaoDeJanela data-foco-inicial onClick={onCancelar}>Cancelar</BotaoDeJanela>
    </>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5, fontWeight: 500 }}>
        O histórico atual será encerrado e você vai configurar um novo ciclo.
      </p>

      {/* Saldo atual */}
      {temSaldo && (
        <div style={{
          background: saldoPos ? T.greenLight : T.redLight, color: cor,
          borderRadius: T.rP, padding: '12px 16px', marginTop: 16,
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <Icone nome={saldoPos ? 'carteira' : 'info'} />
          <div>
            <div style={{ fontSize: T.fPeq, fontWeight: 600, marginBottom: 2 }}>{saldoPos ? 'Saldo disponível' : 'Saldo negativo'}</div>
            <div style={{ fontSize: T.fTitulo, fontWeight: 800 }}>{fmt(Math.abs(saldoRestante))}</div>
          </div>
        </div>
      )}
    </Janela>
  );
}


function OnboardingScreen({ onComecar }) {
  const { altura, largura } = useLayout();
  const duas = emDuasPartes(largura); // a mensagem e o botão de um lado, o exemplo do outro
  const baixa = altura < 720; // tudo mais junto, para o exemplo inteiro aparecer acima do botão
  const valor = 1500, dias = 30;

  const mensagem = (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: duas ? 'flex-start' : 'center', gap: 12, marginBottom: baixa ? 8 : 24 }}>
        <img src="/icons/icon-192.png" width="44" height="44" alt="" style={{ display: 'block', borderRadius: T.rP }} />
        <span style={{ fontSize: T.fTitulo, fontWeight: 800, letterSpacing: -0.4 }}>Hoje Dá</span>
        <span style={{ ...VIDRO_ESCURO, padding: '0 8px', borderRadius: T.rPilula, fontSize: T.fPeq, fontWeight: 600, lineHeight: '20px' }}>Beta</span>
      </div>
      <h1 style={{ fontSize: duas ? T.fNumero : T.fTela, fontWeight: 800, lineHeight: duas ? 1.125 : 1.25, letterSpacing: duas ? -1.5 : -0.6, textWrap: 'balance' }}>Quanto ainda dá hoje?</h1>
      <p style={{ marginTop: duas ? 16 : baixa ? 4 : 8, fontSize: T.fForte, fontWeight: 500, textWrap: 'balance' }}>Diga quanto tem para o ciclo. O app divide pelos dias e mostra quanto dá para gastar.</p>
    </div>
  );
  // O cartão do dia, como no painel
  const exemplo = (
    <div style={{ padding: baixa ? '16px 20px' : 24, borderRadius: T.rG, background: T.card, color: T.text, boxShadow: T.sombraAlta, textAlign: 'left' }}>
      <PilulaDeEstado cor={T.marca}>Exemplo</PilulaDeEstado>
      <div style={{ marginTop: baixa ? 8 : 12, fontWeight: 600, color: T.textSec }}>Disponível hoje</div>
      <div style={{ fontSize: T.fNumero, fontWeight: 800, lineHeight: 1.125, letterSpacing: -1.5, whiteSpace: 'nowrap' }}>{fmt(valor / dias)}</div>
      <div style={{ marginTop: 4, fontWeight: 500, color: T.textSec, textWrap: 'balance' }}>R$ 1.500 em 30 dias dão R$ 50 por dia.</div>
      <div style={{ height: 1, background: T.sep, margin: baixa ? '8px 0' : '16px 0' }} />
      <UsoDoDiaBar base={valor / dias} accBufferStart={0} gastosHoje={0} />
    </div>
  );
  const depois = <p style={{ fontWeight: 500, textWrap: 'balance' }}>Anote o que gastar e o que receber. O que sobrar de um dia fica como margem para os próximos.</p>;
  const botao = <BotaoSobreGradiente onClick={onComecar}>Entendi, vamos lá</BotaoSobreGradiente>;

  if (duas) return (
    <div className="screen-enter fundo-escuro" style={{
      minHeight: '100%', maxWidth: 1200, margin: '0 auto', padding: '24px 48px', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 64, alignItems: 'center',
      fontFamily: T.font, fontSize: T.fForte, lineHeight: 1.4, color: '#FFFFFF',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {mensagem}
        {depois}
        <div style={{ display: 'flex', maxWidth: 360, marginTop: 8 }}>{botao}</div>
      </div>
      <div style={{ fontSize: T.fTexto }}>{exemplo}</div>
    </div>
  );

  return (
    <div className="screen-enter fundo-escuro" style={{
      minHeight: '100%', padding: baixa ? '12px 20px 24px' : '24px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: baixa ? 16 : 24,
      fontFamily: T.font, fontSize: T.fTexto, lineHeight: 1.4, textAlign: 'center', color: '#FFFFFF',
    }}>
      {mensagem}
      {exemplo}
      {depois}

      {/* Numa tela baixa fica preso ao pé: o resto rola por trás, e o botão não sai da vista */}
      <div style={{ display: 'flex', flexShrink: 0, ...(baixa && { position: 'sticky', bottom: 0, margin: '0 -20px -24px', padding: '12px 20px 16px', background: T.tinta }) }}>
        {botao}
      </div>
    </div>
  );
}

// ─── Notificações locais ─────────────────────────────────────────────────────
const SK_NOTIF = 'hd_notif';

function getNotifConfig() {
  try { return JSON.parse(localStorage.getItem(SK_NOTIF)) || {}; } catch { return {}; }
}
function saveNotifConfig(c) { try { localStorage.setItem(SK_NOTIF, JSON.stringify(c)); } catch {} }

// Usa a data LOCAL (fmtDateKey). A data em UTC já vira "amanhã" às 21h no Brasil, o que fazia
// o lembrete das 21h tocar só em dias alternados.
let _lembreteTimer = null;
function agendarLembrete(horaStr) {
  clearTimeout(_lembreteTimer);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const cfg = getNotifConfig();
  if (!cfg.ativo) return;
  const hora = horaStr || cfg.hora || '21:00';
  const [h, m] = hora.split(':').map(Number);
  const alvo = new Date(); alvo.setHours(h, m, 0, 0);
  // Horário de hoje já passou, ou o lembrete de hoje já foi enviado → amanhã no mesmo horário
  if (alvo <= new Date() || cfg.ultimoLembrete === fmtDateKey(new Date())) alvo.setDate(alvo.getDate() + 1);
  _lembreteTimer = setTimeout(() => {
    const latestCfg = getNotifConfig();
    const diaAtual = fmtDateKey(new Date());
    if (latestCfg.ativo && latestCfg.ultimoLembrete !== diaAtual) {
      saveNotifConfig({ ...latestCfg, ultimoLembrete: diaAtual });
      const title = 'Hoje Dá 💰';
      const body = 'Não esqueça de registrar seus gastos e entradas de hoje!';
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'SHOW_NOTIFICATION', title, body, icon: '/icons/icon-192.png' });
      } else {
        try { new Notification(title, { body, icon: '/icons/icon-192.png' }); } catch {}
      }
    }
    agendarLembrete(); // se o app continuar aberto, já deixa o de amanhã agendado
  }, alvo - new Date());
}

async function ativarNotificacoes(horaStr) {
  if (!('Notification' in window)) return false;
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') return false;
  const cfg = getNotifConfig();
  saveNotifConfig({ ...cfg, ativo: true, hora: horaStr || cfg.hora || '21:00' });
  agendarLembrete(horaStr || cfg.hora || '21:00');
  return true;
}

function desativarNotificacoes() {
  clearTimeout(_lembreteTimer);
  saveNotifConfig({ ...getNotifConfig(), ativo: false });
}

function DialogNotificacoes({ onFechar }) {
  const [cfg, setCfg] = React.useState(getNotifConfig);
  const [solicitando, setSolicitando] = React.useState(false);
  const suportado = 'Notification' in window;
  const bloqueado = suportado && Notification.permission === 'denied';

  async function handleToggle() {
    if (cfg.ativo) {
      desativarNotificacoes();
      setCfg(c => ({ ...c, ativo: false }));
    } else {
      setSolicitando(true);
      const ok = await ativarNotificacoes(cfg.hora || '21:00');
      setSolicitando(false);
      if (ok) setCfg(c => ({ ...c, ativo: true }));
    }
  }

  function handleHora(e) {
    const h = e.target.value;
    const newCfg = { ...cfg, hora: h };
    saveNotifConfig(newCfg);
    setCfg(newCfg);
    if (newCfg.ativo && Notification.permission === 'granted') agendarLembrete(h);
  }

  const semLembrete = !suportado ? 'Seu navegador não suporta notificações.'
    : bloqueado ? 'Permissão bloqueada. Habilite nas configurações do navegador/sistema.' : null;

  return (
    <Janela titulo="Lembretes diários" onFechar={onFechar} rodape={<BotaoDeJanela onClick={onFechar}>Fechar</BotaoDeJanela>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5, marginBottom: 16 }}>
        Receba uma notificação para lembrar de registrar seus gastos e entradas.
      </p>

      {semLembrete && (
        <div style={{ background: T.yellowLight, color: T.yellowText, borderRadius: T.rP, padding: '12px 16px', marginBottom: 16, fontSize: T.fPeq, fontWeight: 600 }}>{semLembrete}</div>
      )}

      {suportado && (
        <div style={{ background: T.bg, borderRadius: T.rP, padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: T.fTexto, fontWeight: 700, color: T.text }}>Ativar lembretes</div>
            <div style={{ fontSize: T.fPeq, color: T.textSec, marginTop: 2 }}>{cfg.ativo ? 'Lembrete ativo' : 'Desativado'}</div>
          </div>
          <button
            data-foco-inicial onClick={handleToggle} role="switch" aria-checked={!!cfg.ativo} aria-label="Ativar lembretes"
            disabled={solicitando || bloqueado}
            style={{ width: 52, height: T.toque, padding: '8px 0', border: 'none', background: 'none', flexShrink: 0, cursor: bloqueado ? 'not-allowed' : 'pointer' }}
          >
            <DesenhoDaChave ligada={!!cfg.ativo} />
          </button>
        </div>
      )}

      {cfg.ativo && (
        <div className="fade-in" style={{ background: T.bg, borderRadius: T.rP, padding: '12px 16px', marginTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
            <div style={{ fontSize: T.fTexto, fontWeight: 700, color: T.text }}>Horário do lembrete</div>
            <input
              type="time" aria-label="Horário do lembrete"
              value={cfg.hora || '21:00'}
              onChange={handleHora}
              style={{
                minHeight: T.toque, border: `1.5px solid ${T.marca}`, borderRadius: T.rP, padding: '4px 12px',
                fontSize: T.fForte, fontWeight: 700, color: T.marcaTexto, background: T.marcaClara,
                fontFamily: T.font, cursor: 'pointer',
              }}
            />
          </div>
          <div style={{ background: T.marcaClara, color: T.marcaTexto, borderRadius: T.rP, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fPeq, fontWeight: 600 }}>
            <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="sino" tamanho={18} /></span>
            Você receberá um lembrete às {cfg.hora || '21:00'} enquanto o app estiver aberto.
          </div>
          <div style={{ fontSize: T.fPeq, color: T.textTer, marginTop: 8, lineHeight: 1.5 }}>Com o app fechado, o lembrete ainda não funciona.</div>
        </div>
      )}
    </Janela>
  );
}

// ─── Snackbar ─────────────────────────────────────────────────────────────────
const TEMPO_AVISO_COM_ACAO = 7000; // com botão, dá tempo de ler e tocar

// `distancia`: quanto o aviso fica acima do fundo da tela. Sem ela (dentro de uma janela), quem o contém decide o lugar.
// `topo`: no formulário, a que altura ele começa, por cima do conteúdo (nada muda de lugar sob o dedo).
// `atrasDeJanela`: há uma janela aberta, que mostra o aviso dentro dela (ver AvisoAtual); este fica vazio.
function Snackbar({ message: texto, action, onAction, distancia, topo, naDireita, atrasDeJanela }) {
  const message = atrasDeJanela ? undefined : texto;
  // O botão some com o aviso: o foco vai para o lançamento que voltou (o `onAction` devolve o id) ou, sem ele à vista, para a aba
  // (no formulário do celular, sem abas, para a seta). Com uma janela aberta, fica nela: a linha está atrás.
  const tocouRef = React.useRef(null);
  React.useEffect(() => {
    const tocou = tocouRef.current;
    tocouRef.current = null;
    if (!tocou || document.activeElement !== document.body) return;
    const janela = document.querySelector('dialog[open]');
    if (janela) {
      (janela.querySelector('[data-foco-inicial]:not(:disabled)') || janela.querySelector('[aria-label="Fechar"]'))?.focus();
      return;
    }
    const linha = [...document.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === String(tocou.id));
    (linha || document.querySelector('[aria-current="page"]') || document.querySelector('header button'))?.focus();
  });
  // Fica sempre na tela: leitor de tela não anuncia uma região que nasce junto com o texto.
  // Sem mensagem, a caixa perde o estilo e não ocupa espaço.
  return (
    <div className={message ? 'pop-in fundo-escuro' : undefined} style={message ? {
      minHeight: 48, padding: '0 16px', background: T.avisoFundo, borderRadius: T.rP, boxShadow: T.sombraAlta,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      ...(distancia === undefined ? { marginBottom: 8 } : {
        position: 'absolute', ...(topo === undefined ? { bottom: `calc(${distancia}px + env(safe-area-inset-bottom))` } : { top: topo }), left: naDireita ? '55%' : 0, right: 0,
        width: naDireita ? 'calc(45% - 64px)' : 'calc(100% - 32px)', maxWidth: 480, margin: '0 auto', zIndex: 300,
      }),
    } : undefined}>
      <span role="status" style={{ fontSize: T.fTexto, color: '#FFFFFF', fontWeight: 500, flex: 1, padding: message ? '8px 0' : 0 }}>{message}</span>
      {message && action && (
        <button onClick={() => { tocouRef.current = { id: onAction() }; }} style={{
          background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
          fontSize: T.fTexto, fontWeight: 800, color: T.marcaMedia, fontFamily: T.font, padding: '0 4px',
          minWidth: 44, minHeight: 44,
        }}>{action}</button>
      )}
    </div>
  );
}

// ─── Error Boundary ───────────────────────────────────────────────────────────
// Baixa o que estiver salvo, mesmo que o app não consiga abrir (o arquivo pode ser importado depois).
function baixarBackupDeEmergencia(chave) {
  const raw = (() => { try { return lerSalvo(chave); } catch { return null; } })();
  let conteudo;
  try { conteudo = JSON.stringify({ exportadoEm: new Date().toISOString(), app: 'Hoje Dá', versao: 'v6', dados: JSON.parse(raw) }, null, 2); }
  catch { conteudo = raw || ''; } // dados corrompidos: baixa o texto bruto mesmo assim
  baixarArquivo(`hoje-da-copia-${fmtDateKey(new Date())}.json`, conteudo);
}

// `chave`: onde estão os dados da pessoa; sem ela (telas de login) só dá para recarregar.
// `uid`: com sessão, apagar leva também a fila, e o que já está na conta volta depois.
const AVISO_APAGAR = 'Isso apaga todos os lançamentos e ciclos deste aparelho. Se quiser guardar, toque antes em "Guardar uma cópia". Apagar mesmo assim?';
const AVISO_APAGAR_COM_CONTA = 'Isso apaga os dados deste aparelho, inclusive lançamentos que ainda não estão na sua conta. O que já está na sua conta não é apagado e volta a aparecer quando o app abrir com internet. Se quiser guardar, toque antes em "Guardar uma cópia". Apagar mesmo assim?';
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    const { chave, uid } = this.props;
    if (this.state.error) {
      const botao = { width: '100%', minHeight: 52, padding: '8px 20px', border: 'none', borderRadius: T.rPilula, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 };
      return (
        <div style={{ minHeight: '100dvh', width: '100%', padding: '32px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: T.font, background: T.bg }}>
          <div style={{ marginBottom: 12, fontSize: T.fNumero, lineHeight: 1.25 }}>😕</div>
          <h1 style={{ marginBottom: 8, fontSize: T.fTela, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.25, color: T.text }}>Algo não funcionou</h1>
          <p style={{ maxWidth: 340, marginBottom: 24, fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5 }}>
            Aconteceu um erro inesperado. Seus dados estão seguros — tente recarregar o app.
          </p>
          <div style={{ width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button onClick={() => window.location.reload()} style={{ ...botao, minHeight: 60, background: T.gradBotao, color: '#FFFFFF', boxShadow: T.sombraBotao, fontSize: T.fForte, fontWeight: 800 }}>Tentar novamente</button>
            {chave && <button onClick={() => baixarBackupDeEmergencia(chave)} style={{ ...botao, background: T.marcaClara, color: T.marcaTexto }}>Guardar uma cópia</button>}
            {chave && <button onClick={() => {
              const ok = window.confirm(uid ? AVISO_APAGAR_COM_CONTA : AVISO_APAGAR);
              if (!ok) return;
              try { if (uid) apagarCopia(localStorage, uid); localStorage.removeItem(chave); if (chave === SK) localStorage.removeItem(SK_LEGACY); } catch {}
              window.location.reload();
            }} style={{ ...botao, background: 'none', color: T.redText }}>Apagar dados e recomeçar</button>}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Navegação: barra de baixo (celular) e trilho lateral (de 768 em diante) ──
const ABAS = [
  { id: 'painel', rotulo: 'Hoje', icone: 'agenda' },
  { id: 'historico', rotulo: 'Histórico', icone: 'relogio' },
  { id: 'analise', rotulo: 'Análise', icone: 'grafico' },
];
const ALTURA_DA_BARRA = 64;

function TabBar({ tela, onChange }) {
  return (
    <nav aria-label="Navegação principal" style={{
      height: `calc(${ALTURA_DA_BARRA}px + env(safe-area-inset-bottom))`, flexShrink: 0, display: 'flex',
      background: T.card, borderTop: T.border, padding: '4px 16px calc(4px + env(safe-area-inset-bottom))',
    }}>
      {ABAS.map(aba => {
        const active = tela === aba.id;
        return (
          <button key={aba.id} onClick={() => onChange(aba.id)} aria-current={active ? 'page' : undefined} style={{
            flex: 1, minHeight: 48, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer', fontFamily: T.font,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
            fontSize: T.fNav, lineHeight: 1.2, fontWeight: active ? 700 : 500, color: active ? T.marcaTexto : T.textTer,
          }}>
            <Icone nome={aba.icone} />
            {aba.rotulo}
          </button>
        );
      })}
    </nav>
  );
}

// `contaAberta`: a janela da conta está aberta, e o item dela fica ativo, como uma aba.
// `onLancar` falta quando não há o que lançar (ciclo encerrado). `pessoa`: quem está usando, com login. `baixo`: tudo cabe em 390 de altura.
function Trilho({ tela, onChange, onLancar, onConta, contaAberta, pessoa, baixo }) {
  const item = {
    position: 'relative', width: 64, flexShrink: 0, border: 'none', borderRadius: T.rM, background: 'none', cursor: 'pointer', padding: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: baixo ? 2 : 4,
    fontFamily: T.font, fontSize: T.fNav, lineHeight: 1.2, fontWeight: 600, color: T.textTer,
  };
  const circulo = baixo ? 44 : 48;
  return (
    <div style={{
      width: 'calc(80px + env(safe-area-inset-left))', height: '100%', flexShrink: 0, overflowY: 'auto',
      display: 'flex', flexDirection: 'column', alignItems: 'center', background: T.card, borderRight: T.border, borderTop: `env(safe-area-inset-top) solid ${T.tinta}`,
      padding: `${baixo ? 8 : 16}px 0 calc(${baixo ? 8 : 12}px + env(safe-area-inset-bottom)) env(safe-area-inset-left)`,
    }}>
      {!baixo && <img src="/icons/icon-192.png" alt="" width="40" height="40" style={{ borderRadius: T.rP, flexShrink: 0, marginBottom: 12 }} />}
      <nav aria-label="Navegação principal" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        {onLancar && (
          <button onClick={onLancar} style={{ ...item, height: baixo ? 60 : 76, marginBottom: 4, fontWeight: 700, color: T.marcaTexto }}>
            <span style={{
              width: circulo, height: circulo, borderRadius: '50%', background: T.gradLancar, color: T.lancarTexto, boxShadow: T.sombraLancar,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}><Icone nome="mais" /></span>
            Lançar
          </button>
        )}
        {ABAS.map(aba => {
          const active = tela === aba.id;
          return (
            <button key={aba.id} onClick={() => onChange(aba.id)} aria-current={active ? 'page' : undefined} style={{
              ...item, height: baixo ? 52 : 60,
              ...(active && { background: T.marcaClara, color: T.marcaTexto, fontWeight: 700 }),
            }}>
              {active && <span style={{ position: 'absolute', left: -8, top: 12, bottom: 12, width: 4, borderRadius: `0 ${T.rPilula}px ${T.rPilula}px 0`, background: T.marca }} />}
              <Icone nome={aba.icone} />
              {aba.rotulo}
            </button>
          );
        })}
      </nav>
      <div style={{ flex: 1 }} />
      {/* <label>: clicar no nome também aciona o botão */}
      <label style={{ ...item, height: baixo ? 44 : 60, gap: 0, ...(contaAberta && { background: T.marcaClara, color: T.marcaTexto, fontWeight: 700 }) }}>
        <BotaoDaConta pessoa={pessoa} onAbrir={onConta} tamanho={38} />
        {!baixo && (pessoa ? 'Conta' : 'Ajustes')}
      </label>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// App Root
// ═══════════════════════════════════════════════════════════════
// ─── Item que a conta recusou ─────────────────────────────────────────────────
// Aberta pelo aviso do painel ou, antes do app, pela tela "Não foi possível abrir". `antesDeSeguir`: a
// pessoa pediu para trocar ou apagar o ciclo, e o item recusado impede.
function JanelaRecusa({ envio, antesDeSeguir, onTentar, onDescartar, onFechar }) {
  const { item, botao, consequencia } = textoDoBloqueio(
    envio.bloqueada,
    { dinheiro: fmt, dia: d => new Date(d).toLocaleDateString('pt-BR') },
    { junto: envio.lancamentosDoBloqueio, mudancaInteira: envio.mudancaInteira },
  );
  return (
    <Janela titulo="Não foi possível enviar" onFechar={onFechar} rodape={<>
      <BotaoDeJanela data-foco-inicial fundo={T.marcaTexto} onClick={onTentar}>Tentar de novo</BotaoDeJanela>
      <BotaoDeJanela fundo={T.redLight} cor={T.redText} onClick={() => onDescartar(envio.bloqueada)} aria-describedby="recusa-consequencia">{botao}</BotaoDeJanela>
      <p id="recusa-consequencia" style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.45, textAlign: 'center' }}>{consequencia}</p>
      <BotaoDeJanela onClick={onFechar}>Fechar</BotaoDeJanela>
    </>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55, marginBottom: 12 }}>
        {antesDeSeguir
          ? 'Um item não pôde ser salvo. Resolva-o antes de encerrar ou apagar o ciclo:'
          : 'Sua conta não aceitou este item, e o que veio depois dele está esperando:'}
      </p>
      <div style={{ background: T.bgAlt, borderRadius: T.rP, padding: '12px 16px', fontSize: T.fTexto, fontWeight: 700, color: T.text, lineHeight: 1.4, overflowWrap: 'anywhere' }}>
        {item}
      </div>
    </Janela>
  );
}

// A pessoa pediu para trocar ou apagar o ciclo com a importação dos dados do aparelho pela metade.
function JanelaTerminarDeTrazer({ texto, onTerminar, onFechar }) {
  return (
    <Janela titulo="Falta trazer parte dos dados" onFechar={onFechar} rodape={<>
      <BotaoDeJanela data-foco-inicial fundo={T.marcaTexto} onClick={onTerminar} aria-describedby="terminar-texto">Terminar agora</BotaoDeJanela>
      <BotaoDeJanela onClick={onFechar}>Fechar</BotaoDeJanela>
    </>}>
      <p id="terminar-texto" style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>{texto}</p>
    </Janela>
  );
}

// Sair da conta, no menu e nas telas de trazer os dados e de modo de uso: com alterações por enviar, confirma antes.
function useSaida(sinc, onSair) {
  const [aberta, setAberta] = React.useState(false);
  function pedirSaida() {
    if (sinc.situacao().pendentes) setAberta(true);
    else onSair();
  }
  const fecharSaida = () => setAberta(false);
  return { pedirSaida, fecharSaida, janelaSair: aberta && <JanelaSair onSair={onSair} onFechar={fecharSaida} /> };
}

function JanelaSair({ onSair, onFechar }) {
  return (
    <Janela titulo="Sair agora?" onFechar={onFechar} rodape={<>
      <BotaoDeJanela fundo={T.marcaTexto} onClick={() => { onFechar(); onSair(); }}>Sair mesmo assim</BotaoDeJanela>
      <BotaoDeJanela data-foco-inicial onClick={onFechar}>Cancelar</BotaoDeJanela>
    </>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>
        Há alterações que ainda não estão na sua conta. Elas ficam guardadas neste aparelho e vão para lá na próxima vez que você entrar aqui com a mesma conta.
      </p>
    </Janela>
  );
}

// ─── Próximo estado de cada ação do App ───────────────────────────────────────
// Funções puras, testadas em tests/regressao.test.js.

// `achou` falso: o lançamento saiu do ciclo atual (apagado ou encerrado em outro aparelho).
function aplicarEdicao(state, id, { valor, descricao, categoria, dataLancamento }) {
  if (!state.transacoes.some(t => t.id === id)) return { achou: false, estado: state };
  const editar = t => ({ ...t, valor, descricao, categoria, data: dataLancamento ? dataEditadaISO(t.data, dataLancamento) : t.data });
  return { achou: true, estado: { ...state, transacoes: state.transacoes.map(t => t.id === id ? editar(t) : t) } };
}

// O lançamento é guardado aqui, e não numa ref: o React pode rodar a função do update só mais tarde.
function exclusaoComDesfazer(state, id) {
  const excluida = state.transacoes.find(t => t.id === id);
  return {
    excluir: prev => ({ ...prev, transacoes: prev.transacoes.filter(t => t.id !== id) }),
    desfazer: prev => !excluida || prev.transacoes.some(t => t.id === id) ? prev : {
      ...prev,
      transacoes: [...prev.transacoes, excluida].sort((a, b) => new Date(b.data) - new Date(a.data)),
    },
  };
}

// O estado do banco não entra por baixo de um lançamento sendo digitado, nem com o ciclo em edição ou
// sendo trocado (`cicloAnterior`): o formulário parte do estado de antes. A configuração do primeiro
// ciclo não segura a troca: se a conta já tem um ciclo, ele deve aparecer.
function podeTrocarEstado(tela, cicloAnterior) {
  return !cicloAnterior && !['gasto', 'extra', 'editar'].includes(tela);
}

// O ciclo que a pessoa está vendo no resumo ainda é o atual? Outro aparelho pode ter encerrado aquele e começado outro.
// Editar as datas ou o valor não troca o ciclo; sem login os ciclos não têm id, e o começo é o que os distingue.
function mesmoCiclo(visto, atual) {
  if (!visto?.configurado || !atual?.configurado) return false;
  return visto.cicloId && atual.cicloId ? visto.cicloId === atual.cicloId : visto.dataInicio === atual.dataInicio;
}

// O planejado por categoria e os grupos não são de um ciclo: seguem para o próximo. Só os que existem.
function preferenciasDe({ planejadoCategorias, gruposCategorias }) {
  return { ...(planejadoCategorias && { planejadoCategorias }), ...(gruposCategorias && { gruposCategorias }) };
}

// Arquiva o ciclo atual e zera, à espera da configuração do próximo.
function estadoNovoCiclo(state, { carregarSaldo }) {
  const stats = calcStats(state);
  const cicloFechado = {
    ...(state.cicloId && { id: state.cicloId }),
    dataInicio: state.dataInicio,
    dataFim: new Date().toISOString(),
    diasDoMes: state.diasDoMes,
    valorMensal: state.valorMensal,
    transacoes: state.transacoes,
    totalGastos: stats.totalGastos,
    totalEntradas: stats.totalEntradas,
    saldoFinal: stats.saldoTotalRestante,
  };
  return {
    configurado: false, valorMensal: 0, diasDoMes: 30,
    dataInicio: null, transacoes: [],
    saldoAnterior: carregarSaldo ? stats.saldoTotalRestante : 0,
    ciclosAnteriores: arquivarCiclo(state.ciclosAnteriores, cicloFechado),
    ...preferenciasDe(state),
  };
}

// O que foi lançado depois do último dia do ciclo anterior, num dia do ciclo novo, é do novo. Só quando ele começa do
// zero: com o saldo levado, esses lançamentos já estão no saldo. Os totais do arquivo acompanham: cada um conta uma vez.
function comLancamentosDepoisDoFim(state, inicio) {
  const lista = state.ciclosAnteriores || [], anterior = lista.at(-1);
  const fim = anterior && !state.saldoAnterior ? ultimoDiaDoCiclo(anterior) : null;
  const doNovo = t => fmtDateKey(t.data) > fim && fmtDateKey(t.data) >= inicio;
  const transacoes = fim ? (anterior.transacoes || []).filter(doNovo) : [];
  if (!transacoes.length) return { transacoes, ciclosAnteriores: lista };
  // Somados de novo, nunca descontados: se a conta recusar o ciclo novo, isto pode acontecer mais de uma vez.
  const ficam = anterior.transacoes.filter(t => !doNovo(t)), inicioDele = fmtDateKey(inicioDoCiclo(anterior.dataInicio));
  const contou = t => fmtDateKey(t.data) >= inicioDele && fmtDateKey(t.data) <= fmtDateKey(anterior.dataFim || t.data);
  const soma = tipo => ficam.reduce((s, t) => s + (t.tipo === tipo && contou(t) ? emCentavos(t.valor) : 0), 0);
  const gastos = soma('gasto'), entradas = soma('extra');
  const total = (campo, centavos) => typeof anterior[campo] === 'number' && { [campo]: centavos / 100 };
  const arquivado = { ...anterior, transacoes: ficam,
    ...total('totalGastos', gastos), ...total('totalEntradas', entradas), ...total('saldoFinal', emCentavos(anterior.valorMensal) + entradas - gastos) };
  return { transacoes, ciclosAnteriores: [...lista.slice(0, -1), arquivado] };
}

// `emEdicao`: o ciclo cuja configuração está sendo editada, ou null para um ciclo novo.
function estadoIniciado(state, emEdicao, { valorMensal, diasDoMes, dataInicio }) {
  const { transacoes, ciclosAnteriores } = emEdicao ? { transacoes: emEdicao.transacoes ?? [], ciclosAnteriores: state.ciclosAnteriores || [] }
    : comLancamentosDepoisDoFim(state, dataInicio || fmtDateKey(new Date()));
  return {
    configurado: true,
    // O mesmo ciclo mantém o id; sem isso o banco ficaria com dois ciclos abertos.
    ...(emEdicao?.cicloId && { cicloId: emEdicao.cicloId }),
    valorMensal, diasDoMes,
    dataInicio: dataInicio ? new Date(dataInicio + 'T00:00:00').toISOString() : new Date().toISOString(),
    transacoes,
    ciclosAnteriores,
    ...preferenciasDe(state),
  };
}

function estadoAoCancelar(state, anterior) {
  return anterior ?? state;
}

// `preparar`: com sessão, deixa os ids como o banco aceita (ver prepararRestauracao).
// Uma cópia de antes de existir o planejado não fala dele: fica o de `atual`.
function estadoRestaurado(backup, preparar, atual = {}) {
  const pronto = preparar ? preparar(backup) : backup;
  const doAtual = preferenciasDe(atual);
  return Object.keys(doAtual).length ? { ...pronto, ...doAtual, ...preferenciasDe(pronto) } : pronto;
}

// O que "voltar" faz na tela de lançamento. `inicial` e `atual`: { valor, descricao, categoria, data }.
// 'esperar': a pergunta já está na tela, ou o lançamento acabou de ser salvo e a tela vai fechar sozinha.
// 'desistirDeExcluir': a pergunta "Excluir este lançamento?" está aberta, e voltar fecha só ela.
function saidaDoFormulario({ editando, inicial, atual, perguntando = false, salvo = false, excluindo = false }) {
  if (excluindo && !salvo) return 'desistirDeExcluir';
  if (perguntando || salvo) return 'esperar';
  const centavos = v => Math.round(v * 100);
  if (!editando) return centavos(atual.valor) > 0 ? 'perguntar' : 'sair';
  const mudou = centavos(atual.valor) !== centavos(inicial.valor)
    || atual.descricao.trim() !== inicial.descricao.trim()
    || atual.categoria !== inicial.categoria
    || atual.data !== inicial.data;
  return mudou ? 'perguntar' : 'sair';
}

// O que está por cima fecha primeiro. Os nomes são as chaves de `aberto`, no App.
const ORDEM_DE_FECHAR = ['recusa', 'sairDaConta', 'terminar', 'restaurar', 'recomecar', 'novoCiclo', 'lembretes', 'planejar', 'menu', 'conta', 'organizar'];

// O que o voltar do navegador faz agora. 'sair': nada a fechar, o navegador segue para a página anterior.
function destinoDoVoltar({ tela, aberto = {}, tutorial = false, configurado = true, cicloEmTroca = false, telaDoFechamento = 'painel' }) {
  const alvo = ORDEM_DE_FECHAR.find(nome => aberto[nome]);
  if (alvo) return { acao: 'fechar', alvo };
  if (tutorial) return configurado ? { acao: 'fechar', alvo: 'tutorial' } : { acao: 'sair' };
  if (tela === 'config' || !configurado) {
    if (cicloEmTroca) return { acao: 'cancelarCiclo' };
    return configurado ? { acao: 'tela', tela: 'painel' } : { acao: 'sair' };
  }
  if (['gasto', 'extra', 'editar'].includes(tela)) return { acao: 'formulario' };
  if (tela === 'fechamento') return { acao: 'tela', tela: telaDoFechamento };
  if (['historico', 'analise'].includes(tela)) return { acao: 'tela', tela: 'painel' };
  return { acao: 'sair' };
}

// O contexto depois de um passo de `destinoDoVoltar`. `telaDaEdicao`, `telaDoCiclo` e `telaDoFechamento`: para onde o lançamento, o "Editar ciclo" e o resumo do ciclo voltam.
function aposVoltar(contexto) {
  const { acao, alvo, tela } = destinoDoVoltar(contexto);
  if (alvo === 'tutorial') return { ...contexto, tutorial: false };
  if (acao === 'fechar') return { ...contexto, aberto: { ...contexto.aberto, [alvo]: false } };
  if (acao === 'cancelarCiclo') return { ...contexto, tela: contexto.telaDoCiclo || 'painel', configurado: true, cicloEmTroca: false };
  if (acao === 'formulario') return { ...contexto, tela: contexto.telaDaEdicao || 'painel' };
  if (acao === 'tela') return { ...contexto, tela };
  return contexto;
}

// Quantos "voltar" faltam para sair do app: é o número de entradas que ele mantém no histórico.
function niveisAbertos(contexto) {
  let niveis = 0;
  for (let c = contexto; destinoDoVoltar(c).acao !== 'sair'; c = aposVoltar(c)) niveis += 1;
  return niveis;
}

// `empurrar`: os níveis que ganham uma entrada; `retirar`: quantas entradas saem.
function ajusteDoHistorico(tem, precisa) {
  const empurrar = [];
  for (let nivel = tem + 1; nivel <= precisa; nivel++) empurrar.push(nivel);
  return { empurrar, retirar: Math.max(0, tem - precisa) };
}

// O histórico mudou de nível: quantos passos a pessoa voltou? `alvo`: o nível a que o go() do próprio app
// queria chegar, ou null sem um a caminho; o que passar dele é dela. Avançar não deve nenhum passo.
function passosDaPessoa({ antes, alvo, agora }) {
  return Math.max(0, (alvo ?? antes) - agora);
}

// Um go() do app que não respondeu nesse tempo se perdeu (o normal são alguns milissegundos).
const ESPERA_DO_HISTORICO = 2000;

// ─── Grupos e planejado por categoria ─────────────────────────────────────────
// Informam; nunca entram na conta do "Disponível hoje". Recebem o estado ou uma lista de lançamentos.
const emCentavos = valor => Math.round((Number(valor) || 0) * 100);

// O grupo de uma categoria: o que a pessoa escolheu ou o de início. Null em "Outros".
function grupoDaCategoria(id, gruposCategorias) {
  const { grupo = null } = getCat(id);
  return grupo && (gruposCategorias?.[id] ?? grupo);
}

// O que a janela "Planejar" edita: de cada categoria, o valor (0: sem planejado) e o grupo.
function planoDoEstado({ planejadoCategorias, gruposCategorias }) {
  return Object.fromEntries(CATS.map(c => [c.id, { valor: emCentavos(planejadoCategorias?.[c.id]) / 100, grupo: grupoDaCategoria(c.id, gruposCategorias) }]));
}

const totalDoPlano = plano => Object.values(plano).reduce((soma, c) => soma + emCentavos(c.valor), 0) / 100;

// As categorias que a pessoa mudou desde que a janela abriu.
function mudancasDoPlano(inicial, plano) {
  return Object.keys(plano).filter(id => emCentavos(plano[id].valor) !== emCentavos(inicial[id].valor) || plano[id].grupo !== inicial[id].grupo);
}

// O gasto de uma categoria contra o planejado dela, em reais, ou null sem planejado. `uso`: a parte já usada (1 é tudo).
function contaDoPlanejado(gasto, planejado) {
  const p = emCentavos(planejado), g = emCentavos(gasto);
  return p > 0 ? { planejado: p / 100, resta: Math.max(0, p - g) / 100, acima: Math.max(0, g - p) / 100, uso: g / p } : null;
}

// O que falta ou passou, sem julgar; encerrado o ciclo, é passado.
function textoDoPlanejado({ resta, acima }, encerrado = false) {
  if (acima > 0) return `${fmt(acima)} acima`;
  if (resta === 0) return 'planejado todo usado';
  return encerrado ? `sobraram ${fmt(resta)}` : `ainda dá ${fmt(resta)}`;
}

// Os gastos por grupo, na ordem de GRUPOS, cada um com o total e as categorias dele (com gasto, da maior para a menor;
// depois as que só têm planejado). "Outros" vem no fim, num grupo sem id. Grupo vazio não aparece.
function gastosPorGrupo(transacoes, { planejadoCategorias, gruposCategorias } = {}) {
  const comGasto = gastosPorCategoria(transacoes);
  const soPlanejado = CATS.filter(c => emCentavos(planejadoCategorias?.[c.id]) > 0 && !comGasto.some(g => g.id === c.id)).map(c => ({ ...c, total: 0, lancamentos: [] }));
  const categorias = [...comGasto, ...soPlanejado].map(c => ({ ...c, planejado: emCentavos(planejadoCategorias?.[c.id]) / 100 }));
  return [...GRUPOS, { id: null, label: 'Outros' }].map(g => {
    const dele = categorias.filter(c => grupoDaCategoria(c.id, gruposCategorias) === g.id);
    return { ...g, categorias: dele, total: dele.reduce((soma, c) => soma + emCentavos(c.total), 0) / 100 };
  }).filter(g => g.categorias.length > 0);
}

// A porcentagem de cada total, em inteiros que somam 100: quem tem o maior resto leva o ponto que falta. Uma parte
// que não chega a 1% conta 1, escrita "<1%", tirado da maior.
function porcentagensDosGrupos(totais) {
  const centavos = totais.map(emCentavos);
  const soma = centavos.reduce((s, c) => s + c, 0);
  if (!soma) return totais.map(() => '0%');
  const inteiros = centavos.map(c => Math.floor(c * 100 / soma));
  const falta = 100 - inteiros.reduce((s, n) => s + n, 0);
  const porResto = centavos.map((c, i) => [c * 100 % soma, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of porResto.slice(0, falta)) inteiros[i]++;
  const minimas = centavos.map(c => c > 0 && c * 100 < soma);
  minimas.forEach((minima, i) => {
    if (minima && inteiros[i] === 0) { inteiros[i] = 1; inteiros[inteiros.indexOf(Math.max(...inteiros))]--; }
  });
  return inteiros.map((n, i) => minimas[i] ? '<1%' : `${n}%`);
}

// As porcentagens das categorias do fechamento, em inteiros que somam 100. A categoria sozinha num grupo tem a do grupo.
function porcentagensDoFechamento(itens, grupos) {
  const partes = porcentagensDosGrupos(grupos.map(g => g.total));
  const soma = itens.reduce((s, c) => s + emCentavos(c.total), 0);
  const lista = itens.map(c => {
    const i = grupos.findIndex(g => g.categorias.filter(x => x.total > 0).length === 1 && g.categorias.some(x => x.id === c.id && x.total > 0));
    const exata = emCentavos(c.total) * 100 / soma;
    return { texto: partes[i], exata, n: i < 0 ? Math.max(1, Math.floor(exata)) : parseInt(partes[i], 10) || 1 }; // "<1%" conta 1
  });
  const livres = lista.filter(x => !x.texto && x.exata >= 1);
  for (let falta = 100 - lista.reduce((s, x) => s + x.n, 0); falta && livres.length; falta -= Math.sign(falta)) {
    const peso = x => falta > 0 ? x.exata - x.n : x.n;
    livres.reduce((a, b) => peso(b) > peso(a) ? b : a).n += Math.sign(falta);
  }
  return lista.map(x => x.texto ?? (x.exata < 1 ? '<1%' : `${x.n}%`));
}

// O que se digita num campo do planejado: o texto que fica nele e o valor. Null acima do limite, e o campo não muda.
const LIMITE_DO_PLANEJADO = 999999.99;
function planejadoDigitado(texto) {
  const digitado = texto.replace(/[^0-9,.]/g, '');
  const valor = parseValorBR(digitado);
  return valor > LIMITE_DO_PLANEJADO ? null : { texto: digitado, valor };
}

// Nos primeiros 5 dias, ou com menos de 5 gastos, a parte de cada categoria ainda não diz nada.
function cedoParaComparar(transacoes, { diaAtual, cicloEncerrado }) {
  return !cicloEncerrado && (diaAtual <= 5 || transacoes.filter(t => t.tipo === 'gasto').length < 5);
}

// Ao lançar ou editar um gasto: como fica o planejado da categoria já contando o valor digitado. Na edição, o lançamento
// `id` sai da conta, para não contar duas vezes. `null` sem planejado ou com um dia que não conta neste ciclo.
function avisoDoPlanejado(state, { id = null, categoria, valor, data }) {
  const cat = getCat(categoria);
  const novo = { id, tipo: 'gasto', categoria, valor, data };
  const doCiclo = lancamentosDoCiclo({ ...state, transacoes: [...(state.transacoes || []).filter(t => !id || t?.id !== id), novo] });
  if (!doCiclo.includes(novo)) return null;
  const gasto = gastosPorCategoria(doCiclo).find(c => c.id === cat.id)?.total ?? 0;
  const conta = contaDoPlanejado(gasto, state.planejadoCategorias?.[cat.id]);
  if (!conta) return null;
  const texto = textoDoPlanejado(conta, calcStats(state).cicloEncerrado);
  return { texto: `${cat.label}: ${texto}${conta.acima > 0 ? ' do planejado' : ''}`, acima: conta.acima > 0 };
}

// A categoria que está mais perto do planejado, ou mais acima dele, a partir de 80%. Encerrado o ciclo, nenhuma.
function categoriaMaisApertada(state) {
  if (calcStats(state).cicloEncerrado) return null;
  const contas = gastosPorCategoria(lancamentosDoCiclo(state)).map(c => ({ ...c, conta: contaDoPlanejado(c.total, state.planejadoCategorias?.[c.id]) }));
  return contas.filter(c => c.conta?.uso >= 0.8).sort((a, b) => b.conta.uso - a.conta.uso)[0] ?? null;
}

// Só o que mudou entra no estado: o resto pode ter chegado de outro aparelho com a janela aberta. Guarda só o grupo
// diferente do de início, e nenhum valor zerado.
function aplicarPlano(state, inicial, plano) {
  const planejadoCategorias = { ...state.planejadoCategorias }, gruposCategorias = { ...state.gruposCategorias };
  for (const id of mudancasDoPlano(inicial, plano)) {
    const { valor, grupo } = plano[id];
    if (emCentavos(valor) !== emCentavos(inicial[id].valor)) {
      if (emCentavos(valor) > 0) planejadoCategorias[id] = emCentavos(valor) / 100;
      else delete planejadoCategorias[id];
    }
    if (grupo !== inicial[id].grupo) {
      if (grupo !== getCat(id).grupo) gruposCategorias[id] = grupo;
      else delete gruposCategorias[id];
    }
  }
  return { ...state, planejadoCategorias, gruposCategorias };
}

// Texto como a busca o compara: sem acento e em minúsculas ("farmacia" acha "Farmácia").
function semAcento(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// A busca do Histórico: pela descrição, pela categoria ou pelo começo do valor ("61", "61,00", "R$ 1.234,5" ou "12.7").
function combinaComBusca({ descricao, categoria, valor }, busca) {
  const procurado = semAcento(busca);
  if (!procurado || [descricao, categoria].some(texto => semAcento(texto).includes(procurado))) return true;
  const numero = procurado.replace(/^[-−+]?\s*(r\$)?\s*/, '');
  if (!/^\d[\d.,]*$/.test(numero)) return false;
  const digitado = numero.replace(/\.(?=\d{3}(\D|$))/g, '').replace('.', ',');
  return valor.toFixed(2).replace('.', ',').startsWith(digitado);
}

// Quantos lançamentos há numa lista e quanto somam, com gastos e entradas separados (em centavos na conta, para fechar).
function somaDaLista(lista) {
  const somar = tipo => lista.filter(t => t.tipo === tipo).reduce((soma, t) => soma + Math.round(t.valor * 100), 0) / 100;
  return { quantos: lista.length, gastos: somar('gasto'), entradas: somar('extra') };
}

// "3 lançamentos · R$ 112,50"; com gastos e entradas juntos, os dois aparecem, para um não descontar do outro.
function textoDaSoma({ quantos, gastos, entradas }) {
  const soma = gastos && entradas ? `${fmt(gastos)} em gastos · ${fmt(entradas)} em entradas` : fmt(gastos || entradas);
  return `${contar(quantos, 'lançamento', 'lançamentos')} · ${soma}`;
}

// Os sete dias de "Esta semana", de segunda a domingo: quanto se gastou em cada um e se ele já passou, é hoje, falta ou
// está `fora` do ciclo. Um dia fora fica vazio, mesmo com lançamento: ele não conta em nenhum número da tela.
function semanaDoCiclo(state) {
  const { hojeDate, inicioDate } = janelaDoCiclo(state);
  const fim = new Date(inicioDate);
  fim.setDate(fim.getDate() + Math.round(state.diasDoMes) - 1);
  return Array.from({ length: 7 }, (_, i) => {
    const data = new Date(hojeDate);
    data.setDate(data.getDate() - (data.getDay() + 6) % 7 + i);
    const situacao = data < inicioDate || data > fim ? 'fora' : data > hojeDate ? 'falta' : data < hojeDate ? 'passou' : 'hoje';
    const chave = fmtDateKey(data);
    const conta = situacao === 'passou' || situacao === 'hoje';
    const centavos = conta ? (state.transacoes || []).reduce((soma, t) => soma + (t && t.tipo === 'gasto' && fmtDateKey(t.data) === chave ? Math.round(t.valor * 100) : 0), 0) : 0;
    return { data, situacao, gasto: centavos / 100 };
  });
}

// O valor escrito em cima de uma barra comprimida: acima de 3x a cota, a altura já não diz quanto foi. `passo`: largura
// de uma coluna; se algum valor não cabe nela com "R$", todos ficam só com o número.
function valoresAcimaDaBarra(gastos, cota, passo) {
  const textos = gastos.map(v => cota > 0 && v > cota * 3 ? fmt(Math.round(v)).replace(/,00$/, '') : '');
  return textos.some(x => x.length * 7 > passo) ? textos.map(x => x.replace(/^R\$\s*/, '')) : textos;
}

// Um aviso de que deu certo (`sucesso`, dado por quem avisa), sem nada para tocar: sai quando a pessoa abre outro
// lançamento. Falha e "Desfazer" ficam.
function avisoDeSucesso(aviso) {
  return Boolean(aviso) && !aviso.action && Boolean(aviso.sucesso);
}

// Que linha recebe o foco na volta da edição: a do lançamento ou, se ele foi excluído, a vizinha (a de baixo, depois a de
// cima). null: nenhuma. `existe`: o lançamento ainda está no ciclo, mesmo que fora da lista à vista.
function linhaDaVolta({ id, ids }, naTela, existe) {
  if (naTela(id)) return id;
  if (existe) return null;
  const i = ids.indexOf(id);
  return [ids[i + 1], ids[i - 1]].find(vizinha => vizinha !== undefined && naTela(vizinha)) ?? null;
}

// ── Período de um ciclo ── Os dias são textos 'aaaa-mm-dd'; a conta é ao meio-dia local, longe da virada do dia.
function somarDias(dia, n) {
  const d = new Date(dia + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return fmtDateKey(d);
}

function diasEntre(de, ate) {
  return Math.round((new Date(ate + 'T12:00:00') - new Date(de + 'T12:00:00')) / 86400000);
}

// O último dia de um ciclo arquivado: o planejado ou, se foi encerrado antes dele, o dia do encerramento.
function ultimoDiaDoCiclo({ dataInicio, diasDoMes, dataFim }) {
  const valida = d => Boolean(d) && !isNaN(new Date(d).getTime());
  if (!valida(dataInicio)) return null;
  const planejado = somarDias(fmtDateKey(inicioDoCiclo(dataInicio)), Math.max(1, Math.round(Number(diasDoMes)) || 1) - 1);
  const encerrado = valida(dataFim) ? fmtDateKey(dataFim) : planejado;
  return encerrado < planejado ? encerrado : planejado;
}

// O período que a configuração propõe. Sem ciclo anterior, 30 dias a partir de hoje; com ele, a mesma duração,
// menos a de 1 ou 2 dias, que o app já trata como engano.
// `incluir`: há quantos dias o anterior terminou, quando o novo começa no dia seguinte ao fim dele (de 2 a 15 dias, e só
// se o novo chegar até hoje); 0 quando começa hoje.
function periodoSugerido(anterior, hoje) {
  const dele = Math.round(Number(anterior?.diasDoMes)) || 0;
  const dias = dele < 3 ? 30 : dele;
  const fim = anterior ? ultimoDiaDoCiclo(anterior) : null;
  const passados = fim ? diasEntre(fim, hoje) : 0;
  const incluir = passados >= 2 && passados <= Math.min(15, dias) ? passados : 0;
  return { inicio: incluir ? somarDias(fim, 1) : hoje, dias, incluir };
}

// Depois de "Começar hoje": hoje está dentro, então fica fora um dia a menos do que os que entrariam
function textoDosDiasFora(incluir) {
  return incluir === 2 ? 'Ontem fica fora do ciclo' : `Os ${incluir - 1} dias antes de hoje ficam fora do ciclo`;
}

// O valor do próximo ciclo. O arquivo guarda só o total, com o saldo levado já somado: repetir o total somaria o saldo
// de novo a cada ciclo. `valor` só vem quando não havia saldo a levar: o ciclo é o único, ou o de antes fechou em zero.
// Nos outros casos o total é só uma `oferta`. Um total menor que o saldo não prova nada: a pessoa pode ter editado o ciclo.
function valorSugerido(ciclosAnteriores) {
  const lista = ciclosAnteriores || [];
  const total = Math.max(0, Number(lista.at(-1)?.valorMensal) || 0);
  const antes = lista.at(-2);
  const semSaldo = !antes || (typeof antes.saldoFinal === 'number' && Math.round(antes.saldoFinal * 100) === 0);
  return semSaldo ? { valor: total, oferta: 0 } : { valor: 0, oferta: total };
}

// Os gastos que contaram num ciclo arquivado: do início ao dia do encerramento. Sem as duas datas, todos; o fim igual ao
// início é o de um ciclo que nunca foi encerrado (ver fecharAbertoAntigo), e o total dele também soma todos.
function gastosDoArquivado({ transacoes, dataInicio, dataFim }) {
  const gastos = (transacoes || []).filter(t => t?.tipo === 'gasto');
  const [de, ate] = [inicioDoCiclo(dataInicio || NaN), new Date(dataFim || NaN)];
  if (isNaN(de) || isNaN(ate) || +new Date(dataInicio) === +ate) return gastos.length;
  return gastos.filter(t => fmtDateKey(t.data) >= fmtDateKey(de) && fmtDateKey(t.data) <= fmtDateKey(ate)).length;
}

// Primeiro e último dia de um atalho. `inicioAtual`: na edição do ciclo, o início fica e só o fim muda.
function periodoDoAtalho(id, hoje, inicioAtual) {
  const inicio = inicioAtual || hoje;
  const dias = { d30: 30, d15: 15, d7: 7 }[id];
  if (dias) return { inicio, fim: somarDias(inicio, dias - 1) };
  const [ano, mes] = (inicio > hoje ? inicio : hoje).split('-').map(Number);
  const proximo = id === 'proximoMes' ? 1 : 0;
  return { inicio: proximo && !inicioAtual ? fmtDateKey(new Date(ano, mes, 1)) : inicio, fim: fmtDateKey(new Date(ano, mes + proximo, 0)) };
}

// Quantos lançamentos deixam de contar se o ciclo passar a começar em `inicio`
function quantosFicamFora(state, inicio) {
  const transacoes = state.transacoes || [];
  return transacoes.length - lancamentosDoCiclo({ transacoes, dataInicio: inicio + 'T00:00:00' }).length;
}

// A duração no fechamento: "30 dias" ou, encerrado antes do fim, "12 de 30 dias"
function textoDoDiaDoCiclo({ diaAtual }, dias) {
  return diaAtual === 0 ? 'Ainda não começou' : `Dia ${diaAtual} de ${dias}`;
}

function textoDosDiasRestantes({ diasRestantes, cicloEncerrado, diasParaComecar }) {
  if (diasParaComecar > 0) return diasParaComecar === 1 ? 'Começa amanhã' : `Começa em ${diasParaComecar} dias`;
  if (cicloEncerrado) return 'Ciclo encerrado';
  return diasRestantes === 0 ? 'Último dia do ciclo' : contar(diasRestantes, 'dia restante', 'dias restantes');
}

function duracaoDoCiclo({ diaAtual, diasRestantes }) {
  const antesDoFim = diasRestantes > 0;
  const total = contar(diaAtual + diasRestantes, 'dia', 'dias');
  if (diaAtual === 0) return { antesDoFim, texto: `${total}, ainda não começou` };
  return { antesDoFim, texto: antesDoFim ? `${diaAtual} de ${total}` : total };
}

// As quatro maiores, e o resto numa linha só: a soma continua sendo o gasto total.
function categoriasDoFechamento(categorias) {
  const resto = categorias.slice(4).reduce((soma, c) => soma + c.total, 0);
  return [...categorias.slice(0, 4), ...(resto > 0 ? [{ id: 'resto', emoji: '🗂️', label: 'Outras categorias', total: resto }] : [])];
}

// ── Fechamento ── Cada conclusão só é escrita quando os dados a provam; senão, null, e o bloco usa um título neutro.

// A conta do resultado, em centavos inteiros: planejado + entradas − gasto dá sempre `resultado`. Uma fração de centavo
// vinda de uma cópia antiga fica no planejado. `pct`: a parte já gasta do que havia.
function contaDoFechamento(state, stats) {
  const resultado = emCentavos(stats.saldoTotalRestante), entradas = emCentavos(stats.totalEntradas), gasto = emCentavos(stats.totalGastos);
  const planejado = resultado - entradas + gasto;
  return { planejado: planejado / 100, entradas: entradas / 100, gasto: gasto / 100, resultado: resultado / 100, pct: usoDoCiclo(stats.totalGastos, state.valorMensal + stats.totalEntradas).pct };
}

// O grupo que levou mais da metade do gasto. "Outros" não é um grupo: não vira conclusão.
function conclusaoDosGrupos(grupos) {
  const total = grupos.reduce((soma, g) => soma + emCentavos(g.total), 0);
  const maior = grupos.find(g => g.id && emCentavos(g.total) * 2 > total);
  if (!maior) return null;
  return emCentavos(maior.total) === total ? `Todo o gasto foi para ${maior.label}` : `A maior parte foi para ${maior.label}`;
}

// Em quantos dias o gasto coube na cota, com a mesma comparação das barras. Com menos de 5 gastos, um dia vazio pode ser só
// falta de registro; dentro da cota em menos da metade dos dias, o gráfico já mostra, sem cobrança. `fora`: `temGastoForaDosDias`.
function conclusaoDosDias(gastos, cota, quantosGastos, fora = false) {
  const dias = gastos.length, dentro = gastos.filter(v => !passouDaCota(v, cota)).length;
  if (fora || dias < 2 || !(cota > 0) || quantosGastos < 5 || dentro * 2 < dias) return null;
  return dentro === dias ? `Você ficou dentro da cota nos ${dias} dias` : `Você ficou dentro da cota em ${dentro} de ${dias} dias`;
}

// Gasto com data depois do último dia do gráfico: conta no resultado e em nenhum dos dias
function temGastoForaDosDias(state, dias) {
  return lancamentosDoCiclo(state).some(t => t.tipo === 'gasto' && diasEntre(fmtDateKey(inicioDoCiclo(state.dataInicio)), fmtDateKey(t.data)) >= dias);
}

// Antes do fim, a sobra inclui a cota dos dias que ainda vêm: "Disponível hoje" (o mesmo do painel) é a parte até aqui.
function notaDosDiasQueFaltam({ saldoTotalRestante, disponivelHoje, diasRestantes }) {
  if (diasRestantes <= 0 || saldoTotalRestante <= 0 || saldoTotalRestante <= disponivelHoje) return null;
  const quais = diasRestantes === 1 ? 'do dia que falta' : `dos ${diasRestantes} dias que faltam`;
  return disponivelHoje > 0 ? `Disponível hoje: ${fmt(disponivelHoje)}. O resto é ${quais}.` : `Esse valor é ${quais}.`;
}

// As categorias com planejado, da mais usada para a menos usada, cada uma com a conta dela.
function planejadoDoFechamento(state) {
  return gastosPorGrupo(lancamentosDoCiclo(state), state).flatMap(g => g.categorias)
    .map(c => ({ ...c, conta: contaDoPlanejado(c.total, c.planejado) })).filter(c => c.conta).sort((a, b) => b.conta.uso - a.conta.uso);
}

// `categorias`: as de `planejadoDoFechamento`, pelo menos uma.
function conclusaoDoPlanejado(categorias, encerrado) {
  const acima = categorias.filter(c => c.conta.acima > 0);
  if (acima.length === 1) return `${acima[0].label} passou ${fmt(acima[0].conta.acima)} do planejado`;
  if (acima.length > 1) return `${acima.length} categorias passaram do planejado`;
  if (categorias.length === 1) return `${categorias[0].label} ${encerrado ? 'ficou' : 'está'} dentro do planejado`;
  return `As ${categorias.length} categorias ${encerrado ? 'ficaram' : 'estão'} dentro do planejado`;
}

// O dia mais caro e a maior compra. Null com um só, que não se compara com nada, ou com dois iguais no alto.
function destaquesDoFechamento(state, gastosDosDias) {
  const unicoMaior = (lista, valor) => {
    const [a, b] = lista.filter(x => valor(x) > 0).sort((x, y) => valor(y) - valor(x));
    return b && valor(a) > valor(b) ? a : null;
  };
  return {
    dia: unicoMaior(gastosDosDias.map((gasto, i) => ({ dia: i + 1, gasto })), d => d.gasto),
    compra: unicoMaior(lancamentosDoCiclo(state).filter(t => t.tipo === 'gasto'), t => Number(t.valor) || 0),
  };
}

// Média por dia e resultado do ciclo anterior. Null sem ele, com as datas ou os totais incompletos, sem nenhum gasto, ou com
// menos de 3 dias, que o app trata como engano. O fim igual ao início é o de um ciclo que nunca foi encerrado.
function cicloAnteriorResumido(ciclosAnteriores) {
  const c = ciclosAnteriores?.at(-1);
  const fim = c?.dataFim && +new Date(c.dataFim) !== +new Date(c.dataInicio) ? ultimoDiaDoCiclo(c) : null;
  if (!fim || !(c.totalGastos > 0) || typeof c.saldoFinal !== 'number') return null;
  const dias = diasEntre(fmtDateKey(inicioDoCiclo(c.dataInicio)), fim) + 1;
  return dias < 3 ? null : { media: Math.round(c.totalGastos / dias * 100) / 100, saldo: c.saldoFinal };
}

// "Sobraram R$ 12,00", "Faltou R$ 1,50"; com o ciclo ainda aberto, "Sobram" e "Falta"; sem sobra nem falta, vazio
function verboDoResultado(valor, aberto = false) {
  const v = emCentavos(valor), um = Math.abs(v) < 200;
  if (v === 0) return '';
  if (aberto) return v > 0 ? (um ? 'Sobra' : 'Sobram') : um ? 'Falta' : 'Faltam';
  return v > 0 ? (um ? 'Sobrou' : 'Sobraram') : um ? 'Faltou' : 'Faltaram';
}

// Passou da metade do ciclo sem nenhum gasto: pedir "mais alguns dias" já não faz sentido
function semGastoNoCiclo({ totalGastos, diaAtual, diasRestantes }) {
  return totalGastos === 0 && diaAtual > diasRestantes;
}

// "1 ciclo anterior", "2 ciclos anteriores"
function contar(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

// O campo de valor do computador guarda o mesmo `raw` do teclado desenhado (centavos, como texto, até 7 dígitos).
// Digitar: valem os dígitos que ficaram no campo, na ordem em que estão.
function valorDigitado(texto, rawAnterior) {
  const raw = texto.replace(/\D/g, '').replace(/^0+/, '');
  // Um valor importado pode já passar do limite: apagar continua valendo
  return raw.length > 7 && raw.length >= rawAnterior.length ? { raw: rawAnterior, limite: true } : { raw, limite: false };
}

// Colar: o texto é um valor em reais, com ou sem centavos ("45" são R$ 45,00; "1 500", R$ 1.500,00). Em centavos, só o que
// se digita tecla a tecla. Sem um valor certo, o campo fica como estava.
function valorColado(texto, rawAnterior) {
  const centavos = Math.round(valorDeTexto(texto) * 100);
  if (!centavos) return { raw: rawAnterior, limite: false };
  const raw = String(centavos);
  return raw.length > 7 ? { raw: rawAnterior, limite: true } : { raw, limite: false };
}

// Texto solto no campo, ditado ou posto de uma vez pela sugestão do teclado, sem o evento de colar: é lido do mesmo jeito.
function entrouDeUmaVez({ inputType, data }) {
  return ['insertFromDrop', 'insertFromPaste', 'insertReplacementText'].includes(inputType) || (inputType === 'insertText' && data?.length > 1);
}

// A parte cheia de uma barra de progresso, do tamanho do trilho (que corta o que passa dele): ela desliza, sem mudar de tamanho.
function parteDaBarra(parte) {
  return { height: '100%', borderRadius: T.rPilula, transform: `translateX(${(parte - 1) * 100}%)`, transition: 'transform 0.5s ease' };
}

// Coluna "Descrição" da tabela do Histórico: do tamanho do nome mais comprido (cerca de 8 px por letra, mais o emoji e o
// respiro), para a categoria ficar perto dele. O espaço que sobra vai para a coluna da categoria.
function larguraDaDescricao(nomes) {
  return Math.min(380, Math.max(220, 68 + 8 * Math.max(0, ...nomes.map(nome => nome.length))));
}

// Na tabela larga (`livre` é a largura dela), a sobra se divide entre a descrição e a categoria, para nenhuma ficar longe do valor.
// A categoria guarda pelo menos 150; as outras três colunas somam 472.
function descricaoNaTabelaLarga(nomes, livre) {
  return Math.round(Math.min(Math.max(larguraDaDescricao(nomes), livre * 0.32), livre - 622));
}

// Tamanho do número principal: o maior que cabe em `larguraUtil`, com cerca de 0,56 do tamanho por caractere.
function tamanhoDoNumero(texto, maximo, larguraUtil) {
  return Math.max(24, Math.min(maximo, Math.floor(larguraUtil / (0.56 * texto.length))));
}

// Alturas do gráfico da semana, em px. A linha da cota fica entre 1/3 e 2/3 de `altura`; um dia muito acima
// da cota comprime só o pedaço que passou, e o gráfico nunca sai do cartão.
function escalaDaSemana(valores, cota, altura) {
  const maior = Math.max(...valores, cota, 1);
  const linha = cota > 0 ? Math.min(altura * 2 / 3, Math.max(altura / 3, altura * cota / maior)) : 0;
  const porReal = cota > 0 ? linha / cota : altura / maior;
  const acima = maior > cota ? Math.min(porReal, (altura - linha) / (maior - cota)) : porReal;
  return { linha, alturas: valores.map(v => v <= cota ? v * porReal : linha + (v - cota) * acima) };
}

// Quanto foi gasto em cada dia do ciclo, do primeiro até hoje. O que foi lançado depois do último dia entra nas somas
// do ciclo, mas não é gasto de nenhum dia dele.
function gastosPorDia(state, stats) {
  const fim = inicioDoCiclo(state.dataInicio);
  fim.setDate(fim.getDate() + Math.round(state.diasDoMes) - 1);
  const noCiclo = state.transacoes.filter(t => fmtDateKey(t.data) <= fmtDateKey(fim));
  const { dias, hoje, gasto } = pontosDoAcumulado({ ...state, transacoes: noCiclo }, stats);
  return { dias, hoje, gastos: gasto.slice(1).map((v, i) => Math.round((v - gasto[i]) * 100) / 100) };
}

// Nomes embaixo das barras de um ciclo inteiro. "Hoje" vem primeiro, depois as pontas e, onde sobra lugar, os dias
// de 5 em 5 (todos, num ciclo curto). `x` e `w` são a caixa do nome, em px.
function eixoDosDias(dias, hoje, encerrado, largura) {
  const passo = largura / dias;
  const pulo = dias <= 15 && passo >= 20 ? 1 : [5, 10, 25, 50, 100].find(p => p * passo >= 24) || dias;
  const pedidos = [...(encerrado ? [] : [[hoje, 'Hoje']]), [1, 'Dia 1'], [dias, `Dia ${dias}`]];
  for (let dia = pulo; dia < dias; dia += pulo) pedidos.push([dia, String(dia)]);
  const postos = [];
  for (const [dia, texto] of pedidos) {
    const w = texto.length * 7;
    const x = Math.min(largura - w, Math.max(0, (dia - 0.5) * passo - w / 2));
    if (postos.every(p => x >= p.x + p.w + 6 || p.x >= x + w + 6)) postos.push({ dia, texto, x, w });
  }
  return postos.sort((a, b) => a.x - b.x);
}

// Onde escrever "Cota R$ X" e "Média R$ X": o lugar mais perto da linha de cada uma, de preferência à direita,
// sem cobrir barra, linha nem o outro rótulo. Um em cima do outro, seguem a ordem das linhas. `y` é a base da caixa (15 de altura) a partir do chão do gráfico;
// no pior caso ela fica logo acima da barra mais alta.
function rotulosDasLinhas(linhas, { alturas, linha, dias, largura, altura }) {
  const ALTO = 15, passo = largura / dias;
  const postos = [];
  for (const { id, texto, y: alvo } of [...linhas].sort((a, b) => a.y - b.y)) { // a de baixo primeiro
    const w = Math.min(largura, texto.length * 6.6 + 8);
    let melhor = null;
    for (let x = largura - w; x >= 0; x -= 8) {
      const chao = Math.max(0, ...alturas.filter((_, i) => i * passo < x + w && (i + 1) * passo > x)) + 2;
      const sobreDiasQueFaltam = x + w > alturas.length * passo;
      for (let y = (alvo + 3) % 1; y <= altura + 5; y++) {
        const custo = Math.max(y - alvo - 3, alvo - y - ALTO, 0) + Math.min(20, (largura - x - w) * 0.25)
          + (sobreDiasQueFaltam && y < linha ? 30 : 0)
          + (y < chao ? 200 : 0)
          + (linhas.some(l => l.y > y - 3 && l.y < y + ALTO) ? 200 : 0)
          + (postos.some(p => x < p.x + p.w + 4 && p.x < x + w + 4 && y < p.y + ALTO + 1) ? 1000 : 0);
        if (!melhor || custo < melhor.custo) melhor = { id, texto, x, y, w, custo };
      }
    }
    postos.push(melhor);
  }
  return postos;
}

// O dia (de 1 a `hoje`) da coluna em que o ponto caiu; num dia que falta, nenhum.
function diaNoPonto(x, largura, dias, hoje) {
  if (!(largura > 0)) return null;
  const dia = Math.min(dias, Math.max(1, Math.floor(x / largura * dias) + 1));
  return dia <= hoje ? dia : null;
}

// Onde pôr o balão do dia escolhido, em px da janela: em cima do gráfico (`topo`) ou, sem lugar ali, embaixo (`pe`), sempre
// dentro da `tela`. Assim ele nunca cobre a barra do dia, "Cota" nem "Média". `cabe`: falso quando não há altura em nenhum
// dos dois; aí ele fica no lado maior, encostado na borda da tela.
function lugarDoValor({ centro, w, h, topo, pe, tela, coluna = null, rotulos = [] }) {
  const VAO = 8;
  const x = Math.max(tela.esq + VAO, Math.min(tela.dir - VAO - w, centro - w / 2));
  const emCima = topo - VAO - h, embaixo = pe + VAO;
  if (emCima >= tela.topo + VAO) return { x, y: emCima, cabe: true };
  if (embaixo + h <= tela.pe - VAO) return { x, y: embaixo, cabe: true };
  // Ao lado da coluna do dia, por cima dos vizinhos: só em tela larga, onde o resto do gráfico continua à vista
  if (coluna && tela.dir - tela.esq >= 2 * w) {
    const min = tela.topo + VAO, max = tela.pe - VAO - h;
    const alturas = [Math.max(min, Math.min(max, topo)), ...rotulos.flatMap(r => [r.pe + VAO, r.topo - VAO - h])].filter(y => y >= min && y <= max);
    for (const x of [coluna.dir + VAO, coluna.esq - VAO - w].filter(x => x >= tela.esq + VAO && x + w <= tela.dir - VAO)) {
      const y = alturas.find(y => !rotulos.some(r => x < r.dir && x + w > r.esq && y < r.pe && y + h > r.topo));
      if (y !== undefined) return { x, y, cabe: true };
    }
  }
  return { x, y: topo - tela.topo > tela.pe - pe ? tela.topo + VAO : Math.max(tela.topo + VAO, tela.pe - VAO - h), cabe: false };
}

// Os cartões do painel que mudam de lugar no computador, na ordem de leitura. O do dia e os avisos ficam sempre no começo.
const ORDEM_PADRAO = ['resumo', 'semana', 'lista'];

// Em que coluna fica cada cartão. A lista é o cartão comprido, e as regras dela é que mantêm o painel sem buraco: no `largo`
// ela tem uma coluna só dela, no meio ou no fim (a largura vai junto); no `trilho` fica na segunda, antes ou depois de um
// gráfico, e o outro vai para baixo do cartão do dia. Encerrado no `largo`, o cartão do dia é curto: o segundo gráfico desce
// para baixo dele e o primeiro fica com a coluna. `presentes`: os cartões que existem agora.
function colunasDoPainel(ordem, formato, encerrado, presentes = ORDEM_PADRAO) {
  const lista = ordem.filter(id => presentes.includes(id)), graficos = lista.filter(id => id !== 'lista');
  if (formato === 'trilho') return [[graficos[0]], lista.filter(id => id !== graficos[0])];
  const doDia = encerrado ? graficos.slice(1) : [], doMeio = encerrado ? graficos.slice(0, 1) : graficos;
  return ordem[0] === 'lista' ? [doDia, ['lista'], doMeio] : [doDia, doMeio, ['lista']];
}

// A ordem guardada neste aparelho, conferida: um nome desconhecido ou repetido sai, um cartão que falta entra depois do que
// vem antes dele no padrão, e uma ordem que o formato não aceita vira o padrão.
function ordemDoPainel(guardada, formato) {
  if (!Array.isArray(guardada)) return ORDEM_PADRAO;
  const ordem = guardada.filter((id, i) => ORDEM_PADRAO.includes(id) && guardada.indexOf(id) === i);
  if (ordem.length === 0) return ORDEM_PADRAO;
  ORDEM_PADRAO.forEach((id, i) => { if (!ordem.includes(id)) ordem.splice(ordem.indexOf(ORDEM_PADRAO[i - 1]) + 1, 0, id); });
  return ordem.indexOf('lista') === (formato === 'trilho' ? 0 : 1) ? ORDEM_PADRAO : ordem;
}

// A ordem com `id` no lugar de `alvo`, ou null se ele não pode ficar ali. Dois gráficos trocam de lugar um com o outro; no
// `largo`, um gráfico e a lista trocam as colunas inteiras.
function trocarCartoes(ordem, formato, encerrado, presentes, id, alvo) {
  if (id === alvo) return null;
  const inteira = formato === 'largo' && [id, alvo].includes('lista');
  const graficos = ordem.filter(x => x !== 'lista');
  const nova = inteira ? (ordem[0] === 'lista' ? [...graficos, 'lista'] : ['lista', ...graficos])
    : ordem.map(x => x === id ? alvo : x === alvo ? id : x);
  if (ordemDoPainel(nova, formato).some((x, i) => x !== nova[i])) return null;
  const coluna = (lista, x) => colunasDoPainel(lista, formato, encerrado, presentes).findIndex(c => c.includes(x));
  return coluna(nova, id) === coluna(ordem, alvo) ? nova : null;
}

// Para onde `id` vai com "Mover para cima, para baixo, para a esquerda, para a direita": a nova ordem, ou null. Para os lados
// vale a coluna mais perto que o aceite e, nela, a mesma altura primeiro.
function moverCartao(ordem, formato, encerrado, presentes, id, lado) {
  const colunas = colunasDoPainel(ordem, formato, encerrado, presentes);
  const c = colunas.findIndex(x => x.includes(id)), linha = colunas[c].indexOf(id);
  const troca = alvo => alvo ? trocarCartoes(ordem, formato, encerrado, presentes, id, alvo) : null;
  if (lado === 'cima' || lado === 'baixo') return troca(colunas[c][linha + (lado === 'cima' ? -1 : 1)]);
  const passo = lado === 'esq' ? -1 : 1;
  for (let i = c + passo; colunas[i]; i += passo) {
    for (const alvo of [colunas[i][linha], ...colunas[i]]) { const nova = troca(alvo); if (nova) return nova; }
  }
  return null;
}

// Um dia passou da cota? Em centavos, como os dois valores são escritos: as barras, as frases e o balão perguntam aqui.
function passouDaCota(gasto, cota) {
  return emCentavos(gasto) > emCentavos(cota);
}

const DICA_DO_BALAO = { mouse: 'Clique para abrir no Histórico', teclado: 'Enter abre no Histórico' };

// O que houve num dia do gráfico (`data` e `gasto`, o total da barra): quanto deu, contra a cota, e as três maiores compras.
// `passou` marca a compra em que a soma do dia, na ordem do horário, saiu da cota. Só quando todos os gastos do dia têm hora
// real e ela não empata com outra: sem isso a ordem não é conhecida. Fora das três, essa compra entra na lista também.
// O dia de hoje ainda não acabou: nada nele é dito como resultado. `ultimo`: o id do gasto mais novo do dia.
function resumoDoDia(state, { data, gasto }, cota) {
  const chave = fmtDateKey(data), hoje = chave === fmtDateKey(hojeDoApp());
  const quando = t => new Date(t.data).getTime();
  const gastos = lancamentosDoCiclo(state).filter(t => t.tipo === 'gasto' && fmtDateKey(t.data) === chave).sort((a, b) => quando(a) - quando(b));
  const total = emCentavos(gasto), limite = emCentavos(cota);

  let soma = 0;
  const cruzou = limite > 0 && gastos.every(t => temHoraReal(t.data)) ? gastos.find(t => (soma += emCentavos(t.valor)) > limite) : null;
  const passou = cruzou && gastos.every(t => t === cruzou || quando(t) !== quando(cruzou)) ? cruzou : null;

  const maiores = [...gastos].sort((a, b) => b.valor - a.valor).slice(0, 3);
  if (passou && !maiores.includes(passou)) maiores.push(passou);
  const semana = data.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  return {
    chave, titulo: `${hoje ? 'Hoje' : semana.charAt(0).toUpperCase() + semana.slice(1)}, ${diaCurto(data).replace(/\.$/, '')}`,
    valor: total > 0 ? fmt(total / 100) : '',
    comparacao: total === 0 ? `Nenhum gasto${hoje ? ' até agora' : ''}`
      : !(limite > 0) ? ''
      : total > limite ? `${fmt((total - limite) / 100)} acima da cota${hoje ? ' até agora' : ''}`
      : hoje ? 'Ainda dentro da cota'
      : total === limite ? 'Igual à cota' : `${fmt((limite - total) / 100)} abaixo da cota`,
    itens: maiores.map(t => ({ id: t.id, emoji: getCat(t.categoria).emoji, nome: t.descricao || getCat(t.categoria).label, valor: t.valor, passou: t === passou })),
    resto: gastos.length - maiores.length,
    ultimo: gastos.at(-1)?.id ?? null,
  };
}

// O mesmo resumo, falado
function textoDoResumo({ valor, comparacao, itens, resto }) {
  const curto = nome => [...nome].length > 30 ? `${[...nome].slice(0, 29).join('').trimEnd()}…` : nome; // a descrição inteira fica no Histórico
  const compras = itens.map(t => `${curto(t.nome)}, ${fmt(t.valor)}${t.passou ? ', passou da cota aqui' : ''}`);
  return [[valor, comparacao].filter(Boolean).join(', '), ...compras, ...(resto > 0 ? [`e mais ${resto}`] : [])].join('. ');
}

// Sem altura para a lista: a compra que passou da cota ou, sem ela, a maior, e quantas ficaram de fora
function resumoCurto({ itens, resto }) {
  const fica = itens.find(t => t.passou) ?? itens[0];
  return { itens: fica ? [fica] : [], resto: resto + Math.max(0, itens.length - 1) };
}

// Uma parte do total, como se lê ao lado do valor: um gasto que existe nunca é "0%".
function porcentagem(parte, total) {
  const n = Math.round(parte / total * 100);
  return parte > 0 && n === 0 ? '<1%' : `${n}%`;
}

// O nome e a frase da previsão, ou `null` quando ainda não dá para prever. Do último dia em diante o resultado já
// é conhecido, com ou sem gasto; encerrado o ciclo, é passado.
function fimDoCiclo(stats) {
  const { cicloEncerrado, diasRestantes, projecaoDiff } = stats;
  const positivo = projecaoDiff >= 0;
  if (cicloEncerrado) return { rotulo: 'Como o ciclo terminou', frase: positivo ? 'Você terminou o ciclo dentro do plano.' : 'Você saiu do plano neste ciclo.' };
  const rotulo = 'Como o ciclo vai terminar';
  if (diasRestantes === 0) return { rotulo, frase: positivo ? 'Hoje é o último dia, e o ciclo está dentro do plano.' : 'Hoje é o último dia, e você saiu do plano.' };
  if (!temPrevisao(stats)) return null;
  return { rotulo, frase: positivo ? 'No ritmo atual, você deve terminar no positivo.' : 'No ritmo atual, você sai do plano. Ainda dá tempo de ajustar.' };
}

// Gastos do ciclo por categoria, da maior para a menor, com os lançamentos de cada uma (o mais novo primeiro).
// Como no Histórico, uma categoria que não existe mais conta em "Outros".
function gastosPorCategoria(transacoes) {
  const porId = {};
  for (const t of transacoes) {
    if (t.tipo !== 'gasto') continue;
    const c = getCat(t.categoria);
    (porId[c.id] ||= { ...c, total: 0, lancamentos: [] }).lancamentos.push(t);
    porId[c.id].total += Number(t.valor) || 0;
  }
  const lista = Object.values(porId).filter(c => c.total > 0).sort((a, b) => b.total - a.total);
  for (const c of lista) c.lancamentos.sort((a, b) => new Date(b.data) - new Date(a.data));
  return lista;
}

// No painel do computador os cartões começam 108 px abaixo do alto da janela, por cima da faixa, e param a 32 do pé.
const TOPO_DO_PAINEL = 108, PE_DO_PAINEL = 32;

// Quantos lançamentos cabem na terceira coluna do painel: 76 são o título e as margens do cartão, e 61 cada linha.
function linhasDoPainel(altura) {
  return Math.max(10, Math.floor((altura - TOPO_DO_PAINEL - PE_DO_PAINEL - 76) / 61));
}

// Largura da coluna do cartão do dia no computador: a mesma conta do gridTemplateColumns do painel.
function colunaDoDia(formato, largura) {
  const livre = larguraDaGrade(largura);
  return formato === 'largo' ? Math.min(400, Math.max(340, livre * 0.32)) : livre / 2;
}

// Fora da grade de três colunas ficam o trilho (80), os respiros dos lados (36 + 36) e a barra de rolagem (até 17), que
// `innerWidth` inclui. Na de duas, a soma é a mesma: trilho, 24 + 24 e o vão de 24. A barra é descontada sempre: onde ela
// não ocupa lugar, a conta só fica um pouco menor que a coluna, nunca maior.
function larguraDaGrade(largura) {
  return Math.min(largura - 169, 1768);
}

// Já dá para prever o fim do ciclo? A frase do resumo e a linha "No ritmo atual" do gráfico perguntam aqui.
function temPrevisao(stats) {
  return stats.diaAtual >= 3 && stats.totalGastos > 0;
}

// Gasto e planejado acumulados, dia a dia, com os mesmos lançamentos e a mesma conta de dias do calcStats.
// O dia 0 é o começo do ciclo; o que foi lançado depois do último dia conta nele.
function pontosDoAcumulado(state, stats) {
  const centavos = v => Math.round(v * 100) / 100;
  const { inicioDate } = janelaDoCiclo(state);
  const diasDoCalculo = Math.max(1, state.diasDoMes || 1); // o do calcStats; para desenhar, dia inteiro
  const dias = Math.round(diasDoCalculo);
  const hoje = Math.min(dias, Math.round(stats.diaAtual));
  const gastoNoDia = Array(dias + 1).fill(0), entradaNoDia = Array(dias + 1).fill(0);
  for (const t of lancamentosDoCiclo(state)) {
    const data = new Date(t.data);
    data.setHours(0, 0, 0, 0);
    const dia = Math.min(dias, Math.round((data - inicioDate) / 86400000) + 1);
    if (t.tipo === 'gasto') gastoNoDia[dia] += Number(t.valor) || 0;
    if (t.tipo === 'extra') entradaNoDia[dia] += Number(t.valor) || 0;
  }
  const acumular = porDia => { let soma = 0; return porDia.map(v => (soma += v)); };
  const planejado = acumular(entradaNoDia).map((entradas, d) => centavos(state.valorMensal / diasDoCalculo * d + entradas));
  const gasto = acumular(gastoNoDia).slice(0, hoje + 1).map(centavos);
  const projecao = { dia: dias, valor: centavos(gasto[hoje] + stats.mediaGastoPorDia * (dias - hoje)) };
  return { dias, hoje, planejado, gasto, projecao, teto: Math.max(planejado[dias], projecao.valor, gasto[hoje]) };
}

// Linhas e rótulos do gráfico do ciclo, nas unidades do viewBox (456 × 184). `largura` é a do gráfico na tela:
// `u` é um pixel dela, e assim o texto não encolhe junto com o desenho.
// `x` e `w` de um rótulo são a caixa dele (a largura é uma folga de 6,4 px por letra); `ancora` diz a que lado o texto encosta.
// Cada rótulo vai para o lugar livre mais perto do ponto dele, sem encostar em linha nem em outro rótulo;
// sem lugar livre, não aparece (os mesmos valores estão escritos no cartão). A ordem da lista é a prioridade.
// `altura`: a do desenho na tela, em px, quando ele ocupa o espaço que sobra; sem ela, a proporção de 456 por 184.
function desenhoDoCiclo({ dias, hoje, planejado, gasto, projecao, teto: tetoComProjecao }, stats, largura, altura = null) {
  const u = 456 / largura;
  const [topo, chao, alto] = altura ? [18 * u, (altura - 26) * u, altura * u] : [18, 158, 184];
  const comProjecao = temPrevisao(stats) && !stats.cicloEncerrado && hoje < dias;
  const teto = comProjecao ? tetoComProjecao : Math.max(planejado[dias], gasto[hoje]); // o que não aparece não achata o desenho
  const x = dia => 6 + 444 * dia / dias;
  const y = valor => chao - (chao - topo) * valor / (teto || 1);
  const yPlanejado = y(planejado[dias]);
  const real = gasto.map((v, d) => [x(d), y(v)]);
  const projetada = comProjecao ? [[x(hoje), y(gasto[hoje])], [x(dias), y(projecao.valor)]] : [];
  // A cota sobe um pouco a cada dia; a entrada sobe de uma vez, no dia dela
  const planejada = planejado.flatMap((v, d) => {
    const semEntrada = d > 0 ? planejado[d - 1] + stats.valorDiarioBase : v;
    return v - semEntrada > 0.02 ? [[x(d), y(semEntrada)], [x(d), y(v)]] : [[x(d), y(v)]];
  });

  const ponto = { x: x(hoje) - 7 * u, x1: x(hoje) + 7 * u, y0: y(gasto[hoje]) - 7 * u, y1: y(gasto[hoje]) + 7 * u };
  const medir = r => ({ ...r, w: (r.antes + r.valor + r.depois).length * 6.4 * u });
  const caixa = (r, x0, base) => ({ x: x0, x1: x0 + r.w, y0: base - 10 * u, y1: base + 3 * u });
  const encosta = (a, b, folga) => a.x < b.x1 + folga && b.x < a.x1 + folga && a.y0 < b.y1 + folga && b.y0 < a.y1 + folga;
  const cruza = (c, linha) => linha.some(([xb, yb], i) => {
    if (i === 0) return false;
    const [xa, ya] = linha[i - 1];
    const de = Math.max(xa, c.x - 3 * u), ate = Math.min(xb, c.x1 + 3 * u);
    if (de > ate) return false;
    const em = px => xb === xa ? null : ya + (yb - ya) * (px - xa) / (xb - xa);
    const [baixo, alto] = xb === xa ? [ya, yb] : [em(de), em(ate)];
    return alto < c.y1 + 3 * u && baixo > c.y0 - 3 * u;
  });
  const livre = (c, ocupado) => c.x >= 6 && c.x1 <= 450 && !ocupado.some(o => encosta(c, o, 2 * u)) && ![planejada, real, projetada].some(l => cruza(c, l));
  const alturas = Array.from({ length: 36 }, (_, i) => topo - 6 * u + i * (chao - topo + u) / 35);
  // Perto do ponto; de preferência à direita, depois da linha vertical de hoje e do ponto, e fora da linha fina do planejado
  const custo = (c, [px, py]) => Math.hypot(Math.max(c.x - px, px - c.x1, 0), Math.max(c.y0 - py, py - c.y1, 0))
    + (c.x1 <= px ? 40 * u : c.x < px + 9 * u ? 80 * u : 0) + (c.y0 < yPlanejado && c.y1 > yPlanejado ? 30 * u : 0);

  const xh = x(hoje), hojeReal = [xh, y(gasto[hoje])], meio = [xh, (y(gasto[hoje]) + y(planejado[hoje])) / 2];
  const sobra = stats.projecaoDiff >= 0;
  const aoLado = w => [xh + 10 * u, xh - 10 * u - w, 6, 450 - w, ...Array.from({ length: 24 }, (_, i) => 6 + i * 18)];
  const naPonta = w => [450 - w];
  const pedidos = [
    { id: 'gasto', antes: '', valor: fmt(gasto[hoje]), depois: stats.cicloEncerrado ? ' gastos no ciclo' : ' até hoje', alvo: hojeReal, xs: aoLado },
    { id: 'distancia', antes: '', valor: fmt(Math.abs(stats.disponivelHoje)), depois: stats.disponivelHoje < 0 ? ' acima do planejado' : ' abaixo do planejado', alvo: meio, xs: aoLado },
    ...(comProjecao ? [{ id: 'fim', antes: sobra ? 'sobra ' : 'falta ', valor: fmt(Math.abs(stats.projecaoDiff)), depois: '', alvo: projetada[1], xs: naPonta }] : []),
    { id: 'planejado', antes: stats.totalEntradas > 0 ? 'Planejado + entradas: ' : 'Planejado: ', valor: fmt(planejado[dias]).replace(/,00$/, ''), depois: '', alvo: [6, yPlanejado - 6 * u], xs: w => [6, 450 - w] },
  ].map(medir);
  const colocar = lista => {
    const ocupado = [ponto], rotulos = [];
    for (const { alvo, xs, ...r } of lista) {
      const lugares = xs(r.w).flatMap(x0 => alturas.map(base => { const c = caixa(r, x0, base); return { ...c, custo: custo(c, alvo) }; }));
      const c = lugares.sort((a, b) => a.custo - b.custo).find(lugar => livre(lugar, ocupado));
      if (!c) continue;
      ocupado.push(c);
      rotulos.push({ ...r, x: c.x, y: c.y1 - 3 * u, ancora: c.x1 > 449.9 || (c.x1 <= xh && c.x1 > xh - 12 * u) ? 'end' : 'start' });
    }
    return rotulos;
  };
  // Num gráfico estreito, a distância até o planejado passa na frente do gasto de hoje
  let rotulos = colocar(pedidos);
  if (!rotulos.some(r => r.id === 'distancia')) rotulos = colocar([pedidos[1], pedidos[0], ...pedidos.slice(2)]);

  // No eixo, "Hoje" manda: a ponta que encostaria nele não aparece
  const naBase = (id, texto, onde) => { const r = medir({ id, antes: texto, valor: '', depois: '' }); const x0 = Math.min(450 - r.w, Math.max(6, onde(r.w))); return { ...r, x: x0, y: chao + 16 * u, ancora: x0 === 6 ? 'start' : x0 === 450 - r.w ? 'end' : 'middle' }; };
  const agora = stats.cicloEncerrado ? null : naBase('hoje', `Hoje, dia ${hoje}`, w => xh - w / 2);
  const pontas = [...(agora && hoje === 1 ? [] : [naBase('inicio', 'Dia 1', () => 6)]), ...(dias > 1 ? [naBase('ultimo', `Dia ${dias}`, w => 450 - w)] : [])];
  const eixo = [...pontas.filter(r => !agora || r.x + r.w + 8 * u <= agora.x || agora.x + agora.w + 8 * u <= r.x), ...(agora ? [agora] : [])];
  return { u, topo, chao, alto, planejada, real, projetada, xHoje: xh, yHoje: hojeReal[1], yPlanejado, rotulos, eixo };
}

// O que desenhar no lugar da foto. Só `https`: o endereço vem da conta, não do app.
function avatarDaPessoa(pessoa, fotoFalhou = false) {
  if (!pessoa) return { tipo: 'engrenagem' };
  const [letra = '?'] = (pessoa.nome || '').trim() || (pessoa.email || '').trim();
  const inicial = letra.toUpperCase();
  if (!fotoFalhou && /^https:\/\//.test(pessoa.foto_url)) return { tipo: 'foto', url: pessoa.foto_url, inicial };
  return { tipo: 'inicial', inicial };
}

// Telas que já têm colunas no computador; as outras ficam numa coluna de celular ao centro.
const TELAS_EM_COLUNAS = ['painel', 'historico', 'analise', 'fechamento'];

// Telas fora das abas que usam a janela inteira em duas partes: o que se lê ou preenche de um lado, o resultado ou a ação do outro.
const TELAS_EM_DUAS_PARTES = ['config', 'boasVindas'];
function emDuasPartes(largura) {
  return largura >= 1024;
}

// Largura máxima do conteúdo; null é sem limite.
function larguraDoConteudo(formato, tela, largura = 0) {
  if (TELAS_EM_DUAS_PARTES.includes(tela) && emDuasPartes(largura)) return null;
  if (formato === 'celular' || !TELAS_EM_COLUNAS.includes(tela)) return 560;
  return formato === 'largo' ? 1768 : null;
}

// `sinc` e `onSair` só existem com sessão; sem eles o app é só local.
// `onFaltaConta`: o app ficou sem ciclo antes de baixar a conta; o portão assume até o download.
// `trocandoCicloRef`: avisa o portão para não assumir enquanto o próximo ciclo é configurado.
// `modo`, `onModoDeUso` e `onTrazerDados`: do primeiro acesso; o último só enquanto há o que trazer.
// `onTerminarDeTrazer`: só enquanto uma importação está pela metade; `avisoTrocarCiclo` é o texto que
// recusa trocar ou apagar o ciclo nesse tempo, e `avisoImportarBackup`, o que recusa restaurar um backup.
// `pessoa`: quem está usando ({ nome, foto_url, email }), só com login.
function App({ chave = SK, uid = null, pessoa = null, sinc = null, onSair = null, onFaltaConta, trocandoCicloRef, modo, onModoDeUso, onTrazerDados, onTerminarDeTrazer, avisoTrocarCiclo = null, avisoImportarBackup = null }) {
  const TELAS = { config: 'config', painel: 'painel', gasto: 'gasto', extra: 'extra', historico: 'historico', editar: 'editar', analise: 'analise', fechamento: 'fechamento' };

  const estadoInicial = () => loadState(chave) || { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };

  const [state, setState]           = React.useState(estadoInicial);
  const [tela, setTela]             = React.useState(() => {
    const configured = loadState(chave)?.configurado;
    if (configured) {
      const action = new URLSearchParams(window.location.search).get('action');
      if (action === 'gasto')   return TELAS.gasto;
      if (action === 'entrada') return TELAS.extra;
    }
    return configured ? TELAS.painel : TELAS.config;
  });
  const [showNovoMes, setShowNovoMes]               = React.useState(false);
  const [showMenu, setShowMenu]                     = React.useState(false);
  const [showConfirmRecomecar, setShowConfirmRecomecar] = React.useState(false);
  const [importPending, setImportPending]           = React.useState(null);
  const importInputRef                              = React.useRef(null);
  const [recomecarCountdown, setRecomecarCountdown] = React.useState(0);
  const recomecarTimerRef = React.useRef(null);
  const [showTerminar, setShowTerminar] = React.useState(null); // o texto da recusa
  function faltaTerminarDeTrazer(aviso = avisoTrocarCiclo) {
    if (aviso) setShowTerminar(aviso);
    return Boolean(aviso);
  }
  function pedirNovoCiclo() {
    if (faltaTerminarDeTrazer()) return;
    setShowNovoMes(true);
  }
  // Encerrar passa sempre pelo resumo, que não grava nada: quem encerra é a janela "Novo ciclo", aberta pelo botão dele.
  function verFechamento() {
    if (faltaTerminarDeTrazer()) return;
    cicloVistoRef.current = state;
    setTelaDoFechamento(abaAtual);
    setTela(TELAS.fechamento);
  }
  const cicloVistoRef = React.useRef(null); // o do resumo aberto: a confirmação só vale para ele
  // O download não espera o resumo fechar: se o ciclo mudou por baixo, nada é arquivado, e a pessoa vai para o atual.
  function saiuDoCicloVisto() {
    if (mesmoCiclo(cicloVistoRef.current, state)) return false;
    setShowNovoMes(false);
    if (state.configurado) setTela(TELAS.painel); // sem ciclo nenhum, a sincronização leva à configuração
    showSnackbar(`Nada foi encerrado agora: o ciclo que você estava vendo já foi encerrado em outro aparelho.${state.configurado ? ' Este é o ciclo atual.' : ''}`, null, null, 8000);
    return true;
  }
  React.useEffect(() => { if (tela === TELAS.fechamento || showNovoMes) saiuDoCicloVisto(); }, [state]);
  function openRecomecarDialog() {
    if (faltaTerminarDeTrazer()) return;
    setShowConfirmRecomecar(true);
    setRecomecarCountdown(2);
    let c = 2;
    recomecarTimerRef.current = setInterval(() => {
      c -= 1;
      setRecomecarCountdown(c);
      if (c <= 0) { clearInterval(recomecarTimerRef.current); recomecarTimerRef.current = null; }
    }, 1000);
  }
  function closeRecomecarDialog() {
    setShowConfirmRecomecar(false);
    if (recomecarTimerRef.current) { clearInterval(recomecarTimerRef.current); recomecarTimerRef.current = null; }
  }
  const [editandoItem, setEditandoItem]             = React.useState(null);
  const [onboardingVisto, setOnboardingVisto]       = React.useState(() => localStorage.getItem('onboardingSeen') === 'true');
  const [flashType, setFlashType]                   = React.useState(null);
  const [snackbar, setSnackbar]                     = React.useState(null);
  const [showNotif, setShowNotif]                   = React.useState(false);
  const [showPlanejar, setShowPlanejar]             = React.useState(false);
  const voltarDoPlanejarRef                         = React.useRef(null); // o "voltar" da janela "Planejar", que pode perguntar
  const [backupInfo, setBackupInfo]                 = React.useState(getBackupInfo);
  const [envio, setEnvio]                           = React.useState(() => sinc?.situacao());
  const { pedirSaida, fecharSaida, janelaSair }     = useSaida(sinc, onSair);
  const [showRecusa, setShowRecusa]                 = React.useState(false); // 'ciclo': impediu trocar ou apagar o ciclo
  useDiaDoApp(); // o dia virou: tudo é redesenhado com a data nova
  const [, setMinuto]                               = React.useState(0);
  const [contaAberta, setContaAberta]               = React.useState(false); // "Como chegamos aqui?"
  const [pops, setPops]                             = React.useState(0); // quantas vezes o histórico andou
  const [origemDoCiclo, setOrigemDoCiclo]           = React.useState(TELAS.painel); // a aba de onde "Editar ciclo" abriu
  const [telaDoFechamento, setTelaDoFechamento]     = React.useState(TELAS.painel); // e a de onde se abriu o resumo do ciclo
  const telaDoCiclo = state.configurado ? origemDoCiclo : TELAS.painel; // um ciclo novo sempre leva ao painel
  const voltarDoCicloRef                            = React.useRef(null); // o "voltar" de "Editar ciclo", que pode perguntar
  const voltarDoFormularioRef                       = React.useRef(null); // o "voltar" da tela de lançamento aberta
  const [alturaDoCabecalho, setAlturaDoCabecalho]   = React.useState(0); // só no formulário
  const [comMovimento, setComMovimento]             = React.useState(movimentoLigado);
  const layout = useLayout();

  React.useEffect(() => {
    if (window.location.search) history.replaceState(null, '', '/');
  }, []);

  // Pede ao navegador para não apagar os dados por conta própria
  // (ex.: o Safari apaga sites não instalados após 7 dias sem uso).
  React.useEffect(() => {
    try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch {}
  }, []);

  React.useEffect(() => {
    const cfg = getNotifConfig();
    if (cfg.ativo && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      agendarLembrete(cfg.hora || '21:00');
    }
  }, []);
  const snackTimerRef  = React.useRef(null);
  const avisoAoFecharRef = React.useRef(null); // o aviso de sucesso que espera o formulário fechar
  const prevStateRef   = React.useRef(null);
  const isNovoCicloRef = React.useRef(false); // distingue "novo ciclo" de "editar config"
  const scrollRef      = React.useRef(null);
  const baixadoRef     = React.useRef(null); // último estado do banco aplicado
  const trocaAdiadaRef = React.useRef(false); // há um estado do banco esperando um formulário fechar
  const telaRef        = React.useRef(tela);
  telaRef.current = tela;
  const estadoRef      = React.useRef(state); // para o "Desfazer", que roda depois
  estadoRef.current = state;
  const excluiuEmRef   = React.useRef(-Infinity); // quando a última exclusão foi aceita

  // ── Sincronização (ver dados/sessaoSync.js) ──
  React.useEffect(() => {
    if (!sinc) return;
    const comIds = sinc.registrarMudanca(state);
    if (comIds !== state) setState(prev => prev === state ? comIds : prev);
    if (state === baixadoRef.current) {
      setTela(t => !state.configurado ? TELAS.config : t === TELAS.config ? TELAS.painel : t);
    }
  }, [state]);

  // Com o próximo ciclo sendo configurado, primeiro a pessoa termina ou cancela; depois a conta é conferida.
  const faltaConta = Boolean(sinc) && !prevStateRef.current && faltaBaixar(state, sinc.jaBaixou()) && navigator.onLine !== false;
  React.useEffect(() => { if (faltaConta) onFaltaConta(); }, [faltaConta]);
  // O ciclo saiu (encerrado em outro aparelho, por exemplo) com a importação pela metade: termina antes de configurar outro.
  const faltaTrazer = Boolean(onTerminarDeTrazer) && !state.configurado && !prevStateRef.current;
  React.useEffect(() => { if (faltaTrazer) onTerminarDeTrazer(); }, [faltaTrazer]);
  React.useEffect(() => {
    if (!trocandoCicloRef) return;
    trocandoCicloRef.current = Boolean(prevStateRef.current);
    return () => { trocandoCicloRef.current = false; };
  }, [state, tela]);

  React.useEffect(() => {
    if (!sinc) return;
    const largar = sinc.assinar(setEnvio);
    const aoVoltar = () => { if (document.visibilityState === 'visible') sincronizar(); };
    sincronizar();
    window.addEventListener('online', sincronizar);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      largar();
      window.removeEventListener('online', sincronizar);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, []);

  // A fila destravou por conta própria (outra aba, por exemplo): a janela não pode reabrir na próxima recusa.
  const temBloqueio = Boolean(envio?.bloqueada);
  React.useEffect(() => { if (!temBloqueio) setShowRecusa(false); }, [temBloqueio]);

  // Com algo na fila: atualiza o aviso e, se faltou rede sem o aparelho perceber, tenta de novo.
  const temPendentes = Boolean(envio?.pendentes);
  const faltouRede = Boolean(envio?.ultimoErro?.semRede);
  React.useEffect(() => {
    if (!temPendentes) return;
    const relogio = setInterval(() => {
      setMinuto(n => n + 1);
      if (faltouRede) sincronizar();
    }, 30000);
    return () => clearInterval(relogio);
  }, [temPendentes, faltouRede]);

  // Um download atropelado por uma mudança é refeito quando a fila esvazia.
  const refazer = Boolean(envio?.refazer);
  React.useEffect(() => { if (refazer) sincronizar(); }, [refazer]);

  React.useEffect(() => {
    if (!trocaAdiadaRef.current || !podeTrocarEstado(tela, prevStateRef.current)) return;
    trocaAdiadaRef.current = false;
    sincronizar();
  }, [tela]);

  // Espera o aviso que estiver na tela sair: ele pode ter o "Desfazer". Espera também o menu fechar: cobriria o primeiro item.
  const ignorados = envio?.ignorados || 0;
  React.useEffect(() => {
    if (!sinc || snackbar || showMenu) return;
    const novos = sinc.novosIgnorados();
    if (novos) showSnackbar(avisoDeIgnorados(novos), null, null, 8000);
  }, [ignorados, snackbar, showMenu]);

  async function sincronizar() {
    const { estado, erro } = await sinc.sincronizarAgora();
    if (!estado) return erro;
    if (!podeTrocarEstado(telaRef.current, prevStateRef.current)) {
      trocaAdiadaRef.current = true;
      return;
    }
    baixadoRef.current = estado;
    setState(prev => sinc.podeSubstituir(prev) ? estado : prev);
  }

  async function handleDescartar(operacao) {
    haptic('error');
    setShowRecusa(false);
    const troca = await sinc.descartarBloqueada(operacao);
    if (troca) setState(prev => prev === troca.antes ? troca.depois : prev);
    if (troca && !troca.depois.configurado) setTela(TELAS.config); // saiu o ciclo atual
    await sincronizar();
    showSnackbar(troca ? 'Descartado' : 'Nada foi descartado: já estava na sua conta.');
  }

  async function handleReenviar() {
    setShowRecusa(false);
    await sincronizar();
    const { pendentes, adiadas } = sinc.situacao();
    if (pendentes > adiadas) showSnackbar('Ainda não deu para salvar na sua conta. Tudo continua guardado neste aparelho.');
  }

  // Editar ou apagar com dados antigos poderia desfazer o que outro aparelho mudou.
  function bloqueadoSemInternet() {
    if (!sinc || navigator.onLine !== false) return false;
    showSnackbar('Sem internet. Editar e apagar voltam quando a conexão voltar.');
    return true;
  }

  // Antes do primeiro download, trocar ou editar o ciclo e restaurar um backup partiriam de dados antigos: a
  // conta pode ter outro ciclo aberto, ou este já encerrado.
  function contaNaoConferida() {
    if (!sinc || sinc.jaBaixou() || navigator.onLine === false) return false;
    if (sinc.situacao().bloqueada) { // segura a fila, e sem ela vazia não há download
      setShowRecusa('ciclo');
      return true;
    }
    showSnackbar('Conferindo sua conta. Tente de novo em instantes.');
    sincronizar().then(erro => {
      if (!erro) return;
      if (sinc.situacao().bloqueada) setShowRecusa('ciclo');
      else showSnackbar('Não deu para conferir sua conta agora. Tente de novo mais tarde.');
    });
    return true;
  }

  function update(fn) {
    setState(prev => {
      const next = fn(prev);
      persistir(next);
      return next;
    });
  }

  function falhaAoGravar() { return '⚠️ Não foi possível salvar. Verifique o armazenamento do dispositivo.'; }

  // Salva e avisa se o navegador recusar (antes a falha passava em silêncio). Devolve se gravou.
  function persistir(next) {
    const gravou = saveState(next, chave);
    if (!gravou) showSnackbar(falhaAoGravar(), null, null, 6000);
    return gravou;
  }

  // `sucesso`: deu certo, e o aviso pode sair quando outro lançamento é aberto (ver avisoDeSucesso)
  function showSnackbar(message, action, onAction, duration = action ? TEMPO_AVISO_COM_ACAO : 4000, sucesso = false) {
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    setSnackbar({ message, action, onAction, sucesso });
    snackTimerRef.current = setTimeout(() => { setSnackbar(null); snackTimerRef.current = null; }, duration);
  }

  // Salvo no formulário: ali o botão já diz "Pronto, anotado". O aviso espera e aparece uma vez só, na tela para onde se volta.
  function avisarSalvo(...aviso) {
    avisoAoFecharRef.current = aviso;
  }

  function triggerFlash(tipo) {
    setFlashType(tipo);
    setTimeout(() => setFlashType(null), 900);
  }

  function handleOnboardingVisto() {
    haptic('success');
    try { localStorage.setItem('onboardingSeen', 'true'); } catch {} // recusado: só volta a aparecer na próxima abertura
    setOnboardingVisto(true);
    if (!loadState(chave)?.configurado) setTela(TELAS.config);
  }

  // Tudo o que troca o ciclo (iniciar, editar, encerrar, cancelar, restaurar, apagar) também grava antes de mudar a tela:
  // se o aparelho recusar, o ciclo, os lançamentos e o que foi digitado ficam como estão, só com o aviso da falha.
  function handleIniciar({ valorMensal, diasDoMes, dataInicio }) {
    // isEditing = verdadeiro só quando o usuário edita a config do ciclo atual (botão <)
    // isNovoCicloRef = true quando vem do fluxo "Novo ciclo" → não carregar transações antigas
    const isEditing = !isNovoCicloRef.current && prevStateRef.current?.configurado === true;
    if (isEditing && (bloqueadoSemInternet() || contaNaoConferida())) return;
    // Outro aparelho pode ter encerrado este ciclo: gravar o reabriria. O formulário fecha, e o que foi
    // baixado entra (ver trocaAdiadaRef).
    if (isEditing && trocaAdiadaRef.current) {
      handleCancelarNovoMes();
      showSnackbar('Não foi salvo: sua conta mudou em outro aparelho. Confira o ciclo e edite de novo.', null, null, 8000);
      return;
    }
    const next = estadoIniciado(state, isEditing ? prevStateRef.current : null, { valorMensal, diasDoMes, dataInicio });
    if (!persistir(next)) return;
    haptic('success');
    isNovoCicloRef.current = false;
    prevStateRef.current = null;
    setState(next); setTela(telaDoCiclo);
  }

  // Lançar e editar gravam antes de mudar o estado. Se o aparelho recusar, nada entra e `false` deixa o formulário
  // como está, com o aviso da falha: tentar de novo não duplica.
  function handleEntrada(tipo, { valor, descricao, categoria, dataLancamento }) {
    const novo = { id: novoId(), tipo, valor, descricao, categoria, data: dataLancamentoISO(dataLancamento) };
    const lancar = prev => ({ ...prev, transacoes: [novo, ...prev.transacoes] });
    if (!persistir(lancar(state))) return false;
    update(lancar);
    const msg = tipo === 'gasto'
      ? `✅ Gasto de ${fmt(valor)} registrado`
      : `✅ Entrada de ${fmt(valor)} registrada`;
    avisarSalvo(msg, null, null, 3000);
  }

  const [editReturnTela, setEditReturnTela] = React.useState(TELAS.painel);
  // Para voltar da edição ao mesmo lugar da lista: a rolagem, o lançamento e as linhas que estavam à vista.
  const voltaDaEdicaoRef = React.useRef(null);
  const voltaDoCicloRef = React.useRef(null); // o mesmo para "Editar ciclo", que no celular ocupa a tela: só a rolagem
  const [modoOrganizar, setModoOrganizar] = React.useState(false); // o painel desliga ao sair da tela ou sem ter o que organizar
  const alternarModoRef = React.useRef(null);
  const ordensRef = React.useRef(null); // a ordem dos cartões do painel desde que o app abriu, mesmo se o aparelho não a guardou
  const filtrosDoHistoricoRef = React.useRef(null); // só valem até sair do Histórico
  function handleEditar(item, returnTela = TELAS.historico) {
    if (bloqueadoSemInternet()) return;
    const ids = [...scrollRef.current.querySelectorAll('[data-lancamento]')].map(e => e.dataset.lancamento);
    voltaDaEdicaoRef.current = { tela: returnTela, rolagem: scrollRef.current.scrollTop, id: String(item.id), ids };
    setEditReturnTela(returnTela); setEditandoItem(item); setTela(TELAS.editar);
  }

  // Excluir de dentro da edição: recusado, o formulário fica como está, com o aviso do motivo.
  function handleExcluirNaEdicao() {
    if (!handleExcluir(editandoItem.id)) return;
    setEditandoItem(null);
    setTela(editReturnTela);
  }

  function handleSalvarEdicao(campos) {
    if (bloqueadoSemInternet()) return false;
    const { id } = editandoItem;
    const { achou, estado } = aplicarEdicao(state, id, campos);
    if (!achou) {
      haptic('error');
      showSnackbar('⚠️ Não foi salvo: este lançamento não está mais no ciclo atual. Ele foi apagado, ou o ciclo mudou em outro aparelho.', null, null, 8000);
      return false;
    }
    if (!persistir(estado)) return false;
    update(prev => aplicarEdicao(prev, id, campos).estado);
    avisarSalvo('✅ Lançamento atualizado');
  }

  // Também grava antes de mudar o estado: se o aparelho recusar, a lista fica como está, só com o aviso da falha.
  // Num clique duplo, a linha de baixo já subiu para debaixo do mouse: a segunda exclusão é ignorada (`false`).
  function handleExcluir(id) {
    if (performance.now() - excluiuEmRef.current < 500) return false;
    if (bloqueadoSemInternet()) return;
    const { excluir, desfazer } = exclusaoComDesfazer(state, id);
    if (!persistir(excluir(state))) return;
    excluiuEmRef.current = performance.now();
    haptic('error');
    update(excluir);
    showSnackbar('Lançamento excluído', 'Desfazer', () => {
      if (!persistir(desfazer(estadoRef.current))) return;
      update(desfazer);
      fecharAviso();
      return id;
    });
    return true;
  }

  function handleNovoMes({ carregarSaldo }) {
    if (faltaTerminarDeTrazer()) return;
    if (contaNaoConferida()) { setShowNovoMes(false); return; }
    const reset = estadoNovoCiclo(state, { carregarSaldo });
    if (!persistir(reset)) return; // a janela continua aberta, com o aviso dentro dela
    haptic('medium');
    prevStateRef.current = state;
    isNovoCicloRef.current = true;
    if (sinc && !sinc.jaBaixou()) trocaAdiadaRef.current = true; // ao terminar ou cancelar, confere a conta
    setState(reset); setShowNovoMes(false); setTela(TELAS.config);
  }

  function confirmarNovoMes(opcoes) {
    if (!saiuDoCicloVisto()) handleNovoMes(opcoes);
  }

  function handleCancelarNovoMes() {
    if (prevStateRef.current) {
      const anterior = estadoAoCancelar(state, prevStateRef.current);
      // Editar não gravou nada: não há o que desfazer. `=== false`: só a recusa segura a tela.
      if (anterior !== state && persistir(anterior) === false) return;
      setState(anterior);
      prevStateRef.current = null;
      setTela(telaDoCiclo);
    }
  }

  function handleEditarCiclo() {
    if (bloqueadoSemInternet() || contaNaoConferida()) return;
    prevStateRef.current = state;
    isNovoCicloRef.current = false;
    setTela(TELAS.config);
  }

  function handleVoltarParaOnboarding() {
    localStorage.removeItem('onboardingSeen');
    setOnboardingVisto(false);
  }

  function handleExportarDados() {
    const dados = { exportadoEm: new Date().toISOString(), app: 'Hoje Dá', versao: 'v6', dados: state };
    baixarArquivo(`hoje-da-copia-${fmtDateKey(new Date())}.json`, JSON.stringify(dados, null, 2));
    const info = { ultimo: new Date().toISOString() };
    saveBackupInfo(info); setBackupInfo(info);
    haptic('success');
    showSnackbar('Cópia guardada nos seus downloads', null, null, 4000, true);
  }

  function handleAdiarBackup() {
    const info = { ...backupInfo, adiadoAte: new Date(Date.now() + DIAS_ENTRE_BACKUPS * 86400000).toISOString() };
    saveBackupInfo(info); setBackupInfo(info);
  }

  function handleImportarDados() {
    if (faltaTerminarDeTrazer(avisoImportarBackup)) return;
    importInputRef.current?.click();
  }

  function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const json = JSON.parse(ev.target.result);
        // Passa pela mesma limpeza dos dados salvos: um backup malformado não pode quebrar o app
        const dados = json && json.app === 'Hoje Dá' ? sanitizeState(json.dados) : null;
        if (!dados) {
          showSnackbar('⚠️ Arquivo inválido ou de outro app.');
          return;
        }
        setImportPending(dados);
      } catch {
        showSnackbar('⚠️ Não foi possível ler o arquivo.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleConfirmarImport() {
    if (faltaTerminarDeTrazer(avisoImportarBackup)) return setImportPending(null);
    if (!importPending || bloqueadoSemInternet()) return;
    if (contaNaoConferida()) return setImportPending(null);
    const next = estadoRestaurado(importPending, sinc && (backup => prepararRestauracao(backup, state, sinc.uid)), state);
    if (!persistir(next)) return;
    haptic('success');
    setState(next);
    setImportPending(null);
    showSnackbar('Cópia recuperada', null, null, 4000, true);
  }

  function handleRecomecarDoZero() {
    if (faltaTerminarDeTrazer()) return;
    if (bloqueadoSemInternet()) return;
    if (contaNaoConferida()) { setShowConfirmRecomecar(false); return; }
    // Vazios de propósito: sem os campos, a conta continuaria com o planejado e os grupos.
    const reset = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], planejadoCategorias: {}, gruposCategorias: {} };
    if (!persistir(reset)) return;
    haptic('medium');
    setState(reset); setShowConfirmRecomecar(false);
    setTela(TELAS.config);
    localStorage.removeItem('onboardingSeen'); setOnboardingVisto(false);
  }

  const renderTela = tela => {
    switch (tela) {
      case TELAS.config:    return <TelaConfig emJanela={cicloEmJanela} voltarRef={voltarDoCicloRef} onIniciar={handleIniciar} saldoAnterior={state.saldoAnterior || 0} onCancelar={prevStateRef.current ? handleCancelarNovoMes : handleVoltarParaOnboarding} initialConfig={state.configurado ? state : null} anterior={state.ciclosAnteriores?.at(-1)} sugerido={valorSugerido(state.ciclosAnteriores)} />;
      case TELAS.painel:    return <TelaPainel state={state} uid={uid} ordensRef={ordensRef} onAvisar={showSnackbar} modoOrganizar={modoOrganizar} setModoOrganizar={setModoOrganizar} alternarModoRef={alternarModoRef} onVerDia={abrirDia} flashType={flashType} onRegistrarGasto={() => abrirLancamento('gasto')} onAdicionarExtra={() => abrirLancamento('extra')} onHistorico={() => setTela(TELAS.historico)} botaoDaConta={botaoDaConta} onAnalise={() => setTela(TELAS.analise)} onEditar={item => handleEditar(item, TELAS.painel)} onExcluir={handleExcluir} onFechamento={() => { cicloVistoRef.current = state; setTelaDoFechamento(TELAS.painel); setTela(TELAS.fechamento); }} lembrarBackup={deveLembrarBackup(state, backupInfo, new Date(), Boolean(sinc))} onBackup={handleExportarDados} onAdiarBackup={handleAdiarBackup} avisoEnvio={envio ? avisoDeEnvio(envio, Date.now()) : null} onReenviar={envio?.bloqueada ? () => setShowRecusa(true) : handleReenviar} onTerminarDeTrazer={onTerminarDeTrazer} contaAberta={contaAberta} onAbrirConta={() => setContaAberta(true)} onFecharConta={() => setContaAberta(false)} />;
      case TELAS.fechamento: return <TelaFechamentoCiclo state={state} onVerDia={abrirDia} onNovoMes={pedirNovoCiclo} onHistorico={() => setTela(TELAS.historico)} onVoltar={() => setTela(telaDoFechamento)} />;
      case TELAS.gasto:     return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo="gasto"  minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={v => handleEntrada('gasto', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(editReturnTela); }} />;
      case TELAS.extra:     return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo="extra"  minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={v => handleEntrada('extra', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(editReturnTela); }} />;
      case TELAS.historico: return <TelaHistorico state={state} onExcluir={handleExcluir} onEditar={handleEditar} botaoDaConta={botaoDaConta} memoria={filtrosDoHistoricoRef} />;
      case TELAS.analise:    return <TelaAnalise state={state} onVerDia={abrirDia} botaoDaConta={botaoDaConta} onPlanejar={abrirPlanejar} />;
      case TELAS.editar:    return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo={editandoItem?.tipo || 'gasto'} initialData={editandoItem} minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={handleSalvarEdicao} onExcluir={handleExcluirNaEdicao} onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setEditandoItem(null); setTela(editReturnTela); }} />;
      default: return null;
    }
  };

  // ── Planejar ──
  // Abre como "Editar ciclo": partir de dados antigos desfaria o que outro aparelho mudou.
  function abrirPlanejar() {
    if (bloqueadoSemInternet() || contaNaoConferida()) return;
    setShowPlanejar(true);
    if (sinc) sincronizar(); // sem esperar: o que outro aparelho planejou aparece com a janela já aberta
  }
  function fecharPlanejar() { setShowPlanejar(false); }
  function handleSalvarPlano(inicial, plano) {
    const aplicar = prev => aplicarPlano(prev, inicial, plano);
    if (!persistir(aplicar(state))) return false;
    haptic('success');
    update(aplicar);
    fecharPlanejar();
    showSnackbar('✅ Planejado salvo', null, null, 3000, true);
  }

  // Um aviso que já estava na tela ficaria por cima da janela recém-aberta. O que nasce com ela aberta continua.
  const aberto = {
    recusa: Boolean(showRecusa && envio?.bloqueada),
    sairDaConta: Boolean(janelaSair),
    terminar: Boolean(showTerminar && onTerminarDeTrazer),
    restaurar: Boolean(importPending),
    recomecar: showConfirmRecomecar,
    novoCiclo: showNovoMes,
    lembretes: showNotif,
    planejar: showPlanejar && state.configurado,
    menu: showMenu,
    conta: contaAberta,
  };
  const modos = { // níveis do voltar que não são janela: não apagam o aviso nem o põem para trás
    organizar: modoOrganizar && tela === TELAS.painel,
  };
  const algoAberto = Object.values(aberto).some(Boolean);
  function fecharAviso() {
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    snackTimerRef.current = null;
    setSnackbar(null);
  }
  React.useEffect(() => { if (algoAberto) fecharAviso(); }, [algoAberto]);
  React.useEffect(() => { if (tela !== TELAS.painel) setModoOrganizar(false); }, [tela]);
  // A tela só troca depois de gravar: o aviso da tentativa que falhou diria o contrário na tela seguinte.
  React.useEffect(() => { if (snackbar?.message === falhaAoGravar()) fecharAviso(); }, [tela]);

  // ── Voltar do navegador ──
  // Cada janela ou tela acima do painel tem uma entrada no histórico, criada quando a pessoa a abre. Uma entrada
  // criada depois, sem um toque na página, seria pulada pelo Chrome.
  const contexto = { tela, aberto: { ...aberto, ...modos }, tutorial: !onboardingVisto, configurado: state.configurado, cicloEmTroca: Boolean(prevStateRef.current), telaDaEdicao: editReturnTela, telaDoCiclo, telaDoFechamento };
  const destino = destinoDoVoltar(contexto);
  const niveis = faltaConta ? 0 : niveisAbertos(contexto);

  function voltarUmPasso() {
    if (destino.acao === 'fechar') {
      const fechar = {
        recusa: () => setShowRecusa(false),
        sairDaConta: fecharSaida,
        terminar: () => setShowTerminar(null),
        restaurar: () => setImportPending(null),
        recomecar: closeRecomecarDialog,
        novoCiclo: () => setShowNovoMes(false),
        lembretes: () => setShowNotif(false),
        planejar: () => (voltarDoPlanejarRef.current || fecharPlanejar)(), // pode perguntar
        menu: () => setShowMenu(false),
        conta: () => setContaAberta(false),
        organizar: () => alternarModoRef.current(), // o mesmo que "Pronto"
        tutorial: handleOnboardingVisto,
      }[destino.alvo];
      fechar();
    } else if (destino.acao === 'formulario') {
      if (voltarDoFormularioRef.current) voltarDoFormularioRef.current();
      else setTela(editReturnTela);
    } else if (destino.acao === 'tela') setTela(destino.tela);
    else if (destino.acao === 'cancelarCiclo') (voltarDoCicloRef.current || handleCancelarNovoMes)();
  }
  const voltarUmPassoRef = React.useRef(voltarUmPasso);
  voltarUmPassoRef.current = voltarUmPasso;

  const niveisRef = React.useRef(niveis);
  niveisRef.current = niveis;

  const nivelNoHistorico = () => history.state?.hd === 'voltar' ? history.state.nivel : 0;
  // Recarregar a página mantém as entradas. Um App que troque de lugar com outro no mesmo commit lê aqui o nível antigo (raro, aceito).
  const nivelRef     = React.useRef(nivelNoHistorico());
  const travessiaRef = React.useRef(null); // o history.go() do app a caminho: { alvo, desde }
  const atendendoRef = React.useRef(false); // um "voltar" da pessoa está sendo atendido
  React.useEffect(() => {
    const aoAndar = () => {
      const agora = nivelNoHistorico();
      let passos = passosDaPessoa({ antes: nivelRef.current, alvo: travessiaRef.current?.alvo ?? null, agora });
      nivelRef.current = agora;
      travessiaRef.current = null;
      atendendoRef.current = true;
      while (passos > 0 && niveisRef.current > agora) {
        const nivelAntesDoPasso = niveisRef.current;
        flushSync(() => voltarUmPassoRef.current());
        if (niveisRef.current >= nivelAntesDoPasso) break; // a pergunta "Sair sem salvar?" segura a tela
        passos -= 1;
      }
      atendendoRef.current = false;
      setPops(n => n + 1); // o efeito abaixo confere de novo
    };
    window.addEventListener('popstate', aoAndar);
    return () => {
      window.removeEventListener('popstate', aoAndar);
      const sobra = travessiaRef.current?.alvo ?? nivelRef.current;
      if (sobra) history.go(-sobra);
    };
  }, []);
  React.useEffect(() => {
    if (atendendoRef.current) return; // o fim do atendimento traz de volta aqui
    if (travessiaRef.current) {
      if (performance.now() - travessiaRef.current.desde < ESPERA_DO_HISTORICO) return; // o popstate traz de volta aqui
      travessiaRef.current = null;
      nivelRef.current = nivelNoHistorico();
    }
    const { empurrar, retirar } = ajusteDoHistorico(nivelRef.current, niveis);
    for (const nivel of empurrar) history.pushState({ hd: 'voltar', nivel }, '');
    if (empurrar.length) nivelRef.current = niveis;
    if (retirar) {
      travessiaRef.current = { alvo: niveis, desde: performance.now() };
      history.go(-retirar);
    }
  }, [niveis, pops]);

  const abaAtual = ['painel', 'historico', 'analise'].includes(tela) ? tela : TELAS.painel; // sobre a qual as janelas abrem
  function abrirLancamento(tipo) {
    setEditReturnTela(abaAtual);
    setTela(TELAS[tipo]);
  }

  const telaMostrada = sinc && !state.configurado ? TELAS.config : tela;
  const noFormulario = ['gasto', 'extra', 'editar'].includes(telaMostrada);
  const editandoCiclo = telaMostrada === TELAS.config && state.configurado && Boolean(prevStateRef.current);
  // O gradiente cobre a largura toda; na configuração em duas partes, a esquerda põe o fundo claro por cima
  const telaCheia = !onboardingVisto || (telaMostrada === TELAS.config && !editandoCiclo && emDuasPartes(layout.largura));
  // A tela de baixo: o formulário e "Editar ciclo" abrem em janela sobre ela. No celular eles ocupam a tela, e não há nenhuma (null).
  const fundo = noFormulario ? (layout.formato === 'celular' ? null : editReturnTela) : editandoCiclo ? (layout.formato === 'celular' ? null : telaDoCiclo) : telaMostrada;
  const formEmJanela = noFormulario && fundo !== null;
  const cicloEmJanela = editandoCiclo && fundo !== null;
  React.useLayoutEffect(() => {
    const volta = voltaDaEdicaoRef.current ?? voltaDoCicloRef.current;
    scrollRef.current?.scrollTo(0, volta?.tela === (fundo ?? tela) ? volta.rolagem : 0);
  }, [fundo ?? tela]);
  const resumoDoHistorico = telaMostrada === TELAS.fechamento && telaDoFechamento === TELAS.historico; // o resumo do ciclo também volta para lá
  React.useEffect(() => { if (resumoDoHistorico) return; if (![telaMostrada, noFormulario && editReturnTela, editandoCiclo && telaDoCiclo].includes(TELAS.historico)) filtrosDoHistoricoRef.current = null; }, [telaMostrada]);
  React.useEffect(() => { if (!editandoCiclo) voltaDoCicloRef.current = null; }, [editandoCiclo]);
  // De volta da edição: o lançamento fica à vista e com o foco. Excluído, o foco vai para a linha vizinha.
  React.useEffect(() => {
    if (noFormulario) return;
    const volta = voltaDaEdicaoRef.current;
    voltaDaEdicaoRef.current = null;
    if (volta?.tela !== telaMostrada) return;
    const achar = id => [...scrollRef.current.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === id);
    const linha = linhaDaVolta(volta, id => Boolean(achar(id)), state.transacoes.some(t => String(t.id) === volta.id));
    const alvo = linha ? achar(linha) : scrollRef.current.querySelector('[data-lista-vazia]');
    alvo?.scrollIntoView({ block: 'nearest' });
    if (alvo && !alvo.contains(document.activeElement)) alvo.focus({ preventScroll: true });
  }, [noFormulario]);
  // De um dia do gráfico: o Histórico abre com o lançamento mais novo dele à vista e com o foco
  const diaPedidoRef = React.useRef(null);
  function abrirDia(id) {
    diaPedidoRef.current = String(id);
    filtrosDoHistoricoRef.current = null; // uma busca ou um filtro de antes esconderia o dia pedido
    setTela(TELAS.historico);
  }
  React.useEffect(() => {
    const id = diaPedidoRef.current;
    diaPedidoRef.current = null;
    if (!id || telaMostrada !== TELAS.historico) return;
    const linha = [...scrollRef.current.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === id);
    linha?.scrollIntoView({ block: 'center' });
    linha?.focus({ preventScroll: true });
  }, [telaMostrada]);
  // O botão que trocou de tela some com ela ("Iniciar ciclo", "Salvar alterações"): o teclado continua da aba atual
  const jaAbriuRef = React.useRef(false);
  React.useEffect(() => {
    if (jaAbriuRef.current && document.activeElement === document.body) document.querySelector('[aria-current="page"]')?.focus();
    jaAbriuRef.current = true;
  }, [telaMostrada, onboardingVisto]);

  React.useEffect(() => {
    if (noFormulario && avisoDeSucesso(snackbar)) fecharAviso(); // o "salvo" do anterior não vale para este
    if (noFormulario || !avisoAoFecharRef.current) return;
    const [texto, , , tempo] = avisoAoFecharRef.current;
    const aviso = [texto, null, null, tempo, true];
    avisoAoFecharRef.current = null;
    showSnackbar(...aviso);
  }, [noFormulario]);

  // No formulário que ocupa a tela, o aviso fica pendurado no cabeçalho, que cresce com a pergunta "Sair sem salvar?"
  const comCabecalho = noFormulario && fundo === null && onboardingVisto;
  React.useLayoutEffect(() => {
    const cabecalho = comCabecalho && scrollRef.current?.querySelector('header');
    if (!cabecalho) return;
    const medir = () => setAlturaDoCabecalho(cabecalho.offsetHeight);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(cabecalho);
    return () => observador.disconnect();
  }, [comCabecalho]);

  // Com trilho, a foto fica no rodapé dele
  const botaoDaConta = layout.formato === 'celular' ? <BotaoDaConta pessoa={pessoa} onAbrir={() => setShowMenu(true)} sobreFaixa /> : null;

  const showTabBar = ['painel', 'historico', 'analise'].includes(fundo ?? tela);
  const comNavegacao = onboardingVisto && showTabBar;
  const comBarra = comNavegacao && layout.formato === 'celular';
  const comTrilho = comNavegacao && layout.formato !== 'celular';
  const comFaixa = comNavegacao || (onboardingVisto && telaMostrada === TELAS.fechamento); // o gradiente dela sobe até a borda; sem ela, o alto veste a cor da barra do sistema

  const appContent = (
    <div style={{ flex: 1, minWidth: 0, height: '100dvh', display: 'flex', flexDirection: 'column', position: 'relative', isolation: 'isolate', fontFamily: T.font, background: telaCheia ? T.gradTopo : T.bg, borderTop: comFaixa || telaCheia ? 'none' : `env(safe-area-inset-top) solid ${T.tinta}` }}>
          {telaCheia && <Brilho T={T} />}{/* fora do que rola */}
          <main ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', ...(telaCheia && { padding: 'env(safe-area-inset-top) 0 env(safe-area-inset-bottom)' }) }}>
            {/* sempre presente: se este <div> sumisse ao redimensionar a janela, a tela seria remontada */}
            <div style={{ height: '100%', paddingRight: comTrilho ? 'env(safe-area-inset-right)' : 0, margin: '0 auto', maxWidth: larguraDoConteudo(layout.formato, onboardingVisto ? fundo ?? telaMostrada : 'boasVindas', layout.largura) === 560 ? 560 : 'none' }}>
              {!onboardingVisto ? (
                <OnboardingScreen onComecar={handleOnboardingVisto} />
              ) : (
                // com `key`: abrir a janela não remonta a tela de baixo, e mudar de formato não remonta o formulário
                <>
                  {fundo !== null && <React.Fragment key={fundo}>{renderTela(fundo)}</React.Fragment>}
                  {(noFormulario || editandoCiclo) && <React.Fragment key="lancamento">{renderTela(tela)}</React.Fragment>}
                </>
              )}
            </div>
          </main>
          {comBarra && <TabBar tela={tela} onChange={setTela} />}
          {onboardingVisto && (
            <>
              {showNovoMes && <DialogReiniciar onConfirmar={confirmarNovoMes} onCancelar={() => setShowNovoMes(false)} saldoRestante={calcStats(state).saldoTotalRestante} />}
              {showNotif && <DialogNotificacoes onFechar={() => setShowNotif(false)} />}
              {aberto.planejar && <JanelaPlanejar state={state} voltarRef={voltarDoPlanejarRef} onSalvar={handleSalvarPlano} onFechar={fecharPlanejar} />}
              {showMenu && (
                <Janela titulo={pessoa ? 'Conta e ajustes' : 'Ajustes'} variante="lado" onFechar={() => setShowMenu(false)}>
                  {pessoa && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12 }}>
                      <Avatar pessoa={pessoa} tamanho={44} />
                      <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', lineHeight: 1.4 }}>
                        <div style={{ fontSize: T.fForte, fontWeight: 800, color: T.text }}>{pessoa.nome?.trim() || pessoa.email}</div>
                        {pessoa.nome?.trim() && <div style={{ fontSize: T.fPeq, color: T.textSec }}>{pessoa.email}</div>}
                      </div>
                    </div>
                  )}
                  {[
                    { label: 'Editar ciclo', sub: 'Mudar o valor ou as datas do ciclo atual', icone: 'lapis', action: () => { setShowMenu(false); setOrigemDoCiclo(abaAtual); handleEditarCiclo(); if (prevStateRef.current === state) voltaDoCicloRef.current = { tela: abaAtual, rolagem: scrollRef.current.scrollTop }; }, danger: false },
                    { label: 'Planejar', sub: 'Quanto gastar em cada categoria', icone: 'alvo', action: () => { setShowMenu(false); abrirPlanejar(); }, danger: false },
                    { label: 'Novo ciclo', sub: 'Ver o resumo do ciclo atual e começar outro', icone: 'repetir', action: () => { setShowMenu(false); verFechamento(); }, danger: false },
                    { label: 'Lembretes diários', sub: getNotifConfig().ativo ? 'Lembrete ativo' : 'Ativar notificações', icone: 'sino', action: () => { setShowMenu(false); setShowNotif(true); }, danger: false },
                    { label: 'Movimento', sub: comMovimento ? 'Animações ligadas' : 'Animações desligadas', icone: 'onda', action: () => { haptic('light'); mudarMovimento(!comMovimento); setComMovimento(!comMovimento); }, ligada: comMovimento, danger: false },
                    { label: 'Guardar uma cópia', sub: 'Baixar um arquivo com todos os seus dados', icone: 'baixar', action: () => { setShowMenu(false); handleExportarDados(); }, danger: false },
                    { label: 'Recuperar uma cópia', sub: 'Trazer os dados de um arquivo guardado', icone: 'subir', action: () => { setShowMenu(false); handleImportarDados(); }, danger: false },
                    ...(onTrazerDados ? [{ label: 'Trazer dados deste aparelho', sub: 'Levar para a sua conta o que já estava aqui', icone: 'pasta', action: onTrazerDados, danger: false }] : []),
                    ...(onModoDeUso ? [{ label: 'Modo de uso', sub: modo === 'com_outra_pessoa' ? 'Com outra pessoa' : modo === 'so_eu' ? 'Só eu' : 'Só você ou com outra pessoa', icone: 'pessoas', action: onModoDeUso, danger: false }] : []),
                    { label: 'Como funciona?', sub: 'Ver o tutorial do app', icone: 'ajuda', action: () => { setShowMenu(false); handleVoltarParaOnboarding(); }, danger: false },
                    ...(onSair ? [{ label: 'Sair', sub: 'Sair da sua conta neste aparelho', icone: 'sair', action: () => { setShowMenu(false); pedirSaida(); }, danger: false }] : []),
                    { label: 'Recomeçar do zero', sub: 'Apaga tudo e vai para o início', icone: 'lixo', action: () => { setShowMenu(false); openRecomecarDialog(); }, danger: true },
                  ].map((item, i) => (
                    <button key={i} onClick={item.action} data-foco-inicial={i === 0 || undefined} {...('ligada' in item && { role: 'switch', 'aria-checked': item.ligada, 'aria-label': item.label })} style={{
                      width: '100%', minHeight: 56, padding: '8px 0', border: 'none', borderTop: i > 0 || pessoa ? T.border : 'none', background: 'none',
                      ...(item.danger && { marginTop: 16, padding: '8px 12px', borderTop: 'none', borderRadius: T.rM, background: T.redLight }), // apaga tudo: longe dos outros
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, fontFamily: T.font, textAlign: 'left',
                    }}>
                      <span style={{
                        width: 40, height: 40, flexShrink: 0, borderRadius: T.rP, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: item.danger ? T.card : T.marcaClara, color: item.danger ? T.redText : T.marcaTexto,
                      }}><Icone nome={item.icone} tamanho={20} /></span>
                      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
                        <span style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, color: item.danger ? T.redText : T.text }}>{item.label}</span>
                        <span style={{ display: 'block', fontSize: T.fPeq, color: T.textSec }}>{item.sub}</span>
                      </span>
                      {'ligada' in item && <DesenhoDaChave ligada={item.ligada} />}
                    </button>
                  ))}
                </Janela>
              )}
              <Snackbar
                message={showRecusa ? undefined : snackbar?.message} /* cobriria a consequência de descartar */
                action={snackbar?.action}
                onAction={snackbar?.onAction}
                distancia={comBarra ? ALTURA_DA_BARRA + 16 : 24}
                topo={noFormulario ? alturaDoCabecalho + 8 : undefined}
                atrasDeJanela={algoAberto}
                {...(telaMostrada === TELAS.config && { topo: 64 })} /* embaixo cobriria "Salvar alterações" */
                {...(telaMostrada === TELAS.config && !editandoCiclo && emDuasPartes(layout.largura) && { topo: 16, naDireita: true })} /* em duas partes, sobre o gradiente: à esquerda cobriria o título */
                {...(telaMostrada === TELAS.fechamento && { topo: 64 })} /* embaixo cobriria "Iniciar próximo ciclo" */
                {...(formEmJanela && { atrasDeJanela: true })} /* fora de `aberto`: abrir o formulário não apaga o aviso */
                {...(cicloEmJanela && { atrasDeJanela: true })}
              />
              {showConfirmRecomecar && (() => {
                const numCiclos = (state.ciclosAnteriores || []).length;
                return (
                  <Janela titulo="Tem certeza?" onFechar={closeRecomecarDialog} rodape={<>
                    <BotaoDeJanela onClick={recomecarCountdown <= 0 ? handleRecomecarDoZero : undefined} disabled={recomecarCountdown > 0}
                      fundo={recomecarCountdown > 0 ? T.bgAlt : T.redText} cor={recomecarCountdown > 0 ? T.textSec : '#FFFFFF'}>
                      {recomecarCountdown > 0 ? `Aguarde ${recomecarCountdown}s…` : 'Sim, apagar tudo'}
                    </BotaoDeJanela>
                    <BotaoDeJanela data-foco-inicial onClick={closeRecomecarDialog}>Cancelar</BotaoDeJanela>
                  </>}>
                    <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>
                      Todos os seus lançamentos e o histórico serão apagados permanentemente{sinc ? ', neste aparelho e na sua conta' : ''}. Essa ação não pode ser desfeita.
                    </p>
                    {numCiclos > 0 && (
                      <div style={{ background: T.redLight, color: T.redText, border: `1px solid ${comAlfa(T.red, '33')}`, borderRadius: T.rP, padding: '12px 16px', marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4 }}>
                        <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
                        <span>
                          Isso também vai apagar {numCiclos} ciclo{numCiclos > 1 ? 's' : ''} anterior{numCiclos > 1 ? 'es' : ''} arquivado{numCiclos > 1 ? 's' : ''}. Se quiser, guarde uma cópia antes.
                        </span>
                      </div>
                    )}
                  </Janela>
                );
              })()}
              {showRecusa && envio?.bloqueada && <JanelaRecusa envio={envio} antesDeSeguir={showRecusa === 'ciclo'} onTentar={handleReenviar} onDescartar={handleDescartar} onFechar={() => setShowRecusa(false)} />}
              {showTerminar && onTerminarDeTrazer && <JanelaTerminarDeTrazer texto={showTerminar} onTerminar={onTerminarDeTrazer} onFechar={() => setShowTerminar(null)} />}
              {janelaSair}
              {importPending && (
                <Janela titulo="Recuperar esta cópia?" onFechar={() => setImportPending(null)} rodape={<>
                  <BotaoDeJanela fundo={T.greenText} onClick={handleConfirmarImport}>Recuperar a cópia</BotaoDeJanela>
                  <BotaoDeJanela data-foco-inicial onClick={() => setImportPending(null)}>Cancelar</BotaoDeJanela>
                </>}>
                  <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>
                    Os dados atuais serão substituídos pelos da cópia{sinc ? ', também os que estão na sua conta, em todos os aparelhos' : ''}. Se quiser ficar com o histórico atual, guarde uma cópia dele antes.
                  </p>
                  <div style={{ background: T.marcaClara, color: T.marcaTexto, border: `1px solid ${comAlfa(T.marca, '33')}`, borderRadius: T.rP, padding: '12px 16px', marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4 }}>
                    <Icone nome="pasta" tamanho={20} />
                    <span>{contar((importPending.transacoes || []).length, 'lançamento', 'lançamentos')} · {contar((importPending.ciclosAnteriores || []).length, 'ciclo anterior', 'ciclos anteriores')}</span>
                  </div>
                </Janela>
              )}
              <input ref={importInputRef} type="file" accept=".json" onChange={handleImportFile} style={{ display: 'none' }} />
            </>
          )}
    </div>
  );

  if (faltaConta) return <TelaEspera T={T} onTentar={() => window.location.reload()} />;
  return (
    <div style={{ display: 'flex', height: '100dvh', background: T.bg }}>
      {comTrilho && <Trilho tela={fundo ?? tela} onChange={setTela} onLancar={calcStats(state).cicloEncerrado ? undefined : () => abrirLancamento('gasto')} onConta={() => setShowMenu(true)} contaAberta={showMenu} pessoa={pessoa} baixo={layout.baixo} />}
      <AvisoAtual.Provider value={{ message: showRecusa ? undefined : snackbar?.message, action: snackbar?.action, onAction: snackbar?.onAction }}>
        {appContent}
      </AvisoAtual.Provider>
    </div>
  );
}

// ─── Portão de sessão ─────────────────────────────────────────────────────────
// Com o Supabase configurado, decide entre o login e o app. Quem já tem dados neste aparelho
// entra direto por eles, com ou sem rede, enquanto o acesso é conferido.

// As abas dividem a mesma fila: só uma envia por vez, para não retirar o que a outra acrescentou.
const travaEntreAbas = nome => fn => navigator.locks ? navigator.locks.request(nome, fn) : fn();

// Leva os dados da oferta para a conta e mostra o resultado. O app fica fora da tela enquanto isso: ele
// não pode mudar nada, e o que é baixado no fim entra no aparelho sem passar por ele.
// `aoFalhar`: a oferta precisa ser lida de novo, porque a conta pode ter recebido uma parte.
// `onFim(refazer)`: `refazer` se a conta recebeu só uma parte e precisa ser baixada de novo.
// `aoSaberSeDesiste`: depois de uma falha, se a tela passou a oferecer "Desistir de trazer".
function TrazerDados({ api, sinc, uid, email, oferta, reaberta, aoRecusar, aoFalhar, aoSaberSeDesiste, onFim, onSair }) {
  const [ocupado, setOcupado]     = React.useState(false);
  const [falha, setFalha]         = React.useState(null); // { erro, bloqueada }
  const { pedirSaida, janelaSair } = useSaida(sinc, onSair);
  const [resultado, setResultado] = React.useState(null);
  const chave = chaveEstado(uid);
  const lerEstado = () => loadState(chave);
  const [conta] = React.useState(lerEstado); // antes de trazer
  const [temCiclo, setTemCiclo] = React.useState(Boolean(conta?.configurado));

  async function trazer() {
    setOcupado(true);
    setFalha(null);
    try {
      const feito = await trazerDados({ api, sinc, armazenamento: localStorage, uid, estado: oferta.estado, lerEstado, comTrava: travaEntreAbas(chaveImportando(uid)) });
      if (!feito) return onFim(false); // outra aba já trouxe
      haptic('success');
      setResultado(feito);
    } catch (e) {
      if (e.code === '42501') aoRecusar();
      const aberto = Boolean(lerEstado()?.configurado);
      // Sem ciclo não há painel onde resolver o item recusado: o portão o mostra.
      if (!aberto && sinc.situacao().bloqueada) return onFim(true);
      setFalha({ erro: e, bloqueada: Boolean(sinc.situacao().bloqueada) });
      setTemCiclo(aberto);
      aoFalhar();
    }
    setOcupado(false);
  }

  // A conta recebeu só uma parte: baixa de novo antes de abrir o app.
  function desistir() {
    desistirDeTrazer(localStorage, uid);
    onFim(true);
  }

  const daParaDesistir = podeDesistir(falha?.erro, oferta, falha?.bloqueada);
  React.useEffect(() => { if (falha) aoSaberSeDesiste(daParaDesistir); }, [falha, daParaDesistir]);

  return <>
    <TelaTrazerDados T={T} email={email} resumo={oferta.resumo} contaTemDados={Boolean(conta?.configurado || conta?.ciclosAnteriores.length)} encerraAtual={cicloAtualSeraEncerrado(oferta.estado, conta, uid)}
      pelaMetade={oferta.interrompida} semCiclo={!temCiclo} reaberta={reaberta} ocupado={ocupado} erro={falha && textoDoErro(falha.erro, falha.bloqueada, daParaDesistir)} resultado={resultado}
      onDesistir={daParaDesistir ? desistir : undefined}
      onTrazer={trazer} onPular={() => onFim(pularImportacao(localStorage, uid))} onContinuar={() => onFim(false)} onSair={pedirSaida} />
    {janelaSair}
  </>;
}

function ModoDeUso({ sinc, onSair, ...tela }) {
  const { pedirSaida, janelaSair } = useSaida(sinc, onSair);
  return <>
    <TelaModoUso T={T} {...tela} onSair={pedirSaida} />
    {janelaSair}
  </>;
}

function PortaoDeSessao() {
  const [usuario, setUsuario]               = React.useState(() => usuarioSalvo(localStorage));
  const [sessaoLida, setSessaoLida]         = React.useState(false);
  const [falhouAoVoltar, setFalhouAoVoltar] = React.useState(false);
  const [acesso, setAcesso]                 = React.useState({}); // { uid, situacao, modo }
  const [pedida, setPedida]                 = React.useState({}); // { uid, tela }: 'trazer' ou 'modo', reaberta pelo menu
  const [respostas, setRespostas]           = React.useState(0);
  const [podeDesistirDe, setPodeDesistirDe] = React.useState(null); // uid a quem a tela ofereceu desistir
  const trazendoRef = React.useRef(null); // uid de quem está na tela de trazer os dados
  const noAppRef = React.useRef(null); // uid de quem já viu o app desde que a página abriu
  const [tentativa, setTentativa]           = React.useState(0);
  const uid = usuario?.id;
  const chave = uid && chaveEstado(uid);
  const [verRecusa, setVerRecusa]           = React.useState(false);
  const conferirDeNovo = () => setTentativa(n => n + 1);
  // Volta à espera. Quem foi recusado pelo servidor continua recusado até ele dizer outra coisa.
  const recomecar = () => { setAcesso(antes => antes.situacao === 'negado' ? antes : {}); setVerRecusa(false); conferirDeNovo(); };
  const { api, sinc } = React.useMemo(() => {
    if (!uid) return {};
    const api = criarApi(supabase, uid);
    return { api, sinc: criarSincronizador({
      api, armazenamento: localStorage, uid, aoRecusar: conferirDeNovo, comTrava: travaEntreAbas(chaveFila(uid)),
    }) };
  }, [uid]);

  React.useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      // Sem rede e com o token vencido a sessão vem vazia, mas continua guardada no aparelho.
      const atual = evento === 'SIGNED_OUT' ? null : sessao?.user ?? usuarioSalvo(localStorage);
      setUsuario(atual);
      setSessaoLida(true);
    });
    supabase.auth.initialize().then(({ error }) => {
      if (!error) return;
      setFalhouAoVoltar(true);
      history.replaceState(null, '', '/'); // recarregar não deve repetir o aviso
    });
    return () => data.subscription.unsubscribe();
  }, []);

  React.useEffect(() => {
    if (!uid) return;
    let vale = true;
    let modo; // fica undefined se a conta não respondeu
    conferirAcesso({
      verificar: () => verificarAcesso(api, usuario, perfil => { modo = lembrarModo(localStorage, uid, perfil.modo); }),
      temDados: () => { const copia = loadState(chave); return Boolean(copia) && !faltaBaixar(copia, sinc.jaBaixou()); },
      baixar: () => sinc.abrir(loadState(chave)),
    }).then(nova => {
      if (vale) setAcesso(antes => {
        const mesma = antes.uid === uid ? antes : {};
        return { uid, situacao: proximaSituacao(mesma.situacao, nova), modo: modo ?? mesma.modo };
      });
    });
    return () => { vale = false; };
  }, [uid, tentativa]);

  const trocandoCicloRef = React.useRef(false);
  const faltaDados = () => Boolean(uid) && !trocandoCicloRef.current && faltaBaixar(loadState(chave), sinc.jaBaixou());

  // Quem abriu sem internet, pelos dados do aparelho, tem o acesso conferido quando ela volta.
  React.useEffect(() => {
    const aoConectar = () => (faltaDados() ? recomecar() : conferirDeNovo());
    window.addEventListener('online', aoConectar);
    return () => window.removeEventListener('online', aoConectar);
  }, [chave]);

  const temCache = React.useMemo(() => Boolean(chave && loadState(chave)), [chave]);
  const situacao = acesso.uid === uid ? acesso.situacao : undefined; // undefined: conferindo
  const aoSair = () => sair(supabase);

  // Primeiro acesso: dados que já estavam no aparelho e modo de uso.
  const oferta = React.useMemo(() => uid ? lerOferta(localStorage, uid, lerCopiaAntiga) : null, [uid, respostas]);
  const reaberta = pedida.uid === uid ? pedida.tela : null;
  const modo = (acesso.uid === uid && acesso.modo) || (uid ? modoLembrado(localStorage, uid) : 'desconhecido');
  const pedir = tela => () => setPedida({ uid, tela });
  function aoTerminarDeTrazer(refazer) {
    trazendoRef.current = null;
    setPedida({});
    setRespostas(n => n + 1);
    if (refazer) { sinc.esquecerDownload(); recomecar(); }
  }
  async function aoEscolherModo(escolhido) {
    const salvo = await salvarModo({ api, armazenamento: localStorage, usuario }, escolhido);
    setAcesso(antes => ({ uid, situacao: antes.uid === uid ? antes.situacao : undefined, modo: salvo }));
    setPedida({});
  }

  const envio = sinc?.situacao();
  async function aoDescartar(operacao) {
    setVerRecusa(false);
    await sinc.descartarBloqueada(operacao);
    recomecar();
  }

  const tela = decidirTela({
    uid, sessaoLida, situacao, temCache, faltaBaixar: faltaDados(), online: navigator.onLine !== false,
    oferta, reaberta, trazendo: Boolean(uid) && trazendoRef.current === uid,
    temCiclo: Boolean(chave && loadState(chave)?.configurado) || trocandoCicloRef.current, modo, noApp: Boolean(uid) && noAppRef.current === uid,
  });
  React.useEffect(() => { if (tela === 'app') noAppRef.current = uid; if (tela === 'trazer') trazendoRef.current = uid; }, [tela, uid]);

  switch (tela) {
    case 'login':       return <TelaLogin T={T} onEntrar={() => entrarComGoogle(supabase)} falhouAoVoltar={falhouAoVoltar} />;
    case 'negado':      return <TelaLogin T={T} naoAutorizado email={usuario.email} onSair={aoSair} />;
    case 'app':         return <ErrorBoundary key={chave} chave={chave} uid={uid}><App chave={chave} uid={uid} pessoa={usuario && { ...dadosDaConta(usuario), email: usuario.email }} sinc={sinc} onSair={aoSair} onFaltaConta={recomecar} trocandoCicloRef={trocandoCicloRef} modo={modo} onModoDeUso={pedir('modo')} onTrazerDados={oferta && pedir('trazer')} onTerminarDeTrazer={oferta?.interrompida ? pedir('trazer') : undefined} avisoTrocarCiclo={avisoAntesDeTrocarCiclo(oferta)} avisoImportarBackup={avisoAntesDeImportarBackup(oferta, podeDesistirDe === uid)} /></ErrorBoundary>;
    case 'trazer':      return <TrazerDados key={uid} api={api} sinc={sinc} uid={uid} email={usuario.email} oferta={oferta} reaberta={reaberta === 'trazer'} aoRecusar={conferirDeNovo} aoFalhar={() => setRespostas(n => n + 1)} aoSaberSeDesiste={sim => setPodeDesistirDe(sim ? uid : null)} onFim={aoTerminarDeTrazer} onSair={aoSair} />;
    case 'modo':        return <ModoDeUso key={uid} sinc={sinc} email={usuario.email} onSair={aoSair} modoAtual={modo === 'nenhum' || modo === 'desconhecido' ? null : modo} onEscolher={aoEscolherModo} onVoltar={reaberta === 'modo' ? () => setPedida({}) : undefined} />;
    case 'semServidor': return (
      <>
        <TelaSemAcessoAoServidor T={T} semRede={situacao === 'semRede' && !temCache} onTentar={recomecar} onVerRecusa={envio.bloqueada && (() => setVerRecusa(true))} onSair={aoSair} />
        {verRecusa && envio.bloqueada && <JanelaRecusa envio={envio} onTentar={recomecar} onDescartar={aoDescartar} onFechar={() => setVerRecusa(false)} />}
      </>
    );
    // Recarregar também desfaz uma leitura de sessão que ficou presa.
    default:            return <TelaEspera T={T} onTentar={() => window.location.reload()} />;
  }
}

aplicarMovimento(movimentoLigado());
ReactDOM.createRoot(document.getElementById('root')).render(
  supabase
    ? <ErrorBoundary><PortaoDeSessao /></ErrorBoundary>
    : <ErrorBoundary chave={SK}><App /></ErrorBoundary>
);

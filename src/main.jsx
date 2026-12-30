import React from 'react';
import { flushSync } from 'react-dom';
import ReactDOM from 'react-dom/client';
import { AndroidDevice } from './android-frame.jsx';
import { criarApi, entrarComGoogle, sair, verificarAcesso } from './dados/api.js';
import { apagarCopia, chaveEstado, chaveFila, chaveImportando, usuarioSalvo } from './dados/cache.js';
import { conferirAcesso, decidirTela, faltaBaixar, proximaSituacao } from './dados/portao.js';
import { avisoAntesDeImportarBackup, avisoAntesDeTrocarCiclo, cicloAtualSeraEncerrado, desistirDeTrazer, lembrarModo, lerOferta, modoLembrado, podeDesistir, pularImportacao, salvarModo, textoDoErro, trazerDados } from './dados/primeiroAcesso.js';
import { avisoDeEnvio, avisoDeIgnorados, criarSincronizador, textoDoBloqueio } from './dados/sessaoSync.js';
import { prepararRestauracao } from './dados/sincronizar.js';
import { supabase } from './dados/supabase.js';
import { TelaEspera, TelaLogin, TelaSemAcessoAoServidor } from './telas/TelaLogin.jsx';
import { TelaModoUso } from './telas/TelaModoUso.jsx';
import { TelaTrazerDados } from './telas/TelaTrazerDados.jsx';
// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  bg:          '#F6F8FB',
  bgAlt:       '#F1F5F9',
  card:        '#FFFFFF',
  text:        '#0F172A',
  textSec:     '#667085',
  textTer:     '#64748B',
  sep:         '#E7ECF3',
  blue:        '#2F6FED',
  blueLight:   '#EEF4FF',
  blueMid:     '#7BAEFF',
  blueDark:    '#163B75',
  green:       '#31A46C',
  greenLight:  '#EAF7F0',
  yellow:      '#E8B63E',
  yellowLight: '#FFF7E3',
  red:         '#E35D6A',
  redLight:    '#FDECEF',
  // Versões escuras para TEXTO (contraste ≥ 4,5:1 no branco e nos fundos claros).
  // As cores acima continuam nas barras, bolinhas e fundos.
  greenText:   '#1F7A4D',
  redText:     '#C23B4B',
  yellowText:  '#8A6400',
  blueText:    '#2560D6',
  r8: 8, r12: 12, r14: 14, r16: 16, r20: 20, r24: 24, r28: 28,
  font: "'DM Sans', system-ui, sans-serif",
  shadow: '0 8px 24px rgba(15,23,42,0.07)',
  border: '1px solid #E7ECF3',
};

// Cor de preenchimento da marca → cor equivalente legível para texto.
const COR_DE_TEXTO = {
  [T.green]: T.greenText, '#3D8A60': T.greenText,
  [T.red]: T.redText, '#EF4444': T.redText, '#F87171': T.redText,
  [T.yellow]: T.yellowText,
  [T.blue]: T.blueText,
};
const textoCor = c => COR_DE_TEXTO[c] || c;

// Cor com transparência: em #RRGGBB o alfa vai colado; em oklch() vai dentro dos parênteses
function comAlfa(cor, alfaHex) {
  if (/^#[0-9a-f]{6}$/i.test(cor)) return cor + alfaHex;
  if (/^oklch\([^)/]+\)$/.test(cor)) return `${cor.slice(0, -1)} / ${Math.round(parseInt(alfaHex, 16) / 255 * 100) / 100})`;
  return cor;
}

// Elementos clicáveis que não são <button> também respondem a Enter/Espaço (teclado, leitor de tela)
const aoTeclar = fn => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } };

// Fecha diálogos e painéis com a tecla Esc
function useEsc(onClose) {
  React.useEffect(() => {
    if (!onClose) return;
    const h = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

// ─── Utilitários ──────────────────────────────────────────────────────────────
// Menos de meio centavo é zero, sem sinal (o Intl escreveria "-R$ 0,00").
const fmt = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(v) < 0.005 ? 0 : v);
const fmtDate    = d => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const fmtDateKey = d => { const dt = new Date(d); return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; };
function fmtDateLabel(dateStr) {
  const hoje = new Date(); hoje.setHours(0,0,0,0);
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
  const v = parseFloat(normal);
  return isFinite(v) && v > 0 ? v : 0;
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

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(() => window.innerWidth <= 500);
  React.useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth <= 500);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return isMobile;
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
const CATS = [
  { id: 'alimentacao', label: 'Alimentação', emoji: '🍽️', cor: 'oklch(0.66 0.16 48)'  },
  { id: 'transporte',  label: 'Transporte',  emoji: '🚌', cor: 'oklch(0.56 0.18 252)' },
  { id: 'moradia',     label: 'Moradia',     emoji: '🏠', cor: 'oklch(0.56 0.16 210)' },
  { id: 'saude',       label: 'Saúde',       emoji: '💊', cor: 'oklch(0.56 0.18 152)' },
  { id: 'lazer',       label: 'Lazer',       emoji: '🎮', cor: 'oklch(0.56 0.20 295)' },
  { id: 'educacao',    label: 'Educação',    emoji: '📚', cor: 'oklch(0.58 0.18 225)' },
  { id: 'vestuario',   label: 'Vestuário',   emoji: '👕', cor: 'oklch(0.60 0.18 0)'   },
  { id: 'pets',        label: 'Pets',        emoji: '🐾', cor: 'oklch(0.58 0.16 60)'  },
  { id: 'outros',      label: 'Outros',      emoji: '📦', cor: T.textSec              },
];
const getCat = id => CATS.find(c => c.id === id) || CATS[8];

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

// ─── Lógica central ───────────────────────────────────────────────────────────
function calcStats(state) {
  const hoje = new Date();
  const hojeDate  = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const inicioRaw = new Date(state.dataInicio);
  const inicioDate = (!state.dataInicio || isNaN(inicioRaw.getTime()))
    ? hojeDate
    : new Date(inicioRaw.getFullYear(), inicioRaw.getMonth(), inicioRaw.getDate());
  const safeDias = Math.max(1, state.diasDoMes || 1);
  // Math.round: no dia da troca do horário de verão a diferença tem 23h ou 25h
  const rawDia = Math.round((hojeDate - inicioDate) / 86400000) + 1;
  const cicloEncerrado = rawDia > safeDias;
  const diaAtual = Math.max(1, Math.min(rawDia, safeDias));
  const diasRestantes    = safeDias - diaAtual;
  const valorDiarioBase  = state.valorMensal / safeDias;
  // Filtrar transações futuras — não entram nos totais
  const hoje_ts  = hojeDate.getTime();
  const inicio_ts = inicioDate.getTime();
  const txValidas = (state.transacoes || []).filter(t => {
    if (!t || !t.data) return false;
    const d = new Date(t.data);
    const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return !isNaN(d.getTime()) && d0 <= hoje_ts && d0 >= inicio_ts;
  });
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
    valorDiarioBase:       r2(valorDiarioBase),
    totalGastos:           r2(totalGastos),
    totalEntradas:         r2(totalEntradas),
    saldoTotalRestante:    r2(saldoTotalRestante),
    disponivelHoje:        r2(disponivelHoje),
    projecaoDiff:          r2(projecaoDiff),
    mediaGastoPorDia:      r2(mediaGastoPorDia),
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
        frase: 'Esse ciclo encerrou além do combinado. O próximo começa do zero.',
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
      frase = 'Hoje pesou mais. Mas a folga dos outros dias cobre bem.';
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
        ? 'Último dia do ciclo com pouca folga. Praticamente chegou no combinado.'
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
    frase = 'Último dia e com boa folga. O ciclo praticamente fechou dentro do plano.';
  } else if (semGastosHoje && !isPrimeiroDia) {
    frase = 'Sem gastos hoje. Você está com boa folga acumulada.';
  } else {
    frase = 'Você está com folga. Dá para gastar um pouco sem sair do plano.';
  }
  return { titulo: 'Com folga', pill: 'Com folga', frase, nivel: 'verde' };
}

// Margem prevista daqui a `dias` dias, mantendo a média de gasto atual
function projecaoMargem(stats, dias) {
  const v = stats.disponivelHoje + (stats.valorDiarioBase - stats.mediaGastoPorDia) * dias;
  return Math.round(v * 100) / 100;
}

// Uso do ciclo no fechamento: `pct` é a porcentagem real; só a barra para em 100%
function usoDoCiclo(totalGastos, valorMensal) {
  const razao = valorMensal > 0 ? totalGastos / valorMensal : 1;
  return { pct: Math.round(razao * 100), barra: Math.min(razao, 1) };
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
  if (folga !== 0) linhas.push({ id: 'folga', rotulo: folga > 0 ? 'Folga dos dias anteriores' : 'Saiu do plano nos dias anteriores', valor: folga / 100 });
  if (entradas !== 0) linhas.push({ id: 'entradas', rotulo: 'Entradas de hoje', valor: entradas / 100 });
  linhas.push({ id: 'cota', rotulo: 'Cota de hoje', valor: cota / 100 });
  linhas.push({ id: 'gasto', rotulo: 'Gasto de hoje', valor: (0 - gasto) / 100 });
  return { total: total / 100, linhas };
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
      ? 'Você gastou mais do que o valor de hoje e não havia folga acumulada para cobrir a diferença.' : null,
  };
  return {
    titulo: 'Disponível hoje',
    subtitulo: temEntrada || folga < 0 || (acimaDaCota && folga === 0)
      ? 'É o resultado da conta abaixo'
      : acimaDaCota
        ? 'É o que sobra da folga dos dias anteriores'
        : folga > 0
          ? 'É a folga dos dias anteriores mais o que sobra da cota de hoje'
          : 'É o que ainda sobra da sua cota de hoje',
    nota: acimaDaCota && folga > 0
      ? 'Você gastou mais do que o valor de hoje, então usamos sua folga acumulada para manter o plano equilibrado.' : null,
  };
}

function getPlanRhythmStatus(stats) {
  const { mediaGastoPorDia, valorDiarioBase, projecaoDiff, diaAtual, totalGastos } = stats;
  const poucosDados = diaAtual < 3 || totalGastos === 0;

  if (poucosDados) {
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
    estado = 'leve'; titulo = 'Ritmo leve'; cor = '#31A46C';
  } else if (ratioRitmo <= 1.00) {
    estado = 'ok'; titulo = 'No ritmo'; cor = '#2F6FED';
  } else if (ratioRitmo <= 1.15) {
    estado = 'atencao'; titulo = 'Atenção'; cor = '#E8B63E';
  } else {
    estado = 'alto'; titulo = 'Ritmo alto'; cor = '#E35D6A';
  }

  let frase;
  if (ratioRitmo <= 0.80) {
    frase = `Você está gastando ${fmt(Math.abs(deltaDiario))} a menos por dia que a cota diária.`;
  } else if (ratioRitmo <= 1.00) {
    frase = 'Sua média está dentro do combinado.';
  } else if (projecaoDiff < 0) {
    frase = `Se continuar assim, pode passar ${fmt(Math.abs(projecaoDiff))} no fim do ciclo.`;
  } else {
    frase = `Você está gastando ${fmt(deltaDiario)} a mais por dia que a cota diária.`;
  }

  return { estado, titulo, frase, cor, ratioRitmo, deltaDiario };
}

// ─── Ícones SVG ───────────────────────────────────────────────────────────────
const IcoBack    = ({c=T.blue,s=22})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M15 6l-6 6 6 6" stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IcoPlus    = ({c="#fff",s=20})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke={c} strokeWidth="2.5" strokeLinecap="round"/></svg>;
const IcoMinus   = ({c="#fff",s=20})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M5 12h14" stroke={c} strokeWidth="2.5" strokeLinecap="round"/></svg>;
const IcoHistory = ({c=T.blue,s=20})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke={c} strokeWidth="2"/><path d="M12 7v5l3 3" stroke={c} strokeWidth="2" strokeLinecap="round"/></svg>;
const IcoTrash   = ({c=T.red,s=16})     => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IcoEdit    = ({c=T.blue,s=16})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IcoCheck   = ({c="#fff",s=18})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IcoChart   = ({c=T.blue,s=20})    => <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><rect x="3" y="13" width="4" height="8" rx="1" fill={c} opacity="0.5"/><rect x="10" y="8" width="4" height="13" rx="1" fill={c} opacity="0.75"/><rect x="17" y="4" width="4" height="17" rx="1" fill={c}/></svg>;
const IcoGear    = ({c='#64748B',s=20}) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>;
const IcoTabHoje = ({c}) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M9 22V12h6v10" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;

// ─── Ícones de tela (módulo) ──────────────────────────────────────────────────
const IcoWallet2 = ({c='#2F6FED'}) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
    <rect x="2" y="6" width="20" height="14" rx="3" stroke={c} strokeWidth="2" strokeLinecap="round"/>
    <path d="M2 10h20" stroke={c} strokeWidth="2"/>
    <circle cx="16.5" cy="15.5" r="1.5" fill={c}/>
    <path d="M7 6V4.5A2.5 2.5 0 0 1 9.5 2h5A2.5 2.5 0 0 1 17 4.5V6" stroke={c} strokeWidth="2" strokeLinecap="round"/>
  </svg>
);
const IcoCalendar2 = () => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="5" width="18" height="16" rx="2" stroke="#2F6FED" strokeWidth="2"/>
    <line x1="16" y1="3" x2="16" y2="7" stroke="#2F6FED" strokeWidth="2" strokeLinecap="round"/>
    <line x1="8" y1="3" x2="8" y2="7" stroke="#2F6FED" strokeWidth="2" strokeLinecap="round"/>
    <line x1="3" y1="11" x2="21" y2="11" stroke="#2F6FED" strokeWidth="2"/>
  </svg>
);
const IcoClock2 = ({c='#2F6FED'}) => (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="9" stroke={c} strokeWidth="2"/>
    <path d="M12 7v5l3 3" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const IcoTrend = ({c, up}) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d={up ? 'M3 17l5-5 4 4 6-7' : 'M3 7l5 5 4-4 6 7'} stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={up ? 'M14 10h5v5' : 'M14 14h5v-5'} stroke={c} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const IcoCalHdr = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="5" width="18" height="16" rx="2" stroke={T.blue} strokeWidth="2"/>
    <line x1="16" y1="3" x2="16" y2="7" stroke={T.blue} strokeWidth="2" strokeLinecap="round"/>
    <line x1="8" y1="3" x2="8" y2="7" stroke={T.blue} strokeWidth="2" strokeLinecap="round"/>
    <line x1="3" y1="11" x2="21" y2="11" stroke={T.blue} strokeWidth="2"/>
  </svg>
);

// ─── Primitivos UI ────────────────────────────────────────────────────────────
function Card({ children, style = {}, className = '' }) {
  return <div className={className} style={{ background: T.card, borderRadius: T.r20, overflow: 'hidden', boxShadow: T.shadow, border: T.border, ...style }}>{children}</div>;
}

function Divider({ left = 60 }) {
  return <div style={{ height: 1, background: T.sep, marginLeft: left }} />;
}

// `abaixo`: faixa presa junto com o cabeçalho (continua à vista quando a tela rola).
function ScreenHeader({ title, onBack, right, abaixo }) {
  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 10, background: '#FFFFFF' }}>
      <div style={{
        background: '#FFFFFF', padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: 6,
        borderBottom: `1px solid rgba(15,23,42,0.06)`,
      }}>
        {onBack && (
          <button onClick={onBack} aria-label="Voltar" style={{
            background: 'none', border: 'none', cursor: 'pointer',
            width: 44, height: 44, borderRadius: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginLeft: -8, flexShrink: 0,
          }}>
            <IcoBack c={T.blue} s={22} />
          </button>
        )}
        <h1 style={{ flex: 1, fontSize: 18, fontWeight: 800, color: '#0F172A', letterSpacing: -0.4 }}>{title}</h1>
        {right}
      </div>
      {abaixo}
    </header>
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

// Onde está o foco: num campo de digitar, em algo que o Enter aciona ou em nada
function focoDoElemento(el) {
  if (!el) return 'livre';
  const semTexto = ['button', 'submit', 'reset', 'checkbox', 'radio', 'file'];
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return 'campo';
  if (el.tagName === 'INPUT' && !semTexto.includes(el.type)) return 'campo';
  return el.tabIndex >= 0 ? 'botao' : 'livre';
}

// O que uma tecla do teclado físico faz no valor; null = a tecla não é nossa
function teclaDoValor({ key, ctrlKey, metaKey, altKey, repeat }, foco) {
  if (ctrlKey || metaKey || altKey) return null;
  if (key === 'Escape') return 'voltar';
  if (foco === 'campo') return null;
  if (key === 'Backspace') return '⌫';
  if (key === 'Enter') return foco === 'livre' && !repeat ? 'confirmar' : null;
  return /^[0-9]$/.test(key) ? key : null;
}

function MoneyInput({ value, onChange, onConfirmar, onVoltar, wrapperStyle = {}, valueStyle = {} }) {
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
      {/* Valor display */}
      <div style={{ textAlign: 'center', padding: '18px 20px 14px', ...wrapperStyle }}>
        <div aria-live="polite" className={noLimite ? 'shake' : undefined} style={{
          fontSize: cents > 0 ? 46 : 40, fontWeight: 700,
          color: cents > 0 ? T.text : T.textTer,
          letterSpacing: -2, lineHeight: 1,
          transition: 'font-size 0.15s, color 0.2s',
          ...valueStyle,
        }}>{cents > 0 ? display : 'R$ 0,00'}</div>
        {noLimite && (
          <div role="status" style={{ fontSize: 12, fontWeight: 600, color: T.yellowText, marginTop: 8 }}>
            O valor máximo é R$ 99.999,99
          </div>
        )}
      </div>
      {/* Pad */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, padding: '0 16px' }}>
        {pad.map((k, i) => (
          <button key={i} onClick={() => k && pressKey(k)} disabled={!k} aria-hidden={!k || undefined}
            aria-label={k === '⌫' ? 'Apagar último dígito' : k === 'C' ? 'Limpar valor' : undefined} style={{
            height: 56, borderRadius: T.r14, border: 'none',
            background: k === '⌫' ? '#F1F5F9' : (k === '' ? 'transparent' : T.card),
            color: T.text, fontSize: k === '⌫' ? 20 : 23,
            fontWeight: k === '⌫' ? 500 : 600, fontFamily: T.font,
            cursor: k ? 'pointer' : 'default',
            boxShadow: (k && k !== '⌫') ? '0 2px 6px rgba(15,23,42,0.06)' : 'none',
            transition: 'background 0.1s',
          }}>{k}</button>
        ))}
      </div>
    </div>
  );
}



// ─── NativeDatePicker — seletor de data com input nativo ─────────────────────
function NativeDatePicker({ label, value, onChange, minValue, maxValue }) {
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

  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.textSec, marginBottom: 8 }}>{label}</div>
      <div role="button" tabIndex={0} aria-label={`${label}: ${fullDate}`} onClick={openPicker} onKeyDown={aoTeclar(openPicker)} style={{
        background: isFocused ? '#EEF4FF' : '#F8FAFC',
        borderRadius: 16,
        border: `1.5px solid ${isFocused ? T.blue : '#E2E8F0'}`,
        padding: '12px 14px',
        display: 'flex', alignItems: 'center', gap: 12,
        cursor: 'pointer',
        transition: 'background 0.15s, border-color 0.15s, box-shadow 0.18s',
        boxShadow: isFocused ? '0 0 0 4px rgba(47,111,237,0.10)' : 'none',
      }}>
        <div style={{
          width: 50, height: 50, borderRadius: 13, flexShrink: 0,
          background: isFocused ? T.blue : '#E2E8F0',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          transition: 'background 0.15s',
        }}>
          <div style={{ fontSize: 8, fontWeight: 800, color: isFocused ? 'rgba(255,255,255,0.75)' : T.textSec, letterSpacing: 1 }}>{monthShort}</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: isFocused ? '#fff' : T.text, lineHeight: 1 }}>{dayNum}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{weekday}</div>
          <div style={{ fontSize: 12, color: T.textSec, fontWeight: 500, marginTop: 1 }}>{fullDate}</div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <path d="M9 6l6 6-6 6" stroke={isFocused ? T.blue : T.textTer} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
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
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 1 — Configuração
// ═══════════════════════════════════════════════════════════════
function TelaConfig({ onIniciar, saldoAnterior = 0, onCancelar = null, initialConfig = null }) {
  const hoje = new Date();
  const todayStr  = fmtDateKey(hoje.toISOString());
  const fimMesStr = fmtDateKey(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).toISOString());

  const initValor = initialConfig?.configurado
    ? (initialConfig.valorMensal || 0)
    : 0;
  const initDataInicio = (() => {
    if (initialConfig?.dataInicio) {
      const d = new Date(initialConfig.dataInicio);
      if (!isNaN(d.getTime())) return fmtDateKey(d.toISOString());
    }
    return todayStr;
  })();
  const initDataFim = (() => {
    if (initialConfig?.dataInicio && initialConfig?.diasDoMes) {
      const d = new Date(initialConfig.dataInicio);
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + Math.max(1, initialConfig.diasDoMes) - 1);
        return fmtDateKey(d.toISOString());
      }
    }
    return fimMesStr;
  })();

  const [valor, setValor]         = React.useState(initValor);
  const [inputText, setInputText] = React.useState(initValor > 0 ? initValor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  const [isFocused, setIsFocused] = React.useState(false);
  const [dataInicio, setDataInicio] = React.useState(initDataInicio);
  const [dataFim, setDataFim]       = React.useState(initDataFim);
  const [selectedChip, setSelectedChip] = React.useState(null);
  const inputRef = React.useRef(null);

  React.useEffect(() => {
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
  function handleBlur() {
    setIsFocused(false);
    setValor(parseValorBR(inputRef.current?.value));
  }
  function handleChange(e) {
    const text = e.target.value.replace(/[^0-9,.]/g, '');
    setInputText(text);
    setValor(parseValorBR(text));
  }



  const displayValue = isFocused
    ? inputText
    : (valor > 0 ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

  const summaryRows = [
    { icon: <IcoWallet2 />,              label: 'Valor do ciclo',   value: fmt(totalEfetivo), green: false },
    { icon: <IcoCalendar2 />,            label: 'Duração do ciclo', value: `${dias} dias`,    green: false },
    { icon: <IcoClock2 c={T.green} />,   label: 'Dá por dia',       value: fmt(valorDiario),  green: true  },
  ];

  return (
    <div style={{
      background: T.bg, minHeight: '100%', overflowY: 'auto', overflowX: 'hidden',
      padding: '20px 20px 36px', boxSizing: 'border-box', fontFamily: T.font,
    }} className="screen-enter">

      {/* Back — visível só quando há ciclo anterior para retornar */}
      {onCancelar && (
        <div style={{ marginBottom: 4, marginLeft: -6 }}>
          <button onClick={onCancelar} aria-label="Voltar" style={{
            background: 'none', border: 'none', cursor: 'pointer',
            width: 38, height: 38, borderRadius: 12,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <IcoBack c={T.blue} s={22} />
          </button>
        </div>
      )}

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: T.blueLight, borderRadius: 99, padding: '4px 12px', marginBottom: 12 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: T.blue }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: textoCor(T.blue) }}>Configuração</span>
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: T.text, letterSpacing: -0.8, lineHeight: 1.2 }}>
          {initialConfig ? 'Editar ciclo' : 'Defina o valor do ciclo'}
        </h1>
        <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5, maxWidth: 270, margin: '8px auto 0' }}>
          O valor planejado dividido pelos dias do ciclo vira a sua cota diária.
        </div>
      </div>

      {/* Saldo anterior */}
      {temSaldoAnterior && (
        <div className="pop-in" style={{
          background: saldoAnterior > 0 ? '#ECFDF5' : '#FFF1F2',
          borderRadius: 14, padding: '10px 14px', marginBottom: 12,
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ fontSize: 18 }}>{saldoAnterior > 0 ? '🎉' : '⚠️'}</span>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: textoCor(saldoAnterior > 0 ? T.green : T.red) }}>
              {saldoAnterior > 0 ? 'Saldo anterior' : 'Débito anterior'}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: textoCor(saldoAnterior > 0 ? T.green : T.red) }}>
              {saldoAnterior > 0 ? '+' : ''}{fmt(saldoAnterior)} será {saldoAnterior > 0 ? 'somado' : 'descontado'}
            </div>
          </div>
        </div>
      )}

      {/* Card educativo — visível só no primeiro acesso, não na edição */}
      {!temSaldoAnterior && !initialConfig && <div style={{
        background: '#F4F8FF', borderRadius: 20, padding: '16px 18px',
        boxShadow: '0 4px 16px rgba(47,111,237,0.08)', border: '1px solid rgba(47,111,237,0.14)',
        marginBottom: 12,
      }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: textoCor(T.blue), marginBottom: 16 }}>Como chegar nesse valor</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px 0' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, minWidth: 52 }}>
            <div style={{ fontSize: 26, lineHeight: 1 }}>💼</div>
            <span style={{ fontSize: 10, color: '#475569', fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>Entradas<br/>do ciclo</span>
          </div>
          <div style={{ fontSize: 18, color: '#94A3B8', fontWeight: 400, flexShrink: 0, lineHeight: 1 }}>−</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, minWidth: 52 }}>
            <div style={{ fontSize: 26, lineHeight: 1 }}>📈</div>
            <span style={{ fontSize: 10, color: '#475569', fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>Investimentos</span>
          </div>
          <div style={{ fontSize: 18, color: '#94A3B8', fontWeight: 400, flexShrink: 0, lineHeight: 1 }}>−</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, minWidth: 52 }}>
            <div style={{ fontSize: 26, lineHeight: 1 }}>🏠</div>
            <span style={{ fontSize: 10, color: '#475569', fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>Contas<br/>fixas</span>
          </div>
          <div style={{ fontSize: 18, color: '#94A3B8', fontWeight: 400, flexShrink: 0, lineHeight: 1 }}>=</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, minWidth: 52 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: T.greenLight, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>✅</div>
            <span style={{ fontSize: 10, color: textoCor(T.green), fontWeight: 700, textAlign: 'center', lineHeight: 1.3 }}>Valor do ciclo</span>
          </div>
        </div>
      </div>}

      {/* Card 1 — Valor */}
      <div style={{
        background: '#FFFFFF', borderRadius: 20, padding: '16px 18px',
        boxShadow: '0 8px 24px rgba(15,23,42,0.07)', border: '1px solid rgba(15,23,42,0.05)',
        marginBottom: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: T.greenLight, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <IcoWallet2 c={T.green} />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.text, lineHeight: 1.3 }}>Valor do ciclo</div>
            <div style={{ fontSize: 13, color: T.textSec, marginTop: 2, lineHeight: 1.3 }}>Valor disponível para gastos variáveis.</div>
          </div>
        </div>
        <div
          onClick={() => inputRef.current?.focus()}
          style={{
            border: `1.5px solid ${isFocused ? T.blue : '#E2E8F0'}`,
            borderRadius: 16, padding: '12px 16px',
            display: 'flex', alignItems: 'center',
            background: isFocused ? '#F0F6FF' : '#F8FAFC',
            boxShadow: isFocused ? '0 0 0 4px rgba(47,111,237,0.10)' : 'none',
            transition: 'border-color 0.15s, background 0.15s, box-shadow 0.18s',
            cursor: 'text',
          }}
        >
          <span style={{ fontSize: 20, fontWeight: 600, color: valor > 0 ? '#334155' : '#CBD5E1', marginRight: 8, flexShrink: 0 }}>R$</span>
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            aria-label="Valor do ciclo"
            autoComplete="off"
            value={displayValue}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={e => { if (e.key === 'Enter') inputRef.current?.blur(); }}
            placeholder="0,00"
            style={{
              border: 'none', flex: 1, minWidth: 0,
              fontSize: 36, fontWeight: 700,
              color: valor > 0 ? T.text : '#CBD5E1',
              fontFamily: T.font, background: 'transparent', letterSpacing: -1,
            }}
          />
        </div>
        {!isFocused && valor === 0 && (
          <div style={{ textAlign: 'center', fontSize: 11, color: T.textTer, marginTop: 8, letterSpacing: 0.2 }}>
            Toque no campo para digitar o valor
          </div>
        )}
      </div>

      {/* Dívida anterior maior que o valor: o ciclo ficaria com cota negativa */}
      {dividaMaiorQueValor && (
        <div className="pop-in" role="alert" style={{
          background: T.redLight, border: `1px solid ${T.red}33`,
          borderRadius: 16, padding: '12px 16px', marginBottom: 12,
          display: 'flex', alignItems: 'flex-start', gap: 10,
        }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>⚠️</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#9B4A55', lineHeight: 1.45 }}>
            O débito anterior ({fmt(Math.abs(saldoAnterior))}) é maior que o valor do ciclo.
            Informe um valor acima de {fmt(Math.abs(saldoAnterior))} para ter cota diária.
          </span>
        </div>
      )}

      {/* Preview dinâmico — aparece quando o valor é preenchido */}
      {valor > 0 && !dividaMaiorQueValor && (
        <div className="pop-in" style={{
          background: 'linear-gradient(135deg, #163B75 0%, #2F6FED 100%)',
          borderRadius: 20, padding: '18px 20px', marginBottom: 12,
          textAlign: 'center', color: '#fff',
          boxShadow: '0 8px 28px rgba(47,111,237,0.32)',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.65, marginBottom: 4 }}>Você tem por dia</div>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1 }}>{fmt(valorDiario)}</div>
          <div style={{ fontSize: 12, opacity: 0.7, marginTop: 6 }}>por dia durante {dias} {dias === 1 ? 'dia' : 'dias'}</div>
        </div>
      )}

      {/* Card 2 — Período do ciclo */}
      <div style={{
        background: '#FFFFFF', borderRadius: 20, padding: '16px 18px',
        boxShadow: '0 8px 24px rgba(15,23,42,0.07)', border: '1px solid rgba(15,23,42,0.05)',
        marginBottom: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <IcoCalendar2 />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.text, lineHeight: 1.3 }}>Período do ciclo</div>
            <div style={{ fontSize: 13, color: T.textSec, marginTop: 2, lineHeight: 1.3 }}>Ex: do dia que você recebe até o próximo.</div>
          </div>
        </div>
        {/* Quick-select chips — linha 1: ciclos mensais */}
        {[
          [
            { label: 'Até fim do mês', action: () => { const h = new Date(); setDataInicio(fmtDateKey(h.toISOString())); setDataFim(fmtDateKey(new Date(h.getFullYear(), h.getMonth() + 1, 0).toISOString())); } },
            { label: 'Próx. 30d', action: () => { const h = new Date(); const f = new Date(h); f.setDate(f.getDate() + 29); setDataInicio(fmtDateKey(h.toISOString())); setDataFim(fmtDateKey(f.toISOString())); } },
            { label: 'Próx. mês', action: () => { const h = new Date(); setDataInicio(fmtDateKey(new Date(h.getFullYear(), h.getMonth() + 1, 1).toISOString())); setDataFim(fmtDateKey(new Date(h.getFullYear(), h.getMonth() + 2, 0).toISOString())); } },
          ],
          [
            { label: 'Quinzenal · 15d', action: () => { const h = new Date(); const f = new Date(h); f.setDate(f.getDate() + 14); setDataInicio(fmtDateKey(h.toISOString())); setDataFim(fmtDateKey(f.toISOString())); } },
            { label: 'Semanal · 7d', action: () => { const h = new Date(); const f = new Date(h); f.setDate(f.getDate() + 6); setDataInicio(fmtDateKey(h.toISOString())); setDataFim(fmtDateKey(f.toISOString())); } },
          ],
        ].map((row, ri) => (
          <div key={ri} style={{ display: 'flex', gap: 8, marginBottom: ri === 0 ? 8 : 14 }}>
            {row.map(chip => {
              const isSelected = selectedChip === chip.label;
              return (
                <button key={chip.label} onClick={() => { chip.action(); haptic('light'); setSelectedChip(chip.label); }} style={{
                  flex: 1, height: 32, borderRadius: 99,
                  border: `1.5px solid ${isSelected ? T.blue : T.blue + '40'}`,
                  background: isSelected ? T.blue : T.blueLight,
                  color: textoCor(isSelected ? '#fff' : T.blue),
                  fontSize: 12, fontWeight: 700,
                  fontFamily: T.font, padding: '0 8px', cursor: 'pointer', whiteSpace: 'nowrap',
                  transition: 'background 0.15s, color 0.15s',
                }}>{chip.label}</button>
              );
            })}
          </div>
        ))}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 12 }}>
          <NativeDatePicker
            label="Início do ciclo"
            value={dataInicio}
            onChange={v => { setDataInicio(v); setSelectedChip(null); if (v >= dataFim) { const d = new Date(v + 'T12:00:00'); d.setDate(d.getDate() + 29); setDataFim(fmtDateKey(d.toISOString())); } }}
          />
          <NativeDatePicker
            label="Fim do ciclo"
            value={dataFim}
            minValue={dataInicio}
            onChange={v => { setDataFim(v); setSelectedChip(null); }}
          />
        </div>
        <div style={{ background: dias < 3 ? T.yellowLight : T.blueLight, borderRadius: 12, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>{dias < 3 ? '⚠️' : '📅'}</span>
          <span style={{ fontSize: 13, color: textoCor(dias < 3 ? '#7A5A00' : T.blue), fontWeight: 600 }}>
            {dias < 3
              ? `Ciclo muito curto (${dias} ${dias === 1 ? 'dia' : 'dias'}). Verifique as datas.`
              : <>{dias} {dias === 1 ? 'dia' : 'dias'} de ciclo · <strong>{fmt(valorDiario)}/dia</strong></>
            }
          </span>
        </div>
      </div>

      {/* Resumo */}
      <div style={{
        background: '#FFFFFF', borderRadius: 20, padding: '16px 18px',
        boxShadow: '0 8px 24px rgba(15,23,42,0.07)', border: '1px solid rgba(15,23,42,0.05)',
        marginBottom: 16,
      }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.textSec, marginBottom: 10 }}>Resumo do seu plano</div>
        {summaryRows.map((row, i, arr) => (
          <div key={row.label} style={{
            borderBottom: i < arr.length - 1 ? `1px solid #F1F5F9` : 'none',
            ...(row.green ? { background: T.greenLight, borderRadius: 12, margin: '6px -6px 0', padding: '0 6px' } : {}),
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: row.green ? '10px 0' : '9px 0' }}>
              <div style={{ width: 32, height: 32, borderRadius: 9, background: row.green ? 'rgba(49,164,108,0.18)' : '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {row.icon}
              </div>
              <span style={{ flex: 1, fontSize: 14, fontWeight: row.green ? 600 : 500, color: textoCor(row.green ? T.green : '#475569') }}>{row.label}</span>
              <span style={{ fontSize: row.green ? 17 : 15, fontWeight: 800, color: textoCor(row.green ? T.green : T.text) }}>{row.value}</span>
            </div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <button
        onClick={() => { if (podeIniciar) { haptic('success'); onIniciar({ valorMensal: totalEfetivo, diasDoMes: dias, dataInicio }); } }}
        style={{
          width: '100%', height: 60, borderRadius: 18, border: 'none',
          background: podeIniciar
            ? 'linear-gradient(135deg, #4284F5 0%, #2563EB 100%)'
            : '#F1F5F9',
          color: podeIniciar ? '#FFFFFF' : '#94A3B8',
          fontSize: 17, fontWeight: 700, fontFamily: T.font,
          boxShadow: podeIniciar ? '0 12px 28px rgba(47,111,237,0.32)' : 'none',
          cursor: podeIniciar ? 'pointer' : 'default',
          letterSpacing: 0.1,
          transition: 'background 0.2s, box-shadow 0.2s',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        }}
      >
        <span>{initialConfig ? 'Salvar alterações' : 'Iniciar ciclo'}</span>
        {podeIniciar && (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M12 5l7 7-7 7"/>
          </svg>
        )}
      </button>
    </div>
  );
}

// ─── SpendingGauge — régua de ritmo do plano ─────────────────────────────────
function SpendingGauge({ stats }) {
  const rhythm = getPlanRhythmStatus(stats);

  function mapClamped(value, inMin, inMax, outMin, outMax) {
    const clamped = Math.max(inMin, Math.min(inMax, value));
    return outMin + (clamped - inMin) / (inMax - inMin) * (outMax - outMin);
  }

  const r = rhythm.ratioRitmo;
  let pos;
  if (rhythm.estado === 'cedo') {
    pos = 37;
  } else if (r <= 0.80) {
    pos = mapClamped(r, 0, 0.80, 5, 25);
  } else if (r <= 1.00) {
    pos = mapClamped(r, 0.80, 1.00, 25, 50);
  } else if (r <= 1.15) {
    pos = mapClamped(r, 1.00, 1.15, 50, 75);
  } else {
    pos = mapClamped(r, 1.15, 2, 75, 95);
  }

  const SEGS = [
    { label: 'Ritmo leve', color: '#31A46C' },
    { label: 'No ritmo',   color: '#2F6FED' },
    { label: 'Atenção',    color: '#E8B63E' },
    { label: 'Ritmo alto', color: '#E35D6A' },
  ];

  const si = rhythm.estado === 'cedo' ? -1
    : r <= 0.80 ? 0
    : r <= 1.00 ? 1
    : r <= 1.15 ? 2
    : 3;

  const markerColor = si >= 0 ? SEGS[si].color : '#94A3B8';

  return (
    <div>
      {/* Label + estado ativo */}
      <div style={{ marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: T.textSec }}>
          Ritmo do ciclo
        </span>
        {si >= 0 && (
          <span style={{ fontSize: 10, fontWeight: 700, color: textoCor(markerColor) }}>{SEGS[si].label}</span>
        )}
      </div>
      {/* Barra + triângulo marcador (triângulo oculto no estado cedo) */}
      <div style={{ position: 'relative', paddingTop: si >= 0 ? 16 : 0 }}>
        {si >= 0 && (
          <div style={{
            position: 'absolute',
            left: `${pos}%`,
            top: 0,
            transform: 'translateX(-50%)',
            width: 0, height: 0,
            borderLeft: '9px solid transparent',
            borderRight: '9px solid transparent',
            borderTop: `13px solid ${markerColor}`,
            filter: `drop-shadow(0 2px 4px ${markerColor}88)`,
            transition: 'left 0.5s cubic-bezier(.2,.8,.3,1), border-top-color 0.3s',
            zIndex: 3, pointerEvents: 'none',
          }} />
        )}
        <div style={{ display: 'flex', height: 20, borderRadius: 999, overflow: 'hidden' }}>
          {SEGS.map((seg, i) => (
            <div key={i} style={{ flex: 1, height: '100%', background: i === si ? seg.color : seg.color + '55' }} />
          ))}
        </div>
      </div>
      {/* Labels de zona */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 5 }}>
        {SEGS.map((seg, i) => (
          <div key={i} style={{ textAlign: 'center' }}>
            <span style={{
              fontSize: 10,
              fontWeight: i === si ? 700 : 400,
              color: textoCor(i === si ? seg.color : T.textTer),
              letterSpacing: 0.1,
            }}>{seg.label}</span>
          </div>
        ))}
      </div>
      {/* Planejado vs Sua média */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: T.textTer }}>Planejado</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: T.textSec }}>{fmt(stats.valorDiarioBase)}/dia</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: T.textTer }}>Sua média</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: textoCor(markerColor) }}>{fmt(stats.mediaGastoPorDia)}/dia</div>
        </div>
      </div>
      {/* Separador + Frase humana */}
      <div style={{ height: 1, background: 'rgba(15,23,42,0.06)', margin: '10px 0 8px' }} />
      <div style={{ fontSize: 11, fontWeight: 500, lineHeight: 1.4, color: textoCor(markerColor) }}>
        {rhythm.frase}
      </div>
    </div>
  );
}

// ─── WeeklyMiniChart — gráfico da semana atual (Seg–Dom) ─────────────────────
function WeeklyMiniChart({ transacoes, valorDiarioBase, onAnalise, showLegend = true }) {
  const BAR_H = 78;
  const [activeBar, setActiveBar] = React.useState(null);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));

  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const label = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    const capitalized = label.charAt(0).toUpperCase() + label.slice(1, 3);
    return {
      key: fmtDateKey(d.toISOString()),
      label: capitalized,
      isToday: d.getTime() === today.getTime(),
      isFuture: d.getTime() > today.getTime(),
    };
  });

  const porDia = {};
  transacoes.filter(t => t && t.tipo === 'gasto').forEach(t => {
    const k = fmtDateKey(t.data);
    porDia[k] = (porDia[k] || 0) + t.valor;
  });

  const values = dias.map(d => porDia[d.key] || 0);
  const maxVal = Math.max(...values, valorDiarioBase, 1);
  const refLineTop = Math.round(BAR_H * (1 - Math.min(valorDiarioBase / maxVal, 1)));

  return (
    <div style={{ marginTop: 20 }}>
      <div style={{
        background: '#FFFFFF', borderRadius: 28, padding: 24,
        boxShadow: '0 8px 24px rgba(15,23,42,0.07)',
        border: '1px solid rgba(15,23,42,0.05)',
        minHeight: 220,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Esta semana</h2>
          {onAnalise && (
            <button onClick={onAnalise} style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0',
              fontSize: 13, fontWeight: 700, color: textoCor(T.blue), fontFamily: T.font,
            }}>Ver análise</button>
          )}
        </div>
        <div style={{ fontSize: 15, fontWeight: 500, color: T.textSec, marginTop: 4 }}>Seu ritmo de gastos nos últimos dias</div>
        {transacoes.filter(t => t && t.tipo === 'gasto').length === 0 ? (
          <div style={{ height: 110, marginTop: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 13, color: T.textTer, fontWeight: 500 }}>Seus gastos da semana aparecem aqui</span>
          </div>
        ) : (
        <div style={{ height: 110, marginTop: 14, position: 'relative', padding: '0 2px' }}>
          <div style={{
            position: 'absolute', left: 0, right: 0, top: refLineTop,
            borderTop: `1px dashed ${T.blue}59`,
            pointerEvents: 'none', zIndex: 1,
          }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: BAR_H, paddingTop: 8 }}>
            {dias.map((d, i) => {
              const val = values[i];
              const isActive = activeBar === i;
              const h = d.isFuture ? 8 : Math.max((val / maxVal) * BAR_H, val > 0 ? 14 : 8);
              const barBg = d.isFuture
                ? 'transparent'
                : val === 0
                ? (d.isToday ? T.blue : '#D1D9E6')
                : val > valorDiarioBase
                ? T.red
                : (d.isToday ? T.blue : T.green);
              return (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, position: 'relative' }}>
                  {isActive && !d.isFuture && (
                    <div style={{
                      position: 'absolute', bottom: h + 10,
                      background: '#1E293B', color: '#fff', fontSize: 10, fontWeight: 700,
                      borderRadius: 7, padding: '4px 8px', whiteSpace: 'nowrap', zIndex: 10,
                    }}>
                      {val === 0 ? 'R$ 0' : fmt(val)}
                    </div>
                  )}
                  <div
                    onClick={() => setActiveBar(isActive ? null : i)}
                    style={{
                      width: 32, height: Math.max(h, 8), minHeight: 8,
                      borderRadius: d.isFuture ? 5 : 10,
                      background: barBg,
                      border: d.isFuture ? `1.5px dashed #CBD5E1` : 'none',
                      boxShadow: d.isToday
                        ? '0 6px 16px rgba(47,111,237,0.32)'
                        : isActive
                        ? '0 0 0 3px rgba(47,111,237,0.35)'
                        : 'none',
                      transition: 'height 0.4s ease',
                      cursor: d.isFuture ? 'default' : 'pointer',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, padding: '0 2px' }}>
            {dias.map((d, i) => (
              <div key={i} style={{ width: 32, textAlign: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: d.isToday ? 800 : 600, color: textoCor(d.isToday ? T.blue : '#94A3B8') }}>
                  {d.label}
                </span>
                {d.isToday && <div style={{ width: 4, height: 4, borderRadius: '50%', background: T.blue, margin: '2px auto 0' }} />}
              </div>
            ))}
          </div>
          {showLegend && (
          <div style={{ display: 'flex', gap: 12, marginTop: 10 }}>
            {[{bg: T.blue, label: 'Hoje'}, {bg: T.green, label: 'Com gasto'}, {bg: '#CBD5E1', label: 'Sem gasto'}, {bg: 'transparent', border: '1.5px dashed #CBD5E1', label: 'Futuro'}].map(x => (
              <div key={x.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: x.bg, border: x.border }} />
                <span style={{ fontSize: 10, color: T.textTer }}>{x.label}</span>
              </div>
            ))}
          </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA — Fechamento de ciclo (visual)
// ═══════════════════════════════════════════════════════════════
function TelaFechamentoCiclo({ state, onNovoMes, onHistorico, onVoltar }) {
  const stats = React.useMemo(() => calcStats(state), [state]);
  const economizado = stats.saldoTotalRestante;
  const positivo = economizado >= 0;
  const { pct, barra } = usoDoCiclo(stats.totalGastos, state.valorMensal);
  const diasNoPlanoPct = Math.round((1 - Math.max(0, -economizado) / Math.max(state.valorMensal, 1)) * 100);

  // Gasto por categoria
  const porCat = {};
  (state.transacoes || []).filter(t => t && t.tipo === 'gasto').forEach(t => {
    porCat[t.categoria || 'outros'] = (porCat[t.categoria || 'outros'] || 0) + t.valor;
  });
  const catsSorted = Object.entries(porCat).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxCat = catsSorted[0]?.[1] || 1;

  return (
    <div style={{ minHeight: '100%', background: 'linear-gradient(160deg, #0A1628 0%, #163B75 55%, #1E4FA0 100%)', display: 'flex', flexDirection: 'column', fontFamily: T.font, position: 'relative' }} className="screen-enter fundo-escuro">
      {/* Botão voltar */}
      {onVoltar && (
        <button onClick={onVoltar} aria-label="Voltar" style={{
          position: 'absolute', top: 20, left: 20, zIndex: 10,
          width: 36, height: 36, borderRadius: 12, border: '1px solid rgba(255,255,255,0.2)',
          background: 'rgba(255,255,255,0.1)', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <IcoBack c="rgba(255,255,255,0.8)" s={18} />
        </button>
      )}
      {/* Topo */}
      <div style={{ padding: '56px 24px 0', textAlign: 'center' }}>
        <h1 style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 20 }}>
          Ciclo encerrado
        </h1>
        <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 16 }}>
          {positivo ? '🏆' : '💪'}
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.6)', marginBottom: 8 }}>
          {positivo ? 'Você ficou dentro do plano!' : 'Você saiu do plano'}
        </div>
        <div style={{ fontSize: 'clamp(32px, 11vw, 48px)', fontWeight: 800, letterSpacing: -2, color: positivo ? '#6EE7B7' : '#FCA5A5', lineHeight: 1, marginBottom: 6 }}>
          {positivo ? '+' : ''}{fmt(economizado)}
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', marginBottom: 32 }}>
          {positivo ? 'economizados neste ciclo' : 'acima do plano neste ciclo'}
        </div>
      </div>

      {/* Cards de stats */}
      <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 16 }}>
        {[
          { label: 'Planejado', value: fmt(state.valorMensal), ico: '📋' },
          { label: 'Gasto total', value: fmt(stats.totalGastos), ico: '💸' },
          { label: 'Dias no ciclo', value: `${state.diasDoMes}d`, ico: '📅' },
        ].map(item => (
          <div key={item.label} style={{ background: 'rgba(255,255,255,0.08)', borderRadius: T.r16, padding: '12px 10px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ fontSize: 18, marginBottom: 4 }}>{item.ico}</div>
            <div style={{ fontSize: 'clamp(12px, 3.5vw, 15px)', fontWeight: 800, color: '#fff', letterSpacing: -0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.value}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.45)', marginTop: 3 }}>{item.label}</div>
          </div>
        ))}
      </div>

      {/* Barra de orçamento */}
      <div style={{ padding: '0 16px', marginBottom: 16 }}>
        <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: T.r16, padding: '16px', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.5)' }}>Uso do ciclo</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: positivo ? '#6EE7B7' : '#FCA5A5' }}>{pct}%</span>
          </div>
          <div style={{ height: 10, background: 'rgba(255,255,255,0.12)', borderRadius: 99, overflow: 'hidden', marginBottom: 8 }}>
            <div style={{ height: '100%', borderRadius: 99, background: positivo ? 'linear-gradient(90deg, #34D399, #6EE7B7)' : 'linear-gradient(90deg, #F87171, #FCA5A5)', width: `${barra * 100}%`, transition: 'width 0.8s cubic-bezier(.2,.8,.3,1)' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>R$ 0</span>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>{fmt(state.valorMensal)}</span>
          </div>
        </div>
      </div>

      {/* Breakdown por categoria */}
      {catsSorted.length > 0 && (
        <div style={{ padding: '0 16px', marginBottom: 24 }}>
          <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: T.r16, padding: '16px', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 12 }}>
              Onde o dinheiro foi
            </div>
            {catsSorted.map(([catId, total]) => {
              const cat = getCat(catId);
              const w = (total / maxCat) * 100;
              return (
                <div key={catId} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 14 }}>{cat.emoji}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.75)' }}>{cat.label}</span>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{fmt(total)}</span>
                  </div>
                  <div style={{ height: 5, background: 'rgba(255,255,255,0.12)', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 99, background: 'rgba(255,255,255,0.5)', width: `${w}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mensagem motivacional */}
      <div style={{ padding: '0 16px', marginBottom: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', lineHeight: 1.6 }}>
          {positivo
            ? `Você terminou o ciclo com saldo positivo. Que tal usar ${fmt(Math.abs(economizado))} como reserva no próximo?`
            : `O ciclo terminou um pouco acima do plano. No próximo, você pode ajustar o valor para um ritmo mais confortável.`}
        </div>
      </div>

      {/* CTAs */}
      <div style={{ padding: '0 16px 40px', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 'auto' }}>
        <button onClick={onNovoMes} style={{
          height: 60, borderRadius: 999, border: 'none', cursor: 'pointer',
          background: positivo ? 'linear-gradient(135deg, #34D399, #059669)' : 'linear-gradient(135deg, #60A5FA, #2563EB)',
          color: '#fff', fontSize: 17, fontWeight: 700, fontFamily: T.font,
          boxShadow: positivo ? '0 8px 24px rgba(52,211,153,0.4)' : '0 8px 24px rgba(96,165,250,0.4)',
          letterSpacing: 0.1,
        }}>
          Iniciar próximo ciclo
        </button>
        <button onClick={onHistorico} style={{
          height: 50, borderRadius: 999, border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer',
          background: 'transparent', color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: 600, fontFamily: T.font,
        }}>
          Ver histórico completo
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CalculationBreakdownSheet — Bottom sheet "Como chegamos aqui"
// ═══════════════════════════════════════════════════════════════
function CalculationBreakdownSheet({ stats, gastosHoje, entradasHoje, onClose }) {
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => setVisible(true), 10); return () => clearTimeout(t); }, []);
  const handleClose = () => { setVisible(false); setTimeout(onClose, 350); };
  useEsc(handleClose);

  const conta     = contaDoDia(stats, gastosHoje, entradasHoje);
  const { total } = conta;
  const { titulo: resultTitle, subtitulo: resultSubtitle, nota } = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);
  const resultPositive = total >= 0;
  const resultValue    = total < 0 ? `−${fmt(Math.abs(total))}` : fmt(total);

  // Valor de uma linha da soma, com o sinal; zero fica sem sinal
  const comSinal = v => v === 0 ? fmt(0) : `${v > 0 ? '+' : '−'} ${fmt(Math.abs(v))}`;

  const IconCircle = ({ bg, border, emoji }) => (
    <div style={{
      width: 36, height: 36, borderRadius: '50%',
      background: bg, border: `1.5px solid ${border}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0, fontSize: 16,
    }}>{emoji}</div>
  );

  const CalcRow = ({ icon, title, subtitle, value, valueColor }) => (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      paddingTop: 14, paddingBottom: 14,
      borderBottom: '1px solid rgba(15,23,42,0.06)',
    }}>
      {icon}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{title}</div>
        {subtitle && <div style={{ fontSize: 12, color: T.textSec, marginTop: 1 }}>{subtitle}</div>}
      </div>
      <div style={{ fontSize: 15, fontWeight: 700, color: textoCor(valueColor || T.text), flexShrink: 0 }}>{value}</div>
    </div>
  );

  const ICONES = {
    folga: conta.linhas.some(l => l.id === 'folga' && l.valor > 0)
      ? <IconCircle bg={T.greenLight} border={T.green} emoji="✨" />
      : <IconCircle bg={T.redLight} border={T.red} emoji="⬆️" />,
    entradas: <IconCircle bg={T.greenLight} border={T.green} emoji="💰" />,
    cota: <IconCircle bg={T.blueLight} border={T.blue} emoji="📅" />,
    gasto: <IconCircle bg={T.redLight} border={T.red} emoji="💸" />,
  };
  const SUBTITULOS = {
    cota: 'Valor planejado para hoje',
    gasto: `lançamentos de hoje, ${new Date().toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'})}`,
  };

  return (
    <div onClick={handleClose} style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: visible ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0)',
      transition: 'background 0.25s',
    }}>
      <div role="dialog" aria-modal="true" aria-label="Como chegamos aqui?" onClick={e => e.stopPropagation()} style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: '#fff', borderRadius: '24px 24px 0 0',
        maxHeight: '90vh', overflowY: 'auto', padding: '0 20px 40px',
        transform: visible ? 'translateY(0)' : 'translateY(100%)',
        transition: 'transform 0.35s cubic-bezier(.2,.8,.3,1)',
        fontFamily: T.font,
      }}>

        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 12, paddingBottom: 8 }}>
          <div style={{ width: 36, height: 4, borderRadius: 99, background: 'rgba(15,23,42,0.12)' }} />
        </div>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Como chegamos aqui?</div>
          <button onClick={handleClose} aria-label="Fechar" style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'rgba(15,23,42,0.06)', border: 'none',
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: T.font, flexShrink: 0,
          }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M1 1l12 12M13 1L1 13" stroke={T.text} strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* RESULTADO — hero no topo, conclusão antes da prova */}
        <div style={{
          borderRadius: 16, padding: '16px',
          background: resultPositive ? T.greenLight : T.redLight,
          border: `1px solid ${resultPositive ? 'rgba(49,164,108,0.2)' : 'rgba(227,93,106,0.2)'}`,
          display: 'flex', alignItems: 'center', gap: 12,
          marginBottom: 14,
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: resultPositive ? T.green : T.red,
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            {resultPositive
              ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2.5 8.5l4 4 7-8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              : <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3v6M8 11.5v1" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/></svg>
            }
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: textoCor(resultPositive ? '#3D8A60' : '#9B4A55') }}>{resultTitle}</div>
            <div style={{ fontSize: 12, color: textoCor(resultPositive ? '#3D8A60' : '#9B4A55'), marginTop: 1, opacity: 0.85, lineHeight: '16px' }}>{resultSubtitle}</div>
          </div>
          <div style={{ fontSize: 17, fontWeight: 800, color: textoCor(resultPositive ? T.green : T.red), flexShrink: 0 }}>{resultValue}</div>
        </div>

        {/* CONTEXTO — sobe para acima das linhas, só quando há nota (ver textosDaConta) */}
        {nota && (
          <div style={{
            borderRadius: 12, padding: '10px 14px', marginBottom: 4,
            background: T.blueLight, border: '1px solid rgba(47,111,237,0.15)',
            display: 'flex', alignItems: 'flex-start', gap: 8,
          }}>
            <span style={{ fontSize: 12, color: textoCor(T.blue), fontWeight: 800, flexShrink: 0, marginTop: 1 }}>i</span>
            <div style={{ fontSize: 12, color: '#3B5EA6', lineHeight: '17px' }}>
              {nota}
            </div>
          </div>
        )}

        {/* LINHAS DE CÁLCULO — prova da conta */}
        <div style={{ marginBottom: 8 }}>

          {conta.linhas.map(({ id, rotulo, valor }) => (
            <CalcRow
              key={id}
              icon={ICONES[id]}
              title={rotulo}
              subtitle={SUBTITULOS[id]}
              value={comSinal(valor)}
              valueColor={id === 'cota' ? T.text : id === 'gasto' || valor < 0 ? T.red : T.green}
            />
          ))}

          {/* Resultado — o mesmo rótulo e valor do bloco do alto */}
          <CalcRow
            icon={<IconCircle bg={resultPositive ? T.greenLight : T.redLight} border={resultPositive ? T.green : T.red} emoji="=" />}
            title={resultTitle}
            value={resultValue}
            valueColor={resultPositive ? T.green : T.red}
          />

        </div>

      </div>
    </div>
  );
}

// ─── UsoDoDiaBar — barra de uso do dia (drena direita → esquerda) ─────────────
function UsoDoDiaBar({ base, accBufferStart, gastosHoje }) {
  const totalCapacity = base + accBufferStart;
  if (totalCapacity === 0) return null;

  const passou       = gastosHoje > totalCapacity;
  const emMargem     = gastosHoje > base && !passou;
  const semGastos    = gastosHoje === 0;
  const excedente    = Math.max(0, gastosHoje - totalCapacity);
  const cotaRestante = Math.max(0, base - gastosHoje);
  const margRestante = Math.max(0, accBufferStart - Math.max(0, gastosHoje - base));

  // buffZonePct: posição do delimitador margem/cota (% da esquerda, fixo)
  const buffZonePct  = (accBufferStart / totalCapacity) * 100;
  // remainingPct: onde termina a parte colorida (borda direita do restante)
  const remainingPct = Math.max(0, (totalCapacity - gastosHoje) / totalCapacity * 100);
  // balloonLeft: clampa para não cortar o pill nas bordas
  const balloonLeft  = Math.min(Math.max(remainingPct, 8), 90);

  const balloonColor = passou ? T.red : emMargem ? T.yellow : T.blue;

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 12, fontWeight: 600, color: T.textTer,
        marginBottom: semGastos ? 8 : 0,
      }}>
        Uso do dia
      </div>
      {semGastos && (
        <div style={{ fontSize: 11, color: T.textTer, marginBottom: 6, fontWeight: 500 }}>
          Sem gastos hoje ainda
        </div>
      )}

      <div style={{ position: 'relative', paddingTop: semGastos ? 0 : 40 }}>

        {/* Balloon estados 1 e 2 */}
        {!semGastos && !passou && (
          <div style={{
            position: 'absolute', left: `${balloonLeft}%`, top: 0,
            transform: 'translateX(-50%)',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            zIndex: 5, pointerEvents: 'none',
          }}>
            <div style={{
              background: balloonColor, color: balloonColor === T.yellow ? '#3D2E00' : '#fff',
              fontSize: 11, fontWeight: 800,
              padding: '4px 12px', borderRadius: 99,
              whiteSpace: 'nowrap',
              boxShadow: `0 3px 8px ${balloonColor}55`,
            }}>
              Gastei {fmt(gastosHoje)}
            </div>
            <div style={{
              width: 0, height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderTop: `8px solid ${balloonColor}`,
            }} />
          </div>
        )}

        {/* Balloon estado 3 — Passou, ancorado na esquerda */}
        {passou && (
          <div style={{
            position: 'absolute', left: 0, top: 0,
            display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
            zIndex: 5, pointerEvents: 'none',
          }}>
            <div style={{
              background: T.red, color: '#fff',
              fontSize: 11, fontWeight: 800,
              padding: '4px 12px', borderRadius: 99,
              whiteSpace: 'nowrap',
              boxShadow: `0 3px 8px ${T.red}55`,
            }}>
              Gastei {fmt(gastosHoje)}
            </div>
            <div style={{
              width: 0, height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderTop: `8px solid ${T.red}`,
              marginLeft: 14,
            }} />
          </div>
        )}

        {/* Barra */}
        <div style={{ position: 'relative', height: 20, borderRadius: 999, overflow: 'hidden' }}>
          {passou ? (
            accBufferStart > 0 ? (
              /* 3-zone: excedente | folga | cota */
              <div style={{ display: 'flex', height: '100%' }}>
                <div style={{ flex: excedente, background: '#DC2626', minWidth: 8 }} />
                <div style={{ width: 2, background: '#fff', flexShrink: 0 }} />
                <div style={{ flex: accBufferStart, background: '#F87171' }} />
                <div style={{ width: 2, background: '#fff', flexShrink: 0 }} />
                <div style={{ flex: base, background: '#FCA5A5' }} />
              </div>
            ) : (
              /* sem reserva: apenas barra vermelha plana */
              <div style={{ position: 'absolute', inset: 0, background: '#F87171' }} />
            )
          ) : (
            <>
              {/* Fundo cinza (zona consumida, cresce da direita) */}
              <div style={{ position: 'absolute', inset: 0, background: '#E2E8F0' }} />
              {/* Margem restante — verde (é folga); amarela só quando está sendo usada hoje */}
              {accBufferStart > 0 && (
                <div style={{
                  position: 'absolute', left: 0, top: 0, bottom: 0,
                  width: `${emMargem ? remainingPct : buffZonePct}%`,
                  background: emMargem ? T.yellow : T.green,
                }} />
              )}
              {/* Cota restante (azul) — após a zona de margem */}
              {!emMargem && cotaRestante > 0 && (
                <div style={{
                  position: 'absolute',
                  left: `${buffZonePct}%`, top: 0, bottom: 0,
                  width: `${(cotaRestante / totalCapacity) * 100}%`,
                  background: T.blue,
                }} />
              )}
            </>
          )}
        </div>

        {/* Delimitador margem/cota (overlay — apenas no estado normal, não passou) */}
        {accBufferStart > 0 && !passou && (
          <div style={{
            position: 'absolute',
            top: semGastos ? 0 : 40,
            left: 0, right: 0, height: 20,
            pointerEvents: 'none', zIndex: 3,
          }}>
            <div style={{
              position: 'absolute',
              left: `${buffZonePct}%`, top: -2, bottom: -2,
              width: 2.5,
              background: passou
                ? 'rgba(255,255,255,0.6)'
                : emMargem
                ? 'rgba(255,255,255,0.4)'
                : 'white',
              transform: 'translateX(-50%)',
              borderRadius: 2,
            }} />
          </div>
        )}

        {/* Ticks */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: passou ? '1fr 1fr 1fr' : '1fr 1fr',
          marginTop: 12,
          gap: 4,
        }}>
          {passou ? (
            accBufferStart > 0 ? (
              /* 3-zone ticks: excedente | folga | cota */
              <>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#DC2626' }}>{fmt(excedente)}</div>
                  <div style={{ fontSize: 10, color: '#DC2626', fontWeight: 600, marginTop: 1 }}>excedente</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: textoCor('#F87171') }}>{fmt(accBufferStart)}</div>
                  <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>folga acumulada</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: textoCor('#EF4444') }}>{fmt(base)}</div>
                  <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>cota do dia</div>
                </div>
              </>
            ) : (
              /* sem reserva: excedente + cota esgotada */
              <>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: textoCor(T.red) }}>{fmt(excedente)}</div>
                  <div style={{ fontSize: 10, color: textoCor(T.red), fontWeight: 600, marginTop: 1 }}>excedente</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: T.textTer }}>{fmt(0)}</div>
                  <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>folga acumulada</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: T.textTer }}>{fmt(0)}</div>
                  <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>restante de hoje</div>
                </div>
              </>
            )
          ) : (
            <>
              {accBufferStart > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: textoCor(emMargem ? T.yellow : T.green) }}>{fmt(margRestante)}</div>
                  <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>folga acumulada</div>
                </div>
              )}
              <div style={{ textAlign: accBufferStart > 0 ? 'right' : 'left' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: textoCor(cotaRestante > 0 ? T.blue : T.textTer) }}>{fmt(cotaRestante)}</div>
                <div style={{ fontSize: 10, color: T.textTer, marginTop: 1 }}>restante de hoje</div>
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 2 — Painel principal  (v4 — hierarquia reestruturada)
// ═══════════════════════════════════════════════════════════════
function LembreteBackup({ onBackup, onAdiar }) {
  return (
    <div className="fade-in" role="status" style={{
      marginTop: 16, borderRadius: 20, padding: '16px 18px',
      background: T.card, border: T.border, boxShadow: '0 4px 16px rgba(15,23,42,0.06)',
    }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: T.blueLight, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>💾</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: T.text }}>Hora de fazer backup</div>
          <div style={{ fontSize: 13, color: T.textSec, lineHeight: 1.45, marginTop: 2 }}>
            Seus lançamentos ficam só neste aparelho. Baixe uma cópia para não perder nada se trocar de celular.
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button onClick={onBackup} style={{
          flex: 1, height: 44, borderRadius: 14, border: 'none', cursor: 'pointer',
          background: T.blue, color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: T.font,
        }}>Baixar backup</button>
        <button onClick={onAdiar} style={{
          height: 44, padding: '0 16px', borderRadius: 14, border: T.border, cursor: 'pointer',
          background: T.card, color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font,
        }}>Agora não</button>
      </div>
    </div>
  );
}

// A importação dos dados do aparelho parou no meio: fica até terminar, porque os valores podem estar errados.
function LembreteDeTrazer({ onTerminar }) {
  return (
    <div className="fade-in" role="status" style={{
      marginTop: 16, borderRadius: 20, padding: '16px 18px',
      background: T.card, border: T.border, boxShadow: '0 4px 16px rgba(15,23,42,0.06)',
    }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, background: T.yellowLight, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>📦</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: T.text }}>Falta trazer parte dos dados</div>
          <div style={{ fontSize: 13, color: T.textSec, lineHeight: 1.45, marginTop: 2 }}>
            Até terminar, os valores podem estar incompletos.
          </div>
        </div>
      </div>
      <button onClick={onTerminar} style={{
        width: '100%', height: 44, marginTop: 12, borderRadius: 14, border: 'none', cursor: 'pointer',
        background: T.blue, color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: T.font,
      }}>Terminar agora</button>
    </div>
  );
}

// Lançamentos que ainda não chegaram ao banco: discreto enquanto espera, um botão quando foi recusado.
function AvisoDeEnvio({ aviso, onReenviar }) {
  const erro = aviso.tipo === 'erro';
  const estilo = {
    width: '100%', marginTop: 16, borderRadius: T.r14, border: 'none', padding: erro ? '14px 16px' : '10px 14px',
    background: erro ? T.redLight : T.bgAlt, color: erro ? T.redText : T.textSec,
    fontSize: 13, fontWeight: 600, lineHeight: 1.4, fontFamily: T.font, textAlign: 'left',
    display: 'flex', alignItems: 'center', gap: 8,
  };
  const conteudo = <><span aria-hidden="true">{erro ? '⚠️' : '☁️'}</span><span>{aviso.texto}</span></>;
  return (
    <div role="status">
      {erro
        ? <button onClick={onReenviar} style={{ ...estilo, minHeight: 48, cursor: 'pointer' }}>{conteudo}</button>
        : <div style={estilo}>{conteudo}</div>}
    </div>
  );
}

function TelaPainel({ state, flashId, flashType, onRegistrarGasto, onAdicionarExtra, onHistorico, onOpenMenu, onAnalise, onEditar, onExcluir, onFechamento, lembrarBackup = false, onBackup, onAdiarBackup, avisoEnvio = null, onReenviar, onTerminarDeTrazer, contaAberta = false, onAbrirConta, onFecharConta }) {
  const stats = React.useMemo(() => calcStats(state), [state]);
  const hoje = new Date();
  const dataHoje = hoje.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const dataHojeDisplay = (dataHoje.charAt(0).toUpperCase() + dataHoje.slice(1)).replace('.,', ',').replace(/\.(\s|$)/, '$1');
  const margemAteHoje = stats.disponivelHoje;
  const ratioMargem = stats.valorDiarioBase > 0 ? margemAteHoje / stats.valorDiarioBase : 0;
  const orcamentoUsadoPct = state.valorMensal > 0 ? (stats.totalGastos / (state.valorMensal + stats.totalEntradas)) * 100 : 0;
  const hojeKey = fmtDateKey(new Date().toISOString());
  const gastosHoje = state.transacoes.filter(t => t && t.tipo === 'gasto' && fmtDateKey(t.data) === hojeKey).reduce((s, t) => s + t.valor, 0);
  const entradasHoje = state.transacoes.filter(t => t && t.tipo === 'extra' && fmtDateKey(t.data) === hojeKey).reduce((s, t) => s + t.valor, 0);
  const isPositive = margemAteHoje >= 0;
  React.useEffect(() => onFecharConta, []); // a conta não fica aberta depois que o painel sai da tela
  const accBufferStart = Math.max(0, margemAteHoje + gastosHoje - stats.valorDiarioBase);

  const cardBg    = T.card;
  const cardBorder = T.border;
  const cardColor  = isPositive ? T.green : T.red;
  const cardSub    = isPositive ? '#3D8A60' : '#9B4A55';
  const statusObj = getStatusDiario(stats, { gastosHoje, ratioMargem });
  const statusLabel = state.transacoes.length === 0 ? 'Hoje' : (statusObj.pill || 'No plano');
  const statusColor = { vermelho: T.red, amarelo: T.yellow, azul: T.blue, verde: T.green, navy: T.blueDark }[statusObj.nivel] || T.blue;

  const pct          = Math.min(orcamentoUsadoPct, 100);
  const restantePct  = Math.max(0, 100 - pct);
  const donutColor   = restantePct > 40 ? T.green : restantePct > 15 ? T.yellow : T.red;
  const flashColor   = flashType === 'gasto' ? T.red : flashType === 'extra' ? T.green : null;
  const rhythm       = getPlanRhythmStatus(stats);

  return (
    <div style={{ background: T.bg, minHeight: '100%', overflowY: 'auto', overflowX: 'hidden', padding: '24px 24px 40px' }}>

      {/* ── Header ───────────────────────────────────────────── */}
      <header style={{ paddingBottom: 20, borderBottom: '1px solid rgba(15,23,42,0.07)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          {/* "Editar ciclo" fica no menu de opções (engrenagem) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="/icons/icon-192.png" width="28" height="28" alt="" style={{ borderRadius: 7, flexShrink: 0 }} />
            <h1 style={{ fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: -0.5 }}>Hoje Dá</h1>
          </div>
          <button onClick={onOpenMenu} aria-label="Abrir opções" style={{
            width: 44, height: 44, borderRadius: 12, cursor: 'pointer',
            background: T.card, border: T.border,
            boxShadow: '0 2px 6px rgba(15,23,42,0.05)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <IcoGear c="#64748B" s={18} />
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <IcoCalHdr />
            <span style={{ fontSize: 13, fontWeight: 500, color: T.textSec }}>{dataHojeDisplay}</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: T.textTer, background: T.bgAlt, borderRadius: 99, padding: '3px 10px' }}>
            Dia {stats.diaAtual} de {state.diasDoMes}
          </span>
        </div>
      </header>

      {onTerminarDeTrazer && <LembreteDeTrazer onTerminar={onTerminarDeTrazer} />}
      {avisoEnvio && <AvisoDeEnvio aviso={avisoEnvio} onReenviar={onReenviar} />}

      {/* ── Banner ciclo expirado ─────────────────────────────── */}
      {stats.cicloEncerrado && (
        <button onClick={onFechamento} style={{
          width: '100%', margin: '16px 0 0', borderRadius: T.r16, padding: '14px 16px',
          background: 'linear-gradient(135deg, #163B75, #2F6FED)',
          border: 'none', cursor: 'pointer', fontFamily: T.font,
          display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
          boxShadow: '0 8px 24px rgba(47,111,237,0.3)',
        }}>
          <span style={{ fontSize: 24, flexShrink: 0 }}>🏆</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Ciclo encerrado!</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>Ver resumo e iniciar o próximo</div>
          </div>
        </button>
      )}

      {/* ── Card principal ───────────────────────────────────── */}
      {(() => {
        const base        = stats.valorDiarioBase;
        const avail       = margemAteHoje; // disponivelHoje = saldo vivo do ciclo
        const isNeg       = avail < 0;
        const noTx           = state.transacoes.length === 0;
        const cotaDiaExcedida = !isNeg && gastosHoje > base;

        // heroColor = statusColor (alinha hero, barra e gauge no mesmo código de cores)
        const heroColor = statusColor;

        // Breakdown do buffer: separar poupança de dias anteriores vs entradas extras
        const gastosAnteriores   = stats.totalGastos - gastosHoje;
        const quotaAcumAnterior  = base * Math.max(0, stats.diaAtual - 1);
        const poupado            = Math.max(0, quotaAcumAnterior - gastosAnteriores);
        const extrasTotal        = stats.totalEntradas;

        return (
        <div style={{
          marginTop: 24, borderRadius: 30, padding: 24,
          background: T.card,
          boxShadow: flashColor
            ? `0 10px 32px rgba(15,23,42,0.09), 0 0 0 3px ${flashColor}55, 0 0 22px ${flashColor}30`
            : '0 10px 32px rgba(15,23,42,0.09)',
          border: T.border,
          transition: 'box-shadow 0.4s cubic-bezier(.2,.8,.3,1)',
        }}>

          {/* Status pill */}
          <div style={{ marginBottom: 14 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              background: `${statusColor}1A`, border: `1px solid ${statusColor}38`,
              borderRadius: 999, paddingLeft: 9, paddingRight: 11, paddingTop: 4, paddingBottom: 4,
            }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontWeight: 800, color: textoCor(statusColor) }}>{statusLabel}</span>
            </span>
          </div>

          {/* Hero: disponível hoje */}
          <div style={{ marginBottom: 8 }} aria-live="polite" aria-atomic="true">
            <div style={{ fontSize: 14, fontWeight: 600, color: T.textSec, marginBottom: 2 }}>
              {isNeg ? 'Saiu do plano' : 'Disponível hoje'}
            </div>
            <div key={flashId} className={flashType ? 'num-pop' : undefined}
              style={{ fontSize: 48, fontWeight: 800, color: textoCor(noTx ? '#0F172A' : heroColor), lineHeight: '54px', letterSpacing: -1.5, transition: 'color 0.3s' }}>
              {isNeg ? `−${fmt(Math.abs(avail))}` : fmt(avail)}
            </div>

            {/* Microcopy contextual */}
            <div style={{ fontSize: 13, fontWeight: 500, color: textoCor(statusColor === T.blue ? T.textSec : statusColor), marginTop: 4 }}>
              {noTx ? '✏️ Registre seu primeiro gasto para acompanhar o dia.' : statusObj.frase}
            </div>

          </div>

          <div style={{ height: 1, background: 'rgba(15,23,42,0.07)', margin: '0 0 14px' }} />

          <UsoDoDiaBar
            base={base}
            accBufferStart={accBufferStart}
            gastosHoje={gastosHoje}
          />

          {/* Meta de recuperação — só quando em déficit e ainda há dias restantes */}
          {stats.disponivelHoje < 0 && stats.metaRecuperacaoDiaria !== null && (
            <div style={{ marginTop: 10, padding: '10px 14px', borderRadius: 12, background: T.blueLight, border: `1px solid ${T.blue}25`, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 14, flexShrink: 0 }}>🎯</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#3B5EA6', lineHeight: 1.4 }}>
                {stats.metaRecuperacaoDiaria > 0
                  ? `Para equilibrar, tente gastar até ${fmt(stats.metaRecuperacaoDiaria)} por dia pelos próximos ${stats.diasRestantes} dias.`
                  : 'O déficit atual não se recupera até o fim do ciclo. Considere ajustar o plano.'}
              </span>
            </div>
          )}

          {/* Como chegamos aqui — link discreto à direita */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
            <button onClick={onAbrirConta} aria-label="Ver como o valor foi calculado" style={{
              background: 'none', border: 'none', borderRadius: 8,
              padding: '4px 8px', cursor: 'pointer', fontSize: 12, fontWeight: 600,
              color: textoCor(T.blue), fontFamily: T.font, opacity: 0.7,
            }}>
              Como chegamos aqui?
            </button>
          </div>
        </div>
        );
      })()}

      {/* ── Botões de ação ───────────────────────────────────── */}
      {stats.cicloEncerrado ? (
        <button onClick={onFechamento} style={{
          marginTop: 16, width: '100%', height: 68, borderRadius: 999, border: 'none', cursor: 'pointer',
          background: 'linear-gradient(135deg, #163B75, #2F6FED)',
          color: '#fff', fontSize: 16, fontWeight: 800, fontFamily: T.font,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          boxShadow: '0 8px 24px rgba(47,111,237,0.3)',
        }}>
          <span style={{ fontSize: 20 }}>🏆</span>
          Iniciar próximo ciclo
        </button>
      ) : (
        <div style={{ marginTop: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
          {/* Gastei! — ação primária */}
          <button onClick={onRegistrarGasto} aria-label="Registrar gasto" style={{
            flex: 1, height: 68, borderRadius: 999, border: 'none', cursor: 'pointer',
            background: T.blueDark,
            color: '#fff', fontSize: 18, fontWeight: 800, fontFamily: T.font,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(15,23,42,0.28)',
            letterSpacing: -0.3,
          }}>
            Gastei!
          </button>
          {/* Recebi — ação secundária */}
          <button onClick={onAdicionarExtra} aria-label="Registrar entrada de dinheiro" style={{
            width: 120, height: 68, borderRadius: 999, cursor: 'pointer',
            background: T.greenLight,
            border: `2px solid ${T.green}`,
            color: textoCor(T.green), fontSize: 14, fontWeight: 700, fontFamily: T.font,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            flexShrink: 0,
          }}>
            <IcoPlus c={T.green} s={16} />
            Recebi
          </button>
        </div>
      )}

      {/* ── Lembrete de backup (a cada 7 dias) ───────────────── */}
      {lembrarBackup && <LembreteBackup onBackup={onBackup} onAdiar={onAdiarBackup} />}

      {/* ── Esta semana ──────────────────────────────────────── */}
      <WeeklyMiniChart transacoes={state.transacoes} valorDiarioBase={stats.valorDiarioBase} onAnalise={onAnalise} showLegend={false} />

      {/* ── Resumo do ciclo: ritmo + como deve fechar + quanto já foi gasto ──
            (a régua detalhada do ritmo fica na Análise) */}
      {(() => {
        const temProjecao = stats.diaAtual >= 3 && stats.totalGastos > 0;
        const sobra = stats.projecaoDiff >= 0;
        const totalCiclo = state.valorMensal + stats.totalEntradas;
        return (
          <div style={{
            marginTop: 12, background: T.card, borderRadius: 24, padding: 20,
            boxShadow: '0 4px 16px rgba(15,23,42,0.06)', border: T.border,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Resumo do ciclo</h2>
              {rhythm.estado !== 'cedo' && (
                <span style={{
                  fontSize: 12, fontWeight: 700, color: textoCor(rhythm.cor),
                  background: `${rhythm.cor}1A`, border: `1px solid ${rhythm.cor}38`,
                  borderRadius: 99, padding: '3px 10px', whiteSpace: 'nowrap',
                }}>{rhythm.titulo}</span>
              )}
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: temProjecao ? textoCor(sobra ? T.green : T.red) : T.textSec }}>
              {temProjecao
                ? (sobra
                    ? `No ritmo atual, deve sobrar ${fmt(stats.projecaoDiff)} no fim do ciclo.`
                    : `No ritmo atual, o ciclo pode sair do plano em ${fmt(Math.abs(stats.projecaoDiff))}.`)
                : 'Com mais alguns dias de registros, o app mostra como o ciclo deve fechar.'}
            </div>
            <div role="img" aria-label={`${Math.round(pct)}% do ciclo já foi gasto`}
              style={{ height: 8, background: T.bgAlt, borderRadius: 99, overflow: 'hidden', marginTop: 14 }}>
              <div style={{ width: `${pct}%`, height: '100%', background: donutColor, borderRadius: 99, transition: 'width 0.5s ease' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 8, fontSize: 13, color: T.textSec }}>
              <span><strong style={{ color: T.text, fontWeight: 700 }}>{fmt(stats.totalGastos)}</strong> de {fmt(totalCiclo)}</span>
              <span>{stats.diasRestantes} {stats.diasRestantes === 1 ? 'dia restante' : 'dias restantes'}</span>
            </div>
          </div>
        );
      })()}

      {/* ── Estado vazio ─────────────────────────────────────── */}
      {state.transacoes.length === 0 && (
        <div style={{
          marginTop: 20, textAlign: 'center', padding: '28px 20px',
          background: T.card, borderRadius: 24,
          border: T.border, boxShadow: '0 4px 16px rgba(15,23,42,0.05)',
        }}>
          <div style={{ fontSize: 48, marginBottom: 10 }}>👋</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: T.text, marginBottom: 6 }}>Sem movimentos ainda</div>
          <div style={{ fontSize: 13, color: T.textSec, lineHeight: 1.6 }}>
            Toque em <strong>Gastei!</strong> ou <strong>Recebi</strong> para<br />registrar o primeiro movimento do dia.
          </div>
        </div>
      )}

      {/* ── Últimas movimentações ────────────────────────────── */}
      {state.transacoes.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div style={{ background: '#FFFFFF', borderRadius: 28, overflow: 'hidden', boxShadow: '0 8px 24px rgba(15,23,42,0.07)', border: '1px solid rgba(15,23,42,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 24px 16px' }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Últimos movimentos</h2>
              <button onClick={onHistorico} style={{
                background: 'none', border: 'none', cursor: 'pointer',
                fontSize: 15, color: textoCor(T.blue), fontWeight: 700, fontFamily: T.font,
              }}>
                Ver tudo
              </button>
            </div>
            <div style={{ paddingBottom: 8 }}>
              {[...state.transacoes].sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 3).map((t, i) => {
                const isGasto = t.tipo === 'gasto';
                const cat = isGasto ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
                const isToday = fmtDateKey(t.data) === fmtDateKey(new Date().toISOString());
                const dateLabel = isToday ? (temHoraReal(t.data) ? `Hoje, ${fmtTime(t.data)}` : 'Hoje') : fmtDate(t.data);
                return (
                  <div key={t.id}>
                    {i > 0 && <div style={{ height: 1, background: 'rgba(60,60,67,0.06)', marginLeft: 80 }} />}
                    {/* div com role de botão: um <button> não pode conter o botão de excluir */}
                    <div role="button" tabIndex={0} aria-label={`Editar ${t.descricao || (cat ? cat.label : 'lançamento')}`}
                      onClick={() => onEditar && onEditar(t)} onKeyDown={aoTeclar(() => onEditar && onEditar(t))} style={{
                      display: 'flex', alignItems: 'center', gap: 14, padding: '14px 24px',
                      width: '100%', background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.font,
                      textAlign: 'left',
                    }}>
                      <div style={{
                        width: 46, height: 46, borderRadius: 14, flexShrink: 0,
                        background: isGasto ? '#FFF0F1' : '#ECFDF5',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
                      }}>{cat ? cat.emoji : '💚'}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {t.descricao || (cat ? cat.label : 'Recebimento')}
                        </div>
                        <div style={{ fontSize: 13, color: T.textTer, marginTop: 2 }}>
                          {cat ? cat.label : 'Entrada'} · {dateLabel}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: 15, fontWeight: 700, color: textoCor(isGasto ? T.red : T.green) }}>
                            {isGasto ? '−' : '+'}{fmt(t.valor)}
                          </span>
                        </div>
                        {onExcluir && (
                          <button
                            aria-label="Excluir lançamento"
                            onClick={e => { e.stopPropagation(); haptic('light'); onExcluir(t.id); }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', minWidth: 44, minHeight: 44, marginRight: -10, display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.textTer, borderRadius: 12 }}
                          >
                            <IcoTrash c={T.textTer} s={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {contaAberta && (
        <CalculationBreakdownSheet
          stats={stats}
          gastosHoje={gastosHoje}
          entradasHoje={entradasHoje}
          onClose={onFecharConta}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 3/4 — Registrar gasto / Adicionar extra (+ Editar)
// ═══════════════════════════════════════════════════════════════
function TelaEntrada({ tipo, onSalvar, onVoltar, voltarRef, initialData = null, minDate = null }) {
  const tipoValido = (tipo === 'gasto' || tipo === 'extra') ? tipo : 'gasto';
  const isGasto = tipoValido === 'gasto';
  const isEdit  = !!initialData;
  const [valor, setValor]       = React.useState(initialData ? initialData.valor : 0);
  const [desc, setDesc]         = React.useState(initialData ? (initialData.descricao || '') : '');
  const [categoria, setCategoria] = React.useState(
    isGasto ? (initialData?.categoria || localStorage.getItem(SK_LAST_CAT) || 'alimentacao') : 'outros'
  );
  const [incomeCategoria, setIncomeCategoria] = React.useState(
    !isGasto ? (initialData?.categoria || localStorage.getItem(SK_LAST_INCOME_CAT) || 'salario') : 'salario'
  );
  const [saved, setSaved]       = React.useState(false);
  const [confirmSaida, setConfirmSaida] = React.useState(false);

  const todayStr = fmtDateKey(new Date().toISOString());
  const [dataLancamento, setDataLancamento] = React.useState(
    initialData?.data ? fmtDateKey(initialData.data) : todayStr
  );

  const atual = { valor, descricao: desc, categoria: isGasto ? categoria : incomeCategoria, data: dataLancamento };
  const inicial = React.useRef(atual); // o formulário como abriu

  function handleBack() {
    const destino = saidaDoFormulario({ editando: isEdit, inicial: inicial.current, atual, perguntando: confirmSaida, salvo: saved });
    if (destino === 'perguntar') setConfirmSaida(true);
    else if (destino === 'sair') onVoltar();
  }
  // O voltar do navegador (no App) usa sempre o handleBack da última renderização.
  React.useLayoutEffect(() => {
    voltarRef.current = handleBack;
    return () => { voltarRef.current = null; };
  });

  // Um segundo "voltar" sem tocar na página sai do app (o Chrome não deixa segurar): o navegador confirma antes.
  const porSalvar = confirmSaida || saidaDoFormulario({ editando: isEdit, inicial: inicial.current, atual, salvo: saved }) === 'perguntar';
  React.useEffect(() => {
    if (!porSalvar) return;
    const segurar = e => { e.preventDefault(); e.returnValue = true; }; // returnValue: navegadores mais antigos
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [porSalvar]);

  const isRetroativo = dataLancamento !== todayStr;
  const cor  = isGasto ? T.red   : T.green;
  const bgCor = isGasto ? T.redLight : T.greenLight;

  function salvar() {
    if (saved || !valor || valor <= 0) return;
    setConfirmSaida(false);
    haptic('success');
    if (isGasto) localStorage.setItem(SK_LAST_CAT, categoria);
    else localStorage.setItem(SK_LAST_INCOME_CAT, incomeCategoria);
    // Edição recusada (sem internet): o formulário fica como está.
    if (onSalvar({ valor, descricao: desc.trim(), categoria: isGasto ? categoria : incomeCategoria, dataLancamento }) === false) return;
    setSaved(true);
    setTimeout(() => { setSaved(false); onVoltar(tipoValido); }, 700);
  }

  const selectedCat = getCat(categoria);
  const selectedIncomeCat = getIncomeCat(incomeCategoria);

  return (
    <div style={{ background: T.bg, minHeight: '100%', display: 'flex', flexDirection: 'column' }} className="screen-enter">
      <ScreenHeader
        title={isEdit ? 'Editar lançamento' : (isGasto ? 'Quanto você gastou? 💸' : 'Quanto entrou? 💰')}
        onBack={handleBack}
        abaixo={confirmSaida && (
          <div role="alert" className="fade-in" style={{
            background: T.yellowLight, padding: '12px 16px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            borderBottom: `1px solid ${T.yellow}44`,
          }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#7A5A00', flex: 1 }}>
              {isEdit ? 'Descartar as alterações?' : 'Sair sem salvar?'}
            </span>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button type="button" onClick={() => setConfirmSaida(false)} style={{
                height: 32, padding: '0 12px', borderRadius: 99, border: `1.5px solid ${T.blue}`,
                background: T.blueLight, color: textoCor(T.blue), fontSize: 12, fontWeight: 700,
                fontFamily: T.font, cursor: 'pointer',
              }}>Continuar</button>
              <button type="button" onClick={() => onVoltar()} style={{
                height: 32, padding: '0 12px', borderRadius: 99, border: 'none',
                background: T.red, color: '#fff', fontSize: 12, fontWeight: 700,
                fontFamily: T.font, cursor: 'pointer',
              }}>Descartar</button>
            </div>
          </div>
        )}
      />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>

        {/* Badge tipo */}
        <div style={{ textAlign: 'center', padding: '12px 0 4px' }}>
          <span style={{ background: bgCor, color: textoCor(cor), fontSize: 13, fontWeight: 700, padding: '6px 18px', borderRadius: 100 }}>
            {isGasto ? `${selectedCat.emoji} ${selectedCat.label}` : `${selectedIncomeCat.emoji} ${selectedIncomeCat.label}`}
          </span>
          {!isGasto && !isEdit && (
            <div style={{ fontSize: 11, color: T.textTer, marginTop: 6, fontWeight: 500 }}>
              Entrada extra durante o ciclo — amplia seu saldo disponível
            </div>
          )}
        </div>

        {/* Teclado */}
        <MoneyInput value={valor} onChange={setValor} onConfirmar={salvar} onVoltar={handleBack} />

        {/* Categorias de renda — só entradas */}
        {!isGasto && (
          <div style={{ padding: '8px 16px 0' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 7 }}>
              {INCOME_CATS.map(c => {
                const sel = incomeCategoria === c.id;
                return (
                  <button key={c.id} aria-pressed={sel} onClick={() => { setIncomeCategoria(c.id); haptic('light'); }} style={{
                    height: 56, borderRadius: T.r14, border: `1.5px solid ${sel ? c.cor : 'rgba(15,23,42,0.06)'}`,
                    background: sel ? comAlfa(c.cor, '15') : T.card,
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
                    cursor: 'pointer', transition: 'all 0.15s',
                    boxShadow: sel ? `0 4px 12px ${comAlfa(c.cor, '28')}` : 'none',
                  }}>
                    <span style={{ fontSize: 19 }}>{c.emoji}</span>
                    <span style={{ fontSize: 10, fontWeight: sel ? 700 : 500, color: textoCor(sel ? c.cor : T.textTer), fontFamily: T.font, lineHeight: 1 }}>
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Categorias — só gastos */}
        {isGasto && (
          <div style={{ padding: '8px 16px 0' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
              {CATS.map(c => {
                const sel = categoria === c.id;
                return (
                  <button key={c.id} aria-pressed={sel} onClick={() => { setCategoria(c.id); haptic('light'); }} style={{
                    height: 56, borderRadius: T.r14, border: `1.5px solid ${sel ? c.cor : 'rgba(15,23,42,0.06)'}`,
                    background: sel ? comAlfa(c.cor, '15') : T.card,
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
                    cursor: 'pointer', transition: 'all 0.15s',
                    boxShadow: sel ? `0 4px 12px ${comAlfa(c.cor, '28')}` : 'none',
                  }}>
                    <span style={{ fontSize: 19 }}>{c.emoji}</span>
                    <span style={{ fontSize: 10, fontWeight: sel ? 700 : 500, color: textoCor(sel ? c.cor : T.textTer), fontFamily: T.font, lineHeight: 1.2, textAlign: 'center', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Descrição */}
        <div style={{ padding: '10px 16px 0' }}>
          <div style={{ background: T.card, borderRadius: T.r14, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 10, border: '1px solid rgba(15,23,42,0.06)' }}>
            <span style={{ fontSize: 16, flexShrink: 0 }}>{isGasto ? '📝' : '💬'}</span>
            <input
              value={desc}
              onChange={e => setDesc(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); salvar(); } }}
              placeholder={isGasto ? 'O que foi? (opcional)' : 'De onde veio? (opcional)'}
              maxLength={40}
              enterKeyHint="done"
              aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}
              style={{
                flex: 1, background: 'none', border: 'none',
                fontSize: 14, color: T.text, fontFamily: T.font, fontWeight: 500, padding: '15px 0',
              }}
            />
          </div>
        </div>

        {/* Data do lançamento */}
        <div style={{ padding: '8px 16px 0' }}>
          <NativeDatePicker
            label="Data do lançamento"
            value={dataLancamento}
            onChange={setDataLancamento}
            minValue={minDate || undefined}
            maxValue={todayStr}
          />
          {isRetroativo && (
            <div style={{ textAlign: 'center', marginTop: 6 }}>
              <span style={{ fontSize: 11, color: textoCor(T.blue), fontWeight: 700, background: T.blueLight, padding: '3px 8px', borderRadius: 8 }}>
                Retroativo
              </span>
            </div>
          )}
        </div>

        <div style={{ flex: 1 }} />

        {/* Botão confirmar */}
        <div style={{ padding: '16px' }}>
          <button onClick={salvar} disabled={saved || !valor || valor <= 0} style={{
            width: '100%', height: 60, borderRadius: 18, border: 'none',
            cursor: valor > 0 ? 'pointer' : 'default',
            background: saved ? T.green : ((!valor || valor <= 0) ? '#F1F5F9' : cor),
            color: (!valor || valor <= 0) ? '#94A3B8' : '#fff',
            fontSize: 17, fontWeight: 800, fontFamily: T.font,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            boxShadow: (valor > 0 && !saved) ? `0 8px 20px ${cor}44` : 'none',
            transition: 'all 0.22s',
            opacity: (!valor || valor <= 0) ? 0.6 : 1,
          }}>
            {saved ? <><IcoCheck /> Pronto, anotado ✅</> : (isEdit ? 'Salvar alteração' : 'Confirmar')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 5 — Histórico
// ═══════════════════════════════════════════════════════════════
function TelaHistorico({ transacoes, ciclosAnteriores = [], onExcluir, onEditar, onVoltar }) {
  const [expandido, setExpandido] = React.useState(null);
  const [busca, setBusca] = React.useState('');
  const [confirmandoId, setConfirmandoId] = React.useState(null);
  const [filtroTipo, setFiltroTipo] = React.useState('todos');

  const query = busca.trim().toLowerCase();
  const transacoesFiltradas = (() => {
    let res = filtroTipo === 'gastos'   ? transacoes.filter(t => t.tipo === 'gasto')
            : filtroTipo === 'entradas' ? transacoes.filter(t => t.tipo === 'extra')
            : transacoes;
    if (!query) return res;
    return res.filter(t => {
      const cat = t.tipo === 'gasto' ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
      const desc = (t.descricao || '').toLowerCase();
      const catLabel = (cat?.label || '').toLowerCase();
      return desc.includes(query) || catLabel.includes(query);
    });
  })();

  const grupos = {};
  transacoesFiltradas.forEach(t => {
    const d = fmtDateKey(t.data);
    if (!grupos[d]) grupos[d] = [];
    grupos[d].push(t);
  });
  Object.values(grupos).forEach(items => items.sort((a, b) => b.data.localeCompare(a.data)));

  const totalGastos = transacoes.filter(t => t.tipo === 'gasto').reduce((s, t) => s + t.valor, 0);
  const totalEntradas = transacoes.filter(t => t.tipo === 'extra').reduce((s, t) => s + t.valor, 0);

  return (
    <div style={{ background: T.bg, minHeight: '100%', paddingBottom: 28 }} className="screen-enter">
      <ScreenHeader title="Movimentos" onBack={onVoltar} />

      {/* Totais */}
      {transacoes.length > 0 && (
        <div style={{ display: 'flex', gap: 10, padding: '14px 16px 0' }}>
          <div style={{ flex: 1, background: T.redLight, borderRadius: T.r14, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, color: textoCor(T.red), fontWeight: 600, marginBottom: 3 }}>Gasto total</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: textoCor(T.red) }}>{fmt(totalGastos)}</div>
          </div>
          <div style={{ flex: 1, background: T.greenLight, borderRadius: T.r14, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, color: textoCor(T.green), fontWeight: 600, marginBottom: 3 }}>Entradas</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: textoCor(T.green) }}>{fmt(totalEntradas)}</div>
          </div>
        </div>
      )}

      {/* Filtros por tipo */}
      {transacoes.length > 0 && (
        <div style={{ display: 'flex', gap: 8, padding: '10px 16px 0' }}>
          {[
            { id: 'todos',    label: 'Todos'    },
            { id: 'gastos',   label: 'Gastos'   },
            { id: 'entradas', label: 'Entradas' },
          ].map(f => (
            <button key={f.id} onClick={() => { setFiltroTipo(f.id); setExpandido(null); }} style={{
              height: 30, paddingLeft: 14, paddingRight: 14, borderRadius: 99, cursor: 'pointer',
              border: filtroTipo === f.id ? 'none' : `1px solid rgba(15,23,42,0.1)`,
              background: filtroTipo === f.id ? T.blue : T.bg,
              color: filtroTipo === f.id ? '#fff' : T.textSec,
              fontSize: 13, fontWeight: 700, fontFamily: T.font,
            }}>{f.label}</button>
          ))}
        </div>
      )}

      {/* Campo de busca */}
      {transacoes.length > 0 && (
        <div style={{ padding: '12px 16px 0' }}>
          <div style={{
            background: T.card, borderRadius: T.r14, padding: '0 14px',
            display: 'flex', alignItems: 'center', gap: 10,
            border: `1px solid ${busca ? T.blue : 'rgba(15,23,42,0.07)'}`,
            transition: 'border-color 0.15s',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="7" stroke={busca ? T.blue : T.textTer} strokeWidth="2"/>
              <path d="M16.5 16.5l4 4" stroke={busca ? T.blue : T.textTer} strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <input
              value={busca}
              onChange={e => { setBusca(e.target.value); setExpandido(null); }}
              placeholder="Buscar por descrição ou categoria..."
              aria-label="Buscar lançamentos"
              style={{
                flex: 1, background: 'none', border: 'none',
                fontSize: 14, color: T.text, fontFamily: T.font, fontWeight: 500, padding: '13px 0',
              }}
            />
            {busca && (
              <button onClick={() => setBusca('')} aria-label="Limpar busca" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" fill={T.sep}/>
                  <path d="M9 9l6 6M15 9l-6 6" stroke={T.textTer} strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {transacoes.length === 0 && (
        <div style={{ textAlign: 'center', padding: '72px 24px 32px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📭</div>
          <div style={{ fontSize: 17, fontWeight: 800, color: T.text, marginBottom: 6 }}>Nenhum movimento ainda</div>
          <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5 }}>Use os botões na tela principal<br/>para registrar gastos ou entradas.</div>
        </div>
      )}

      {transacoes.length > 0 && transacoesFiltradas.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 24px 32px' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🔍</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: T.text, marginBottom: 4 }}>Nada encontrado</div>
          <div style={{ fontSize: 13, color: T.textSec }}>Tente outra descrição ou categoria.</div>
        </div>
      )}

      {Object.entries(grupos).sort(([a], [b]) => b.localeCompare(a)).map(([key, items]) => (
        <div key={key} style={{ padding: '14px 16px 0' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: T.textTer, marginBottom: 8 }}>{fmtDateLabel(items[0].data)}</div>
          <Card>
            {items.map((t, i) => {
              const isGasto = t.tipo === 'gasto';
              const cat = isGasto ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
              const aberto = expandido === t.id;
              return (
                <div key={t.id}>
                  {i > 0 && <Divider left={66} />}
                  <div
                    role="button" tabIndex={0} aria-expanded={aberto}
                    onClick={() => { haptic('light'); setExpandido(p => p === t.id ? null : t.id); setConfirmandoId(null); }}
                    onKeyDown={aoTeclar(() => { setExpandido(p => p === t.id ? null : t.id); setConfirmandoId(null); })}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
                      cursor: 'pointer', background: aberto ? T.bg : 'transparent',
                      transition: 'background 0.15s',
                    }}
                  >
                    <div style={{
                      width: 44, height: 44, borderRadius: 13, flexShrink: 0,
                      background: isGasto ? T.redLight : T.greenLight,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
                    }}>{cat ? cat.emoji : '💚'}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.descricao || (cat ? cat.label : 'Recebimento')}
                      </div>
                      <div style={{ fontSize: 12, color: T.textTer, marginTop: 2 }}>
                        {cat ? cat.label : 'Entrada'}{temHoraReal(t.data) ? ` · ${fmtTime(t.data)}` : ''}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: textoCor(isGasto ? T.red : T.green) }}>
                        {isGasto ? '−' : '+'}{fmt(t.valor)}
                      </div>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ marginTop: 4, transform: aberto ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s ease' }}>
                        <path d="M9 6l6 6-6 6" stroke={aberto ? T.blue : T.textTer} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>
                  </div>
                  {aberto && (
                    <div className="fade-in" style={{ display: 'flex', gap: 8, padding: '0 16px 14px' }}>
                      {confirmandoId !== t.id ? (
                        <>
                          <button onClick={() => { haptic('light'); onEditar(t); }} style={{
                            flex: 1, height: 40, borderRadius: T.r12,
                            border: `1.5px solid rgba(47,111,237,0.2)`, background: T.blueLight, color: textoCor(T.blue),
                            fontSize: 13, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                          }}>
                            <IcoEdit /> Editar
                          </button>
                          <button onClick={() => { haptic('light'); setConfirmandoId(t.id); }} style={{
                            flex: 1, height: 40, borderRadius: T.r12,
                            border: `1.5px solid rgba(216,36,50,0.2)`, background: T.redLight, color: textoCor(T.red),
                            fontSize: 13, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                          }}>
                            <IcoTrash /> Excluir
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => { haptic('light'); setConfirmandoId(null); }} style={{
                            flex: 1, height: 40, borderRadius: T.r12,
                            border: `1.5px solid rgba(15,23,42,0.08)`, background: T.bg, color: T.textSec,
                            fontSize: 13, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
                          }}>
                            Cancelar
                          </button>
                          <button onClick={() => { haptic('error'); onExcluir(t.id); setExpandido(null); setConfirmandoId(null); }} style={{
                            flex: 1, height: 40, borderRadius: T.r12,
                            border: 'none', background: T.red, color: '#fff',
                            fontSize: 13, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                            boxShadow: '0 4px 12px rgba(227,93,106,0.35)',
                          }}>
                            <IcoTrash c="#fff" /> Confirmar exclusão
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        </div>
      ))}
      {/* Ciclos anteriores arquivados */}
      {ciclosAnteriores.length > 0 && (
        <div style={{ padding: '24px 16px 0' }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.textTer, marginBottom: 10 }}>
            Ciclos anteriores
          </div>
          {[...ciclosAnteriores].reverse().map((c, i) => {
            const inicio = c.dataInicio ? new Date(c.dataInicio).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '?';
            const fim    = c.dataFim    ? new Date(c.dataFim).toLocaleDateString('pt-BR',    { day: '2-digit', month: 'short', year: 'numeric' }) : '?';
            const positivo = (c.saldoFinal || 0) >= 0;
            return (
              <div key={i} style={{
                background: T.card, borderRadius: T.r14, padding: '14px 16px', marginBottom: 10,
                border: T.border, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 2 }}>
                    {inicio} – {fim}
                  </div>
                  <div style={{ fontSize: 11, color: T.textTer }}>
                    {(c.transacoes || []).filter(t => t.tipo === 'gasto').length} gastos · {fmt(c.valorMensal / Math.max(1, c.diasDoMes))}/dia
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: textoCor(positivo ? T.green : T.red) }}>
                    {positivo ? '+' : ''}{fmt(c.saldoFinal || 0)}
                  </div>
                  <div style={{ fontSize: 11, color: T.textTer }}>saldo final</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ height: 28 }} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 6 — Análise (gráfico de evolução + calendário 7 dias)
// ═══════════════════════════════════════════════════════════════
function TelaAnalise({ state, onVoltar }) {
  const stats = React.useMemo(() => calcStats(state), [state]);
  const [catExpandida, setCatExpandida] = React.useState(null);
  const hoje = new Date();
  const inicioDate = new Date(state.dataInicio);

  // ── Gráfico de evolução: saldo acumulado por dia (O(n) otimizado) ────────────
  const diasDecorridos = stats.diaAtual;
  const inicioMidnight = new Date(inicioDate);
  inicioMidnight.setHours(0, 0, 0, 0);
  const gastosPorDia = new Array(diasDecorridos).fill(0);
  const extrasPorDia = new Array(diasDecorridos).fill(0);
  state.transacoes.forEach(t => {
    const td = new Date(t.data);
    td.setHours(0, 0, 0, 0);
    const idx = Math.round((td - inicioMidnight) / 86400000);
    if (idx >= 0 && idx < diasDecorridos) {
      if (t.tipo === 'gasto') gastosPorDia[idx] += t.valor;
      else extrasPorDia[idx] += t.valor;
    }
  });
  const maxGasto = Math.max(...gastosPorDia, stats.valorDiarioBase * 1.5, 1);
  const fmtY = v => v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '')}k` : `${Math.round(v)}`;

  // ── Próximos dias: margem prevista daqui a até 7 dias (limitado ao fim do ciclo) ──
  const poucosDados = stats.diaAtual < 3 || stats.totalGastos === 0;
  const diasParaProjetar = Math.min(7, Math.max(0, stats.diasRestantes));
  const margemPrevista = projecaoMargem(stats, diasParaProjetar);
  // "amanhã", "no sábado (14/11)", "na próxima quinta-feira (19/11)"
  const diaPrevisto = (() => {
    if (diasParaProjetar === 1) return 'amanhã';
    const d = new Date(hoje);
    d.setDate(hoje.getDate() + diasParaProjetar);
    const semana = d.toLocaleDateString('pt-BR', { weekday: 'long' });
    const masculino = semana === 'sábado' || semana === 'domingo';
    const artigo = diasParaProjetar === 7 ? (masculino ? 'no próximo' : 'na próxima') : (masculino ? 'no' : 'na');
    return `${artigo} ${semana} (${fmtDate(d)})`;
  })();

  const projecaoDiff = stats.projecaoDiff;
  const projecaoPos = projecaoDiff >= 0;
  const highlightColor = projecaoPos ? T.blue : T.red;

  return (
    <div style={{ background: T.bg, minHeight: '100%', paddingBottom: 28 }} className="screen-enter">
      <ScreenHeader title="Análise do ciclo" onBack={onVoltar} />

      {/* ── Projeção do ciclo — insight principal ────────────── */}
      <div style={{ margin: '14px 16px 0' }}>
        {(stats.diaAtual < 3 || stats.totalGastos === 0) ? (
          <div style={{
            background: T.card, borderRadius: 22, padding: '18px 20px',
            boxShadow: T.shadow, border: T.border,
            display: 'flex', alignItems: 'center', gap: 16,
          }}>
            <div style={{
              width: 48, height: 48, borderRadius: 14, flexShrink: 0,
              background: '#F1F5F9',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
            }}>📊</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: T.textSec, marginBottom: 4 }}>
                Como o ciclo vai terminar
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: T.textSec, lineHeight: 1.5 }}>
                Continue registrando por pelo menos 3 dias para uma projeção confiável.
              </div>
              <div style={{ fontSize: 11, color: T.textTer, marginTop: 4 }}>
                Dia {stats.diaAtual} de {state.diasDoMes}
              </div>
            </div>
          </div>
        ) : (
          <div style={{
            background: projecaoPos
              ? 'linear-gradient(135deg, #163B75 0%, #2F6FED 100%)'
              : 'linear-gradient(135deg, #7B1928 0%, #E35D6A 100%)',
            borderRadius: 22, padding: '18px 20px',
            boxShadow: projecaoPos
              ? '0 8px 28px rgba(47,111,237,0.32)'
              : '0 8px 28px rgba(227,93,106,0.32)',
            display: 'flex', alignItems: 'center', gap: 16,
          }}>
            <div style={{
              width: 48, height: 48, borderRadius: 14, flexShrink: 0,
              background: 'rgba(255,255,255,0.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <IcoTrend c="#fff" up={projecaoPos} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: 4 }}>
                Como o ciclo vai terminar
              </div>
              <div style={{ fontSize: 34, fontWeight: 800, color: '#fff', letterSpacing: -1, lineHeight: 1, marginBottom: 6 }}>
                {projecaoPos ? '+' : ''}{fmt(projecaoDiff)}
              </div>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.8)', lineHeight: 1.4 }}>
                {projecaoPos
                  ? 'No ritmo atual, você deve terminar no positivo.'
                  : 'No ritmo atual, você sai do plano. Ainda dá tempo de ajustar.'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Ritmo do ciclo (veio do painel): planejado × sua média, com a régua ── */}
      {!poucosDados && (
        <div style={{ margin: '12px 16px 0' }}>
          <Card style={{ padding: '18px 18px 14px' }}>
            <SpendingGauge stats={stats} />
          </Card>
        </div>
      )}

      {/* ── Gráfico: gasto por dia ────────────────────────────── */}
      <div style={{ margin: '12px 16px 0' }}>
        <Card>
          <div style={{ padding: '16px 16px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, color: T.text }}>Gasto por dia</h2>
              <span style={{ fontSize: 12, color: T.textTer, fontWeight: 600 }}>
                dia {diasDecorridos} de {state.diasDoMes}
              </span>
            </div>
            <div style={{ fontSize: 13, color: T.textSec, marginBottom: 14, fontWeight: 500 }}>
              Comparado à sua cota diária
            </div>

            {(() => {
              const totalDias = state.diasDoMes;
              const CHART_H = 110;
              const metaPct = Math.min(stats.valorDiarioBase / maxGasto, 1);
              const avgPct  = diasDecorridos > 0 ? Math.min(stats.mediaGastoPorDia / maxGasto, 1) : 0;
              const metaBottom = `${metaPct * 100}%`;
              const avgBottom  = `${avgPct  * 100}%`;
              const displayGastos = Array.from({ length: totalDias }, (_, i) => gastosPorDia[i] || 0);
              const xFontSize = 10;
              const hojeIdx = diasDecorridos - 1;
              // Dias 1, 5, 10, 15… e hoje; a marca colada no dia de hoje some para não embolar
              const mostraRotulo = i => totalDias <= 15 || i === hojeIdx || ((i === 0 || (i + 1) % 5 === 0) && Math.abs(i - hojeIdx) > 1);
              function barCor(g) {
                if (g > stats.valorDiarioBase) return T.red;
                if (g > stats.valorDiarioBase * 0.75) return T.yellow;
                return T.green;
              }
              return (
                <div>
                  <div style={{ display: 'flex', gap: 0, alignItems: 'stretch' }}>
                    {/* Y-axis labels */}
                    <div style={{ width: 36, flexShrink: 0, height: CHART_H, position: 'relative' }}>
                      <span style={{ position: 'absolute', top: 0, right: 4, fontSize: 10, color: T.textTer, fontWeight: 600, lineHeight: 1 }}>
                        {fmtY(maxGasto)}
                      </span>
                      <span style={{ position: 'absolute', top: '50%', right: 4, fontSize: 10, color: T.textTer, fontWeight: 600, transform: 'translateY(-50%)', lineHeight: 1 }}>
                        {fmtY(maxGasto / 2)}
                      </span>
                      <span style={{ position: 'absolute', bottom: 0, right: 4, fontSize: 10, color: T.textTer, fontWeight: 600, lineHeight: 1 }}>
                        0
                      </span>
                    </div>
                    {/* Chart area */}
                    <div style={{ flex: 1, height: CHART_H, position: 'relative' }}>
                      {/* Grid lines */}
                      {[0, 50, 100].map(p => (
                        <div key={p} style={{ position: 'absolute', left: 0, right: 0, bottom: `${p}%`, height: 1, background: 'rgba(15,23,42,0.05)' }} />
                      ))}
                      {/* Cota line */}
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: metaBottom, height: 1.5, background: T.blue, opacity: 0.55, zIndex: 2 }} />
                      <span style={{ position: 'absolute', left: 2, bottom: metaBottom, fontSize: 10, fontWeight: 700, color: textoCor(T.blue), lineHeight: 1, transform: 'translateY(-2px)', zIndex: 3 }}>Cota</span>
                      {/* Média line */}
                      {diasDecorridos > 0 && (
                        <>
                          <div style={{ position: 'absolute', left: 0, right: 30, bottom: avgBottom, height: 0, borderTop: '1.5px dashed rgba(100,116,139,0.55)', zIndex: 2 }} />
                          <span style={{ position: 'absolute', right: 0, bottom: avgBottom, background: '#334155', color: '#fff', fontSize: 10, fontWeight: 700, borderRadius: 4, padding: '2px 4px', transform: 'translateY(50%)', zIndex: 3, whiteSpace: 'nowrap' }}>~{fmtY(stats.mediaGastoPorDia)}</span>
                        </>
                      )}
                      {/* Bars */}
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: '100%', paddingBottom: 1 }}>
                        {displayGastos.map((g, i) => {
                          const isFuture = i >= diasDecorridos;
                          const isToday  = i === diasDecorridos - 1;
                          const cor = barCor(g);
                          const barH = isFuture ? 4 : Math.max((g / maxGasto) * (CHART_H - 2), g > 0 ? 5 : 2);
                          return (
                            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                              <div style={{
                                borderRadius: isFuture ? 4 : '3px 3px 0 0',
                                height: barH,
                                background: isFuture ? 'transparent' : (g === 0 ? 'rgba(15,23,42,0.08)' : cor),
                                border: isFuture ? '1.5px dashed #CBD5E1' : 'none',
                                opacity: (isToday || isFuture) ? 1 : 0.65,
                                boxShadow: isToday && g > 0 ? `0 2px 8px ${cor}55` : 'none',
                                transition: 'height 0.3s ease',
                              }} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  {/* X-axis */}
                  <div style={{ display: 'flex', marginLeft: 36, gap: 2, marginTop: 5 }}>
                    {displayGastos.map((_, i) => (
                      <div key={i} style={{ flex: 1, textAlign: 'center' }}>
                        <span style={{ fontSize: xFontSize, color: textoCor(i === diasDecorridos - 1 ? T.blue : T.textTer), fontWeight: i === diasDecorridos - 1 ? 700 : 400 }}>
                          {mostraRotulo(i) ? i + 1 : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                  {/* Legend */}
                  <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                    {[
                      { bg: T.green, label: 'Abaixo da cota' },
                      { bg: T.yellow, label: 'Próximo da cota' },
                      { bg: T.red,   label: 'Acima da cota'  },
                    ].map(x => (
                      <div key={x.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div style={{ width: 8, height: 8, borderRadius: 2, background: x.bg }} />
                        <span style={{ fontSize: 10, color: T.textSec }}>{x.label}</span>
                      </div>
                    ))}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <div style={{ width: 14, height: 4, borderRadius: 2, border: '1.5px dashed #CBD5E1' }} />
                      <span style={{ fontSize: 10, color: T.textSec }}>Futuro</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <div style={{ width: 14, height: 0, borderTop: '1.5px dashed rgba(100,116,139,0.6)' }} />
                      <span style={{ fontSize: 10, color: T.textSec }}>Média atual</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <div style={{ width: 14, height: 1.5, background: T.blue, opacity: 0.55 }} />
                      <span style={{ fontSize: 10, color: T.textSec }}>Cota/dia</span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </Card>
      </div>

      {/* ── Gastos por categoria ─────────────────────────────── */}
      {(() => {
        const gastosPorCat = {};
        state.transacoes.filter(t => t.tipo === 'gasto').forEach(t => {
          gastosPorCat[t.categoria] = (gastosPorCat[t.categoria] || 0) + t.valor;
        });
        const catItems = CATS.map(c => ({ ...c, total: gastosPorCat[c.id] || 0 })).filter(c => c.total > 0).sort((a, b) => b.total - a.total);
        if (catItems.length === 0) return null;
        const maxCat = catItems[0].total;
        const totalCat = catItems.reduce((s, c) => s + c.total, 0);
        return (
          <div style={{ margin: '12px 16px 0' }}>
            <Card>
              <div style={{ padding: '16px 16px 12px' }}>
                <h2 style={{ fontSize: 15, fontWeight: 800, color: T.text, marginBottom: 3 }}>Gastos por categoria</h2>
                <div style={{ fontSize: 13, color: T.textSec, marginBottom: 14, fontWeight: 500 }}>Toque em uma categoria para ver os lançamentos</div>
                {catItems.map((c, i) => {
                  const pct = totalCat > 0 ? Math.round((c.total / totalCat) * 100) : 0;
                  const barPct = maxCat > 0 ? (c.total / maxCat) * 100 : 0;
                  const isOpen = catExpandida === c.id;
                  const txsCat = state.transacoes.filter(t => t.tipo === 'gasto' && t.categoria === c.id).sort((a, b) => new Date(b.data) - new Date(a.data));
                  return (
                    <div key={c.id}>
                      {i > 0 && <Divider left={0} />}
                      <button onClick={() => { haptic('light'); setCatExpandida(isOpen ? null : c.id); }} style={{ width: '100%', padding: '10px 0', display: 'flex', alignItems: 'center', gap: 12, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: T.font }}>
                        <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: comAlfa(c.cor, '20'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{c.emoji}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{c.label}</span>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <span style={{ fontSize: 10, fontWeight: 600, color: T.textTer }}>{pct}%</span>
                              <span style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{fmt(c.total)}</span>
                            </div>
                          </div>
                          <div style={{ height: 5, background: T.bg, borderRadius: 100, overflow: 'hidden' }}>
                            <div style={{ height: '100%', borderRadius: 100, background: c.cor, width: `${barPct}%`, transition: 'width 0.5s ease' }} />
                          </div>
                        </div>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0, transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                          <path d="M6 9l6 6 6-6" stroke={T.textTer} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                      {isOpen && (
                        <div className="fade-in" style={{ background: T.bg, borderRadius: 12, padding: '8px 12px', marginBottom: 8 }}>
                          {txsCat.length === 0 ? (
                            <div style={{ fontSize: 13, color: T.textTer, padding: '6px 0' }}>Nenhum lançamento.</div>
                          ) : txsCat.map((t, ti) => {
                            const d = new Date(t.data);
                            const dStr = d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
                            return (
                              <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 0', borderBottom: ti < txsCat.length - 1 ? `1px solid ${T.sep}` : 'none' }}>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>{t.descricao || c.label}</div>
                                  <div style={{ fontSize: 11, color: T.textTer, marginTop: 1 }}>{dStr}</div>
                                </div>
                                <span style={{ fontSize: 13, fontWeight: 800, color: textoCor(T.red), flexShrink: 0 }}>{fmt(t.valor)}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        );
      })()}

      {/* ── Próximos dias: uma frase com a margem prevista (antes: 7 linhas repetidas) ── */}
      <div style={{ margin: '12px 16px 0' }}>
        <Card>
          <div style={{ padding: '16px' }}>
            <h2 style={{ fontSize: 15, fontWeight: 800, color: T.text, marginBottom: 6 }}>Próximos dias</h2>
            {diasParaProjetar === 0 ? (
              <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5 }}>
                Hoje é o último dia do ciclo.
              </div>
            ) : poucosDados ? (
              <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5 }}>
                Com mais alguns dias de registros, o app mostra quanto de margem você deve ter na próxima semana.
              </div>
            ) : (() => {
              const { cor } = corSaldo(margemPrevista, stats.valorDiarioBase);
              return (
                <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5 }}>
                  Mantendo o ritmo atual, {diaPrevisto} sua margem deve estar em{' '}
                  <strong style={{ fontSize: 16, color: textoCor(cor) }}>{fmt(margemPrevista)}</strong>.
                </div>
              );
            })()}
          </div>
        </Card>
      </div>

    </div>
  );
}

// ─── Diálogo reiniciar (v4 — com opção de carregar saldo) ────────────────────
function DialogReiniciar({ onConfirmar, onCancelar, saldoRestante }) {
  useEsc(onCancelar);
  const temSaldo = saldoRestante !== 0;
  const saldoPos = saldoRestante > 0;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
      display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
      zIndex: 100,
    }}>
      <div role="dialog" aria-modal="true" className="pop-in" style={{
        background: T.card, borderRadius: `${T.r20}px ${T.r20}px 0 0`,
        padding: '6px 20px 32px', width: '100%',
      }}>
        {/* Handle */}
        <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />

        <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 6 }}>Novo ciclo 🔄</div>
        <div style={{ fontSize: 14, color: T.textSec, marginBottom: 18, lineHeight: 1.5, fontWeight: 500 }}>
          O histórico atual será encerrado e você vai configurar um novo ciclo.
        </div>

        {/* Saldo atual */}
        {temSaldo && (
          <div style={{
            background: saldoPos ? T.greenLight : T.redLight,
            borderRadius: T.r14, padding: '14px 16px', marginBottom: 16,
            display: 'flex', alignItems: 'center', gap: 12,
          }}>
            <span style={{ fontSize: 24 }}>{saldoPos ? '💰' : '⚠️'}</span>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: textoCor(saldoPos ? T.green : T.red), marginBottom: 2 }}>
                {saldoPos ? 'Saldo disponível' : 'Saldo negativo'}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: textoCor(saldoPos ? T.green : T.red) }}>
                {fmt(Math.abs(saldoRestante))}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {temSaldo && (
            <button onClick={() => onConfirmar({ carregarSaldo: true })} style={{
              width: '100%', height: 56, borderRadius: T.r16, border: 'none', cursor: 'pointer',
              background: saldoPos ? T.green : T.red, color: '#fff',
              fontSize: 15, fontWeight: 800, fontFamily: T.font,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
              boxShadow: saldoPos ? `0 8px 20px rgba(7,128,61,0.28)` : `0 8px 20px rgba(216,36,50,0.28)`,
            }}>
              <span>{saldoPos ? `Levar ${fmt(saldoRestante)} para o próximo ciclo` : `Assumir dívida de ${fmt(Math.abs(saldoRestante))}`}</span>
              <span style={{ fontSize: 11, opacity: 0.8, fontWeight: 500 }}>
                {saldoPos ? 'Saldo será adicionado ao novo ciclo' : 'Débito será descontado do novo ciclo'}
              </span>
            </button>
          )}

          <button onClick={() => onConfirmar({ carregarSaldo: false })} style={{
            width: '100%', height: 50, borderRadius: T.r14,
            border: `1.5px solid rgba(15,23,42,0.10)`, background: T.bg, cursor: 'pointer',
            color: T.text, fontSize: 15, fontWeight: 700, fontFamily: T.font,
          }}>
            {temSaldo ? 'Começar do zero' : 'Sim, iniciar novo ciclo'}
          </button>

          <button onClick={onCancelar} style={{
            width: '100%', height: 44, borderRadius: T.r14,
            border: 'none', background: 'none', cursor: 'pointer',
            color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font,
          }}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}


function OnboardingScreen({ onComecar }) {
  const steps = [
    { num: 1, title: 'Defina o valor do ciclo', desc: 'O que sobra depois de pagar contas fixas. Dividido pelos dias, vira sua cota diária.', icon: '💼' },
    { num: 2, title: 'Registre gastos e entradas', desc: 'Anote o que saiu e o que entrou. A economia dos dias anteriores fica guardada como folga.', icon: '📝' },
    { num: 3, title: 'O app te diz se dá', desc: 'Veja de imediato se está com folga, no plano, apertado ou se passou — sem precisar calcular.', icon: null },
  ];

  return (
    <div style={{ background: '#F6F8FB', height: '100%', overflow: 'hidden', fontFamily: T.font, display: 'flex', flexDirection: 'column' }} className="screen-enter">

      {/* ── Hero ── */}
      <div style={{
        background: 'linear-gradient(155deg, #3D7FF5 0%, #2362DB 55%, #163B75 100%)',
        borderRadius: '0 0 24px 24px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '14px 24px 12px',
        position: 'relative', overflow: 'hidden', flexShrink: 0,
      }}>
        <div style={{ position: 'absolute', width: 200, height: 200, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.07)', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', marginBottom: 8 }}>
          <div style={{
            width: 136, height: 136, borderRadius: 36,
            background: 'rgba(255,255,255,0.12)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1.5px solid rgba(255,255,255,0.25)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <img src="/icons/icon-192.png" width="116" height="116" alt="Hoje Dá" style={{ borderRadius: 30 }} />
          </div>
          <div style={{
            position: 'absolute', bottom: -6, right: -6,
            background: '#E8B63E', color: '#6B3F00',
            fontSize: 10, fontWeight: 800,
            padding: '3px 8px', borderRadius: 20,
            letterSpacing: '0.8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
            border: '2px solid rgba(255,255,255,0.95)',
            whiteSpace: 'nowrap',
          }}>BETA</div>
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: '#fff', letterSpacing: -0.5, marginBottom: 4 }}>Hoje Dá</div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', letterSpacing: 0.1, marginBottom: 8 }}>Clareza. Controle. Liberdade.</div>
        <div style={{
          background: 'rgba(255,255,255,0.11)',
          color: 'rgba(255,255,255,0.82)',
          fontSize: 12, fontWeight: 600,
          padding: '5px 14px', borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.22)',
        }}>Acesso beta fechado</div>
      </div>

      {/* ── Conteúdo ── */}
      <div style={{ flex: 1, padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>

        {/* Heading */}
        <div style={{ textAlign: 'center', marginBottom: 14, flexShrink: 0 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.25, color: T.text, letterSpacing: -0.6, marginBottom: 6 }}>
            Organize seus gastos<br />do dia a dia
          </h1>
          <div style={{ fontSize: 13, fontWeight: 500, color: T.textSec }}>Sem planilha. Sem complicação.</div>
        </div>

        {/* Section label */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexShrink: 0 }}>
          <div style={{ flex: 1, height: 1, background: T.sep }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: textoCor(T.blue), flexShrink: 0 }}>Como funciona</span>
          <div style={{ flex: 1, height: 1, background: T.sep }} />
        </div>

        {/* Steps */}
        <div style={{
          background: '#FFFFFF', borderRadius: 20,
          boxShadow: T.shadow, border: T.border,
          paddingBottom: 14,
        }}>
          {steps.map((step, i) => (
            <React.Fragment key={i}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px' }}>
                <div style={{
                  width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                  background: T.blue,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(47,111,237,0.30)',
                }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#fff' }}>{step.num}</span>
                </div>
                <div style={{
                  width: 44, height: 44, borderRadius: 13, flexShrink: 0,
                  background: T.blueLight,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {i === 2 ? (
                    <div style={{ display: 'flex', height: 10, width: 34, borderRadius: 5, overflow: 'hidden' }}>
                      <div style={{ flex: 1, background: '#E35D6A' }} />
                      <div style={{ flex: 1, background: '#E8B63E' }} />
                      <div style={{ flex: 1, background: '#2F6FED' }} />
                      <div style={{ flex: 1, background: '#31A46C' }} />
                    </div>
                  ) : (
                    <span style={{ fontSize: 22 }}>{step.icon}</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: T.text, marginBottom: 3, lineHeight: 1.25 }}>{step.title}</div>
                  <div style={{ fontSize: 12, fontWeight: 400, color: T.textSec, lineHeight: 1.45 }}>{step.desc}</div>
                </div>
              </div>
              {i < steps.length - 1 && <div style={{ height: 1, background: T.sep, marginLeft: 58 }} />}
            </React.Fragment>
          ))}
        </div>

        {/* CTA */}
        <div style={{ marginTop: 14, flexShrink: 0 }}>
          <button
            onClick={onComecar}
            style={{
              height: 56, width: '100%', borderRadius: 18,
              background: 'linear-gradient(180deg, #3D7FF5 0%, #2F6FED 100%)',
              color: '#FFFFFF', fontSize: 17, fontWeight: 700,
              boxShadow: '0 10px 28px rgba(47,111,237,0.35)',
              border: 'none', cursor: 'pointer', fontFamily: T.font,
              letterSpacing: -0.2,
            }}
          >
            Entendi, vamos lá
          </button>
        </div>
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
  useEsc(onFechar);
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

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }} onClick={onFechar}>
      <div role="dialog" aria-modal="true" className="pop-in" onClick={e => e.stopPropagation()} style={{ background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
        <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
        <div style={{ fontSize: 18, fontWeight: 800, color: T.text, marginBottom: 6 }}>🔔 Lembretes diários</div>
        <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.5, marginBottom: 20 }}>
          Receba uma notificação para lembrar de registrar seus gastos e entradas.
        </div>

        {!suportado && (
          <div style={{ background: T.yellowLight, borderRadius: T.r12, padding: '12px 14px', marginBottom: 16 }}>
            <span style={{ fontSize: 13, color: '#7A5A00', fontWeight: 600 }}>Seu navegador não suporta notificações.</span>
          </div>
        )}

        {suportado && bloqueado && (
          <div style={{ background: T.yellowLight, borderRadius: T.r12, padding: '12px 14px', marginBottom: 16 }}>
            <span style={{ fontSize: 13, color: '#7A5A00', fontWeight: 600 }}>Permissão bloqueada. Habilite nas configurações do navegador/sistema.</span>
          </div>
        )}

        {suportado && (
          <div style={{ background: T.bg, borderRadius: T.r14, padding: '14px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>Ativar lembretes</div>
              <div style={{ fontSize: 12, color: T.textSec, marginTop: 2 }}>{cfg.ativo ? 'Lembrete ativo' : 'Desativado'}</div>
            </div>
            <button
              onClick={handleToggle} role="switch" aria-checked={!!cfg.ativo} aria-label="Ativar lembretes"
              disabled={solicitando || bloqueado}
              style={{
                width: 52, height: 30, borderRadius: 99, border: 'none',
                cursor: bloqueado ? 'not-allowed' : 'pointer',
                background: cfg.ativo ? T.green : '#CBD5E1',
                position: 'relative', transition: 'background 0.2s', flexShrink: 0,
              }}
            >
              <div style={{
                position: 'absolute', top: 3,
                left: cfg.ativo ? 25 : 3,
                width: 24, height: 24, borderRadius: '50%', background: '#fff',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                transition: 'left 0.2s cubic-bezier(.2,.8,.3,1)',
              }} />
            </button>
          </div>
        )}

        {cfg.ativo && (
          <div className="fade-in" style={{ background: T.bg, borderRadius: T.r14, padding: '14px 16px', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>Horário do lembrete</div>
              <input
                type="time"
                value={cfg.hora || '21:00'}
                onChange={handleHora}
                style={{
                  border: `1.5px solid ${T.blue}`, borderRadius: T.r12, padding: '6px 10px',
                  fontSize: 16, fontWeight: 700, color: textoCor(T.blue), background: T.blueLight,
                  fontFamily: T.font, cursor: 'pointer',
                }}
              />
            </div>
            <div style={{ background: T.blueLight, borderRadius: 10, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 14 }}>🔔</span>
              <span style={{ fontSize: 12, color: textoCor(T.blue), fontWeight: 600 }}>
                Você receberá um lembrete às {cfg.hora || '21:00'} enquanto o app estiver aberto.
              </span>
            </div>
            <div style={{ fontSize: 11, color: T.textTer, marginTop: 8, lineHeight: 1.5 }}>Com o app fechado, o lembrete ainda não funciona.</div>
          </div>
        )}

        <button onClick={onFechar} style={{ width: '100%', height: 44, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>Fechar</button>
      </div>
    </div>
  );
}

// ─── Snackbar ─────────────────────────────────────────────────────────────────
const TEMPO_AVISO_COM_ACAO = 7000; // com botão, dá tempo de ler e tocar

function Snackbar({ message, action, onAction }) {
  // Fica sempre na tela: leitor de tela não anuncia uma região que nasce junto com o texto.
  // Sem mensagem, a caixa perde o estilo e não ocupa espaço.
  return (
    <div className={message ? 'pop-in fundo-escuro' : undefined} style={message ? {
      position: 'absolute', bottom: 'calc(72px + env(safe-area-inset-bottom))', left: 16, right: 16,
      background: '#1E293B', borderRadius: 14, padding: '13px 16px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      boxShadow: '0 8px 28px rgba(0,0,0,0.35)', zIndex: 300,
    } : undefined}>
      <span role="status" style={{ fontSize: 14, color: '#F1F5F9', fontWeight: 500, flex: 1 }}>{message}</span>
      {message && action && (
        <button onClick={onAction} style={{
          background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
          fontSize: 13, fontWeight: 800, color: T.blueMid, fontFamily: T.font, padding: '2px 4px',
          minWidth: 44, minHeight: 44, margin: '-11.6px 0', // área de toque sem mudar a altura do aviso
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
  baixarArquivo(`hoje-da-backup-${fmtDateKey(new Date())}.json`, conteudo);
}

// `chave`: onde estão os dados da pessoa; sem ela (telas de login) só dá para recarregar.
// `uid`: com sessão, apagar leva também a fila, e o que já está na conta volta depois.
const AVISO_APAGAR = 'Isso apaga todos os lançamentos e ciclos deste aparelho. Se quiser guardar, toque antes em "Baixar meus dados". Apagar mesmo assim?';
const AVISO_APAGAR_COM_CONTA = 'Isso apaga os dados deste aparelho, inclusive lançamentos que ainda não estão na sua conta. O que já está na sua conta não é apagado e volta a aparecer quando o app abrir com internet. Se quiser guardar uma cópia, toque antes em "Baixar meus dados". Apagar mesmo assim?';
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    const { chave, uid } = this.props;
    if (this.state.error) {
      return (
        <div style={{ padding: 32, textAlign: 'center', fontFamily: T.font, background: T.bg, minHeight: '100vh', boxSizing: 'border-box', width: '100%' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>😕</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 8 }}>Algo não funcionou</div>
          <div style={{ fontSize: 13, color: T.textSec, marginBottom: 24, lineHeight: 1.5 }}>
            Aconteceu um erro inesperado. Seus dados estão seguros — tente recarregar o app.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 280, margin: '0 auto' }}>
            <button onClick={() => window.location.reload()} style={{
              background: T.blue, color: '#fff', border: 'none', borderRadius: T.r12,
              padding: '12px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: T.font,
            }}>Tentar novamente</button>
            {chave && <button onClick={() => baixarBackupDeEmergencia(chave)} style={{
              background: T.blueLight, color: textoCor(T.blue), border: 'none', borderRadius: T.r12,
              padding: '12px 20px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: T.font,
            }}>Baixar meus dados</button>}
            {chave && <button onClick={() => {
              const ok = window.confirm(uid ? AVISO_APAGAR_COM_CONTA : AVISO_APAGAR);
              if (!ok) return;
              try { if (uid) apagarCopia(localStorage, uid); localStorage.removeItem(chave); if (chave === SK) localStorage.removeItem(SK_LEGACY); } catch {}
              window.location.reload();
            }} style={{
              background: 'none', color: textoCor(T.red), border: 'none', borderRadius: T.r12,
              padding: '12px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: T.font,
            }}>Apagar dados e recomeçar</button>}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Tab Bar ─────────────────────────────────────────────────────────────────
function TabBar({ tela, onChange }) {
  const tabs = [
    { id: 'painel',    label: 'Hoje',      icon: c => <IcoTabHoje c={c} /> },
    { id: 'historico', label: 'Histórico', icon: c => <IcoHistory c={c} s={22} /> },
    { id: 'analise',   label: 'Análise',   icon: c => <IcoChart c={c} s={22} /> },
  ];
  return (
    <nav aria-label="Navegação principal" style={{ background: '#FFFFFF', borderTop: '1px solid rgba(15,23,42,0.07)', display: 'flex', padding: '6px 0 calc(10px + env(safe-area-inset-bottom))', flexShrink: 0 }}>
      {tabs.map(tab => {
        const active = tela === tab.id;
        const c = active ? T.blue : T.textTer;
        return (
          <button key={tab.id} onClick={() => onChange(tab.id)} aria-current={active ? 'page' : undefined} style={{ flex: 1, border: 'none', background: 'none', cursor: 'pointer', fontFamily: T.font, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '4px 0' }}>
            {tab.icon(c)}
            <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: c }}>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

// ═══════════════════════════════════════════════════════════════
// App Root
// ═══════════════════════════════════════════════════════════════
// ─── Item que a conta recusou ─────────────────────────────────────────────────
// Aberta pelo aviso do painel ou, antes do app, pela tela "Não foi possível abrir". `antesDeSeguir`: a
// pessoa pediu para trocar ou apagar o ciclo, e o item recusado impede.
function JanelaRecusa({ envio, antesDeSeguir, onTentar, onDescartar, onFechar }) {
  useEsc(onFechar);
  const { item, botao, consequencia } = textoDoBloqueio(
    envio.bloqueada,
    { dinheiro: fmt, dia: d => new Date(d).toLocaleDateString('pt-BR') },
    { junto: envio.lancamentosDoBloqueio, mudancaInteira: envio.mudancaInteira },
  );
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="recusa-titulo" className="pop-in" style={{ maxWidth: 480, background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
        <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
        <div id="recusa-titulo" style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Não foi possível enviar</div>
        <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.55, marginBottom: 12 }}>
          {antesDeSeguir
            ? 'Um item não pôde ser salvo. Resolva-o antes de encerrar ou apagar o ciclo:'
            : 'Sua conta não aceitou este item, e o que veio depois dele está esperando:'}
        </div>
        <div style={{ background: T.bgAlt, borderRadius: 12, padding: '12px 14px', marginBottom: 24, fontSize: 15, fontWeight: 700, color: T.text, lineHeight: 1.4, overflowWrap: 'anywhere' }}>
          {item}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button autoFocus onClick={onTentar} style={{ width: '100%', height: 52, borderRadius: T.r16, border: 'none', background: T.blue, color: '#fff', fontSize: 16, fontWeight: 800, fontFamily: T.font, cursor: 'pointer' }}>
            Tentar de novo
          </button>
          <button onClick={() => onDescartar(envio.bloqueada)} aria-describedby="recusa-consequencia" style={{ width: '100%', minHeight: 48, borderRadius: T.r14, border: 'none', background: T.redLight, cursor: 'pointer', color: textoCor(T.red), fontSize: 15, fontWeight: 700, fontFamily: T.font }}>
            {botao}
          </button>
          <div id="recusa-consequencia" style={{ fontSize: 13, color: T.textSec, lineHeight: 1.45, textAlign: 'center' }}>{consequencia}</div>
          <button onClick={onFechar} style={{ width: '100%', minHeight: 48, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

// A pessoa pediu para trocar ou apagar o ciclo com a importação dos dados do aparelho pela metade.
function JanelaTerminarDeTrazer({ texto, onTerminar, onFechar }) {
  useEsc(onFechar);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="terminar-titulo" aria-describedby="terminar-texto" className="pop-in" style={{ maxWidth: 480, background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
        <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
        <div id="terminar-titulo" style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Falta trazer parte dos dados</div>
        <div id="terminar-texto" style={{ fontSize: 14, color: T.textSec, lineHeight: 1.55, marginBottom: 24 }}>{texto}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button autoFocus onClick={onTerminar} style={{ width: '100%', height: 52, borderRadius: T.r16, border: 'none', background: T.blue, color: '#fff', fontSize: 16, fontWeight: 800, fontFamily: T.font, cursor: 'pointer' }}>
            Terminar agora
          </button>
          <button onClick={onFechar} style={{ width: '100%', minHeight: 48, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>
            Fechar
          </button>
        </div>
      </div>
    </div>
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
  useEsc(onFechar);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
      <div role="dialog" aria-modal="true" aria-label="Sair com alterações por enviar" className="pop-in" style={{ maxWidth: 480, background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
        <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
        <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Sair agora?</div>
        <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.55, marginBottom: 24 }}>
          Há alterações que ainda não estão na sua conta. Elas ficam guardadas neste aparelho e vão para lá na próxima vez que você entrar aqui com a mesma conta.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button autoFocus onClick={() => { onFechar(); onSair(); }} style={{ width: '100%', height: 52, borderRadius: T.r16, border: 'none', background: T.blue, color: '#fff', fontSize: 16, fontWeight: 800, fontFamily: T.font, cursor: 'pointer' }}>
            Sair mesmo assim
          </button>
          <button onClick={onFechar} style={{ width: '100%', height: 44, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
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
  };
}

// `emEdicao`: o ciclo cuja configuração está sendo editada, ou null para um ciclo novo.
function estadoIniciado(state, emEdicao, { valorMensal, diasDoMes, dataInicio }) {
  return {
    configurado: true,
    // O mesmo ciclo mantém o id; sem isso o banco ficaria com dois ciclos abertos.
    ...(emEdicao?.cicloId && { cicloId: emEdicao.cicloId }),
    valorMensal, diasDoMes,
    dataInicio: dataInicio ? new Date(dataInicio + 'T00:00:00').toISOString() : new Date().toISOString(),
    transacoes: emEdicao?.transacoes ?? [],
    ciclosAnteriores: state.ciclosAnteriores || [],
  };
}

function estadoAoCancelar(state, anterior) {
  return anterior ?? state;
}

// `preparar`: com sessão, deixa os ids como o banco aceita (ver prepararRestauracao).
function estadoRestaurado(backup, preparar) {
  return preparar ? preparar(backup) : backup;
}

// O que "voltar" faz na tela de lançamento. `inicial` e `atual`: { valor, descricao, categoria, data }.
// 'esperar': a pergunta já está na tela, ou o lançamento acabou de ser salvo e a tela vai fechar sozinha.
function saidaDoFormulario({ editando, inicial, atual, perguntando = false, salvo = false }) {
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
const ORDEM_DE_FECHAR = ['recusa', 'sairDaConta', 'terminar', 'restaurar', 'recomecar', 'novoCiclo', 'lembretes', 'menu', 'conta'];

// O que o voltar do navegador faz agora. 'sair': nada a fechar, o navegador segue para a página anterior.
function destinoDoVoltar({ tela, aberto = {}, tutorial = false, configurado = true, cicloEmTroca = false }) {
  const alvo = ORDEM_DE_FECHAR.find(nome => aberto[nome]);
  if (alvo) return { acao: 'fechar', alvo };
  if (tutorial) return configurado ? { acao: 'fechar', alvo: 'tutorial' } : { acao: 'sair' };
  if (tela === 'config' || !configurado) {
    if (cicloEmTroca) return { acao: 'cancelarCiclo' };
    return configurado ? { acao: 'tela', tela: 'painel' } : { acao: 'sair' };
  }
  if (['gasto', 'extra', 'editar'].includes(tela)) return { acao: 'formulario' };
  if (['historico', 'analise', 'fechamento'].includes(tela)) return { acao: 'tela', tela: 'painel' };
  return { acao: 'sair' };
}

// O contexto depois de um passo de `destinoDoVoltar`. `telaDaEdicao`: para onde a edição volta.
function aposVoltar(contexto) {
  const { acao, alvo, tela } = destinoDoVoltar(contexto);
  if (alvo === 'tutorial') return { ...contexto, tutorial: false };
  if (acao === 'fechar') return { ...contexto, aberto: { ...contexto.aberto, [alvo]: false } };
  if (acao === 'cancelarCiclo') return { ...contexto, tela: 'painel', configurado: true, cicloEmTroca: false };
  if (acao === 'formulario') return { ...contexto, tela: contexto.tela === 'editar' ? contexto.telaDaEdicao || 'painel' : 'painel' };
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

// `sinc` e `onSair` só existem com sessão; sem eles o app é só local.
// `onFaltaConta`: o app ficou sem ciclo antes de baixar a conta; o portão assume até o download.
// `trocandoCicloRef`: avisa o portão para não assumir enquanto o próximo ciclo é configurado.
// `modo`, `onModoDeUso` e `onTrazerDados`: do primeiro acesso; o último só enquanto há o que trazer.
// `onTerminarDeTrazer`: só enquanto uma importação está pela metade; `avisoTrocarCiclo` é o texto que
// recusa trocar ou apagar o ciclo nesse tempo, e `avisoImportarBackup`, o que recusa restaurar um backup.
function App({ chave = SK, sinc = null, onSair = null, onFaltaConta, trocandoCicloRef, modo, onModoDeUso, onTrazerDados, onTerminarDeTrazer, avisoTrocarCiclo = null, avisoImportarBackup = null }) {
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
  const [flashId, setFlashId]                       = React.useState(0);
  const [flashType, setFlashType]                   = React.useState(null);
  const [snackbar, setSnackbar]                     = React.useState(null);
  const [showNotif, setShowNotif]                   = React.useState(false);
  const [backupInfo, setBackupInfo]                 = React.useState(getBackupInfo);
  const [envio, setEnvio]                           = React.useState(() => sinc?.situacao());
  const { pedirSaida, fecharSaida, janelaSair }     = useSaida(sinc, onSair);
  const [showRecusa, setShowRecusa]                 = React.useState(false); // 'ciclo': impediu trocar ou apagar o ciclo
  const [, setMinuto]                               = React.useState(0);
  const [contaAberta, setContaAberta]               = React.useState(false); // "Como chegamos aqui?"
  const [pops, setPops]                             = React.useState(0); // quantas vezes o histórico andou
  const voltarDoFormularioRef                       = React.useRef(null); // o "voltar" da tela de lançamento aberta
  useEsc(showMenu ? () => setShowMenu(false)
       : showConfirmRecomecar ? closeRecomecarDialog
       : importPending ? () => setImportPending(null)
       : null);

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
  const prevStateRef   = React.useRef(null);
  const isNovoCicloRef = React.useRef(false); // distingue "novo ciclo" de "editar config"
  const scrollRef      = React.useRef(null);
  const baixadoRef     = React.useRef(null); // último estado do banco aplicado
  const trocaAdiadaRef = React.useRef(false); // há um estado do banco esperando um formulário fechar
  const telaRef        = React.useRef(tela);
  telaRef.current = tela;

  React.useEffect(() => { scrollRef.current?.scrollTo(0, 0); }, [tela]);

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

  // Espera o aviso que estiver na tela sair: ele pode ter o "Desfazer".
  const ignorados = envio?.ignorados || 0;
  React.useEffect(() => {
    if (!sinc || snackbar) return;
    const novos = sinc.novosIgnorados();
    if (novos) showSnackbar(avisoDeIgnorados(novos), null, null, 8000);
  }, [ignorados, snackbar]);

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
    if (sinc.situacao().pendentes) showSnackbar('Ainda não deu para salvar na sua conta. Tudo continua guardado neste aparelho.');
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

  // Salva e avisa se o navegador recusar (antes a falha passava em silêncio)
  function persistir(next) {
    if (!saveState(next, chave)) showSnackbar('⚠️ Não foi possível salvar. Verifique o armazenamento do dispositivo.', null, null, 6000);
  }

  function showSnackbar(message, action, onAction, duration = action ? TEMPO_AVISO_COM_ACAO : 4000) {
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    setSnackbar({ message, action, onAction });
    snackTimerRef.current = setTimeout(() => { setSnackbar(null); snackTimerRef.current = null; }, duration);
  }

  function triggerFlash(tipo) {
    setFlashType(tipo);
    setFlashId(id => id + 1);
    setTimeout(() => setFlashType(null), 900);
  }

  function handleOnboardingVisto() {
    haptic('success');
    localStorage.setItem('onboardingSeen', 'true');
    setOnboardingVisto(true);
    if (!loadState(chave)?.configurado) setTela(TELAS.config);
  }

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
    haptic('success');
    const next = estadoIniciado(state, isEditing ? prevStateRef.current : null, { valorMensal, diasDoMes, dataInicio });
    isNovoCicloRef.current = false;
    prevStateRef.current = null;
    persistir(next); setState(next); setTela(TELAS.painel);
  }

  function handleEntrada(tipo, { valor, descricao, categoria, dataLancamento }) {
    update(prev => ({
      ...prev,
      transacoes: [{ id: novoId(), tipo, valor, descricao, categoria, data: dataLancamentoISO(dataLancamento) }, ...prev.transacoes],
    }));
    const msg = tipo === 'gasto'
      ? `✅ Gasto de ${fmt(valor)} registrado`
      : `✅ Entrada de ${fmt(valor)} registrada`;
    showSnackbar(msg, null, null, 3000);
  }

  const [editReturnTela, setEditReturnTela] = React.useState(TELAS.historico);
  function handleEditar(item, returnTela = TELAS.historico) { if (bloqueadoSemInternet()) return; setEditReturnTela(returnTela); setEditandoItem(item); setTela(TELAS.editar); }

  function handleSalvarEdicao(campos) {
    if (bloqueadoSemInternet()) return false;
    const { id } = editandoItem;
    if (!aplicarEdicao(state, id, campos).achou) {
      haptic('error');
      showSnackbar('⚠️ Não foi salvo: este lançamento não está mais no ciclo atual. Ele foi apagado, ou o ciclo mudou em outro aparelho.', null, null, 8000);
      return false;
    }
    haptic('success');
    update(prev => aplicarEdicao(prev, id, campos).estado);
    showSnackbar('✅ Lançamento atualizado');
  }

  function handleExcluir(id) {
    if (bloqueadoSemInternet()) return;
    haptic('error');
    const { excluir, desfazer } = exclusaoComDesfazer(state, id);
    update(excluir);
    showSnackbar('Transação excluída', 'Desfazer', () => {
      update(desfazer);
      setSnackbar(null);
      if (snackTimerRef.current) { clearTimeout(snackTimerRef.current); snackTimerRef.current = null; }
    });
  }

  function handleNovoMes({ carregarSaldo }) {
    if (faltaTerminarDeTrazer()) return;
    if (contaNaoConferida()) { setShowNovoMes(false); return; }
    haptic('medium');
    prevStateRef.current = state;
    isNovoCicloRef.current = true;
    if (sinc && !sinc.jaBaixou()) trocaAdiadaRef.current = true; // ao terminar ou cancelar, confere a conta
    const reset = estadoNovoCiclo(state, { carregarSaldo });
    persistir(reset); setState(reset); setShowNovoMes(false); setTela(TELAS.config);
  }

  function handleCancelarNovoMes() {
    if (prevStateRef.current) {
      const anterior = estadoAoCancelar(state, prevStateRef.current);
      persistir(anterior);
      setState(anterior);
      prevStateRef.current = null;
      setTela(TELAS.painel);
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
    baixarArquivo(`hoje-da-backup-${fmtDateKey(new Date())}.json`, JSON.stringify(dados, null, 2));
    const info = { ultimo: new Date().toISOString() };
    saveBackupInfo(info); setBackupInfo(info);
    haptic('success');
    showSnackbar('📥 Backup salvo com sucesso');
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
    haptic('success');
    const next = estadoRestaurado(importPending, sinc && (backup => prepararRestauracao(backup, state, sinc.uid)));
    persistir(next);
    setState(next);
    setImportPending(null);
    showSnackbar('✅ Backup restaurado com sucesso');
  }

  function handleRecomecarDoZero() {
    if (faltaTerminarDeTrazer()) return;
    if (bloqueadoSemInternet()) return;
    if (contaNaoConferida()) { setShowConfirmRecomecar(false); return; }
    haptic('medium');
    const reset = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };
    persistir(reset); setState(reset); setShowConfirmRecomecar(false);
    setTela(TELAS.config);
    localStorage.removeItem('onboardingSeen'); setOnboardingVisto(false);
  }

  const renderTela = tela => {
    switch (tela) {
      case TELAS.config:    return <TelaConfig onIniciar={handleIniciar} saldoAnterior={state.saldoAnterior || 0} onCancelar={prevStateRef.current ? handleCancelarNovoMes : handleVoltarParaOnboarding} initialConfig={state.configurado ? state : null} />;
      case TELAS.painel:    return <TelaPainel state={state} flashId={flashId} flashType={flashType} onRegistrarGasto={() => setTela(TELAS.gasto)} onAdicionarExtra={() => setTela(TELAS.extra)} onHistorico={() => setTela(TELAS.historico)} onOpenMenu={() => setShowMenu(true)} onAnalise={() => setTela(TELAS.analise)} onEditar={item => handleEditar(item, TELAS.painel)} onExcluir={handleExcluir} onFechamento={() => setTela(TELAS.fechamento)} lembrarBackup={deveLembrarBackup(state, backupInfo, new Date(), Boolean(sinc))} onBackup={handleExportarDados} onAdiarBackup={handleAdiarBackup} avisoEnvio={envio ? avisoDeEnvio(envio, Date.now()) : null} onReenviar={envio?.bloqueada ? () => setShowRecusa(true) : handleReenviar} onTerminarDeTrazer={onTerminarDeTrazer} contaAberta={contaAberta} onAbrirConta={() => setContaAberta(true)} onFecharConta={() => setContaAberta(false)} />;
      case TELAS.fechamento: return <TelaFechamentoCiclo state={state} onNovoMes={pedirNovoCiclo} onHistorico={() => setTela(TELAS.historico)} onVoltar={() => setTela(TELAS.painel)} />;
      case TELAS.gasto:     return <TelaEntrada voltarRef={voltarDoFormularioRef} tipo="gasto"  minDate={state.dataInicio ? fmtDateKey(new Date(state.dataInicio).toISOString()) : null} onSalvar={v => handleEntrada('gasto', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(TELAS.painel); }} />;
      case TELAS.extra:     return <TelaEntrada voltarRef={voltarDoFormularioRef} tipo="extra"  minDate={state.dataInicio ? fmtDateKey(new Date(state.dataInicio).toISOString()) : null} onSalvar={v => handleEntrada('extra', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(TELAS.painel); }} />;
      case TELAS.historico: return <TelaHistorico transacoes={state.transacoes} ciclosAnteriores={state.ciclosAnteriores || []} onExcluir={handleExcluir} onEditar={handleEditar} onVoltar={() => setTela(TELAS.painel)} />;
      case TELAS.analise:    return <TelaAnalise state={state} onVoltar={() => setTela(TELAS.painel)} />;
      case TELAS.editar:    return <TelaEntrada voltarRef={voltarDoFormularioRef} tipo={editandoItem?.tipo || 'gasto'} initialData={editandoItem} minDate={state.dataInicio ? fmtDateKey(new Date(state.dataInicio).toISOString()) : null} onSalvar={handleSalvarEdicao} onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setEditandoItem(null); setTela(editReturnTela); }} />;
      default: return null;
    }
  };

  // Um aviso que já estava na tela ficaria por cima da janela recém-aberta. O que nasce com ela aberta continua.
  const aberto = {
    recusa: Boolean(showRecusa && envio?.bloqueada),
    sairDaConta: Boolean(janelaSair),
    terminar: Boolean(showTerminar && onTerminarDeTrazer),
    restaurar: Boolean(importPending),
    recomecar: showConfirmRecomecar,
    novoCiclo: showNovoMes,
    lembretes: showNotif,
    menu: showMenu,
    conta: contaAberta,
  };
  const algoAberto = Object.values(aberto).some(Boolean);
  function fecharAviso() {
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    snackTimerRef.current = null;
    setSnackbar(null);
  }
  React.useEffect(() => { if (algoAberto) fecharAviso(); }, [algoAberto]);

  // ── Voltar do navegador ──
  // Cada janela ou tela acima do painel tem uma entrada no histórico, criada quando a pessoa a abre. Uma entrada
  // criada depois, sem um toque na página, seria pulada pelo Chrome.
  const contexto = { tela, aberto, tutorial: !onboardingVisto, configurado: state.configurado, cicloEmTroca: Boolean(prevStateRef.current), telaDaEdicao: editReturnTela };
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
        menu: () => setShowMenu(false),
        conta: () => setContaAberta(false),
        tutorial: handleOnboardingVisto,
      }[destino.alvo];
      fechar();
    } else if (destino.acao === 'formulario') {
      if (voltarDoFormularioRef.current) voltarDoFormularioRef.current();
      else setTela(TELAS.painel);
    } else if (destino.acao === 'tela') setTela(destino.tela);
    else if (destino.acao === 'cancelarCiclo') handleCancelarNovoMes();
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

  const showTabBar = ['painel', 'historico', 'analise'].includes(tela);
  const isMobile = useIsMobile();
  const outerStyle = isMobile
    ? { width: '100%', height: '100dvh', display: 'flex', flexDirection: 'column', position: 'relative', fontFamily: T.font, background: T.bg, overflowX: 'hidden' }
    : { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', fontFamily: T.font, background: T.bg };

  const appContent = (
    <div style={outerStyle}>
          <main ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
            {!onboardingVisto ? (
              <OnboardingScreen onComecar={handleOnboardingVisto} />
            ) : renderTela(sinc && !state.configurado ? TELAS.config : tela)}
          </main>
          {onboardingVisto && showTabBar && <TabBar tela={tela} onChange={setTela} />}
          {onboardingVisto && (
            <>
              {showNovoMes && <DialogReiniciar onConfirmar={handleNovoMes} onCancelar={() => setShowNovoMes(false)} saldoRestante={calcStats(state).saldoTotalRestante} />}
              {showNotif && <DialogNotificacoes onFechar={() => setShowNotif(false)} />}
              {showMenu && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }} onClick={() => setShowMenu(false)}>
                  <div role="dialog" aria-modal="true" className="pop-in" onClick={e => e.stopPropagation()} style={{ background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%', maxHeight: '92%', overflowY: 'auto' }}>
                    <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
                    <div style={{ fontSize: 14, fontWeight: 600, color: T.textTer, marginBottom: 12 }}>Opções</div>
                    {[
                      { label: 'Editar ciclo', sub: 'Mudar o valor ou as datas do ciclo atual', ico: '✏️', action: () => { setShowMenu(false); handleEditarCiclo(); }, danger: false },
                      { label: 'Novo ciclo', sub: 'Encerrar o ciclo atual e começar um novo', ico: '🔄', action: () => { setShowMenu(false); pedirNovoCiclo(); }, danger: false },
                      { label: 'Lembretes diários', sub: getNotifConfig().ativo ? 'Lembrete ativo' : 'Ativar notificações', ico: '🔔', action: () => { setShowMenu(false); setShowNotif(true); }, danger: false },
                      { label: 'Exportar dados', sub: 'Baixar backup completo em JSON', ico: '📤', action: () => { setShowMenu(false); handleExportarDados(); }, danger: false },
                      { label: 'Importar backup', sub: 'Restaurar dados de um arquivo JSON', ico: '📂', action: () => { setShowMenu(false); handleImportarDados(); }, danger: false },
                      ...(onTrazerDados ? [{ label: 'Trazer dados deste aparelho', sub: 'Levar para a sua conta o que já estava aqui', ico: '📦', action: onTrazerDados, danger: false }] : []),
                      ...(onModoDeUso ? [{ label: 'Modo de uso', sub: modo === 'com_outra_pessoa' ? 'Com outra pessoa' : modo === 'so_eu' ? 'Só eu' : 'Só você ou com outra pessoa', ico: '👥', action: onModoDeUso, danger: false }] : []),
                      { label: 'Como funciona?', sub: 'Ver o tutorial do app', ico: '💡', action: () => { setShowMenu(false); handleVoltarParaOnboarding(); }, danger: false },
                      { label: 'Recomeçar do zero', sub: 'Apaga tudo e vai para o início', ico: '🗑️', action: () => { setShowMenu(false); openRecomecarDialog(); }, danger: true },
                      ...(onSair ? [{ label: 'Sair', sub: 'Sair da sua conta neste aparelho', ico: '🚪', action: () => { setShowMenu(false); pedirSaida(); }, danger: false }] : []),
                    ].map((item, i) => (
                      <button key={i} onClick={item.action} style={{
                        width: '100%', padding: '14px 16px', borderRadius: 14, border: 'none',
                        background: item.danger ? T.redLight : T.bg,
                        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14,
                        marginBottom: 10, fontFamily: T.font, textAlign: 'left',
                      }}>
                        <span style={{ fontSize: 22, flexShrink: 0 }}>{item.ico}</span>
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: textoCor(item.danger ? T.red : T.text) }}>{item.label}</div>
                          <div style={{ fontSize: 12, color: T.textSec, marginTop: 2, lineHeight: 1.4 }}>{item.sub}</div>
                        </div>
                      </button>
                    ))}
                    <button onClick={() => setShowMenu(false)} aria-label="Fechar menu" style={{ width: '100%', height: 44, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>Fechar</button>
                  </div>
                </div>
              )}
              <Snackbar
                message={showRecusa ? undefined : snackbar?.message} /* cobriria a consequência de descartar */
                action={snackbar?.action}
                onAction={snackbar?.onAction}
              />
              {showConfirmRecomecar && (() => {
                const numCiclos = (state.ciclosAnteriores || []).length;
                return (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
                  <div role="dialog" aria-modal="true" className="pop-in" style={{ background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
                    <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
                    <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Tem certeza?</div>
                    <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.55, marginBottom: numCiclos > 0 ? 10 : 24 }}>
                      Todas as suas movimentações e histórico serão apagados permanentemente{sinc ? ', neste aparelho e na sua conta' : ''}. Essa ação não pode ser desfeita.
                    </div>
                    {numCiclos > 0 && (
                      <div style={{ background: T.redLight, border: `1px solid ${T.red}33`, borderRadius: 12, padding: '10px 14px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 16 }}>⚠️</span>
                        <span style={{ fontSize: 13, color: textoCor(T.red), fontWeight: 600, lineHeight: 1.4 }}>
                          Isso também vai apagar {numCiclos} ciclo{numCiclos > 1 ? 's' : ''} anterior{numCiclos > 1 ? 'es' : ''} arquivado{numCiclos > 1 ? 's' : ''}. Considere exportar seus dados antes.
                        </span>
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <button
                        onClick={recomecarCountdown <= 0 ? handleRecomecarDoZero : undefined}
                        disabled={recomecarCountdown > 0}
                        style={{
                          width: '100%', height: 54, borderRadius: T.r16, border: 'none',
                          background: recomecarCountdown > 0 ? '#94A3B8' : T.red,
                          color: '#fff', fontSize: 16, fontWeight: 800,
                          fontFamily: T.font, cursor: recomecarCountdown > 0 ? 'not-allowed' : 'pointer',
                          boxShadow: recomecarCountdown > 0 ? 'none' : '0 8px 20px rgba(216,36,50,0.28)',
                          transition: 'background 0.3s',
                        }}>
                        {recomecarCountdown > 0 ? `Aguarde ${recomecarCountdown}s…` : 'Sim, apagar tudo'}
                      </button>
                      <button onClick={closeRecomecarDialog} style={{
                        width: '100%', height: 44, borderRadius: T.r14, border: 'none',
                        background: 'none', cursor: 'pointer',
                        color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font,
                      }}>Cancelar</button>
                    </div>
                  </div>
                </div>
                );
              })()}
              {showRecusa && envio?.bloqueada && <JanelaRecusa envio={envio} antesDeSeguir={showRecusa === 'ciclo'} onTentar={handleReenviar} onDescartar={handleDescartar} onFechar={() => setShowRecusa(false)} />}
              {showTerminar && onTerminarDeTrazer && <JanelaTerminarDeTrazer texto={showTerminar} onTerminar={onTerminarDeTrazer} onFechar={() => setShowTerminar(null)} />}
              {janelaSair}
              {importPending && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
                  <div role="dialog" aria-modal="true" className="pop-in" style={{ background: T.card, borderRadius: '20px 20px 0 0', padding: '6px 20px 32px', width: '100%' }}>
                    <div style={{ width: 36, height: 4, borderRadius: 100, background: T.sep, margin: '12px auto 20px' }} />
                    <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 8 }}>Restaurar backup?</div>
                    <div style={{ fontSize: 14, color: T.textSec, lineHeight: 1.55, marginBottom: 16 }}>
                      Os dados atuais serão substituídos pelo backup{sinc ? ', também os que estão na sua conta, em todos os aparelhos' : ''}. Considere exportar primeiro se quiser guardar o histórico atual.
                    </div>
                    <div style={{ background: T.blueLight, border: `1px solid ${T.blue}33`, borderRadius: 12, padding: '10px 14px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 16 }}>📂</span>
                      <span style={{ fontSize: 13, color: textoCor(T.blue), fontWeight: 600, lineHeight: 1.4 }}>
                        {(importPending.transacoes || []).length} lançamentos · {(importPending.ciclosAnteriores || []).length} ciclos anteriores
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <button onClick={handleConfirmarImport} style={{ width: '100%', height: 52, borderRadius: T.r16, border: 'none', background: T.green, color: '#fff', fontSize: 16, fontWeight: 800, fontFamily: T.font, cursor: 'pointer' }}>
                        Restaurar backup
                      </button>
                      <button onClick={() => setImportPending(null)} style={{ width: '100%', height: 44, borderRadius: T.r14, border: 'none', background: 'none', cursor: 'pointer', color: T.textSec, fontSize: 14, fontWeight: 600, fontFamily: T.font }}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <input ref={importInputRef} type="file" accept=".json" onChange={handleImportFile} style={{ display: 'none' }} />
            </>
          )}
    </div>
  );

  if (faltaConta) return <TelaEspera T={T} onTentar={() => window.location.reload()} />;
  if (isMobile) return appContent;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <AndroidDevice width={390} height={844} dark={false}>
        {appContent}
      </AndroidDevice>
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
    case 'app':         return <ErrorBoundary key={chave} chave={chave} uid={uid}><App chave={chave} sinc={sinc} onSair={aoSair} onFaltaConta={recomecar} trocandoCicloRef={trocandoCicloRef} modo={modo} onModoDeUso={pedir('modo')} onTrazerDados={oferta && pedir('trazer')} onTerminarDeTrazer={oferta?.interrompida ? pedir('trazer') : undefined} avisoTrocarCiclo={avisoAntesDeTrocarCiclo(oferta)} avisoImportarBackup={avisoAntesDeImportarBackup(oferta, podeDesistirDe === uid)} /></ErrorBoundary>;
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

ReactDOM.createRoot(document.getElementById('root')).render(
  supabase
    ? <ErrorBoundary><PortaoDeSessao /></ErrorBoundary>
    : <ErrorBoundary chave={SK}><App /></ErrorBoundary>
);

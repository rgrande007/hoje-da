// Peças comuns ao app (main.jsx) e à área Casa (src/casa/): contas pequenas, datas, campos, janelas e desenhos.
// Nunca importa de main.jsx nem de src/casa/: quem usa é que importa daqui.
import React from 'react';
import { createPortal } from 'react-dom';
import { comAlfa, T } from './tokens.js';

export { T, textoCor, comAlfa } from './tokens.js';

// A cor de um valor. Vale para o app inteiro, e nunca vai sozinha: `comSinal`, uma palavra ou um ícone diz o mesmo.
// Dinheiro que entrou (> 0) ou saiu (< 0). Medida (cota, planejado, restante) não entra nem sai: fica em T.text, sem sinal.
export const corDoDinheiro = v => emCentavos(v) > 0 ? T.greenText : emCentavos(v) < 0 ? T.redText : T.text;
// O que sobra (> 0) ou falta (< 0): o número do dia, o resultado da conta e do ciclo
export const corDoSaldo = v => emCentavos(v) < 0 ? T.vinho : corDoDinheiro(v);

// Elementos clicáveis que não são <button> também respondem a Enter/Espaço (teclado, leitor de tela)
export const aoTeclar = fn => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } };

// ─── Utilitários ──────────────────────────────────────────────────────────────
// Menos de meio centavo é zero, sem sinal (o Intl escreveria "-R$ 0,00").
export const fmt = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(v) < 0.005 ? 0 : v);
// Com sinal e sem espaço: "−R$ 18,50", "+R$ 50,00"; zero fica sem sinal
export const comSinal = v => emCentavos(v) === 0 ? fmt(0) : `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))}`;
export const semMais = v => emCentavos(v) < 0 ? comSinal(v) : fmt(v);
export const fmtDate    = d => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
export const diaCurto   = (d, comAno) => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(comAno && { year: 'numeric' }) });
export const diaPorExtenso = d => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
export const fmtDateKey = d => { const dt = new Date(d); return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`; };

// O "hoje" de tudo o que aparece na tela: conta, data, gastos do dia, gráficos e textos mudam juntos, só quando o App
// confere a data (useDiaDoApp). O que é gravado usa a hora real. Fora do App (testes, telas de entrada), é o do relógio.
let diaDoApp = null;
export function hojeDoApp() {
  return diaDoApp ? new Date(diaDoApp + 'T12:00:00') : new Date();
}
// Até a próxima conferência, em ms: logo depois da meia-noite, ou em 5 minutos (um relógio pode atrasar ou dormir com o aparelho)
function esperaDoDia(agora) {
  const meiaNoite = new Date(agora);
  meiaNoite.setHours(24, 0, 1, 0);
  return Math.min(300000, meiaNoite - agora);
}
// Confere a data na volta ao app, no toque, na tecla e pelo relógio, que só anda com o app à vista. Virou o dia: o App redesenha.
export function useDiaDoApp() {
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

export function fmtDateLabel(dateStr) {
  const hoje = hojeDoApp(); hoje.setHours(0,0,0,0);
  const ontem = new Date(hoje); ontem.setDate(ontem.getDate() - 1);
  const d = new Date(dateStr); d.setHours(0,0,0,0);
  if (d.getTime() === hoje.getTime()) return 'Hoje';
  if (d.getTime() === ontem.getTime()) return 'Ontem';
  const diff = (hoje.getTime() - d.getTime()) / 86400000;
  if (diff < 7) return d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^\w/, c => c.toUpperCase());
  return fmtDate(dateStr);
}
// O dia de uma lista: o número em destaque e o nome ao lado, com o mês quando não é o de hoje ("28", "Segunda, dez")
export function diaDaLista(data) {
  const d = new Date(data), hoje = hojeDoApp(), perto = fmtDateLabel(data);
  if (perto === 'Hoje' || perto === 'Ontem') return { numero: d.getDate(), nome: perto };
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '').replace(/^./, c => c.toUpperCase());
  const mes = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return { numero: d.getDate(), nome: d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear() ? semana : `${semana}, ${mes}` };
}
const HORA_CURTA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }); // uma só: criar o formato é o que demora, e a lista escreve centenas
export const fmtTime    = d => HORA_CURTA.format(new Date(d));

// Lançamentos de outro dia ficam ao meio-dia exato (o meio-dia impede que o fuso empurre a data
// para o dia vizinho). Nesses, não existe horário real para mostrar.
export function temHoraReal(iso) {
  const d = new Date(iso);
  return !(d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0);
}
// Data gravada num lançamento: hoje guarda o horário real; outro dia fica ao meio-dia.
export function dataLancamentoISO(dateKey, agora = new Date()) {
  if (!dateKey || dateKey === fmtDateKey(agora)) return agora.toISOString();
  return new Date(dateKey + 'T12:00:00').toISOString();
}
// Ao editar: se o dia não mudou, mantém o horário original do lançamento.
export function dataEditadaISO(originalISO, dateKey, agora = new Date()) {
  if (originalISO && dateKey === fmtDateKey(originalISO)) return originalISO;
  return dataLancamentoISO(dateKey, agora);
}

// Valor digitado → número. Aceita "1.500,00", "1500,00", "1.500" (milhar) e "1500.00" (ponto decimal).
export function parseValorBR(texto) {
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
export function valorDeTexto(texto) {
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
export const novoId = () => (typeof crypto !== 'undefined' && crypto.randomUUID)
  ? crypto.randomUUID()
  : 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

// O formato sai da largura da janela; `baixo` é a janela com pouca altura (celular deitado).
export function decidirLayout(largura, altura) {
  return { formato: largura >= 1200 ? 'largo' : largura >= 768 ? 'trilho' : 'celular', baixo: altura > 0 && altura < 560 };
}

export function useLayout() {
  const medir = () => ({ largura: window.innerWidth, altura: window.innerHeight });
  const [medida, setMedida] = React.useState(medir);
  React.useEffect(() => {
    const aoMudar = () => setMedida(medir());
    window.addEventListener('resize', aoMudar);
    return () => window.removeEventListener('resize', aoMudar);
  }, []);
  return { ...decidirLayout(medida.largura, medida.altura), ...medida };
}

// ─── Háptico + Sonoro ─────────────────────────────────────────────────────────
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx || _audioCtx.state === 'closed') {
    _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return _audioCtx;
}

export function haptic(type = 'light') {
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
export const GRUPOS = [
  { id: 'essencial', label: 'Essencial', emoji: '🧺' },
  { id: 'desejos',   label: 'Desejos',   emoji: '✨' },
];
export const CATS = [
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
// As da Casa. Entram nas listas só com ela (CATS_DA_CASA), mas getCat conhece todas: um gasto pode mudar de área.
// Sem `cor`: nenhuma tela usa a cor da categoria.
const CATS_NOVAS = [
  { id: 'mercado',    label: 'Mercado',    emoji: '🛒', grupo: 'essencial' },
  { id: 'aluguel',    label: 'Aluguel',    emoji: '🔑', grupo: 'essencial' },
  { id: 'luz',        label: 'Luz',        emoji: '💡', grupo: 'essencial' },
  { id: 'agua',       label: 'Água',       emoji: '💧', grupo: 'essencial' },
  { id: 'internet',   label: 'Internet',   emoji: '📶', grupo: 'essencial' },
  { id: 'faxina',     label: 'Faxina',     emoji: '🧹', grupo: 'essencial' },
  { id: 'manutencao', label: 'Manutenção', emoji: '🛠️', grupo: 'essencial' },
];
export const getCat = id => CATS.find(c => c.id === id) || CATS_NOVAS.find(c => c.id === id) || CATS.find(c => c.id === 'outros');

// Com a Casa, "Ver todas" traz as 18 nesta ordem; as sete primeiras já aparecem no lançamento. Alimentação e Moradia
// ficam no fim, porque se confundem com Mercado e Aluguel.
export const CATS_DA_CASA = [
  'mercado', 'comer_fora', 'transporte', 'saude', 'luz', 'lazer', 'assinaturas',
  'aluguel', 'agua', 'internet', 'pets', 'manutencao', 'faxina', 'vestuario', 'educacao', 'alimentacao', 'moradia', 'outros',
].map(getCat);
export const PRIMEIRAS_CATS = CATS_DA_CASA.slice(0, 7);

// De quem costuma ser um gasto desta categoria: 'casa' ou 'meu'. A regra é da Casa (ver regrasCasa.js).
export { areaSugerida as areaDaCategoria } from './dados/regrasCasa.js';

// Uma escolha guardada que não faz falta: aparelho que recusa a leitura é como se não houvesse nenhuma
export function lerPreferencia(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

// ─── Lógica central ───────────────────────────────────────────────────────────
export function getStatusDiario(stats, { gastosHoje = 0, ratioMargem = 0 } = {}) {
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
      frase: 'Os próximos dias são a chance de equilibrar.',
      nivel: 'vermelho',
    };
  }

  // Ciclo encerrado com saldo positivo
  if (stats.cicloEncerrado) {
    const noPlano = ratioMargem >= 0.25 || margem === 0; // zero: sem sobra e sem falta, como no fechamento
    const pillName  = ratioMargem >= 1.5 ? 'Com folga' : noPlano ? 'No plano' : 'Apertado';
    const nivelName = ratioMargem >= 1.5 ? 'verde'     : noPlano ? 'azul'     : 'amarelo';
    return {
      titulo: 'Ciclo encerrado',
      pill: pillName,
      frase: 'Ciclo encerrado dentro do plano. Confira o resumo e inicie o próximo.',
      nivel: nivelName,
    };
  }

  // Estado 2 — saldo ok, mas cota do dia ultrapassada (usou folga acumulada)
  if (cotaDiaExcedida) {
    const noPlano = ratioMargem >= 0.25 || margem === 0; // zero: sem sobra e sem falta, como no fechamento
    const pillName  = ratioMargem >= 1.5 ? 'Com folga' : noPlano ? 'No plano' : 'Apertado';
    const nivelName = ratioMargem >= 1.5 ? 'verde'     : noPlano ? 'azul'     : 'amarelo';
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

// ─── Ícones em traço ──────────────────────────────────────────────────────────
export const ICONES = {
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
  noAlvo: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></>,
  alerta: <><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.4v.1" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 7.5h.01" /></>,
  carteira: <><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10.5h18" /><path d="M15.5 15h2" /></>,
  disco: <><path d="M5 3h11l3 3v15H5z" /><path d="M8 3v5h7V3" /><rect x="8" y="13" width="8" height="5" rx="1" /></>,
  copiar: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>,
  pasta: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
};
export function Icone({ nome, tamanho = 24, cor = 'currentColor', traco = 2 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={traco}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[nome]}</svg>
  );
}

// ─── Primitivos UI ────────────────────────────────────────────────────────────
// A folha: caixa branca lisa sobre o papel.
export function Card({ children, style = {}, className = '' }) {
  return <div className={className} style={{ background: T.card, borderRadius: T.rG, overflow: 'hidden', boxShadow: T.sombra, ...style }}>{children}</div>;
}

// O alto da folha principal da tela (uma só por tela), em gradiente. Sem largura, `direita` desce para a linha de baixo.
// `numero`: o dia, em algarismos grandes; `titulo` e `apoio`: ao lado dele; `direita`: na ponta.
// `children`: o rótulo e o número principal, que ficam na cor junto com o cabeçalho; sem eles, é só a faixa do período.
// `inteira`: não há nada embaixo. `falta`: o dinheiro acabou, e o gradiente é o de vinho. `calmo`: numa janela, claro. O texto é o de `color`: branco sólido, ou escuro no `calmo`.
// O número principal que abre a conta dele, no Hoje e na Casa. Sem `onAbrir`, só o número.
export function NumeroQueAbre({ onAbrir, style, children }) {
  if (!onAbrir) return <div style={style}>{children}</div>;
  return (
    <button type="button" onClick={onAbrir} aria-haspopup="dialog" aria-description="Ver como chegamos aqui" style={{
      width: '100%', minHeight: T.toque, padding: 0, display: 'flex', alignItems: 'center', gap: 12, border: 'none', borderRadius: T.rP, background: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer', ...style,
    }}>
      <span style={{ flex: '1 1 0', minWidth: 0 }}>{children}</span>
      <span aria-hidden="true" style={{ width: 36, height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: T.rP, boxShadow: T.contornoNaCor }}><Icone nome="dir" tamanho={20} /></span>
    </button>
  );
}
export const LARGURA_DA_SETA = 48; // o que a seta tira do número

export function CabecalhoDaFolha({ numero = null, titulo, apoio = null, direita = null, falta = false, calmo = false, respiro = '12px 20px 16px', inteira = false, children = null }) {
  return (
    <div style={{ flexShrink: 0, borderRadius: inteira ? T.rG : `${T.rG}px ${T.rG}px 0 0`, background: calmo ? T.marcaClara : falta ? T.gradFalta : T.gradFolha, color: calmo ? T.text : '#FFFFFF' }}>
      <div style={{ minHeight: 60, padding: '8px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', boxShadow: children && !calmo ? T.linhaNaCor : 'none' }}>
        <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
          {numero !== null && <span style={{ flexShrink: 0, fontFamily: T.fonteNumero, fontSize: T.nCabecalho, fontWeight: 800, lineHeight: 0.74, letterSpacing: '-0.012em', fontKerning: 'none' }}>{numero}</span>}
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px' }}>{titulo}</span>
            {apoio && <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '18px' }}>{apoio}</span>}
          </span>
        </span>
        {direita && <span style={{ flexShrink: 0, fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px' }}>{direita}</span>}
      </div>
      {children && <div style={{ padding: respiro }}>{children}</div>}
    </div>
  );
}

// A faixa amarela, de borda a borda no meio da folha. `lado`: o respiro lateral dela.
export function FaixaDaFolha({ lado = 20, children }) {
  return <div style={{ flexShrink: 0, minHeight: 44, margin: `0 -${lado}px`, padding: `8px ${lado}px`, display: 'flex', alignItems: 'center', background: T.margem, color: T.margemTexto, fontSize: T.fTexto, lineHeight: '20px' }}><span>{children}</span></div>;
}

// Valor em dinheiro numa lista ou coluna: sinal, cor e algarismos da mesma largura. `valor` < 0 saiu, > 0 entrou.
export const VALOR_EM_COLUNA = { fontVariantNumeric: 'tabular-nums lining-nums', letterSpacing: '-0.02em', whiteSpace: 'nowrap', textAlign: 'right' };
export function Dinheiro({ valor, style = {} }) {
  return <span style={{ ...VALOR_EM_COLUNA, flexShrink: 0, fontWeight: T.pesoValor, color: corDoDinheiro(valor), ...style }}>{comSinal(valor)}</span>;
}

// Quanto do tamanho cabe em `livre`, com letra ampliada. Começa inteiro e só diminui, em no máximo quatro passos: a largura real
// não acompanha a letra com exatidão, então cada passo é medido (`larguraEm`), e nenhum volta atrás.
export function parteQueCabe(livre, larguraEm) {
  let parte = 1;
  for (let passo = 0; passo < 4 && livre > 0; passo++) {
    const larguraDele = larguraEm(parte);
    if (larguraDele <= livre + 4) break;
    parte = Math.max(0.1, Math.min(parte - 0.01, Math.floor(parte * livre / larguraDele * 100) / 100));
  }
  return parte;
}

// Troca o tamanho e deixa a medida em dia. Com a letra ampliada, o Chrome só passa a letra nova para a tela no desenho seguinte, e
// a largura lida aqui seria a de antes: tirar a caixa da tela e pôr de volta faz a conta na hora.
export function trocarParte(caixa, parte) {
  if (caixa.style.getPropertyValue('--parte') === String(parte)) return;
  const { display } = caixa.style;
  caixa.style.setProperty('--parte', parte);
  caixa.style.display = 'none';
  void caixa.offsetWidth;
  caixa.style.display = display;
}

// O valor em algarismos grandes e estreitos, com "R$" e o sinal menores. Um por tela.
// `maximo`: um dos tokens `n*`; `largura`: a que ele tem para caber. `menos`: quanto perder na mesma proporção (o recorte da tela), em CSS.
// Com a letra aumentada no aparelho a conta não basta: ele é medido, e diminui até caber na caixa.
// `comMais`: escreve o sinal também no que entra. `falado`: o que o leitor de tela diz no lugar do número. `depois`: logo após os centavos
export function NumeroGrande({ valor, maximo, largura, cor = corDoSaldo(valor), menos = null, comMais = false, falado = semMais(valor), depois = null, texto = null, style = {} }) {
  const n = texto ? Math.min(maximo, Math.floor(largura / (texto.length * 0.4))) : tamanhoDoNumeroGrande(comMais ? -Math.abs(valor) : valor, maximo, largura);
  const sinal = emCentavos(valor) < 0 ? '−' : comMais && emCentavos(valor) > 0 ? '+' : '';
  const [inteiro, centavos] = fmt(Math.abs(valor)).replace(/^R\$\s*/, '').split(',');
  const ref = React.useRef(null);
  // A medida vai direto para a tela, sem estado: medir de novo dá sempre o mesmo resultado e nunca pede outro desenho
  React.useLayoutEffect(() => {
    const numero = ref.current, caixa = numero.parentElement;
    const por = parte => trocarParte(caixa, parte);
    const medir = () => {
      por(1);
      por(parteQueCabe(caixa.clientWidth, parte => { por(parte); return numero.offsetWidth; }));
    };
    medir();
    const olheiro = new ResizeObserver(medir);
    olheiro.observe(numero);
    olheiro.observe(caixa);
    return () => olheiro.disconnect();
  }, [valor, texto, n]);
  const tamanho = menos ? `(${n}px - ${menos} * ${(n / largura).toFixed(4)})` : `${n}px`;
  return (
    <div style={{ minWidth: 0, fontFamily: T.fonteNumero, fontSize: `calc(${tamanho} * var(--parte, 1))`, fontWeight: 800, lineHeight: 0.74, letterSpacing: '-0.012em', fontKerning: 'none', whiteSpace: 'nowrap', color: cor, padding: '0.03em 0 0.1em', marginLeft: '-0.02em', ...style }}>
      <span style={SO_PARA_LEITOR}>{texto ?? falado}</span>
      <span ref={ref} aria-hidden="true" style={{ position: 'relative', display: 'inline-block' }}>{texto ?? <><span style={{ fontSize: T.nMoeda, letterSpacing: 0, marginRight: '0.143em' }}>{sinal}R$</span>{inteiro}<span style={{ fontSize: T.nCentavos }}><span style={{ margin: '0 0.035em 0 0.03em' }}>,</span>{centavos}</span>{depois}</>}</span>
    </div>
  );
}

// O alto das telas em que o título fica no papel, e a folha principal vem logo abaixo.
// `junto`: sem sobra em volta, para um formulário comprido caber no celular. `noLugar`: o que ocupa o lugar do título, que fica só para o leitor de tela.
export function TituloNoPapel({ titulo, tituloRef, onVoltar = null, direita = null, grande = false, junto = false, noLugar = null }) {
  const { formato } = useLayout();
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: direita ? 'wrap' : 'nowrap', gap: 4, minHeight: T.toque, boxSizing: 'content-box', padding: junto ? '4px 0' : `${formato === 'celular' ? 12 : 20}px 0 12px` }}>
      {onVoltar && (
        <button onClick={onVoltar} aria-label="Voltar" style={{
          width: T.toque, height: T.toque, flexShrink: 0, marginLeft: -12, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.linkNoFundo, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}><Icone nome="esq" /></button>
      )}
      <h1 ref={tituloRef} tabIndex={tituloRef && -1} style={noLugar ? SO_PARA_LEITOR : { flex: '1 1 0', minWidth: 'min-content', fontSize: grande ? T.fNumero : T.fTela, fontWeight: 800, lineHeight: grande ? 1.125 : '28px', letterSpacing: '-0.01em', color: T.text }}>{titulo}</h1>
      {noLugar && <div style={{ flex: '1 1 0', minWidth: 0 }}>{noLugar}</div>}
      {direita}
    </div>
  );
}

// Cabeçalho preso ao alto: repete o fundo da tela, que não rola, para o conteúdo passar por baixo sem emenda. Vai até as bordas da
// janela, onde o conteúdo é uma coluna ao centro: o gradiente é medido pela largura.
export const CABECALHO_PRESO = { position: 'sticky', top: -1, zIndex: 10, flexShrink: 0, margin: '0 calc(50% - 50vw)', padding: '1px calc(50vw - 50%) 0', background: T.fundo };

// `abaixo`: faixa presa junto com o cabeçalho (continua à vista quando a tela rola).
// Preso 1px acima da borda: com a rolagem entre dois pixels, o conteúdo aparecia numa fresta em cima dele.
export function ScreenHeader({ title, tituloRef, onBack, abaixo, junto, noLugar }) {
  return (
    <header style={CABECALHO_PRESO}>
      <div style={{ padding: '0 16px' }}><TituloNoPapel titulo={title} tituloRef={tituloRef} onVoltar={onBack} junto={junto} noLugar={noLugar} /></div>
      {abaixo}
    </header>
  );
}

// O aviso de baixo ({ message, action, onAction }), para a janela aberta mostrá-lo dentro dela.
export const AvisoAtual = React.createContext(null);

// O botão da conta só guarda o foco de quem ficou sem lugar: a tela que souber de um melhor ainda pode levá-lo (`semFoco`).
let comFocoEmprestado = null;
function emprestarFoco(botao) {
  if (!botao) return;
  botao.focus();
  comFocoEmprestado = botao;
  botao.addEventListener('blur', () => { comFocoEmprestado = null; }, { once: true });
}
export const semFoco = () => [null, document.body, comFocoEmprestado].includes(document.activeElement);

// Toda sobreposição do app: folha embaixo no celular, janela ao centro nos outros formatos. Esc, X e clique
// fora chamam `onFechar`; quem abriu decide se fecha.
// `titulo`: o <h2> do alto (sem ele, `rotulo` é o nome lido). `aoLado`: o que fica entre ele e o X. `abaixo`: faixa presa sob o título.
// `rodape`: botões presos embaixo. `variante` 'lado': fora do celular, janela pequena ao lado do trilho.
// O filho com `data-foco-inicial` recebe o foco ao abrir; sem ele (ou desativado), o X.
// `onTecla`: as teclas apertadas em qualquer lugar da janela, menos o Esc. `avisoNoTitulo`: o aviso fica por cima do título, ao lado do X, e não do conteúdo.
export function Janela({ titulo, rotulo, avisoNoTitulo = false, onFechar, onTecla, variante = 'folha', largura = 480, aoLado = null, abaixo = null, rodape = null, children }) {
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
      if (!quemAbriu.isConnected) emprestarFoco(document.querySelector('[data-botao-da-conta]'));
    };
  }, []);

  const folha = formato === 'celular';
  const lado = variante === 'lado' && !folha;
  const respiro = lado ? 16 : folha ? 20 : 28;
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
          ? { left: 'calc(92px + env(safe-area-inset-left))', right: 'auto', bottom: 'calc(16px + env(safe-area-inset-bottom))', width: 348, maxHeight: 'calc(100dvh - 32px - env(safe-area-inset-top) - env(safe-area-inset-bottom))', borderRadius: T.rG }
          : { top: 0, margin: 'auto', width: `min(${largura}px, 100vw - 48px)`, height: 'fit-content', maxHeight: baixo ? '100%' : 'calc(100% - 48px)', borderRadius: T.rG }),
      }}>
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: `${folha || baixo || lado ? 12 : 20}px ${respiro}px 8px` }}>
          {titulo && <h2 id={idTitulo} style={{ flex: 1, minWidth: 0, fontSize: folha || lado ? T.fTitulo : T.fTela, fontWeight: 800, lineHeight: 1.25, letterSpacing: -0.4 }}>{titulo}</h2>}
          {aoLado}
          <button ref={fecharRef} onClick={onFechar} aria-label="Fechar" style={{
            width: T.toque, height: T.toque, flexShrink: 0, marginLeft: 'auto', border: 'none', borderRadius: T.rP,
            background: T.bgAlt, color: T.textSec, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}><Icone nome="fechar" tamanho={20} /></button>
        </div>
        {/* Por cima do texto, logo abaixo do título e da faixa `abaixo` (por isso o `order`): sem altura, não tira nenhum botão
            do lugar. Preso, para continuar à vista quando o painel inteiro rola */}
        <div style={{ position: 'sticky', top: 8, zIndex: 1, order: avisoNoTitulo ? -1 : 1, flexShrink: 0, height: 0, padding: `0 ${respiro + (avisoNoTitulo ? T.toque + 12 : 0)}px 0 ${respiro}px` }}>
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

// Botão de janela, em toda a largura: `principal` é a ação da janela (em gradiente), `secundario` tem contorno, `fundo` é cheio
// (texto branco: use um tom de texto), e sem nada disso é só texto.
export function BotaoDeJanela({ principal = false, secundario = false, fundo = principal ? T.marcaTexto : secundario ? T.card : 'none', cor = fundo === 'none' || secundario ? T.marcaTexto : '#FFFFFF', children, ...resto }) {
  return (
    <button {...resto} style={{
      width: '100%', minHeight: fundo === 'none' ? T.toque : 56, flexShrink: 0, padding: '8px 16px', border: 'none', borderRadius: fundo === 'none' ? T.rP : T.rM,
      background: fundo, boxShadow: secundario ? T.contorno : 'none', color: cor, cursor: resto.disabled ? 'not-allowed' : 'pointer', fontFamily: T.font, lineHeight: 1.25,
      fontSize: fundo === 'none' ? T.fTexto : T.fForte, fontWeight: fundo === 'none' ? 700 : 800,
    }}>{children}</button>
  );
}

// ─── Foto de quem está usando ─────────────────────────────────────────────────
// Foto, inicial do nome ou, sem conta, a engrenagem. `tamanho` é o diâmetro do círculo. `pessoa.cor`: a da pessoa na Casa ({ fundo, texto }).
export function Avatar({ pessoa, tamanho = 44 }) {
  const [fotoQueFalhou, setFotoQueFalhou] = React.useState(null); // o endereço: outra foto ganha nova chance
  const falhou = Boolean(pessoa?.foto_url) && fotoQueFalhou === pessoa.foto_url;
  const { tipo, url, inicial } = avatarDaPessoa(pessoa, falhou);
  const circulo = { width: tamanho, height: tamanho, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' };
  if (tipo === 'foto') return <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFotoQueFalhou(url)} style={{ ...circulo, objectFit: 'cover', background: T.bgAlt }} />;
  if (tipo === 'inicial') return <span aria-hidden="true" style={{ ...circulo, background: pessoa.cor?.fundo ?? T.marca, color: pessoa.cor?.texto ?? '#FFFFFF', fontFamily: T.font, fontSize: tamanho < T.toque ? T.fForte : T.fTitulo, fontWeight: 800, lineHeight: 1 }}>{inicial}</span>;
  return <span style={circulo}><Icone nome="engrenagem" /></span>;
}

// Abre "Conta e ajustes". O alvo nunca é menor que 44×44, mesmo com o círculo menor.
export function BotaoDaConta({ pessoa, onAbrir, tamanho = 44, cor = T.secNoFundo }) {
  return (
    <button onClick={onAbrir} data-botao-da-conta aria-label={pessoa ? 'Conta e ajustes' : 'Ajustes'} style={{
      width: Math.max(tamanho, T.toque), height: Math.max(tamanho, T.toque), flexShrink: 0, padding: 0, border: 'none', borderRadius: '50%',
      background: 'none', color: cor, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <Avatar pessoa={pessoa} tamanho={tamanho} />
    </button>
  );
}

// ─── Movimento ────────────────────────────────────────────────────────────────
// As animações ficam em estilos.css; aqui está o que decide se elas tocam.
const JA_TOCARAM = new Set();
// Uma animação que termina toca uma vez por abertura do app: `chave` diz qual. A resposta não muda enquanto o componente
// estiver na tela, então desenhar de novo não a recomeça, nem voltar à aba.
export function useUmaVez(chave) {
  const [toca] = React.useState(() => !JA_TOCARAM.has(chave));
  React.useEffect(() => { JA_TOCARAM.add(chave); }, []);
  return toca;
}
// fim de useUmaVez

// O primeiro passo: um anel atrás de "Gastei!" enquanto não há lançamento. Acaba sozinho ou no primeiro toque ou tecla.
export function AnelDoBotao({ chave }) {
  const toca = useUmaVez(chave);
  const [parou, setParou] = React.useState(false);
  React.useEffect(() => {
    if (!toca || parou) return;
    const parar = () => setParou(true);
    window.addEventListener('pointerdown', parar);
    window.addEventListener('keydown', parar);
    return () => { window.removeEventListener('pointerdown', parar); window.removeEventListener('keydown', parar); };
  }, [toca, parou]);
  return <span aria-hidden="true" className={`anel${toca && !parou ? ' anel-do-botao' : ''}`} style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: T.rM, background: T.marca, pointerEvents: 'none' }} />;
}

// Um desenho (nunca texto) que sobe e desce 4 px, duas vezes, e para
export function Flutua({ chave, children }) {
  return <div className={useUmaVez(chave) ? 'flutua' : undefined}>{children}</div>;
}

// O valor chegou ao limite: treme uma moldura em volta dele, e o número fica parado
export function TremorDaMoldura({ raio = T.rP }) {
  return <span aria-hidden="true" className="shake" style={{ position: 'absolute', inset: '-4px -6px', borderRadius: raio, border: `4px solid ${T.marcaMedia}`, pointerEvents: 'none' }} />;
}

// Uma barra dos gráficos de dias: desliza para cima dentro da coluna, com o pedaço acima da cota em `T.acento`, separado por um fio.
// `h`: altura da barra; `altura`: a do gráfico; `linha`: a da cota; `maxima`: a largura.
export function BarraDoDia({ h, altura, linha, cor, passou, escolhida, maxima = 40 }) {
  const alto = Math.min(T.rColuna, h), acima = Math.max(3, h - linha - 2);
  const borderRadius = `${alto}px ${alto}px 0 0`;
  return (
    <div className="desenho" style={{ position: 'relative', width: '100%', maxWidth: maxima, height: altura, margin: '0 auto' }}>
      {escolhida && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, borderRadius, boxShadow: `0 0 0 3px ${comAlfa(T.marca, '59')}` }} />}
      <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
        <div style={{ height: '100%', overflow: 'hidden', borderRadius, background: cor, transform: `translateY(${altura - h}px)`, transition: 'transform 0.4s ease' }}>
          {passou && <div style={{ height: acima, borderBottom: `2px solid ${T.card}`, boxSizing: 'content-box', background: T.acento }} />}
        </div>
      </div>
    </div>
  );
}

// O dia escolhido num gráfico de barras. O mouse mostra ao passar, o toque ao tocar (de novo, ou fora do gráfico, fecha) e o
// teclado pelo foco; Esc fecha. `areaRef`: a do gráfico, a mesma a cada desenho (o balão se mede por ela). `diaEm(evento)` diz o dia do ponto, ou null. `clicar` devolve o dia que o mouse pediu para abrir.
export function useDiaEscolhido(areaRef, diaEm) {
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
export function BalaoDoDia({ areaRef, centro, coluna, acima = 0, resumo, dica = null }) {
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
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${comAlfa('#FFFFFF', '33')}`, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: nivel === 1 ? 4 : 8 }}>
            {itens.map(t => (
              <div key={t.id}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 8px' }}>{/* com letra ampliada o valor desce, em vez de sair do balão */}
                  <span>{t.emoji}</span>
                  <span style={{ flex: '1 1 96px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.nome}</span>
                  <span style={{ flexShrink: 0, marginLeft: 'auto', fontWeight: 700 }}>{fmt(t.valor)}</span>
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
export function ColunaEscolhida() {
  return <div style={{ position: 'absolute', inset: 0, borderRadius: `${T.rP}px ${T.rP}px 0 0`, background: comAlfa(T.marca, '14') }} />;
}

// Etiqueta de estado: `cor` é o preenchimento do estado (T.green, T.yellow, T.red ou T.noPlano), ou 'passou'. Cor, ícone e palavra dizem o mesmo.
export const ETIQUETAS = {
  [T.green]: { fundo: T.greenLight, texto: T.greenText, icone: 'ok' },
  [T.noPlano]: { fundo: T.marcaClara, texto: T.marcaTexto, icone: 'noAlvo' },
  [T.yellow]: { fundo: T.yellowLight, texto: T.yellowText, icone: 'alerta' },
  [T.red]: { fundo: T.redLight, texto: T.redText, icone: 'cima' },
  passou: { fundo: T.vinho, texto: '#FFFFFF', icone: 'fechar' }, // cheia, só quando o dinheiro acabou
};
// Sobre o gradiente o número é sempre branco, e quem diz o estado é a etiqueta: as que pedem atenção ficam mais fortes
const ETIQUETAS_NA_COR = {
  [T.yellow]: { fundo: T.yellow, texto: T.lancarTexto },
  passou: { fundo: '#FFFFFF', texto: T.vinho },
};
export function EtiquetaDeEstado({ cor, icone, naCor = false, children }) {
  const { fundo, texto, icone: doEstado } = { ...(ETIQUETAS[cor] || ETIQUETAS[T.noPlano]), ...(naCor && ETIQUETAS_NA_COR[cor]) };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, minHeight: 28, padding: '0 12px 0 8px', borderRadius: T.rPilula,
      background: fundo, color: texto, fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px', whiteSpace: 'nowrap',
    }}>
      <Icone nome={icone || doEstado} tamanho={16} traco={2.6} />
      {children}
    </span>
  );
}

// Nome de um campo, escrito em cima dele
export const ROTULO_DE_CAMPO = { display: 'block', marginBottom: 8, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.25, color: T.textSec };

// O valor num campo de texto de verdade, para teclado físico: os dígitos entram pelos centavos, como no teclado desenhado
// `gasto`: o que sai é vermelho com −; o que entra, verde com +
export function CampoDeValor({ value, gasto, onChange, onConfirmar }) {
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
      position: 'relative', height: 84, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 4, background: T.card, cursor: 'text',
      border: `2px solid ${T.marcaTexto}`, borderRadius: T.rM, outlineOffset: -2, color: Number(raw) ? corDoDinheiro(gasto ? -1 : 1) : T.textSec,
      fontFamily: T.fonteNumero, fontSize: T.nJanela, fontWeight: 800,
    }}>
      {noLimite && <TremorDaMoldura raio={T.rM} />}
      <span aria-hidden="true" style={{ alignSelf: 'flex-end', fontSize: T.nMoeda, lineHeight: '68px' }}>{Number(raw) ? (gasto ? '−' : '+') : ''}R$</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <input
          ref={inputRef}
          className="campo-interno"
          data-foco-inicial
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={gasto ? 'Valor do gasto' : 'Valor da entrada'}
          placeholder="0,00"
          value={raw ? (Number(raw) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}
          onChange={({ nativeEvent, target }) => aplicar(entrouDeUmaVez(nativeEvent) ? valorColado(nativeEvent.data ?? target.value, raw) : valorDigitado(target.value, raw))}
          onPaste={e => { e.preventDefault(); aplicar(valorColado(e.clipboardData.getData('text'), raw)); }}
          onSelect={manterNoFim}
          onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); onConfirmar(); } }}
          style={{
            display: 'block', width: '100%', height: 72, padding: 0, border: 'none', background: 'none', color: 'inherit',
            fontSize: 'inherit', fontWeight: 'inherit', letterSpacing: '-0.012em', fontFamily: 'inherit',
          }}
        />
      </div>
      {noLimite && (
        <span role="status" style={{ flexShrink: 0, fontFamily: T.font, fontSize: T.fPeq, fontWeight: 700, color: T.yellowText }}>O valor máximo é R$ 99.999,99</span>
      )}
    </div>
  );
}

// ─── Planejar ─────────────────────────────────────────────────────────────────
// Um valor em reais, opcional, lido como o "Valor do ciclo": "150" são R$ 150,00. Enter passa para o campo seguinte.
export function CampoDoPlanejado({ nome, valor, onMudar, focoInicial }) {
  const [focado, setFocado] = React.useState(false);
  const [texto, setTexto] = React.useState(null); // o que a pessoa digitou; antes disso, o campo acompanha `valor`, que pode chegar de outro aparelho
  const inputRef = React.useRef(null);
  const entrouRef = React.useRef(false);
  const intocado = focado && texto === null;
  React.useEffect(() => { if (intocado) inputRef.current.select(); }, [intocado, valor]); // digitar põe outro no lugar
  return (
    <div className="campo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
      minWidth: 124, height: 48, flexShrink: 0, marginLeft: 'auto', padding: '0 12px', display: 'flex', alignItems: 'center', gap: 4, cursor: 'text',
      border: `1px solid ${T.campo}`, borderRadius: T.rP, background: T.card, outlineOffset: -1,
    }}>
      <span aria-hidden="true" style={{ flexShrink: 0, fontSize: T.fPeq, fontWeight: 600, color: T.textSec }}>R$</span>
      <input
        ref={inputRef}
        className="campo-interno"
        size={1} /* com `fieldSizing`, o campo cresce com o valor */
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
        style={{ flex: '1 1 auto', fieldSizing: 'content', minWidth: 0, height: 44, padding: 0, border: 'none', background: 'none', color: T.text, textAlign: 'right', fontSize: T.fForte, fontWeight: 700, fontFamily: T.font }}
      />
    </div>
  );
}

// ─── Teclado numérico reutilizável ────────────────────────────────────────────
// `raw` é o valor em centavos, como texto; `limite` avisa que não cabe mais dígito
export function aplicarTecla(raw, tecla) {
  if (tecla === '⌫') return { raw: raw.slice(0, -1), limite: false };
  if (tecla === 'C') return { raw: '', limite: false };
  if (!/^[0-9]$/.test(tecla)) return { raw, limite: false };
  if (raw.length >= 7) return { raw, limite: true };
  return { raw: raw + tecla, limite: false };
}

// Onde está o foco: num campo de digitar, numa escolha já marcada (`data-escolha`: o Enter confirma o
// lançamento em vez de acioná-la de novo; numa ainda não marcada, ele a marca), em algo que o Enter aciona ou em nada
export function focoDoElemento(el) {
  if (!el) return 'livre';
  const semTexto = ['button', 'submit', 'reset', 'checkbox', 'radio', 'file'];
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return 'campo';
  if (el.tagName === 'INPUT' && !semTexto.includes(el.type)) return 'campo';
  if (el.dataset && 'escolha' in el.dataset) return el.getAttribute?.('aria-pressed') === 'false' ? 'botao' : 'escolha';
  return el.tabIndex >= 0 ? 'botao' : 'livre';
}

// O que uma tecla do teclado físico faz no valor; null = a tecla não é nossa
export function teclaDoValor({ key, ctrlKey, metaKey, altKey, repeat }, foco) {
  if (ctrlKey || metaKey || altKey) return null;
  if (key === 'Escape') return 'voltar';
  if (foco === 'campo') return null;
  if (key === 'Backspace') return '⌫';
  if (key === 'Enter') return (foco === 'livre' || foco === 'escolha') && !repeat ? 'confirmar' : null;
  return /^[0-9]$/.test(key) ? key : null;
}

// `junto`: um pouco mais baixo, para um formulário com mais perguntas caber no celular
export function MoneyInput({ value, gasto, onChange, onConfirmar, onVoltar, junto = false }) {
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
  const valor = (gasto ? -cents : cents) / 100;
  const pad = ['1','2','3','4','5','6','7','8','9', raw.length > 0 ? 'C' : '','0','⌫'];

  return (
    <div role="group" aria-label={gasto ? 'Valor do gasto' : 'Valor da entrada'} style={{ background: T.card, borderRadius: T.rG, boxShadow: T.sombra, padding: junto ? '8px 12px 12px' : '16px 12px 12px' }}>
      <div aria-live="polite" style={{ position: 'relative', padding: '4px 0' }}>
        {noLimite && <TremorDaMoldura />}
        <NumeroGrande valor={valor} comMais maximo={T.nValor} largura={Math.min(largura, 560) - 72} cor={cents > 0 ? corDoDinheiro(valor) : T.textSec}
          falado={cents > 0 ? `${gasto ? 'Gasto' : 'Entrada'} de ${fmt(cents / 100)}` : fmt(0)} style={{ textAlign: 'center' }}
          depois={<span className="cursor-do-valor" style={{ position: 'absolute', left: '100%', top: 0, width: 2, height: '0.74em', marginLeft: 4, borderRadius: T.rPilula, background: T.marca }} />} />
      </div>
      {noLimite && (
        <div role="status" style={{ marginTop: 4, textAlign: 'center', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', color: T.yellowText }}>
          O valor máximo é R$ 99.999,99
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
        {pad.map((k, i) => (
          <button key={i} onClick={() => k && pressKey(k)} disabled={!k} aria-hidden={!k || undefined}
            aria-label={k === '⌫' ? 'Apagar último dígito' : k === 'C' ? 'Limpar valor' : undefined} style={{
            height: junto ? 44 : 46, borderRadius: T.rP, border: k ? `1px solid ${T.borda}` : 'none',
            background: k === '⌫' ? T.bgAlt : k ? T.card : 'none', color: T.text,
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
// `nota`: ao lado do rótulo
export function NativeDatePicker({ label, value, onChange, minValue, maxValue, emLinha = false, curto = false, nota = null, erro = null, botaoRef }) {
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
  const dayNum = d ? String(d.getDate()).padStart(2, '0') : '--';
  const weekday = d
    ? (() => { const w = d.toLocaleDateString('pt-BR', { weekday: 'long' }); return w.charAt(0).toUpperCase() + w.slice(1); })()
    : 'Selecione uma data';
  const fullDate = d
    ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
    : 'Toque para selecionar';
  const perto = value ? fmtDateLabel(value + 'T12:00:00') : '';
  const dia = ['Hoje', 'Ontem'].includes(perto) ? perto : weekday.slice(0, 3);
  const emUmaLinha = d ? `${dia}, ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : weekday;

  const emUmaPalavra = !d || dia === perto ? dia : `${dia}, ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
  const escrito = curto ? emUmaPalavra : emLinha ? emUmaLinha : `${weekday}, ${fullDate}`; // o nome começa pelo que se vê

  return (
    <div style={{ position: 'relative' }}>{/* o campo invisível rola junto com o que está à vista */}
      {!curto && <div style={{ ...ROTULO_DE_CAMPO, display: 'flex', justifyContent: 'space-between', gap: 8 }}>{label}{nota && <span style={{ color: T.marcaTexto }}>{nota}</span>}</div>}
      <div ref={botaoRef} role="button" tabIndex={0} aria-label={`${escrito}. ${label}${curto ? `: ${fullDate}` : ''}`} aria-describedby={erro?.id} onClick={openPicker} onKeyDown={aoTeclar(openPicker)} style={{
        minHeight: 52, padding: '8px 12px', borderRadius: T.rP, background: T.card, border: `1px solid ${T.campo}`,
        display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
        boxShadow: isFocused ? `0 0 0 3px ${T.marca}` : 'none', // o foco está no campo invisível
        ...((curto || emLinha) && { minHeight: 48, gap: 8, ...(perto !== 'Hoje' && { background: T.marcaClara, borderColor: T.marcaTexto }) }), // outro dia se destaca
        ...(curto && { justifyContent: 'center' }),
      }}>
        {curto ? <>
          <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="agenda" tamanho={20} /></span>
          <span style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, whiteSpace: 'nowrap', color: T.marcaTexto }}>
            {emUmaPalavra}
          </span>
        </> : emLinha ? <>
          <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="agenda" tamanho={20} /></span>
          <span style={{ flex: 1, minWidth: 0, fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4, color: T.text }}>{emUmaLinha}</span>
          <span style={{ display: 'flex', flexShrink: 0, color: T.textTer }}><Icone nome="baixo" tamanho={20} /></span>
        </> : <>
          <span style={{ minWidth: 32, flexShrink: 0, fontFamily: T.fonteNumero, fontSize: T.nLista, fontWeight: 800, lineHeight: 1, color: T.text }}>{dayNum}</span>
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
        tabIndex={-1}
        aria-hidden="true" // quem abre o calendário é o botão: pelo Tab, digitar aqui mudaria a data sem nada à vista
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

// Link no alto de um cartão ("Ver análise"): 44 de altura sem empurrar o título.
export const LINK_DE_CARTAO = {
  minHeight: T.toque, minWidth: T.toque, margin: '-12px 0', padding: 0, flexShrink: 0, border: 'none', background: 'none', cursor: 'pointer',
  fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto, textAlign: 'right',
};

// O que o gráfico não diz por escrito. `itens`: [nome, desenho]; com `background` é um quadrado, sem ele uma linha.
export function LegendaDoGrafico({ itens }) {
  return (
    <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
      {itens.map(([rotulo, desenho]) => (
        <div key={rotulo} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>
          <span aria-hidden="true" style={{ flexShrink: 0, ...(desenho.background ? { width: 12, height: 12, borderRadius: T.rQuadro } : { width: 16 }), ...desenho }} />
          {rotulo}
        </div>
      ))}
    </div>
  );
}

// Molde dos avisos do painel: ícone num quadrado, título, texto e, em `children`, os botões.
export function CartaoDeAviso({ icone, corDoIcone = T.marcaTexto, titulo, texto, corDoTexto = T.textSec, children }) {
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: titulo ? 'flex-start' : 'center', textAlign: 'left' }}>
        <div aria-hidden="true" style={{ width: 24, flexShrink: 0, color: corDoIcone, display: 'flex', justifyContent: 'center' }}>{icone}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {titulo && <div style={{ fontSize: T.fForte, fontWeight: 800, lineHeight: 1.25, color: T.text }}>{titulo}</div>}
          <div style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.45, color: corDoTexto, marginTop: titulo ? 4 : 0 }}>{texto}</div>
        </div>
      </div>
      {children && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>{children}</div>}
    </Card>
  );
}

export function BotaoDeAviso({ principal = false, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      minHeight: T.toque, padding: '0 16px', borderRadius: T.rP, border: 'none', boxShadow: principal ? 'none' : T.contorno, cursor: 'pointer',
      background: principal ? T.marcaTexto : T.card, color: principal ? '#FFFFFF' : T.marcaTexto, fontSize: T.fTexto, fontWeight: 800, fontFamily: T.font,
    }}>{children}</button>
  );
}

// Aviso que é um botão inteiro: só o molde aparece. O anel de foco vai por dentro: o cartão pode estar sobre a faixa do topo.
export const BOTAO_DE_CARTAO = { display: 'block', width: '100%', padding: 0, border: 'none', borderRadius: T.rG, background: 'none', cursor: 'pointer', fontFamily: T.font, outlineOffset: -4 };

// Largura de um elemento, medida na tela; `inicial` vale até a primeira medida.
export function useLarguraNaTela(inicial) {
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
export function useAlturaLivre(cresce, minimo) {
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

// Um segundo "voltar" sem tocar na página sai do app (o Chrome não deixa segurar): o navegador confirma antes.
export function useSegurarSaida(porSalvar) {
  React.useEffect(() => {
    if (!porSalvar) return;
    const segurar = e => { e.preventDefault(); e.returnValue = true; }; // returnValue: navegadores mais antigos
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [porSalvar]);
}

export const BOTAO_DA_PERGUNTA = {
  minHeight: T.toque, padding: '0 16px', borderRadius: T.rP, border: 'none', color: '#FFFFFF',
  fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
};

export const BOTAO_CONTINUAR = { ...BOTAO_DA_PERGUNTA, background: T.card, color: T.marcaTexto, boxShadow: T.contorno };
export const BOTAO_DESCARTAR = { ...BOTAO_DA_PERGUNTA, background: T.redText };

// "Sair sem salvar?", sob o título do lançamento e do "Editar ciclo"
export function PerguntaDeSaida({ texto, emJanela, role, children }) {
  // Quase sem altura, a janela rola inteira: a pergunta, no alto, precisa voltar à vista
  const perguntaRef = React.useRef(null);
  React.useEffect(() => { perguntaRef.current.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={perguntaRef} role={role} className="fade-in" style={{
      background: T.yellowLight, color: T.yellowText, padding: `8px ${emJanela ? 28 : 16}px`,
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    }}>
      <span style={{ flex: '1 0 auto', maxWidth: '100%', fontSize: T.fTexto, fontWeight: 700 }}>{texto}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' }}>{children}</div>
    </div>
  );
}

// Só para o leitor de tela.
export const SO_PARA_LEITOR = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' };

// ─── Snackbar ─────────────────────────────────────────────────────────────────
export const TEMPO_AVISO_COM_ACAO = 7000; // com botão, dá tempo de ler e tocar

// `distancia`: quanto o aviso fica acima do fundo da tela. Sem ela (dentro de uma janela), quem o contém decide o lugar.
// `topo`: no formulário, a que altura ele começa, por cima do conteúdo (nada muda de lugar sob o dedo).
// `atrasDeJanela`: há uma janela aberta, que mostra o aviso dentro dela (ver AvisoAtual); este fica vazio.
export function Snackbar({ message: texto, action, onAction, distancia, topo, naDireita, aoLadoDaSeta, atrasDeJanela }) {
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
        ...(aoLadoDaSeta && { left: 48, right: 16, width: 'auto', margin: 0 }),
      }),
    } : undefined}>
      <span role="status" style={{ fontSize: T.fTexto, color: '#FFFFFF', fontWeight: 500, flex: 1, padding: message ? '8px 0' : 0 }}>{message}</span>
      {message && action && (
        <button onClick={() => { tocouRef.current = { id: onAction() }; }} style={{
          background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0,
          fontSize: T.fTexto, fontWeight: 800, color: T.margem, fontFamily: T.font, padding: '0 4px',
          minWidth: 44, minHeight: 44,
        }}>{action}</button>
      )}
    </div>
  );
}

// ─── Grupos e planejado por categoria ─────────────────────────────────────────
// Informam; nunca entram na conta do "Disponível hoje". Recebem o estado ou uma lista de lançamentos.
export const emCentavos = valor => Math.round((Number(valor) || 0) * 100);

// O grupo de uma categoria: o que a pessoa escolheu ou o de início. Null em "Outros".
export function grupoDaCategoria(id, gruposCategorias) {
  const { grupo = null } = getCat(id);
  return grupo && (gruposCategorias?.[id] ?? grupo);
}

// O gasto de uma categoria contra o planejado dela, em reais, ou null sem planejado. `uso`: a parte já usada (1 é tudo).
export function contaDoPlanejado(gasto, planejado) {
  const p = emCentavos(planejado), g = emCentavos(gasto);
  return p > 0 ? { planejado: p / 100, resta: Math.max(0, p - g) / 100, acima: Math.max(0, g - p) / 100, uso: g / p } : null;
}

// O que falta ou passou, sem julgar; encerrado o ciclo, é passado.
export function textoDoPlanejado({ resta, acima }, encerrado = false) {
  if (acima > 0) return `${fmt(acima)} acima`;
  if (resta === 0) return 'planejado todo usado';
  return encerrado ? `sobraram ${fmt(resta)}` : `ainda dá ${fmt(resta)}`;
}

// O planejado à vista no resumo, em "Hoje" e na aba Casa: as categorias mais perto do planejado primeiro, até `limite` linhas,
// e nunca uma linha só escondida. `categorias`: [{ id, gasto, planejado }], em reais; sem planejado, a categoria não entra.
export function planejadoAVista(categorias, limite = 3) {
  const todas = categorias.map(c => ({ ...c, conta: contaDoPlanejado(c.gasto, c.planejado) })).filter(c => c.conta)
    .sort((a, b) => b.conta.uso - a.conta.uso || b.conta.planejado - a.conta.planejado);
  const aVista = todas.length <= limite + 1 ? todas.length : limite;
  return { linhas: todas.slice(0, aVista), mais: todas.length - aVista };
}

// "Planejado por categoria", no pé do cartão de resumo: o mesmo bloco, com o mesmo nome, em "Hoje" e na aba Casa.
// Sem nada planejado, diz para que serve, com a palavra que as pessoas procuram ("limite"). Só informa: nada aqui muda o número do dia.
// `emLinha`: no computador, onde a altura é contada, uma linha só: a categoria mais perto do planejado, ou o nome do bloco.
export function PlanejadoAVista({ categorias, exemplo, encerrado = false, limite = 3, emLinha = false, rotulo = 'Planejar por categoria', onPlanejar, style }) {
  const { linhas, mais } = planejadoAVista(categorias, limite);
  if (emLinha) {
    const [primeira] = linhas, cat = primeira && getCat(primeira.id);
    return (
      <section aria-label="Planejado por categoria" style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: T.fPeq, lineHeight: '20px', color: T.text, ...style }}>
        {primeira
          ? <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span aria-hidden="true">{cat.emoji} </span><strong style={{ fontWeight: 700 }}>{cat.label}:</strong> {textoDoPlanejado(primeira.conta, encerrado)}{primeira.conta.acima > 0 && ' do planejado'}</span>
          : <strong style={{ fontWeight: 700 }}>Planejado por categoria</strong>}
        <button type="button" aria-label={rotulo} onClick={onPlanejar} style={LINK_DE_CARTAO}>Planejar</button>
      </section>
    );
  }
  return (
    <section aria-label="Planejado por categoria" style={{ marginTop: 16, paddingTop: 12, borderTop: T.border, ...style }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
        <h3 style={{ fontSize: T.fForte, fontWeight: 800, lineHeight: '20px', color: T.text }}>Planejado por categoria</h3>
        <button type="button" aria-label={rotulo} onClick={onPlanejar} style={LINK_DE_CARTAO}>Planejar</button>
      </div>
      {linhas.length === 0 ? (
        <p style={{ marginTop: 4, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>Quer um limite para {exemplo}? Ponha um valor e veja aqui quanto ainda dá.</p>
      ) : (
        <ul style={{ listStyle: 'none', marginTop: 4 }}>
          {linhas.map(({ id, conta }) => {
            const cat = getCat(id), acima = conta.acima > 0;
            return (
              <li key={id} style={{ padding: '4px 0' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 8px', fontSize: T.fPeq, lineHeight: '20px', color: T.text }}>
                  <span aria-hidden="true">{cat.emoji}</span>
                  <span style={{ flex: '1 1 auto', fontWeight: 700 }}>{cat.label}</span>
                  <span style={{ ...VALOR_EM_COLUNA, fontWeight: acima ? 700 : 400 }}>{textoDoPlanejado(conta, encerrado)}</span>
                </div>
                <div aria-hidden="true" className="desenho" style={{ display: 'flex', height: 4, marginTop: 4, borderRadius: T.rPilula, background: T.marcaClara, overflow: 'hidden' }}>
                  <div className="desenho" style={{ width: `${(acima ? 1 / conta.uso : conta.uso) * 100}%`, background: T.marca }} />
                  {acima && <div className="desenho" style={{ flex: 1, background: T.acento }} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {mais > 0 && <p style={{ marginTop: 4, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>E mais {mais} em “Planejar”.</p>}
    </section>
  );
}

// Os gastos por grupo, na ordem de GRUPOS, cada um com o total e as categorias dele (com gasto, da maior para a menor;
// depois as que só têm planejado). "Outros" vem no fim, num grupo sem id. Grupo vazio não aparece.
export function gastosPorGrupo(transacoes, { planejadoCategorias, gruposCategorias } = {}) {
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
export function porcentagensDosGrupos(totais) {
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

// O que se digita num campo do planejado: o texto que fica nele e o valor. Null acima do limite, e o campo não muda.
export const LIMITE_DO_PLANEJADO = 999999.99;
export function planejadoDigitado(texto) {
  const digitado = texto.replace(/[^0-9,.]/g, '');
  const valor = parseValorBR(digitado);
  return valor > LIMITE_DO_PLANEJADO ? null : { texto: digitado, valor };
}

// Texto como a busca o compara: sem acento e em minúsculas ("farmacia" acha "Farmácia").
export function semAcento(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// A busca do Histórico: pela descrição, pela categoria ou pelo começo do valor ("61", "61,00", "R$ 1.234,5" ou "12.7").
export function combinaComBusca({ descricao, categoria, valor }, busca) {
  const procurado = semAcento(busca);
  if (!procurado || [descricao, categoria].some(texto => semAcento(texto).includes(procurado))) return true;
  const numero = procurado.replace(/^[-−+]?\s*(r\$)?\s*/, '');
  if (!/^\d[\d.,]*$/.test(numero)) return false;
  const digitado = numero.replace(/\.(?=\d{3}(\D|$))/g, '').replace('.', ',');
  return valor.toFixed(2).replace('.', ',').startsWith(digitado);
}

// Quantos lançamentos há numa lista e quanto somam, com gastos e entradas separados (em centavos na conta, para fechar).
export function somaDaLista(lista) {
  const somar = tipo => lista.filter(t => t.tipo === tipo).reduce((soma, t) => soma + Math.round(t.valor * 100), 0) / 100;
  return { quantos: lista.length, gastos: somar('gasto'), entradas: somar('extra') };
}

// "3 lançamentos · R$ 112,50"; com gastos e entradas juntos, os dois aparecem, para um não descontar do outro.
export function textoDaSoma({ quantos, gastos, entradas }) {
  const soma = gastos && entradas ? `${fmt(gastos)} em gastos · ${fmt(entradas)} em entradas` : fmt(gastos || entradas);
  return `${contar(quantos, 'lançamento', 'lançamentos')} · ${soma}`;
}

// ── Período de um ciclo ── Os dias são textos 'aaaa-mm-dd'; a conta é ao meio-dia local, longe da virada do dia.
export function somarDias(dia, n) {
  const d = new Date(dia + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return fmtDateKey(d);
}

export function diasEntre(de, ate) {
  return Math.round((new Date(ate + 'T12:00:00') - new Date(de + 'T12:00:00')) / 86400000);
}

// "1 ciclo anterior", "2 ciclos anteriores"
export function contar(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

// O campo de valor do computador guarda o mesmo `raw` do teclado desenhado (centavos, como texto, até 7 dígitos).
// Digitar: valem os dígitos que ficaram no campo, na ordem em que estão.
export function valorDigitado(texto, rawAnterior) {
  const raw = texto.replace(/\D/g, '').replace(/^0+/, '');
  // Um valor importado pode já passar do limite: apagar continua valendo
  return raw.length > 7 && raw.length >= rawAnterior.length ? { raw: rawAnterior, limite: true } : { raw, limite: false };
}

// Colar: o texto é um valor em reais, com ou sem centavos ("45" são R$ 45,00; "1 500", R$ 1.500,00). Em centavos, só o que
// se digita tecla a tecla. Sem um valor certo, o campo fica como estava.
export function valorColado(texto, rawAnterior) {
  const centavos = Math.round(valorDeTexto(texto) * 100);
  if (!centavos) return { raw: rawAnterior, limite: false };
  const raw = String(centavos);
  return raw.length > 7 ? { raw: rawAnterior, limite: true } : { raw, limite: false };
}

// Texto solto no campo, ditado ou posto de uma vez pela sugestão do teclado, sem o evento de colar: é lido do mesmo jeito.
export function entrouDeUmaVez({ inputType, data }) {
  return ['insertFromDrop', 'insertFromPaste', 'insertReplacementText'].includes(inputType) || (inputType === 'insertText' && data?.length > 1);
}

// A parte cheia de uma barra de progresso, do tamanho do trilho (que corta o que passa dele): ela desliza, sem mudar de tamanho.
export function parteDaBarra(parte) {
  return { height: '100%', borderRadius: T.rPilula, transform: `translateX(${(parte - 1) * 100}%)`, transition: 'transform 0.5s ease' };
}

// Tamanho de NumeroGrande: o maior que cabe em `larguraUtil`, na letra estreita e medida: em partes do tamanho, um algarismo ocupa 0,478, um ponto 0,234, a vírgula
// com os respiros 0,309, "R$" 0,488 e o sinal 0,205. Pela conta do algarismo médio, o tamanho não pula quando só o valor muda.
export function tamanhoDoNumeroGrande(valor, maximo, larguraUtil) {
  const centavos = emCentavos(valor), inteiro = String(Math.floor(Math.abs(centavos) / 100));
  const partes = 0.478 * inteiro.length + 0.234 * Math.floor((inteiro.length - 1) / 3) + 0.734 + 0.488 + (centavos < 0 ? 0.205 : 0);
  return Math.max(24, Math.min(maximo, Math.floor(larguraUtil / (partes - 0.03)))); // 0,03: o que o começo e o fim passam da caixa
}

// Alturas do gráfico da semana, em px. A linha da cota fica entre 1/3 e 2/3 de `altura`; um dia muito acima
// da cota comprime só o pedaço que passou, e o gráfico nunca sai do cartão.
export function escalaDaSemana(valores, cota, altura) {
  const maior = Math.max(...valores, cota, 1);
  const linha = cota > 0 ? Math.min(altura * 2 / 3, Math.max(altura / 3, altura * cota / maior)) : 0;
  const porReal = cota > 0 ? linha / cota : altura / maior;
  const acima = maior > cota ? Math.min(porReal, (altura - linha) / (maior - cota)) : porReal;
  return { linha, alturas: valores.map(v => v <= cota ? v * porReal : linha + (v - cota) * acima) };
}

// Nomes embaixo das barras de um ciclo inteiro. "Hoje" vem primeiro, depois as pontas e, onde sobra lugar, os dias
// de 5 em 5 (todos, num ciclo curto). `x` e `w` são a caixa do nome, em px.
export function eixoDosDias(dias, hoje, encerrado, largura) {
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
export function rotulosDasLinhas(linhas, { alturas, linha, dias, largura, altura }) {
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
          + (linhas.some(l => l.y > y - 3 && l.y < y + ALTO + 3) ? 200 : 0)
          + (postos.some(p => x < p.x + p.w + 4 && p.x < x + w + 4 && y < p.y + ALTO + 1) ? 1000 : 0);
        if (!melhor || custo < melhor.custo) melhor = { id, texto, x, y, w, custo };
      }
    }
    postos.push(melhor);
  }
  return postos;
}

// O dia (de 1 a `hoje`) da coluna em que o ponto caiu; num dia que falta, nenhum.
export function diaNoPonto(x, largura, dias, hoje) {
  if (!(largura > 0)) return null;
  const dia = Math.min(dias, Math.max(1, Math.floor(x / largura * dias) + 1));
  return dia <= hoje ? dia : null;
}

// Onde pôr o balão do dia escolhido, em px da janela: em cima do gráfico (`topo`) ou, sem lugar ali, embaixo (`pe`), sempre
// dentro da `tela`. Assim ele nunca cobre a barra do dia, "Cota" nem "Média". `cabe`: falso quando não há altura em nenhum
// dos dois; aí ele fica no lado maior, encostado na borda da tela.
export function lugarDoValor({ centro, w, h, topo, pe, tela, coluna = null, rotulos = [] }) {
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

// Um dia passou da cota? Em centavos, como os dois valores são escritos: as barras, as frases e o balão perguntam aqui.
export function passouDaCota(gasto, cota) {
  return emCentavos(gasto) > emCentavos(cota);
}

export const DICA_DO_BALAO = { mouse: 'Clique para abrir no Histórico', teclado: 'Enter abre no Histórico' };

// O mesmo resumo, falado
export function textoDoResumo({ valor, comparacao, itens, resto }) {
  const curto = nome => [...nome].length > 30 ? `${[...nome].slice(0, 29).join('').trimEnd()}…` : nome; // a descrição inteira fica no Histórico
  const compras = itens.map(t => `${curto(t.nome)}, ${fmt(t.valor)}${t.passou ? ', passou da cota aqui' : ''}`);
  return [[valor, comparacao].filter(Boolean).join(', '), ...compras, ...(resto > 0 ? [`e mais ${resto}`] : [])].join('. ');
}

// Sem altura para a lista: a compra que passou da cota ou, sem ela, a maior, e quantas ficaram de fora
export function resumoCurto({ itens, resto }) {
  const fica = itens.find(t => t.passou) ?? itens[0];
  return { itens: fica ? [fica] : [], resto: resto + Math.max(0, itens.length - 1) };
}

// Uma parte do total, como se lê ao lado do valor: um gasto que existe nunca é "0%".
export function porcentagem(parte, total) {
  const n = Math.round(parte / total * 100);
  return parte > 0 && n === 0 ? '<1%' : `${n}%`;
}

// Os cantos de cada parte de uma barra dividida em `n`: redondos nas pontas, quase retos nas emendas.
export function cantosDaParte(i, n) {
  const ponta = [i === 0, i === n - 1, i === n - 1, i === 0];
  return ponta.map(p => `${p ? T.rBarra : T.rEmenda}px`).join(' ');
}

// As três maiores compras do ciclo, da maior para a menor; com menos de cinco gastos a lista já diz tudo, e não há destaque.
export function maioresGastos(transacoes) {
  const gastos = transacoes.filter(t => t.tipo === 'gasto' && emCentavos(t.valor) > 0);
  return gastos.length < 5 ? [] : gastos.sort((a, b) => emCentavos(b.valor) - emCentavos(a.valor) || new Date(b.data) - new Date(a.data)).slice(0, 3);
}

// Onde escrever "Cota" e "Média" ao lado do gráfico, cada uma junto da própria linha: `y` é a base do texto (18 de altura).
// Com as linhas a menos de 4 px, `juntas`: só a da cota é desenhada, com um nome de cada lado, na ordem dos valores.
export function rotulosAoLado(cota, media) {
  const d = media - cota, longe = Math.abs(d) >= 26;
  if (Math.abs(d) < 4) return d > 0 ? { cota: cota - 22, media: cota + 4, juntas: true } : { cota: cota + 4, media: cota - 22, juntas: true };
  return d > 0 ? { cota: longe ? cota + 4 : cota - 22, media: media + 4, juntas: false } : { cota: cota + 4, media: longe ? media + 4 : media - 22, juntas: false };
}

// Gastos do ciclo por categoria, da maior para a menor, com os lançamentos de cada uma (o mais novo primeiro).
// Como no Histórico, uma categoria que não existe mais conta em "Outros".
export function gastosPorCategoria(transacoes) {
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

// O que desenhar no lugar da foto. Só `https`: o endereço vem da conta, não do app.
export function avatarDaPessoa(pessoa, fotoFalhou = false) {
  if (!pessoa) return { tipo: 'engrenagem' };
  const [letra = '?'] = (pessoa.nome || '').trim() || (pessoa.email || '').trim();
  const inicial = letra.toUpperCase();
  if (!fotoFalhou && /^https:\/\//.test(pessoa.foto_url)) return { tipo: 'foto', url: pessoa.foto_url, inicial };
  return { tipo: 'inicial', inicial };
}

export function emDuasPartes(largura) {
  return largura >= 1024;
}

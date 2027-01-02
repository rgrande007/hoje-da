import React from 'react';
import { flushSync } from 'react-dom';
import ReactDOM from 'react-dom/client';
import {
  AnelDoBotao, Avatar, AvisoAtual, BalaoDoDia, BarraDoDia, BOTAO_CONTINUAR, BOTAO_DA_PERGUNTA, BOTAO_DE_CARTAO, BOTAO_DESCARTAR, BotaoDaConta,
  BotaoDeAviso, BotaoDeJanela, CABECALHO_PRESO, CabecalhoDaFolha, CampoDeValor, CampoDoPlanejado, cantosDaParte, Card, CartaoDeAviso, CATS,
  ColunaEscolhida, combinaComBusca, comSinal, contaDoPlanejado, contar, corDoDinheiro, corDoSaldo, dataEditadaISO, dataLancamentoISO, diaCurto,
  diaDaLista, diaNoPonto, diaPorExtenso, diasEntre, DICA_DO_BALAO, Dinheiro, eixoDosDias, emCentavos, emDuasPartes, entrouDeUmaVez, escalaDaSemana,
  EtiquetaDeEstado, FaixaDaFolha, Flutua, fmt, fmtDate, fmtDateKey, fmtDateLabel, fmtTime, focoDoElemento, gastosPorCategoria, gastosPorGrupo, getCat,
  getStatusDiario, grupoDaCategoria, GRUPOS, haptic, hojeDoApp, Icone, Janela, LegendaDoGrafico, lerPreferencia, LINK_DE_CARTAO, maioresGastos,
  MoneyInput, NativeDatePicker, novoId, NumeroGrande, NumeroQueAbre, LARGURA_DA_SETA, parseValorBR, parteDaBarra, passouDaCota, PerguntaDeSaida, PlanejadoAVista, porcentagem, porcentagensDosGrupos,
  ROTULO_DE_CAMPO, rotulosAoLado, rotulosDasLinhas, ScreenHeader, semFoco, semMais, Snackbar, SO_PARA_LEITOR, somaDaLista, somarDias, tamanhoDoNumeroGrande,
  teclaDoValor, temHoraReal, TEMPO_AVISO_COM_ACAO, textoDaSoma, textoDoPlanejado, textoDoResumo, TituloNoPapel, useAlturaLivre, useDiaDoApp,
  useDiaEscolhido, useLarguraNaTela, useLayout, useSegurarSaida, useUmaVez, VALOR_EM_COLUNA, valorDeTexto,
} from './base.jsx';
import { AjustesDaCasa } from './casa/AjustesDaCasa.jsx';
import { contaEmTela, Contas, ContasQueSeRepetem, JanelasDasContas } from './casa/Contas.jsx';
import { JanelaConvidar, lerConviteCriado, TelaConvite } from './casa/Convite.jsx';
import { EscolherMes, FechamentoDoMes } from './casa/FechamentoDoMes.jsx';
import { AltoDaAba, AnaliseDaCasa, HistoricoDaCasa } from './casa/HistoricoEAnalise.jsx';
import { aprenderArea, criarLadoDoMeu, criarLancador, itemDaCasa, itemMeu, lerAprendidas, OS_DOIS, semOItem, semOsDaCasa } from './casa/lancar.js';
import { mesNaTela } from './casa/mesDaCasa.js';
import { useConectado } from './casa/MesDaCasa.jsx';
import { corDaPessoa, pessoasDaCasa } from './casa/Pessoas.jsx';
import { PlanejarACasa } from './casa/PlanejarACasa.jsx';
import { textoDaSaida } from './casa/saida.js';
import { TelaCasa } from './casa/TelaCasa.jsx';
import { JanelaExcluirDaCasa, TelaLancar } from './casa/TelaLancar.jsx';
import { criarApi, dadosDaConta, entrarComGoogle, sair, verificarAcesso } from './dados/api.js';
import { criarAtualizacao } from './dados/atualizacao.js';
import { apagarCopia, chaveEstado, chaveFila, chaveImportando, esquecerAba, guardarAba, guardarOrdem, lerAba, lerOrdens, usuarioSalvo } from './dados/cache.js';
import { casaGuardada, dadosDaCopia, lerCasaParaCopia, montarCopia, textoDaCasaNaCopia, textoDaCopiaGuardada } from './dados/copiaCasa.js';
import { chaveAreas, chaveCasa, chaveFilaCasa, limparCasaDeQuemSaiu, saiuDaCasa, soltarConviteCriado, tirarCopiasDeOutros } from './dados/casaChaves.js';
import { contarFilaDaCasa, sairDaCasa } from './dados/casaFila.js';
import { acompanhar, criarCasaSync, ouvirSinalDe, retratoComFila } from './dados/casaSync.js';
import { concluirEntrada, conviteGuardado, entrarPeloConvite, esquecerConvite, esquecerTentativa, lerQuemConvidou, pessoaParaCasa, receberConvite } from './dados/conviteRecebido.js';
import { conferirAcesso, decidirTela, faltaBaixar, proximaSituacao } from './dados/portao.js';
import { avisoAntesDeImportarBackup, avisoAntesDeTrocarCiclo, cicloAtualSeraEncerrado, desistirDeTrazer, lembrarModo, lerOferta, modoLembrado, podeDesistir, pularImportacao, salvarModo, textoDoErro, trazerDados } from './dados/primeiroAcesso.js';
import { abasDe, CASA_LIGADA, casaRespondeu, casaVisivel } from './dados/recursos.js';
import { conferirDeTemposEmTempos, avisoDeEnvio, avisoDeIgnorados, criarSincronizador, textoDoBloqueio } from './dados/sessaoSync.js';
import { hojeDaCasa, textoDosQueJaEstao } from './dados/regrasCasa.js';
import { prepararRestauracao } from './dados/sincronizar.js';
import { supabase } from './dados/supabase.js';
import { ContaAtual, EmDuasPartes, TelaEspera, TelaLogin, TelaSemAcessoAoServidor } from './telas/TelaLogin.jsx';
import { TelaModoUso } from './telas/TelaModoUso.jsx';
import { TelaTrazerDados } from './telas/TelaTrazerDados.jsx';
import { comAlfa, T } from './tokens.js';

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
  delete parsed.vez; // da gravação (ver sessaoSync.js)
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

// ─── Categorias ───────────────────────────────────────────────────────────────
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

// A frase do estado na folha do dia, ou null quando a etiqueta e a faixa já dizem tudo. Ela aparece quando algo pede atenção
// (apertado, saiu do plano, hoje passou da cota) e quando há o que contar (primeiro e último dia, ciclo encerrado).
function fraseDoDia(stats, status, gastosHoje) {
  const conta = stats.cicloEncerrado || status.nivel === 'amarelo' || status.nivel === 'vermelho' || passouDaCota(gastosHoje, stats.valorDiarioBase)
    || stats.diaAtual === 1 || stats.diasRestantes === 0;
  return conta ? status.frase : null;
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
  const folga    = Math.abs(sobra) <= 1 || stats.diasParaComecar > 0 ? 0 : sobra; // antes do começo não há dias anteriores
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

// O tamanho de cada pedaço da barra, em centavos inteiros. O gasto consome primeiro a cota e depois a margem.
// margemLivre + restante − excedente é sempre o "Disponível hoje".
function pedacosDoUso({ base, accBufferStart, gastosHoje, divida = 0 }) {
  const cota = emCentavos(base), margem = emCentavos(accBufferStart), gasto = emCentavos(gastosHoje);
  const margemUsada = Math.min(margem, Math.max(0, gasto - cota));
  return {
    margemLivre: (margem - margemUsada) / 100, margemUsada: margemUsada / 100, usado: Math.min(gasto, cota) / 100,
    restante: Math.max(0, cota - gasto) / 100, excedente: Math.max(0, emCentavos(divida) + gasto - cota - margem) / 100,
  };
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

// ─── Movimento ────────────────────────────────────────────────────────────────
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
  const parado = saidas.length === 0; // não há para onde ir: sem alça
  const naMao = arrasto?.id === id, serve = !!arrasto?.alvos.includes(id), alvo = arrasto?.alvo === id;
  const botao = { width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return (
    <div data-cartao={id} onPointerDown={organizando && !parado ? e => { if (e.pointerType === 'mouse' && !e.target.closest('[data-lado]')) onPegar(id, e); } : undefined}
      onAnimationEnd={e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('assenta'); }}
      style={organizando ? { position: 'relative', zIndex: naMao ? 2 : 'auto', minWidth: 0, display: 'flex', flexDirection: 'column', flex, cursor: parado ? 'default' : naMao ? 'grabbing' : 'grab', userSelect: 'none', WebkitUserSelect: 'none' } : { display: 'contents' }}>
      <div inert={organizando ? '' : undefined} style={{ display: 'contents' }}>{children}</div>
      {organizando && (
        <>
          {/* De onde ele saiu: fica parado enquanto o cartão anda */}
          {naMao && <div data-de-onde-saiu style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: T.rG, pointerEvents: 'none', border: `2px dashed ${T.marcaMedia}`, transform: 'translate(calc(-1 * var(--x, 0px)), calc(-1 * var(--y, 0px)))' }} />}
          {(serve || naMao) && <div style={{ position: 'absolute', inset: 0, borderRadius: T.rG, pointerEvents: 'none', border: `2px ${alvo || naMao ? 'solid' : 'dashed'} ${T.marca}`, background: alvo ? comAlfa(T.marca, '25') : 'none' }} />}
          <div role="group" aria-label={nome} style={{ position: 'absolute', top: 8, left: 8, right: 8, height: barra, padding: parado ? '0 12px' : '0 4px', borderRadius: T.rP, background: T.marcaClara, display: 'flex', alignItems: 'center' }}>
            {!parado && <button data-alca aria-label={`Mover ${nome}: arraste ou use as setas do teclado`} style={{ ...botao, cursor: 'inherit', touchAction: 'none' }}
              onPointerDown={e => { if (e.pointerType !== 'mouse') onPegar(id, e); }}
              onKeyDown={e => { const lado = LADOS.find(l => l[2] === e.key)?.[0]; if (!lado) return; e.preventDefault(); if (saidas.includes(lado)) onMover(id, lado); }}>
              <Icone nome="alca" tamanho={20} />
            </button>}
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
    <span aria-hidden="true" className="desenho" style={{ display: 'block', position: 'relative', width: 52, height: 28, flexShrink: 0, borderRadius: T.rPilula, background: ligada ? T.marcaTexto : T.textTer, transition: 'background 0.2s' }}>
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

// Quem tem uma Casa vê, nas abas do Meu, que o que é só dele continua só dele. `alto`: o título com a chave "Meu | Casa", no lugar do de sempre.
const SO_VOCE_VE = CASA_LIGADA && <span style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}><Icone nome="cadeado" tamanho={16} />Só você vê</span>;

// Quanto planejar para cada categoria, e de que grupo ela é. Tudo opcional, e nada aqui muda o "Disponível hoje".
// `onSalvar(inicial, plano)` devolve `false` se o aparelho não gravou: a janela fica, com o aviso dentro dela.
function JanelaPlanejar({ state, voltarRef, titulo = 'Planejar por categoria', onSalvar, onFechar }) {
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
    <div style={{ flexShrink: 0, margin: baixo ? '4px 0 8px' : `${perguntando ? 8 : 0}px ${computador ? 28 : 20}px 8px`, padding: '12px 16px', borderRadius: T.rP, background: T.marcaClara, color: T.tinta }}>
      <div aria-live="polite" aria-atomic="true" style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4 }}>
        Planejado: <strong style={{ fontSize: T.fTitulo, fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(total)}</strong> <span style={{ display: 'inline-block' }}>de {fmt(state.valorMensal)} do ciclo</span>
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
    <Janela titulo={titulo} onFechar={fechar} largura={duas ? 880 : 560} abaixo={<>{pergunta}{!baixo && resumo}</>} rodape={computador ? (
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        <button onClick={fechar} style={{ height: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto, fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer' }}>Cancelar</button>
        <div style={{ width: 200 }}><BotaoDeJanela principal onClick={salvar}>Salvar planejado</BotaoDeJanela></div>
      </div>
    ) : <BotaoDeJanela principal onClick={salvar}>Salvar planejado</BotaoDeJanela>}>
      {baixo && resumo}
      <p style={{ margin: '4px 0 8px', fontSize: T.fPeq, lineHeight: 1.5, color: T.textSec }}>Preencha só o que quiser acompanhar. Vale para este ciclo e os próximos.</p>
      {/* Em duas colunas, a ordem de leitura desce a primeira e depois a segunda */}
      <div style={{ display: 'grid', columnGap: 40, ...(duas ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoFlow: 'column', gridTemplateRows: `repeat(${Math.ceil(CATS.length / 2)}, auto)` } : { gridTemplateColumns: 'minmax(0, 1fr)' }) }}>
        {CATS.map((c, i) => (
          <div key={c.id} role="group" aria-label={c.label} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', minHeight: 60, padding: '8px 0', borderTop: i % (duas ? Math.ceil(CATS.length / 2) : CATS.length) ? T.border : 'none' }}>
            <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, fontSize: T.fTela, lineHeight: 1, textAlign: 'center' }}>{c.emoji}</span>
            <div style={{ flex: '1 1 0', minWidth: 'min-content' }}>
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

// ═══════════════════════════════════════════════════════════════
// TELA 1 — Configuração
// ═══════════════════════════════════════════════════════════════
// `anterior`: o último ciclo encerrado, de onde saem a duração e o início sugeridos; undefined no primeiro ciclo.
// `sugerido`: o valor que já vem no campo, ou o que só é oferecido (ver valorSugerido).
// `emJanela`: "Editar ciclo" fora do celular, em duas colunas numa Janela. O App decide.
function TelaConfig({ emJanela = false, voltarRef, onIniciar, saldoAnterior = 0, onCancelar = null, initialConfig = null, anterior, sugerido = { valor: 0, oferta: 0 }, conta = null }) {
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

  const { formato, largura, altura, baixo } = useLayout();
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

  const cartao = emJanela ? {} : { background: T.card, borderRadius: T.rG, boxShadow: T.sombra, padding: 20, marginBottom: duas ? 0 : 16 };
  const tituloDeCartao = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text };
  const cabecaDeCartao = { marginBottom: 12 };
  const aviso = { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: T.rP, fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4 };

  const estiloDoBotao = {
    border: 'none', borderRadius: T.rM, cursor: 'pointer',
    background: podeIniciar ? T.marcaTexto : T.bgAlt, color: podeIniciar ? '#FFFFFF' : T.textSec,
    fontSize: T.fForte, fontWeight: 800, fontFamily: T.font,
  };

  const cartaoDoValor = (
  <div style={cartao}>
    <div style={cabecaDeCartao}>
      <h2 style={tituloDeCartao}>Valor do ciclo</h2>
      {!emJanela && <div style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.4 }}>Quanto você pode gastar no dia a dia, até o fim do ciclo.</div>}
    </div>
    <div className="campo valor-do-ciclo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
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
    {/* Só para quem nunca teve ciclo */}
    {!anterior && !temSaldoAnterior && !initialConfig && (
      <p style={{ marginTop: 12, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>
        <strong style={{ fontWeight: 700, color: T.text }}>Como chegar nesse valor:</strong> o que você recebe, menos o que já tem destino: aluguel, contas e o que vai guardar.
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
      <div id="falta-o-valor" style={{ marginTop: 12, fontSize: T.fTexto, fontWeight: 700, color: T.redText }}>
        Digite o valor do ciclo
      </div>
    ) : !isFocused && valor === 0 && (
      <div style={{ marginTop: 12, fontSize: T.fPeq, color: T.textSec }}>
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

  // A folha do resultado aparece quando o valor é preenchido; em duas partes o lugar dela já está lá.
  // A cota é medida: não entra nem sai, e fica na cor do texto
  const doPeriodo = duas ? diaPorExtenso : diaCurto, noDia = dia => doPeriodo(dia + 'T12:00:00');
  const larguraDaPrevia = emJanela ? 320 : duas ? Math.min(largura * 0.45 - 96, 560) : Math.min(largura, 560) - 72;
  const soma = [['Valor do ciclo', fmt(valor), T.text], [saldoAnterior > 0 ? 'Saldo anterior' : 'Débito anterior', comSinal(saldoAnterior), corDoDinheiro(saldoAnterior)], ['Total do ciclo', fmt(totalEfetivo), T.text]];
  const linhasDaSoma = temSaldoAnterior && valor > 0 && soma.map(([nome, quanto, cor], i) => (
    <div key={nome} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0 12px', padding: '8px 0', borderTop: i === 2 ? `2px solid ${T.text}` : i > 0 ? T.border : 'none', color: i === 2 ? T.text : T.textSec, fontWeight: i === 2 ? 700 : 400 }}>
      {nome}<strong style={{ ...VALOR_EM_COLUNA, marginLeft: 'auto', fontWeight: 700, color: cor }}>{quanto}</strong>
    </div>
  ));
  const doPeriodoAoFim = `${noDia(dataInicio)} a ${noDia(dataFim)}`;
  const numeroDaCota = <NumeroGrande valor={valorDiario} cor="inherit" maximo={duas ? T.nPainel : T.nJanela} largura={larguraDaPrevia} style={{ marginTop: duas ? 24 : 12, marginBottom: 4 }} />;
  const temResultado = !dividaMaiorQueValor && !fimAntesDoInicio;
  const previa = temResultado && valor > 0 && (
    <section aria-label="Sua cota diária" className="pop-in" style={{ marginBottom: 16, borderRadius: T.rG, overflow: 'hidden', background: T.card, boxShadow: emJanela ? T.sombra : T.sombraFolha, fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>
      <CabecalhoDaFolha calmo={emJanela} titulo={doPeriodoAoFim} direita={noPlural}>Você tem por dia{numeroDaCota}</CabecalhoDaFolha>
      {linhasDaSoma && <div style={{ padding: '8px 20px' }}>{linhasDaSoma}</div>}
    </section>
  );
  // Em duas partes o resultado ocupa a metade de cor, na altura toda. Sem valor não há cota: ela mostra o período escolhido
  const resultado = duas && temResultado && (
    <section aria-label="Sua cota diária" style={{ fontSize: T.fTitulo, lineHeight: '24px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', marginBottom: 32, paddingBottom: 12, boxShadow: T.linhaNaCor, fontSize: T.fTexto, fontWeight: 700 }}>{doPeriodoAoFim}{valor > 0 && <span>{noPlural}</span>}</div>
      {valor > 0 ? <>Você tem por dia{numeroDaCota}</> : <>
        Seu ciclo
        <NumeroGrande valor={0} texto={noPlural} cor="inherit" maximo={T.nPainel} largura={larguraDaPrevia} style={{ marginTop: 24, marginBottom: 24 }} />
        A sua cota diária aparece aqui
      </>}
      {linhasDaSoma && <Card style={{ marginTop: 24, padding: '8px 20px', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{linhasDaSoma}</Card>}
    </section>
  );

  const avisoDeCurto = dias < 3 && !fimAntesDoInicio && (
    <div style={{ ...aviso, marginTop: 12, background: T.yellowLight, color: T.yellowText }}>
      <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
      <span>Ciclo muito curto ({noPlural}). Verifique as datas.</span>
    </div>
  );

  const cartaoDoPeriodo = (
  <div style={cartao}>
    <div style={cabecaDeCartao}>
      <h2 style={tituloDeCartao}>Período do ciclo</h2>
      {!emJanela && <div style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.4 }}>Ex: do dia que você recebe até o próximo.</div>}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8, marginBottom: emJanela ? 12 : 16 }}>
      {atalhos.map(([id, nome], i) => {
        const marcado = selectedChip === id;
        return (
          <button key={id} aria-pressed={marcado} onClick={() => { const { inicio, fim } = periodoDoAtalho(id, hoje, initialConfig && dataInicio); setDataInicio(inicio); setDataFim(fim); haptic('light'); setSelectedChip(id); }} style={{
            gridColumn: `span ${duas ? (i < 3 ? 2 : 3) : i < 4 ? 3 : 6}`, // cinco atalhos, sem buraco no fim
            minHeight: T.toque, padding: '0 8px', borderRadius: T.rP, border: marcado ? `2px solid ${T.marcaTexto}` : `1px solid ${T.campo}`,
            background: marcado ? T.marcaClara : T.card, color: marcado ? T.marcaTexto : T.text,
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

    <div style={duas ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 } : { display: 'flex', flexDirection: 'column', gap: emJanela ? 12 : 16 }}>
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
    {avisoDeCurto}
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
          height: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto,
          fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
        }}>Cancelar</button>
        <button onClick={confirmar} style={{ ...estiloDoBotao, height: 56, minWidth: 200, padding: '0 24px' }}>Salvar alterações</button>
      </div>
    </>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, paddingBottom: 4 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{cartaoDoValor}{avisoDaDivida}{previa}</div>
        {cartaoDoPeriodo}
      </div>
    </Janela>
  );

  const explica = <p style={{ fontSize: T.fTexto, lineHeight: '22px', color: T.secNoFundo }}>Esse valor, dividido pelos dias do ciclo, vira a sua cota: quanto dá para gastar por dia.</p>;
  if (duas) return (
    <EmDuasPartes T={T} colunas="minmax(0, 11fr) minmax(0, 9fr)" largura={680} painel={<>
      {resultado}
      {avisoDaDivida}
      {/* A região já existe antes do aviso: o leitor de tela o anuncia uma vez, quando ele aparece */}
      <div role="status">
        {fimAntesDoInicio && ( // sem período não há cota para mostrar
          <div style={{ ...aviso, background: T.yellowLight, color: T.yellowText }}>
            <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome="info" tamanho={20} /></span>
            <span>O fim do ciclo está antes do início</span>
          </div>
        )}
      </div>
      <button onClick={confirmar} style={{ ...estiloDoBotao, ...(podeIniciar && { background: T.card, color: T.marcaTexto }), width: '100%', minHeight: 56, marginTop: 32, padding: '8px 20px' }}>Iniciar ciclo</button>
    </>}>
      <TituloNoPapel grande={altura >= 860} titulo="Defina o valor do ciclo" tituloRef={tituloRef} onVoltar={onCancelar && handleBack} />
      <div style={{ marginBottom: 20 }}>{explica}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {avisoDoSaldo}
        {cartaoDoValor}
        {cartaoDoPeriodo}
        {conta}
      </div>
    </EmDuasPartes>
  );

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', fontFamily: T.font }} className="screen-enter tela-do-ciclo">
      <header style={CABECALHO_PRESO}>
        <div style={{ padding: '0 16px' }}><TituloNoPapel titulo={initialConfig ? 'Editar ciclo' : 'Defina o valor do ciclo'} tituloRef={tituloRef} onVoltar={onCancelar && handleBack} /></div>
      </header>
      {pergunta && <div style={{ position: 'sticky', top: 68, zIndex: 10 }}>{pergunta}</div>}

      <div style={{ flex: 1, padding: '0 16px 8px' }}>
        <div style={{ marginBottom: 16 }}>{explica}</div>
        {avisoDoSaldo}
        {cartaoDoValor}
        {avisoDaDivida}
        {previa}
        {cartaoDoPeriodo}
        {conta}
      </div>

      {/* Preso ao pé da tela, como o "Confirmar" do lançamento; em tela baixa vem no fim do conteúdo */}
      <div className="pe" style={{ padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1, background: T.card }) }}>
        {!baixo && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1, background: T.sep }} />}
        {avisosDoPe}
        <button onClick={confirmar} style={{ ...estiloDoBotao, width: '100%', minHeight: 56, padding: '8px 20px' }}>{initialConfig ? 'Salvar alterações' : 'Iniciar ciclo'}</button>
      </div>
    </div>
  );
}

// ─── SpendingGauge — régua de ritmo do plano ─────────────────────────────────
// `aoLado`: as médias ao lado da régua. `anterior`: o ciclo anterior resumido, quando cabe; `margem`: a frase dos próximos dias,
// no computador. Só aparece quando já há previsão (`temPrevisao`).
function SpendingGauge({ stats, aoLado = false, anterior = null, margem = null }) {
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

  // Nunca verde: ritmo é medida, não dinheiro que sobra. `texto` é o do marcador e do nome
  const ZONAS = [
    { label: 'Ritmo leve', cor: T.marca,      texto: T.marcaTexto },
    { label: 'No ritmo',   cor: T.marca,      texto: T.marcaTexto },
    { label: 'Atenção',    cor: T.yellowText, texto: T.yellowText },
    { label: 'Ritmo alto', cor: T.vinho,      texto: T.vinho },
  ];
  const ativa = r <= 0.80 ? 0 : r <= 1.00 ? 1 : r <= 1.15 ? 2 : 3;

  const titulo = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text };
  const medidas = [['Planejado', stats.valorDiarioBase], ['Sua média', stats.mediaGastoPorDia], ...(anterior ? [['Ciclo anterior', anterior.media]] : [])];
  // Encerrado, a distância da cota por dia, quando a frase não a diz
  const distancia = stats.cicloEncerrado && !/por dia/.test(rhythm.frase) && emCentavos(rhythm.deltaDiario) !== 0
    && <>Foi <strong style={{ fontWeight: 700 }}>{fmt(Math.abs(rhythm.deltaDiario))}</strong> {rhythm.deltaDiario < 0 ? 'abaixo' : 'acima'} da cota por dia.</>;
  const apoio = margem || distancia;

  return (
    <Card style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        {stats.cicloEncerrado ? <h2 style={titulo}>Como foi meu ritmo?</h2> : <h2 style={titulo}>Como está meu ritmo?</h2>}
        <EtiquetaDeEstado cor={rhythm.cor}>{ZONAS[ativa].label}</EtiquetaDeEstado>
      </div>
      <div style={{ margin: '12px 0 16px', ...(aoLado && { flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) max-content', gap: 28, alignItems: 'center' }) }}>
        <div>
          {/* A régua, com o marcador em cima; os nomes das zonas ficam embaixo */}
          <div aria-hidden="true" style={{ position: 'relative', paddingTop: 16 }}>
            {/* o marcador fica na ponta direita de uma faixa do tamanho da régua, e é ela que desliza */}
            <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none', transform: `translateX(${pos - 100}%)`, transition: 'transform 0.5s cubic-bezier(.2,.8,.3,1)' }}>
              <div style={{ width: 0, height: 0, marginLeft: 'auto', marginRight: -8, borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: `10px solid ${ZONAS[ativa].texto}` }} />
            </div>
            <div style={{ display: 'flex', gap: 2, height: 14 }}>
              {ZONAS.map((zona, i) => <div key={zona.label} style={{ flex: 1, borderRadius: cantosDaParte(i, ZONAS.length), background: i === ativa ? zona.cor : T.trilhoDaBarra }} />)}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 8 }}>
            {ZONAS.map((zona, i) => (
              <span key={zona.label} style={{ flex: '1 1 0', margin: '0 -4px', textAlign: 'center', whiteSpace: 'nowrap', fontSize: T.fPeq, lineHeight: '18px', fontWeight: i === ativa ? 700 : 400, color: i === ativa ? zona.texto : T.textSec }}>{zona.label}</span>
            ))}
          </div>
        </div>
        <div style={{
          display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 24px',
          ...(aoLado ? { paddingLeft: 28, borderLeft: T.border } : { marginTop: 16, paddingTop: 16, borderTop: T.border }),
        }}>
          {medidas.map(([nome, valor], i) => (
            <div key={nome} style={{ whiteSpace: 'nowrap', ...(!aoLado && i > 0 && { marginLeft: 'auto', textAlign: 'right' }) }}>
              <div style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{nome}</div>
              <div style={{ marginTop: 2, fontSize: T.fTexto, lineHeight: '20px', fontWeight: 700, color: T.text }}>{fmt(valor)}<span style={{ fontSize: T.fPeq, fontWeight: 400, color: T.textSec }}>/dia</span></div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ fontSize: T.fTexto, lineHeight: '20px', color: T.text, ...(aoLado && { paddingTop: 12, borderTop: T.border }) }}>
        <div style={{ fontWeight: apoio ? 700 : 400 }}>{rhythm.frase}</div>
        {apoio && <div style={{ marginTop: 4 }}>{apoio}</div>}
      </div>
    </Card>
  );
}

// ─── WeeklyMiniChart — gráfico da semana atual (Seg–Dom) ─────────────────────
// `cresce`: ocupa a altura que sobra na coluna, com o gráfico embaixo.
function WeeklyMiniChart({ state, valorDiarioBase, onAnalise, onVerDia, altura: minima = 108, cresce = false }) {
  const [ref, largura] = useLarguraNaTela(316);
  const dias = semanaDoCiclo(state);
  const gastos = dias.map(d => d.gasto);
  const passa = v => passouDaCota(v, valorDiarioBase);
  // Em volta das barras: os nomes dos dias e, às vezes, os valores em cima delas
  const noAlto = valoresAcimaDaBarra(gastos, valorDiarioBase, largura / 7);
  const emVolta = 24 + (noAlto.some(Boolean) ? 20 : 0);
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
  const legenda = [ // os dias e a cota já estão escritos no gráfico
    ...(gastos.some(passa) ? [['Acima da cota', { background: T.acento }]] : []),
    ...(dias.some(d => d.situacao === 'falta') ? [['Dias que faltam', { borderTop: `2px dotted ${T.campo}` }]] : []),
  ];

  return (
    <Card style={{ padding: 20, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Esta semana</h2>
        {onAnalise && <button onClick={onAnalise} style={LINK_DE_CARTAO}>Ver análise</button>}
      </div>
      <div ref={ref} style={{ marginTop: 20, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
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
                        position: 'absolute', bottom: 2, ...(cotaAEsquerda ? { left: 0, paddingRight: 4 } : { right: 0, paddingLeft: 4 }), borderRadius: T.rP,
                        background: T.card, color: T.textSec, fontSize: T.fPeq, fontWeight: 400, lineHeight: '16px', whiteSpace: 'nowrap',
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
                          <div style={{ width: '72%' }}>
                            <BarraDoDia h={h} altura={ALTURA} linha={linha} cor={d.situacao === 'hoje' ? T.marcaTexto : T.marcaMedia} passou={passa(gastos[i])} escolhida={dia === i} />
                          </div>
                        )}
                        {/* O chão: cheio nos dias que já contam, pontilhado nos que faltam, nenhum fora do ciclo */}
                        {d.situacao !== 'fora' && <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', borderTop: d.situacao === 'falta' ? `2px dotted ${T.campo}` : `1px solid ${T.campo}` }} />}
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', paddingTop: 8 }}>
                  {dias.map((d, i) => {
                    const nome = d.data.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3);
                    const hoje = d.situacao === 'hoje';
                    return <span key={i} className="no-grafico" style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: T.fPeq, lineHeight: '16px', fontWeight: hoje ? 700 : 400, color: hoje ? T.marcaTexto : T.textTer }}>{nome.charAt(0).toUpperCase() + nome.slice(1)}</span>;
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
      </div>
      {!vazia && legenda.length > 0 && <LegendaDoGrafico itens={legenda} />}
    </Card>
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
    <div style={{ flex: '1 0 auto', minHeight: 'min-content', maxHeight: 84, display: 'flex', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', gap: '0 12px', padding: '12px 0', borderTop: T.border, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>
      <span>{nome}</span>
      <span style={{ minWidth: 0, fontWeight: 700, color: T.text, overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  );
}

// Para onde foi: a parte de cada grupo e as maiores categorias, com os mesmos totais da Análise
function CartaoDosGrupos({ state, conta, quantas, detalhe }) {
  const doCiclo = lancamentosDoCiclo(state);
  const categorias = gastosPorCategoria(doCiclo);
  const totalCat = categorias.reduce((soma, c) => soma + c.total, 0);
  const maiores = categoriasDoFechamento(categorias, quantas);
  const grupos = gastosPorGrupo(doCiclo, state).filter(g => g.total > 0);
  const partes = porcentagensDosGrupos(grupos.map(g => g.total));
  const dasCategorias = porcentagensDaLista(categorias, quantas, grupos);
  const fundo = id => ({ essencial: { background: T.marca }, desejos: { background: T.marcaMedia } }[id] ?? { background: T.card, border: `2px solid ${T.marca}` }); // "Outros" vazado, como na Análise
  return (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column' }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{conclusaoDosGrupos(grupos) ?? 'Para onde foi'}</h2>
      <div style={{ marginTop: 4, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{fmt(conta.gasto)} no total, {conta.pct}% do que você tinha</div>
      {grupos.length > 1 && (
        <>
          <div aria-hidden="true" style={{ display: 'flex', flexShrink: 0, gap: 2, height: 14, marginTop: 16 }}>
            {grupos.map((g, i) => <div key={g.id} style={{ width: `${g.total / totalCat * 100}%`, minWidth: 6, borderRadius: `${i ? T.rEmenda : T.rBarra}px ${i < grupos.length - 1 ? T.rEmenda : T.rBarra}px ${i < grupos.length - 1 ? T.rEmenda : T.rBarra}px ${i ? T.rEmenda : T.rBarra}px`, ...fundo(g.id) }} />)}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 8, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>
            {grupos.map((g, i) => (
              <span key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', ...fundo(g.id) }} />
                <span>{g.label} <strong style={{ fontWeight: 700, color: T.text }}>{partes[i]}</strong></span>
              </span>
            ))}
          </div>
        </>
      )}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginTop: 8 }}>
        {maiores.map((c, i) => (
          <div key={c.id} style={{ flex: '1 0 auto', minHeight: 44, ...(!detalhe && { maxHeight: 84 }), display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>
            <span style={{ display: 'flex', alignItems: 'center' }}><span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0 }}>{c.emoji}</span>{c.label}</span>
            <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}><strong style={{ ...VALOR_EM_COLUNA, fontWeight: 700 }}>{fmt(c.total)}</strong><span style={{ display: 'inline-block', minWidth: 40, paddingLeft: 8, textAlign: 'right', fontSize: T.fPeq, color: T.textSec }}>{dasCategorias[i]}</span></span>
          </div>
        ))}
      </div>
      {detalhe}
    </Card>
  );
}

// Gasto contra o planejado das categorias mais usadas; `categorias` vem de `planejadoDoFechamento`
function CartaoDoPlanejado({ categorias, encerrado, colunas = 1, style }) {
  const cabem = colunas > 1 ? 6 : 5, visiveis = categorias.slice(0, cabem), resto = categorias.slice(cabem);
  const dePlanejado = conta => <> <span style={{ whiteSpace: 'nowrap', fontSize: T.fPeq, fontWeight: 400, color: T.textSec }}>de {fmt(conta.planejado)}</span></>; // em colunas, desce para a linha de baixo
  return (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column', ...style }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{conclusaoDoPlanejado(categorias, encerrado)}</h2>
      <div style={{ marginTop: 4, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>Só as categorias em que você planejou um valor</div>
      <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))`, columnGap: 32 }}>
        {visiveis.map(({ id, emoji, label, total, conta }, i) => (
          <div key={id} style={{ minWidth: 0, padding: '8px 0', borderTop: i >= colunas ? T.border : 'none', display: 'flex', flexDirection: 'column', justifyContent: 'center', fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 }}>
              <span style={{ display: 'flex' }}><span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0 }}>{emoji}</span>{label}</span>
              <span style={{ marginLeft: 'auto', textAlign: 'right', fontWeight: 700 }}>{fmt(total)}{colunas === 1 && dePlanejado(conta)}</span>
            </div>
            <div style={{ position: 'relative', marginTop: 4 }}>
              <div className="desenho" style={{ display: 'flex', height: 8, borderRadius: T.rPilula, overflow: 'hidden', background: T.trilhoDaBarra }}>
                {conta.acima > 0 ? <><div style={{ width: `${100 / conta.uso}%`, background: T.marca }} /><div style={{ flex: 1, background: T.acento }} /></>
                  : total > 0 && <div style={{ width: '100%', flexShrink: 0, ...parteDaBarra(conta.uso), background: T.marca }} />}
              </div>
              <span style={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${100 / Math.max(1, conta.uso)}% - 2px)`, width: 3, borderRadius: T.rPilula, background: T.tinta }} />
            </div>
            <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0 8px', fontSize: T.fPeq, fontWeight: conta.acima > 0 ? 700 : 400, color: conta.acima > 0 ? T.text : T.textSec }}>{textoDoPlanejado(conta, encerrado)}{colunas > 1 && dePlanejado(conta)}</div>
          </div>
        ))}
      </div>
      {resto.length > 0 && <div style={{ marginTop: 8, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>e mais {contar(resto.length, 'categoria', 'categorias')}{resto.every(c => !c.conta.acima) && ' dentro do planejado'}</div>}
    </Card>
  );
}

// A única ação da tela, sempre à vista, com o que ela faz com a sobra ou a falta. No celular o destino é a faixa amarela em cima do botão.
// `emCartao`: sem nada para rolar, a ação fica num cartão logo abaixo da mensagem.
function PeDoFechamento({ destino, valor, encerrado, emLinha, emCartao = false, onNovoMes }) {
  const [antes, depois] = destino.split(valor); // o valor em negrito
  // Com letra ampliada ele tomaria a tela: acima de um terço dela, fica no fim do conteúdo. Preso ou não, a altura dele é a mesma
  const { altura } = useLayout();
  const peRef = React.useRef(null);
  const [alto, setAlto] = React.useState(false);
  React.useLayoutEffect(() => {
    const medir = () => setAlto(peRef.current.offsetHeight > altura / 3);
    medir();
    const olheiro = new ResizeObserver(medir);
    olheiro.observe(peRef.current);
    return () => olheiro.disconnect();
  }, [altura]);
  const beira = { paddingLeft: 'calc(16px + env(safe-area-inset-left))', paddingRight: 'calc(16px + env(safe-area-inset-right))' };
  return (
    <div ref={peRef} className="pe" style={{
      ...(!alto && { position: 'sticky', bottom: 0, zIndex: 2 }), marginTop: 'auto', background: T.card, borderTop: T.border,
      ...(emLinha && { ...beira, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, paddingTop: 12, paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }),
      ...(emCartao && { position: 'static', marginTop: 0, padding: 20, border: 'none', borderRadius: T.rG, boxShadow: T.sombra }),
    }}>
      <p style={{ fontSize: T.fTexto, lineHeight: '20px', textWrap: 'balance', ...(emLinha ? { maxWidth: 560, color: T.text, textAlign: 'right' } : { ...beira, paddingTop: 8, paddingBottom: 8, background: T.margem, color: T.margemTexto }) }}>
        {antes}{depois !== undefined && <><strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{valor}</strong>{depois}</>}{!encerrado && ' O ciclo continua aberto até você confirmar.'}
      </p>
      <div style={emLinha ? { flexShrink: 0 } : { ...beira, paddingTop: 12, paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
        <button onClick={onNovoMes} style={{
          width: emLinha ? 280 : '100%', height: 56, border: 'none', borderRadius: T.rM, cursor: 'pointer', background: T.marcaTexto,
          color: '#FFFFFF', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700,
        }}>Iniciar próximo ciclo</button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA — Fechamento de ciclo
// ═══════════════════════════════════════════════════════════════
// Uma mensagem só, na folha com cabeçalho: quanto sobrou ou faltou. Depois, até três cartões, cada um com uma conclusão no título.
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
  const parcelas = parcelasDoFechamento(conta);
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

  const lado = largo ? 36 : computador ? 24 : 16;
  // No computador, sem gasto nenhum a ação vai num cartão logo abaixo da mensagem, em qualquer altura e com ou sem categoria planejada.
  // Com pouco a mostrar, tudo fica do tamanho do conteúdo, ao centro, e os cartões, um embaixo do outro, terminam com a folha: esticados, seriam só vazio
  const acaoNoCartao = computador && semGasto;
  const quantasCategorias = gastosPorCategoria(lancamentosDoCiclo(state)).length;
  const pouco = computador && !semGasto && altura >= 700 && planejadas.length === 0 && quantasCategorias <= 2;
  const respiro = acaoNoCartao ? Math.max(0, Math.round((altura - 520) / 3)) : !pouco ? 0 : Math.round((altura - 640) / 4);
  const pe = <PeDoFechamento destino={destino} valor={valor} encerrado={encerrado} emLinha={computador} emCartao={acaoNoCartao} onNovoMes={onNovoMes} />;
  // No largo a folha do resultado é a primeira coluna, com a altura toda; ao lado, para onde foi e os dias, e o planejado embaixo dos dois.
  // Com poucas categorias o gráfico é que vai para baixo, na largura toda: ao lado dele, o cartão delas teria só vazio. No trilho, cada um na sua linha.
  const livre = Math.min(largura - 2 * lado, 1768);
  const alta = largo && altura >= 1000, baixa = altura < 820;
  const empilha = largo && !pouco && quantasCategorias <= (planejadas.length > 0 ? 3 : alta ? 5 : 4); // ao lado do gráfico, quatro linhas (cinco, numa janela alta) ainda deixariam um quarto do cartão vazio
  const apertado = baixa && empilha && quantasCategorias > 3; // 1366×768: um pouco menos em cada bloco, para não rolar
  // As colunas vão até o pé, enquanto as linhas da folha e as das categorias, de até 84 px, enchem essa altura
  const ateOPe = altura - 184; // o título, o respiro e o pé
  const quantas = !largo || empilha ? 4 : planejadas.length === 0 ? Math.min(7, Math.max(5, Math.floor((ateOPe - 185) / 62) - 1)) : alta ? 7 : baixa && planejadas.length > 3 ? 3 : 4;
  const linhasDaFolha = parcelas.length + [dia, compra, anterior].filter(Boolean).length, linhasDeCategoria = Math.min(quantasCategorias, quantas + 1);
  const teto = Math.max(640, Math.min(ateOPe, 280 + 84 * linhasDaFolha, empilha || planejadas.length > 0 ? Infinity : 185 + 84 * linhasDeCategoria));
  const larguraDaFolha = (!computador ? Math.min(livre, 560) : semGasto ? 720 : pouco ? (Math.min(livre, 1040) - 24) / 2.5 : !largo ? (livre - 24) / 2 : (livre - 24) / 3) - 40;
  const cartoes = pouco ? { display: 'grid', gap: 24, width: '100%', maxWidth: 1040, margin: '0 auto', gridTemplateColumns: `minmax(0, 1fr) minmax(0, ${largo ? 1.5 : 1}fr)`, gridTemplateRows: 'auto 1fr' }
    : largo ? { display: 'grid', gap: 24, flex: '1 0 auto', maxHeight: teto, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)' }
    : computador ? { display: 'grid', gap: 24, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }
    : { display: 'flex', flexDirection: 'column', gap: 16 };

  // Linhas discretas: no computador, no pé da folha; no celular, cada uma no cartão do assunto dela
  const doDia = dia && <DetalheDoFechamento nome="Dia mais caro">{diaCurto(dataDoDia(dia.dia))}, {fmt(dia.gasto)}</DetalheDoFechamento>;
  const doAnterior = anterior && <DetalheDoFechamento nome="Ciclo anterior">média de {fmt(anterior.media)} por dia{anterior.saldo !== 0 && <>, {verboDoResultado(anterior.saldo).toLowerCase()} {fmt(Math.abs(anterior.saldo))}</>}</DetalheDoFechamento>;
  const daCompra = compra && <DetalheDoFechamento nome="Maior compra">{compra.descricao || getCat(compra.categoria).label}, {fmt(compra.valor)}</DetalheDoFechamento>;

  const doPeriodo = larguraDaFolha < 310 ? diaCurto : diaPorExtenso;
  const folha = (
    <section aria-label="Resultado do ciclo" ref={resultadoRef} tabIndex={-1} style={{ borderRadius: T.rG, background: T.card, boxShadow: T.sombraFolha, display: 'flex', flexDirection: 'column', ...(pouco && { gridRow: '1 / 3' }) }}>
      <CabecalhoDaFolha titulo={`${doPeriodo(inicioDate)} a ${doPeriodo(dataDoDia(state.diasDoMes))}`} direita={duracao} falta={emCentavos(economizado) < 0} respiro="16px 20px">
        <div role="heading" aria-level={2}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px' }}>
            {titulo}
            {trofeu ? <Flutua chave={`trofeu ${state.dataInicio}`}><span style={{ fontSize: T.fTela }}>🏆</span></Flutua> : null}
          </div>
          {verbo && <div style={{ marginTop: 4, fontSize: T.fTexto, lineHeight: '20px' }}>{verbo} </div>}
          <NumeroGrande valor={Math.abs(economizado)} cor="inherit" maximo={T.nFechamento} largura={larguraDaFolha} style={{ marginTop: 16, marginBottom: nota ? 12 : 4 }} />
          {nota && <div style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{nota}</div>}
        </div>
      </CabecalhoDaFolha>
      <div style={{ flex: 1, padding: '8px 20px', display: 'flex', flexDirection: 'column' }}>
        {faltam && <div style={{ margin: '8px 0', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{faltam}</div>}
        <div style={{ flex: '1 0 auto', display: 'flex', flexDirection: 'column' }}>
          {parcelas.map(([nome, quanto, cor], i) => (
            <div key={nome} style={{ flex: '1 0 auto', ...(computador ? { maxHeight: 84, padding: '12px 0' } : { minHeight: 36 }), display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px', color: T.textSec }}>
              {nome}<strong style={{ ...VALOR_EM_COLUNA, marginLeft: 'auto', fontWeight: 700, color: cor }}>{quanto}</strong>
            </div>
          ))}
          {computador && !semGasto && <>{doDia}{daCompra}{doAnterior}</>}
        </div>
      </div>
    </section>
  );

  const grupos = <CartaoDosGrupos state={state} conta={conta} quantas={quantas} detalhe={!computador && daCompra} />;
  const dias = (
    <div style={{ display: 'flex', minWidth: 0, flexDirection: 'column', ...(empilha && { flex: '1 0 auto' }), ...(computador && !largo && !pouco && { gridColumn: '1 / -1' }) }}>
      <GraficoPorDia state={state} stats={stats} altura={apertado ? 76 : computador && !(baixa && (empilha || pouco || planejadas.length > 3)) ? 160 : 120} largo={computador} cresce={computador} conclusao={conclusaoDosDias(gastosDosDias, stats.valorDiarioBase, quantosGastos, fora)} onVerDia={onVerDia}>
        {!computador && (dia || anterior) && <div style={{ marginTop: 16 }}>{doDia}{doAnterior}</div>}
      </GraficoPorDia>
    </div>
  );
  const planejado = planejadas.length > 0 && <CartaoDoPlanejado categorias={planejadas} encerrado={encerrado} colunas={!computador ? 1 : empilha ? (planejadas.length > 3 ? 2 : 1) : Math.min(planejadas.length === 4 ? 2 : planejadas.length, largo ? 3 : 2)} style={{ ...(computador && !largo && { gridColumn: '1 / -1' }), ...(empilha && { flex: '1 1 0', minWidth: 0 }) }} />;

  return (
    <div className="fade-in tela-do-fechamento" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', fontFamily: T.font }}>
      <div style={{ flex: '1 0 auto', width: '100%', maxWidth: (semGasto && computador ? 720 : 1768) + 2 * lado, margin: '0 auto', display: 'flex', flexDirection: 'column', padding: `0 calc(${lado}px + env(safe-area-inset-right)) 24px calc(${lado}px + env(safe-area-inset-left))` }}>
        <TituloNoPapel titulo={encerrado ? 'Ciclo encerrado' : 'Encerrar o ciclo'} onVoltar={onVoltar} direita={
          <button onClick={onHistorico} style={{ minHeight: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.linkNoFundo, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 }}>Ver histórico</button>
        } />
        {respiro > 0 && <div style={{ height: respiro }} />}
        <div style={semGasto ? { display: 'grid', gap: 16 } : cartoes}>
          {folha}
          {acaoNoCartao && pe}
          {!semGasto && (
            <>
              {largo && !pouco ? (
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: apertado ? 16 : 24 }}>
                  <div style={{ flex: empilha ? '0 0 auto' : '1 0 auto', display: 'grid', gap: 24, gridTemplateColumns: empilha ? `repeat(${planejado ? 2 : 1}, minmax(0, 1fr))` : 'minmax(0, 1fr) minmax(0, 1.25fr)' }}>{grupos}{empilha ? planejado : dias}</div>
                  {empilha ? dias : planejado}
                </div>
              ) : <>{grupos}{dias}{planejado}</>}
            </>
          )}
        </div>
      </div>

      {!acaoNoCartao && pe}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CalculationBreakdownSheet — janela "Como chegamos aqui?"
// ═══════════════════════════════════════════════════════════════
function CalculationBreakdownSheet({ stats, gastosHoje, entradasHoje, onClose }) {
  const { largura } = useLayout();
  const conta     = contaDoDia(stats, gastosHoje, entradasHoje);
  const { total } = conta;
  const { titulo: resultTitle, subtitulo: resultSubtitle } = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);

  return (
    <Janela titulo="Como chegamos aqui?" onFechar={onClose}>
      {/* A conclusão antes da prova */}
      <div style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{resultTitle}</div>
      <NumeroGrande valor={total} maximo={T.nTotal} largura={Math.min(largura, 480) - 56} style={{ margin: '8px 0' }} />
      <div style={{ marginBottom: 12, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{resultSubtitle}</div>
      <LinhasDaConta explicada stats={stats} gastosHoje={gastosHoje} entradasHoje={entradasHoje} />
    </Janela>
  );
}

// As linhas de "Como chegamos aqui?": a nota, quando há, e a soma que chega ao número do painel.
// `explicada`: com o que cada linha quer dizer, na janela. `folgada`: linhas mais altas, no cartão do dia do computador.
// Cota e margem são medidas e ficam na cor do texto; entrada em verde, gasto e "o que passou" em vermelho. O sinal diz o mesmo.
// `folgada`: a altura máxima de cada linha, quando elas dividem a que sobra.
function LinhasDaConta({ stats, gastosHoje, entradasHoje, explicada = false, folgada = 0 }) {
  const conta     = contaDoDia(stats, gastosHoje, entradasHoje);
  const { total } = conta;
  const { titulo: resultTitle, nota } = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);
  const corDaLinha = ({ id, valor }) => id === 'entradas' || id === 'gasto' || valor < 0 ? corDoDinheiro(valor) : T.text;

  const explicacoes = explicada ? { cota: 'Valor planejado para hoje', gasto: `Lançamentos de hoje, ${fmtDate(hojeDoApp())}` } : {};

  return (
    <div style={folgada > 0 ? { flex: 1, display: 'flex', flexDirection: 'column' } : undefined}>
      {conta.linhas.map((linha, i) => (
        <div key={linha.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, ...(folgada > 0 && { flex: '1 0 auto', maxHeight: folgada }), borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px' }}>
          <span style={{ flex: '1 1 0', minWidth: 'min-content', color: T.textSec, padding: explicada ? '8px 0' : 0 }}>{linha.rotulo}{explicacoes[linha.id] && <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '18px' }}>{explicacoes[linha.id]}</span>}</span>
          <strong style={{ ...VALOR_EM_COLUNA, flexShrink: 0, marginLeft: 'auto', fontWeight: 700, color: corDaLinha(linha) }}>{comSinal(linha.valor)}</strong>
        </div>
      ))}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', minHeight: 52, flexShrink: 0, borderTop: `2px solid ${T.text}`,
        color: T.text, fontSize: T.fTexto, fontWeight: 700,
      }}>
        <span>{resultTitle}</span>
        <strong style={{ ...VALOR_EM_COLUNA, flexShrink: 0, marginLeft: 'auto', fontSize: T.fTitulo, fontWeight: 800, color: corDoSaldo(total) }}>{semMais(total)}</strong>
      </div>
      {nota && <div style={{ marginTop: 4, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{nota}</div>}
    </div>
  );
}

// ─── UsoDoDiaBar — para onde foi o que havia hoje ─────────────────────────────
// Da esquerda para a direita: a margem (amarela; listrada na parte usada), o gasto dentro da cota (cheio), o que resta dela
// (vazado) e, quando passou de tudo, o excedente em vinho. O gasto consome primeiro a cota e depois a margem.
// Os valores vêm de partesDoUso: em `base`, a cota já somou o que entrou hoje (`comEntrada`) e perdeu o que passou nos outros dias;
// o que nem ela cobriu (`divida`) é excedente, mesmo sem gasto hoje. A barra nunca promete mais que o "Disponível hoje".
function UsoDoDiaBar({ base, accBufferStart, gastosHoje, cota: cotaDoDia = base, divida = 0, comEntrada = false }) {
  if (base + accBufferStart + cotaDoDia === 0) return null;
  const { margemLivre, margemUsada, usado, restante, excedente } = pedacosDoUso({ base, accBufferStart, gastosHoje, divida });
  const daCota = comEntrada ? 'cota + entradas' : 'cota';

  const partes = [
    [margemLivre, { background: T.margem, border: `1px solid ${T.margemBorda}` }, 'margem que resta'],
    [margemUsada, { background: T.margemUsada, border: `1px solid ${T.margemBorda}` }, 'margem usada'],
    [usado, { background: T.marca }, `${daCota}, já gasto`],
    [restante, { background: T.card, boxShadow: T.contornoDaBarra }, `${daCota}, o que resta`],
    [excedente, { background: T.vinho }, 'acima de tudo o que havia'],
  ].filter(([valor]) => valor > 0);
  const ponta = (i, n) => `${i === 0 ? T.rBarra : T.rEmenda}px ${i === n - 1 ? T.rBarra : T.rEmenda}px ${i === n - 1 ? T.rBarra : T.rEmenda}px ${i === 0 ? T.rBarra : T.rEmenda}px`;

  // Um nome para cada parte, na ordem delas: são três, no máximo
  const pes = [
    [margemLivre, 'margem'],
    [margemUsada, 'margem usada'],
    [usado, comEntrada ? 'cota + entradas' : 'cota usada'],
    [restante, 'restante de hoje'],
    [excedente, 'excedente'],
  ].filter(([valor]) => valor > 0);
  if (!pes.length) pes.push([0, 'restante de hoje']); // os outros dias levaram a cota de hoje, na conta exata
  const letras = pes.map(([valor]) => fmt(valor)).join('').length; // três valores grandes não cabem no celular estreito

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px', fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>
        <span>Uso do dia</span>
        {gastosHoje > 0
          ? <span style={{ whiteSpace: 'nowrap' }}>Gastei <strong style={{ ...VALOR_EM_COLUNA, fontSize: T.fTexto, fontWeight: 700, color: corDoDinheiro(-gastosHoje) }}>{fmt(gastosHoje)}</strong></span>
          : <span>Sem gastos hoje ainda</span>}
      </div>
      <div role="img" aria-label={!partes.length ? 'Não resta nada para hoje.' : `Na barra: ${partes.map(([valor, , parte]) => `${parte}, ${fmt(valor)}`).join('; ')}.`} style={{ display: 'flex', gap: 2, height: 14, margin: '8px 0' }}>
        {!partes.length && <div style={{ flex: 1, borderRadius: T.rBarra, background: T.card, boxShadow: T.contornoDaBarra }} />}
        {partes.map(([valor, desenho], i) => <div key={i} style={{ flex: `${valor} 1 0px`, minWidth: 8, borderRadius: ponta(i, partes.length), ...desenho }} />)}
      </div>
      {/* Cada nome cresce como a parte dele, para ficar embaixo dela; o que não cabe desce */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
        {pes.map(([valor, rotulo], i) => (
          <div key={rotulo} style={{ flex: `${valor} 1 auto`, textAlign: i === 0 ? 'left' : i === pes.length - 1 ? 'right' : 'center' }}>
            <div style={{ ...VALOR_EM_COLUNA, textAlign: 'inherit', fontSize: letras > 26 ? T.fPeq : T.fTexto, lineHeight: '20px', fontWeight: 700, color: T.text }}>{fmt(valor)}</div>
            <div style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{rotulo}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 2 — Painel principal  (v4 — hierarquia reestruturada)
// ═══════════════════════════════════════════════════════════════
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
      <CartaoDeAviso icone={<Icone nome="pasta" tamanho={20} />} corDoIcone={T.yellowText}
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
            <CartaoDeAviso icone={<Icone nome="info" tamanho={20} />} corDoIcone={T.redText} texto={aviso.texto} corDoTexto={T.redText} />
          </button>
        )
        : <CartaoDeAviso icone={<Icone nome="subir" tamanho={20} />} corDoIcone={T.textSec} texto={aviso.texto} />}
    </div>
  );
}

// ─── GraficoDoCiclo — gasto acumulado contra o planejado ──────────────────────
// Sem cor de estado: quem diz se está bem ou mal são o número e a etiqueta. Só no computador.
function GraficoDoCiclo({ state, stats, cresce = false, minima = 168 }) {
  const [ref, largura] = useLarguraNaTela(456);
  const livre = useAlturaLivre(cresce, minima);
  const altura = cresce ? livre.altura : largura > 600 ? 240 : null; // numa coluna larga, a proporção o deixaria alto demais
  const { u, topo, chao, alto, planejada, real, projetada, xHoje, yHoje, yPlanejado, rotulos, eixo } = React.useMemo(
    () => desenhoDoCiclo(pontosDoAcumulado(state, stats), stats, largura, altura), [state, stats, largura, altura]);
  const caminho = pontos => pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const encerrado = stats.cicloEncerrado;
  const chama = useUmaVez('hoje no gráfico'); // "você está aqui"
  const legenda = [['Gasto real', `3px solid ${T.marca}`], [stats.totalEntradas > 0 ? 'Planejado + entradas' : 'Planejado', `2px dashed ${T.textTer}`], ...(projetada.length ? [['No ritmo atual', `3px dotted ${T.marca}`]] : [])];
  return (
    <div style={{ marginTop: 16, ...(cresce && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
      <div ref={e => { ref.current = e; livre.ref.current = e; }} style={livre.estilo}>
        <svg viewBox={`0 0 456 ${alto}`} role="img" aria-label="Gasto acumulado no ciclo comparado com o planejado"
          style={{ display: 'block', width: '100%', overflow: 'visible', fontFamily: T.font, fontSize: T.fPeq * u, fontWeight: 400 }}>
          <g stroke={T.sep} strokeWidth={u}>
            <path d={`M6 ${chao}H450`} stroke={T.campo} />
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: 12, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>
        {legenda.map(([rotulo, traco]) => (
          <span key={rotulo} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden="true" style={{ width: 16, borderTop: traco }} />{rotulo}
          </span>
        ))}
      </div>
    </div>
  );
}

function TelaPainel({ state, uid, soSeu = false, ordensRef, onAvisar, modoOrganizar, setModoOrganizar, alternarModoRef, flashType, onRegistrarGasto, onAdicionarExtra, onHistorico, onVerDia, botaoDaConta = null, onAnalise, onEditar, onExcluir, onFechamento, onPlanejar, lembrarBackup = false, onBackup, onAdiarBackup, avisoEnvio = null, onReenviar, onTerminarDeTrazer, contaAberta = false, onAbrirConta, onFecharConta }) {
  const hojeKey = fmtDateKey(hojeDoApp());
  const stats = React.useMemo(() => calcStats(state), [state, hojeKey]);
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular';
  const hoje = hojeDoApp();
  const diaDaSemana = hoje.toLocaleDateString('pt-BR', { weekday: 'long' });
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
  const statusLabel = naoComecou ? textoDosDiasRestantes(stats) : statusObj.pill || 'No plano';
  const statusColor = naoComecou ? T.noPlano : { vermelho: T.red, amarelo: T.yellow, azul: T.noPlano, verde: T.green, navy: T.tinta }[statusObj.nivel] || T.noPlano;

  const pct          = Math.min(orcamentoUsadoPct, 100);
  const flashColor   = flashType ? T.marca : null;
  const rhythm       = getPlanRhythmStatus(stats);
  const botaoCheio = {
    height: 56, border: 'none', borderRadius: T.rM, cursor: 'pointer', background: T.marcaTexto,
    color: '#FFFFFF', fontSize: T.fTexto, fontWeight: 800, fontFamily: T.font, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const justo = formato === 'largo' && altura < 960; // o cartão do dia mais junto, para caber em 900 px de altura
  const alta = formato === 'largo' && altura >= 860 && !naoComecou; // um monitor de 1920×1080 deixa de 900 a 950 px para a página: as três colunas vão até perto do pé da janela
  const solta = alta && !justo && !semDia; // e, com ela inteira, o cartão do dia respira mais
  const baixinha = formato === 'largo' && altura < 800; // 1366×768: um pouco menos em cada bloco, para caber sem rolar
  const entre = baixinha ? 12 : !computador || justo ? 16 : formato === 'largo' ? 32 : 20;
  // Até onde as três colunas descem juntas: o que o cartão do dia enche sem abrir vazios. São 72 por linha da conta (`alta`: 96) e, fora dela, 492
  // (532 sem `justo`, 568 em `solta`), 44 da faixa ou da frase e 90 do conselho para equilibrar. Numa janela mais alta, sobra papel embaixo das três.
  const conta = contaDoDia(stats, gastosHoje, entradasHoje), linhasDaConta = conta.linhas.length;
  const textosDoDia = textosDaConta(conta, stats.valorDiarioBase, gastosHoje);
  const deAntes = conta.linhas.find(l => l.id === 'folga')?.valor ?? 0; // a margem dos dias anteriores, sem o que entrou hoje
  const semLancamentos = state.transacoes.length === 0 && !semDia;
  const comFaixa = !semDia && !semLancamentos && deAntes > 0 && !passouDaCota(gastosHoje, stats.valorDiarioBase);
  const comeco = naoComecou ? janelaDoCiclo(state).inicioDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) : null;
  const frase = naoComecou ? `Sua cota vai ser de ${fmt(stats.valorDiarioBase)} por dia. O que você lançar antes disso fica fora do ciclo.` : semLancamentos ? 'Registre seu primeiro gasto para acompanhar o dia.' : fraseDoDia(stats, statusObj, gastosHoje);
  const altoDaLinha = !alta ? 72 : linhasDaConta < 3 ? 120 : 96;
  const foraDaConta = (justo ? 492 : solta ? 568 : 532) + (comFaixa ? 44 : 0) + (frase ? 44 : 0) + (stats.disponivelHoje < 0 && stats.metaRecuperacaoDiaria !== null ? 90 : 0);
  const larguraDoNumero = formato === 'celular' ? Math.min(largura, 560) - 72 : Math.floor(colunaDoDia(formato, largura)) - 40;
  const recentes = [...state.transacoes].sort((a, b) => new Date(b.data) - new Date(a.data));
  // As três colunas vão juntas até o pé da janela, ou até a mais alta: os gráficos crescem e a lista mostra mais linhas.
  // Com o ciclo encerrado o cartão do dia é curto: "Esta semana" desce para baixo dele, e o resumo fica com a altura toda.
  // Com poucos lançamentos a lista não enche uma coluna: ela divide a parte de baixo com um gráfico ou, encerrado o ciclo, fica
  // embaixo do cartão do dia.
  const larguraPadrao = formato === 'largo' ? (larguraDaGrade(largura) - 48 - colunaDoDia(formato, largura)) / 2 : colunaDoDia(formato, largura);
  const juntas = formato === 'largo' && larguraPadrao >= 350 && !naoComecou; // sem o dia, o cartão é curto: cada coluna fica do tamanho dela
  const curta = juntas && poucosNoPainel(recentes.length, altura, encerrado);
  const antes = formato === 'largo' && naoComecou; // poucos cartões, e baixos: duas colunas do tamanho do conteúdo, ao centro
  // Com poucos lançamentos e altura para isso, a conta do resumo do ciclo enche a coluna do dia, no lugar de papel vazio
  const doCiclo = encerrado && curta && alta ? parcelasDoFechamento(contaDoFechamento(state, stats)) : [];
  const contaDoCiclo = doCiclo.length > 0 && altura - TOPO_DO_PAINEL - PE_DO_PAINEL >= 472 + 44 * doCiclo.length + 52 * Math.max(2, recentes.length) ? doCiclo : [];
  // Encerrado, quem diz até onde as colunas vão é a lista: 100 por linha, e 400 do cartão do dia quando ela fica embaixo dele
  const tetoDoPainel = !encerrado ? foraDaConta + altoDaLinha * linhasDaConta : !alta ? Math.min(700, 80 + 100 * recentes.length) : Math.max(700, Math.min(curta ? 972 : 900, 80 + 100 * (recentes.length || 1) + (curta ? 392 : 0) + 96 * contaDoCiclo.length));
  const cabem = juntas ? linhasDoPainel(Math.min(altura, tetoDoPainel + TOPO_DO_PAINEL + PE_DO_PAINEL)) : 10;
  const pesoDaLista = contaDoCiclo.length > 0 ? `${recentes.length || 1} 0 auto` : 1; // com a conta em cima, a sobra se reparte entre as linhas das duas
  const linhas = curta ? linhasComPoucos(altura, encerrado) : antes ? 7 : cabem;
  const larguraDaLista = formato !== 'largo' ? larguraPadrao : antes ? larguraPadrao : !curta ? Math.min(larguraPadrao, 520) : encerrado ? colunaDoDia(formato, largura) : larguraPadrao;
  const estreito = larguraDaLista < 350; // ao lado dos dois botões, o valor não caberia na linha do nome
  const valorEmCima = formato === 'celular' ? largura < 480 : larguraDaLista < 480; // o valor na linha do nome, para a categoria e a data caberem numa linha só
  const maisLinhas = curta && encerrado; // embaixo do cartão do dia: uma linha a mais antes de a lista pedir uma coluna só dela
  const linhaInteira = !computador || estreito; // a linha é um botão que abre para editar, e excluir fica lá dentro
  const botaoDeLinha = {
    width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.textSec,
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
      {/* Gastei! — ação primária, também no celular com a Casa, que tem o "+" da barra: só com "Recebi" aqui, ele parecia o botão do gasto */}
      <div style={{ position: 'relative', isolation: 'isolate', flex: '1.75 1 0px', minWidth: 0 }}>
        {state.transacoes.length === 0 && <AnelDoBotao chave={`primeiro gasto ${state.dataInicio}`} />}
        <button onClick={onRegistrarGasto} aria-label="Registrar gasto" style={{ ...botaoCheio, width: '100%' }}>
          Gastei!
        </button>
      </div>
      {/* Recebi — ação secundária, em verde: é dinheiro que entra */}
      <button onClick={onAdicionarExtra} aria-label="Registrar entrada de dinheiro" style={{
        flex: '1 1 0px', minWidth: 'min-content', height: 56, padding: '0 4px', border: 'none', borderRadius: T.rM, cursor: 'pointer',
        background: T.greenLight, color: T.greenText, fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      }}>
        <Icone nome="mais" tamanho={20} />
        Recebi
      </button>
    </div>
  );

  const cartaoDoDia = (
    <div style={{
      borderRadius: T.rG, background: T.card, ...(juntas && { flex: 1, display: 'flex', flexDirection: 'column' }), ...(semDia && { flex: contaDoCiclo.length > 0 ? `${contaDoCiclo.length} 0 auto` : 'none' }),
      boxShadow: flashColor ? `0 0 0 3px ${comAlfa(flashColor, '55')}, ${T.sombraFolha}` : T.sombraFolha, transition: 'box-shadow 0.4s cubic-bezier(.2,.8,.3,1)',
    }}>
      <CabecalhoDaFolha inteira={semDia && !computador} falta={emCentavos(margemAteHoje) < 0} numero={hoje.getDate()} titulo={diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1)}
        apoio={<>{hoje.toLocaleDateString('pt-BR', { month: 'long' })}{soSeu && <span style={{ whiteSpace: 'nowrap' }}> · <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, verticalAlign: 'bottom' }}><Icone nome="cadeado" tamanho={16} />Só você vê</span></span>}</>}
        direita={encerrado ? 'Ciclo encerrado' : textoDoDiaDoCiclo(stats, state.diasDoMes)}>
        <div aria-live="polite" aria-atomic="true">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 8px', minHeight: 28 }}>
            <span style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{naoComecou ? 'O ciclo começa em' : encerrado ? 'Saldo do ciclo' : textosDoDia.titulo}</span>
            {!semLancamentos && <EtiquetaDeEstado naCor cor={statusColor === T.red ? 'passou' : statusColor}>{statusLabel}</EtiquetaDeEstado>}
          </div>
          {/* Celular deitado, com recorte: `innerWidth` inclui os dois lados, e cada coluna perde metade deles; o número perde na mesma proporção */}
          <NumeroQueAbre onAbrir={!computador && !semDia ? onAbrirConta : null} style={{ marginTop: solta ? 24 : 16, marginBottom: frase || solta ? 12 : 4 }}>
            <NumeroGrande valor={margemAteHoje} texto={comeco} cor="inherit" maximo={computador ? T.nDiaLargo : T.nDia} largura={!computador && !semDia ? larguraDoNumero - LARGURA_DA_SETA : larguraDoNumero}
              menos={formato === 'trilho' ? '(env(safe-area-inset-left) + env(safe-area-inset-right)) / 2' : null} />
          </NumeroQueAbre>
          {frase && <div style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{frase}</div>}
        </div>
      </CabecalhoDaFolha>
      {(computador || !semDia) && <div style={{ padding: `0 20px ${semDia && contaDoCiclo.length === 0 ? 20 : computador ? 8 : 12}px`, ...(juntas && { flex: 1, display: 'flex', flexDirection: 'column' }) }}>
        {comFaixa && <FaixaDaFolha><strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(deAntes)}</strong> vieram dos dias anteriores</FaixaDaFolha>}

        {computador && <div style={{ marginTop: entre }}>{botoesDoDia}</div>}
        {contaDoCiclo.length > 0 && (
          <section aria-label="Conta do ciclo" style={{ flex: '1 0 auto', marginTop: 8, display: 'flex', flexDirection: 'column' }}>
            {contaDoCiclo.map(([nome, quanto, cor], i) => (
              <div key={nome} style={{ flex: '1 0 auto', minHeight: 44, maxHeight: 96, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px', color: T.textSec }}>
                {nome}<strong style={{ ...VALOR_EM_COLUNA, fontWeight: 700, color: cor }}>{quanto}</strong>
              </div>
            ))}
          </section>
        )}

        {!semDia && (
          <div style={{ marginTop: entre, ...(juntas && { flexShrink: 0, padding: justo ? '8px 16px' : solta ? '20px 16px' : 16, borderRadius: T.rP, background: T.bgSuave, border: T.border }) }}>
            <UsoDoDiaBar {...partesDoUso(stats, gastosHoje, entradasHoje)} />
          </div>
        )}

        {/* Meta de recuperação — só quando saiu do plano e ainda há dias restantes */}
        {stats.disponivelHoje < 0 && stats.metaRecuperacaoDiaria !== null && (
          <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: T.rP, background: T.marcaClara, display: 'flex', gap: 12 }}>
            <span style={{ flexShrink: 0, color: T.marcaTexto }}><Icone nome="alvo" tamanho={20} /></span>
            <span style={{ fontSize: T.fPeq, color: T.text, lineHeight: '20px' }}>
              {stats.metaRecuperacaoDiaria > 0
                ? `Para equilibrar, tente gastar até ${fmt(stats.metaRecuperacaoDiaria)} ${stats.diasRestantes === 1 ? 'amanhã, o último dia do ciclo' : `por dia pelos próximos ${stats.diasRestantes} dias`}.`
                : 'O que passou não se recupera até o fim do ciclo. Considere ajustar o plano.'}
            </span>
          </div>
        )}

        {/* No computador a conta fica aberta, e o que sobra da altura vai para as linhas dela; no celular, numa folha */}
        {!semDia && (computador ? (
          <section aria-label="Como chegamos aqui" style={{ marginTop: solta ? 20 : 12, ...(juntas && { flex: '1000 0 auto', maxHeight: altoDaLinha * linhasDaConta + (textosDoDia.nota ? 92 : 52), display: 'flex', flexDirection: 'column' }) }}>
            <LinhasDaConta stats={stats} gastosHoje={gastosHoje} entradasHoje={entradasHoje} folgada={juntas ? altoDaLinha : 0} explicada={alta && juntas && Math.min(altura - TOPO_DO_PAINEL - PE_DO_PAINEL, tetoDoPainel) - foraDaConta >= 60 * linhasDaConta} />
          </section>
        ) : (
          <button onClick={onAbrirConta} aria-label="Ver como o valor foi calculado" style={{
            display: 'block', minHeight: T.toque, marginTop: 8, padding: 0, border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto,
          }}>
            Como chegamos aqui?
          </button>
        ))}
      </div>}
    </div>
  );

  const avisoDeBackup = lembrarBackup && <LembreteBackup onBackup={onBackup} onAdiar={onAdiarBackup} />;

  // Encerrado o ciclo, a semana de hoje costuma ficar fora dele: no computador o lugar dela é dos dias do ciclo inteiro
  const semana = encerrado && computador ? stats.totalGastos > 0 && <GraficoPorDia state={state} stats={stats} altura={baixinha ? 64 : curta ? 140 : 108} cresce={formato === 'largo' && !curta} onVerDia={onVerDia} />
    : <WeeklyMiniChart state={state} valorDiarioBase={stats.valorDiarioBase} onAnalise={onAnalise} onVerDia={onVerDia} altura={baixinha ? 88 : formato === 'largo' && !justo ? (recentes.length === 1 ? 120 : 160) : 108} cresce={juntas} />;

  // Resumo do ciclo: ritmo + como deve fechar + quanto já foi gasto (a régua detalhada do ritmo fica na Análise)
  const resumo = (() => {
    const temProjecao = temPrevisao(stats);
    const resultado = stats.diasRestantes === 0 ? fimDoCiclo(stats) : null; // já é conhecido: a mesma frase da Análise
    const sobra = stats.projecaoDiff >= 0;
    const totalCiclo = state.valorMensal + stats.totalEntradas;
    const comGrafico = formato !== 'celular' && !naoComecou;
    const previsao = <strong style={{ ...VALOR_EM_COLUNA, fontWeight: 700, color: corDoSaldo(stats.projecaoDiff) }}>{fmt(Math.abs(stats.projecaoDiff))}</strong>;
    return (
      <Card style={{ padding: 20, ...(juntas && { display: 'flex', flexDirection: 'column', flex: '2 0 auto' }) }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Resumo do ciclo</h2>
          {rhythm.estado !== 'cedo' && <EtiquetaDeEstado cor={rhythm.cor}>{rhythm.titulo}</EtiquetaDeEstado>}
        </div>
        <div style={{ marginTop: 8, fontSize: T.fTexto, lineHeight: '20px', color: resultado || temProjecao ? T.text : T.textSec }}>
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
        {comGrafico && <GraficoDoCiclo state={state} stats={stats} cresce={juntas} minima={curta && altura >= 1000 ? (recentes.length > 5 ? 144 : 200) : encerrado && baixinha ? 136 : baixinha || curta ? 144 : 168} />}
        {/* Com o gráfico (computador), a barra diria o mesmo que ele: o lugar dela é do planejado por categoria, sem aumentar o cartão */}
        {comGrafico ? <span style={SO_PARA_LEITOR}>{Math.round(pct)}% do ciclo já foi gasto.</span> : (
          <div role="img" aria-label={`${Math.round(pct)}% do ciclo já foi gasto`}
            style={{ position: 'relative', height: 14, background: T.card, borderRadius: T.rBarra, overflow: 'hidden', marginTop: computador ? 16 : 12 }}>
            <div style={{ height: '100%', transform: parteDaBarra(pct / 100).transform, transition: 'transform 0.5s ease', background: T.marca }} />
            <div style={{ position: 'absolute', inset: 0, borderRadius: T.rBarra, boxShadow: T.contornoDaBarra }} />
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 8px', marginTop: 8, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>
          <span><strong style={{ color: T.text, fontWeight: 700 }}>{fmt(stats.totalGastos)}</strong> de {fmt(totalCiclo)}{stats.totalEntradas > 0 && ' (planejado + entradas)'}</span>
          <span>{textoDosDiasRestantes(stats)}</span>
        </div>
        {/* O planejado por categoria, sempre à vista e com o mesmo nome da aba Casa: sem nada planejado, diz para que serve */}
        {onPlanejar && !encerrado && <PlanejadoAVista categorias={planejadoDoCiclo(state)} exemplo="lazer ou transporte" emLinha={formato !== 'celular'} onPlanejar={onPlanejar} />}
      </Card>
    );
  })();

  // No computador largo, o que sobra da terceira coluna vira uma dica, em vez de fundo vazio
  const comDica = juntas && !encerrado && recentes.length < linhas - 1;
  const dica = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, borderRadius: T.rP, background: T.marcaClara, color: T.text, textAlign: 'left', fontSize: T.fTexto, lineHeight: '20px' }}>
      <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="info" tamanho={20} /></span>
      <span>{recentes.length === 0 ? 'Comece pelo que você gastou hoje. Cada lançamento atualiza o número na hora.' : 'O que você não gasta em um dia fica como margem para os próximos.'}</span>
    </div>
  );

  const movimentos = (
    <>
      {/* ── Estado vazio ─────────────────────────────────────── */}
      {state.transacoes.length === 0 && (
        <Card style={{ padding: '24px 20px', textAlign: 'center', ...((juntas || antes) && { flex: pesoDaLista, display: 'flex', flexDirection: 'column', justifyContent: 'center' }) }}>
          <Flutua chave="painel vazio"><div style={{ width: 48, height: 48, margin: '0 auto 12px', borderRadius: '50%', background: T.marcaClara, color: T.marcaTexto, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome="carteira" /></div></Flutua>
          <div ref={vazioRef} tabIndex={-1} data-lista-vazia style={{ fontSize: T.fForte, fontWeight: 800, color: T.text }}>Sem lançamentos ainda</div>
          <div style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5, marginTop: 4 }}>
            {encerrado ? 'Este ciclo terminou sem nenhum registro.' : <>Toque em <strong>Gastei!</strong> ou <strong>Recebi</strong> para registrar o primeiro lançamento do dia.</>}
          </div>
          {comDica && <div style={{ width: '100%', maxWidth: 560, margin: '24px auto 0' }}>{dica}</div>}
        </Card>
      )}

      {/* ── Últimos lançamentos ────────────────────────────── */}
      {state.transacoes.length > 0 && (
        <Card style={{ padding: '20px 20px 12px', ...((juntas || antes) && { flex: pesoDaLista, display: 'flex', flexDirection: 'column' }) }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.25, color: T.text }}>Últimos lançamentos</h2>
            <button onClick={onHistorico} style={LINK_DE_CARTAO}>Ver tudo</button>
          </div>
          {(formato === 'celular' ? recentes.slice(0, 5) : recentes.slice(0, linhas)).map((t, i) => {
            const isGasto = t.tipo === 'gasto';
            const c = isGasto ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
            const quando = (fmtDateLabel(t.data) + (temHoraReal(t.data) ? `, ${fmtTime(t.data)}` : '')).replace('-feira', ''); // como no Histórico; "Terça", para caber na linha
            const umaLinha = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
            const nome = t.descricao || (c ? c.label : 'lançamento');
            const categoria = c ? c.label : 'Entrada';
            const movimento = (
              <>
                <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, textAlign: 'center', fontSize: T.fTela, lineHeight: 1 }}>{c ? c.emoji : '💚'}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 8px', fontSize: T.fTexto, lineHeight: '20px' }}>{/* com letra ampliada o valor desce, em vez de cortar o nome */}
                    <span style={{ ...umaLinha, flex: '1 1 112px', minWidth: 0, fontWeight: 700, color: T.text }}>{t.descricao || (c ? c.label : 'Recebimento')}</span>
                    {valorEmCima && <Dinheiro valor={isGasto ? -t.valor : t.valor} style={{ marginLeft: 'auto' }} />}
                  </span>
                  <span style={{ display: 'flex', ...(formato === 'celular' && { flexWrap: 'wrap' }), fontSize: T.fPeq, lineHeight: '18px', color: T.textSec, marginTop: 2 }}><span style={{ ...umaLinha, maxWidth: '100%' }}>{categoria}</span><span style={{ flexShrink: 0, whiteSpace: 'pre' }}> · {quando}</span></span>
                </span>
                {!valorEmCima && <Dinheiro valor={isGasto ? -t.valor : t.valor} style={{ fontSize: T.fTexto }} />}
              </>
            );
            return (
              <div key={t.id} data-lancamento={t.id} tabIndex={-1} className="linha-do-painel" style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: maisLinhas ? 52 : 60, ...((juntas || antes) && { flex: '1 0 auto', maxHeight: 100 }), padding: `${maisLinhas ? 4 : 8}px 0`, borderTop: i > 0 ? T.border : 'none' }}>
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
  const semGrafico = naoComecou || (encerrado && !(stats.totalGastos > 0)) || (curta && semLancamentos); // sem "Gasto por dia"; e uma semana vazia ao lado de uma lista vazia não diz nada
  const semanaSemNada = encerrado && semanaDoCiclo(state).every(d => !(d.gasto > 0)); // no celular: encerrado, nada mais vai aparecer nela
  const presentes = semGrafico ? ['resumo', 'lista'] : ORDEM_PADRAO;
  const nomesDosCartoes = { resumo: 'Resumo do ciclo', semana: encerrado ? 'Gasto por dia' : 'Esta semana', lista: 'Últimos lançamentos' };
  const mover = (id, lado) => curta ? moverComPoucos(ordem, encerrado, presentes, id, lado) : moverCartao(ordem, formato, encerrado, presentes, id, lado);
  const trocar = (id, alvo) => curta ? trocarComPoucos(ordem, encerrado, presentes, id, alvo) : trocarCartoes(ordem, formato, encerrado, presentes, id, alvo);
  const saidasDe = id => LADOS.map(l => l[0]).filter(lado => mover(id, lado));
  const podeOrganizar = computador && !antes && presentes.some(id => saidasDe(id).length > 0);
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
    const par = curta && painelComPoucos(nova, encerrado, presentes)[encerrado ? 'inteiros' : 'lado'];
    if (par) return mudarOrdem(nova, `[data-cartao="${id}"] [data-alca]`, `${nomesDosCartoes[id]}: ${par.indexOf(id) + 1}º de ${par.length}, ${encerrado ? 'de cima para baixo' : 'da esquerda para a direita'}.`);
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
  const { arrasto, pegar, cancelar } = useArrasto(telaRef, id => presentes.filter(alvo => trocar(id, alvo)), (id, alvo) => {
    const nova = alvo && trocar(id, alvo);
    if (nova) porNoLugar(id, nova);
    else { assentar(lugares()); setAnuncio(`${nomesDosCartoes[id]} ficou no mesmo lugar.`); }
  });
  React.useEffect(() => cancelar, [formato, organizando, encerrado, presentes.join(), ordem.join(), curta]); // os cartões mudaram no meio do arrasto

  const coluna = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: formato === 'celular' ? 16 : 24 };
  const cartoes = { resumo, semana, lista: <>{movimentos}</> };
  const pesos = antes ? { lista: 1 } : !juntas ? {} : curta ? { resumo: '1 0 auto', semana: '1 0 auto', lista: pesoDaLista } : { resumo: '2 0 auto', semana: encerrado ? 1 : '1 0 auto', lista: 1 }; // os dos cartões: organizar não muda a altura de nenhum
  const naColuna = lista => lista.map(id => (
    <CartaoMovel key={id} id={id} nome={nomesDosCartoes[id]} barra={T.toque} organizando={organizando} flex={pesos[id]}
      saidas={organizando ? saidasDe(id) : []} onMover={(qual, lado) => porNoLugar(qual, mover(qual, lado))} onPegar={pegar} arrasto={arrasto}>{cartoes[id]}</CartaoMovel>
  ));
  const arranjo = curta ? painelComPoucos(ordem, encerrado, presentes) : antes ? painelAntesDoComeco(recentes.length) : null;
  const [colunaUm, ...outrasColunas] = computador ? colunasDoPainel(ordem, formato, encerrado, presentes) : [[]];
  const listaNoMeio = formato === 'largo' && ordem[0] === 'lista'; // a largura da coluna vai com ela
  const lado = { largo: 36, trilho: 24, celular: 16 }[formato];
  const botaoDoAlto = { minHeight: T.toque, flexShrink: 0, padding: '0 4px', border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.linkNoFundo };

  return (
    <div ref={telaRef} style={{ minHeight: '100%', ...(organizando && { overflow: 'clip' }) }}>

      {/* O título fica no papel; o gradiente da marca é o cabeçalho da folha do dia. "Editar ciclo" fica em "Conta e ajustes" (a foto; sem login, a engrenagem).
          No computador, a marca e a foto estão no trilho. */}
      <header style={{ padding: `${computador ? 20 : 12}px ${lado}px 12px` }}>
        <div style={{ minHeight: 44, maxWidth: larguraDoConteudo(formato, 'painel') ?? 'none', margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          {!computador && <img src="/icons/icon-192.png" alt="" width="36" height="36" style={{ borderRadius: T.rP, flexShrink: 0 }} />}
          <h1 style={{ flex: computador ? 'none' : 1, minWidth: 0, fontSize: T.fTela, fontWeight: 800, lineHeight: '28px', letterSpacing: '-0.01em', color: T.text }}>{formato === 'celular' ? 'Hoje Dá' : 'Hoje'}</h1>
          {formato === 'celular' ? <>{botaoDaConta}</> : (
            <>
              <span style={{ flex: 1, minWidth: 0, fontSize: T.fTexto, lineHeight: '20px', color: T.secNoFundo }}>{organizando && 'Arraste os cartões ou use as setas deles.'}</span>
              {organizando && ordem.some((id, i) => id !== ORDEM_PADRAO[i]) && (
                <button onClick={() => mudarOrdem(ORDEM_PADRAO, '[data-organizar]', 'Cartões na ordem padrão.')} style={botaoDoAlto}>Voltar ao padrão</button>
              )}
              {podeOrganizar && (
                <button key="organizar" data-organizar onClick={alternarModo} style={{ ...botaoDoAlto, ...(organizando && { padding: '0 20px', background: T.marcaTexto, color: '#FFFFFF' }) }}>{organizando ? 'Pronto' : 'Organizar'}</button>
              )}
              <span aria-live="polite" style={SO_PARA_LEITOR}>{anuncio}</span>
            </>
          )}
        </div>
      </header>

      {formato === 'celular' ? (
        <div style={{ ...coluna, position: 'relative', maxWidth: larguraDoConteudo(formato, 'painel'), margin: '0 auto', padding: '0 16px 32px' }}>
          {avisosDoNumero}{cartaoDoDia}{botoesDoDia}{avisoDeBackup}{!naoComecou && !semLancamentos && !semanaSemNada && semana}{resumo}{movimentos}
        </div>
      ) : (
        <div style={{ position: 'relative', padding: `0 ${lado}px calc(32px + env(safe-area-inset-bottom))` }}>
          <div style={{
            display: 'grid', gap: 24, maxWidth: antes ? 1040 : larguraDoConteudo(formato, 'painel') ?? 'none', margin: `${antes ? Math.max(0, Math.round((altura - 640) / 4)) : 0}px auto 0`,
            gridTemplateColumns: antes ? `${colunaDoDia(formato, largura)}px minmax(0, 1fr)` : curta ? 'clamp(340px, 32%, 400px) minmax(0, 1fr)' : listaNoMeio ? 'clamp(340px, 32%, 400px) min((100% - 48px - clamp(340px, 32%, 400px)) / 2, 520px) minmax(0, 1fr)' : formato === 'largo' ? 'clamp(340px, 32%, 400px) minmax(0, 1fr) min((100% - 48px - clamp(340px, 32%, 400px)) / 2, 520px)' : 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: juntas || antes ? 'stretch' : 'start',
            ...(juntas && (alta || !curta) && { minHeight: `min(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px, ${tetoDoPainel}px)` }), // com poucos numa janela mais baixa, só o conteúdo
          }}>
            <div style={coluna}>{avisosDoNumero}{cartaoDoDia}{avisoDeBackup}{naColuna(arranjo ? arranjo.doDia : colunaUm)}</div>
            {arranjo ? (
              <div key="poucos" style={coluna}>
                {naColuna(arranjo.inteiros)}
                {arranjo.lado.length > 0 && <div style={{ flex: '0 0 auto', display: 'grid', gridTemplateColumns: `repeat(${arranjo.lado.length}, minmax(0, 1fr))`, gap: 24 }}>{arranjo.lado.map(id => <div key={id} style={coluna}>{naColuna([id])}</div>)}</div>}
              </div>
            ) : outrasColunas.map((lista, i) => <div key={i} style={coluna}>{naColuna(lista)}</div>)}
          </div>
        </div>
      )}

      {contaAberta && !semDia && (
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
  const tituloRef = React.useRef(null); // só na tela do celular: lá não há campo, e o foco começa no título
  React.useEffect(() => { tituloRef.current?.focus({ preventScroll: true }); }, []);
  function continuar() {
    setConfirmSaida(false);
    (formRef.current?.querySelector('[data-foco-inicial]') ?? tituloRef.current)?.focus(); // o botão some com o foco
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
  // Depois de salvar fica a última conta: o lançamento já está no estado, e somá-lo de novo contaria duas vezes
  const planejadoRef = React.useRef(null);
  if (!saved) planejadoRef.current = isGasto && avisoDoPlanejado(state, { id: initialData?.id, categoria, valor, data: dataEditadaISO(initialData?.data, dataLancamento) });
  const planejado = planejadoRef.current;
  const descricaoDoPlanejado = planejado ? 'planejado-da-categoria' : undefined;
  const cabecaDaCategoria = (
    <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}>
      <span id="rotulo-categoria" style={{ ...ROTULO_DE_CAMPO, color: T.secNoFundo }}>Categoria</span>
      {planejado && (
        <span id="planejado-da-categoria" style={{ ...ROTULO_DE_CAMPO, display: 'flex', alignItems: 'center', gap: 8, fontWeight: planejado.acima ? 700 : 600, color: planejado.acima ? T.text : T.linkNoFundo }}>
          {planejado.acima && <span aria-hidden="true" style={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', background: T.acento }} />}
          {planejado.texto}
        </span>
      )}
      {/* Falado uma vez, quando passa: sem o valor, o texto não muda a cada algarismo */}
      <span role="status" style={SO_PARA_LEITOR}>{planejado?.acima ? `${escolhida.label}: acima do planejado` : ''}</span>
    </div>
  );

  const titulo = isEdit ? (isGasto ? 'Editar gasto' : 'Editar entrada') : (isGasto ? 'Quanto você gastou?' : 'Quanto entrou?');
  const oQueFoi = isGasto ? 'O que foi? (opcional)' : 'De onde veio? (opcional)';

  const pergunta = confirmSaida && (
    <PerguntaDeSaida role="alert" texto={isEdit ? 'Descartar as alterações?' : 'Sair sem salvar?'} emJanela={emJanela}>
      <button type="button" onClick={continuar} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={() => onVoltar()} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
  const dica = !isGasto && !isEdit && (
    <div style={{ fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>Soma ao que está disponível hoje.</div>
  );
  const botoesDasCategorias = categorias.map(c => {
    const sel = escolhida.id === c.id;
    return (
      <button key={c.id} data-escolha aria-pressed={sel} onClick={() => { escolher(c.id); haptic('light'); }} style={{
        minHeight: 60, padding: 0, borderRadius: T.rP, border: sel ? `2px solid ${T.marcaTexto}` : `1px solid ${T.borda}`,
        background: sel ? T.marcaClara : T.card, color: T.text, cursor: 'pointer',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
        fontSize: T.fPeq, fontWeight: sel ? 700 : 500, lineHeight: 1.25, fontFamily: T.font, minWidth: 0,
      }}>
        <span aria-hidden="true" style={{ fontSize: T.fTela, lineHeight: 1 }}>{c.emoji}</span>
        <span style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{c.label}</span>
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
        display: 'block', width: '100%', minHeight: 48, padding: '0 16px', borderRadius: T.rP, border: `1px solid ${T.campo}`,
        background: T.card, color: T.text, fontSize: T.fTexto, fontWeight: 500, fontFamily: T.font,
      }}
    />
  );
  const campoDaData = (
    <NativeDatePicker
      label="Data"
      value={dataLancamento}
      onChange={setDataLancamento}
      minValue={minDate && minDate <= todayStr ? minDate : undefined}
      maxValue={todayStr}
      emLinha={emJanela}
      curto={!emJanela}
      nota={outroDia ? 'Outro dia' : null}
    />
  );
  const estiloDoConfirmar = {
    borderRadius: T.rM, border: 'none', cursor: semValor ? 'default' : 'pointer',
    background: saved ? T.greenText : semValor ? T.bgAlt : T.marcaTexto,
    color: semValor ? T.textTer : '#FFFFFF',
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
      minHeight: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.redText,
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
        <button type="button" autoFocus onClick={desistirDeExcluir} style={{ ...BOTAO_CONTINUAR }}>Cancelar</button>
        <button type="button" onClick={onExcluir} style={{ ...BOTAO_DA_PERGUNTA, background: T.redText }}>Excluir</button>
      </div>
    </div>
  );

  if (emJanela) return (
    <Janela titulo={titulo} avisoNoTitulo onFechar={handleBack} onTecla={teclaNaJanela} largura={680} abaixo={pergunta} rodape={
      perguntaDeExcluir || <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {botaoExcluir}
        <button onClick={handleBack} style={{
          height: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto,
          fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer',
        }}>Cancelar</button>
        <button onClick={salvar} disabled={saved || semValor} aria-describedby={descricaoDoPlanejado} style={{ ...estiloDoConfirmar, height: 56, minWidth: 200, padding: '0 24px' }}>{textoDoConfirmar}</button>
      </div>
    }>
      <div ref={formRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <CampoDeValor value={valor} gasto={isGasto} onChange={setValor} onConfirmar={salvar} />
        <div role="group" aria-labelledby="rotulo-categoria" aria-describedby={descricaoDoPlanejado}>
          {cabecaDaCategoria}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${isGasto ? 6 : 5}, minmax(0, 1fr))`, gap: 8 }}>{botoesDasCategorias}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 12 }}>
          <div>
            <label htmlFor="campo-descricao" style={ROTULO_DE_CAMPO}>{oQueFoi}</label>
            {campoDaDescricao}
          </div>
          <div>{campoDaData}</div>
        </div>
        {dica}
      </div>
    </Janela>
  );

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }} className="screen-enter">
      <ScreenHeader
        tituloRef={tituloRef}
        title={titulo}
        onBack={handleBack}
        abaixo={pergunta}
      />
      <div className="campos" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>

        <div style={{ padding: '4px 16px 0' }}><MoneyInput value={valor} gasto={isGasto} onChange={setValor} onConfirmar={salvar} onVoltar={handleBack} /></div>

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
        {dica && <div style={{ padding: '8px 16px 0' }}>{dica}</div>}

        {(botaoExcluir || perguntaDeExcluir) && <div style={{ padding: '12px 16px 0' }}>{botaoExcluir || perguntaDeExcluir}</div>}

        <div style={{ flex: 1, minHeight: 16 }} />

        {/* Preso ao pé da tela, para confirmar sem rolar; em tela baixa tomaria o lugar das teclas */}
        <div className="pe" style={{ padding: '12px 16px calc(16px + env(safe-area-inset-bottom))', background: T.card, borderTop: `1px solid ${T.borda}`, ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1 }) }}>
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
function TelaHistorico({ state, alto = null, onExcluir, onEditar, botaoDaConta = null, memoria }) {
  const { transacoes, ciclosAnteriores = [] } = state;
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular';
  const largo = formato === 'largo';
  const aoLado = largo && transacoes.length > 0 && larguraDaGrade(largura) >= 1190; // de 1342 px de janela em diante: totais e ciclos anteriores numa coluna, e a tabela com a altura toda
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

  const categoriaDe = t => t.tipo === 'gasto' ? getCat(t.categoria) : (t.categoria ? getIncomeCat(t.categoria) : null);
  const nomeDe = t => t.descricao || categoriaDe(t)?.label || 'Recebimento';
  const doLancamento = t => {
    const isGasto = t.tipo === 'gasto', cat = categoriaDe(t);
    return {
      nome: nomeDe(t),
      categoria: cat ? cat.label : 'Entrada', emoji: cat ? cat.emoji : '💚',
      hora: temHoraReal(t.data) ? fmtTime(t.data) : '',
      valor: <><span style={SO_PARA_LEITOR}>{isGasto ? 'gasto de' : 'entrada de'}</span><Dinheiro valor={isGasto ? -t.valor : t.valor} /></>,
      fora: !doCiclo.has(t),
    };
  };
  const emojiDe = ({ emoji }) => <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, textAlign: 'center', fontSize: T.fTela, lineHeight: '28px' }}>{emoji}</span>;
  const umaLinha = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const foraDoCiclo = <strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Fora do ciclo</strong>;
  const numeroDoDia = { flexShrink: 0, minWidth: 28, fontFamily: T.fonteNumero, fontSize: T.nLista, fontWeight: 800, lineHeight: 1, fontKerning: 'none', color: T.text };
  const lado = { largo: 36, trilho: 24, celular: 16 }[formato];

  // ── Blocos da tela ──

  // A folha principal: o período, quanto saiu e quanto entrou. Valores que não cabem lado a lado ficam um embaixo do outro
  const { inicioDate } = janelaDoCiclo(state);
  const fimDate = new Date(inicioDate); fimDate.setDate(fimDate.getDate() + state.diasDoMes - 1);
  const larguraDosTotais = (aoLado || (largo && ciclosAnteriores.length > 0) ? 340 : computador && ciclosAnteriores.length > 0 ? (larguraDaGrade(largura) - 24) * 5 / 11 : Math.min(largura, 560) - 2 * lado) - 40;
  const aoLadoDoGasto = larguraDosTotais - 16 - 9 * comSinal(stats.totalEntradas).length;
  const totaisJuntos = tamanhoDoNumeroGrande(-stats.totalGastos, T.nTotal, aoLadoDoGasto) >= 40;
  const doPeriodo = larguraDosTotais < 310 ? diaCurto : diaPorExtenso;
  const periodo = <CabecalhoDaFolha titulo={`${doPeriodo(inicioDate)} a ${doPeriodo(fimDate)}`} apoio={alto && SO_VOCE_VE} direita={textoDoDiaDoCiclo(stats, state.diasDoMes)} />;
  const rotuloDoTotal = { fontSize: T.fPeq, lineHeight: '18px', color: T.textSec };
  const totais = (
    <section aria-label="Neste ciclo" style={{ borderRadius: T.rG, background: T.card, boxShadow: T.sombraFolha }}>
      {periodo}
      <div style={{ padding: '16px 20px', display: 'flex', ...(totaisJuntos ? { flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px 16px' } : { flexDirection: 'column', gap: 12 }) }}>
        <div style={{ flex: totaisJuntos ? `1 1 ${aoLadoDoGasto}px` : '1 1 auto', minWidth: 0 }}>{/* com letra ampliada, as entradas descem */}
          <div style={rotuloDoTotal}>Gasto total</div>
          <NumeroGrande valor={-stats.totalGastos} cor={corDoDinheiro(-stats.totalGastos)} maximo={T.nTotal} largura={totaisJuntos ? aoLadoDoGasto : larguraDosTotais} style={{ marginTop: 12 }} />
        </div>
        <div style={totaisJuntos ? { display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'right' } : { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <div style={rotuloDoTotal}>Entradas</div>
          <Dinheiro valor={stats.totalEntradas} style={{ lineHeight: '20px' }} />
        </div>
      </div>
    </section>
  );

  const filtros = (
    <div role="group" aria-label="Filtrar lançamentos" style={{ display: 'flex', flexWrap: 'wrap', ...(computador && { flex: '0 1 320px' }) }}>
      {[
        { id: 'todos',    label: 'Todos'    },
        { id: 'gastos',   label: 'Gastos'   },
        { id: 'entradas', label: 'Entradas' },
      ].map(f => {
        const ativo = filtroTipo === f.id;
        return (
          <button key={f.id} aria-pressed={ativo} onClick={() => { setFiltroTipo(f.id); setExpandido(null); }} style={{
            flex: 1, minHeight: T.toque, padding: '0 4px', border: 'none', borderBottom: `1px solid ${T.borda}`, background: 'none', cursor: 'pointer', outlineOffset: -3,
            fontSize: T.fTexto, fontWeight: ativo ? 700 : 500, fontFamily: T.font, color: ativo ? T.marcaTexto : T.textSec, ...(ativo && { borderBottom: `3px solid ${T.marcaTexto}` }),
          }}>{f.label}</button>
        );
      })}
    </div>
  );

  const campoDeBusca = (
    <div className="campo" style={{
      height: 48, display: 'flex', alignItems: 'center', gap: 12, padding: `0 ${busca ? 0 : 16}px 0 16px`, borderRadius: T.rP, background: T.card, border: `1px solid ${T.campo}`,
      ...(computador && { flex: '0 1 340px', minWidth: 0 }),
    }}>
      <span style={{ display: 'flex', flexShrink: 0, color: T.textSec }}><Icone nome="busca" tamanho={18} /></span>
      <input
        ref={buscaRef} className="campo-interno"
        value={busca}
        onChange={e => { setBusca(e.target.value); setExpandido(null); }}
        placeholder="Nome, categoria ou valor"
        aria-label="Buscar lançamentos"
        style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, border: 'none', background: 'none', textOverflow: 'ellipsis', fontSize: T.fTexto, fontFamily: T.font, color: T.text }}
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
    <p aria-live="polite" style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', color: T.text, ...(filtrando && emOrdem.length > 0 && { padding: `12px 0 ${computador ? 0 : 4}px` }) }}>
      {filtrando && emOrdem.length > 0 && textoDaSoma(somaDaLista(emOrdem))}
    </p>
  );

  const aviso = (icone, titulo, texto, flutua) => {
    const desenho = <div style={{ margin: '0 auto 12px', color: T.marcaTexto, display: 'flex', justifyContent: 'center' }}><Icone nome={icone} tamanho={32} /></div>;
    return (
    <div ref={vazioRef} tabIndex={-1} data-lista-vazia style={{ textAlign: 'center', padding: '40px 20px' }}>
      {flutua ? <Flutua chave="histórico vazio">{desenho}</Flutua> : desenho}
      <div style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{titulo}</div>
      <div style={{ fontSize: T.fTexto, lineHeight: '20px', color: T.textSec, marginTop: 4 }}>{texto}</div>
    </div>
    );
  };
  const semMovimentos = <section aria-label="Neste ciclo" style={{ borderRadius: T.rG, background: T.card, boxShadow: T.sombraFolha }}>{periodo}<div style={{ padding: 20 }}>{aviso('carteira', 'Nenhum lançamento ainda', <>Use os botões na tela principal<br/>para registrar gastos ou entradas.</>, true)}</div></section>;
  const nadaEncontrado = aviso('busca', 'Nada encontrado', 'Tente outro nome, categoria ou valor.');

  // Ciclos arquivados, do mais novo para o mais antigo. Não abrem nada. No computador sem a coluna ao lado, ficam em fila e rolam para o lado
  const emFila = computador && !aoLado;
  // Na fila cabe um número inteiro de ciclos (de 270 px ou mais): nenhum aparece cortado no meio do valor
  const larguraDaFila = (transacoes.length === 0 ? larguraDaGrade(largura) : largo ? larguraDaGrade(largura) - 364 : (larguraDaGrade(largura) - 24) * 6 / 11) - 40;
  const porVez = Math.max(1, Math.min(ciclosAnteriores.length, Math.floor((larguraDaFila + 41) / (270 + 41))));
  const doAnoAtual = d => new Date(d).getFullYear() === hojeDoApp().getFullYear();
  const ciclos = ciclosAnteriores.length > 0 && (
    <Card style={{ padding: '16px 20px 4px', ...(emFila && { display: 'flex', flexDirection: 'column' }) }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px', marginBottom: 4 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Ciclos anteriores</h2>
        {emFila && ciclosAnteriores.length > porVez && <span style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{ciclosAnteriores.length} ciclos, role para o lado</span>}
      </div>
      <div role="region" aria-label="Ciclos anteriores" tabIndex={emFila ? 0 : undefined} style={{ display: 'flex', ...(emFila ? { flex: 1, overflowX: 'auto', scrollbarWidth: 'thin', paddingBottom: 8 } : { flexDirection: 'column' }) }}>
        {[...ciclosAnteriores].reverse().map((c, i) => (
          <React.Fragment key={i}>
          {emFila && i > 0 && <div aria-hidden="true" style={{ flexShrink: 0, width: 1, margin: '0 20px', background: T.borda }} />}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 64, padding: '8px 0',
            ...(emFila ? { flex: `0 0 calc((100% - ${(porVez - 1) * 41}px) / ${porVez})` } : i > 0 && { borderTop: T.border }),
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', letterSpacing: '-0.01em', color: T.text }}>{c.dataInicio ? diaCurto(inicioDoCiclo(c.dataInicio)) : '?'} a {c.dataFim ? diaCurto(c.dataFim, !doAnoAtual(c.dataFim)) : '?'}</div>
              <div style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{contar(gastosDoArquivado(c), 'gasto', 'gastos')}, cota de {fmt(c.valorMensal / Math.max(1, c.diasDoMes))}</div>
            </div>
            <span style={{ flexShrink: 0, textAlign: 'right' }}>
              <Dinheiro valor={c.saldoFinal || 0} style={{ display: 'block', lineHeight: '20px' }} />
              <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{verboDoResultado(c.saldoFinal || 0).toLowerCase() || 'sem sobra'}</span>
            </span>
          </div>
          </React.Fragment>
        ))}
      </div>
    </Card>
  );

  // Embaixo dos totais, na coluna ao lado da tabela: de onde vem o gasto total, em tantas linhas quantas couberem até o pé da janela (ou da tabela, se ela for curta)
  const categorias = gastosPorCategoria(lancamentosDoCiclo(state));
  const linhasDoTotal = linhasNaColuna({ altura, lancamentos: transacoes.length, ciclos: ciclosAnteriores.length, categorias: categorias.length });
  const paraOndeFoi = aoLado && linhasDoTotal.quantas > 0 && (
    <Card style={{ padding: '16px 20px 4px' }}>
      <h2 style={{ marginBottom: 4, fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Para onde foi</h2>
      {categoriasDoFechamento(categorias, linhasDoTotal.quantas - 1).map((c, i) => (
        <div key={c.id} style={{ minHeight: linhasDoTotal.cada, display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, borderTop: i > 0 ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>
          <span style={{ display: 'flex', alignItems: 'center' }}><span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0 }}>{c.emoji}</span>{c.label}</span>
          <strong style={{ ...VALOR_EM_COLUNA, marginLeft: 'auto', fontWeight: 700 }}>{fmt(c.total)}</strong>
        </div>
      ))}
    </Card>
  );

  const picote = <div aria-hidden="true" style={{ height: 6, margin: '4px -4px', background: T.picoteDaLista }} />;

  // ── Celular: os dias numa folha só, com o picote entre eles ──
  const botaoDaLinha = {
    flex: 1, minWidth: 0, minHeight: T.toque, padding: '0 8px', borderRadius: T.rP, border: 'none', boxShadow: T.contorno, background: T.card, color: T.marcaTexto, cursor: 'pointer',
    fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, lineHeight: 1.25, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  };
  const listaPorDia = () => dias.map(([key, items], n) => {
    const { gastos, entradas } = somaDaLista(items);
    const { numero, nome } = diaDaLista(items[0].data);
    return (
    <section key={key}>
      {n > 0 && picote}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: T.toque }}>
        <h2 style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fTexto, fontWeight: 800, lineHeight: '20px', color: T.text }}>
          <span style={{ ...numeroDoDia, textAlign: 'center' }}>{numero}</span> {nome}
        </h2>
        <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0 12px', fontSize: T.fPeq, lineHeight: '18px' }}>
          {entradas > 0 && <Dinheiro valor={entradas} style={{ fontWeight: 600 }} />}
          {gastos > 0 && <Dinheiro valor={-gastos} style={{ fontWeight: 600 }} />}
        </span>
      </div>
      {items.map(t => {
          const l = doLancamento(t);
          const aberto = expandido === t.id;
          return (
              <div key={t.id} style={{ margin: aberto ? '4px -12px' : '0 -12px', borderRadius: T.rP, ...(aberto && { background: T.marcaClara }) }}>
                <button data-lancamento={t.id} aria-expanded={aberto}
                  onClick={() => { haptic('light'); setExpandido(aberto ? null : t.id); setConfirmandoId(null); }}
                  style={{
                    width: '100%', minHeight: 52, padding: '4px 12px', border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer', outlineOffset: -3,
                    fontFamily: T.font, textAlign: 'left', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px',
                  }}>
                  {emojiDe(l)}
                  <span style={{ flex: '1 1 0', minWidth: '34%' }}>{/* com letra ampliada o valor desce, e o nome aparece */}
                    <span style={{ ...umaLinha, display: 'block', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{l.nome}</span>
                    <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{l.categoria}{l.hora && <>, <span style={{ whiteSpace: 'nowrap' }}>{l.hora}</span></>}{l.fora && <> · {foraDoCiclo}</>}</span>
                  </span>
                  <span style={{ flexShrink: 0, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, fontSize: T.fTexto }}>{l.valor}<span style={{ display: 'flex', marginRight: -4, color: T.textSec }}><Icone nome={aberto ? 'cima' : 'baixo'} tamanho={16} /></span></span>
                </button>
                {aberto && (
                  <div className="fade-in" style={{ display: 'flex', gap: 8, padding: '4px 12px 12px' }}>
                    {confirmandoId !== t.id ? (
                      <>
                        <button onClick={() => { haptic('light'); acoesRef.current.onEditar(t); }} style={botaoDaLinha}><Icone nome="lapis" tamanho={18} /> Editar</button>
                        <button onClick={() => { haptic('light'); setConfirmandoId(t.id); }} style={{ ...botaoDaLinha, boxShadow: 'none', border: `2px solid ${T.redText}`, color: T.redText }}><Icone nome="lixo" tamanho={18} /> Excluir</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => { haptic('light'); setConfirmandoId(null); }} style={botaoDaLinha}>Cancelar</button>
                        <button onClick={() => apagar(t)} style={{ ...botaoDaLinha, flex: 2, boxShadow: 'none', background: T.redText, color: '#FFFFFF' }}><Icone nome="lixo" tamanho={18} /> Confirmar exclusão</button>
                      </>
                    )}
                  </div>
                )}
              </div>
          );
      })}
    </section>
    );
  });

  // ── Computador: uma tabela só, com o dia escrito na primeira linha dele. No `trilho`, a hora e a categoria ficam na segunda linha ──
  const titulo = { height: 36, padding: 0, textAlign: 'left', fontSize: T.fPeq, fontWeight: 600, color: T.textSec, borderBottom: `1px solid ${T.borda}` };
  const celula = { height: largo ? 48 : 56, padding: 0, fontSize: T.fTexto, lineHeight: '20px', color: T.text };
  const botaoDaTabela = { width: T.toque, height: T.toque, padding: 0, border: 'none', borderRadius: T.rP, color: T.textSec, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', verticalAlign: 'middle' };
  const nomes = largo ? transacoes.map(nomeDe) : [];
  const larguraDaColuna = aoLado ? descricaoNaTabelaLarga(nomes, larguraDaGrade(largura) - 340 - 24 - 48) : largo ? larguraDaDescricao(nomes) : undefined; // de todos: a busca não a move
  const tabela = () => (
    <table aria-label="Lançamentos do ciclo" className="tabela" style={{ width: '100%', marginTop: 8, tableLayout: 'fixed', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th scope="col" style={{ ...titulo, width: 148 }}>Data</th>
          {largo && <th scope="col" style={{ ...titulo, width: 80 }}>Hora</th>}
          <th scope="col" style={{ ...titulo, width: larguraDaColuna }}>Descrição</th>
          {largo && <th scope="col" style={titulo}>Categoria</th>}
          <th scope="col" style={{ ...titulo, width: largo ? 140 : 124, textAlign: 'right' }}>Valor</th>
          <th scope="col" style={{ ...titulo, width: 104, textAlign: 'right' }}>Ações</th>
        </tr>
      </thead>
      <tbody>
        {dias.map(([key, items], n) => {
          const dia = diaDaLista(items[0].data);
          return (
          <React.Fragment key={key}>
            {n > 0 && <tr aria-hidden="true"><td colSpan={largo ? 6 : 4} style={{ padding: 0 }}>{picote}</td></tr>}
            {items.map((t, i) => {
              const l = doLancamento(t);
              const { nome } = l;
              return (
            <tr key={t.id} data-lancamento={t.id} tabIndex={-1}>
              <td style={{ ...celula, whiteSpace: 'nowrap' }}>
                {i === 0 ? <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span style={numeroDoDia}>{dia.numero}</span> <strong style={{ fontWeight: 700 }}>{dia.nome}</strong></span>
                  : <span style={SO_PARA_LEITOR}>{dia.numero} {dia.nome}</span>}
              </td>
              {largo && <td style={{ ...celula, color: T.textSec }}>{l.hora}</td>}
              <td style={{ ...celula, paddingRight: 12 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {emojiDe(l)}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ ...umaLinha, display: 'block' }}>{nome}</span>
                    {(!largo || l.fora) && <span style={{ ...umaLinha, display: 'block', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{!largo && <>{l.categoria}{l.hora && `, ${l.hora}`}</>}{!largo && l.fora && ' · '}{l.fora && foraDoCiclo}</span>}
                  </span>
                </span>
              </td>
              {largo && <td style={{ ...celula, ...umaLinha, paddingRight: 12, color: T.textSec }}>{l.categoria}</td>}
              <td style={{ ...celula, textAlign: 'right', whiteSpace: 'nowrap' }}>{l.valor}</td>
              <td style={{ ...celula, textAlign: 'right', whiteSpace: 'nowrap' }}>
                <button aria-label={`Editar ${nome}`} onClick={() => { haptic('light'); acoesRef.current.onEditar(t); }} style={botaoDaTabela}><Icone nome="lapis" tamanho={18} /></button>
                <button aria-label={`Excluir ${nome}`} onClick={() => apagar(t)} style={{ ...botaoDaTabela, marginRight: -12 }}><Icone nome="lixo" tamanho={18} /></button>
              </td>
            </tr>
              );
            })}
          </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );

  const lista = React.useMemo(() => computador ? tabela() : listaPorDia(), [emOrdem, doCiclo, expandido, confirmandoId, formato, hojeKey, larguraDaColuna]);

  const temMovimentos = transacoes.length > 0;
  const temCiclos = ciclosAnteriores.length > 0;

  // No celular e no `trilho`, o fim da tela sobra embaixo do aviso de baixo
  return (
    <div ref={telaRef} style={{ minHeight: '100%' }}>
      <div style={{ maxWidth: largo ? larguraDoConteudo(formato, 'historico') + 2 * lado : 'none', margin: '0 auto', padding: `0 ${lado}px calc(${largo ? 32 : 80}px + env(safe-area-inset-bottom))` }}>
          {alto ?? <TituloNoPapel titulo="Histórico" direita={!computador && botaoDaConta} />}
          {!computador ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {temMovimentos ? (
                <>
                  {totais}
                  <Card style={{ padding: '8px 20px' }}>
                    {filtros}
                    <div style={{ margin: '12px 0 8px' }}>{campoDeBusca}</div>
                    {soma}{emOrdem.length ? lista : nadaEncontrado}
                  </Card>
                </>
              ) : semMovimentos}
              {ciclos}
            </div>
          ) : (
            <div style={{ gap: 24, ...(aoLado ? { display: 'grid', gridTemplateColumns: '340px minmax(0, 1fr)', alignItems: 'start' } : { display: 'flex', flexDirection: 'column' }) }}>
              {(temMovimentos || temCiclos) && (
                <div style={{ display: 'grid', gap: 24, ...(aoLado && ciclosAnteriores.length * 64 <= altura - 300 && { position: 'sticky', top: 24 }), gridTemplateColumns: aoLado || !temMovimentos || !temCiclos ? 'minmax(0, 1fr)' : largo ? '340px minmax(0, 1fr)' : 'minmax(0, 5fr) minmax(0, 6fr)' }}>
                  {temMovimentos && totais}
                  {paraOndeFoi}
                  {ciclos}
                </div>
              )}
              {temMovimentos ? (
                <Card style={{ padding: `16px ${largo ? 24 : 20}px` }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>{filtros}{campoDeBusca}</div>
                  {soma}{emOrdem.length ? lista : nadaEncontrado}
                </Card>
              ) : semMovimentos}
            </div>
          )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TELA 6 — Análise (previsão, ritmo, gasto por dia e por categoria, próximos dias)
// ═══════════════════════════════════════════════════════════════
// Análise em duas colunas independentes: só onde cabe sem rolar (com uma categoria só, a altura é a mesma do outro arranjo).
function empilhaNaAnalise(grupos, altura) {
  const linhas = grupos.reduce((n, g) => n + g.categorias.length, 0);
  return linhas === 1 || (linhas > 1 && altura >= 620 + 36 * grupos.length + 44 * linhas);
}

function TelaAnalise({ state, alto = null, botaoDaConta = null, onPlanejar, onVerDia, onRegistrarGasto }) {
  const hojeKey = fmtDateKey(hojeDoApp());
  const stats = React.useMemo(() => calcStats(state), [state, hojeKey]);
  const doCiclo = React.useMemo(() => lancamentosDoCiclo(state), [state, hojeKey]); // uma leitura das datas para a tela toda
  const categorias = React.useMemo(() => gastosPorCategoria(doCiclo), [doCiclo]);
  const grupos = React.useMemo(() => gastosPorGrupo(doCiclo, state), [doCiclo]);
  const maiores = React.useMemo(() => maioresGastos(doCiclo), [doCiclo]);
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
  const encerrado = stats.cicloEncerrado;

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
  // No último dia e com o ciclo encerrado não há próximos dias; sem ritmo ainda, a folha do resultado já diz o que falta
  const proximosDias = !encerrado && !naoComecou && temDados && diasParaProjetar > 0 && (
    <>Mantendo o ritmo, {diaPrevisto} sua margem deve estar em <strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{semMais(margemPrevista)}</strong>.</>
  );

  // ── Os cartões. No celular ficam numa coluna só; no computador largo, em duas ──

  const lado = { largo: 36, trilho: 24, celular: 16 }[formato];
  const grade = larguraDaGrade(largura);
  const esquerda = (grade - 24) * 0.4, direita = (grade - 24) * 0.6; // as duas colunas do computador largo

  // A folha do resultado: como o ciclo termina e a conta que leva até ele. Sem ritmo ao lado, ela ocupa a linha toda
  const blocoDosProximos = (
    <div>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Próximos dias</h2>
      <div style={{ marginTop: 4, fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{proximosDias}</div>
    </div>
  );
  // Com menos de cinco gastos não há "Maiores gastos", e as categorias não enchem a altura do gráfico: "Próximos dias" sai do ritmo e vai
  // para baixo delas, e cada coluna segue por conta própria.
  const empilha = Boolean(largo && proximosDias && maiores.length === 0 && empilhaNaAnalise(grupos, altura));
  const vazia = categorias.length === 0 && !temDados; // nada a mostrar além dela: uma folha do tamanho do conteúdo, com a ação
  const convida = vazia && !encerrado && !naoComecou;
  const estreita = computador && vazia && grupos.length === 0;
  const larguraDaFolha = (!computador ? Math.min(largura, 560) - 32 : estreita ? Math.min(grade, 720) : largo ? esquerda : grade) - 40;
  const { inicioDate } = janelaDoCiclo(state);
  const fimDate = new Date(inicioDate); fimDate.setDate(fimDate.getDate() + state.diasDoMes - 1);
  const doPeriodo = larguraDaFolha < 310 ? diaCurto : diaPorExtenso;
  const parcelas = parcelasDoResultado(state, stats).map(([nome, valor]) => nome === 'Planejado' ? [nome, fmt(valor), T.text] : [nome, comSinal(valor), corDoDinheiro(valor)]);
  const empilhadas = Math.max(...parcelas.map(p => p[1].length)) * 8.4 + 28 > larguraDaFolha / parcelas.length;
  const conta = (
    <div style={empilhadas ? { display: 'grid', gap: 8 } : { display: 'grid', gridTemplateColumns: `repeat(${parcelas.length}, minmax(0, 1fr))` }}>
      {parcelas.map(([nome, valor, cor], i) => (
        <div key={nome} style={empilhadas ? { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px' } : { minWidth: 0, ...(i > 0 && { paddingLeft: 16, borderLeft: T.border }) }}>
          <div style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{nome}</div>
          <div style={{ ...VALOR_EM_COLUNA, textAlign: 'left', marginTop: 2, fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', color: cor }}>{valor}</div>
        </div>
      ))}
    </div>
  );
  const comoTermina = (
    <section aria-label="Resultado do ciclo" style={{ borderRadius: T.rG, background: T.card, boxShadow: T.sombraFolha, display: 'flex', flexDirection: 'column' }}>
      <CabecalhoDaFolha titulo={`${doPeriodo(inicioDate)} a ${doPeriodo(fimDate)}`} apoio={alto && SO_VOCE_VE} direita={encerrado ? 'Encerrado' : textoDoDiaDoCiclo(stats, state.diasDoMes)} falta={Boolean(fim) && emCentavos(stats.projecaoDiff) < 0}>
        {fim ? (
          <>
            <h2 style={{ fontSize: T.fTexto, fontWeight: 400, lineHeight: '20px' }}>{fim.rotulo}</h2>
            <NumeroGrande valor={stats.projecaoDiff} comMais cor="inherit" maximo={computador ? T.nPrevisaoLargo : T.nPrevisao} largura={larguraDaFolha} style={{ marginTop: computador ? 12 : 16, marginBottom: 4 }} />
          </>
        ) : (
          <>
            <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px' }}>{naoComecou ? `O ciclo começa em ${diaPorExtenso(inicioDate)}` : convida ? 'Registre o primeiro gasto' : semGastoNoCiclo(stats) ? 'Nenhum gasto registrado neste ciclo.' : 'Ainda é cedo para prever'}</h2>
            <div style={{ marginTop: 4, fontSize: T.fTexto, lineHeight: '20px' }}>{naoComecou ? 'A previsão aparece depois dos primeiros dias.' : convida ? 'O gasto por dia e para onde foi o dinheiro aparecem aqui na hora. A previsão, depois de 3 dias.' : semGastoNoCiclo(stats) ? 'A previsão aparece a partir do terceiro dia com gastos.' : 'Continue registrando por pelo menos 3 dias para uma projeção confiável.'}</div>
          </>
        )}
      </CabecalhoDaFolha>
      <div style={{ flex: 1, padding: '16px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {!computador && proximosDias ? blocoDosProximos : conta}
        {convida && <div style={{ display: 'flex', marginTop: 16 }}><BotaoDeJanela principal onClick={onRegistrarGasto}>Registrar gasto</BotaoDeJanela></div>}
      </div>
    </section>
  );

  const anterior = computador && (largo ? grade >= 1180 : grade >= 800) ? cicloAnteriorResumido(state.ciclosAnteriores) : null;
  const ritmo = temDados && <SpendingGauge stats={stats} aoLado={largo || grade >= 800} anterior={anterior} margem={computador && !empilha ? proximosDias : null} />;

  const totalCat = categorias.reduce((s, c) => s + c.total, 0);
  const quantosGastos = categorias.reduce((s, c) => s + c.lancamentos.length, 0);
  const alturaDoGrafico = largo && !baixo ? 160 : computador && !baixo ? 200 : 140;
  const doGrafico = React.useMemo(() => encerrado ? gastosPorDia(state, stats).gastos : null, [state, stats]);
  const porDia = !naoComecou && totalCat > 0 && <GraficoPorDia state={state} stats={stats} altura={alturaDoGrafico} largo={largo} cresce={largo} onVerDia={onVerDia}
    apoio={doGrafico && conclusaoDosDias(doGrafico, stats.valorDiarioBase, quantosGastos, temGastoForaDosDias(state, doGrafico.length))} />;

  // No começo do ciclo a parte de cada um muda a cada gasto: só os valores
  const cedo = totalCat === 0 || cedoParaComparar(doCiclo, stats);
  // "Outros" não tem grupo: vazado, para não parecer um tom de Desejos
  const doGrupo = { essencial: { background: T.marca }, desejos: { background: T.marcaMedia } };
  const semGrupo = { background: T.card, boxShadow: T.contornoDaBarra };
  const comGasto = grupos.filter(g => g.total > 0);
  const partes = porcentagensDosGrupos(comGasto.map(g => g.total));
  const sozinhaNoGrupo = new Map(comGasto.flatMap((g, i) => { const [c, outra] = g.categorias.filter(c => c.total > 0); return outra ? [] : [[c.id, partes[i]]]; })); // a mesma porcentagem nos dois
  const comBarra = !cedo && comGasto.length > 1; // um grupo só seria uma barra inteira, sem nada a comparar
  const quadrado = g => <span aria-hidden="true" style={{ width: 12, height: 12, flexShrink: 0, borderRadius: T.rQuadro, ...(doGrupo[g.id] ?? semGrupo) }} />;

  // As colunas da lista: a barra fica entre o nome e o valor, ou embaixo deles, sem largura para ela
  const maiorNome = Math.max(0, ...grupos.flatMap(g => g.categorias.map(c => c.label.length))) * 8.6;
  const maiorValor = Math.max(80, ...grupos.flatMap(g => [fmt(g.total), ...g.categorias.map(c => c.planejado > 0 ? `de ${fmt(c.planejado)}` : '')]).map(t => t.length * 8.4));
  const larguraDaLista = (!computador ? Math.min(largura, 560) - 32 : largo ? (porDia ? esquerda : temDados ? (grade - 48) / 2 : direita) : grade) - 40;
  const justa = largo && altura < 800; // 1366×768: um pouco menos em cada bloco, para rolar menos
  const emLinha = computador && larguraDaLista - maiorNome - maiorValor - 132 >= 72;
  const poucas = categorias.length < 5;
  const emPe = poucas && temDados; // "Maiores gastos" embaixo das categorias, uma compra por linha
  const linha = { display: 'flex', alignItems: 'center', gap: 12 };
  const colunaDoValor = { ...VALOR_EM_COLUNA, minWidth: emLinha ? maiorValor : 72, flexShrink: 0, fontWeight: 700 };
  const colunaDaParte = { minWidth: 36, flexShrink: 0, textAlign: 'right', fontSize: T.fPeq, color: T.textSec };

  const linhaDaCategoria = (c, grupo) => {
    const aberta = catExpandida === c.id;
    const conta = contaDoPlanejado(c.total, c.planejado);
    const abre = c.lancamentos.length > 0; // só com planejado, não há o que abrir
    const soNome = !grupo.id && comBarra; // "Outros" é grupo e categoria ao mesmo tempo: uma linha só, com o quadrado dele
    const estilo = {
      ...linha, ...(!emLinha && { flexWrap: 'wrap', rowGap: 0 }), width: 'calc(100% + 16px)', minHeight: emLinha ? T.toque : 56, flex: catExpandida ? 'none' : '1 0 auto', margin: '0 -8px', padding: emLinha && !conta ? '0 8px' : 8, border: 'none', borderRadius: T.rP, background: 'none', outlineOffset: -3,
      fontFamily: T.font, fontSize: T.fTexto, lineHeight: '20px', textAlign: 'left', color: T.text,
    };
    // A parte do gasto é uma barra solta, do tamanho da porcentagem ao lado dela; a do planejado enche um trilho e tem a marca do limite, que fica para trás quando ele passa
    const barra = (conta || (!cedo && !soNome)) && (
      <span style={{ position: 'relative', display: 'block' }}>
        <span className="desenho" style={{ display: 'flex', height: 8, borderRadius: T.rColuna, overflow: 'hidden', ...(conta && { background: T.trilhoDaBarra }) }}>
          {!conta ? <span style={{ width: '100%', flexShrink: 0, ...parteDaBarra(c.total / totalCat), background: T.marca }} />
            : conta.acima > 0 ? <><span style={{ width: `${100 / conta.uso}%`, background: T.marca }} /><span style={{ flex: 1, background: T.acento }} /></>
            : c.total > 0 && <span style={{ width: '100%', flexShrink: 0, ...parteDaBarra(conta.uso), background: T.marca }} />}
        </span>
        {conta && <span data-limite style={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${100 / Math.max(1, conta.uso)}% - 2px)`, width: 3, borderRadius: T.rPilula, background: T.tinta }} />}
      </span>
    );
    const doPlano = conta && <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: conta.acima > 0 ? 700 : 400, lineHeight: '18px', color: conta.acima > 0 ? T.text : T.textSec }}>{textoDoPlanejado(conta, encerrado)}</span>;
    const planejado = conta && <span style={{ fontSize: T.fPeq, fontWeight: 400, lineHeight: '18px', color: T.textSec }}>de {fmt(conta.planejado)}</span>;
    const parte = !cedo && !conta && <span style={colunaDaParte}>{sozinhaNoGrupo.get(c.id) ?? porcentagem(c.total, totalCat)}</span>;
    const simbolo = soNome ? quadrado(grupo) : <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, textAlign: 'center', fontSize: T.fTela, lineHeight: '28px' }}>{c.emoji}</span>;
    const seta = <span style={{ display: 'flex', flexShrink: 0, width: 18, color: aberta ? T.marcaTexto : T.textSec, transition: 'transform 0.2s', transform: aberta ? 'rotate(90deg)' : 'none' }}>{abre && <Icone nome="dir" tamanho={18} />}</span>;
    // Embaixo do nome, a barra. Com a letra do sistema ampliada, o símbolo sobe para a linha dele
    const miolo = (
      <>
        {simbolo}
        {emLinha ? (
          <>
            <span style={{ minWidth: soNome ? 0 : maiorNome, flexShrink: 0, ...(soNome && { flex: 1, fontWeight: 800 }) }}>{c.label}</span>
            {barra && <span style={{ flex: 1, minWidth: 0 }}>{barra}{doPlano && <span style={{ display: 'block', marginTop: 4 }}>{doPlano}</span>}</span>}
            {!barra && !soNome && <span style={{ flex: 1 }} />}
            {parte}
            <span style={colunaDoValor}>{fmt(c.total)}{planejado && <span style={{ display: 'block' }}>{planejado}</span>}</span>
          </>
        ) : (
          <span style={{ ...linha, flex: '1 1 196px', minWidth: 0 }}><span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }}>
              <span style={{ marginRight: 'auto', ...(soNome && { fontWeight: 800 }) }}>{c.label}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'baseline', columnGap: 12 }}>{parte}<span style={colunaDoValor}>{fmt(c.total)}</span></span>
            </span>
            {barra && <span style={{ display: 'block', marginTop: 8 }}>{barra}</span>}
            {conta && <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, marginTop: 4 }}>{doPlano}{planejado}</span>}
          </span>{seta}</span>
        )}
        {emLinha && seta}
      </>
    );
    return (
      <div key={c.id} style={{ display: 'flex', flexDirection: 'column', ...(largo && { flex: catExpandida ? 'none' : '1 0 auto', maxHeight: aberta ? 'none' : poucas ? 80 : 64 }) }}>
        {/* O contorno do foco fica por dentro: o cartão corta o que passa dele. Com uma categoria aberta nenhuma linha estica,
            senão as do outro grupo se espalhariam até o fim da lista */}
        {abre ? <button aria-expanded={aberta} onClick={() => { haptic('light'); setCatExpandida(aberta ? null : c.id); }} style={{ ...estilo, cursor: 'pointer' }}>{miolo}</button> : <div style={estilo}>{miolo}</div>}
        {aberta && (
          <div ref={abertaRef} className="fade-in" style={{ margin: '4px 0 8px', padding: '4px 16px', borderRadius: T.rP, background: T.bgSuave, border: T.border }}>
            {c.lancamentos.map((t, i) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: i > 0 ? T.border : 'none' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{t.descricao || c.label}</div>
                  <div style={{ fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{new Date(t.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</div>
                </div>
                <Dinheiro valor={-t.valor} style={{ fontSize: T.fTexto }} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
  const porCategoria = grupos.length > 0 && (
    <Card style={{ padding: '20px 20px 8px', ...(largo && { flex: temDados && !empilha ? '1 0 auto' : 'none', display: 'flex', flexDirection: 'column' }) }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Para onde foi</h2>
        <button onClick={onPlanejar} style={LINK_DE_CARTAO}>Planejar</button>
      </div>
      <div style={{ marginTop: 2, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>
        <strong style={{ fontWeight: 700, color: T.text }}>{fmt(totalCat)}</strong> {encerrado ? 'no ciclo' : 'até hoje'}{cedo && !encerrado && totalCat > 0 && '. Ainda é cedo para comparar.'}
      </div>
      {/* Uma barra só com a parte de cada grupo; o quadrado ao lado do nome, na lista, diz qual é */}
      {comBarra && (
        <div aria-hidden="true" style={{ display: 'flex', flexShrink: 0, gap: 2, height: 14, margin: '12px 0 4px' }}>
          {comGasto.map((g, i) => <div key={g.id} style={{ width: `${g.total / totalCat * 100}%`, minWidth: 8, borderRadius: cantosDaParte(i, comGasto.length), ...(doGrupo[g.id] ?? semGrupo) }} />)}
        </div>
      )}
      <div style={{ ...(!comBarra && { marginTop: 8 }), ...(largo && !porDia && temDados ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0 48px' } : largo && { flex: 1, display: 'flex', flexDirection: 'column' }) }}>
      {grupos.map(g => g.id ? (
        <section key={g.id} aria-label={g.label} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', ...(largo && { flex: catExpandida ? 'none' : `${g.categorias.length} 0 auto` }) }}>
          <h3 style={{ ...linha, flexWrap: 'wrap', gap: computador ? '0 12px' : '0 8px', flexShrink: 0, minHeight: 36, borderBottom: `1px solid ${T.borda}`, fontSize: T.fForte, fontWeight: 800, lineHeight: '20px', color: T.text }}>
            {comBarra && quadrado(g)}
            <span style={{ flex: '1 0 auto' }}>{g.label}</span>
            {comBarra && g.total > 0 && <span style={{ ...colunaDaParte, fontWeight: 400 }}>{partes[comGasto.indexOf(g)]}</span>}
            <span style={colunaDoValor}>{fmt(g.total)}</span>
            <span aria-hidden="true" style={{ width: 18, flexShrink: 0 }} />
          </h3>
          {g.categorias.map(c => linhaDaCategoria(c, g))}
        </section>
      ) : g.categorias.map(c => linhaDaCategoria(c, g)))}
      </div>
    </Card>
  );

  // As maiores compras. Com poucas categorias, embaixo delas, para as duas colunas terminarem juntas; com muitas, embaixo do gráfico
  const maioresCompras = largo && maiores.length > 0 && (
    <Card style={{ padding: '20px 20px 12px', ...(emPe && { flex: '1 0 auto', display: 'flex', flexDirection: 'column' }) }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Maiores gastos</h2>
      <div style={{ marginTop: 4, ...(emPe ? { flex: 1, display: 'flex', flexDirection: 'column' } : { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16 }) }}>
        {maiores.map((t, i) => {
          const c = getCat(t.categoria), nome = t.descricao || c.label;
          return (
            <button key={t.id} onClick={() => onVerDia(t.id)} aria-label={`Ver ${nome} no Histórico, gasto de ${fmt(t.valor)} em ${diaPorExtenso(t.data)}`} style={{ ...linha, minWidth: 0, minHeight: emPe ? 48 : 56, ...(emPe && { flex: '1 0 auto', maxHeight: 80, ...(i > 0 && { borderTop: T.border }) }), padding: 0, border: 'none', borderRadius: emPe ? 0 : T.rP, background: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: T.font, color: T.text }}>
              <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, textAlign: 'center', fontSize: T.fTela, lineHeight: '28px' }}>{c.emoji}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px' }}>{nome}</span>
                <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}><Dinheiro valor={-t.valor} /> em {(emPe || direita >= 900 ? diaPorExtenso : diaCurto)(t.data).replace('.', '')}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );

  const coluna = { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 };
  // Com muitas categorias, as duas de baixo crescem com a janela, até o que as linhas enchem
  const cresceAte = largo && temDados && !poucas && catExpandida === null ? 370 + 36 * grupos.length + 68 * categorias.length : 0;

  return (
    <div style={{ minHeight: '100%' }}>
      <div style={{ maxWidth: larguraDoConteudo(formato, 'analise') ? larguraDoConteudo(formato, 'analise') + (computador ? 2 * lado : 0) : 'none', margin: '0 auto', padding: `0 ${lado}px calc(${computador ? PE_DO_PAINEL : 24}px + env(safe-area-inset-bottom))` }}>
        {alto ?? <TituloNoPapel titulo="Análise" direita={botaoDaConta} />}
        {estreita ? (
          <div style={{ maxWidth: 720, margin: `${Math.max(0, Math.round((altura - 480) / 4))}px auto 0` }}>{comoTermina}</div>
        ) : largo && !temDados ? ( // sem o ritmo ao lado, cada coluna fica do tamanho do conteúdo dela
          <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
            <div style={{ ...coluna, gap: 24 }}>{comoTermina}{porDia && porCategoria}</div>
            <div style={{ ...coluna, gap: 24 }}>{porDia || porCategoria}{porDia && maioresCompras}</div>
          </div>
        ) : !largo ? (
          <div style={coluna}>{!computador ? <>{comoTermina}{ritmo}{porDia}{porCategoria}</> : <>{comoTermina}{ritmo}{porCategoria}{porDia}</>}</div>
        ) : empilha ? (
          <div style={{ display: 'grid', columnGap: 24, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
            <div style={coluna}>{comoTermina}{porCategoria}<Card style={{ padding: 20, flex: '1 0 auto' }}>{blocoDosProximos}</Card></div>
            <div ref={graficoRef} style={{ ...coluna, ...(catExpandida !== null && alturaPresa && { alignSelf: 'start', minHeight: alturaPresa }) }}>{ritmo}{porDia}</div>
          </div>
        ) : (
          <div style={{ display: 'grid', columnGap: 24, rowGap: justa ? 12 : 16, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', gridTemplateRows: 'auto minmax(0, 1fr)', ...(cresceAte && { minHeight: `min(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px, ${cresceAte}px)` }) }}>
            {comoTermina}{ritmo}
            {porCategoria && <div style={{ ...coluna, ...(!porDia && { gridColumn: '1 / -1' }) }}>{porCategoria}{emPe && maioresCompras}</div>}
            {porDia && <div ref={graficoRef} style={{ ...coluna, ...(catExpandida !== null && alturaPresa && { alignSelf: 'start', minHeight: alturaPresa }) }}>{porDia}{!emPe && maioresCompras}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── GraficoPorDia — uma barra por dia do ciclo, só na família da marca ───────
// Mesma escala e mesmas cores de "Esta semana". Com o ciclo encerrado, nenhum dia é hoje.
// `cresce`: `altura` é a menor, e o gráfico ocupa o que sobrar no cartão. `conclusao`: no lugar do título; `apoio`: a linha embaixo dele; `children`: embaixo da legenda.
// Com largura, "Cota" e "Média" ficam escritas ao lado das barras, depois do último dia.
function GraficoPorDia({ state, stats, altura: minima, largo, cresce = false, conclusao, apoio = null, onVerDia, children }) {
  const livre = useAlturaLivre(cresce, minima + 24); // 24: os dias escritos embaixo
  const altura = livre.altura - 24;
  const [caixaRef, larguraToda] = useLarguraNaTela(316);
  const ref = React.useRef(null);
  const { valorDiarioBase: cota, mediaGastoPorDia: media, cicloEncerrado } = stats;
  const semCentavos = v => fmt(v).replace(/,00$/, '');
  const nomes = { cota: `Cota ${semCentavos(cota)}`, media: `Média ${semCentavos(media)}` };
  const paraOsNomes = Math.max(112, Math.max(nomes.cota.length, nomes.media.length) * 7.4 + 8);
  const aoLado = cota > 0 && larguraToda - paraOsNomes >= 440;
  const largura = larguraToda - (aoLado ? paraOsNomes : 0);
  const { dias, hoje, gastos, linha, alturas, yMedia, rotulos, eixo } = React.useMemo(() => {
    const { dias, hoje, gastos } = gastosPorDia(state, stats);
    const { linha, alturas } = escalaDaSemana([...gastos, media], cota, altura);
    const yMedia = alturas.pop();
    const linhas = [...(cota > 0 ? [{ id: 'cota', texto: nomes.cota, y: linha }] : []), ...(media > 0 ? [{ id: 'media', texto: nomes.media, y: yMedia }] : [])];
    return {
      dias, hoje, gastos, linha, alturas, yMedia, eixo: eixoDosDias(dias, hoje, cicloEncerrado, largura),
      rotulos: aoLado ? [] : rotulosDasLinhas(linhas, { alturas: alturas.map((h, i) => gastos[i] > 0 ? Math.max(h, 4) : 0), linha, dias, largura, altura }),
    };
  }, [state, stats, largura, altura]);

  const doLado = rotulosAoLado(linha, yMedia), juntas = aoLado && doLado.juntas;
  const passo = largura / dias;
  const vao = passo >= 24 ? 8 : passo >= 10 ? 4 : passo >= 5 ? 2 : passo >= 2 ? 1 : 0;
  const passa = v => passouDaCota(v, cota);
  const ehHoje = i => !cicloEncerrado && i === hoje - 1;
  const alturaDe = i => gastos[i] > 0 ? Math.max(alturas[i], 4) : 0; // dia sem gasto, ou que falta, não desenha barra
  const acima = gastos.filter(passa).length;
  const maior = Math.max(...gastos);
  const resumo = `${fmt(cota)} de cota e ${fmt(media)} de média. ${acima} ${acima === 1 ? 'dia' : 'dias'} acima da cota.${maior > 0 ? ` O maior gasto foi ${fmt(maior)}, no dia ${gastos.indexOf(maior) + 1}.` : ''}`;
  const legenda = [ // "Hoje", a cota e a média já estão escritos no gráfico, e o que falta é o chão pontilhado
    ...(cicloEncerrado || hoje > 1 ? [['Dias anteriores', { background: T.marcaMedia }]] : []),
    ...(acima ? [['Acima da cota', { background: T.acento }]] : []),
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
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{conclusao ?? 'Gasto por dia'}</h2>
      <div style={{ marginTop: 2, fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{apoio ?? (conclusao !== undefined ? `Média de ${fmt(media)} por dia, para uma cota de ${fmt(cota)}` : 'Comparado à sua cota diária')}</div>

      {/* O alvo é o gráfico inteiro, e vale o dia mais perto: 30 barras não teriam 44 de largura. Arrastar de lado troca o dia; para cima e para baixo a tela rola */}
      <div ref={livre.ref} style={{ marginTop: 24, ...livre.estilo }}>
        <div ref={caixaRef}>
        <div ref={ref} style={{ position: 'relative', width: aoLado ? largura : 'auto', cursor: doDia?.ultimo && onVerDia ? 'pointer' : 'default', touchAction: 'pan-y pinch-zoom' }}
          onPointerDown={descer} onPointerMove={mover} onPointerCancel={cancelar} onPointerLeave={sair} onClick={e => abrir(clicar(e))}>
          <div role="img" aria-label={`Gasto por dia, do dia 1 ao dia ${hoje} de ${dias}: ${resumo}`}>
            <div style={{ position: 'relative', height: altura, display: 'flex', alignItems: 'flex-end' }}>
              {dia && <div style={{ position: 'absolute', left: (dia - 0.5) * passo - Math.max(passo, 8) / 2, width: Math.max(passo, 8), top: 0, bottom: 0 }}><ColunaEscolhida /></div>}
              {gastos.map((v, i) => {
                const h = alturaDe(i);
                return (
                  <div key={i} style={{ width: passo, flexShrink: 0, padding: `0 ${vao / 2}px` }}>
                    {h > 0 && <BarraDoDia h={h} altura={altura} linha={linha} cor={ehHoje(i) ? T.marcaTexto : T.marcaMedia} passou={passa(v)} escolhida={dia === i + 1} maxima={dias > 15 ? 18 : 40} />}
                  </div>
                );
              })}
              {/* O chão: cheio até hoje, pontilhado nos dias que faltam */}
              <div style={{ position: 'absolute', left: 0, top: '100%', width: hoje * passo, borderTop: `1px solid ${T.campo}` }} />
              {hoje < dias && <div style={{ position: 'absolute', left: hoje * passo, right: 0, top: '100%', borderTop: `2px dotted ${T.campo}` }} />}
              {media > 0 && !juntas && <div style={{ position: 'absolute', left: 0, right: aoLado ? -paraOsNomes : 0, bottom: yMedia, borderTop: `2px solid ${T.marcaTexto}` }} />}
              {cota > 0 && <div style={{ position: 'absolute', left: 0, right: aoLado ? -paraOsNomes : 0, bottom: linha, borderTop: `1px dashed ${T.textTer}` }} />}
              {aoLado && ['cota', ...(media > 0 ? ['media'] : [])].map(id => (
                <span key={id} data-rotulo className="no-grafico" style={{ position: 'absolute', bottom: doLado[id], right: -paraOsNomes, fontSize: T.fPeq, fontWeight: id === 'media' ? 700 : 400, lineHeight: '18px', whiteSpace: 'nowrap', color: id === 'media' ? T.marcaTexto : T.textSec }}>{nomes[id]}</span>
              ))}
              {rotulos.map(r => (
                <span key={r.id} data-rotulo className="no-grafico" style={{
                  position: 'absolute', bottom: r.y, ...(r.x + r.w > largura - 1 ? { right: 0 } : { left: r.x }), padding: '0 4px', borderRadius: T.rP, background: T.card,
                  fontSize: T.fPeq, fontWeight: r.id === 'cota' ? 400 : 700, lineHeight: '15px', whiteSpace: 'nowrap', color: r.id === 'cota' ? T.textTer : T.marcaTexto,
                }}>{r.texto}</span>
              ))}
            </div>
            <div style={{ position: 'relative', height: 16, marginTop: 8, fontSize: T.fPeq, lineHeight: '16px' }} className="no-grafico">
              {eixo.map(r => (
                <span key={r.dia} style={{
                  position: 'absolute', whiteSpace: 'nowrap', fontWeight: r.texto === 'Hoje' ? 700 : 400, color: r.texto === 'Hoje' ? T.marcaTexto : T.textTer,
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
      </div>

      <LegendaDoGrafico itens={legenda} />
      {children}
    </Card>
  );
}

// ─── Diálogo reiniciar (v4 — com opção de carregar saldo) ────────────────────
function DialogReiniciar({ onConfirmar, onCancelar, saldoRestante }) {
  const { largura } = useLayout();
  const temSaldo = saldoRestante !== 0;
  const saldoPos = saldoRestante > 0;

  return (
    <Janela titulo="Novo ciclo" onFechar={onCancelar} rodape={<>
      {temSaldo && (
        <BotaoDeJanela principal onClick={() => onConfirmar({ carregarSaldo: true })}>
          {saldoPos ? `Levar ${fmt(saldoRestante)} para o próximo ciclo` : `Assumir dívida de ${fmt(Math.abs(saldoRestante))}`}
          <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 500, marginTop: 2 }}>
            {saldoPos ? 'Saldo será adicionado ao novo ciclo' : 'Débito será descontado do novo ciclo'}
          </span>
        </BotaoDeJanela>
      )}
      <BotaoDeJanela principal={!temSaldo} secundario={temSaldo} onClick={() => onConfirmar({ carregarSaldo: false })}>
        {/* "Do zero" soava como apagar tudo (no menu, "Recomeçar do zero" apaga mesmo): aqui só o saldo fica para trás */}
        {temSaldo ? (saldoPos ? 'Começar sem esse saldo' : 'Começar sem essa dívida') : 'Sim, iniciar novo ciclo'}
      </BotaoDeJanela>
      <BotaoDeJanela data-foco-inicial onClick={onCancelar}>Cancelar</BotaoDeJanela>
    </>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5, fontWeight: 500 }}>
        Este ciclo fica guardado no Histórico, com tudo o que você anotou. Depois você configura o novo.
      </p>

      {/* Saldo atual */}
      {temSaldo && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{saldoPos ? 'Saldo disponível' : 'Saldo negativo'}</div>
          <NumeroGrande valor={saldoRestante} maximo={T.nTotal} largura={Math.min(largura, 480) - 56} style={{ margin: '8px 0' }} />
        </div>
      )}
    </Janela>
  );
}


// O dia de exemplo das telas de entrada: a cota de hoje mais o que sobrou de ontem é o número grande. No celular é a folha do dia,
// como no painel; `painel`: solto sobre a metade de cor da janela, em tamanho maior.
function ExemploDoDia({ painel = false }) {
  const { altura, largura } = useLayout();
  const baixa = altura < 720; // tudo mais junto, para o exemplo inteiro aparecer acima do botão
  const valor = 1500, dias = 30, sobrouOntem = 20;
  const doDia = `Dia 2 de ${dias}`, conta = 'R$ 1.500 em 30 dias dão R$ 50 por dia.';
  const numero = (maximo, larguraUtil, style) => <NumeroGrande valor={valor / dias + sobrouOntem} cor="inherit" maximo={maximo} largura={larguraUtil} style={style} />;
  const uso = (
    <div style={{ padding: baixa && !painel ? '0 20px 12px' : '0 20px 20px', color: T.text, fontSize: T.fTexto, lineHeight: '20px' }}>
      <div style={{ marginBottom: baixa && !painel ? 8 : 16 }}><FaixaDaFolha><strong style={{ fontWeight: 700 }}>{fmt(sobrouOntem)}</strong> sobraram de ontem</FaixaDaFolha></div>
      <UsoDoDiaBar base={valor / dias} accBufferStart={sobrouOntem} gastosHoje={0} />
    </div>
  );
  if (painel) return (
    <section aria-label="Exemplo" style={{ fontSize: T.fTitulo, lineHeight: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 32, paddingBottom: 12, boxShadow: T.linhaNaCor, fontSize: T.fTexto, fontWeight: 700 }}>Exemplo<span>{doDia}</span></div>
      Disponível hoje
      {numero(T.nPainel, Math.min(largura / 2 - 96, 560), { marginTop: 24, marginBottom: 24 })}
      {conta}
      <Card style={{ marginTop: 32 }}>{uso}</Card>
    </section>
  );
  return (
    <section aria-label="Exemplo" style={{ borderRadius: T.rG, background: T.card, boxShadow: T.sombraFolha }}>
      <CabecalhoDaFolha titulo="Exemplo" direita={doDia} respiro={baixa ? '8px 20px 12px' : '16px 20px'}>
        Disponível hoje
        {numero(baixa ? T.nJanela : T.nFechamento, Math.min(largura, 560) - 72, { marginTop: baixa ? 8 : 16, marginBottom: baixa ? 4 : 12 })}
        <div style={baixa ? { fontSize: T.fPeq } : undefined}>{conta}</div>
      </CabecalhoDaFolha>
      {uso}
    </section>
  );
}

// `conta`: com login, de quem é e como sair, enquanto não há ciclo nem menu.
function OnboardingScreen({ onComecar, conta }) {
  const { altura, largura } = useLayout();
  const duas = emDuasPartes(largura); // a mensagem e o botão de um lado, o exemplo do outro
  const baixa = altura < 720;

  const mensagem = (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: baixa ? 8 : 24 }}>
        <img src="/icons/icon-192.png" width={baixa ? 36 : 44} height={baixa ? 36 : 44} alt="" style={{ display: 'block', borderRadius: T.rP }} />
        <span style={{ fontSize: T.fTitulo, fontWeight: 800 }}>Hoje Dá</span>
        <span style={{ padding: '0 8px', borderRadius: T.rPilula, background: T.marcaClara, color: T.marcaTexto, fontSize: T.fPeq, fontWeight: 700, lineHeight: '24px' }}>Beta</span>
      </div>
      <h1 style={{ fontSize: duas ? T.fMensagem : T.fTela, fontWeight: 800, lineHeight: duas ? 1.05 : '28px', letterSpacing: '-0.01em', textWrap: 'balance' }}>Quanto ainda dá hoje?</h1>
      <p style={{ marginTop: duas ? 24 : 4 }}>Diga quanto tem para o ciclo. O app divide pelos dias e mostra quanto dá para gastar.</p>
    </div>
  );
  const depois = <p>Anote o que gastar e o que receber. O que sobrar de um dia fica como margem para os próximos.</p>;
  const botao = <BotaoDeJanela principal onClick={onComecar}>Entendi, vamos lá</BotaoDeJanela>;

  if (duas) return (
    <EmDuasPartes T={T} painel={<ExemploDoDia painel />}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: T.fTitulo, lineHeight: 1.45 }}>
        {mensagem}
        {depois}
        <div style={{ display: 'flex', maxWidth: 360, marginTop: 16 }}>{botao}</div>
        {conta && <div style={{ display: 'flex' }}>{conta}</div>}
      </div>
    </EmDuasPartes>
  );

  return (
    <div className="screen-enter" style={{
      minHeight: '100%', padding: baixa ? '12px 16px 0' : '24px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: baixa ? 12 : 20,
      fontFamily: T.font, fontSize: T.fTexto, lineHeight: '22px', color: T.text,
    }}>
      {mensagem}
      <ExemploDoDia />
      {depois}
      {conta}

      <div style={{ display: 'flex', flexShrink: 0, ...(baixa && { position: 'sticky', bottom: 0, margin: '0 -16px', padding: '12px 16px', background: T.card, borderTop: T.border }) }}>
        {botao}
      </div>
    </div>
  );
}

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
        <div style={{ padding: '8px 0', borderTop: T.border, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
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
        <div className="fade-in" style={{ padding: '12px 0', borderTop: T.border }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
            <div style={{ fontSize: T.fTexto, fontWeight: 700, color: T.text }}>Horário do lembrete</div>
            <input
              type="time" aria-label="Horário do lembrete"
              value={cfg.hora || '21:00'}
              onChange={handleHora}
              style={{
                minHeight: 48, border: `1px solid ${T.campo}`, borderRadius: T.rP, padding: '4px 12px',
                fontSize: T.fForte, fontWeight: 700, color: T.text, background: T.card,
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

// ─── Error Boundary ───────────────────────────────────────────────────────────
// Baixa o que estiver salvo, mesmo que o app não consiga abrir (o arquivo pode ser importado depois).
function baixarBackupDeEmergencia(chave, uid) {
  const raw = (() => { try { return lerSalvo(chave); } catch { return null; } })();
  let conteudo;
  try { conteudo = JSON.stringify(montarCopia({ dados: JSON.parse(raw), casa: CASA_LIGADA && uid ? casaGuardada(localStorage, uid) : null }), null, 2); }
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
  // Um minuto sem erro depois de recarregar: o próximo é outro, e volta a pedir para recarregar primeiro
  componentDidMount() { this.semErro = setTimeout(() => { if (!this.state.error) try { sessionStorage.removeItem('hd_recarregou'); } catch {} }, 60000); }
  componentWillUnmount() { clearTimeout(this.semErro); }
  render() {
    const { chave, uid } = this.props;
    if (this.state.error) {
      // Apagar só aparece se o erro voltou depois de recarregar: uma falha do desenho não pode levar alguém a perder os dados
      const jaRecarregou = (() => { try { return sessionStorage.getItem('hd_recarregou') === '1'; } catch { return true; } })();
      // Aparelho que recusa até a leitura: recarregar não resolve, e não há o que copiar nem apagar
      const bloqueado = (() => { try { return localStorage.length < 0; } catch { return true; } })();
      const botao = { width: '100%', minHeight: T.toque, padding: '8px 20px', border: 'none', borderRadius: T.rP, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 };
      return (
        <div style={{ minHeight: '100dvh', width: '100%', padding: '32px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: T.font, background: T.fundoCheio }}>
          <div style={{ marginBottom: 12, fontSize: T.fNumero, lineHeight: 1.25 }}>😕</div>
          <h1 style={{ marginBottom: 8, fontSize: T.fTela, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.25, color: T.text }}>{bloqueado ? 'O navegador não deixa o app guardar dados' : 'Algo não funcionou'}</h1>
          <p style={{ maxWidth: 340, marginBottom: 24, fontSize: T.fTexto, color: T.textSec, lineHeight: 1.5 }}>
            {bloqueado
              ? 'Sem isso o Hoje Dá não abre. Nos ajustes do navegador, permita que este site guarde dados (cookies) e tente de novo, ou abra o app em outro navegador. Nada foi apagado.'
              : 'Seus lançamentos continuam guardados. Recarregue o app: quase sempre isso resolve.'}
          </p>
          <div style={{ width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button onClick={e => { try { sessionStorage.setItem('hd_recarregou', '1'); } catch {} window.abrirMaisNova(e.currentTarget); }} style={{ ...botao, minHeight: 56, borderRadius: T.rM, background: T.marcaTexto, color: '#FFFFFF', fontSize: T.fForte, fontWeight: 800 }}>{bloqueado ? 'Tentar de novo' : 'Recarregar'}</button>
            {chave && !bloqueado && <button onClick={() => baixarBackupDeEmergencia(chave, uid)} style={{ ...botao, background: T.card, boxShadow: T.contorno, color: T.marcaTexto }}>Guardar uma cópia</button>}
            {chave && !bloqueado && jaRecarregou && <button onClick={() => {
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
// As abas são as de `abasDe`: com a Casa são quatro, e na barra do celular o "+" de lançar fica no meio delas.
const ALTURA_DA_BARRA = 68;

function TabBar({ tela, onChange, comCasa, onLancar }) {
  return (
    <nav aria-label="Navegação principal" className={comCasa ? 'cinco-na-barra' : undefined} style={{
      height: `calc(${ALTURA_DA_BARRA}px + env(safe-area-inset-bottom))`, flexShrink: 0, display: 'flex',
      background: T.card, borderTop: `1px solid ${T.borda}`, padding: '8px 16px calc(8px + env(safe-area-inset-bottom))',
    }}>
      {abasDe(comCasa).map((aba, i) => {
        const active = tela === aba.id;
        const botao = (
          <button key={aba.id} onClick={() => onChange(aba.id)} aria-current={active ? 'page' : undefined} style={{
            flex: 1, minHeight: 51, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer', fontFamily: T.font,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
            fontSize: T.fNav, lineHeight: '14px', fontWeight: active ? 700 : 600, color: active ? T.marcaTexto : T.textTer,
          }}>
            <Icone nome={aba.icone} />
            {aba.rotulo}
          </button>
        );
        if (!(comCasa && onLancar) || i !== 2) return botao;
        return [
          <button key="lancar" onClick={onLancar} style={{
            width: 56, height: 52, flexShrink: 0, margin: '0 8px', padding: 0, border: 'none', borderRadius: T.rM, background: T.lancar, color: T.lancarTexto, boxShadow: T.sombraLancar,
            cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontFamily: T.font, fontSize: T.fNav, lineHeight: '14px', fontWeight: 700,
          }}><Icone nome="mais" />Lançar</button>,
          botao,
        ];
      })}
    </nav>
  );
}

// `contaAberta`: a janela da conta está aberta, e o item dela fica ativo, como uma aba.
// `onLancar` falta quando não há o que lançar (ciclo encerrado, sem a Casa). `pessoa`: quem está usando, com login. `baixo`: tudo cabe em 390 de altura.
function Trilho({ tela, onChange, comCasa, onLancar, onConta, contaAberta, pessoa, baixo }) {
  const item = {
    position: 'relative', width: 64, flexShrink: 0, border: 'none', borderRadius: T.rM, background: 'none', cursor: 'pointer', padding: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: baixo ? 2 : 4,
    fontFamily: T.font, fontSize: T.fNav, lineHeight: 1.2, fontWeight: 600, color: T.textTer,
  };
  const circulo = baixo ? 44 : 48;
  return (
    <div style={{
      width: 'calc(80px + env(safe-area-inset-left))', height: '100%', flexShrink: 0, overflowY: 'auto',
      display: 'flex', flexDirection: 'column', alignItems: 'center', background: T.card, borderRight: `1px solid ${T.borda}`, borderTop: `env(safe-area-inset-top) solid ${T.card}`,
      padding: `${baixo ? 8 : 16}px 0 calc(${baixo ? 8 : 12}px + env(safe-area-inset-bottom)) env(safe-area-inset-left)`,
    }}>
      {!baixo && <img src="/icons/icon-192.png" alt="" width="36" height="36" style={{ borderRadius: T.rP, flexShrink: 0, margin: '4px 0 16px' }} />}
      <nav aria-label="Navegação principal" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        {onLancar && (
          <button onClick={onLancar} style={{ ...item, height: baixo ? 60 : 76, marginBottom: 4, fontWeight: 700, color: T.marcaTexto }}>
            <span style={{
              width: circulo, height: circulo, borderRadius: T.rM, background: T.lancar, color: T.lancarTexto, boxShadow: T.sombraLancar,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}><Icone nome="mais" /></span>
            Lançar
          </button>
        )}
        {abasDe(comCasa).map(aba => {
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
        <BotaoDaConta pessoa={pessoa} onAbrir={onConta} tamanho={36} cor={T.textSec} />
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
  const { titulo = 'Não foi possível enviar', motivo, item, botao, consequencia } = textoDoBloqueio(
    envio.bloqueada,
    { dinheiro: fmt, dia: d => new Date(d).toLocaleDateString('pt-BR') },
    { junto: envio.lancamentosDoBloqueio, mudancaInteira: envio.mudancaInteira, semCiclo: envio.semCiclo },
  );
  return (
    <Janela titulo={titulo} onFechar={onFechar} rodape={<>
      {!motivo && <BotaoDeJanela data-foco-inicial principal onClick={onTentar}>Tentar de novo</BotaoDeJanela>}
      <BotaoDeJanela fundo={T.redLight} cor={T.redText} onClick={() => onDescartar(envio.bloqueada)} aria-describedby="recusa-consequencia">{botao}</BotaoDeJanela>
      <p id="recusa-consequencia" style={{ fontSize: T.fPeq, color: T.textSec, lineHeight: 1.45, textAlign: 'center' }}>{consequencia}</p>
      <BotaoDeJanela onClick={onFechar}>Fechar</BotaoDeJanela>
    </>}>
      <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55, marginBottom: 12 }}>
        {motivo ?? (antesDeSeguir
          ? 'Um item não pôde ser salvo. Resolva-o antes de encerrar ou apagar o ciclo:'
          : 'Sua conta não aceitou este item, e o que veio depois dele está esperando:')}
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
      <BotaoDeJanela data-foco-inicial principal onClick={onTerminar} aria-describedby="terminar-texto">Terminar agora</BotaoDeJanela>
      <BotaoDeJanela onClick={onFechar}>Fechar</BotaoDeJanela>
    </>}>
      <p id="terminar-texto" style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>{texto}</p>
    </Janela>
  );
}

// Há algo da Casa desta pessoa neste aparelho? Sem nada, sair não deixa marca nenhuma. A fila conta também com a Casa
// desligada: um lançamento que não chegou à conta nunca some sem a pessoa saber.
function temCasaAqui(uid) {
  return CASA_LIGADA || contarFilaDaCasa(localStorage, uid).ids.length > 0 || localStorage.getItem(chaveCasa(uid)) !== null;
}

// Sair da conta, em qualquer tela: com algo por enviar, confirma antes. As alterações do Pessoal ficam guardadas para a
// próxima vez; as da Casa são apagadas, porque são de duas pessoas. Se outra aba lançar com a pergunta aberta, ela volta com
// o número novo.
function useSaida(sinc, onSair, uid) {
  const [pergunta, setPergunta] = React.useState(null); // { pessoal, casa }
  function pedirSaida() {
    const casa = contarFilaDaCasa(localStorage, uid);
    const pessoal = Boolean(sinc?.situacao().pendentes);
    if (pessoal || casa.ids.length) setPergunta({ pessoal, casa });
    else sair(casa.ids);
  }
  async function sair(vistos) {
    if (temCasaAqui(uid)) {
      const { situacao, ...casa } = await sairDaCasa(localStorage, uid, { vistos });
      if (situacao === 'mudou') return setPergunta({ pessoal: Boolean(sinc?.situacao().pendentes), casa });
    }
    setPergunta(null);
    onSair();
  }
  const fecharSaida = () => setPergunta(null);
  return { pedirSaida, fecharSaida, janelaSair: pergunta && <JanelaSair {...pergunta} onSair={() => sair(pergunta.casa.ids)} onFechar={fecharSaida} /> };
}

// Para as telas que só têm o "Sair": o conteúdo recebe quem pede a saída.
function ComSaida({ onSair, uid, children }) {
  const { pedirSaida, janelaSair } = useSaida(null, onSair, uid);
  return <>{children(pedirSaida)}{janelaSair}</>;
}

function JanelaSair({ pessoal, casa, onSair, onFechar }) {
  const daCasa = textoDaSaida(casa);
  return (
    <Janela titulo="Sair agora?" onFechar={onFechar} rodape={daCasa ? <>
      <BotaoDeJanela principal data-foco-inicial onClick={onFechar}>Continuar aqui</BotaoDeJanela>
      <BotaoDeJanela secundario cor={T.redText} onClick={onSair}>Sair e apagar</BotaoDeJanela>
    </> : <>
      <BotaoDeJanela principal onClick={onSair}>Sair mesmo assim</BotaoDeJanela>
      <BotaoDeJanela data-foco-inicial onClick={onFechar}>Cancelar</BotaoDeJanela>
    </>}>
      {daCasa && <p role="status" style={{ fontSize: T.fTexto, color: T.text, lineHeight: 1.55, marginBottom: pessoal ? 12 : 0 }}>{daCasa}</p>}
      {pessoal && <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>
        Há alterações que ainda não estão na sua conta. Elas ficam guardadas neste aparelho e vão para lá na próxima vez que você entrar aqui com a mesma conta.
      </p>}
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

// Reabre o ciclo como ele está em `state`: o que outra aba lançou, mudou ou apagou desde então não é desfeito.
function estadoAoCancelar(state, anterior) {
  if (!anterior?.cicloId || state.configurado) return anterior ?? state;
  const fechado = (state.ciclosAnteriores || []).find(c => c.id === anterior.cicloId);
  if (!fechado) return state; // apagado em outra aba
  const { valorMensal, diasDoMes, dataInicio, transacoes } = fechado;
  return { ...anterior, valorMensal, diasDoMes, dataInicio, transacoes, ciclosAnteriores: state.ciclosAnteriores.filter(c => c !== fechado), ...preferenciasDe(state) };
}

// `preparar`: com sessão, deixa os ids como o banco aceita (ver prepararRestauracao).
// Uma cópia de antes de existir o planejado não fala dele: fica o de `atual`.
function estadoRestaurado(backup, preparar, atual = {}) {
  const pronto = preparar ? preparar(backup) : backup;
  const doAtual = preferenciasDe(atual);
  return Object.keys(doAtual).length ? { ...pronto, ...doAtual, ...preferenciasDe(pronto) } : pronto;
}

// O que "voltar" faz na tela de lançamento. `inicial` e `atual`: { valor, descricao, categoria, data } e, com a Casa, { area, pagoPor }.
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
    || atual.data !== inicial.data
    || atual.area !== inicial.area
    || atual.pagoPor !== inicial.pagoPor;
  return mudou ? 'perguntar' : 'sair';
}

// O que está por cima fecha primeiro. Os nomes são as chaves de `aberto`, no App.
const ORDEM_DE_FECHAR = ['recusa', 'sairDaConta', 'terminar', 'restaurar', 'recomecar', 'novoCiclo', 'lembretes', 'planejar', 'planejarCasa', 'passoDaCasa', 'janelaDaCasa', 'listaDaCasa', 'excluirDaCasa', 'conviteCasa', 'ajustesCasa', 'contaCasa', 'menu', 'conta', 'comecarCasa', 'organizar'];

// As telas de um mês da Casa: abrem por cima da aba de onde a pessoa veio e são sempre um nível só. `DA_CASA`: a aba e elas.
const DO_MES_DA_CASA = ['casaMes', 'casaContas', 'casaRepetem'];
const DA_CASA = ['casa', ...DO_MES_DA_CASA];
// As abas que mostram o Meu ou a Casa
const ABAS_COM_AREA = ['historico', 'analise'];

// Ao abrir ou recarregar: a aba em que a pessoa estava (ver `lerAba`), ou null, que é a de sempre. Sem ciclo, só valem as que mostram a Casa.
function abaAoAbrir(guardada, { usaCasa, configurado }) {
  const { aba, area } = guardada ?? {};
  const vale = aba === 'casa' ? usaCasa : ABAS_COM_AREA.includes(aba) && (configurado || (usaCasa && area === 'casa'));
  return vale ? aba : null;
}

// Uma versão nova só recarrega a página no painel, ou nas boas-vindas, sem nada aberto: toda janela ou pergunta entra em `aberto` ou em `modos`.
// `intacto`: nenhum toque desde que a página abriu. Aí vale também nas outras abas, porque recarregar volta para elas.
function podeRecarregar({ tela, tutorial, configurado, aberto, modos, aviso, cicloEmTroca, intacto = false }) {
  return (tutorial || (tela === 'painel' && configurado) || (intacto && ['casa', ...ABAS_COM_AREA].includes(tela))) && !Object.values({ ...aberto, ...modos }).some(Boolean) && !aviso && !cicloEmTroca;
}

// O que o voltar do navegador faz agora. 'sair': nada a fechar, o navegador segue para a página anterior.
// `origemDoMes`: a aba sob as telas do mês da Casa; `area`: o que o Histórico e a Análise mostram.
// `vindoDoMes`: o Histórico foi aberto por "Ver lançamentos", no fechamento, e volta para ele.
function destinoDoVoltar({ tela, aberto = {}, tutorial = false, configurado = true, cicloEmTroca = false, telaDoFechamento = 'painel', telaDaEdicao = null, origemDoMes = 'casa', vindoDoMes = false, area = 'meu' }) {
  const alvo = ORDEM_DE_FECHAR.find(nome => aberto[nome]);
  if (alvo) return { acao: 'fechar', alvo };
  if (tutorial) return configurado ? { acao: 'fechar', alvo: 'tutorial' } : { acao: 'sair' };
  if (tela === 'casa') return { acao: 'tela', tela: configurado ? 'painel' : 'config' }; // sem ciclo, a Casa abre por cima da configuração
  if (DO_MES_DA_CASA.includes(tela)) return { acao: 'tela', tela: origemDoMes };
  if (vindoDoMes && area === 'casa' && tela === 'historico') return { acao: 'tela', tela: 'casaMes' };
  if ((DA_CASA.includes(telaDaEdicao) || area === 'casa') && ['gasto', 'editar'].includes(tela)) return { acao: 'formulario' }; // e o lançamento dela também
  if (area === 'casa' && !configurado && ABAS_COM_AREA.includes(tela)) return { acao: 'tela', tela: 'casa' };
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
  if (acao === 'tela') return { ...contexto, tela, ...(tela === 'casaMes' && { vindoDoMes: false }) };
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
// O que a janela "Planejar" edita: de cada categoria, o valor (0: sem planejado) e o grupo.
function planoDoEstado({ planejadoCategorias, gruposCategorias }) {
  return Object.fromEntries(CATS.map(c => [c.id, { valor: emCentavos(planejadoCategorias?.[c.id]) / 100, grupo: grupoDaCategoria(c.id, gruposCategorias) }]));
}

const totalDoPlano = plano => Object.values(plano).reduce((soma, c) => soma + emCentavos(c.valor), 0) / 100;

// As categorias que a pessoa mudou desde que a janela abriu.
function mudancasDoPlano(inicial, plano) {
  return Object.keys(plano).filter(id => emCentavos(plano[id].valor) !== emCentavos(inicial[id].valor) || plano[id].grupo !== inicial[id].grupo);
}

// As porcentagens das categorias do fechamento, em inteiros que somam 100. A categoria sozinha num grupo tem a do grupo.
// `alvo` e `soma`: quando os itens são só uma parte da lista, quanto eles somam juntos e o gasto total.
function porcentagensDoFechamento(itens, grupos, alvo = 100, soma = itens.reduce((s, c) => s + emCentavos(c.total), 0)) {
  const partes = porcentagensDosGrupos(grupos.map(g => g.total));
  const lista = itens.map(c => {
    const i = grupos.findIndex(g => g.categorias.filter(x => x.total > 0).length === 1 && g.categorias.some(x => x.id === c.id && x.total > 0));
    const exata = emCentavos(c.total) * 100 / soma;
    return { texto: partes[i], exata, n: i < 0 ? Math.max(1, Math.floor(exata)) : parseInt(partes[i], 10) || 1 }; // "<1%" conta 1
  });
  const livres = lista.filter(x => !x.texto && x.exata >= 1);
  for (let falta = alvo - lista.reduce((s, x) => s + x.n, 0); falta; falta -= Math.sign(falta)) {
    const podem = falta > 0 ? livres : livres.filter(x => x.n > 1);
    if (!podem.length) break;
    const peso = x => falta > 0 ? x.exata - x.n : x.n;
    podem.reduce((a, b) => peso(b) > peso(a) ? b : a).n += Math.sign(falta);
  }
  return lista.map(x => x.texto ?? (x.exata < 1 ? '<1%' : `${x.n}%`));
}

// As mesmas, com mais ou menos categorias à vista: as quatro maiores não mudam de porcentagem com o tamanho da janela, e as de
// "Outras categorias" dividem a dela
function porcentagensDaLista(categorias, quantas, grupos) {
  const quatro = categoriasDoFechamento(categorias), lista = categoriasDoFechamento(categorias, quantas), partes = porcentagensDoFechamento(quatro, grupos);
  const numero = t => parseInt(t, 10) || 1; // "<1%" conta 1
  if (lista.length < quatro.length) return [...partes.slice(0, quantas), `${partes.slice(quantas).reduce((s, t) => s + numero(t), 0)}%`];
  if (lista.length === quatro.length) return partes;
  return [...partes.slice(0, 4), ...porcentagensDoFechamento(lista.slice(4), grupos, numero(partes[4]), categorias.reduce((s, c) => s + emCentavos(c.total), 0))];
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

// O planejado de cada categoria contra o gasto do ciclo, para o bloco "Planejado por categoria" do painel (`PlanejadoAVista`).
// Só as categorias que o app conhece e que têm planejado; com ou sem gasto.
function planejadoDoCiclo(state) {
  const gastos = gastosPorCategoria(lancamentosDoCiclo(state));
  return CATS.filter(c => emCentavos(state.planejadoCategorias?.[c.id]) > 0)
    .map(c => ({ id: c.id, gasto: gastos.find(g => g.id === c.id)?.total ?? 0, planejado: state.planejadoCategorias[c.id] }));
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
const nomeDoBotao = botao => botao.getAttribute('aria-label') ?? botao.textContent;
function linhaDaVolta({ id, ids }, naTela, existe) {
  if (naTela(id)) return id;
  if (existe) return null;
  const i = ids.indexOf(id);
  return [ids[i + 1], ids[i - 1]].find(vizinha => vizinha !== undefined && naTela(vizinha)) ?? null;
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

// As quatro maiores, e o resto numa linha só: a soma continua sendo o gasto total. Um resto de uma categoria só aparece com o nome dela.
function categoriasDoFechamento(categorias, quantas = 4) {
  if (categorias.length <= quantas + 1) return categorias;
  const resto = categorias.slice(quantas).reduce((soma, c) => soma + c.total, 0);
  return [...categorias.slice(0, quantas), ...(resto > 0 ? [{ id: 'resto', emoji: '🗂️', label: 'Outras categorias', total: resto }] : [])];
}

// ── Fechamento ── Cada conclusão só é escrita quando os dados a provam; senão, null, e o bloco usa um título neutro.

// A conta do resultado, em centavos inteiros: planejado + entradas − gasto dá sempre `resultado`. Uma fração de centavo
// vinda de uma cópia antiga fica no planejado. `pct`: a parte já gasta do que havia.
function contaDoFechamento(state, stats) {
  const resultado = emCentavos(stats.saldoTotalRestante), entradas = emCentavos(stats.totalEntradas), gasto = emCentavos(stats.totalGastos);
  const planejado = resultado - entradas + gasto;
  return { planejado: planejado / 100, entradas: entradas / 100, gasto: gasto / 100, resultado: resultado / 100, pct: usoDoCiclo(stats.totalGastos, state.valorMensal + stats.totalEntradas).pct };
}

// As linhas dela: [nome, valor escrito, cor]
function parcelasDoFechamento(conta) {
  return [['Planejado', fmt(conta.planejado), T.text], ...(conta.entradas > 0 ? [['Entradas', comSinal(conta.entradas), corDoDinheiro(conta.entradas)]] : []), ['Gastos', comSinal(-conta.gasto), corDoDinheiro(-conta.gasto)]];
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

// Quanto foi gasto em cada dia do ciclo, do primeiro até hoje. O que foi lançado depois do último dia entra nas somas
// do ciclo, mas não é gasto de nenhum dia dele.
function gastosPorDia(state, stats) {
  const fim = inicioDoCiclo(state.dataInicio);
  fim.setDate(fim.getDate() + Math.round(state.diasDoMes) - 1);
  const noCiclo = state.transacoes.filter(t => fmtDateKey(t.data) <= fmtDateKey(fim));
  const { dias, hoje, gasto } = pontosDoAcumulado({ ...state, transacoes: noCiclo }, stats);
  return { dias, hoje, gastos: gasto.slice(1).map((v, i) => Math.round((v - gasto[i]) * 100) / 100) };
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

// Poucos lançamentos para uma coluna inteira: sobraria um vazio embaixo.
// No arranjo de poucos cabem `linhasComPoucos`: nenhum lançamento some, e um a mais não troca a tela toda de lugar antes da hora.
// Encerrado, ela fica embaixo do cartão do dia, com linhas de 52, e quem diz quantas cabem é a altura.
function poucosNoPainel(quantos, altura, encerrado) {
  return quantos <= linhasComPoucos(altura, encerrado);
}
function linhasComPoucos(altura, encerrado = false) {
  if (encerrado && altura >= 860) return Math.min(8, Math.floor((altura - 572) / 52));
  return altura < 820 ? 4 : altura < 910 ? 5 : altura < 960 ? 6 : 7; // numa janela baixa, uma linha a menos em vez de rolar
}

// O `largo` com poucos lançamentos: o resumo na largura toda e, embaixo, a semana e a lista, do lado em que a ordem guardada a põe.
// O resumo não troca com a semana: é o mais alto, e ao lado dele a lista sobraria vazia. Encerrado, a lista vai para baixo do
// cartão do dia, que é curto, e os dois gráficos seguem a ordem. `lado`: lado a lado.
function painelComPoucos(ordem, encerrado, presentes = ORDEM_PADRAO) {
  const lista = ordem.filter(id => presentes.includes(id));
  if (encerrado) return { doDia: ['lista'], inteiros: lista.filter(id => id !== 'lista'), lado: [] };
  return { doDia: [], inteiros: ['resumo'], lado: lista.filter(id => id !== 'resumo') };
}

// Antes do começo do ciclo: a lista embaixo do resumo ou, a partir de quatro linhas, numa coluna ao lado dos outros dois,
// para as duas terminarem perto.
function painelAntesDoComeco(quantos) {
  return quantos > 3 ? { doDia: ['resumo'], inteiros: ['lista'], lado: [] } : { doDia: [], inteiros: ['resumo', 'lista'], lado: [] };
}

// Com poucos, só trocam os que estão lado a lado (ou, encerrado, os dois gráficos, um em cima do outro): o resto não muda de lugar.
function trocarComPoucos(ordem, encerrado, presentes, id, alvo) {
  const { inteiros, lado } = painelComPoucos(ordem, encerrado, presentes), par = encerrado ? inteiros : lado;
  if (id === alvo || par.length < 2 || !par.includes(id) || !par.includes(alvo)) return null;
  if (encerrado) return ordem.map(x => x === id ? alvo : x === alvo ? id : x);
  const graficos = ordem.filter(x => x !== 'lista');
  return ordem[0] === 'lista' ? [...graficos, 'lista'] : ['lista', ...graficos];
}
function moverComPoucos(ordem, encerrado, presentes, id, lado) {
  const { inteiros, lado: lados } = painelComPoucos(ordem, encerrado, presentes), par = encerrado ? inteiros : lados;
  const passo = { [encerrado ? 'cima' : 'esq']: -1, [encerrado ? 'baixo' : 'dir']: 1 }[lado];
  return passo && par.includes(id) ? trocarComPoucos(ordem, encerrado, presentes, id, par[par.indexOf(id) + passo]) : null;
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

// A conta do resultado da Análise, com sinal: planejado + entradas − gasto é o número da tela. Antes do fim do ciclo o
// gasto é o previsto; sem previsão ainda, o de até hoje. "Entradas" só aparece quando houve.
function parcelasDoResultado(state, stats) {
  const planejado = emCentavos(state.valorMensal), entradas = emCentavos(stats.totalEntradas);
  const previsto = stats.diasRestantes > 0 && temPrevisao(stats) && !stats.cicloEncerrado;
  const gasto = previsto ? planejado + entradas - emCentavos(stats.projecaoDiff) : emCentavos(stats.totalGastos);
  const nome = previsto ? 'Gasto previsto' : stats.cicloEncerrado ? 'Gasto' : 'Gasto até hoje';
  return [['Planejado', planejado / 100], ...(entradas > 0 ? [['Entradas', entradas / 100]] : []), [nome, -gasto / 100]];
}

// Quantas linhas de categoria cabem na coluna do Histórico, e a altura de cada uma. Com menos de três não há cartão.
// Descontados: o título e o respiro (100), os totais (196), os ciclos anteriores e o cabeçalho do próprio cartão (48).
function linhasNaColuna({ altura, lancamentos, ciclos, categorias }) {
  const livre = Math.min(altura - 100, 128 + 48 * lancamentos) - 196 - (ciclos > 0 ? 76 + 64 * ciclos : 0) - 48;
  const quantas = Math.min(categorias, Math.floor(livre / 44));
  return quantas < 3 ? { quantas: 0, cada: 0 } : { quantas, cada: Math.min(64, Math.floor(livre / quantas)) };
}

// O que vem antes do número da previsão, ou `null` quando ainda não dá para prever. Do último dia em diante o resultado já
// é conhecido, com ou sem gasto, e tem uma `frase`; encerrado o ciclo, é passado.
function fimDoCiclo(stats) {
  const { cicloEncerrado, diasRestantes, projecaoDiff } = stats;
  const positivo = projecaoDiff >= 0;
  if (cicloEncerrado) return { rotulo: 'O ciclo terminou com', frase: positivo ? 'Você terminou o ciclo dentro do plano.' : 'Você saiu do plano neste ciclo.' };
  if (diasRestantes === 0) return { rotulo: 'Hoje é o último dia, e o ciclo está com', frase: positivo ? 'Hoje é o último dia, e o ciclo está dentro do plano.' : 'Hoje é o último dia, e você saiu do plano.' };
  if (!temPrevisao(stats)) return null;
  return { rotulo: 'No ritmo atual, o ciclo termina com' };
}

// No painel do computador os cartões começam 76 px abaixo do alto da janela e param a 32 do pé.
const TOPO_DO_PAINEL = 76, PE_DO_PAINEL = 32;

// Quantos lançamentos cabem na terceira coluna do painel: 76 são o título e as margens do cartão, e 61 cada linha.
function linhasDoPainel(altura) {
  return Math.max(altura < 800 ? 9 : 10, Math.floor((altura - TOPO_DO_PAINEL - PE_DO_PAINEL - 76) / 61));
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
    { id: 'distancia', antes: '', ...(emCentavos(stats.disponivelHoje) === 0 ? { valor: '', depois: 'igual ao planejado' } : { valor: fmt(Math.abs(stats.disponivelHoje)), depois: stats.disponivelHoje < 0 ? ' acima do planejado' : ' abaixo do planejado' }), alvo: meio, xs: aoLado },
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

// Telas que já têm colunas no computador; as outras ficam numa coluna de celular ao centro.
const TELAS_EM_COLUNAS = ['painel', ...DA_CASA, 'historico', 'analise', 'fechamento'];

// Telas fora das abas que usam a janela inteira em duas partes: o que se lê ou preenche de um lado, o resultado ou a ação do outro.
const TELAS_EM_DUAS_PARTES = ['config', 'boasVindas'];

// Largura máxima do conteúdo; null é sem limite.
function larguraDoConteudo(formato, tela, largura = 0) {
  if (TELAS_EM_DUAS_PARTES.includes(tela) && emDuasPartes(largura)) return null;
  if (formato === 'celular' || !TELAS_EM_COLUNAS.includes(tela)) return 560;
  return formato === 'largo' ? 1768 : null;
}

// Sem ciclo, com a conta, o app mostra a configuração dele. A Casa não depende do ciclo.
// `naCasa`: o formulário foi aberto por ela, ou a aba mostra a Casa.
function telaQueAparece({ tela, comConta, configurado, naCasa = false }) {
  return comConta && !configurado && !DA_CASA.includes(tela) && !naCasa ? 'config' : tela;
}

// Depois de baixar a conta: quem está na Casa continua nela, com ou sem ciclo.
function telaDepoisDeBaixar(tela, configurado, naCasa = false) {
  if (DA_CASA.includes(tela) || (naCasa && ABAS_COM_AREA.includes(tela))) return tela;
  return !configurado ? 'config' : tela === 'config' ? 'painel' : tela;
}

const SEM_CASA = { retrato: null, carregado: false, indisponivel: false, diferenca: 0, erro: null, pendentes: 0, recusados: [] };
const semOuvir = () => () => {};
const sessaoDoNavegador = () => { try { return window.sessionStorage; } catch { return null; } }; // bloqueado, até o acesso a ele falha
const versaoNova = criarAtualizacao(window);

// `sinc` e `onSair` só existem com sessão; sem eles o app é só local.
// `onFaltaConta`: o app ficou sem ciclo antes de baixar a conta; o portão assume até o download.
// `trocandoCicloRef`: avisa o portão para não assumir enquanto o próximo ciclo é configurado.
// `modo`, `onModoDeUso` e `onTrazerDados`: do primeiro acesso; o último só enquanto há o que trazer.
// `onTerminarDeTrazer`: só enquanto uma importação está pela metade; `avisoTrocarCiclo` é o texto que
// recusa trocar ou apagar o ciclo nesse tempo, e `avisoImportarBackup`, o que recusa restaurar um backup.
// `pessoa`: quem está usando ({ nome, foto_url, email }), só com login.
// `casaVista`: a pessoa usa a Casa, e a aba dela aparece; `casa`: a sincronização da Casa; `abrirNaCasa`: acabou de entrar nela, ou 'convite', de volta da tela dele;
// `onConviteColado`: o código colado em "Tenho um convite".
function App({ chave = SK, uid = null, pessoa = null, sinc = null, onSair = null, onFaltaConta, trocandoCicloRef, modo, onModoDeUso, onTrazerDados, onTerminarDeTrazer, avisoTrocarCiclo = null, avisoImportarBackup = null, casaVista = false, casa = null, abrirNaCasa = false, onConviteColado }) {
  // A Casa (o retrato dela vem da própria sincronização). Uma vez à vista, a aba fica: ao criar ou entrar numa, o retrato some por um instante.
  const situacaoDaCasa = React.useSyncExternalStore(React.useMemo(() => casa ? casa.assinar : semOuvir, [casa]), casa ? casa.situacao : () => SEM_CASA);
  const [abaGuardada] = React.useState(() => lerAba(sessaoDoNavegador(), uid)); // de antes de recarregar a página
  const casaApareceuRef = React.useRef(Boolean(abrirNaCasa) || abaGuardada?.aba === 'casa');
  if (casaRespondeu(situacaoDaCasa)) casaApareceuRef.current = true;
  const comCasa = CASA_LIGADA && casaVista && casaApareceuRef.current;
  const TELAS = { config: 'config', painel: 'painel', gasto: 'gasto', extra: 'extra', historico: 'historico', editar: 'editar', analise: 'analise', fechamento: 'fechamento', casa: 'casa', casaMes: 'casaMes', casaContas: 'casaContas', casaRepetem: 'casaRepetem' };

  const estadoInicial = () => loadState(chave) || { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };

  const [state, setState]           = React.useState(estadoInicial);
  const [tela, setTela]             = React.useState(() => {
    if (comCasa && abrirNaCasa) return TELAS.casa;
    const salvo = loadState(chave), configured = salvo?.configurado;
    if (configured && !calcStats(salvo).cicloEncerrado) { // encerrado, não há o que lançar, como no painel
      const action = new URLSearchParams(window.location.search).get('action');
      if (action === 'gasto')   return TELAS.gasto;
      if (action === 'entrada') return TELAS.extra;
    }
    return abaAoAbrir(abaGuardada, { usaCasa: comCasa, configurado: configured }) ?? (configured ? TELAS.painel : TELAS.config);
  });
  const [showNovoMes, setShowNovoMes]               = React.useState(false);
  const [showMenu, setShowMenu]                     = React.useState(false);
  const [showConfirmRecomecar, setShowConfirmRecomecar] = React.useState(false);
  const [importPending, setImportPending]           = React.useState(null);
  const [conferindoCopia, setConferindoCopia]       = React.useState(false);
  const [casaNaCopia, setCasaNaCopia]               = React.useState(null); // o que dizer da Casa antes de recuperar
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
  const { pedirSaida, fecharSaida, janelaSair }     = useSaida(sinc, onSair, uid);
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
  const [comMovimento, setComMovimento]             = React.useState(movimentoLigado);
  const layout = useLayout();
  const temCasa = comCasa && Boolean(situacaoDaCasa.retrato?.casa);
  const pessoas = temCasa ? pessoasDaCasa(situacaoDaCasa.retrato, uid) : [];
  const euNaCasa = pessoas.find(p => p.eu);
  if (pessoa && euNaCasa) pessoa = { ...pessoa, cor: corDaPessoa(euNaCasa.posicao) }; // a foto do app tem a mesma cor
  const [comecandoCasa, setComecandoCasa] = React.useState(false);
  const [mesDaCasa, setMesDaCasa]         = React.useState(null); // o mês escolhido nas setas; nulo: o de agora
  const [contaDaCasaAberta, setContaDaCasaAberta] = React.useState(false); // "Como chegamos aqui", da Casa
  const [comConvite, setComConvite]       = React.useState(abrirNaCasa === 'convite'); // "Tenho um convite" já aberto
  const [showConvite, setShowConvite]     = React.useState(false);
  const [showAjustes, setShowAjustes]     = React.useState(false);
  const voltarDosAjustesRef               = React.useRef(null); // pode perguntar antes de fechar
  // As telas do mês, as janelas delas e a Casa nas abas Histórico e Análise
  const [areaDasAbas, setAreaDasAbas] = React.useState(abaGuardada?.area === 'casa' ? 'casa' : 'meu'); // vale até fechar o app
  const area = temCasa ? areaDasAbas : 'meu';
  React.useEffect(() => { if (['painel', 'casa', ...ABAS_COM_AREA].includes(tela)) guardarAba(sessaoDoNavegador(), uid, { aba: tela, area: areaDasAbas }); }, [tela, areaDasAbas]);
  const [mesDasAbas, setMesDasAbas]   = React.useState(null); // o mês das duas abas; nulo: o de agora
  const [mesAberto, setMesAberto]     = React.useState(null); // o do fechamento ou das contas
  const [vindoDoMes, setVindoDoMes]   = React.useState(false); // o Histórico aberto pelo fechamento volta para ele
  const [origemDoMes, setOrigemDoMes] = React.useState(TELAS.casa); // a aba para onde o voltar dele leva
  const [janelaGuardada, setJanelaGuardada] = React.useState(null); // { onde, janela }: só vale na tela em que foi aberta
  const [showPlanejarCasa, setShowPlanejarCasa] = React.useState(false);
  const [lancamentoPedido, setLancamentoPedido] = React.useState(null); // o que a Análise pediu para o Histórico mostrar
  const voltarDaCasaRef          = React.useRef(null); // o "voltar" das janelas das contas, que pode perguntar
  const voltarDoPlanejarCasaRef  = React.useRef(null);
  const filtrosDaCasaRef         = React.useRef(null); // a busca e a pessoa do Histórico da Casa
  const voltaDaCasaRef           = React.useRef(null); // de onde uma tela do mês foi aberta: a rolagem e o botão
  const criouCasaRef             = React.useRef(null); // a Casa pedida por este aparelho: depois dela vêm as contas que se repetem
  const retratoDaCasa = React.useMemo(() => (temCasa ? retratoComFila(situacaoDaCasa.retrato, situacaoDaCasa.pendentes) : null), [temCasa, situacaoDaCasa.retrato, situacaoDaCasa.pendentes]);
  const conectadoNaCasa = (CASA_LIGADA ? useConectado() : true) && !situacaoDaCasa.erro?.semRede; // CASA_LIGADA é constante do build
  const [formDaCasa, setFormDaCasa]       = React.useState(null); // o lançamento aberto por quem tem a Casa (ver TelaLancar); nulo: o de sempre
  const [excluindoDaCasa, setExcluindoDaCasa] = React.useState(null); // o lançamento da pergunta "Excluir este gasto da Casa?"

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
      setTela(t => telaDepoisDeBaixar(t, state.configurado, area === 'casa'));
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
    const aVista = () => document.visibilityState === 'visible';
    const conferencia = conferirDeTemposEmTempos({ conferir: () => sincronizar({ leve: true }), podeConferir: () => aVista() && navigator.onLine !== false && !sinc.situacao().bloqueada });
    const aoVoltar = () => { if (aVista()) sincronizar(); conferencia.avaliar(); };
    const gestos = ['pointerdown', 'keydown'];
    for (const g of gestos) window.addEventListener(g, conferencia.usou, { passive: true, capture: true });
    window.addEventListener('online', conferencia.avaliar);
    sincronizar();
    window.addEventListener('online', sincronizar);
    const deOutraAba = e => { if (sinc.mudouFora(e)) sincronizar(); };
    window.addEventListener('storage', deOutraAba);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      largar();
      conferencia.parar();
      for (const g of gestos) window.removeEventListener(g, conferencia.usou, { capture: true });
      window.removeEventListener('online', conferencia.avaliar);
      window.removeEventListener('online', sincronizar);
      window.removeEventListener('storage', deOutraAba);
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
    const novos = sinc.ignoradosPorDizer();
    if (novos) showSnackbar(avisoDeIgnorados(novos), null, null, 8000, false, () => sinc.ignoradosVistos(novos));
  }, [ignorados, snackbar, showMenu]);

  // O que outro aparelho tinha mudado antes (ver avisoDoOutroAparelho). Também espera o aviso que estiver na tela.
  const avisosDaConta = envio?.avisos || 0;
  React.useEffect(() => {
    if (!sinc || snackbar || showMenu || !avisosDaConta) return;
    const texto = sinc.novosAvisos();
    if (texto) showSnackbar(texto, null, null, 8000);
  }, [avisosDaConta, snackbar, showMenu]);

  // Antes de editar ou encerrar: confere a conta se faz mais de 10 segundos. Espera até 0,6 s; com a rede lenta, segue, e
  // o que chegar depois entra quando der. `fn` recebe as ações do último desenho, já com o que foi baixado.
  const acoesDaContaRef = React.useRef(null);
  const conferindoRef = React.useRef(false);
  async function comContaConferida(fn) {
    if (conferindoRef.current) return; // toque duplo
    if (sinc && navigator.onLine !== false && !sinc.situacao().bloqueada && sinc.conferidaHa() > 10000) {
      const antes = telaRef.current;
      conferindoRef.current = true;
      await Promise.race([sincronizar(), new Promise(r => setTimeout(r, 600))]);
      await new Promise(r => setTimeout(r, 50)); // o estado baixado é desenhado
      conferindoRef.current = false;
      if (telaRef.current !== antes) { // a pessoa já foi para outra tela, ou o ciclo acabou de ser encerrado em outro aparelho
        if (telaRef.current === TELAS.config && antes !== TELAS.fechamento) showSnackbar('O ciclo já foi encerrado em outro aparelho.', null, null, 8000);
        return;
      }
    }
    fn(acoesDaContaRef.current);
  }

  // `leve`: só baixa tudo se algo mudou na conta (ver espiarConta).
  // `naMudanca`: no meio de "Mudar para Casa" o baixado entra já, mesmo com o formulário aberto, que guarda o próprio texto.
  // Sem isso, o "sim" seria comparado com o valor antigo, nada seria gravado e a pergunta voltaria sempre.
  async function sincronizar({ leve, naMudanca } = {}) {
    const { estado, erro } = await sinc.sincronizarAgora({ leve });
    if (!estado) return erro;
    if (!podeTrocarEstado(naMudanca ? null : telaRef.current, prevStateRef.current)) {
      trocaAdiadaRef.current = true;
      return erro;
    }
    baixadoRef.current = estado;
    if (naMudanca && sinc.podeSubstituir(estadoRef.current)) estadoRef.current = estado; // quem espera lê logo depois
    setState(prev => sinc.podeSubstituir(prev) ? estado : prev);
    return erro;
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
      if (!sinc) persistir(next); // com login, quem grava é o registro de cada estado novo
      return next;
    });
  }

  function falhaAoGravar() { return '⚠️ Não foi possível salvar. Verifique o armazenamento do dispositivo.'; }

  // Salva e avisa se o navegador recusar (antes a falha passava em silêncio). Devolve se gravou.
  function persistir(next) {
    const gravou = sinc ? sinc.guardar(next) : saveState(next, chave);
    if (!gravou) showSnackbar(falhaAoGravar(), null, null, 6000);
    return gravou;
  }

  // `sucesso`: deu certo, e o aviso pode sair quando outro lançamento é aberto (ver avisoDeSucesso)
  function showSnackbar(message, action, onAction, duration = action ? TEMPO_AVISO_COM_ACAO : 4000, sucesso = false, aoTerminar = null) {
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    setSnackbar({ message, action, onAction, sucesso });
    snackTimerRef.current = setTimeout(() => { aoTerminar?.(); setSnackbar(null); snackTimerRef.current = null; }, duration);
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
    if (!loadState(chave)?.configurado && !DA_CASA.includes(tela) && area !== 'casa') setTela(TELAS.config); // quem acabou de entrar na Casa continua nela
  }

  // Tudo o que troca o ciclo (iniciar, editar, encerrar, cancelar, restaurar, apagar) também grava antes de mudar a tela:
  // se o aparelho recusar, o ciclo, os lançamentos e o que foi digitado ficam como estão, só com o aviso da falha.
  function handleIniciar({ valorMensal, diasDoMes, dataInicio }) {
    // isEditing = verdadeiro só quando o usuário edita a config do ciclo atual (botão <)
    // isNovoCicloRef = true quando vem do fluxo "Novo ciclo" → não carregar transações antigas
    const isEditing = !isNovoCicloRef.current && prevStateRef.current?.configurado === true;
    if (isEditing && (bloqueadoSemInternet() || contaNaoConferida())) return;
    // Outra aba pode já ter iniciado o próximo, ou mudado o saldo que a tela somou ao valor.
    const agora = sinc ? sinc.comAFila(state) : state;
    if (agora !== state) {
      setState(agora);
      if (isEditing && !mesmoCiclo(state, agora)) {
        prevStateRef.current = null;
        setTela(agora.configurado ? telaDoCiclo : TELAS.config);
        return showSnackbar('As alterações não foram salvas: este ciclo já foi encerrado em outra janela.', null, null, 8000);
      }
      if (!isEditing && agora.configurado) {
        isNovoCicloRef.current = false;
        prevStateRef.current = null;
        setTela(telaDoCiclo);
        return showSnackbar('O próximo ciclo já tinha sido iniciado em outra janela. Este é o ciclo atual.', null, null, 8000);
      }
      if ((agora.saldoAnterior || 0) !== (state.saldoAnterior || 0)) return showSnackbar('O saldo do ciclo anterior mudou em outra janela. Confira o valor antes de iniciar.', null, null, 8000);
    }
    // Se outro aparelho já encerrou este ciclo, o envio não o reabre, e a pessoa é avisada (ver gravacaoDe).
    const next = estadoIniciado(agora, isEditing ? agora : null, { valorMensal, diasDoMes, dataInicio });
    if (!persistir(next)) return;
    haptic('success');
    isNovoCicloRef.current = false;
    prevStateRef.current = null;
    setState(next); setTela(telaDoCiclo);
  }

  // Lançar e editar gravam antes de mudar o estado. Se o aparelho recusar, nada entra e `false` deixa o formulário
  // como está, com o aviso da falha: tentar de novo não duplica.
  function handleEntrada(tipo, { valor, descricao, categoria, dataLancamento }, id = novoId()) {
    const novo = { id, tipo, valor, descricao, categoria, data: dataLancamentoISO(dataLancamento) };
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
  function handleEditar({ id }, returnTela = TELAS.historico) {
    if (bloqueadoSemInternet()) return;
    const item = state.transacoes.find(t => t.id === id); // o de agora: a conta acabou de ser conferida
    if (!item) return showSnackbar('Este lançamento não está mais no ciclo atual: ele foi apagado, ou o ciclo mudou, em outro aparelho.', null, null, 8000);
    lembrarLugar(item.id, returnTela);
    if (CASA_LIGADA && temCasa && lancador && item.tipo === 'gasto') {
      setEditandoItem(item);
      return abrirFormDaCasa({ item: itemMeu(item), areaInicial: 'meu' }, TELAS.editar, returnTela);
    }
    setFormDaCasa(null); setEditReturnTela(returnTela); setEditandoItem(item); setTela(TELAS.editar);
  }

  // Excluir de dentro da edição: recusado, o formulário fica como está, com o aviso do motivo.
  function handleExcluirNaEdicao(id = editandoItem.id) {
    if (!handleExcluir(id)) return;
    setEditandoItem(null);
    setTela(editReturnTela);
  }

  function handleSalvarEdicao(campos, id = editandoItem.id) {
    if (bloqueadoSemInternet()) return false;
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
    const agora = sinc ? sinc.comAFila(state) : state; // o que outra aba anotou pode ainda não estar na tela
    if (agora !== state) {
      setState(agora);
      if (!mesmoCiclo(state, agora)) { baixadoRef.current = agora; return; } // outra aba já o encerrou: ver saiuDoCicloVisto
    }
    const reset = estadoNovoCiclo(agora, { carregarSaldo });
    if (!persistir(reset)) return; // a janela continua aberta, com o aviso dentro dela
    haptic('medium');
    prevStateRef.current = agora;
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
      if (!anterior.configurado) setTela(TELAS.config); // o ciclo foi apagado em outra aba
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

  const copiandoRef = React.useRef(false);
  async function handleExportarDados() {
    if (copiandoRef.current) return; // toque duplo: os meses antigos da Casa podem demorar até 4 s
    copiandoRef.current = true;
    const daCasa = comCasa ? await lerCasaParaCopia(casa).catch(() => null) : null;
    copiandoRef.current = false;
    const dados = montarCopia({ dados: estadoRef.current, casa: daCasa });
    baixarArquivo(`hoje-da-copia-${fmtDateKey(new Date())}.json`, JSON.stringify(dados, null, 2));
    const info = { ultimo: new Date().toISOString() };
    saveBackupInfo(info); setBackupInfo(info);
    haptic('success');
    showSnackbar(textoDaCopiaGuardada(daCasa), null, null, daCasa?.meses_sem_lancamentos.length ? 8000 : 4000, true);
  }

  function handleAdiarBackup() {
    const info = { ...backupInfo, adiadoAte: new Date(Date.now() + DIAS_ENTRE_BACKUPS * 86400000).toISOString() };
    saveBackupInfo(info); setBackupInfo(info);
  }

  function handleImportarDados() {
    if (faltaTerminarDeTrazer(avisoImportarBackup)) return;
    escolhendoArquivoRef.current = true;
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
        const dados = dadosDaCopia(json, sanitizeState);
        if (!dados) {
          showSnackbar('⚠️ Arquivo inválido ou de outro app.');
          return;
        }
        setCasaNaCopia(textoDaCasaNaCopia(json, temCasa));
        setImportPending(dados);
      } catch {
        showSnackbar('⚠️ Não foi possível ler o arquivo.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  const recuperandoRef = React.useRef(false);
  const copiaNaTelaRef = React.useRef(null); // quem desiste enquanto a conta é conferida fecha a janela: nada é recuperado
  copiaNaTelaRef.current = importPending;
  async function handleConfirmarImport() {
    if (faltaTerminarDeTrazer(avisoImportarBackup)) return setImportPending(null);
    if (!importPending || bloqueadoSemInternet()) return;
    if (contaNaoConferida()) return setImportPending(null);
    // O que outro aparelho já pôs na conta precisa estar aqui antes: senão ganha outro id, e entra duas vezes.
    if (sinc) {
      if (recuperandoRef.current) return;
      recuperandoRef.current = true;
      setConferindoCopia(true);
      const erro = await sincronizar().catch(e => e);
      await new Promise(r => setTimeout(r, 50)); // o estado baixado é desenhado
      recuperandoRef.current = false;
      setConferindoCopia(false);
      if (copiaNaTelaRef.current !== importPending) return;
      if (erro) return showSnackbar('Não deu para conferir sua conta agora. Nada foi recuperado. Tente de novo.', null, null, 8000);
    }
    if (CASA_LIGADA && casaVista) return recuperarSemOsDaCasa(importPending); // mesmo antes de a aba aparecer
    recuperar(importPending, estadoRef.current);
  }
  function recuperar(copia, state, ficaram = 0) {
    const next = estadoRestaurado(copia, sinc && (backup => prepararRestauracao(backup, state, sinc.uid)), state);
    if (!persistir(next)) return;
    haptic('success');
    setState(next);
    setImportPending(null);
    if (ficaram) showSnackbar(`Cópia recuperada. ${textoDosQueJaEstao(ficaram)}`, null, null, 8000, true);
    else showSnackbar('Cópia recuperada', null, null, 4000, true);
  }
  // O que da cópia já foi para a Casa fica de fora: contaria duas vezes. Sem a resposta dela, nada é recuperado.
  async function recuperarSemOsDaCasa(copia) {
    if (recuperandoRef.current) return;
    recuperandoRef.current = true;
    const r = casa && await semOsDaCasa(copia, { perguntar: ids => casa.executar('casa_quais', { p_ids: ids }), preparar: c => prepararRestauracao(c, estadoRef.current, uid) }).catch(() => ({ falhou: {} }));
    recuperandoRef.current = false;
    if (copiaNaTelaRef.current !== copia) return;
    if (r && !r.falhou) return recuperar(r.estado, estadoRef.current, r.ficaram); // ela pode ter demorado: vale o estado de agora
    showSnackbar(!r || r.falhou.situacao === 'sem_rede' ? 'Sem resposta agora. Recuperar a cópia precisa de internet, para conferir o que já está na Casa.' : 'Não deu para conferir o que já está na Casa. Nada foi recuperado. Tente de novo.', null, null, 8000);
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

  const fecharFormulario = tipo => { if (tipo) triggerFlash(tipo); setEditandoItem(null); setFormDaCasa(null); setTela(editReturnTela); };
  const renderTela = tela => {
    if (CASA_LIGADA && formDaCasa && ['gasto', 'editar'].includes(tela)) return formularioDaCasa();
    switch (tela) {
      case TELAS.config:    return <TelaConfig key={state.configurado ? 'editar' : 'novo'} emJanela={cicloEmJanela} voltarRef={voltarDoCicloRef} onIniciar={handleIniciar} saldoAnterior={state.saldoAnterior || 0} onCancelar={prevStateRef.current ? handleCancelarNovoMes : handleVoltarParaOnboarding} initialConfig={state.configurado ? state : null} anterior={state.ciclosAnteriores?.at(-1)} sugerido={valorSugerido(state.ciclosAnteriores)} conta={comCasa && !state.configurado && !prevStateRef.current ? <>{irParaCasa}{contaSemCiclo()}</> : contaSemCiclo()} />;
      case TELAS.painel:    return <TelaPainel state={state} uid={uid} soSeu={comCasa && temCasa} ordensRef={ordensRef} onAvisar={showSnackbar} modoOrganizar={modoOrganizar} setModoOrganizar={setModoOrganizar} alternarModoRef={alternarModoRef} onVerDia={abrirDia} flashType={flashType} onRegistrarGasto={() => abrirLancamento('gasto')} onAdicionarExtra={() => abrirLancamento('extra')} onHistorico={() => irParaMeu(TELAS.historico)} botaoDaConta={botaoDaConta} onAnalise={() => setTela(TELAS.analise)} onEditar={item => comContaConferida(a => a.handleEditar(item, TELAS.painel))} onExcluir={handleExcluir} onFechamento={() => { cicloVistoRef.current = state; setTelaDoFechamento(TELAS.painel); setTela(TELAS.fechamento); }} onPlanejar={abrirPlanejar} lembrarBackup={deveLembrarBackup(state, backupInfo, new Date(), Boolean(sinc))} onBackup={handleExportarDados} onAdiarBackup={handleAdiarBackup} avisoEnvio={envio ? avisoDeEnvio(envio, Date.now()) : null} onReenviar={envio?.bloqueada ? () => setShowRecusa(true) : handleReenviar} onTerminarDeTrazer={onTerminarDeTrazer} contaAberta={contaAberta} onAbrirConta={() => setContaAberta(true)} onFecharConta={() => setContaAberta(false)} />;
      case TELAS.casa:
        if (!comCasa) return null;
        return paginaDaCasa === 'convite'
          ? <JanelaConvidar key="convite" situacao={situacaoDaCasa} uid={uid} pessoas={pessoas} executar={casa.executar} onFechar={() => setShowConvite(false)} />
          : <React.Fragment key="casa">{paginaDaCasa !== 'conta' && <TelaCasa situacao={situacaoDaCasa} uid={uid} dados={pessoaParaCasa(pessoa)} pessoas={pessoas} comecando={comecandoCasa} comConvite={comConvite} direita={botaoDaConta}
              executar={(...pedido) => { if (pedido[0] === 'casa_criar') criouCasaRef.current = pedido[1].p_id; return casa.executar(...pedido); }} onComecar={() => setComecandoCasa(true)} onComecou={depoisDeCriarACasa} onSincronizar={() => casa?.sincronizar()}
              onConvite={onConviteColado} onAjustes={() => setShowAjustes(true)} onConvidar={abrirConvite} onPlanejar={() => setShowPlanejarCasa(true)}
              mesId={mesDaCasa} onMes={setMesDaCasa} contaAberta={aberto.contaCasa} onConta={setContaDaCasaAberta} lerMes={id => casa.lerMes(id)} descartar={id => casa.descartar(id)}
              onLancar={() => abrirLancamento('gasto')} onCorrigir={corrigirRecusado} onEditar={l => editarDaCasa(l)} onExcluir={l => { pedirExclusaoDaCasa(l, TELAS.casa); }}
              onConferir={id => abrirMes(TELAS.casaMes, id)} onContas={id => abrirMes(TELAS.casaContas, id)} onAbrirConta={id => abrirContaDaCasa({ nome: 'conta', id })} onAdicionar={tipo => abrirContaDaCasa({ nome: 'conta', inicial: { tipo } })} onPreencher={id => mudarJanelaDaCasa({ nome: 'preencher', id })} onEscolherMes={() => mudarJanelaDaCasa({ nome: 'mes' })}
              onAvisar={texto => showSnackbar(texto, null, null, 3000, true)} />}
              {temCasa && <div style={paginaDaCasa === 'conta' ? { minHeight: '100%', display: 'flex', flexDirection: 'column' } : { display: 'contents' }}><JanelasDasContas {...daCasa} voltarRef={voltarDaCasaRef} onUmaVez={lancador && voltarAUmaVez} /></div>}
              {temCasa && janelaDaCasa?.nome === 'mes' && <EscolherMes retrato={daCasa.retrato} hoje={daCasa.hoje} eu={uid} mesId={mesNaTela(daCasa.retrato.meses, mesDaCasa, daCasa.hoje)?.id} onEscolher={id => { mudarJanelaDaCasa(null); setMesDaCasa(id); }} onFechar={() => mudarJanelaDaCasa(null)} />}
            </React.Fragment>;
      case TELAS.casaMes:
        return comCasa && temCasa ? <FechamentoDoMes {...daCasa} mesId={mesAberto} voltarRef={voltarDaCasaRef} onVoltar={() => setTela(origemDoMes)} onAbrirMes={setMesAberto} onVerContas={id => abrirMes(TELAS.casaContas, id)}
          onVerLancamentos={id => { filtrosDaCasaRef.current = null; setAreaDasAbas('casa'); setMesDasAbas(id); setVindoDoMes(true); setTela(TELAS.historico); }} /> : null;
      case TELAS.casaContas:
        return comCasa && temCasa ? <Contas key={mesAberto} {...daCasa} mesId={mesAberto} voltarRef={voltarDaCasaRef} onVoltar={() => setTela(origemDoMes)} onAbrirMes={setMesAberto} /> : null;
      case TELAS.casaRepetem:
        return comCasa && temCasa ? <ContasQueSeRepetem {...daCasa} voltarRef={voltarDaCasaRef} onVoltar={() => setTela(TELAS.casa)} onPronto={() => setTela(TELAS.casa)} /> : null;
      case TELAS.fechamento: return <TelaFechamentoCiclo state={state} onVerDia={abrirDia} onNovoMes={pedirNovoCiclo} onHistorico={() => irParaMeu(TELAS.historico)} onVoltar={() => setTela(telaDoFechamento)} />;
      case TELAS.gasto:     return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo="gasto"  minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={v => handleEntrada('gasto', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(editReturnTela); }} />;
      case TELAS.extra:     return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo="extra"  minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={v => handleEntrada('extra', v)}  onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setTela(editReturnTela); }} />;
      case TELAS.historico:
        if (comCasa && area === 'casa') return <HistoricoDaCasa key="casa" {...daCasa} {...dasAbas} botaoDaConta={botaoDaConta} memoria={filtrosDaCasaRef} verId={lancamentoPedido} onEditar={l => editarDaCasa(l, TELAS.historico)}
          onVerConta={id => { const mes = retratoDaCasa.ocorrencias.find(o => o.id === id)?.mes_id; if (mes) abrirMes(TELAS.casaContas, mes, { nome: 'conta', id }); }} />;
        return <TelaHistorico state={state} alto={altoDoMeu('Meu histórico')} onExcluir={handleExcluir} onEditar={item => comContaConferida(a => a.handleEditar(item))} botaoDaConta={botaoDaConta} memoria={filtrosDoHistoricoRef} />;
      case TELAS.analise:
        if (comCasa && area === 'casa') return <AnaliseDaCasa key="casa" {...daCasa} {...dasAbas} botaoDaConta={botaoDaConta} onVerDia={id => { filtrosDaCasaRef.current = null; setLancamentoPedido(id); setTela(TELAS.historico); }} />;
        return <TelaAnalise state={state} alto={altoDoMeu('Minha análise')} onRegistrarGasto={() => abrirLancamento('gasto')} onVerDia={abrirDia} botaoDaConta={botaoDaConta} onPlanejar={abrirPlanejar} />;
      case TELAS.editar:    return <TelaEntrada state={state} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef} tipo={editandoItem?.tipo || 'gasto'} initialData={editandoItem} minDate={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} onSalvar={handleSalvarEdicao} onExcluir={() => handleExcluirNaEdicao()} onVoltar={(tipo) => { if (tipo) triggerFlash(tipo); setEditandoItem(null); setTela(editReturnTela); }} />;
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

  const telaMostrada = telaQueAparece({ tela, comConta: Boolean(sinc), configurado: state.configurado, naCasa: formDaCasa ? DA_CASA.includes(editReturnTela) || area === 'casa' : area === 'casa' && ABAS_COM_AREA.includes(tela) });
  const noFormulario = ['gasto', 'extra', 'editar'].includes(telaMostrada);

  // ── Casa ──
  // Cada tela da Casa tem a sua janela aberta: trocar de tela, de mês ou de área deixa a anterior para trás.
  const ondeEstou = [tela, ABAS_COM_AREA.includes(tela) && area, DO_MES_DA_CASA.includes(tela) && mesAberto].filter(Boolean).join(' ');
  const janelaDaCasa = temCasa && janelaGuardada?.onde === ondeEstou ? janelaGuardada.janela : null;
  const mudarJanelaDaCasa = janela => setJanelaGuardada(janela && { onde: ondeEstou, janela });
  React.useEffect(() => { setJanelaGuardada(j => (j && j.onde !== ondeEstou ? null : j)); }, [ondeEstou]);
  const snackbarRef = React.useRef(null); // o aviso de agora: a resposta de um pedido chega depois do desenho que o fez
  snackbarRef.current = snackbar;
  const daCasa = {
    retrato: retratoDaCasa, hoje: hojeDaCasa(Date.now(), situacaoDaCasa.diferenca), eu: uid, conectado: conectadoNaCasa, janela: janelaDaCasa, onJanela: mudarJanelaDaCasa,
    executar: (...pedido) => casa.executar(...pedido), lerMes: id => casa.lerMes(id),
    // Abrir uma janela só tira da tela o aviso de sucesso: a falha, e o que a outra pessoa fez, continuam
    avisar: (texto, tom) => {
      if (texto !== null) showSnackbar(texto, null, null, tom === 'ok' ? 3000 : 8000, tom === 'ok');
      else if (avisoDeSucesso(snackbarRef.current)) fecharAviso();
    },
  };
  const dasAbas = {
    mesId: mesDasAbas, onMes: setMesDasAbas, onArea: mudarArea, onAbrirMes: id => abrirMes(TELAS.casaMes, id), onPlanejar: () => setShowPlanejarCasa(true), onLancar: () => abrirLancamento('gasto'),
  };
  const altoDoMeu = titulo => (comCasa && temCasa ? <AltoDaAba titulo={titulo} area="meu" onArea={mudarArea} botaoDaConta={botaoDaConta} /> : null);
  function mudarArea(nova) {
    setLancamentoPedido(null);
    setAreaDasAbas(nova);
    setVindoDoMes(false);
    if (nova === 'meu' && !state.configurado) setTela(TELAS.config);
  }
  // Pelas abas vale a área de antes; sem ciclo, só há a da Casa. O que se toca no Hoje ou no fim do ciclo é sempre do Meu.
  function irPara(aba) {
    if (temCasa && !state.configurado && ABAS_COM_AREA.includes(aba)) setAreaDasAbas('casa');
    setTela(aba);
  }
  function irParaMeu(aba) {
    setAreaDasAbas('meu');
    setTela(aba);
  }
  function lembrarBotao() {
    const botoes = [...scrollRef.current.querySelectorAll('button')], i = botoes.indexOf(document.activeElement);
    voltaDaCasaRef.current = { tela, rolagem: scrollRef.current.scrollTop, botao: i < 0 ? null : nomeDoBotao(botoes[i]), linha: botoes[i]?.closest('[data-item]')?.querySelector('[data-lancamento]')?.dataset.lancamento };
  }
  // Uma conta aberta pelos cartões da Casa. No celular ela ocupa a tela, e a volta é para o mesmo lugar e o mesmo botão.
  function abrirContaDaCasa(janela) {
    if (contaEmTela(janela, layout.formato)) lembrarBotao();
    mudarJanelaDaCasa(janela);
  }
  // `janela`: já aberta na tela nova. De uma tela do mês para outra, o voltar continua levando à mesma aba.
  function abrirMes(telaNova, id, janela = null) {
    if (!DO_MES_DA_CASA.includes(tela)) {
      lembrarBotao();
      setOrigemDoMes(tela);
    }
    setMesAberto(id);
    setJanelaGuardada(janela && { onde: `${telaNova} ${id}`, janela });
    setTela(telaNova);
  }
  function depoisDeCriarACasa() {
    setComecandoCasa(false);
    if (!temCasa || situacaoDaCasa.retrato.casa.id !== criouCasaRef.current) return;
    criouCasaRef.current = null;
    setMesAberto(null);
    setOrigemDoMes(TELAS.casa);
    setTela(TELAS.casaRepetem);
  }
  function voltarNaJanelaDaCasa() {
    if (['preencher', 'conta', 'todas', 'pagar'].includes(janelaDaCasa.nome)) voltarDaCasaRef.current();
    else mudarJanelaDaCasa(null);
  }
  function pedirExclusaoDaCasa(l, deOnde) {
    if (!podeMexerNaCasa(l)) return;
    lembrarLugar(l.id, deOnde);
    setExcluindoDaCasa(itemDaCasa(l));
  }
  function desistirDaExclusao() {
    voltaDaEdicaoRef.current = null;
    setExcluindoDaCasa(null);
  }
  // "Todo mês" ou "Parcelada", no formulário de lançar: o que já foi digitado vai para o da conta, na aba Casa. `voltarAUmaVez` é o caminho de volta.
  function repetirDaCasa({ categoria, descricao, valor, dia, pagoPor, area }, tipo) {
    const inicial = { tipo, area, data: dia, pagoPor, categoria, valor, dia: Number(dia.slice(8)), quemPaga: pagoPor === OS_DOIS ? uid : pagoPor, ...(descricao && { descricao }), digitado: valor > 0 || Boolean(descricao) };
    setJanelaGuardada({ onde: TELAS.casa, janela: { nome: 'conta', inicial } });
    setTela(TELAS.casa);
  }
  function voltarAUmaVez({ area, ...digitado }) {
    mudarJanelaDaCasa(null);
    abrirFormDaCasa({ areaInicial: area, digitado }, TELAS.gasto, TELAS.casa);
  }
  // Lançar, editar e excluir com ela. As funções daqui usam só referências: valem em qualquer redesenho.
  const ladoDoMeu = React.useMemo(() => CASA_LIGADA && casa && sinc ? criarLadoDoMeu({
    sinc, sincronizar: () => sincronizar({ naMudanca: true }), aplicarEdicao, ler: () => estadoRef.current, mostrar: novo => { estadoRef.current = novo; setState(novo); },
  }) : null, [casa]);
  const lancador = React.useMemo(() => CASA_LIGADA && ladoDoMeu ? criarLancador({ casa, uid, meu: ladoDoMeu }) : null, [ladoDoMeu]);
  // O que já é da Casa sai do Pessoal deste aparelho: outro aparelho moveu, ou a resposta se perdeu.
  React.useEffect(() => {
    const ids = CASA_LIGADA && lancador ? lancador.jaSaoDaCasa(estadoRef.current) : [];
    if (!ids.length) return;
    for (const id of ids) ladoDoMeu.mudar(semOItem(id));
    sincronizar();
  }, [lancador, situacaoDaCasa.retrato]);
  function abrirFormDaCasa(form, telaNova, deOnde) {
    setFormDaCasa({ ...form, pedido: { ...form.pedido, item: form.item }, lancador });
    setEditReturnTela(deOnde);
    setTela(telaNova);
  }
  function lembrarLugar(id, deOnde) {
    const ids = [...scrollRef.current.querySelectorAll('[data-lancamento]')].map(e => e.dataset.lancamento);
    voltaDaEdicaoRef.current = { tela: deOnde, rolagem: scrollRef.current.scrollTop, id: String(id), ids };
  }
  function podeMexerNaCasa(l) {
    if (!l.aguardando) return !bloqueadoSemInternet();
    showSnackbar('Este gasto ainda não foi enviado. Dá para editar ou excluir assim que ele chegar à Casa.');
    return false;
  }
  function editarDaCasa(l, deOnde = TELAS.casa) {
    if (!lancador || !podeMexerNaCasa(l)) return;
    lembrarLugar(l.id, deOnde);
    abrirFormDaCasa({ item: itemDaCasa(l), areaInicial: 'casa' }, TELAS.editar, deOnde);
  }
  // Um gasto que o banco não aceitou: o formulário abre com ele, e o que for lançado entra no lugar dele.
  function corrigirRecusado(op, acao) {
    if (!lancador) return;
    if (!temCasa && (!state.configurado || calcStats(state).cicloEncerrado)) return showSnackbar('Para lançar no Meu, comece um ciclo antes. O gasto continua guardado aqui.', null, null, 6000);
    abrirFormDaCasa({
      rascunho: { valor: op.valor, categoria: op.categoria, descricao: op.descricao, data: op.data, pago_por: op.pagoPor }, areaInicial: acao === 'Lançar no Meu' ? 'meu' : 'casa', pedido: { noLugarDe: op.id, data: op.data },
    }, TELAS.gasto, TELAS.casa);
  }
  function salvarNoMeu(campos) {
    const { item, pedido } = formDaCasa;
    if (item) return handleSalvarEdicao(campos, item.id);
    if (pedido.noLugarDe === undefined) return handleEntrada('gasto', campos);
    const { recusados, semDestino } = casa.situacao();
    if (![...recusados, ...semDestino].some(op => op.id === pedido.noLugarDe)) {
      showSnackbar('Este gasto já foi resolvido em outra janela. Nada foi lançado agora.', null, null, 6000);
      return false;
    }
    const id = lancador.idNoMeu(pedido.noLugarDe); // o mesmo em qualquer aba: nunca entra duas vezes
    if (!state.transacoes.some(t => t.id === id) && handleEntrada('gasto', campos, id) === false) return false;
    casa.descartar(pedido.noLugarDe);
  }
  async function excluirDaCasa(pedido, escolha) {
    const r = await lancador.apagar(pedido, escolha);
    if (r?.fim !== 'feito') return r;
    haptic('error');
    const { id } = pedido.item;
    setFormDaCasa(f => (f?.pedido === pedido ? null : f));
    if (telaRef.current === TELAS.editar) setTela(editReturnTela);
    setExcluindoDaCasa(null);
    requestAnimationFrame(() => { // pela lista do computador: a linha some com o foco, que vai para a vizinha
      const volta = voltaDaEdicaoRef.current;
      if (!volta || volta.id !== String(id)) return;
      voltaDaEdicaoRef.current = null;
      const achar = alvo => [...scrollRef.current.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === alvo);
      const vizinha = linhaDaVolta(volta, alvo => Boolean(achar(alvo)), false);
      if (vizinha) achar(vizinha).focus({ preventScroll: true });
    });
    showSnackbar('Gasto excluído da Casa', null, null, 4000, true);
    return r;
  }

  React.useEffect(() => { if (!noFormulario) setFormDaCasa(null); }, [noFormulario]);
  function formularioDaCasa() {
    const { lancador: doForm, item } = formDaCasa, meses = situacaoDaCasa.retrato?.meses ?? [];
    return <TelaLancar form={formDaCasa} pessoas={pessoas} uid={uid} ciclo={!state.configurado ? null : calcStats(state).cicloEncerrado ? 'terminou' : 'aberto'} lancador={doForm} hojeNaCasa={casa ? casa.hoje() : fmtDateKey(hojeDoApp())}
      aprendidas={lerAprendidas(localStorage, chaveAreas(uid))} onAprender={(categoria, area) => { if (!saiuDaCasa(localStorage, uid)) aprenderArea(localStorage, chaveAreas(uid), categoria, area); }}
      inicioDoMeu={state.dataInicio ? fmtDateKey(inicioDoCiclo(state.dataInicio)) : null} inicioDaCasa={meses.map(m => m.inicio).sort()[0] ?? null} emJanela={formEmJanela} voltarRef={voltarDoFormularioRef}
      sairDe={saidaDoFormulario} planejadoDe={lancamento => avisoDoPlanejado(state, lancamento)} onSalvarNoMeu={salvarNoMeu} onSalvou={lado => setAreaDasAbas(lado === 'casa' ? 'casa' : 'meu')} onVoltar={fecharFormulario} onComecarCiclo={() => (state.configurado ? verFechamento() : setTela(TELAS.config))}
      onRepetir={item || formDaCasa.rascunho ? null : repetirDaCasa} onGravou={(texto, { saiu }) => { if (saiu) showSnackbar(texto, null, null, 6000, true); else avisarSalvo(texto, null, null, 3000); }}
      onExcluir={item && ((pedido, escolha) => (pedido.item.lado === 'casa' ? excluirDaCasa(pedido, escolha) : handleExcluirNaEdicao(pedido.item.id)))} />;
  }

  // O convite ocupa a tela no celular, sobre a aba Casa: vindo dos ajustes, em outra aba, ele leva a ela
  function abrirConvite() {
    setShowAjustes(false);
    setShowConvite(true);
    setTela(TELAS.casa);
  }
  React.useEffect(() => { if (!DA_CASA.includes(tela) && !(noFormulario && DA_CASA.includes(editReturnTela))) { setShowConvite(false); setComecandoCasa(false); setComConvite(false); setMesDaCasa(null); setContaDaCasaAberta(false); } }, [tela]);
  React.useEffect(() => { if (comCasa && situacaoDaCasa.carregado) soltarConviteCriado(localStorage, uid, situacaoDaCasa.retrato); }, [comCasa, situacaoDaCasa.carregado, situacaoDaCasa.retrato]);
  React.useEffect(() => {
    if (!comCasa && DA_CASA.includes(tela)) setTela(TELAS.painel);
    else if (!temCasa && DO_MES_DA_CASA.includes(tela)) setTela(TELAS.casa); // a pessoa deixou de estar nela
  }, [comCasa, temCasa, tela]);
  // O nome ou a foto da conta mudou: a outra pessoa vê o de agora. Uma vez por abertura.
  const jaAtualizeiRef = React.useRef(false);
  React.useEffect(() => {
    if (!euNaCasa || jaAtualizeiRef.current || navigator.onLine === false) return;
    jaAtualizeiRef.current = true;
    const { p_nome, p_foto } = pessoaParaCasa(pessoa);
    const foto = /^https:\/\//.test(p_foto ?? '') && p_foto.length <= 500 ? p_foto : null; // o que o banco guarda
    if (euNaCasa.nome !== p_nome || (euNaCasa.foto_url ?? null) !== foto) casa.executar('casa_me_atualizar', { p_nome, p_foto });
  }, [Boolean(euNaCasa)]);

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
    excluirDaCasa: Boolean(excluindoDaCasa) && temCasa,
    conviteCasa: showConvite && temCasa,
    ajustesCasa: showAjustes && temCasa,
    contaCasa: contaDaCasaAberta && temCasa && tela === TELAS.casa,
    menu: showMenu,
    conta: contaAberta,
  };
  const modos = { // níveis do voltar que não são janela: não apagam o aviso nem o põem para trás
    organizar: modoOrganizar && tela === TELAS.painel,
    // As da Casa cuidam do próprio aviso (ver `avisar`), e no celular a conta ocupa a tela
    planejarCasa: showPlanejarCasa && temCasa,
    passoDaCasa: Boolean(janelaDaCasa?.passo),
    janelaDaCasa: Boolean(janelaDaCasa),
    listaDaCasa: Boolean(janelaDaCasa?.de),
    comecarCasa: comecandoCasa && comCasa && !temCasa && tela === TELAS.casa,
  };
  // O que ocupa a tela inteira no lugar da aba Casa
  const contaNaTela = contaEmTela(janelaDaCasa, layout.formato);
  const paginaDaCasa = aberto.conviteCasa && layout.formato === 'celular' ? 'convite' : modos.comecarCasa ? 'comecar' : contaNaTela && tela === TELAS.casa ? 'conta' : null;
  const algoAberto = Object.values(aberto).some(Boolean);
  // Uma versão nova só recarrega a página com o painel parado: nada aberto, nenhum aviso à vista ("Desfazer") e nada por enviar.
  // A escolha de um arquivo não avisa quando é cancelada: depois dela, fica para a próxima abertura.
  const escolhendoArquivoRef = React.useRef(false);
  const paradoRef = React.useRef(() => false);
  // Parado: o painel, ou as boas-vindas, que não têm nada para preencher; e qualquer aba que ninguém tocou desde que a página abriu
  paradoRef.current = intacto => podeRecarregar({ tela, tutorial: !onboardingVisto, configurado: state.configurado, aberto, modos, aviso: snackbar, cicloEmTroca: prevStateRef.current, intacto });
  // `copiandoRef`: a cópia espera os meses antigos da Casa. `casa`: o que falta enviar, ou um pedido sem resposta.
  const casaAgoraRef = React.useRef(null);
  casaAgoraRef.current = casa;
  React.useEffect(() => versaoNova.quandoPuder(intacto => paradoRef.current(intacto) && !escolhendoArquivoRef.current && !copiandoRef.current && !sinc?.porEnviar() && !casaAgoraRef.current?.porEnviar()), []);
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
  const contexto = { tela, aberto: { ...aberto, ...modos }, tutorial: !onboardingVisto, configurado: state.configurado, cicloEmTroca: Boolean(prevStateRef.current), telaDaEdicao: editReturnTela, telaDoCiclo, origemDoMes, vindoDoMes, area, telaDoFechamento };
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
        conviteCasa: () => setShowConvite(false),
        planejarCasa: () => (voltarDoPlanejarCasaRef.current || (() => setShowPlanejarCasa(false)))(), // também
        passoDaCasa: voltarNaJanelaDaCasa,
        janelaDaCasa: voltarNaJanelaDaCasa,
        listaDaCasa: voltarNaJanelaDaCasa,
        excluirDaCasa: desistirDaExclusao,
        contaCasa: () => setContaDaCasaAberta(false),
        ajustesCasa: () => (voltarDosAjustesRef.current || (() => setShowAjustes(false)))(), // também
        menu: () => setShowMenu(false),
        conta: () => setContaAberta(false),
        organizar: () => alternarModoRef.current(), // o mesmo que "Pronto"
        comecarCasa: () => setComecandoCasa(false),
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

  const abaAtual = ['painel', ...DA_CASA, 'historico', 'analise'].includes(tela) ? tela : TELAS.painel; // sobre a qual as janelas abrem
  const vendoACasa = DA_CASA.includes(abaAtual) || (area === 'casa' && ABAS_COM_AREA.includes(abaAtual));
  function abrirLancamento(tipo) {
    setEditReturnTela(abaAtual);
    if (CASA_LIGADA && tipo === 'gasto' && temCasa && lancador) return abrirFormDaCasa({ areaInicial: vendoACasa ? 'casa' : null }, TELAS.gasto, abaAtual);
    setFormDaCasa(null);
    setTela(TELAS[tipo]);
  }
  // Sem ciclo, ou com ele encerrado, não há onde lançar no Meu
  const lancar = state.configurado && !calcStats(state).cicloEncerrado ? () => abrirLancamento('gasto') : undefined;
  // Com a Casa o "+" fica no mesmo lugar em todas as abas: o formulário abre nela e diz por que o Meu não pode. Sem casa nenhuma, leva a começar o próximo ciclo
  const lancarAqui = lancar ?? (temCasa ? () => abrirLancamento('gasto') : comCasa && state.configurado ? verFechamento : undefined);
  // Pelo atalho do ícone o formulário abre antes de a Casa chegar do aparelho: troca logo no começo, antes de a pessoa digitar
  const abriuEmRef = React.useRef(performance.now());
  React.useLayoutEffect(() => {
    if (CASA_LIGADA && temCasa && lancador && tela === TELAS.gasto && !formDaCasa && performance.now() - abriuEmRef.current < 1500) abrirLancamento('gasto');
  }, [temCasa, lancador]);

  const editandoCiclo = telaMostrada === TELAS.config && state.configurado && Boolean(prevStateRef.current);
  // A tela de baixo: o formulário e "Editar ciclo" abrem em janela sobre ela. No celular eles ocupam a tela, e não há nenhuma (null).
  const fundo = noFormulario ? (layout.formato === 'celular' ? null : editReturnTela) : editandoCiclo ? (layout.formato === 'celular' ? null : telaDoCiclo) : telaMostrada;
  const formEmJanela = noFormulario && fundo !== null;
  const cicloEmJanela = editandoCiclo && fundo !== null;
  React.useLayoutEffect(() => {
    const volta = voltaDaEdicaoRef.current ?? voltaDoCicloRef.current ?? voltaDaCasaRef.current;
    scrollRef.current?.scrollTo(0, volta?.tela === (fundo ?? tela) && paginaDaCasa !== 'conta' ? volta.rolagem : 0);
  }, [fundo ?? tela, paginaDaCasa, mesAberto, area, onboardingVisto]); // as boas-vindas rolam com a letra grande: a tela seguinte começa do alto, não do meio
  const resumoDoHistorico = telaMostrada === TELAS.fechamento && telaDoFechamento === TELAS.historico; // o resumo do ciclo também volta para lá
  React.useEffect(() => { if (resumoDoHistorico) return; if (![telaMostrada, noFormulario && editReturnTela, editandoCiclo && telaDoCiclo].includes(TELAS.historico)) filtrosDoHistoricoRef.current = null; }, [telaMostrada]);
  React.useEffect(() => { if (!editandoCiclo) voltaDoCicloRef.current = null; }, [editandoCiclo]);
  // O mesmo no Histórico e na Análise da Casa: a busca e o mês continuam na volta da edição e das telas do mês abertas por eles
  React.useEffect(() => {
    const sob = [telaMostrada, noFormulario && editReturnTela, DO_MES_DA_CASA.includes(telaMostrada) && origemDoMes];
    if (telaMostrada !== TELAS.historico) setLancamentoPedido(null); // de volta da edição, o foco é da linha editada
    if (!sob.includes(TELAS.historico)) filtrosDaCasaRef.current = null;
    if (telaMostrada !== TELAS.historico && !(noFormulario && editReturnTela === TELAS.historico)) setVindoDoMes(false);
    if (!ABAS_COM_AREA.some(aba => sob.includes(aba))) setMesDasAbas(null);
  }, [telaMostrada]);
  // De volta de uma tela do mês: o foco vai para o botão que a abriu ou, se ele mudou (o mês foi fechado), para o título
  React.useEffect(() => {
    if (DO_MES_DA_CASA.includes(tela) || noFormulario || paginaDaCasa === 'conta') return;
    const volta = voltaDaCasaRef.current;
    voltaDaCasaRef.current = null;
    if (volta?.tela !== tela || document.activeElement !== document.body) return;
    const botao = volta.botao && [...scrollRef.current.querySelectorAll('button')].find(b => nomeDoBotao(b) === volta.botao);
    const linha = volta.linha && [...scrollRef.current.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === volta.linha);
    (botao || linha || scrollRef.current.querySelector('h1[tabindex]'))?.focus({ preventScroll: true });
  }, [tela, paginaDaCasa]);
  // De volta da edição: o lançamento fica à vista e com o foco. Excluído, o foco vai para a linha vizinha.
  React.useEffect(() => {
    if (noFormulario) return;
    const volta = voltaDaEdicaoRef.current;
    voltaDaEdicaoRef.current = null;
    if (volta?.tela !== telaMostrada) return;
    const achar = id => [...scrollRef.current.querySelectorAll('[data-lancamento]')].find(e => e.dataset.lancamento === id);
    const existe = (vendoACasa ? situacaoDaCasa.retrato?.lancamentos ?? [] : state.transacoes).some(t => String(t.id) === volta.id); // mudou de área: saiu desta lista
    const linha = linhaDaVolta(volta, id => Boolean(achar(id)), existe);
    const alvo = linha ? achar(linha) : scrollRef.current.querySelector('[data-lista-vazia]');
    alvo?.scrollIntoView({ block: 'nearest' });
    if (alvo && !alvo.contains(document.activeElement)) alvo.focus({ preventScroll: true });
  }, [noFormulario]);
  // De um dia do gráfico: o Histórico abre com o lançamento mais novo dele à vista e com o foco
  const diaPedidoRef = React.useRef(null);
  function abrirDia(id) {
    diaPedidoRef.current = String(id);
    filtrosDoHistoricoRef.current = null; // uma busca ou um filtro de antes esconderia o dia pedido
    irParaMeu(TELAS.historico);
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
  }, [telaMostrada, onboardingVisto, paginaDaCasa]);
  // O mesmo para quem deixa de ter a Casa com o foco na chave "Meu | Casa", que some
  React.useEffect(() => (temCasa ? () => requestAnimationFrame(() => { if (semFoco()) document.querySelector('[aria-current="page"]')?.focus(); }) : undefined), [temCasa]);

  React.useEffect(() => {
    if (noFormulario && avisoDeSucesso(snackbar)) fecharAviso(); // o "salvo" do anterior não vale para este
    if (noFormulario || !avisoAoFecharRef.current) return;
    const [texto, , , tempo] = avisoAoFecharRef.current;
    const aviso = [texto, null, null, tempo, true];
    avisoAoFecharRef.current = null;
    showSnackbar(...aviso);
  }, [noFormulario]);

  acoesDaContaRef.current = { handleEditar, handleEditarCiclo, verFechamento, confirmarNovoMes };

  // Sem ciclo não há menu: quem entrou com a conta errada sai por aqui.
  const contaSemCiclo = semLinha => onSair && !state.configurado && !prevStateRef.current
    ? <ContaAtual T={T} email={pessoa?.email} onSair={pedirSaida} noFundo semLinha={semLinha} /> : null;

  const irParaCasa = comCasa && <div style={{ marginTop: 12 }}><BotaoDeJanela onMouseDown={e => e.preventDefault()} onClick={() => setTela(TELAS.casa)}>Ir para a Casa</BotaoDeJanela></div>; // sair do campo do valor mudaria a altura da tela, e o clique cairia fora do botão

  // Com trilho, a foto fica no rodapé dele
  const botaoDaConta = layout.formato === 'celular' ? <BotaoDaConta pessoa={pessoa} onAbrir={() => setShowMenu(true)} /> : null;

  const noMesDaCasa = DO_MES_DA_CASA.includes(fundo ?? tela); // no celular o pé é da tela, com o botão dela
  const showTabBar = (['painel', 'casa', 'historico', 'analise'].includes(fundo ?? tela) || (noMesDaCasa && layout.formato !== 'celular')) && !paginaDaCasa;
  const comNavegacao = onboardingVisto && showTabBar;
  const comBarra = comNavegacao && layout.formato === 'celular';
  const comTrilho = comNavegacao && layout.formato !== 'celular';

  const fundoDaTela = onboardingVisto ? T.fundo : T.fundoCheio;
  const appContent = (
    <div style={{ flex: 1, minWidth: 0, height: '100dvh', display: 'flex', flexDirection: 'column', position: 'relative', isolation: 'isolate', fontFamily: T.font, background: T.ceu, borderTop: `env(safe-area-inset-top) solid ${T.ceu}` }}>
          {/* O fundo: no <main>, sem rolar, era pintado de novo a cada quadro da rolagem. No computador ele rola com as abas (`fundo-que-rola`),
              e a letra continua nítida, porque é pintada sobre algo opaco; no celular fica parado, numa camada só dele. */}
          {layout.formato === 'celular' && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', willChange: 'transform', background: fundoDaTela }} />}
          <main ref={scrollRef} data-casa={temCasa || undefined} className={comTrilho ? 'fundo-que-rola' : undefined} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', ...(layout.formato === 'celular' ? { willChange: 'scroll-position' } : { background: fundoDaTela }), ...(!onboardingVisto && { paddingBottom: 'env(safe-area-inset-bottom)' }) }}>
            {/* sempre presente: se este <div> sumisse ao redimensionar a janela, a tela seria remontada */}
            <div style={{ height: '100%', paddingRight: comTrilho ? 'env(safe-area-inset-right)' : 0, margin: '0 auto', maxWidth: larguraDoConteudo(layout.formato, onboardingVisto ? fundo ?? telaMostrada : 'boasVindas', layout.largura) === 560 ? 560 : 'none' }}>
              {!onboardingVisto ? (
                <OnboardingScreen onComecar={handleOnboardingVisto} conta={contaSemCiclo(true)} />
              ) : (
                // com `key`: abrir a janela não remonta a tela de baixo, e mudar de formato não remonta o formulário
                <>
                  {fundo !== null && <React.Fragment key={fundo}>{renderTela(fundo)}</React.Fragment>}
                  {(noFormulario || editandoCiclo) && <React.Fragment key="lancamento">{renderTela(tela)}</React.Fragment>}
                </>
              )}
            </div>
          </main>
          {comBarra && <TabBar tela={tela} onChange={irPara} comCasa={comCasa} onLancar={lancarAqui} />}
          {onboardingVisto && (
            <>
              {showNovoMes && <DialogReiniciar onConfirmar={opcoes => comContaConferida(a => a.confirmarNovoMes(opcoes))} onCancelar={() => setShowNovoMes(false)} saldoRestante={calcStats(state).saldoTotalRestante} />}
              {showNotif && <DialogNotificacoes onFechar={() => setShowNotif(false)} />}
              {aberto.planejar && <JanelaPlanejar state={state} titulo={comCasa && temCasa ? 'Planejar o meu' : undefined} voltarRef={voltarDoPlanejarRef} onSalvar={handleSalvarPlano} onFechar={fecharPlanejar} />}
              {comCasa && modos.planejarCasa && <PlanejarACasa {...daCasa} voltarRef={voltarDoPlanejarCasaRef} onFechar={() => setShowPlanejarCasa(false)} />}
              {comCasa && aberto.excluirDaCasa && <JanelaExcluirDaCasa item={excluindoDaCasa} pessoas={pessoas} hoje={casa.hoje()} onExcluir={excluirDaCasa} onFechar={desistirDaExclusao} />}
              {comCasa && aberto.conviteCasa && !paginaDaCasa && <JanelaConvidar situacao={situacaoDaCasa} uid={uid} pessoas={pessoas} executar={casa.executar} onFechar={() => setShowConvite(false)} />}
              {comCasa && aberto.ajustesCasa && <AjustesDaCasa situacao={situacaoDaCasa} uid={uid} pessoas={pessoas} executar={casa.executar} fecharRef={voltarDosAjustesRef} onConvidar={abrirConvite} onPlanejar={() => { setShowAjustes(false); setShowPlanejarCasa(true); }}
                onFechar={aviso => { setShowAjustes(false); if (typeof aviso === 'string') showSnackbar(aviso, null, null, 3000, true); }} />}
              {showMenu && (
                <Janela titulo={pessoa ? 'Conta e ajustes' : 'Ajustes'} variante="lado" onFechar={() => setShowMenu(false)}>
                  {pessoa && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12 }}>
                      <Avatar pessoa={pessoa} tamanho={44} />
                      <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', lineHeight: 1.4 }}>
                        <div style={{ fontSize: T.fForte, fontWeight: 800, color: T.text }}>{pessoa.nome?.trim() || pessoa.email}</div>
                        {pessoa.nome?.trim() && <div style={{ fontSize: T.fPeq, color: T.textSec }}>{pessoa.email}</div>}
                        {/* Quem tem medo de perder o celular procura isto aqui: com a conta, nada fica só no aparelho */}
                        <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 4, fontSize: T.fPeq, color: T.greenText }}><Icone nome="ok" tamanho={16} />O que você anota fica guardado nesta conta.</div>
                      </div>
                    </div>
                  )}
                  {[
                    { label: 'Editar ciclo', sub: 'Mudar o valor ou as datas do ciclo atual', icone: 'lapis', action: () => { setShowMenu(false); setOrigemDoCiclo(abaAtual); comContaConferida(a => { a.handleEditarCiclo(); if (prevStateRef.current) voltaDoCicloRef.current = { tela: abaAtual, rolagem: scrollRef.current.scrollTop }; }); }, danger: false, doCiclo: true },
                    // Com a Casa são dois planejados, cada um com o seu nome: "Planejar" sozinho abria só o do Meu, sem dizer que havia o outro
                    { label: comCasa && temCasa ? 'Planejar o meu' : 'Planejar', sub: comCasa && temCasa ? 'Quanto gastar em cada categoria, só nos seus gastos' : 'Quanto gastar em cada categoria', icone: 'alvo', action: () => { setShowMenu(false); abrirPlanejar(); }, danger: false, doCiclo: true },
                    ...(comCasa && temCasa ? [{ label: 'Planejar a Casa', sub: 'Quanto gastar em cada categoria da casa', icone: 'alvo', action: () => { setShowMenu(false); setShowPlanejarCasa(true); }, danger: false }] : []),
                    { label: 'Novo ciclo', sub: 'Ver o resumo do ciclo atual e começar outro', icone: 'repetir', action: () => { setShowMenu(false); comContaConferida(a => a.verFechamento()); }, danger: false, doCiclo: true },
                    ...(temCasa ? [{ label: 'Ajustes da Casa', sub: pessoas.length > 1 ? 'Meta, início do mês e dia do acerto' : 'Meta, início do mês, acerto e convite', icone: 'casa', action: () => { setShowMenu(false); setShowAjustes(true); }, danger: false }] : []),
                    { label: 'Lembretes diários', sub: getNotifConfig().ativo ? 'Lembrete ativo' : 'Ativar notificações', icone: 'sino', action: () => { setShowMenu(false); setShowNotif(true); }, danger: false },
                    { label: 'Movimento', sub: comMovimento ? 'Animações ligadas' : 'Animações desligadas', icone: 'onda', action: () => { haptic('light'); mudarMovimento(!comMovimento); setComMovimento(!comMovimento); }, ligada: comMovimento, danger: false },
                    { label: 'Guardar uma cópia', sub: 'Baixar um arquivo com todos os seus dados', icone: 'baixar', action: () => { setShowMenu(false); handleExportarDados(); }, danger: false },
                    { label: 'Recuperar uma cópia', sub: 'Trazer os dados de um arquivo guardado', icone: 'subir', action: () => { setShowMenu(false); handleImportarDados(); }, danger: false },
                    ...(onTrazerDados ? [{ label: 'Trazer dados deste aparelho', sub: 'Levar para a sua conta o que já estava aqui', icone: 'pasta', action: onTrazerDados, danger: false }] : []),
                    ...(onModoDeUso ? [{ label: 'Modo de uso', sub: modo === 'com_outra_pessoa' ? 'Com outra pessoa' : modo === 'so_eu' ? 'Só eu' : 'Só você ou com outra pessoa', icone: 'pessoas', action: onModoDeUso, danger: false }] : []),
                    { label: 'Como funciona?', sub: 'Ver o tutorial do app', icone: 'ajuda', action: () => { setShowMenu(false); handleVoltarParaOnboarding(); }, danger: false },
                    ...(onSair ? [{ label: 'Sair', sub: 'Sair da sua conta neste aparelho', icone: 'sair', action: () => { setShowMenu(false); pedirSaida(); }, danger: false }] : []),
                    { label: 'Recomeçar do zero', sub: 'Apaga tudo e vai para o início', icone: 'lixo', action: () => { setShowMenu(false); openRecomecarDialog(); }, danger: true, doCiclo: true },
                  ].filter(item => state.configurado || !item.doCiclo).map((item, i) => (
                    <button key={i} onClick={item.action} data-foco-inicial={i === 0 || undefined} {...('ligada' in item && { role: 'switch', 'aria-checked': item.ligada, 'aria-label': item.label })} style={{
                      width: '100%', minHeight: 56, padding: '8px 0', border: 'none', borderTop: i > 0 || pessoa ? T.border : 'none', background: 'none',
                      ...(item.danger && { marginTop: 24, borderTop: `1px solid ${T.campo}` }), // apaga tudo: longe dos outros
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, fontFamily: T.font, textAlign: 'left',
                    }}>
                      <span style={{ width: 28, flexShrink: 0, display: 'flex', justifyContent: 'center', color: item.danger ? T.redText : T.marcaTexto }}><Icone nome={item.icone} tamanho={22} /></span>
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
                atrasDeJanela={algoAberto || modos.planejarCasa || (modos.janelaDaCasa && !contaNaTela)}
                {...(noFormulario && { topo: 8, aoLadoDaSeta: true })} /* por cima do título: abaixo dele cobriria o valor */
                {...(telaMostrada === TELAS.config && { topo: 76 })} /* embaixo cobriria "Salvar alterações" */
                {...(telaMostrada === TELAS.config && !editandoCiclo && emDuasPartes(layout.largura) && { topo: 16, naDireita: true })} /* em duas partes: à esquerda cobriria o título */
                {...((contaNaTela || noMesDaCasa) && !noFormulario && (layout.formato === 'celular' ? { topo: 8, aoLadoDaSeta: true } : { topo: 16 }))} /* embaixo cobriria os botões do pé */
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
                      Todos os seus lançamentos e o histórico serão apagados permanentemente{sinc ? ', neste aparelho e na sua conta' : ''}. Essa ação não pode ser desfeita.{temCasa && ' A Casa continua como está.'}
                    </p>
                    {numCiclos > 0 && (
                      <div style={{ background: T.redLight, color: T.redText, borderRadius: T.rP, padding: '12px 16px', marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4 }}>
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
                  <BotaoDeJanela principal onClick={handleConfirmarImport}>{conferindoCopia ? 'Conferindo sua conta' : 'Recuperar a cópia'}</BotaoDeJanela>
                  <BotaoDeJanela data-foco-inicial onClick={() => setImportPending(null)}>Cancelar</BotaoDeJanela>
                </>}>
                  <p style={{ fontSize: T.fTexto, color: T.textSec, lineHeight: 1.55 }}>
                    Os dados atuais serão substituídos pelos da cópia{sinc ? ', também os que estão na sua conta, em todos os aparelhos' : ''}. Se quiser ficar com o histórico atual, guarde uma cópia dele antes.{casaNaCopia && ` ${casaNaCopia}`}
                  </p>
                  <div style={{ background: T.marcaClara, color: T.marcaTexto, borderRadius: T.rP, padding: '12px 16px', marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4 }}>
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
    <div style={{ display: 'flex', height: '100dvh', background: T.ceu }}>
      {comTrilho && <Trilho tela={noMesDaCasa ? TELAS.casa : fundo ?? tela} onChange={irPara} comCasa={comCasa} onLancar={lancarAqui} onConta={() => setShowMenu(true)} contaAberta={showMenu} pessoa={pessoa} baixo={layout.baixo} />}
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
// `perguntarACasa`: com a Casa à vista, quais destes ids já são dela.
function TrazerDados({ painel, api, sinc, uid, email, oferta, reaberta, perguntarACasa, aoRecusar, aoFalhar, aoSaberSeDesiste, onFim, onSair }) {
  const [ocupado, setOcupado]     = React.useState(false);
  const [falha, setFalha]         = React.useState(null); // { erro, bloqueada }
  const { pedirSaida, janelaSair } = useSaida(sinc, onSair, uid);
  const [resultado, setResultado] = React.useState(null);
  const chave = chaveEstado(uid);
  const lerEstado = () => loadState(chave);
  const [conta] = React.useState(lerEstado); // antes de trazer
  const [temCiclo, setTemCiclo] = React.useState(Boolean(conta?.configurado));

  async function trazer() {
    setOcupado(true);
    setFalha(null);
    try {
      const feito = await trazerDados({ api, sinc, armazenamento: localStorage, uid, estado: oferta.estado, lerEstado, comTrava: travaEntreAbas(chaveImportando(uid)),
        ...(CASA_LIGADA && perguntarACasa && { semOsDaCasa: dados => semOsDaCasa(dados, { perguntar: perguntarACasa }) }) });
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
    <TelaTrazerDados T={T} painel={painel} email={email} resumo={oferta.resumo} confirmar={oferta.confirmar} contaTemDados={Boolean(conta?.configurado || conta?.ciclosAnteriores.length)} encerraAtual={cicloAtualSeraEncerrado(oferta.estado, conta, uid)}
      pelaMetade={oferta.interrompida} semCiclo={!temCiclo} reaberta={reaberta} ocupado={ocupado} erro={falha && textoDoErro(falha.erro, falha.bloqueada, daParaDesistir)} resultado={resultado} notaDaCasa={CASA_LIGADA && textoDosQueJaEstao(resultado?.naCasa ?? 0)}
      onDesistir={daParaDesistir ? desistir : undefined}
      onTrazer={trazer} onPular={() => onFim(pularImportacao(localStorage, uid))} onContinuar={() => onFim(false)} onSair={pedirSaida} />
    {janelaSair}
  </>;
}

// Passar para "Só eu" esconde a Casa e tira do aparelho a cópia dela; na conta nada muda. O que espera envio vai antes. O que
// não foi seria apagado: a pessoa vê quantos são e confirma.
function ModoDeUso({ sinc, uid, casa, onSair, onEscolher, ...tela }) {
  const { pedirSaida, janelaSair } = useSaida(sinc, onSair, uid);
  const [pergunta, setPergunta] = React.useState(null); // { fila, responder }
  const perguntar = fila => new Promise(responder => setPergunta({ fila, responder: sim => { setPergunta(null); responder(sim); } }));
  async function escolher(modo) {
    if (modo !== 'so_eu' || !temCasaAqui(uid)) return onEscolher(modo);
    await casa?.sincronizar();
    let vistos = [];
    for (;;) {
      const fila = contarFilaDaCasa(localStorage, uid);
      if (fila.ids.every(id => vistos.includes(id))) break;
      if (!await perguntar(fila)) return;
      vistos = fila.ids;
    }
    await onEscolher(modo); // se não der para guardar o modo, a Casa continua inteira
    // Se outra aba lançou neste instante, nada é apagado: vai para a Casa quando a pessoa voltar a ela, ou é contado ao sair
    await sairDaCasa(localStorage, uid, { vistos });
  }
  return <>
    <TelaModoUso T={T} {...tela} onEscolher={escolher} onSair={pedirSaida} />
    {pergunta && (
      <Janela titulo="Passar para &quot;Só eu&quot;?" onFechar={() => pergunta.responder(false)} rodape={<>
        <BotaoDeJanela principal data-foco-inicial onClick={() => pergunta.responder(false)}>Continuar com a Casa</BotaoDeJanela>
        <BotaoDeJanela secundario cor={T.redText} onClick={() => pergunta.responder(true)}>Passar e apagar</BotaoDeJanela>
      </>}>
        <p style={{ fontSize: T.fTexto, color: T.text, lineHeight: 1.55 }}>{textoDaSaida({ ...pergunta.fila, soEu: true })}</p>
      </Janela>
    )}
    {janelaSair}
  </>;
}

// O convite que veio no endereço, ou o que já estava guardado. O endereço fica limpo: o código não deve sobrar no histórico.
function conviteDaPagina() {
  if (!CASA_LIGADA) return null;
  const codigo = receberConvite({ ligada: CASA_LIGADA, endereco: window.location.href, armazenamento: localStorage, agora: Date.now() });
  if (codigo) history.replaceState(history.state, '', window.location.pathname + window.location.search);
  return conviteGuardado(localStorage, Date.now()) ?? (codigo && { codigo, tentou: null });
}

function PortaoDeSessao() {
  const [convite, setConvite]               = React.useState(conviteDaPagina); // { codigo, tentou, colado }
  const [conviteAdiado, setConviteAdiado]   = React.useState(false); // "Abrir o app" sem internet: volta na próxima abertura
  const [casa, setCasa]                     = React.useState(null); // a sincronização da Casa
  const [acabouDeEntrar, setAcabouDeEntrar] = React.useState(false);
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
  const painel = emDuasPartes(useLayout().largura) ? <ExemploDoDia painel /> : null; // no computador, ao lado das telas de entrada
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
  const casaRef = React.useRef(null);
  const aoSair = () => {
    casaRef.current?.parar();
    esquecerAba(sessaoDoNavegador(), uid);
    esquecerTentativa(localStorage);
    setConvite(antes => antes && { codigo: antes.codigo, tentou: null }); // o link espera a conta certa
    setConviteAdiado(false);
    return sair(supabase);
  };

  // Primeiro acesso: dados que já estavam no aparelho e modo de uso.
  const oferta = React.useMemo(() => uid ? lerOferta(localStorage, uid, lerCopiaAntiga) : null, [uid, respostas]);
  const reaberta = pedida.uid === uid ? pedida.tela : null;
  const modo = (acesso.uid === uid && acesso.modo) || (uid ? modoLembrado(localStorage, uid) : 'desconhecido');
  const pedir = tela => () => setPedida({ uid, tela });

  // A Casa só é pedida ao banco, e só fica no aparelho, para quem usa "Com outra pessoa".
  const comCasa = CASA_LIGADA && casaVisivel({ ligada: CASA_LIGADA, modo, temSessao: Boolean(uid) });
  const casaAtiva = comCasa && sessaoLida && situacao !== 'negado';
  React.useEffect(() => {
    if (!casaAtiva) return;
    const sync = criarCasaSync({ api, armazenamento: localStorage, uid, ouvirSinal: ouvirSinalDe(supabase), comTrava: travaEntreAbas(chaveFilaCasa(uid)), aoRecusar: conferirDeNovo });
    const soltar = acompanhar(sync);
    casaRef.current = sync;
    setCasa(sync);
    return () => { soltar(); sync.parar(); casaRef.current = null; setCasa(null); };
  }, [casaAtiva, uid]);
  React.useEffect(() => {
    if (!sessaoLida) return;
    if (uid) tirarCopiasDeOutros(localStorage, uid);
    else limparCasaDeQuemSaiu(localStorage);
  }, [sessaoLida, uid]);
  // Outro link aberto nesta mesma aba: recarregar passa pela pergunta de um lançamento não salvo
  React.useEffect(() => {
    if (!CASA_LIGADA) return;
    const aoMudar = () => { if (window.location.hash.startsWith('#convite=') && conviteDaPagina()) window.location.reload(); };
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);
  function responderConvite(codigo) { // colado em "Tenho um convite"
    receberConvite({ ligada: CASA_LIGADA, endereco: codigo, armazenamento: localStorage, agora: Date.now() });
    setConviteAdiado(false);
    setConvite({ codigo, tentou: conviteGuardado(localStorage, Date.now())?.tentou ?? null, colado: true });
  }
  function largarConvite() {
    esquecerConvite(localStorage);
    setConvite(null);
  }
  function aoTerminarDeTrazer(refazer) {
    trazendoRef.current = null;
    setPedida({});
    setRespostas(n => n + 1);
    if (refazer) { sinc.esquecerDownload(); recomecar(); }
  }
  async function aoEscolherModo(escolhido) {
    await guardarModo(escolhido);
    setPedida({});
  }
  async function guardarModo(escolhido) {
    const salvo = await salvarModo({ api, armazenamento: localStorage, usuario }, escolhido);
    setAcesso(antes => ({ uid, situacao: antes.uid === uid ? antes.situacao : undefined, modo: salvo }));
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
    temCiclo: Boolean(chave && loadState(chave)?.configurado) || trocandoCicloRef.current, modo, convite: CASA_LIGADA && Boolean(convite) && !conviteAdiado, noApp: Boolean(uid) && noAppRef.current === uid,
  });
  React.useEffect(() => { if (tela === 'app' && acabouDeEntrar) setAcabouDeEntrar(false); }, [tela, acabouDeEntrar]); // o App já leu
  React.useEffect(() => { if (tela === 'app') noAppRef.current = uid; if (tela === 'trazer') trazendoRef.current = uid; }, [tela, uid]);

  // O login não tem nada para preencher: pode passar para a versão nova, menos a caminho do Google, com um convite da Casa por responder ou com o aviso de que a entrada falhou.
  const entrandoRef = React.useRef(false);
  const entrar = () => { entrandoRef.current = true; return entrarComGoogle(supabase).catch(e => { entrandoRef.current = false; throw e; }); };
  React.useEffect(() => tela === 'login' && !falhouAoVoltar && !convite ? versaoNova.quandoPuder(() => !entrandoRef.current) : undefined, [tela, falhouAoVoltar, Boolean(convite)]);

  switch (tela) {
    case 'login':       return <TelaLogin T={T} painel={painel} onEntrar={entrar} falhouAoVoltar={falhouAoVoltar} />;
    case 'negado':      return <ComSaida key={uid} uid={uid} onSair={aoSair}>{pedirSaida => <TelaLogin T={T} painel={painel} naoAutorizado email={usuario.email} onSair={pedirSaida} />}</ComSaida>;
    case 'app':         return <ErrorBoundary key={chave} chave={chave} uid={uid}><App chave={chave} uid={uid} pessoa={usuario && { ...dadosDaConta(usuario), email: usuario.email }} sinc={sinc} onSair={aoSair} onFaltaConta={recomecar} trocandoCicloRef={trocandoCicloRef} modo={modo} onModoDeUso={pedir('modo')} onTrazerDados={oferta && pedir('trazer')} onTerminarDeTrazer={oferta?.interrompida ? pedir('trazer') : undefined} avisoTrocarCiclo={avisoAntesDeTrocarCiclo(oferta)} avisoImportarBackup={avisoAntesDeImportarBackup(oferta, podeDesistirDe === uid)} casaVista={comCasa} casa={casa} abrirNaCasa={acabouDeEntrar} onConviteColado={responderConvite} /></ErrorBoundary>;
    case 'convite': {
      if (!CASA_LIGADA) return null;
      const { codigo, tentou, colado } = convite, eu = { ...dadosDaConta(usuario), email: usuario.email };
      const pedido = { api, armazenamento: localStorage, uid, codigo, eu, modo, salvar: guardarModo };
      return <ComSaida key={uid + codigo} uid={uid} onSair={aoSair}>{pedirSaida => <TelaConvite eu={pessoaParaCasa(eu)} email={usuario.email} tentou={tentou === uid} onSair={pedirSaida}
        onVoltar={colado ? () => { largarConvite(); setAcabouDeEntrar('convite'); } : undefined} criadoAqui={lerConviteCriado(uid)?.codigo === codigo}
        ler={() => lerQuemConvidou({ api, codigo })} entrar={apagarMinha => entrarPeloConvite({ ...pedido, apagarMinha })} concluir={() => concluirEntrada(pedido)}
        onEntrou={() => { haptic('success'); setAcabouDeEntrar(true); setConvite(null); setPedida({}); casaRef.current?.sincronizar(); }} onAgoraNao={largarConvite} onDepois={() => setConviteAdiado(true)} />}</ComSaida>;
    }
    case 'trazer':      return <TrazerDados key={uid} painel={painel} api={api} sinc={sinc} uid={uid} email={usuario.email} oferta={oferta} reaberta={reaberta === 'trazer'}
      perguntarACasa={comCasa ? ids => casaRef.current ? casaRef.current.executar('casa_quais', { p_ids: ids }) : Promise.resolve({ situacao: 'sem_rede' }) : undefined} aoRecusar={conferirDeNovo} aoFalhar={() => setRespostas(n => n + 1)} aoSaberSeDesiste={sim => setPodeDesistirDe(sim ? uid : null)} onFim={aoTerminarDeTrazer} onSair={aoSair} />;
    case 'modo':        return <ModoDeUso key={uid} painel={painel} sinc={sinc} uid={uid} casa={casa} email={usuario.email} onSair={aoSair} modoAtual={modo === 'nenhum' || modo === 'desconhecido' ? null : modo} onEscolher={aoEscolherModo} onVoltar={reaberta === 'modo' ? () => setPedida({}) : undefined} />;
    case 'semServidor': return (
      <ComSaida key={uid} uid={uid} onSair={aoSair}>{pedirSaida => <>
        <TelaSemAcessoAoServidor T={T} painel={painel} semRede={situacao === 'semRede' && !temCache} onTentar={recomecar} onVerRecusa={envio.bloqueada && (() => setVerRecusa(true))} onSair={pedirSaida} />
        {verRecusa && envio.bloqueada && <JanelaRecusa envio={envio} onTentar={recomecar} onDescartar={aoDescartar} onFechar={() => setVerRecusa(false)} />}
      </>}</ComSaida>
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

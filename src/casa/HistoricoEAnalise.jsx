// A Casa nas abas Histórico e Análise: a chave "Meu | Casa", o mês escolhido, a lista com quem pagou, os meses e as comparações.
// As contas e as frases vêm de regrasCasa; quem envia é `executar`, e quem abre e fecha as janelas é o dono da tela (`janela`).
import React from 'react';
import {
  T, BalaoDoDia, BarraDoDia, CabecalhoDaFolha, Card, ColunaEscolhida, DICA_DO_BALAO, GRUPOS, Icone, LegendaDoGrafico, NumeroGrande, TituloNoPapel,
  cantosDaParte, combinaComBusca, contaDoPlanejado, diaNoPonto, eixoDosDias, escalaDaSemana, getCat, grupoDaCategoria, haptic, porcentagensDosGrupos, rotulosDasLinhas,
  semFoco, textoDoPlanejado, textoDoResumo, useAlturaLivre, useDiaEscolhido, useLarguraNaTela, useLayout,
} from '../base.jsx';
import {
  comparacaoDoMes, comprasPorDia, diferencaCurta, gastosDe, horaDoLancamento, lancamentosPorDia, maioresCompras, maioresEOutras, mesDasAbas, mesesDaCasa, nomeDoLancamento, nomeDoMes,
  paraOndeFoi, planoDoMes, reais, resumoDoDiaDaCasa, rotulosDoTotal, textoDaComparacao, textoDaResposta, textoDosDoisMeses, textoDosLancamentos, textoSemInternet, textosDaMeta,
  tituloDoDia, visaoDoMes,
} from '../dados/regrasCasa.js';
import { arranjoDaAnalise, colunasDaTabela, mesesEmbaixoDaLista } from './arranjoDasAbas.js';
import { DO_GRUPO, EscolherMes } from './FechamentoDoMes.jsx';
import { Botao, CartaoCom, Emoji, EtiquetaDoMes, FOLHA, LEITOR, LINK, Moldura, Pessoa, Recado, VALOR, VERMELHO, pessoasDaTela, useAvisoNaAbertura, useDetalhes, useEnvio } from './pecas.jsx';
import { SEM_RESPOSTA } from './respostaPerdida.js';
import { Janela } from './guarda.jsx';

const LENDO = 'Lendo os lançamentos deste mês…';
const NAO_LEU = 'Não deu para ler os lançamentos deste mês.';
const TITULO = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text };
const APOIO = { fontSize: T.fPeq, lineHeight: '20px', color: T.textSec };
const INTEIRA = { overflowWrap: 'anywhere' }; // o texto todo, em mais de uma linha se for preciso: num mês fechado não há onde mais ler
const UMA_LINHA = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
// Pouco conteúdo no `largo`: duas colunas juntas, ao centro, com a medida da tela da Casa; `sobra` é a altura que ficaria vazia embaixo.
const aoCentro = (altura, sobra) => ({ display: 'grid', gap: 24, alignItems: 'start', gridTemplateColumns: '400px minmax(0, 1fr)', maxWidth: 1040, margin: `${Math.max(0, Math.round(Math.min((altura - 640) / 4, sobra / 2)))}px auto 0` });
const COLUNA = { display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 };
const entre = (menor, v, maior) => Math.max(menor, Math.min(maior, v));

// ─── O alto das duas abas ───────────────────────────────────────────────────
// Trocar de área troca a tela inteira, e a chave nasce de novo: quem acabou de tocar nela continua com o foco.
let acabouDeTrocar = false;
export function ChaveMeuCasa({ area, onArea, style }) {
  const escolhidaRef = React.useRef(null);
  React.useLayoutEffect(() => {
    if (acabouDeTrocar) escolhidaRef.current?.focus({ preventScroll: true });
    acabouDeTrocar = false;
  }, []);
  return (
    <div role="group" aria-label="De quem são os gastos" style={{ display: 'flex', padding: 4, borderRadius: T.rM, background: T.marcaClara, boxShadow: T.sombra, ...style }}>
      {[['meu', 'Meu', 'pessoa'], ['casa', 'Casa', 'casa']].map(([id, nome, icone]) => {
        const escolhida = id === area;
        return (
          <button key={id} ref={escolhida ? escolhidaRef : null} type="button" aria-pressed={escolhida} onClick={() => { if (escolhida) return; haptic('light'); acabouDeTrocar = true; onArea(id); }} style={{
            flex: '1 1 0', minWidth: 0, minHeight: T.toque, padding: '4px 12px', border: 'none', borderRadius: T.rP, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', background: escolhida ? T.marcaTexto : 'none', color: escolhida ? '#FFFFFF' : T.text,
          }}><Icone nome={icone} tamanho={20} />{nome}</button>
        );
      })}
    </div>
  );
}

// `botaoDaConta`: só no celular, como nas outras abas. `pessoas`: no computador, ao lado da chave, em Casa.
export function AltoDaAba({ titulo, area, onArea, pessoas = [], botaoDaConta = null }) {
  const celular = useLayout().formato === 'celular';
  if (celular) return <><TituloNoPapel titulo={titulo} direita={botaoDaConta} /><ChaveMeuCasa area={area} onArea={onArea} style={{ marginBottom: 16 }} /></>;
  return (
    <TituloNoPapel titulo={titulo} direita={(
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: '8px 24px', margin: '-4px 0' }}>
        {area === 'casa' && pessoas.length > 1 && <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fTexto, fontWeight: 600, color: T.secNoFundo }}><Par pessoas={pessoas} tamanho={36} />{pessoas.map(p => p.nome).join(' e ')}</span>}
        <ChaveMeuCasa area={area} onArea={onArea} style={{ width: 264 }} />
      </div>
    )} />
  );
}

const Par = ({ pessoas, tamanho }) => <span aria-hidden="true" style={{ display: 'flex', flexShrink: 0, padding: 2 }}>{pessoas.map((p, i) => <span key={p.id} style={{ display: 'flex', marginLeft: i ? -8 : 0 }}><Pessoa pessoa={p} tamanho={tamanho} naCor /></span>)}</span>;

// O que as duas abas leem do mês escolhido e do anterior. As categorias que o app não conhece contam em "Outros", como no Meu.
function useMes({ retrato, hoje, eu, mesId, lerMes }) {
  const { mes, anterior, seguinte } = mesDasAbas(retrato.meses, mesId, hoje);
  const detalhes = useDetalhes({ retrato, mes, lerMes }), deAntes = useDetalhes({ retrato, mes: anterior, lerMes });
  const conhecidas = lista => lista.map(l => (getCat(l.categoria).id === l.categoria ? l : { ...l, categoria: 'outros' }));
  const lancamentos = React.useMemo(() => conhecidas(detalhes.dados?.lancamentos ?? []), [detalhes.dados?.lancamentos, retrato, mes?.id]);
  const ocorrencias = detalhes.dados?.ocorrencias ?? [];
  const visao = mes && visaoDoMes({ mes, membros: retrato.membros, eu, hoje, lancamentos, ocorrencias, transferencias: retrato.transferencias });
  const comparacao = mes && detalhes.dados && anterior && deAntes.dados ? comparacaoDoMes({ atual: { mes, lancamentos }, anterior: { mes: anterior, lancamentos: conhecidas(deAntes.dados.lancamentos) }, hoje }) : null;
  return { mes, anterior, seguinte, visao, comparacao, lancamentos, ocorrencias, lido: Boolean(detalhes.dados), falhou: detalhes.falhou, tentar: detalhes.tentar };
}

let setaTocada = null; // a seta do mês que acabou de ser usada: com outro arranjo de colunas, a folha é refeita, e o foco volta para ela
const SETA = { width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' };
// A folha principal das duas abas. O mês troca pelas setas; sem para onde ir, a seta fica no lugar, desligada, para o foco não se perder.
function FolhaDoMes({ dados, hoje, pessoas, rotulo, largura, onMes, apoio, children, folhaRef }) {
  const { mes, anterior, seguinte, visao } = dados;
  const setasRef = React.useRef(null);
  React.useLayoutEffect(() => {
    if (setaTocada && document.activeElement === document.body) setasRef.current.querySelector(`[data-seta="${setaTocada}"]`).focus({ preventScroll: true });
    setaTocada = null;
  }, [mes.id]);
  const ano = mes.fim.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${mes.fim.slice(0, 4)}`;
  const seta = (para, icone, nome) => (
    <button type="button" data-seta={icone} aria-disabled={!para || undefined} aria-label={para ? `${nome}: ${nomeDoMes(para).toLowerCase()}` : `${nome}: não há`} onClick={() => { if (para) { haptic('light'); setaTocada = icone; onMes(para.id); } }}
      style={{ ...SETA, cursor: para ? 'pointer' : 'default', opacity: para ? 1 : 0.5, ...(icone === 'esq' && { marginLeft: -12 }) }}><Icone nome={icone} tamanho={22} /></button>
  );
  return (
    <section ref={folhaRef} aria-label={`${nomeDoMes(mes)}${ano}`} style={{ flexShrink: 0, borderRadius: T.rG, background: T.card, ...FOLHA }}>
      <CabecalhoDaFolha inteira={!children} direita={<EtiquetaDoMes mes={mes} hoje={hoje} sozinho={pessoas.length < 2} />} titulo={(
        <span ref={setasRef} style={{ display: 'flex', alignItems: 'center' }}>{seta(anterior, 'esq', 'Mês anterior')}<span aria-live="polite" style={{ fontSize: T.fTitulo }}>{nomeDoMes(mes)}{ano}</span>{seta(seguinte, 'dir', 'Mês seguinte')}</span>
      )}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 12px', minHeight: 32, fontSize: T.fTexto, fontWeight: 500, lineHeight: '20px' }}>
          <span>{rotulo}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fPeq, fontWeight: 700 }}>{pessoas.length > 1 ? <><Par pessoas={pessoas} tamanho={28} />Vocês dois veem</> : 'Por enquanto, só você vê'}</span>
        </div>
        {visao ? <NumeroGrande valor={visao.total / 100} maximo={T.nPrevisaoLargo} largura={largura} cor="inherit" style={{ marginTop: 12 }} /> : <div style={{ marginTop: 8, fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px' }}>Há um gasto de quem não está mais na Casa. Mude quem pagou, e o total aparece.</div>}
        {apoio && <div style={{ marginTop: 12, fontSize: T.fTexto, lineHeight: '20px' }}>{apoio}</div>}
      </CabecalhoDaFolha>
      {children}
    </section>
  );
}

// ─── Meses da Casa ──────────────────────────────────────────────────────────
// O mesmo cartão nas duas abas, com outro título. Nunca porcentagem por pessoa.
function MesesDaCasa({ titulo, apoio = null, meses, quantos = meses.length, comValores = true, pessoas, hoje, onAbrir, onVerTodos, style }) {
  const ver = meses.slice(0, quantos);
  return (
    <Card style={{ padding: '16px 20px 4px', display: 'flex', flexDirection: 'column', minWidth: 0, ...style }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 8px' }}>
        <h2 style={TITULO}>{titulo}</h2>
        {meses.length > ver.length && <button type="button" onClick={onVerTodos} style={{ ...LINK, margin: '-12px 0', padding: 0 }}>Ver todos</button>}
      </div>
      {apoio && <div style={APOIO}>{apoio}</div>}
      <ul style={{ listStyle: 'none', flex: '1 1 auto', display: 'flex', flexDirection: 'column', marginTop: 4 }}>
        {ver.map(({ mes, visao, nome, linha }, i) => {
          const partes = visao ? [[visao.mes.pessoa_1, visao.pago1], [visao.mes.pessoa_2, visao.pago2]].filter(([id]) => id).map(([id, valor]) => ({ p: pessoas.de(id), valor })) : [];
          const comGasto = partes.filter(x => x.valor > 0);
          return (
            <li key={mes.id} style={{ flex: '1 1 auto', maxHeight: comValores ? 168 : 136, display: 'flex', borderTop: i ? T.border : 'none' }}>
              <button type="button" onClick={() => onAbrir(mes.id)} style={{
                flex: 1, minWidth: 0, margin: '0 -8px', padding: '12px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: T.font, color: T.text, outlineOffset: -3,
              }}>
                <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 8px' }}>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 8px' }}><strong style={{ fontSize: T.fTexto, fontWeight: 800, lineHeight: '20px' }}>{nome}</strong>{visao && <span style={{ ...APOIO, whiteSpace: 'nowrap' }}>{reais(visao.total)}</span>}</span>
                  <EtiquetaDoMes mes={mes} hoje={hoje} sozinho={pessoas.todas.length < 2} />
                </span>
                {visao && (
                  <span aria-hidden="true" style={{ display: 'flex', gap: 3, height: 12, flexShrink: 0 }}>
                    {comGasto.length ? comGasto.map(({ p, valor }, k) => <span key={p.id} style={{ flex: `${valor} 1 0`, minWidth: 6, borderRadius: cantosDaParte(k, comGasto.length), background: p.posicao === 1 ? T.pessoaA : T.pessoaB }} />) : <span style={{ flex: 1, borderRadius: T.rBarra, background: T.trilhoDaBarra }} />}
                  </span>
                )}
                {comValores ? partes.length > 0 && (
                  <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', fontSize: T.fTexto, lineHeight: '20px' }}>
                    {partes.map(({ p, valor }) => <span key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Pessoa pessoa={p} tamanho={20} /><span style={LEITOR}>{p.rotulo} pagou </span><span style={{ whiteSpace: 'nowrap', fontWeight: T.pesoValor }}>{reais(valor)}</span></span>)}
                  </span>
                ) : <span style={LEITOR}>{partes.map(({ p, valor }) => `${p.rotulo} pagou ${reais(valor)}.`).join(' ')}</span>}
                {linha && <span style={{ ...APOIO, color: comValores ? T.textSec : T.text }}>{linha}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ─── Para onde foi ──────────────────────────────────────────────────────────
// O mês cheio e o anterior em contorno, na mesma escala. Gastar mais não é erro: a diferença fica na cor do texto comum.
function ParaOndeFoi({ dados, casa, hoje, quantas = 99, grossa = false, onPlanejar, style }) {
  const { mes, anterior, comparacao, lancamentos } = dados;
  const plano = planoDoMes({ mes, casa });
  const destino = paraOndeFoi(lancamentos, id => grupoDaCategoria(id, plano.grupos));
  const comGasto = comparacao ? comparacao.categorias : destino.categorias;
  const soPlanejadas = Object.keys(plano.planejado).filter(id => getCat(id).id === id && !comGasto.some(c => c.id === id)).map(id => ({ id, valor: 0, ...(comparacao && { antes: 0, diferenca: 0 }) }));
  const linhas = maioresEOutras([...comGasto, ...soPlanejadas], quantas);
  const maior = Math.max(1, ...linhas.flatMap(c => [c.valor, c.antes ?? 0]));
  const grupos = [...GRUPOS, { id: 'outros', label: 'Outros', emoji: '📦' }].map(g => ({ ...g, valor: destino.grupos[g.id] })).filter(g => g.valor > 0);
  const partes = porcentagensDosGrupos(grupos.map(g => g.valor / 100));
  const encerrado = mes.estado !== 'aberto' || hoje > mes.fim;
  const { formato, largura } = useLayout();
  const estreito = formato === 'trilho' || largura < 380; // a diferença não cabe na linha do nome: vai para baixo das barras
  const barra = (valor, estilo) => valor > 0 && <div style={{ width: `${Math.max(valor / maior * 100, 1.5)}%`, height: grossa ? 12 : 8, borderRadius: T.rPilula, ...estilo }} />;
  return (
    <Card style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', minWidth: 0, ...style }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
        <h2 style={TITULO}>Para onde foi</h2>
        {onPlanejar && <button type="button" aria-label="Planejar a Casa" onClick={onPlanejar} style={{ ...LINK, margin: '-12px 0' }}>Planejar</button>}
      </div>
      {grupos.length > 1 && (
        <div style={{ paddingBottom: 12, borderBottom: T.border }}>
          <div aria-hidden="true" style={{ display: 'flex', gap: 3, height: 16, margin: '12px 0 8px' }}>{grupos.map((g, i) => <div key={g.id} style={{ flex: `${g.valor} 1 0`, minWidth: 12, borderRadius: cantosDaParte(i, grupos.length), ...DO_GRUPO[g.id] }} />)}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: formato === 'largo' ? 'space-between' : 'flex-start', gap: '4px 12px', fontSize: T.fPeq, lineHeight: '20px', color: T.text }}>
            {grupos.map((g, i) => <span key={g.id} style={{ whiteSpace: 'nowrap' }}><span aria-hidden="true">{g.emoji} </span>{g.label} <strong style={{ fontWeight: 800 }}>{partes[i]}</strong></span>)}
          </div>
        </div>
      )}
      {comparacao && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 16px', paddingTop: 12, ...APOIO }}>
          {[[mes, { background: T.marca }], [anterior, { boxShadow: `inset 0 0 0 2px ${T.marcaMedia}` }]].map(([m, desenho]) => <span key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span aria-hidden="true" style={{ width: 12, height: 12, flexShrink: 0, borderRadius: T.rQuadro, ...desenho }} />{nomeDoMes(m)}</span>)}
          <span>{textoDosDoisMeses({ mes, hoje })}</span>
        </div>
      )}
      <ul style={{ listStyle: 'none', flex: '1 1 auto', display: 'flex', flexDirection: 'column', marginTop: 4 }}>
        {linhas.map(c => {
          const cat = c.id === null ? { label: 'Outras categorias', emoji: '🗂️' } : getCat(c.id);
          const conta = c.id && contaDoPlanejado(c.valor / 100, (plano.planejado[c.id] ?? 0) / 100);
          return (
            <li key={c.id ?? 'resto'} style={{ flex: '1 1 auto', minHeight: 52, maxHeight: 104, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '4px 0' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', fontSize: T.fTexto, lineHeight: '24px', color: T.text }}>
                <Emoji>{cat.emoji}</Emoji><span>{cat.label}</span>
                <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: '0 8px' }}>{comparacao && !estreito && <span style={{ ...APOIO, whiteSpace: 'nowrap' }}>{diferencaCurta(c.diferenca)}</span>}<span style={{ ...VALOR, minWidth: formato === 'largo' ? 88 : 72 }}>{reais(c.valor)}</span></span>
              </div>
              <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{barra(c.valor, { background: T.marca })}{comparacao && barra(c.antes, { boxShadow: `inset 0 0 0 2px ${T.marcaMedia}` })}</div>
              {comparacao && estreito && <div style={APOIO}>{diferencaCurta(c.diferenca)}</div>}
              {conta && <div style={APOIO}>Planejado {reais(plano.planejado[c.id])}: {textoDoPlanejado(conta, encerrado)}</div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// No lugar da lista, enquanto um mês antigo é lido ou se a leitura falhou.
function Lendo({ falhou, tentar }) {
  return (
    <div role="status" style={{ padding: '24px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', fontSize: T.fTexto, lineHeight: '20px', color: T.textSec }}>
      <span>{falhou ? NAO_LEU : LENDO}</span>{falhou && <Botao tipo="secundario" onClick={tentar} style={{ minHeight: T.toque }}>Tentar de novo</Botao>}
    </div>
  );
}
function Vazio({ icone, titulo, texto, children }) {
  return (
    <div data-lista-vazia tabIndex={-1} style={{ padding: '32px 20px', textAlign: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12, color: T.marcaTexto }}><Icone nome={icone} tamanho={32} /></div>
      <div style={TITULO}>{titulo}</div><div style={{ marginTop: 4, fontSize: T.fTexto, lineHeight: '20px', color: T.textSec }}>{texto}</div>
      {children && <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>{children}</div>}
    </div>
  );
}

// ─── Histórico da Casa ──────────────────────────────────────────────────────
// `memoria`: a busca e o filtro, que continuam na volta da edição. `verId`: o lançamento que a Análise pediu para mostrar.
export function HistoricoDaCasa({
  retrato, hoje, eu, conectado, executar, lerMes, avisar, janela = null, onJanela, mesId = null, onMes, onArea, botaoDaConta, memoria, verId = null,
  onEditar, onVerConta, onAbrirMes, onPlanejar, onLancar,
}) {
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular', largo = formato === 'largo';
  const pessoas = pessoasDaTela(retrato.membros, eu);
  const dados = useMes({ retrato, hoje, eu, mesId, lerMes });
  const { mes, visao, lancamentos, ocorrencias, lido } = dados;
  const [busca, setBusca] = React.useState(memoria?.current?.busca ?? ''), [filtro, setFiltro] = React.useState(memoria?.current?.pessoa ?? null), [aberto, setAberto] = React.useState(null);
  React.useEffect(() => { if (memoria) memoria.current = { busca, pessoa: filtro }; }, [busca, filtro]);
  const envio = useEnvio({ executar, avisar });
  useAvisoNaAbertura(janela, avisar);
  const telaRef = React.useRef(null), buscaRef = React.useRef(null), vizinhoRef = React.useRef(null);
  const procurado = React.useDeferredValue(busca).trim();
  const linhaDe = id => [...(telaRef.current?.querySelectorAll('[data-lancamento]') ?? [])].find(e => e.dataset.lancamento === String(id));
  React.useEffect(() => { const e = verId && linhaDe(verId); if (e) { e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); } }, [verId, lido]);
  const alto = <AltoDaAba titulo="Histórico da Casa" area="casa" onArea={onArea} pessoas={pessoas.todas} botaoDaConta={botaoDaConta} />;
  if (!mes) return <Moldura>{alto}</Moldura>;

  // Quem pagou neste mês: num mês antigo pode ser quem já saiu
  const doMes = (visao ? [visao.mes.pessoa_1, visao.mes.pessoa_2].filter(Boolean) : pessoas.todas.map(p => p.id)).map(pessoas.de);
  const quem = doMes.some(p => p.id === filtro) ? filtro : null;
  const nomeDe = l => nomeDoLancamento(l, { ocorrencias, contas: retrato.contas, rotulo: getCat(l.categoria).label });
  const filtrados = gastosDe(lancamentos, quem);
  const achados = gastosDe(filtrados.lancamentos.filter(l => combinaComBusca({ descricao: nomeDe(l), categoria: getCat(l.categoria).label, valor: l.valor_centavos / 100 }, procurado)), null);
  const dias = lancamentosPorDia(achados.lancamentos);
  const podeMudar = mes.estado === 'aberto';
  const escolhida = quem && pessoas.de(quem);
  const meses = mesesDaCasa({ retrato, hoje, eu });
  const abrir = j => { envio.limpar(); onJanela(j); };
  function excluir(l) {
    const ordem = dias.flatMap(d => d.itens), i = ordem.findIndex(x => x.id === l.id);
    vizinhoRef.current = (ordem[i + 1] ?? ordem[i - 1])?.id ?? null;
    haptic('light');
    abrir({ nome: 'excluir', id: l.id });
  }
  // O botão usado some com a linha: o foco vai para a vizinha ou, sem ela, para o aviso de lista vazia
  const focarNaLista = id => (linhaDe(id) ?? linhaDe(vizinhoRef.current) ?? telaRef.current?.querySelector('[data-lista-vazia], [data-lancamento]'))?.focus();
  const depoisDeExcluir = () => { onJanela(null); setAberto(null); requestAnimationFrame(() => focarNaLista(null)); };
  // A outra pessoa pode ter apagado a linha, ou fechado o mês, com a pergunta aberta: sem o botão de antes, o foco não se perde
  const semExcluir = id => { abrir(null); requestAnimationFrame(() => { if (semFoco()) focarNaLista(id); }); };

  // ── Medidas: no computador, a tabela e as colunas ao lado dela terminam juntas ──
  const grade = largura - (computador ? 80 : 0) - 2 * (largo ? 36 : computador ? 24 : 16);
  const tres = largo && grade >= 1560, lado = tres ? 380 : 340;
  const nDias = lancamentosPorDia(lancamentos).length, n = lancamentos.length;
  const tabela = l => 116 + n * l + Math.max(0, nDias - 1) * 6;
  const folha = 210 + 44 * doMes.length + 20, livre = altura - 76 - 32;
  const poucos = largo && lido && tabela(64) < folha + 24 + 156; // a tabela não chega ao pé da folha e de um mês: os meses vão para baixo dela
  const inteira = largo && !poucos;
  const alvo = lido ? entre(tabela(44), livre, tabela(64)) : livre;
  const cada = n ? entre(44, Math.floor((alvo - tabela(0)) / n), 64) : 44;
  const porMes = tres ? 130 : 108, quantosMeses = !largo ? (computador ? 2 : 4) : poucos ? mesesEmbaixoDaLista({ livre, lancamentos: n, meses: meses.length }) : Math.max(1, Math.min(meses.length, Math.floor((alvo - folha - 24 - 52 - (tres ? 20 : 0)) / porMes)));
  const sobra = alvo - folha - 24 - 52 - quantosMeses * (tres ? 168 : 136) - 24;
  const categorias = largo && !tres && !poucos && quantosMeses === meses.length ? Math.min(Math.floor((sobra - 56) / 44), 8) : 0;
  const quantasCategorias = Math.max(3, Math.floor((alvo - 190) / 68));

  const larguraDaFolha = (poucos ? 400 : largo ? lado : computador ? (grade - 24) / 2 : Math.min(largura, 560) - 32) - 40;
  const daFolha = (
    <FolhaDoMes dados={dados} hoje={hoje} pessoas={pessoas.todas} rotulo={rotulosDoTotal({ mes, hoje }).historico} largura={larguraDaFolha} onMes={onMes} apoio={visao && textosDaMeta({ total: visao.total, meta: mes.meta_centavos })?.linha}>
      {visao && (
        <div style={{ padding: '8px 20px' }}>
          {doMes.map(p => <div key={p.id} style={{ minHeight: 44, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}><Pessoa pessoa={p} /><span>{p.rotulo} pagou</span><span style={VALOR}>{reais(p.id === visao.mes.pessoa_1 ? visao.pago1 : visao.pago2)}</span></div>)}
        </div>
      )}
    </FolhaDoMes>
  );
  const dosMeses = <MesesDaCasa titulo="Meses da Casa" apoio={largo && !tres ? null : 'Quanto cada um pagou, e quem passou para quem'} meses={meses} quantos={quantosMeses} comValores={!largo || tres || poucos} pessoas={pessoas} hoje={hoje} onAbrir={onAbrirMes} onVerTodos={() => abrir({ nome: 'mes' })} style={largo && !poucos ? { flex: '1 1 auto', maxHeight: 60 + (tres ? 20 : 0) + quantosMeses * (tres ? 168 : 136) } : undefined} />;

  // ── A lista ──
  const daPessoa = l => pessoas.de(l.pago_por);
  const complemento = l => (l.aguardando ? 'aguardando envio' : l.ocorrencia_id ? 'conta do mês' : horaDoLancamento(l));
  const valorDa = (valor, style) => <span style={{ ...VALOR, color: T.redText, ...style }}>−{reais(valor)}</span>;
  const acoesDe = l => (!podeMudar || l.aguardando ? [] : l.ocorrencia_id ? [['Ver a conta', 'repetir', () => onVerConta(l.ocorrencia_id)]] : [['Editar', 'lapis', () => onEditar(l)], ['Excluir', 'lixo', () => excluir(l)]]);
  const temAcoes = podeMudar && lancamentos.some(l => !l.aguardando);
  const picote = <div aria-hidden="true" style={{ height: 6, margin: inteira ? '0 -4px' : '4px -4px', background: T.picoteDaLista }} />;
  const numero = { flexShrink: 0, minWidth: 28, fontFamily: T.fonteNumero, fontSize: T.nLista, fontWeight: 800, lineHeight: 1, fontKerning: 'none', color: T.text };

  const noCelular = () => dias.map(({ dia, soma, itens }, i) => {
    const d = tituloDoDia(dia, hoje);
    return (
      <section key={dia}>
        {i > 0 && picote}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', minHeight: T.toque }}>
          <h2 style={{ flex: '1 1 auto', display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fTexto, fontWeight: 800, lineHeight: '20px', color: T.text }}><span style={{ ...numero, textAlign: 'center' }}>{d.numero}</span> {d.nome}</h2>
          {valorDa(soma, { fontSize: T.fPeq })}
        </div>
        {itens.map(l => {
          const p = daPessoa(l), mais = complemento(l), acoes = acoesDe(l), estaAberto = aberto === l.id && acoes.length > 0;
          const conteudo = (
            <>
              <Emoji tamanho={T.fTela}>{getCat(l.categoria).emoji}</Emoji>
              <span style={{ flex: '1 1 0', minWidth: '36%' }}>
                <span style={{ ...INTEIRA, display: 'block', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{nomeDe(l)}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, ...APOIO }}><Pessoa pessoa={p} tamanho={20} /><span style={{ minWidth: 0 }}><span style={LEITOR}>pago por </span><strong style={{ fontWeight: 700, color: T.text }}>{p.rotulo}</strong>{mais && `, ${mais}`}</span></span>
              </span>
              <span style={{ flexShrink: 0, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>{valorDa(l.valor_centavos)}{acoes.length > 0 && <span style={{ display: 'flex', marginRight: -4, color: T.textSec }}><Icone nome={estaAberto ? 'cima' : 'baixo'} tamanho={16} /></span>}</span>
            </>
          );
          const linha = { width: '100%', minHeight: 56, padding: '4px 12px', border: 'none', borderRadius: T.rP, background: 'none', fontFamily: T.font, textAlign: 'left', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', outlineOffset: -3 };
          return (
            <div key={l.id} data-item style={{ margin: estaAberto ? '4px -12px' : '0 -12px', borderRadius: T.rP, background: estaAberto ? T.marcaClara : 'none' }}>
              {acoes.length ? <button type="button" data-lancamento={l.id} aria-expanded={estaAberto} onClick={() => { haptic('light'); setAberto(estaAberto ? null : l.id); }} style={{ ...linha, cursor: 'pointer' }}>{conteudo}</button>
                : <div data-lancamento={l.id} tabIndex={-1} style={linha}>{conteudo}</div>}
              {estaAberto && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '4px 12px 12px' }}>{acoes.map(([nome, icone, fazer]) => <Botao key={nome} tipo="secundario" icone={icone} onClick={fazer} style={{ flex: '1 1 0', minWidth: 'min-content', minHeight: T.toque, ...(nome === 'Excluir' && VERMELHO) }}>{nome}</Botao>)}</div>}
            </div>
          );
        })}
      </section>
    );
  });

  const th = { height: 36, padding: 0, textAlign: 'left', fontSize: T.fPeq, fontWeight: 600, color: T.textSec, borderBottom: `1px solid ${T.borda}` };
  const td = { height: inteira ? cada : 56, padding: 0, fontSize: T.fTexto, lineHeight: '20px', color: T.text };
  const largas = colunasDaTabela({ largura: grade - 48 - (poucos ? 0 : lado + 24 + (tres ? 444 : 0)), fixas: 300 + (temAcoes ? 104 : 0), nomes: doMes.map(p => p.rotulo), categorias: lancamentos.map(l => getCat(l.categoria).label) });
  const comCategoria = inteira && largas.categoria !== null;
  const colunas = (inteira ? 4 : 3) + (comCategoria ? 2 : 0) + (temAcoes ? 1 : 0);
  const naTabela = () => (
    <table className="tabela" aria-label={`Lançamentos da Casa em ${nomeDoMes(mes).toLowerCase()}`} style={{ width: '100%', marginTop: inteira ? 0 : 8, tableLayout: 'fixed', borderCollapse: 'collapse' }}>
      <thead><tr>
        <th scope="col" style={{ ...th, width: 128 }}>Data</th>{comCategoria && <th scope="col" style={{ ...th, width: 60 }}>Hora</th>}
        <th scope="col" style={th}>{inteira ? 'Descrição' : 'Descrição e quem pagou'}</th>{comCategoria && <th scope="col" style={{ ...th, width: largas.categoria }}>Categoria</th>}
        {inteira && <th scope="col" style={{ ...th, width: largas.quem }}>Quem pagou</th>}<th scope="col" style={{ ...th, width: 112, textAlign: 'right' }}>Valor</th>{temAcoes && <th scope="col" style={{ ...th, width: 104, textAlign: 'right' }}>Ações</th>}
      </tr></thead>
      <tbody>
        {dias.map(({ dia, itens }, i) => {
          const d = tituloDoDia(dia, hoje);
          return (
            <React.Fragment key={dia}>
              {i > 0 && <tr aria-hidden="true"><td colSpan={colunas} style={{ padding: 0 }}>{picote}</td></tr>}
              {itens.map((l, k) => {
                const p = daPessoa(l), cat = getCat(l.categoria), nome = nomeDe(l), mais = complemento(l);
                const embaixo = comCategoria ? [l.aguardando && 'aguardando envio', l.ocorrencia_id && 'conta do mês'].filter(Boolean).join(', ') : [nome !== cat.label && cat.label, mais].filter(Boolean).join(', ');
                return (
                  <tr key={l.id} data-lancamento={l.id} tabIndex={-1}>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{k === 0 ? <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span style={numero}>{d.numero}</span> <strong style={{ fontWeight: 700 }}>{d.nome}</strong></span> : <span style={LEITOR}>{d.numero} {d.nome}</span>}</td>
                    {comCategoria && <td style={{ ...td, color: T.textSec }}>{horaDoLancamento(l)}</td>}
                    <td style={{ ...td, paddingRight: 12 }}><span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Emoji tamanho={T.fTela}>{cat.emoji}</Emoji><span style={{ flex: 1, minWidth: 0 }}><span style={{ ...INTEIRA, display: 'block', ...(inteira && { padding: '4px 0 0' }), ...(inteira && !embaixo && { paddingBottom: 4 }) }}>{nome}</span>{inteira ? embaixo && <span style={{ ...UMA_LINHA, display: 'block', fontSize: T.fPeq, lineHeight: '18px', color: T.textSec }}>{embaixo}</span>
                      : <span style={{ display: 'flex', alignItems: 'center', gap: 8, ...APOIO }}><Pessoa pessoa={p} tamanho={20} /><span style={{ ...UMA_LINHA, minWidth: 0 }}><strong style={{ fontWeight: 700, color: T.text }}>{p.rotulo}</strong>{embaixo && `, ${embaixo}`}</span></span>}</span></span></td>
                    {comCategoria && <td style={{ ...td, ...INTEIRA, paddingRight: 12, color: T.textSec }}>{cat.label}</td>}
                    {inteira && <td style={{ ...td, paddingRight: 8 }}><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Pessoa pessoa={p} /><strong style={{ ...INTEIRA, minWidth: 0, fontWeight: 700 }}>{p.rotulo}</strong></span></td>}
                    <td style={{ ...td, textAlign: 'right' }}>{valorDa(l.valor_centavos)}</td>
                    {temAcoes && <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{acoesDe(l).map(([oQue, icone, fazer], j, todas) => <button key={oQue} type="button" aria-label={oQue === 'Ver a conta' ? `Ver a conta ${nome}` : `${oQue} ${nome}`} onClick={fazer} style={{ width: T.toque, height: T.toque, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.textSec, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', verticalAlign: 'middle', ...(j === todas.length - 1 && { marginRight: -12 }) }}><Icone nome={icone} tamanho={18} /></button>)}</td>}
                  </tr>
                );
              })}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );

  const idDoFiltro = 'quem-pagou-na-lista';
  const filtros = doMes.length > 1 && (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
      <span id={idDoFiltro} style={{ flex: computador ? 'none' : '1 1 100%', fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px', color: T.text }}>Quem pagou?</span>
      <div role="group" aria-labelledby={idDoFiltro} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, ...(!computador && { flex: '1 1 100%' }) }}>
        {[null, ...doMes].map(p => {
          const ligado = (p?.id ?? null) === quem;
          return (
            <button key={p?.id ?? 'todos'} type="button" aria-pressed={ligado} onClick={() => { setFiltro(p?.id ?? null); setAberto(null); }} style={{
              flex: computador ? 'none' : '1 1 0', minWidth: 'min-content', minHeight: T.toque, padding: '4px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', borderRadius: T.rP, cursor: 'pointer',
              boxShadow: ligado ? T.contorno : `inset 0 0 0 1px ${T.borda}`, background: ligado ? T.marcaClara : T.card, color: T.text, fontFamily: T.font, fontSize: T.fTexto, fontWeight: ligado ? 700 : 500,
            }}>{p && <Pessoa pessoa={p} />}{p ? p.rotulo : 'Todos'}</button>
          );
        })}
      </div>
    </div>
  );
  const campoDeBusca = (
    <div className="campo" style={{ minHeight: 48, display: 'flex', alignItems: 'center', gap: 12, paddingLeft: 16, borderRadius: T.rP, background: T.card, border: `1px solid ${T.campo}`, ...(computador && { flex: '1 1 240px', ...(inteira && { maxWidth: 360, marginLeft: 'auto' }) }) }}>
      <span style={{ display: 'flex', flexShrink: 0, color: T.textSec }}><Icone nome="busca" tamanho={18} /></span>
      <input ref={buscaRef} className="campo-interno" value={busca} onChange={e => { setBusca(e.target.value); setAberto(null); }} placeholder="Nome, categoria ou valor" aria-label="Buscar lançamentos da Casa"
        style={{ flex: 1, minWidth: 0, height: 44, padding: 0, border: 'none', background: 'none', textOverflow: 'ellipsis', fontSize: T.fTexto, fontFamily: T.font, color: T.text }} />
      {busca && <button type="button" onClick={() => { setBusca(''); buscaRef.current.focus(); }} aria-label="Limpar busca" style={{ width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.textSec, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icone nome="fechar" tamanho={18} /></button>}
    </div>
  );
  const textos = textoDosLancamentos({ quantos: achados.lancamentos.length, soma: achados.soma, de: escolhida ? (escolhida.sou ? 'você' : escolhida.nome) : null });
  const filtrando = Boolean(quem || procurado) && achados.lancamentos.length > 0;
  const nada = procurado ? <Vazio icone="busca" titulo="Nada encontrado" texto="Tente outro nome, categoria ou valor." /> : <Vazio icone="carteira" titulo={textos.quantos} texto={`Em ${nomeDoMes(mes).toLowerCase()}.`} />;
  const nome = nomeDoMes(mes).toLowerCase();
  const lista = (
    <Card style={{ padding: inteira ? '16px 24px 12px' : computador ? '16px 24px' : '16px 20px 8px', minWidth: 0, ...(inteira && { minHeight: alvo }) }}>
      {!lido ? <Lendo {...dados} /> : n === 0 ? (
        <Vazio icone="carteira" titulo="Nenhum lançamento ainda" texto={podeMudar ? `O que vocês lançarem na Casa em ${nome} aparece aqui.` : `Nada foi lançado na Casa em ${nome}.`}>{podeMudar && onLancar && <Botao onClick={onLancar} style={{ minWidth: 220 }}>Lançar na Casa</Botao>}</Vazio>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: computador ? 'row' : 'column', flexWrap: computador ? 'wrap' : 'nowrap', alignItems: computador ? 'center' : 'stretch', gap: computador ? '8px 24px' : 12 }}>{filtros}{campoDeBusca}</div>
          <p aria-live="polite" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: computador ? 'flex-start' : 'space-between', gap: '0 8px', fontSize: T.fTexto, lineHeight: '20px', color: T.textSec, ...(filtrando && { paddingTop: 12 }) }}>{filtrando && <><span>{textos.quantos}</span> <strong style={{ color: T.text }}>{textos.soma}</strong></>}</p>
          {achados.lancamentos.length ? (computador ? naTabela() : noCelular()) : nada}
          {!podeMudar && <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 4px', marginTop: 8, paddingTop: 4, borderTop: T.border, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{nomeDoMes(mes)} está fechado. Para mudar algo, é preciso reabrir.<button type="button" onClick={() => onAbrirMes(mes.id)} style={{ ...LINK, padding: '0 8px' }}>Ver {nome}</button></div>}
        </>
      )}
    </Card>
  );
  const resumoDasCategorias = categorias >= 3 && lido && n > 0 && (
    <Card style={{ flexShrink: 0, padding: '16px 20px 4px' }}>
      <h2 style={{ ...TITULO, marginBottom: 4 }}>Para onde foi</h2>
      {maioresEOutras(paraOndeFoi(lancamentos, () => null).categorias, categorias).map((c, i) => (
        <div key={c.id ?? 'resto'} style={{ minHeight: 44, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', borderTop: i ? T.border : 'none', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}><Emoji>{c.id ? getCat(c.id).emoji : '🗂️'}</Emoji>{c.id ? getCat(c.id).label : 'Outras categorias'}<span style={VALOR}>{reais(c.valor)}</span></div>
      ))}
    </Card>
  );
  const ondeFoi = lido && n > 0 && <ParaOndeFoi dados={dados} casa={retrato.casa} hoje={hoje} quantas={quantasCategorias} grossa={altura > 1000} onPlanejar={podeMudar ? onPlanejar : null} style={{ alignSelf: alvo > livre + 80 ? 'start' : undefined }} />;

  return (
    <div ref={telaRef}>
      <Moldura>
        {alto}
        {!computador ? <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{daFolha}{lista}{dosMeses}</div>
          : !largo ? <div style={COLUNA}><div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, alignItems: 'start' }}>{daFolha}{dosMeses}</div>{lista}</div>
          : poucos ? <div style={aoCentro(altura, livre - Math.max(folha, (n ? 176 + n * 56 : 264) + 76 + Math.min(quantosMeses, meses.length) * 140))}>{daFolha}<div style={COLUNA}>{lista}{dosMeses}</div></div>
          : (
            <div style={{ display: 'grid', gap: 24, alignItems: 'stretch', gridTemplateColumns: tres && ondeFoi ? `${lado}px minmax(0, 1fr) 420px` : `${lado}px minmax(0, 1fr)` }}>
              <div style={COLUNA}>{daFolha}{dosMeses}{resumoDasCategorias}</div>
              <div style={COLUNA}>{lista}</div>
              {tres && ondeFoi}
            </div>
          )}
      </Moldura>
      {janela?.nome === 'excluir' && <JanelaExcluir key={janela.id} {...{ retrato, eu, mes, envio, avisar, conectado }} id={janela.id} nomeDe={nomeDe} quemPagou={l => daPessoa(l).rotulo} onFechar={() => semExcluir(janela.id)} onFeito={depoisDeExcluir} />}
      {janela?.nome === 'mes' && <EscolherMes retrato={retrato} hoje={hoje} eu={eu} mesId={mes.id} onEscolher={id => { onJanela(null); onMes(id); }} onFechar={() => abrir(null)} />}
    </div>
  );
}

// Excluir vale para as duas pessoas e não se desfaz: pergunta sempre, também no computador.
function JanelaExcluir({ retrato, eu, mes, envio, avisar, conectado, id, nomeDe, quemPagou, onFechar, onFeito }) {
  const agora = retrato.lancamentos.find(l => l.id === id);
  const visto = React.useRef(agora), feitoRef = React.useRef(false);
  if (agora) visto.current = agora;
  const [semResposta, setSemResposta] = React.useState(false);
  const pronto = () => { if (feitoRef.current) return; feitoRef.current = true; envio.limpar(); onFeito(); };
  // Sem resposta, mas o lançamento saiu da lista: valeu
  React.useEffect(() => { if (semResposta && !agora) { avisar(textoDaResposta('casa_apagar', { situacao: 'apagado' }).texto, 'ok'); pronto(); } }, [semResposta, Boolean(agora)]);
  const l = visto.current;
  if (!l) return null;
  const parado = mes.estado !== 'aberto' ? { ...textoDaResposta('casa_apagar', { situacao: 'mes_fechado' }, { mes }), tom: 'aviso' } : !agora ? { ...textoDaResposta('casa_apagar', { situacao: 'sumiu' }), tom: 'aviso' } : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_apagar') } : null;
  async function confirmar() {
    const r = await envio.enviar('casa_apagar', { p_id: l.id, p_versao: l.versao }, { eu, membros: retrato.membros, mes });
    if (!r) return;
    if (r.tom === 'ok') pronto();
    else setSemResposta(SEM_RESPOSTA.includes(r.r.situacao));
  }
  return (
    <Janela titulo="Excluir este lançamento?" onFechar={onFechar} rodape={(
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Recado recado={envio.enviando ? null : parado ?? envio.recado} id="motivo-de-excluir" />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <Botao data-foco-inicial onClick={onFechar} style={{ flex: '1 1 0', minWidth: 'min-content' }}>{agora ? 'Cancelar' : 'Fechar'}</Botao>
          {agora && <Botao tipo="secundario" desligado={Boolean(parado)} descricao={parado ? 'motivo-de-excluir' : undefined} enviando={envio.enviando && 'Excluindo…'} onClick={confirmar} style={{ flex: '1 1 0', minWidth: 'min-content', ...(!parado && VERMELHO) }}>Excluir</Botao>}
        </div>
      </div>
    )}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', minHeight: 56, fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>
        <Emoji tamanho={T.fTela}>{getCat(l.categoria).emoji}</Emoji><span style={{ flex: '1 1 120px', minWidth: 0, overflowWrap: 'anywhere' }}><strong style={{ fontWeight: 700 }}>{nomeDe(l)}</strong><span style={{ display: 'block', ...APOIO }}>pago por {quemPagou(l) === 'Você' ? 'você' : quemPagou(l)}</span></span><span style={{ ...VALOR, color: T.redText }}>−{reais(l.valor_centavos)}</span>
      </div>
      <p style={{ padding: '4px 0 12px', fontSize: T.fTexto, lineHeight: '24px', color: T.textSec }}>{retrato.membros.filter(m => !m.saiu_em).length > 1 ? 'Ele sai da conta de vocês dois, e o acerto é refeito. Não dá para desfazer.' : 'Ele sai da conta da Casa. Não dá para desfazer.'}</p>
    </Janela>
  );
}

// ─── Análise da Casa ────────────────────────────────────────────────────────
export function AnaliseDaCasa({ retrato, hoje, eu, lerMes, avisar, janela = null, onJanela, mesId = null, onMes, onArea, botaoDaConta, onAbrirMes, onPlanejar, onVerDia, onLancar }) {
  const { formato, largura, altura } = useLayout();
  const computador = formato !== 'celular', largo = formato === 'largo';
  const pessoas = pessoasDaTela(retrato.membros, eu);
  const dados = useMes({ retrato, hoje, eu, mesId, lerMes });
  useAvisoNaAbertura(janela, avisar);
  const { mes, anterior, comparacao, lancamentos, ocorrencias, lido } = dados;
  const alto = <AltoDaAba titulo="Análise da Casa" area="casa" onArea={onArea} pessoas={pessoas.todas} botaoDaConta={botaoDaConta} />;
  if (!mes) return <Moldura>{alto}</Moldura>;

  const meses = mesesDaCasa({ retrato, hoje, eu });
  const maiores = maioresCompras(lancamentos, hoje).slice(0, altura > 1000 ? 4 : 3);
  const comMaiores = lancamentos.filter(l => !l.ocorrencia_id).length >= 4; // com menos, o gráfico já diz
  const plano = planoDoMes({ mes, casa: retrato.casa }), comGrupos = Object.values(paraOndeFoi(lancamentos, id => grupoDaCategoria(id, plano.grupos)).grupos).filter(v => v > 0).length > 1;
  const comLinha = new Set([...(comparacao ? comparacao.categorias.map(c => c.id) : lancamentos.map(l => l.categoria)), ...Object.keys(plano.planejado).filter(id => getCat(id).id === id)]);
  const nada = lido && lancamentos.length === 0;

  const grade = largura - (computador ? 80 : 0) - 2 * (largo ? 36 : computador ? 24 : 16);
  const livre = altura - 76 - 32, dosMeses = (n, l) => 84 + n * l;
  const { poucas, alvo, onde, quantosMeses: noLargo } = arranjoDaAnalise({ altura, livre, comparacao: Boolean(comparacao), categorias: comLinha.size, meses: meses.length, maiores: comMaiores ? maiores.length : 0, comGrupos });
  const quantosMeses = !largo || nada ? 3 : noLargo;

  const larguraDaFolha = (largo && (nada || poucas) ? 400 : largo ? (grade - 48) * 0.28 : computador ? (grade - 24) / 2 : Math.min(largura, 560) - 32) - 40;
  const textoComparado = textoDaComparacao(comparacao, { anterior });
  const daFolha = (
    <FolhaDoMes dados={dados} hoje={hoje} pessoas={pessoas.todas} rotulo={rotulosDoTotal({ mes, hoje }).analise} largura={larguraDaFolha} onMes={onMes}>
      {nada ? <Vazio icone="grafico" titulo="Nenhum gasto da Casa ainda" texto={`Com os primeiros lançamentos de ${nomeDoMes(mes).toLowerCase()}, aparece aqui para onde foi o dinheiro.`}>{mes.estado === 'aberto' && onLancar && <Botao onClick={onLancar} style={{ minWidth: 220 }}>Lançar na Casa</Botao>}</Vazio>
        : textoComparado && <p style={{ padding: '16px 20px', fontSize: T.fTexto, lineHeight: '24px', color: T.text }}><strong style={{ fontWeight: 800 }}>{textoComparado.destaque}</strong> {textoComparado.resto}</p>}
    </FolhaDoMes>
  );
  const quemPagou = <MesesDaCasa titulo="Quem pagou, mês a mês" apoio="Quanto cada um pagou, e quem passou para quem" meses={meses} quantos={quantosMeses} pessoas={pessoas} hoje={hoje} onAbrir={onAbrirMes} onVerTodos={() => onJanela({ nome: 'mes' })} style={largo && !poucas ? { flex: '1 1 auto', maxHeight: dosMeses(quantosMeses, 168) } : undefined} />;
  const categorias = <ParaOndeFoi dados={dados} casa={retrato.casa} hoje={hoje} grossa={altura > 1000} onPlanejar={mes.estado === 'aberto' ? onPlanejar : null} style={largo && !poucas ? { flex: '1 1 auto' } : undefined} />;
  const grafico = <ComprasPorDia {...{ mes, hoje, visao: dados.visao, lancamentos, ocorrencias, onVerDia }} cresce={largo} />;
  const asMaiores = comMaiores && (
    <CartaoCom titulo="Maiores compras" style={{ flexShrink: 0, padding: '16px 20px 4px' }}>
      <ul style={{ listStyle: 'none' }}>
        {maiores.map((l, i) => {
          const p = pessoas.de(l.pago_por);
          return (
            <li key={l.id} style={{ minHeight: 60, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', borderTop: i ? T.border : 'none' }}>
              <Emoji tamanho={T.fTela}>{getCat(l.categoria).emoji}</Emoji>
              <span style={{ flex: '1 1 0', minWidth: '36%' }}><span style={{ ...UMA_LINHA, display: 'block', fontSize: T.fTexto, fontWeight: 600, lineHeight: '20px', color: T.text }}>{nomeDoLancamento(l, { ocorrencias, rotulo: getCat(l.categoria).label })}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, ...APOIO }}><Pessoa pessoa={p} tamanho={20} /><span><span style={LEITOR}>pago por </span><strong style={{ fontWeight: 700, color: T.text }}>{p.rotulo}</strong>, {l.quando}</span></span></span>
              <span style={{ ...VALOR, color: T.redText }}>−{reais(l.valor_centavos)}</span>
            </li>
          );
        })}
      </ul>
    </CartaoCom>
  );

  let corpo;
  if (nada || !lido) {
    const ler = !lido && <Card style={{ padding: '0 20px' }}><Lendo {...dados} /></Card>;
    corpo = computador ? <div style={largo ? aoCentro(altura, lido ? livre - Math.max(436, dosMeses(Math.min(quantosMeses, meses.length), 140)) : 0) : { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, alignItems: 'start' }}><div style={COLUNA}>{daFolha}{ler}</div>{quemPagou}</div> : <div style={{ ...COLUNA, gap: 16 }}>{daFolha}{ler}{quemPagou}</div>;
  } else if (!computador) corpo = <div style={{ ...COLUNA, gap: 16 }}>{daFolha}{categorias}{grafico}{quemPagou}{asMaiores}</div>;
  else if (!largo) corpo = <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, alignItems: 'start' }}><div style={COLUNA}>{daFolha}{categorias}</div><div style={COLUNA}>{grafico}{quemPagou}{asMaiores}</div></div>;
  else if (poucas) corpo = <div style={aoCentro(altura, livre - alvo)}><div style={COLUNA}>{daFolha}{quemPagou}</div><div style={{ ...COLUNA, minHeight: alvo }}>{grafico}{categorias}{asMaiores}</div></div>;
  else corpo = (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 28fr) minmax(0, 36fr) minmax(0, 36fr)', gap: 24, minHeight: alvo }}>
      <div style={COLUNA}>{daFolha}{quemPagou}{onde === 1 && asMaiores}</div>
      <div style={COLUNA}>{categorias}{onde === 2 && asMaiores}</div>
      <div style={COLUNA}>{grafico}{onde === 3 && asMaiores}</div>
    </div>
  );
  return (
    <Moldura>
      {alto}{corpo}
      {janela?.nome === 'mes' && <EscolherMes retrato={retrato} hoje={hoje} eu={eu} mesId={mes.id} onEscolher={id => { onJanela(null); onMes(id); }} onFechar={() => onJanela(null)} />}
    </Moldura>
  );
}

// As peças e a escala de "Gasto por dia", com os dias de Brasília e sem a média: aqui só entram compras.
function ComprasPorDia({ mes, visao, hoje, lancamentos, ocorrencias, cresce, onVerDia }) {
  const livre = useAlturaLivre(cresce, 184), altura = livre.altura - 24;
  const [caixaRef, largura] = useLarguraNaTela(316);
  const ref = React.useRef(null);
  const c = comprasPorDia({ mes, visao, hoje, ocorrencias, lancamentos });
  const { linha, alturas } = escalaDaSemana(c.gastos.map(v => v / 100), (c.cota ?? 0) / 100, altura);
  const passo = largura / c.dias, vao = passo >= 24 ? 8 : passo >= 10 ? 4 : 2;
  const alturaDe = i => (c.gastos[i] > 0 ? Math.max(alturas[i], 4) : 0), passou = v => Boolean(c.cota) && v > c.cota;
  const eixo = eixoDosDias(c.dias, c.ate, !c.andamento, largura);
  const rotulos = c.cota ? rotulosDasLinhas([{ id: 'cota', texto: `Cota da casa ${reais(c.cota)}`, y: linha }], { alturas: c.gastos.map((_, i) => alturaDe(i)), linha, dias: c.dias, largura, altura }) : [];
  const { dia, como, escolher, descer, mover, cancelar, sair, clicar } = useDiaEscolhido(ref, e => { const r = ref.current.getBoundingClientRect(); return diaNoPonto(e.clientX - r.left, r.width, c.dias, c.ate); });
  const resumoDo = n => { const r = resumoDoDiaDaCasa({ mes, hoje, lancamentos, dia: n, cota: c.cota }); return { ...r, itens: r.itens.map(l => ({ id: l.id, emoji: getCat(l.categoria).emoji, nome: l.descricao || getCat(l.categoria).label, valor: l.valor_centavos / 100 })) }; };
  const visto = dia && dia <= c.ate ? dia : null, doDia = visto && resumoDo(visto), falado = visto ?? c.ate, acima = c.gastos.filter(passou).length;
  const abrir = n => { const r = n && onVerDia && resumoDo(n); if (r?.ultimo) onVerDia(r.ultimo); };
  const dito = resumoDo(falado);
  return (
    <CartaoCom titulo="Compras por dia" apoio={c.texto} style={cresce ? { flex: '1 1 auto' } : undefined}>
      <div ref={livre.ref} style={{ marginTop: 20, ...livre.estilo }}>
        <div ref={caixaRef}>
          <div ref={ref} style={{ position: 'relative', cursor: doDia?.ultimo && onVerDia ? 'pointer' : 'default', touchAction: 'pan-y pinch-zoom' }} onPointerDown={descer} onPointerMove={mover} onPointerCancel={cancelar} onPointerLeave={sair} onClick={e => abrir(clicar(e))}>
            <div role="img" aria-label={`Compras por dia: ${c.texto}.${c.cota ? ` Cota da casa de ${reais(c.cota)}, ${acima === 1 ? '1 dia' : `${acima} dias`} acima dela.` : c.semCota ? ` ${c.semCota}` : ''}`}>
              <div style={{ position: 'relative', height: altura, display: 'flex', alignItems: 'flex-end' }}>
                {visto && <div style={{ position: 'absolute', left: (visto - 0.5) * passo - Math.max(passo, 8) / 2, width: Math.max(passo, 8), top: 0, bottom: 0 }}><ColunaEscolhida /></div>}
                {c.gastos.map((v, i) => <div key={i} style={{ width: passo, flexShrink: 0, padding: `0 ${vao / 2}px` }}>{v > 0 && <BarraDoDia h={alturaDe(i)} altura={altura} linha={linha} cor={c.andamento && i === c.ate - 1 ? T.marcaTexto : T.marcaMedia} passou={passou(v)} escolhida={visto === i + 1} maxima={18} />}</div>)}
                <div style={{ position: 'absolute', left: 0, top: '100%', width: c.ate * passo, borderTop: `1px solid ${T.campo}` }} />
                {c.ate < c.dias && <div style={{ position: 'absolute', left: c.ate * passo, right: 0, top: '100%', borderTop: `2px dotted ${T.campo}` }} />}
                {c.cota && <div style={{ position: 'absolute', left: 0, right: 0, bottom: linha, borderTop: `2px dashed ${T.textTer}` }} />}
                {rotulos.map(r => <span key={r.id} data-rotulo className="no-grafico" style={{ position: 'absolute', bottom: r.y, ...(r.x + r.w > largura - 1 ? { right: 0 } : { left: r.x }), padding: '0 4px', borderRadius: T.rP, background: T.card, fontSize: T.fPeq, lineHeight: '15px', whiteSpace: 'nowrap', color: T.text }}>{r.texto}</span>)}
              </div>
              <div className="no-grafico" style={{ position: 'relative', height: 16, marginTop: 8, fontSize: T.fPeq, lineHeight: '16px' }}>
                {eixo.map(r => <span key={r.dia} style={{ position: 'absolute', whiteSpace: 'nowrap', fontWeight: r.texto === 'Hoje' ? 700 : 400, color: r.texto === 'Hoje' ? T.marcaTexto : T.textTer, ...(r.x === 0 ? { left: 0 } : r.x + r.w > largura - 1 ? { right: 0 } : { left: r.x + r.w / 2, transform: 'translateX(-50%)' }) }}>{r.texto}</span>)}
              </div>
            </div>
            <input type="range" className="dias-do-grafico" min={1} max={c.ate} value={falado} aria-label="Ver as compras de cada dia" aria-valuetext={`${dito.titulo}: ${textoDoResumo(dito)}`}
              onChange={e => escolher(Number(e.target.value), 'teclado')} onFocus={() => escolher(falado, 'teclado')} onBlur={() => escolher(null)}
              onKeyDown={e => { if (e.key === 'Enter') abrir(falado); else if (/^(Arrow|Home|End|Page)/.test(e.key)) escolher(falado, 'teclado'); }}
              style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: altura, margin: 0, pointerEvents: 'none' }} />
            {doDia && <BalaoDoDia areaRef={ref} centro={(visto - 0.5) * passo} coluna={Math.max(passo, 8)} acima={Math.max(0, ...rotulos.map(r => r.y + 15 - altura))} resumo={doDia} dica={onVerDia && DICA_DO_BALAO[como]} />}
          </div>
        </div>
      </div>
      {acima > 0 && <LegendaDoGrafico itens={[['Acima da cota', { background: T.acento }]]} />}
      {c.semCota && <p aria-hidden="true" style={{ marginTop: 12, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{c.semCota}</p>}
    </CartaoCom>
  );
}

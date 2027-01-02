// A tela da Casa: um mês inteiro, com o dia no alto, o acerto logo abaixo, a meta, as contas e os lançamentos.
// Uma ação só aparece quando quem abre a tela a entrega: nenhum botão fica sem efeito.
import React from 'react';
import {
  BotaoDeJanela, Card, EtiquetaDeEstado, FaixaDaFolha, getCat, Icone, LARGURA_DA_SETA, LINK_DE_CARTAO, NumeroGrande, NumeroQueAbre, PlanejadoAVista, porcentagensDosGrupos, SO_PARA_LEITOR, TituloNoPapel,
  semFoco, useLayout, VALOR_EM_COLUNA,
} from '../base.jsx';
import {
  arcoDaMeta, aVistaDe, cabecalhoDoMes, contasDoMes, linhaDaConta, linhasDoAcerto, nomeDoMes, nomesDaCasa, parceladasDoMes, peDoFechamento, planejadoDoMes, reais, textoDaResposta, textosDaMeta, textosDeHoje,
  todoMes, validadeDoConvite,
} from '../dados/regrasCasa.js';
import { T } from '../tokens.js';
import { conviteAberto } from './Convite.jsx';
import { estadoDoMes } from './estadoDoMes.js';
import {
  acharPessoa, arranjoDaCasa, avisosDaCasa, contaInteira, linhasDeHoje, maioresCategorias, maisNovosAntes, mesNaTela, quandoFoi, queFicaNoLugar, vemNoRetrato, visaoDoMesDaCasa, vizinhos,
} from './mesDaCasa.js';
import { CirculoDaPessoa, corDaPessoa, Par } from './Pessoas.jsx';
import { Guarda, Janela } from './guarda.jsx';

const minuscula = nome => nome.charAt(0).toLowerCase() + nome.slice(1);
const TITULO_DE_CARTAO = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.3, color: T.text };
const APOIO = { fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec };
const COR_DO_DIA = { 'Com folga': T.green, 'No plano': T.noPlano, Apertado: T.yellow, Passou: 'passou' };
const nomeNaTela = pessoa => (pessoa.eu ? 'Você' : pessoa.curto);
const adiados = new Set(); // "Agora não": vale enquanto o app estiver aberto

export function useConectado() {
  const [conectado, setConectado] = React.useState(() => navigator.onLine !== false);
  React.useEffect(() => {
    const ouvir = () => setConectado(navigator.onLine !== false);
    window.addEventListener('online', ouvir);
    window.addEventListener('offline', ouvir);
    return () => { window.removeEventListener('online', ouvir); window.removeEventListener('offline', ouvir); };
  }, []);
  return conectado;
}

// As listas de um mês antigo não vêm no retrato: são lidas quando a pessoa chega a ele.
function useListas(retrato, mes, lerMes) {
  const noRetrato = vemNoRetrato(retrato.meses, mes);
  const [lido, setLido] = React.useState({}); // { id, listas, falha }
  const [tentativa, setTentativa] = React.useState(0);
  React.useEffect(() => {
    if (noRetrato) return;
    let vale = true;
    setLido(antes => (antes.id === mes.id && antes.listas ? antes : { id: mes.id }));
    lerMes(mes.id).then(r => { if (vale) setLido(r.situacao ? { id: mes.id, falha: r.situacao } : { id: mes.id, listas: r }); });
    return () => { vale = false; };
  }, [mes.id, mes.versao, noRetrato, tentativa]);
  if (noRetrato) return { listas: retrato };
  return { listas: null, ...(lido.id === mes.id && lido), tentar: () => setTentativa(n => n + 1) };
}

// `retrato`: já com o que espera envio (`retratoComFila`). `mesId`: o escolhido, ou nulo para o de agora.
export function MesDaCasa({
  situacao, retrato, hoje, agora, pessoas, uid, direita, mesId, onMes, contaAberta, onConta, executar, descartar, lerMes, onAvisar, onAjustes, onConvidar,
  onLancar, onConferir, onContas, onAbrirConta, onAdicionar, onPreencher, onEscolherMes, onCorrigir, onEditar, onExcluir, onPlanejar,
}) {
  const { formato, largura, altura, baixo } = useLayout();
  const mes = mesNaTela(retrato.meses, mesId, hoje);
  const { listas, falha, tentar } = useListas(retrato, mes, lerMes);
  const online = useConectado();
  const conectado = online && !situacao.erro?.semRede;
  const [aberta, setAberta] = React.useState(false); // a lista inteira
  React.useEffect(() => setAberta(false), [mes.id]);
  const tituloRef = React.useRef(null);
  const [, redesenhar] = React.useReducer(n => n + 1, 0);

  const celular = formato === 'celular', largo = formato === 'largo';
  const { membros } = retrato;
  const sozinho = pessoas.length < 2;
  const nome = nomeDoMes(mes);
  const visao = visaoDoMesDaCasa({ mes, membros, eu: uid, hoje, listas, transferencias: retrato.transferencias, casa: retrato.casa });
  const { conta, acontece } = visao;
  const quem = id => acharPessoa(id, { pessoas, membros, eu: uid });
  const lancamentos = maisNovosAntes(visao.lancamentos);
  const contas = mes.estado === 'aberto' && (visao.ocorrencias.some(o => !o.dispensada) || (acontece && onContas)) ? contasDoMes({ ...visao, hoje }) : null;
  const mensais = contas && todoMes(contas), parceladas = contas && parceladasDoMes({ contas: retrato.contas, ocorrencias: retrato.ocorrencias, lancamentos: retrato.lancamentos, mes });
  const pedem = mensais ? mensais.linhas.filter(o => o.falta).length : 0; // as que pedem o valor estão sempre à vista
  const linhasDasContas = mensais ? Math.max(pedem, aVistaDe(mensais.linhas.length, celular ? 5 : CONTAS_A_VISTA)) : 0;
  const categorias = maioresCategorias(lancamentos, 4);
  const onde = lancamentos.length >= 4 && categorias.length > 1 ? categorias : []; // com menos, a lista já diz
  const avisos = avisosDaCasa({
    retrato, recusados: situacao.recusados, pendentes: situacao.pendentes.length, conectado, falhou: Boolean(situacao.erro), hoje, eu: uid, mesId: mes.id, adiados: [...adiados], rotuloDe: id => getCat(id).label,
  }).filter(a => acontece || !['terminou', 'fechou'].includes(a.tipo));

  // As alturas de verdade dos cartões que não crescem decidem as colunas. Poucas medidas por arranjo, para nunca entrar em laço
  const refs = { folha: React.useRef(null), meta: React.useRef(null), contas: React.useRef(null), avisos: React.useRef(null) };
  const [alturas, setAlturas] = React.useState({ folha: 400, linhas: 2, meta: 344, contas: 148, avisos: 0, arco: 0 });
  const assunto = [largura, altura, mes.id, mes.estado, avisos.length, linhasDasContas, parceladas?.lista.length, lancamentos.length, sozinho].join();
  const medidoRef = React.useRef({});
  React.useLayoutEffect(() => {
    if (celular) return;
    if (medidoRef.current.assunto !== assunto) medidoRef.current = { assunto, vezes: 0 };
    if (medidoRef.current.vezes >= 3) return;
    const de = ref => ref.current?.offsetHeight ?? 0;
    const linhasDe = ref => [...(ref.current?.querySelectorAll('[data-linha]') ?? [])];
    const semLinhas = ref => de(ref) - linhasDe(ref).reduce((s, l) => s + l.offsetHeight, 0);
    const larguraNaMeta = refs.meta.current.offsetWidth - 40, desenho = refs.meta.current.querySelector('svg[data-arco]');
    const arcoAMais = desenho ? Math.round(desenho.getBoundingClientRect().height - Math.min(ARCO_LARGURA, larguraNaMeta) * ARCO_ALTURA) : 0; // a medida do cartão é sem o que o arco cresceu
    const novas = { folha: semLinhas(refs.folha), linhas: 20 * linhasDe(refs.folha).length, meta: de(refs.meta) - arcoAMais, arco: Math.min(ARCO_MAIOR, Math.max(0, Math.floor((larguraNaMeta - ARCO_LARGURA) * ARCO_ALTURA))), contas: semLinhas(refs.contas), avisos: de(refs.avisos) };
    if (Object.keys(novas).every(id => Math.abs(novas[id] - alturas[id]) <= 8)) return;
    medidoRef.current.vezes++;
    setAlturas(novas);
  });
  const dosAvisos = avisos.length ? alturas.avisos + 24 : 0, chao = baixo ? 0 : altura - 76 - 36 - dosAvisos; // do título ao pé da janela
  const arranjo = celular ? null : arranjoDaCasa({
    alturas: { folha: alturas.folha, meta: alturas.meta, contas: contas ? alturas.contas || 148 : 0, listaVazia: 136 },
    linhas: { folha: alturas.linhas / 20, lista: lancamentos.length, contas: linhasDasContas, contasMin: Math.max(pedem, Math.min(linhasDasContas, CONTAS_A_VISTA - 1)), onde: onde.length },
    chao, avisos: dosAvisos, colunasMax: largo ? 3 : 2, arco: visao.mes.meta_centavos ? alturas.arco : 0, ondeOpcional: Boolean(parceladas?.lista.length),
  });
  const alturaDaLinha = arranjo?.alturaDaLinha ?? {};
  const compacto = largo && arranjo.colunas.length === 2; // pouco conteúdo: tudo junto, ao centro

  // Um lançamento da outra pessoa pode mudar um cartão de coluna, e o React o monta de novo: o foco que estava nele volta para o mesmo botão
  const telaRef = React.useRef(null);
  const focoRef = React.useRef(null); // { alvo, lugar, i }: num cartão ou num aviso, que some quando a outra pessoa o resolve
  const botoesDe = lugar => [...(telaRef.current?.querySelectorAll(`[data-cartao="${lugar}"] button, [data-aviso="${lugar}"] button`) ?? [])];
  const guardarFoco = e => { const { cartao, aviso } = e.target.closest('[data-cartao], [data-aviso]')?.dataset ?? {}, lugar = cartao ?? aviso; focoRef.current = lugar ? { alvo: e.target, lugar, i: botoesDe(lugar).indexOf(e.target) } : null; };
  React.useLayoutEffect(() => {
    const antes = focoRef.current;
    if (!antes || antes.alvo.isConnected || !semFoco()) return;
    focoRef.current = null;
    (botoesDe(antes.lugar)[antes.i] ?? tituloRef.current)?.focus({ preventScroll: true });
  });

  // Um aviso que chega, some ou muda de altura empurraria o que a pessoa está lendo: o cartão do alto da janela fica onde estava.
  // Com o começo da lista já acima da janela, a pessoa está lendo lançamentos: quem fica no lugar é a linha, e o novo entra acima dela.
  // `antes` é medido ao desenhar, com a tela ainda como era. No começo da página nada rola, e o aviso aparece
  const medirCartoes = () => {
    const rolagem = telaRef.current?.closest('main');
    if (!rolagem || rolagem.scrollTop <= 0) return null;
    const alto = rolagem.getBoundingClientRect().top;
    const medir = (seletor, id) => [...telaRef.current.querySelectorAll(seletor)].map(e => { const { top, bottom } = e.getBoundingClientRect(); return { id: id(e.dataset), topo: top - alto, fim: bottom - alto }; });
    return { rolagem, mes: mesDesenhadoRef.current, cartoes: medir('[data-cartao]', d => d.cartao), linhas: medir('[data-lancamento]', d => `linha:${d.lancamento}`) };
  };
  const mesDesenhadoRef = React.useRef(null);
  const antes = medirCartoes();
  // No fim da página não há para onde rolar: um espaço no pé guarda o lugar da linha, e sai assim que a pessoa sobe a tela
  const folgaRef = React.useRef(null);
  const abrirFolga = (rolagem, px) => {
    const folga = folgaRef.current, tinha = folga.offsetHeight;
    folga.style.height = `${tinha + Math.ceil(px)}px`;
    if (tinha) return;
    const conferir = () => {
      if (folga.isConnected && rolagem.scrollTop > rolagem.scrollHeight - rolagem.clientHeight - folga.offsetHeight) return;
      folga.style.height = 0;
      rolagem.removeEventListener('scroll', conferir);
    };
    rolagem.addEventListener('scroll', conferir, { passive: true });
  };
  React.useLayoutEffect(() => {
    mesDesenhadoRef.current = mes.id;
    if (antes?.mes !== mes.id) return;
    const depois = medirCartoes();
    const lido = depois && queFicaNoLugar(antes, [...depois.linhas, ...depois.cartoes].map(c => c.id));
    const agora = lido && [...depois.linhas, ...depois.cartoes].find(c => c.id === lido.id);
    if (!agora || Math.abs(agora.topo - lido.topo) <= 1) return;
    const ate = antes.rolagem.scrollTop + agora.topo - lido.topo, falta = ate - (antes.rolagem.scrollHeight - antes.rolagem.clientHeight);
    if (falta > 1) abrirFolga(antes.rolagem, falta);
    antes.rolagem.scrollTop = ate;
  });

  // "Ver os lançamentos", na conta: a janela fecha e a lista desta tela vem para a vista, com o foco no título dela
  const paraALista = React.useRef(false);
  React.useEffect(() => {
    if (contaAberta || !paraALista.current) return;
    paraALista.current = false;
    const lista = telaRef.current.querySelector('[data-cartao="lista"]');
    lista.scrollIntoView({ block: celular ? 'start' : 'nearest' });
    lista.querySelector('h2, h3')?.focus({ preventScroll: true });
  }, [contaAberta]);

  const convite = sozinho ? conviteAberto(retrato, agora) : null;
  const cartoes = {
    folha: (
      <FolhaDoMes refDaFolha={refs.folha} altura={celular ? undefined : alturaDaLinha.folha ?? 40} visao={visao} nome={nome} hoje={hoje} quem={quem} pessoas={pessoas} membros={membros} uid={uid} convite={convite} conectado={conectado}
        vizinhos={vizinhos(retrato.meses, mes.id)} onMes={onMes} onEscolherMes={onEscolherMes} onAjustes={onAjustes} onConvidar={onConvidar} onConferir={onConferir}
        onConta={() => onConta(true)} onLancar={onLancar} />
    ),
    meta: <CartaoDaMeta refDoCartao={refs.meta} cresce={arranjo?.arco} visao={visao} nome={nome} sozinho={sozinho} quem={quem} onAjustes={onAjustes}
      planejadas={planejadoDoMes({ lancamentos: visao.lancamentos, mes, casa: retrato.casa, conhece: id => getCat(id).id === id }).map(c => ({ ...c, gasto: c.gasto / 100, planejado: c.planejado / 100 }))} emLinha={!celular} onPlanejar={onPlanejar} />,
    contas: contas && (
      <div ref={refs.contas} style={{ display: 'flex', flexDirection: 'column', gap: celular ? 16 : 24 }}>
        <CartaoTodoMes {...mensais} {...{ nome, hoje, quem, conectado, onPreencher, onAbrirConta }} altura={alturaDaLinha.contas} aVista={arranjo ? arranjo.contas : linhasDasContas} onContas={onContas && (() => onContas(mes.id))} onAdicionar={acontece ? onAdicionar : undefined} />
        <CartaoDasParceladas {...parceladas} {...{ nome, quem, onAbrirConta }} aVista={aVistaDe(parceladas.lista.length, PARCELADAS_A_VISTA)} onContas={onContas && (() => onContas(mes.id))} onAdicionar={acontece ? onAdicionar : undefined} />
      </div>
    ),
    onde: onde.length > 0 && arranjo?.onde !== 0 && <CartaoPorCategoria categorias={arranjo && arranjo.onde < onde.length ? maioresCategorias(lancamentos, arranjo.onde) : onde} altura={alturaDaLinha.onde} />,
    lista: (
      <CartaoDosLancamentos lancamentos={lancamentos} quantos={celular ? 5 : arranjo.ultimos} aberta={aberta} onAbrir={() => setAberta(true)} altura={alturaDaLinha.lista} hoje={hoje} quem={quem}
        carregando={!listas && !falha} falha={falha} onTentar={tentar} acontece={acontece} {...(mes.estado === 'aberto' && { onEditar, onExcluir })} />
    ),
  };
  const coluna = (ids, i) => (
    <div key={i} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: celular ? 16 : 24 }}>{ids.map(id => cartoes[id] && <div key={id} data-cartao={id} style={{ minWidth: 0, scrollMarginTop: 16 }}>{cartoes[id]}</div>)}</div>
  );
  // Depois de resolver um aviso, ele some com o foco dentro: o foco vai para o título, sem rolar
  const voltarFoco = () => tituloRef.current?.focus({ preventScroll: true });
  return (
    <div ref={telaRef} onFocus={guardarFoco} className="screen-enter" style={{ padding: celular ? '0 16px 24px' : '0 36px 36px', maxWidth: 1840, margin: '0 auto', fontFamily: T.font }}>
      <TituloNoPapel titulo="Casa" tituloRef={tituloRef} direita={celular ? direita : (
        <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fTexto, fontWeight: 700, color: T.secNoFundo }}>
          <Par pessoas={pessoas} tamanho={32} />{sozinho ? 'Só você, por enquanto' : [...pessoas].sort((a, b) => b.eu - a.eu).map(nomeNaTela).join(' e ')}
        </span>
      )} />
      {avisos.length > 0 && (
        <ul ref={refs.avisos} aria-label="Avisos da Casa" style={{ display: 'flex', flexDirection: 'column', gap: 12, margin: `0 auto ${celular ? 16 : 24}px`, maxWidth: compacto ? 1040 : 'none' }}>
          {avisos.map(aviso => (
            <AvisoDaCasa key={`${aviso.tipo}:${aviso.id}`} aviso={aviso} celular={celular} quem={quem} retrato={retrato} hoje={hoje} uid={uid} executar={executar} descartar={descartar}
              onAvisar={onAvisar} onFim={voltarFoco} onVer={() => { onMes(aviso.id); voltarFoco(); }} onAdiar={() => { adiados.add(`${aviso.mes.id}:${aviso.mes.versao}`); redesenhar(); voltarFoco(); }} onConferir={onConferir} onCorrigir={onCorrigir} />
          ))}
        </ul>
      )}
      {celular ? coluna(['folha', 'contas', 'meta', 'lista']) : (
        <div style={{
          display: 'grid', gap: 24, alignItems: 'start', maxWidth: compacto ? 1040 : 'none',
          margin: `${compacto && !avisos.length ? Math.max(0, Math.round(Math.min((altura - 640) / 4, (chao - arranjo.alvo) / 2))) : 0}px auto 0`,
          gridTemplateColumns: !largo ? 'repeat(2, minmax(0, 1fr))' : compacto ? '400px minmax(0, 1fr)' : 'clamp(340px, 32%, 400px) minmax(0, 1fr) minmax(0, 1fr)',
        }}>{arranjo.colunas.map(coluna)}</div>
      )}
      <div ref={folgaRef} aria-hidden="true" />
      {contaAberta && <JanelaDaConta conta={conta} mes={mes} hoje={hoje} sozinho={sozinho} onFechar={() => onConta(false)}
        acoes={{ meta: onAjustes, contas: onContas && (() => { onConta(false); onContas(mes.id); }), compras: () => { paraALista.current = true; onConta(false); } }} />}
    </div>
  );
}

// ─── A folha do mês ─────────────────────────────────────────────────────────
export function EtiquetaDoMes({ mes, hoje, sozinho }) {
  const { rotulo, icone, cores } = estadoDoMes(mes, hoje, sozinho);
  return (
    <span style={{ minHeight: 28, flexShrink: 0, padding: '0 12px 0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: T.rPilula, border: `1px solid ${cores.borda}`, background: cores.fundo, color: cores.texto, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.3 }}>
      <Icone nome={icone} tamanho={16} />{rotulo}
    </span>
  );
}

// No fim dos meses a seta continua no lugar e com o foco, sem ação.
function SetaDoMes({ icone, rotulo, mes, onMes }) {
  return (
    <button type="button" aria-label={mes ? `${rotulo}: ${minuscula(nomeDoMes(mes))}` : `${rotulo}: não há`} aria-disabled={!mes} onClick={() => { if (mes) onMes(mes.id); }} style={{
      width: T.toque, height: T.toque, flexShrink: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', borderRadius: T.rP,
      background: 'none', color: '#FFFFFF', cursor: mes ? 'pointer' : 'default', outlineOffset: -4,
    }}>{mes && <Icone nome={icone} />}</button>
  );
}

function CabecalhoDoMes({ mes, nome, hoje, sozinho, vizinhos: { anterior, proximo }, onMes, onEscolherMes }) {
  const texto = { fontSize: T.fTitulo, fontWeight: 700, lineHeight: 1.3 };
  return (
    <div style={{ minHeight: 60, padding: `8px 20px 8px ${anterior || proximo ? 8 : 16}px`, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 8px', boxShadow: T.linhaNaCor }}>
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
        {(anterior || proximo) && <SetaDoMes icone="esq" rotulo="Mês anterior" mes={anterior} onMes={onMes} />}
        <h2 aria-live="polite" style={texto}>
          {onEscolherMes ? (
            <button type="button" onClick={onEscolherMes} aria-haspopup="dialog" style={{ ...texto, minHeight: T.toque, padding: '0 4px', display: 'flex', alignItems: 'center', gap: 4, border: 'none', borderRadius: T.rP, background: 'none', color: 'inherit', cursor: 'pointer', fontFamily: T.font }}>
              {nome}<Icone nome="baixo" tamanho={20} />
            </button>
          ) : <span style={{ padding: '0 4px' }}>{nome}</span>}
        </h2>
        {(anterior || proximo) && <SetaDoMes icone="dir" rotulo="Mês seguinte" mes={proximo} onMes={onMes} />}
      </div>
      <div style={{ marginLeft: anterior || proximo ? 12 : 4 }}><EtiquetaDoMes mes={mes} hoje={hoje} sozinho={sozinho} /></div>
    </div>
  );
}

const depoisDoValor = { overflowWrap: 'anywhere', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.text };

// Quem passa, a seta e quem recebe. É desenho: a frase ao lado diz o mesmo.
function Passagem({ visao, quem, tamanho = 36, naCor = false }) {
  if (!visao.quem) return null;
  const { pessoa_1: um, pessoa_2: dois } = visao.mes;
  const [de, para] = visao.quem === 1 ? [um, dois] : [dois, um];
  return (
    <span aria-hidden="true" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
      <CirculoDaPessoa pessoa={quem(de)} tamanho={tamanho} naCor={naCor} /><Icone nome="seta" tamanho={20} /><CirculoDaPessoa pessoa={quem(para)} tamanho={tamanho} naCor={naCor} />
    </span>
  );
}

// `altura`: a linha cresce com a coluna.
const Linha = ({ rotulo, children, forte = false, cor = T.text, borda = true, altura }) => (
  <div data-linha={altura ? '' : undefined} style={{ minHeight: altura ?? 40, padding: '8px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', borderTop: borda ? T.border : 'none', fontSize: T.fTexto, lineHeight: 1.4, fontWeight: forte ? 800 : 500, color: cor }}>
    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{rotulo}</span><span style={{ ...VALOR_EM_COLUNA, fontWeight: forte ? 800 : T.pesoValor, marginLeft: 'auto' }}>{children}</span>
  </div>
);

function FolhaDoMes({ refDaFolha, altura, visao, nome, hoje, quem, pessoas, membros, uid, convite, conectado, vizinhos: ao_lado, onMes, onEscolherMes, onAjustes, onConvidar, onConferir, onConta, onLancar }) {
  const { formato, largura } = useLayout();
  const { mes, conta, frase, acontece } = visao;
  const celular = formato === 'celular', sozinho = pessoas.length < 2;
  const larguraDoNumero = celular ? largura - 72 : 300;
  const cabecalho = <CabecalhoDoMes mes={mes} nome={nome} hoje={hoje} sozinho={pessoas.length < 2} vizinhos={ao_lado} onMes={onMes} onEscolherMes={onEscolherMes} />;
  const folha = (corDoAlto, alto, corpo) => (
    <div ref={refDaFolha} style={{ flexShrink: 0 }}>
      <Card style={{ boxShadow: T.sombraFolha }}>
        <div style={{ background: corDoAlto, color: '#FFFFFF' }}>{cabecalho}<div style={{ padding: '16px 20px 20px' }}>{alto}</div></div>
        {corpo && <div style={{ padding: '0 20px 16px' }}>{corpo}</div>}
      </Card>
    </div>
  );
  if (mes.estado !== 'aberto' || !acontece) return folha(T.gradFolha, ...folhaDoAcerto());

  const textos = textosDeHoje({ conta, mes, hoje, sozinho });
  const passou = conta.hojeDa < 0, ultimo = hoje === mes.fim;
  const linhas = linhasDeHoje(conta, textos.margem !== null);
  return folha(passou ? T.gradFalta : T.gradFolha, <>
    <div style={{ minHeight: 28, marginBottom: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 12px', fontSize: T.fTexto, lineHeight: 1.4 }}>
      <span>{textos.rotulo}</span>{textos.etiqueta && <EtiquetaDeEstado cor={COR_DO_DIA[textos.etiqueta]} naCor>{textos.etiqueta}</EtiquetaDeEstado>}
    </div>
    <NumeroQueAbre onAbrir={linhas.length > 0 ? onConta : null}>
      <NumeroGrande valor={textos.valor / 100} maximo={T.nDia} largura={celular && linhas.length > 0 ? larguraDoNumero - LARGURA_DA_SETA : larguraDoNumero} cor="#FFFFFF" />
    </NumeroQueAbre>
    <p style={{ marginTop: 20, fontSize: T.fTexto, lineHeight: 1.4 }}><strong style={{ fontWeight: 800 }}>{textos.dia}.</strong> {textos.frase}</p>
    {textos.acao && <div style={{ marginTop: 12 }}><BotaoDeJanela secundario onClick={onAjustes}>{textos.acao}</BotaoDeJanela></div>}
  </>, <>
    {textos.margem !== null && <FaixaDaFolha><strong>{reais(textos.margem)}</strong> vieram dos dias anteriores</FaixaDaFolha>}
    {sozinho ? (
      <div style={{ paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Par pessoas={pessoas} tamanho={44} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={TITULO_DE_CARTAO}>{convite ? 'Esperando a outra pessoa' : 'Chame a outra pessoa'}</h3>
            <p style={APOIO}>{convite ? validadeDoConvite(convite.vence_em) : 'O acerto entre vocês aparece aqui.'}</p>
          </div>
        </div>
        <BotaoDeJanela secundario onClick={onConvidar}>{convite ? 'Enviar o link de novo' : 'Convidar'}</BotaoDeJanela>
      </div>
    ) : frase && (
      <div style={{ paddingTop: 16 }}>
        <div style={{ fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>{frase.antes}</div>
        {frase.valor !== null && (
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 12px', color: T.text }}>
            <div style={{ flex: '1 1 128px', minWidth: 0 }}>
              <NumeroGrande valor={frase.valor / 100} maximo={T.nTotal} largura={larguraDoNumero - 120} cor={T.text} />
              {frase.depois && <div style={{ ...depoisDoValor, marginTop: 4 }}>{frase.depois}</div>}
            </div>
            <Passagem visao={visao} quem={quem} />
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
          {frase.valor === null && frase.depois && <span style={{ ...depoisDoValor, minWidth: 0 }}>{frase.depois}</span>}
          {onConferir && !ultimo && <button type="button" onClick={() => onConferir(mes.id)} style={{ ...LINK_DE_CARTAO, margin: '0 0 0 auto' }}>Ver a conta</button>}
        </div>
        {onConferir && ultimo && <div style={{ marginTop: 8 }}><BotaoDeJanela fundo={T.marcaClara} cor={T.marcaTexto} onClick={() => onConferir(mes.id)}>Conferir {minuscula(nome)}</BotaoDeJanela></div>}
      </div>
    )}
    {linhas.length > 0 && (celular ? (
      <div style={{ marginTop: 12, marginBottom: -12, borderTop: T.border }}><button type="button" onClick={onConta} style={{ ...LINK_DE_CARTAO, margin: 0, textAlign: 'left' }}>Como chegamos aqui?</button></div>
    ) : (
      <div style={{ marginTop: 12 }}>
        <h3 style={SO_PARA_LEITOR}>Como chegamos aqui</h3>
        {linhas.map(l => <Linha key={l.id} altura={altura} rotulo={l.rotulo}>{reais(l.valor)}</Linha>)}
      </div>
    ))}
    {!celular && onLancar && <div style={{ marginTop: 8 }}><BotaoDeJanela principal onClick={onLancar}>Lançar gasto da casa</BotaoDeJanela></div>}
  </>);

  // Mês fechado, ou que já terminou: o acerto ocupa o alto. Sem duas pessoas, o total.
  function folhaDoAcerto() {
    const { linha } = cabecalhoDoMes({ mes, hoje, membros, eu: uid });
    const semOutra = !frase || !visao.outra;
    const cores = estadoDoMes(mes, hoje).cores;
    const outro = visao.outra ? nomeNaTela(quem(visao.outra)) : undefined;
    const doAcerto = !semOutra && mes.estado !== 'aberto' ? linhasDoAcerto({ acerto: visao.acerto, eu: visao.lado, outro, semAcerto: visao.semAcerto }) : [];
    return [<>
      <div style={{ marginBottom: 16, fontSize: T.fTexto, lineHeight: 1.4 }}>{semOutra ? `Total de ${minuscula(nome)}` : frase.valor === null ? linha : frase.antes}</div>
      {semOutra || frase.valor !== null
        ? <NumeroGrande valor={(semOutra ? conta.total : frase.valor) / 100} maximo={T.nDia} largura={larguraDoNumero} cor="#FFFFFF" />
        : <div style={{ fontSize: T.fTela, fontWeight: 800, lineHeight: 1.25, textWrap: 'balance' }}>{frase.antes}</div>}
      {!semOutra && frase.valor !== null && (
        <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
          <Passagem visao={visao} quem={quem} naCor /><span style={{ minWidth: 0, overflowWrap: 'anywhere', fontSize: T.fTitulo, fontWeight: 700, lineHeight: 1.3 }}>{frase.depois}</span>
        </div>
      )}
      <p style={{ marginTop: 16, fontSize: T.fPeq, lineHeight: 1.4 }}>{semOutra || frase.valor !== null ? linha : frase.depois}</p>
    </>, !semOutra && <>
      <div style={{ paddingTop: 8 }}>
        {[mes.pessoa_1, mes.pessoa_2].map((id, i) => <Linha key={id} altura={altura} borda={i > 0} rotulo={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><CirculoDaPessoa pessoa={quem(id)} tamanho={28} />{nomeNaTela(quem(id))} pagou</span>}>{reais(i ? conta.pago2 : conta.pago1)}</Linha>)}
        <Linha forte altura={altura} rotulo="Total da casa">{reais(conta.total)}</Linha>
      </div>
      {doAcerto.length > 0 && (
        <div style={{ marginTop: 8, padding: '4px 16px', borderRadius: T.rM, background: cores.fundo }}>
          {doAcerto.map((l, i) => <Linha key={l.rotulo} borda={false} cor={cores.texto} forte={i === doAcerto.length - 1} rotulo={l.rotulo}>{reais(l.valor)}</Linha>)}
        </div>
      )}
      {mes.estado !== 'aberto' && !visao.semAcerto && <p style={{ ...APOIO, marginTop: 12 }}>{peDoFechamento({ mes, hoje, membros, eu: uid })}</p>}
      {onConferir && <div style={{ marginTop: 12 }}><BotaoDeJanela principal={mes.estado === 'aberto'} secundario={mes.estado !== 'aberto'} onClick={() => onConferir(mes.id)}>{mes.estado === 'aberto' ? (conectado ? `Conferir ${minuscula(nome)}` : `Ver a conta de ${minuscula(nome)}`) : 'Ver a conta'}</BotaoDeJanela></div>}
    </>];
  }
}

// "Como chegamos aqui": da meta até o número, em qualquer tamanho de tela. A linha com `acao` abre o que se pode mudar nela.
// Os ajustes abrem por cima: ao salvar a meta, a conta nova já está aqui.
function LinhaDaConta({ linha: { rotulo, valor, apoio, acao, forte }, borda, onAbrir }) {
  const abre = acao && onAbrir;
  const estilo = { width: '100%', minHeight: abre ? 64 : T.toque, padding: '8px 0', display: 'flex', alignItems: 'center', gap: 12, border: 'none', borderTop: borda ? T.border : 'none', background: 'none', color: T.text, fontFamily: T.font, fontSize: T.fTexto, lineHeight: 1.4, fontWeight: forte ? 800 : 500, textAlign: 'left' };
  const dentro = <>
    <span style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
      <span style={{ flex: '1 1 144px', minWidth: 0, overflowWrap: 'anywhere' }}>{rotulo}
        {abre && <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 700, color: T.marcaTexto }}>{acao}</span>}
        {apoio && <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>{apoio}</span>}
      </span>
      <span style={{ ...VALOR_EM_COLUNA, marginLeft: 'auto', fontWeight: forte ? 800 : T.pesoValor }}>{reais(valor)}</span>
    </span>
    <span aria-hidden="true" style={{ width: 20, flexShrink: 0, display: 'flex', color: T.marcaTexto }}>{abre && <Icone nome="dir" tamanho={20} />}</span>
  </>;
  return abre ? <button type="button" onClick={onAbrir} style={{ ...estilo, cursor: 'pointer' }}>{dentro}</button> : <div style={estilo}>{dentro}</div>;
}
function JanelaDaConta({ conta, mes, hoje, sozinho, acoes, onFechar }) {
  const textos = textosDeHoje({ conta, mes, hoje, sozinho }), inteira = contaInteira({ conta, mes });
  if (!textos || !inteira) return null;
  const parte = (titulo, linhas) => (
    <section style={{ marginBottom: 20 }}>
      <h3 style={TITULO_DE_CARTAO}>{titulo}</h3>
      {linhas.map((l, i) => <LinhaDaConta key={l.id} linha={l} borda={i > 0} onAbrir={acoes[l.id]} />)}
    </section>
  );
  return (
    <Janela titulo="Como chegamos aqui" onFechar={onFechar}>
      {parte('Quanto dá por dia', inteira.porDia)}
      {parte(`Até hoje, ${minuscula(textos.dia)}`, inteira.hoje)}
      <div style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', borderRadius: T.rM, background: conta.hojeDa < 0 ? T.redLight : T.marcaClara, color: conta.hojeDa < 0 ? T.vinho : T.text, fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.4 }}>
        <span>{textos.rotulo}</span><span style={{ ...VALOR_EM_COLUNA, fontWeight: 800, marginLeft: 'auto' }}>{reais(textos.valor)}</span>
      </div>
    </Janela>
  );
}

// ─── A meta ─────────────────────────────────────────────────────────────────
// O arco: o contorno é a meta inteira, e cada pessoa preenche o pedaço dela, na sua cor.
const ARCO = 'M 26 140 A 114 114 0 0 1 254 140';
const ARCO_LARGURA = 360, ARCO_ALTURA = 142 / 280, ARCO_MAIOR = 72;
function Arco({ partes }) {
  return (
    <svg data-arco viewBox="0 0 280 142" aria-hidden="true" style={{ display: 'block', width: '100%' }}>
      <path d="M 14 140 A 126 126 0 0 1 266 140 L 242 140 A 102 102 0 0 0 38 140 Z" fill="none" stroke={T.marcaMedia} strokeWidth="1.5" />
      {partes.filter(p => p.ate > p.de).map(p => <path key={p.pessoa} d={ARCO} pathLength="1" fill="none" stroke={corDaPessoa(p.pessoa).fundo} strokeWidth="24" strokeDasharray={`${p.ate - p.de} 2`} strokeDashoffset={-p.de} />)}
    </svg>
  );
}

function CartaoDaMeta({ refDoCartao, cresce = 0, visao, nome, sozinho, quem, onAjustes, planejadas = [], emLinha = false, onPlanejar }) {
  const { mes, conta, acontece } = visao;
  const meta = mes.meta_centavos;
  const textos = textosDaMeta({ total: conta.total, meta, sozinho });
  const comPartes = conta.pago1 !== null && mes.pessoa_1 && mes.pessoa_2;
  return (
    <div ref={refDoCartao} style={{ flexShrink: 0 }}>
      <Card style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
          <h2 style={TITULO_DE_CARTAO}>{acontece ? `${nome} até agora` : `A meta de ${minuscula(nome)}`}</h2>
          {textos && acontece && <button type="button" onClick={onAjustes} style={LINK_DE_CARTAO}>Mudar a meta</button>}
        </div>
        <div style={{ position: 'relative', containerType: 'inline-size', width: '100%', maxWidth: ARCO_LARGURA + Math.round(cresce / ARCO_ALTURA), margin: `${textos ? 20 : 12}px auto ${textos ? 12 : 0}px` }}>
          {textos && <Arco partes={arcoDaMeta({ pago1: conta.pago1 ?? conta.total, pago2: conta.pago2 ?? 0, meta })} />}
          <div className={textos ? 'no-grafico' : undefined} style={{ marginTop: textos ? 'max(-72px, calc(24px - 30%))' : 0, textAlign: 'center', position: 'relative' }}>
            <div style={{ fontFamily: T.fonteNumero, fontSize: textos ? `min(${T.nCabecalho}px, ${reais(conta.total).length > 11 ? 9 : 10.5}cqw)` : T.nCabecalho, fontWeight: 800, lineHeight: 1.1, color: T.text }}>{reais(conta.total)}</div>
            <div style={APOIO}>{textos ? textos.linha : 'sem meta definida'}</div>
          </div>
          {textos && <span style={SO_PARA_LEITOR}>{textos.resumo}</span>}
        </div>
        {comPartes && conta.total > 0 && (
          <div style={{ marginTop: 20, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
            {[mes.pessoa_1, mes.pessoa_2].map((id, i) => {
              const pessoa = quem(id);
              return (
                <div key={id} style={{ flex: '0 1 auto', minWidth: 0, maxWidth: '100%', display: 'flex', flexDirection: i ? 'row-reverse' : 'row', alignItems: 'center', gap: 12, textAlign: i ? 'right' : 'left', marginLeft: i ? 'auto' : 0 }}>
                  <CirculoDaPessoa pessoa={pessoa} tamanho={44} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ ...APOIO, overflowWrap: 'anywhere' }}>{nomeNaTela(pessoa)} pagou</div>
                    <div style={{ fontSize: T.fTitulo, fontWeight: 700, lineHeight: 1.3, color: T.text }}>{reais(i ? conta.pago2 : conta.pago1)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {textos?.aviso && (
          <div style={{ marginTop: 16, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, borderRadius: T.rM, background: T.redLight, color: T.vinho }}>
            <Icone nome="alerta" />
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: T.fTexto, fontWeight: 800, lineHeight: 1.4 }}>{textos.aviso.titulo}</strong>
              {textos.aviso.texto && <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: 1.4, color: T.text }}>{textos.aviso.texto}</span>}
            </div>
          </div>
        )}
        {/* O mesmo bloco do "Hoje", no mesmo lugar: o pé do resumo. Só no mês que está acontecendo, que é o que se planeja */}
        {onPlanejar && acontece && <PlanejadoAVista categorias={planejadas} exemplo="mercado ou luz" rotulo="Planejar a Casa" emLinha={emLinha} onPlanejar={onPlanejar} style={{ marginTop: 16, paddingTop: 12, borderTop: T.border }} />}
      </Card>
    </div>
  );
}

// ─── As listas ──────────────────────────────────────────────────────────────
const CONTAS_A_VISTA = 4, PARCELADAS_A_VISTA = 3;
const LINHA_DE_LISTA = { display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', listStyle: 'none' };
const Emoji = ({ id }) => <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, fontSize: T.fTela, lineHeight: 1, textAlign: 'center' }}>{id ? getCat(id).emoji : '…'}</span>;
const BOTAO_DE_LINHA = {
  width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.textSec,
};
const NOME_NA_LISTA = { display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.3, color: T.text, overflowWrap: 'anywhere' };
const ABAIXO_DO_NOME = { marginTop: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec };

function Titulo({ children, acao, onAcao }) {
  return (
    <div style={{ minHeight: 28, marginBottom: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
      <h2 tabIndex={-1} style={{ ...TITULO_DE_CARTAO, outline: 'none' }}>{children}</h2>{onAcao && <button type="button" onClick={onAcao} style={LINK_DE_CARTAO}>{acao}</button>}
    </div>
  );
}

// O alto de um cartão de contas: o nome e quanto soma no mês. No pé, adicionar, e a lista inteira quando há o que ver nela.
function AltoDasContas({ children, total, nome }) {
  return (
    <div style={{ minHeight: 28, marginBottom: 4, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px' }}>
      <h2 style={TITULO_DE_CARTAO}>{children}</h2>{total > 0 && <span style={{ ...VALOR_EM_COLUNA, fontSize: T.fTexto, color: T.textSec }}>{reais(total)} em {minuscula(nome)}</span>}
    </div>
  );
}
function PeDasContas({ texto, onAdicionar, todas, onContas }) {
  const botao = { ...LINK_DE_CARTAO, margin: 0, display: 'flex', alignItems: 'center', gap: 8 };
  return (onAdicionar || todas) && (
    <div style={{ borderTop: T.border, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
      {onAdicionar && <button type="button" onClick={onAdicionar} style={botao}><Icone nome="mais" tamanho={20} />{texto}</button>}
      {todas && <button type="button" onClick={onContas} style={{ ...botao, marginLeft: 'auto' }}>{todas}</button>}
    </div>
  );
}
const JaEntrou = () => <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: T.fPeq, lineHeight: 1.4, color: T.greenText }}><Icone nome="ok" tamanho={16} />já entrou</span>;
const DeQuem = ({ pessoa, children }) => <span style={{ ...ABAIXO_DO_NOME, flexWrap: 'nowrap', alignItems: 'flex-start' }}><CirculoDaPessoa pessoa={pessoa} tamanho={20} /><span style={{ minWidth: 0 }}>{children}</span></span>;
const LINHA_QUE_ABRE = { flex: '1 1 0', minWidth: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', color: T.text, fontFamily: T.font, textAlign: 'left' };
// A linha inteira abre a conta, para corrigir ou encerrar. Sem quem a abra, é só texto.
function LinhaQueAbre({ onClick, style, children }) {
  return onClick ? <button type="button" onClick={onClick} style={{ ...LINHA_QUE_ABRE, cursor: 'pointer', ...style }}>{children}</button> : <div style={{ ...LINHA_QUE_ABRE, ...style }}>{children}</div>;
}
const valorAoLado = (valor, abaixo) => (
  <span style={{ flexShrink: 0, marginLeft: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
    <span style={{ ...VALOR_EM_COLUNA, fontSize: T.fTexto, fontWeight: T.pesoValor, lineHeight: 1.3, color: T.text }}>{reais(valor)}</span>{abaixo}
  </span>
);

function CartaoTodoMes({ linhas, total, nome, hoje, quem, conectado, altura = 64, aVista, onContas, onAdicionar, onPreencher, onAbrirConta }) {
  return (
    <Card style={{ padding: `20px 20px ${onAdicionar || linhas.length ? 8 : 20}px` }}>
      <AltoDasContas total={total} nome={nome}>Todo mês</AltoDasContas>
      {linhas.length ? (
        <ul>
          {linhas.slice(0, aVista).map((o, i) => {
            const paga = quem(o.lancamento?.pago_por ?? o.quem_paga), nomeDela = o.descricao || getCat(o.categoria).label;
            const preencher = o.falta && onPreencher;
            return (
              <li key={o.id} data-linha="" style={{ ...LINHA_DE_LISTA, flexWrap: 'wrap', gap: '4px 12px', minHeight: altura, borderTop: i ? T.border : 'none' }}>
                <LinhaQueAbre onClick={onAbrirConta && (() => onAbrirConta(o.id))} style={{ flex: '1 1 160px', minHeight: T.toque, display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Emoji id={o.categoria} />
                  <span style={{ flex: '1 1 0', minWidth: 0 }}>
                    <span style={NOME_NA_LISTA}>{nomeDela}</span>
                    <DeQuem pessoa={paga}>{nomeNaTela(paga)}, {minuscula(linhaDaConta({ ...o, variavel: Boolean(preencher) }, { hoje }))}</DeQuem>
                  </span>
                  {!preencher && valorAoLado(o.lancamento?.valor_centavos ?? o.previsto_centavos, o.lancamento ? <JaEntrou /> : o.variavel && <span style={APOIO}>previsto</span>)}
                </LinhaQueAbre>
                {preencher && (
                  <button type="button" aria-label={`Preencher: ${nomeDela}`} aria-disabled={!conectado} onClick={() => { if (conectado) onPreencher(o.id); }} style={{
                    minHeight: T.toque, flexShrink: 0, marginLeft: 'auto', padding: '0 16px', border: 'none', borderRadius: T.rP, background: conectado ? T.marcaClara : T.bgAlt, color: conectado ? T.marcaTexto : T.textSec,
                    fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, cursor: conectado ? 'pointer' : 'not-allowed',
                  }}>Preencher</button>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p style={{ ...APOIO, paddingBottom: onAdicionar ? 12 : 0 }}>Aluguel, luz, internet: o que se repete entra sozinho, todo mês.</p>}
      <PeDasContas texto="Adicionar conta" onAdicionar={onAdicionar && (() => onAdicionar('mes'))} onContas={onContas} todas={onContas && linhas.length > 0 && (linhas.length > aVista ? `Ver todas as ${linhas.length}` : 'Ver todas')} />
    </Card>
  );
}

// Uma parte por parcela: as que já foram, a deste mês e as que faltam, vazadas. Com muitas, uma barra só. O texto embaixo diz o mesmo.
const PARTES_NA_BARRA = 18;
function BarraDasParcelas({ feitas, parcela, parcelas }) {
  const vazada = { boxShadow: T.contornoDaBarra };
  if (parcelas > PARTES_NA_BARRA) return (
    <span aria-hidden="true" style={{ display: 'flex', height: 8, borderRadius: T.rQuadro, overflow: 'hidden', ...vazada }}>
      <span style={{ width: `${feitas / parcelas * 100}%`, background: T.marcaMedia }} />{parcela && <span style={{ width: `${100 / parcelas}%`, minWidth: 4, background: T.marcaTexto }} />}
    </span>
  );
  return (
    <span aria-hidden="true" style={{ display: 'flex', gap: 4 }}>
      {Array.from({ length: parcelas }, (_, i) => <span key={i} style={{ flex: '1 1 0', height: 8, borderRadius: T.rQuadro, ...(i < feitas ? { background: T.marcaMedia } : i + 1 === parcela ? { background: T.marcaTexto } : vazada) }} />)}
    </span>
  );
}

function CartaoDasParceladas({ lista, total, nome, quem, aVista, onContas, onAdicionar, onAbrirConta }) {
  const mais = lista.length - aVista;
  return (
    <Card style={{ padding: `20px 20px ${onAdicionar || mais > 0 ? 8 : 20}px` }}>
      <AltoDasContas total={total} nome={nome}>Parceladas</AltoDasContas>
      {lista.length ? (
        <ul>
          {lista.slice(0, aVista).map((p, i) => (
            <li key={p.conta} style={{ display: 'flex', padding: '12px 0', listStyle: 'none', borderTop: i ? T.border : 'none' }}>
              <LinhaQueAbre onClick={onAbrirConta && (() => onAbrirConta(p.id))}>
                <span style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Emoji id={p.categoria} />
                  <span style={{ flex: '1 1 0', minWidth: 0 }}><span style={NOME_NA_LISTA}>{p.nome || getCat(p.categoria).label}</span><DeQuem pessoa={quem(p.quem)}>{p.quando}</DeQuem></span>
                  {valorAoLado(p.valor, <span style={APOIO}>por mês</span>)}
                </span>
                <BarraDasParcelas {...p} />
                <span style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>
                  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px' }}><strong style={{ fontWeight: 700, color: T.text }}>{p.texto}</strong>{p.entrou && <JaEntrou />}</span>
                  <span>{p.falta > 0 ? <>Falta pagar <strong style={{ ...VALOR_EM_COLUNA, fontWeight: 700, color: T.text }}>{reais(p.falta)}</strong></> : 'Não falta nada'}</span>
                </span>
              </LinhaQueAbre>
            </li>
          ))}
        </ul>
      ) : <p style={{ ...APOIO, paddingBottom: onAdicionar ? 12 : 0 }}>Comprou em várias vezes? Cada parcela entra sozinha no mês dela.</p>}
      <PeDasContas texto="Adicionar parcelada" onAdicionar={onAdicionar && (() => onAdicionar('parcelada'))} onContas={onContas} todas={onContas && mais > 0 && `Ver todas as ${lista.length}`} />
    </Card>
  );
}

function CartaoPorCategoria({ categorias, altura = 44 }) {
  const partes = porcentagensDosGrupos(categorias.map(c => c.valor / 100));
  const maior = Math.max(...categorias.map(c => c.valor)), total = categorias.reduce((s, c) => s + c.valor, 0);
  return (
    <Card style={{ padding: '20px 20px 16px' }}>
      <Titulo>Para onde foi</Titulo>
      <ul>
        {categorias.map((c, i) => (
          <li key={c.id ?? 'resto'} style={{ minHeight: altura, listStyle: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 8px', fontSize: T.fTexto, lineHeight: 1.3, color: T.text }}>
              <span style={{ flex: '1 1 auto', fontWeight: 600 }}>{c.id ? getCat(c.id).label : 'Outras categorias'}</span>
              <span style={VALOR_EM_COLUNA}>{reais(c.valor)}</span><span style={{ ...VALOR_EM_COLUNA, minWidth: 36, fontSize: T.fPeq, color: T.textSec }}>{partes[i]}</span>
            </div>
            <div aria-hidden="true" style={{ height: 8, width: `${Math.max(1, c.valor / Math.max(total, maior) * 100)}%`, borderRadius: T.rQuadro, background: T.marca }} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function CartaoDosLancamentos({ lancamentos, quantos, aberta, onAbrir, altura = 64, hoje, quem, carregando, falha, onTentar, acontece, onEditar, onExcluir }) {
  const { largura } = useLayout();
  const linhaInteira = largura < 1340; // sem lugar para os botões, a linha abre a edição, e excluir fica dentro dela
  const visiveis = aberta ? lancamentos : lancamentos.slice(0, quantos);
  const corpo = carregando ? <p role="status" style={APOIO}>Abrindo os lançamentos…</p>
    : falha ? <div><p role="status" style={{ ...APOIO, marginBottom: 12 }}>{falha === 'sem_rede' ? 'Os lançamentos deste mês precisam de internet para abrir.' : 'Não deu para abrir os lançamentos deste mês.'}</p><BotaoDeJanela secundario onClick={onTentar}>Tentar de novo</BotaoDeJanela></div>
    : !lancamentos.length ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '4px 0' }}>
        <span style={{ width: 44, height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: T.marcaClara, color: T.marcaTexto }}><Icone nome="casa" /></span>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.text }}>{acontece ? 'Nenhum gasto da casa ainda' : 'Nenhum gasto neste mês'}</strong>
          {acontece && <span style={APOIO}>O que for lançado na Casa aparece aqui, com o nome de quem pagou.</span>}
        </div>
      </div>
    ) : null;
  return (
    <Card style={{ padding: corpo ? 20 : '20px 20px 12px' }}>
      <Titulo>{acontece ? 'Últimos lançamentos' : 'Lançamentos'}</Titulo>
      {corpo ?? <ul>
        {visiveis.map((l, i) => {
          const pagou = quem(l.pago_por), nome = l.descricao || getCat(l.categoria).label;
          const conteudo = <>
            <Emoji id={l.categoria} />
            <span style={{ flex: '1 1 112px', minWidth: 0 }}>
              <span style={NOME_NA_LISTA}>{nome}</span>
              <span style={ABAIXO_DO_NOME}>
                <span style={{ minWidth: 0, display: 'flex', gap: 8 }}>
                  <CirculoDaPessoa pessoa={pagou} tamanho={20} />
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><strong style={{ fontWeight: 700, color: T.text }}>{nomeNaTela(pagou)}</strong>, {quandoFoi(l, hoje)}</span>
                </span>
                {l.aguardando && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: T.yellowText }}><Icone nome="relogio" tamanho={16} />Aguardando envio</span>}
              </span>
            </span>
            <span style={{ ...VALOR_EM_COLUNA, flexShrink: 0, marginLeft: 'auto', fontSize: T.fTexto, fontWeight: T.pesoValor, color: T.redText }}>{reais(-l.valor_centavos)}</span>
          </>;
          return (
            <li key={l.id} data-lancamento={l.id} tabIndex={-1} style={{ ...LINHA_DE_LISTA, flexWrap: 'wrap', minHeight: altura, borderTop: i ? T.border : 'none' }}>
              {linhaInteira && onEditar ? (
                <button type="button" aria-label={`Editar ${nome}, ${reais(l.valor_centavos)}, ${pagou.eu ? 'você pagou' : `pago por ${pagou.curto}`}, ${quandoFoi(l, hoje)}${l.aguardando ? ', aguardando envio' : ''}`} onClick={() => onEditar(l)} style={{
                  flex: 1, minWidth: 0, minHeight: T.toque, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: T.font, textAlign: 'left', color: T.text,
                  display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12,
                }}>{conteudo}</button>
              ) : conteudo}
              {!linhaInteira && onEditar && (
                <span style={{ flexShrink: 0, display: 'flex', marginRight: -12 }}>
                  <button type="button" aria-label={`Editar ${nome}`} onClick={() => onEditar(l)} style={BOTAO_DE_LINHA}><Icone nome="lapis" tamanho={18} /></button>
                  <button type="button" aria-label={`Excluir ${nome}`} onClick={() => onExcluir(l)} style={BOTAO_DE_LINHA}><Icone nome="lixo" tamanho={18} /></button>
                </span>
              )}
            </li>
          );
        })}
      </ul>}
      {!corpo && visiveis.length < lancamentos.length && <div style={{ borderTop: T.border }}><BotaoDeJanela onClick={onAbrir}>Mostrar os {lancamentos.length} lançamentos</BotaoDeJanela></div>}
    </Card>
  );
}

// ─── Avisos ─────────────────────────────────────────────────────────────────
const ICONES_DO_AVISO = { recusado: ['alerta', T.yellowText], resolver: ['alerta', T.yellowText], envio: ['relogio', T.marcaTexto], terminou: ['agenda', T.marcaTexto] };

export function AvisoDaCasa({ aviso, celular, quem, retrato, hoje, uid, executar, descartar, onAvisar, onFim, onVer, onAdiar, onConferir, onCorrigir }) {
  const [descartando, setDescartando] = React.useState(false); // a segunda pergunta: descartar não se desfaz
  const [ocupado, setOcupado] = React.useState(false);
  const [recado, setRecado] = React.useState(null);
  const vivoRef = React.useRef(true);
  React.useEffect(() => { vivoRef.current = true; return () => { vivoRef.current = false; }; }, []);
  const { tipo, mes } = aviso;
  const nome = mes && minuscula(nomeDoMes(mes));

  async function resolver(acao) {
    if (ocupado) return;
    if (tipo === 'recusado') { if (descartar(aviso.id)) { onAvisar('Gasto descartado.'); onFim(); } return; }
    setOcupado(true);
    setRecado(null);
    const r = await executar('casa_resolver_item', { p_id: aviso.id, p_acao: acao });
    const { tom, texto } = textoDaResposta('casa_resolver_item', r, { eu: uid, membros: retrato.membros, mes });
    if (tom !== 'erro' && !['sem_rede', 'erro'].includes(r.situacao)) { onAvisar(texto); if (vivoRef.current) onFim(); }
    if (!vivoRef.current) return;
    setOcupado(false);
    setDescartando(false);
    setRecado(texto);
  }

  const visao = ['terminou', 'fechou'].includes(tipo) && visaoDoMesDaCasa({ mes, membros: retrato.membros, eu: uid, hoje, listas: mes.estado === 'aberto' ? retrato : null, transferencias: retrato.transferencias });
  const botoes = tipo === 'recusado' || tipo === 'resolver'
    ? descartando
      ? [['Manter', () => setDescartando(false), { principal: true }], [ocupado ? 'Descartando…' : 'Descartar', () => resolver('descartar'), { secundario: true, cor: T.redText }]]
      : aviso.acoes.flatMap(acao => {
        if (acao === 'Descartar') return [[acao, () => setDescartando(true), { cor: T.redText }]];
        if (tipo === 'resolver') return [[ocupado ? 'Um momento…' : acao, () => resolver('reabrir_e_lancar'), { principal: true }]];
        return onCorrigir ? [[acao, () => onCorrigir(aviso.op, acao), { secundario: true }]] : []; // o formulário vem de quem abre a tela
      })
    : tipo === 'terminou' ? [onConferir ? [aviso.acao, () => onConferir(mes.id), { principal: true }] : [`Ver ${nome}`, onVer, { principal: true }]]
    : tipo === 'fechou' ? [['Agora não', onAdiar, {}], [aviso.acao, onVer, { principal: true }]]
    : [];

  const [icone, cor] = ICONES_DO_AVISO[tipo] ?? [];
  const valor = visao?.frase?.valor;
  return (
    <li data-aviso={`${tipo}:${aviso.id}`} style={{ listStyle: 'none' }}>
      <Card style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 24px' }}>
        <div style={{ flex: '1 1 260px', minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          {tipo === 'fechou' ? <CirculoDaPessoa pessoa={quem(mes.fechado_por)} tamanho={36} /> : <span style={{ flexShrink: 0, color: cor }}><Icone nome={icone} /></span>}
          <div style={{ minWidth: 0 }} role={tipo === 'envio' ? 'status' : undefined}>
            <strong style={{ display: 'block', fontSize: T.fTexto, fontWeight: 800, lineHeight: 1.4, color: T.text, overflowWrap: 'anywhere' }}>{descartando ? 'Descartar este gasto?' : aviso.titulo}</strong>
            <span style={{ ...APOIO, display: 'block', overflowWrap: 'anywhere' }}>{descartando ? 'Ele não entra na conta da Casa, e não dá para desfazer.' : aviso.texto ?? aviso.quando}</span>
          </div>
        </div>
        {valor != null && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', color: T.text }}>
            <Passagem visao={visao} quem={quem} />
            <span style={{ minWidth: 0, fontSize: T.fPeq, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{visao.frase.antes} {visao.frase.depois}<strong style={{ display: 'block', fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.3 }}>{reais(valor)}</strong></span>
          </div>
        )}
        {botoes.length > 0 && (
          <Guarda naPagina chave={descartando}><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto', width: celular ? '100%' : 'auto' }}>
            {botoes.map(([texto, acao, estilo], i) => <div key={i} style={{ flex: celular ? '1 1 120px' : 'none', display: 'flex' }}><BotaoDeJanela {...estilo} onClick={acao} aria-disabled={ocupado}>{texto}</BotaoDeJanela></div>)}
          </div></Guarda>
        )}
        {recado && <p role="status" style={{ flex: '1 1 100%', padding: '8px 12px', borderRadius: T.rP, background: T.yellowLight, color: T.yellowText, fontSize: T.fPeq, fontWeight: 600, lineHeight: 1.4 }}>{recado}</p>}
      </Card>
    </li>
  );
}

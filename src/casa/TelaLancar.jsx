// Lançar e editar um gasto, para quem tem uma Casa: uma pergunta a mais, "De quem é o gasto?". Sem a Casa, e nas entradas, o
// formulário é o TelaEntrada, em main.jsx. A ordem do que é gravado está em lancar.js.
import React from 'react';
import {
  BOTAO_CONTINUAR, BOTAO_DA_PERGUNTA, BOTAO_DESCARTAR, BotaoDeJanela, CampoDeValor, CATS_DA_CASA, dataEditadaISO, fmtDateKey, focoDoElemento, getCat, haptic, hojeDoApp,
  Icone, lerPreferencia, MoneyInput, NativeDatePicker, PRIMEIRAS_CATS, ROTULO_DE_CAMPO, ScreenHeader, SO_PARA_LEITOR, teclaDoValor, useLayout,
  useSegurarSaida, VALOR_EM_COLUNA,
} from '../base.jsx';
import { areaDoFormulario, areaSugerida, diaDeBrasilia, diaPorExtenso, metades, reais, textoDaArea, textoDasMetades, textoDaSugestao } from '../dados/regrasCasa.js';
import { T } from '../tokens.js';
import { TipoDoGasto } from './campos.jsx';
import { estadoDoMes } from './estadoDoMes.js';
import { categoriasAVista, NO_COMPUTADOR, OS_DOIS, paraUsarOMeu, porQueNaoMeu } from './lancar.js';
import { quandoFoi } from './mesDaCasa.js';
import { CirculoDaPessoa } from './Pessoas.jsx';
import { Guarda, Janela, PerguntaDeSaida } from './guarda.jsx';

const IDS = CATS_DA_CASA.map(c => c.id);
const ROTULO = { ...ROTULO_DE_CAMPO, marginBottom: 0, fontSize: T.fTexto, lineHeight: 1.4, color: T.text };
const APOIO = { fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec };
const NO_PAPEL = { ...APOIO, color: T.secNoFundo };
const ESPERA_NO_MAXIMO = 8000; // uma resposta que não chega não prende a pessoa na tela

const opcao = escolhida => ({
  minHeight: 52, minWidth: 0, borderRadius: T.rP, border: escolhida ? `2px solid ${T.marcaTexto}` : `1px solid ${T.borda}`, background: escolhida ? T.marcaClara : T.card,
  color: T.text, fontFamily: T.font, fontSize: T.fTexto, fontWeight: escolhida ? 700 : 500, lineHeight: 1.25, cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
});

// "Meu | Casa". Bloqueado, o Meu continua no lugar, com um cadeado, e o toque nele diz por quê: sem resposta, a chave parece com defeito.
function ChaveDaArea({ area, semMeu, ajuda, onMudar, onBloqueado }) {
  const lado = (id, texto, icone) => {
    const aqui = area === id, parado = id === 'meu' && Boolean(semMeu);
    return (
      <button type="button" data-escolha aria-pressed={aqui} aria-describedby={ajuda} onClick={() => (parado ? onBloqueado() : onMudar(id))} style={{
        flex: 1, minWidth: 0, minHeight: T.toque, padding: '4px 8px', border: 'none', borderRadius: T.rP, background: aqui ? T.marcaTexto : 'none', color: aqui ? '#FFFFFF' : parado ? T.textTer : T.text,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: T.font, fontSize: T.fForte, fontWeight: 700, lineHeight: 1.25, cursor: 'pointer', outlineOffset: -4,
      }}><Icone nome={parado ? 'cadeado' : icone} tamanho={20} />{texto}</button>
    );
  };
  return (
    <div role="group" aria-labelledby="rotulo-area" style={{ display: 'flex', padding: 4, borderRadius: T.rM, background: T.trilhoDaChave }}>
      {lado('meu', 'Meu', 'pessoa')}{lado('casa', 'Casa', 'casa')}
    </div>
  );
}

function QuemPagou({ pessoas, pagoPor, comOsDois, onMudar }) {
  const ordem = [...pessoas].sort((a, b) => b.eu - a.eu);
  const botao = (id, circulo, texto) => {
    const sel = pagoPor === id;
    return (
      <button key={id} type="button" data-escolha aria-pressed={sel} onClick={() => onMudar(id)} style={{ ...opcao(sel), flex: '1 1 92px', minWidth: 'min-content', padding: '4px 8px' }}>
        {circulo}<span style={{ overflowWrap: 'break-word' }}>{texto}</span>
        {sel && <span style={{ display: 'flex', flexShrink: 0, color: T.marcaTexto }}><Icone nome="ok" tamanho={16} /></span>}
      </button>
    );
  };
  return (
    <div role="group" aria-labelledby="rotulo-quem-pagou" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {ordem.map(p => botao(p.pessoa, <CirculoDaPessoa pessoa={p} tamanho={32} />, p.eu ? 'Você' : p.curto))}
      {comOsDois && botao(OS_DOIS, null, 'Os dois')}
    </div>
  );
}

// Um gasto dentro de uma janela de pergunta: o que já está na Casa, ou o que ainda não foi salvo.
function GastoDaPergunta({ categoria, nome, abaixo, valor }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 16, borderRadius: T.rP, border: T.border, background: T.bgSuave }}>
      <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, fontSize: T.fTela, lineHeight: 1, textAlign: 'center' }}>{getCat(categoria).emoji}</span>
      <div style={{ flex: '1 1 120px', minWidth: 0 }}>
        <strong style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{nome}</strong>
        <span style={{ ...APOIO, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>{abaixo}</span>
      </div>
      {valor != null && <span style={{ ...VALOR_EM_COLUNA, flexShrink: 0, marginLeft: 'auto', fontSize: T.fTexto, fontWeight: T.pesoValor, color: T.redText }}>{reais(-valor)}</span>}
    </div>
  );
}

const quemEh = (pessoas, id) => pessoas.find(p => p.pessoa === id) ?? { pessoa: id, posicao: 1, inicial: '?', curto: 'Quem pagou', eu: false };

// "Este gasto já está na Casa?" O botão cheio nunca lança de novo.
function JanelaDoRepetido({ achado, aviso, pessoas, hoje, ocupado, recado, onPrincipal, onOutra, onFechar }) {
  const { item, tipo } = achado;
  const quem = quemEh(pessoas, tipo === 'preencher' ? item.quem_paga : item.pago_por);
  const nome = item.descricao || getCat(item.categoria).label;
  return (
    <Janela titulo={aviso.titulo} onFechar={onFechar} rodape={<>
      <BotaoDeJanela principal aria-disabled={ocupado} onClick={onPrincipal}>{ocupado ? 'Um momento…' : aviso.principal}</BotaoDeJanela>
      <BotaoDeJanela secundario aria-disabled={ocupado} onClick={onOutra}>{aviso.outra}</BotaoDeJanela>
    </>}>
      <GastoDaPergunta categoria={item.categoria} nome={nome} valor={item.valor_centavos}
        abaixo={tipo === 'preencher' ? <>Dia {diaPorExtenso(item.dia)}</> : <><CirculoDaPessoa pessoa={quem} tamanho={20} /><span><strong style={{ fontWeight: 700, color: T.text }}>{quem.eu ? 'Você' : quem.curto}</strong>, {quandoFoi(item, hoje)}</span></>} />
      <p style={{ margin: '12px 0 8px', fontSize: T.fTexto, lineHeight: 1.4, color: T.textSec }}>{aviso.texto}</p>
      <Recado>{recado}</Recado>
    </Janela>
  );
}

// "Abril já foi fechado". Nada foi salvo ainda.
function JanelaDoMesFechado({ mes, aviso, campos, ocupado, recado, onReabrir, onFechar }) {
  const { icone, cores } = estadoDoMes(mes);
  return (
    <Janela titulo={aviso.titulo} onFechar={onFechar} rodape={<>
      <BotaoDeJanela principal aria-disabled={ocupado} onClick={onReabrir}>{ocupado ? 'Um momento…' : aviso.principal}</BotaoDeJanela>
      <BotaoDeJanela secundario aria-disabled={ocupado} onClick={onFechar}>{aviso.outra}</BotaoDeJanela>
    </>}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', marginBottom: 12 }}>
        <span style={{ minHeight: 28, padding: '0 12px 0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: T.rPilula, border: `1px solid ${cores.borda}`, background: cores.fundo, color: cores.texto, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.3 }}>
          <Icone nome={icone} tamanho={16} />{aviso.etiqueta}
        </span>
        <span style={APOIO}>{aviso.situacao}</span>
      </div>
      <GastoDaPergunta categoria={campos.categoria} nome={`${campos.descricao || getCat(campos.categoria).label}, ${diaPorExtenso(campos.dia)}`} abaixo="Ainda não foi salvo" valor={campos.valor} />
      <p style={{ margin: '12px 0 8px', fontSize: T.fTexto, lineHeight: 1.4, color: T.textSec }}>{aviso.texto}</p>
      <Recado>{recado}</Recado>
    </Janela>
  );
}

const Recado = ({ children }) => children ? <p role="alert" className="fade-in" style={{ padding: '8px 12px', borderRadius: T.rP, background: T.yellowLight, color: T.yellowText, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4 }}>{children}</p> : null;

// form      o que o App abriu: { pedido, item, rascunho, digitado, areaInicial } (ver `pedido` em lancar.js). `item`: em edição, com `lado`;
//           `rascunho`: um gasto que o banco recusou, para corrigir; `digitado`: o que a pessoa já tinha escrito no formulário da conta
// ciclo     'aberto', 'terminou' ou null. `inicioDoMeu` e `inicioDaCasa`: o primeiro dia que cada calendário aceita
// pessoas   as da Casa. `aprendidas`, `onAprender(categoria, area)`: o que a pessoa escolheu em cada categoria
// lancador  ver lancar.js. `hojeNaCasa`: o dia da Casa, que é o de Brasília
// sairDe, planejadoDe   as regras do lançamento (saidaDoFormulario, avisoDoPlanejado)
// onSalvarNoMeu(campos) grava no Pessoal; false deixa o formulário como está
// onGravou(texto, { saiu })   gravado na Casa, ou o que houve depois de a pessoa já ter saído
// onSalvou(area)              gravado, no Meu ou na Casa: quem abre a tela usa para mostrar depois o lado certo
// onComecarCiclo   leva a começar o ciclo, para quem tocou no Meu sem ter um aberto
// onRepetir(campos, tipo)   "Todo mês" ou "Parcelada": o que já foi digitado segue para o formulário da conta
// onExcluir    apaga o item: do Meu, na hora; da Casa, devolve a resposta de `apagar`
export function TelaLancar({ form, pessoas, uid, ciclo, aprendidas, lancador, hojeNaCasa, inicioDoMeu, inicioDaCasa, emJanela, voltarRef, sairDe, planejadoDe, onAprender, onSalvarNoMeu, onGravou, onExcluir, onVoltar, onComecarCiclo, onRepetir = null, onSalvou = null }) {
  const { baixo } = useLayout();
  const { item = null, rascunho = null, pedido } = form;
  const deAntes = item ?? rascunho, escrito = deAntes ?? form.digitado;
  const [valor, setValor] = React.useState(escrito ? escrito.valor / 100 : 0);
  const [descricao, setDescricao] = React.useState(escrito?.descricao ?? '');
  const [categoria, setCategoria] = React.useState(() => getCat(escrito?.categoria ?? lerPreferencia('hd_last_cat') ?? 'mercado').id);
  const [tocada, setTocada] = React.useState(Boolean(form.areaInicial)); // abrir numa área já é escolher
  const [areaTocada, setAreaTocada] = React.useState(form.areaInicial ?? null);
  const [pagoPor, setPagoPor] = React.useState((escrito?.lado !== 'meu' && escrito?.pago_por) || uid);
  const [diaTocado, setDiaTocado] = React.useState(!deAntes ? form.digitado?.dia ?? null : item?.lado === 'meu' ? fmtDateKey(item.data) : diaDeBrasilia(deAntes.data));
  const [todas, setTodas] = React.useState(false);
  const [salvo, setSalvo] = React.useState(false);
  const [ocupado, setOcupado] = React.useState(false);
  const [recado, setRecado] = React.useState(null);
  const [pergunta, setPergunta] = React.useState(null); // { texto, sim, acao }: a pessoa confirma antes
  const [janela, setJanela] = React.useState(null);     // a resposta 'repetido' ou 'fechado'
  const [confirmSaida, setConfirmSaida] = React.useState(false);
  const aprendeRef = React.useRef(false);

  const outro = pessoas.find(p => !p.eu) ?? null;
  const ladoDeAgora = pedido.item ?? item;
  const comCasa = pessoas.length > 0; // quem saiu da Casa só lança no Meu o que não chegou a entrar nela
  const semMeu = comCasa && porQueNaoMeu({ item: ladoDeAgora, uid, ciclo });
  const [tocouNoMeu, setTocouNoMeu] = React.useState(false); // bloqueado: o motivo sai da linha de ajuda e ganha destaque
  const comecar = semMeu && paraUsarOMeu({ item: ladoDeAgora, uid, ciclo });
  const escolheuRef = React.useRef(Boolean(form.digitado?.categoria)); // a categoria: a de quem abre é só a última usada
  const [soNaCasa, setSoNaCasa] = React.useState(null); // 'mes' ou 'parcelada', pedido com o gasto no Meu
  const sugerida = areaSugerida(categoria, aprendidas);
  const area = semMeu ? 'casa' : areaDoFormulario({ categoria, aprendidas, tocada, area: areaTocada, comCasa });
  const naCasa = area === 'casa';
  const hoje = naCasa ? hojeNaCasa : fmtDateKey(hojeDoApp());
  const dia = diaTocado ?? hoje; // enquanto a pessoa não mexe, é o "hoje" da área escolhida
  const centavos = Math.round(valor * 100);
  // "Os dois" vira dois lançamentos: só ao lançar, e com um valor que se divide
  const comOsDois = Boolean(outro) && !deAntes && !pedido.item && !pedido.preenchendo;
  const quemPagou = pagoPor === OS_DOIS && (!comOsDois || !metades(centavos)) && centavos > 0 ? uid : pagoPor;

  const atual = { valor, descricao, categoria, data: dia, area, ...(naCasa && { pagoPor: quemPagou }) };
  const inicial = React.useRef(atual);
  const campos = { valor: centavos, descricao: descricao.trim(), categoria, dia, area, pagoPor: naCasa ? quemPagou : uid };
  const assinatura = JSON.stringify(campos);
  React.useEffect(() => { setRecado(null); setPergunta(null); }, [assinatura]); // a resposta era sobre o que estava escrito antes

  const vivoRef = React.useRef(true);
  const voltaRef = React.useRef(null);
  const ocupouEmRef = React.useRef(0);
  React.useEffect(() => { vivoRef.current = true; return () => { vivoRef.current = false; clearTimeout(voltaRef.current); }; }, []);

  const excluirRef = React.useRef(null);
  const formRef = React.useRef(null);
  const tituloRef = React.useRef(null); // só na tela do celular: lá não há campo, e o foco começa no título
  React.useEffect(() => { tituloRef.current?.focus({ preventScroll: true }); }, []);
  function voltar() {
    if (ocupado && performance.now() - ocupouEmRef.current < ESPERA_NO_MAXIMO) return;
    if (ocupado) return onVoltar();
    if (janela) return setJanela(null);
    if (pergunta) return largarPergunta();
    const destino = sairDe({ editando: Boolean(deAntes), inicial: inicial.current, atual, perguntando: confirmSaida, salvo });
    if (destino === 'perguntar') setConfirmSaida(true);
    else if (destino === 'sair') onVoltar();
  }
  React.useLayoutEffect(() => { voltarRef.current = voltar; return () => { voltarRef.current = null; }; });
  const porSalvar = confirmSaida || ocupado || sairDe({ editando: Boolean(deAntes), inicial: inicial.current, atual, salvo }) === 'perguntar';
  useSegurarSaida(porSalvar);

  function perguntar(nova) {
    setConfirmSaida(false);
    setPergunta(nova);
  }
  function largarPergunta() {
    const exclui = pergunta?.exclui;
    setPergunta(null);
    requestAnimationFrame(() => (exclui ? excluirRef.current : formRef.current?.querySelector('[data-confirmar]'))?.focus());
  }

  function terminar() {
    haptic('success');
    try { localStorage.setItem('hd_last_cat', categoria); } catch { /* só a preferência */ }
    if (aprendeRef.current) onAprender(categoria, area);
    onSalvou?.(area); // o Histórico e a Análise abrem do lado em que o gasto ficou
    setSalvo(true);
  }
  // Uma chamada de cada vez, e a resposta vai para onde a pessoa estiver.
  async function chamar(fn) {
    setOcupado(true);
    ocupouEmRef.current = performance.now();
    setRecado(null);
    setConfirmSaida(false);
    let r;
    try { r = await fn(); } catch { r = { fim: 'nao', texto: 'Algo deu errado. O que você digitou continua aqui.' }; }
    if (!vivoRef.current) {
      if (r?.texto && r.fim !== 'perguntar') onGravou(r.texto, { saiu: true });
      return null;
    }
    setOcupado(false);
    return r;
  }

  async function gravarNaCasa(escolha) {
    const r = await chamar(() => lancador.salvar(pedido, campos, escolha));
    if (!r) return;
    setPergunta(null);
    if (r.fim === 'feito') {
      setJanela(null);
      terminar();
      onGravou(r.texto, {});
      voltaRef.current = setTimeout(() => onVoltar(), 350);
    } else if (r.fim === 'nao') {
      haptic('error');
      setRecado(r.texto);
    } else if (r.fim === 'perguntar') perguntar({ texto: r.texto, sim: r.sim, acao: () => gravarNaCasa(r.escolha) });
    else setJanela(r);
  }
  function salvar() {
    if (salvo || ocupado || janela || !(centavos > 0)) return;
    setConfirmSaida(false);
    // O que já tem um lado na Casa, ou uma mudança sem resposta, passa por lá mesmo para voltar ao Meu
    if (naCasa || pedido.preenchendo || pedido.mudando || pedido.item?.lado === 'casa' || pedido.item && item?.lado === 'casa') return void gravarNaCasa();
    if (onSalvarNoMeu({ valor, descricao: campos.descricao, categoria, dataLancamento: dia }) === false) return;
    terminar();
    voltaRef.current = setTimeout(() => onVoltar('gasto'), 350);
  }

  async function excluir(escolha) {
    if (ladoDeAgora.lado === 'meu') return void onExcluir(pedido);
    const r = await chamar(() => onExcluir(pedido, escolha));
    if (!r || r.fim === 'feito') return; // quem recebeu a exclusão já fechou a tela
    if (r.fim === 'perguntar') return perguntar({ texto: r.texto, sim: 'Excluir', exclui: true, acao: () => excluir(r.escolha) });
    setPergunta(null);
    setRecado(r.texto);
  }

  function teclaNaJanela(e) {
    if (e.defaultPrevented || janela) return;
    const tecla = teclaDoValor(e, focoDoElemento(e.target));
    if (!tecla) return;
    if (tecla === 'confirmar') { e.preventDefault(); salvar(); return; }
    const campo = formRef.current.querySelector('[data-foco-inicial]');
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }

  const titulo = item ? 'Editar gasto' : rascunho ? 'Corrigir gasto' : 'Quanto foi?';
  const semValor = !(centavos > 0);
  const planejadoRef = React.useRef(null); // depois de salvar, o lançamento já está na conta: fica a última
  if (!salvo) planejadoRef.current = !naCasa && planejadoDe({ id: ladoDeAgora?.lado === 'meu' ? ladoDeAgora.id : undefined, categoria, valor, data: dataEditadaISO(ladoDeAgora?.data, dia) });
  const planejado = planejadoRef.current;
  const linhaDoPlanejado = <>
    {planejado && (
      <span id="planejado-da-categoria" style={{ ...ROTULO_DE_CAMPO, marginBottom: 0, display: 'flex', alignItems: 'center', gap: 8, fontWeight: planejado.acima ? 700 : 600, color: planejado.acima ? T.text : emJanela ? T.marcaTexto : T.linkNoFundo }}>
        {planejado.acima && <span aria-hidden="true" style={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', background: T.acento }} />}{planejado.texto}
      </span>
    )}
    <span role="status" style={SO_PARA_LEITOR}>{planejado?.acima ? `${getCat(categoria).label}: acima do planejado` : ''}</span>
  </>;

  const primeiras = emJanela ? NO_COMPUTADOR : PRIMEIRAS_CATS.map(c => c.id);
  const categorias = (
    <div role="group" aria-label={emJanela ? undefined : 'Categoria'} aria-labelledby={emJanela ? 'rotulo-categoria' : undefined} aria-describedby={planejado ? 'planejado-da-categoria' : undefined}
      style={{ display: 'grid', fontSize: T.fPeq, gridTemplateColumns: `repeat(auto-fill, minmax(max(72px, 5.5em, ${emJanela ? '100% / 7' : '100% / 5'}), 1fr))`, gap: 8 }}>
      {categoriasAVista({ todas, ids: IDS, primeiras, escolhida: categoria }).map(id => {
        const c = getCat(id), sel = id === categoria;
        return (
          <button key={id} type="button" data-escolha aria-pressed={sel} onClick={() => { escolheuRef.current = true; setCategoria(id); setTodas(false); haptic('light'); }} style={{ ...opcao(sel), minHeight: emJanela ? 60 : 56, padding: 0, flexDirection: 'column', gap: 4, fontSize: T.fPeq }}>
            <span aria-hidden="true" style={{ fontSize: T.fTela, lineHeight: 1 }}>{c.emoji}</span>
            <span style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{c.label}</span>
          </button>
        );
      })}
      <button type="button" aria-expanded={todas} onClick={() => setTodas(t => !t)} style={{ ...opcao(false), minHeight: emJanela ? 60 : 56, padding: 0, flexDirection: 'column', gap: 4, fontSize: T.fPeq, fontWeight: 700, color: T.marcaTexto }}>
        <Icone nome={todas ? 'cima' : 'mais'} tamanho={20} />{todas ? 'Ver menos' : 'Ver todas'}
      </button>
    </div>
  );

  const ajuda = textoDaArea({ area, outro: outro?.curto ?? null, outroDia: dia !== fmtDateKey(hojeDoApp()) });
  const metade = naCasa && quemPagou === OS_DOIS ? textoDasMetades(centavos) : null;
  const textoDeAjuda = <p id="ajuda-area" style={emJanela ? APOIO : NO_PAPEL}>{ajuda}{semMeu && !tocouNoMeu && ` ${semMeu}`}{emJanela && metade && ` Metade de cada um: ${metade.replace(' cada um', '')}.`}</p>;
  function irComecarOCiclo() {
    if (ocupado || salvo) return;
    if (sairDe({ editando: Boolean(deAntes), inicial: inicial.current, atual }) === 'perguntar') perguntar({ texto: 'Sair sem salvar este gasto?', sim: 'Sair', acao: onComecarCiclo });
    else onComecarCiclo();
  }
  const motivoDoMeu = semMeu && tocouNoMeu && (
    <div className="fade-in" style={{ padding: comecar ? '8px 8px 8px 12px' : '8px 12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', borderRadius: T.rP, background: T.yellowLight, color: T.yellowText }}>
      <span role="alert" style={{ flex: '1 1 140px', fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.3 }}>{semMeu}</span>
      {comecar && <button type="button" onClick={irComecarOCiclo} style={{ ...BOTAO_DA_PERGUNTA, background: T.marcaTexto }}>{comecar}</button>}
    </div>
  );
  const sugestao = !deAntes && textoDaSugestao({ categoria, rotulo: getCat(categoria).label, area: sugerida });
  const deQuemE = !comCasa ? !emJanela && linhaDoPlanejado : (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: emJanela ? 8 : 4 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px' }}>
        <span id="rotulo-area" style={ROTULO}>De quem é o gasto?</span>
        {sugestao && !emJanela && <span style={NO_PAPEL}>{sugestao}</span>}
      </div>
      <ChaveDaArea area={area} semMeu={semMeu} ajuda="ajuda-area" onMudar={nova => { haptic('light'); setTocada(true); setAreaTocada(nova); setSoNaCasa(null); aprendeRef.current = true; }} onBloqueado={() => { haptic('light'); setTocouNoMeu(true); }} />
      {!emJanela && motivoDoMeu}
      {!emJanela && textoDeAjuda}
      {!emJanela && linhaDoPlanejado}
    </div>
  );
  const quemPagouFoi = naCasa && outro && (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: emJanela ? 8 : 4 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0 12px' }}>
        <span id="rotulo-quem-pagou" style={ROTULO}>Quem pagou?</span>
        {metade && !emJanela && <span role="status" style={NO_PAPEL}>{metade}</span>}
      </div>
      <QuemPagou pessoas={pessoas} pagoPor={quemPagou} comOsDois={comOsDois} onMudar={id => { haptic('light'); setPagoPor(id); }} />
    </div>
  );

  const campoDaDescricao = (
    <input id="campo-descricao" value={descricao} onChange={e => setDescricao(e.target.value)} maxLength={40} enterKeyHint="done"
      onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); salvar(); } }}
      {...(!emJanela && { placeholder: 'O que foi? (opcional)', 'aria-label': 'Descrição do gasto' })}
      style={{ display: 'block', width: '100%', minHeight: 48, padding: '0 16px', borderRadius: T.rP, border: `1px solid ${T.campo}`, background: T.card, color: T.text, fontSize: T.fTexto, fontWeight: 500, fontFamily: T.font }} />
  );
  // "Uma vez | Todo mês | Parcelada": o que já foi digitado segue para o formulário da conta, que só existe na Casa.
  // Com o gasto no Meu, nada vai para lá sem a pessoa dizer: a outra veria.
  const comTipos = Boolean(onRepetir) && comCasa && !deAntes && !ladoDeAgora && !pedido.preenchendo;
  const paraAConta = tipo => onRepetir({ ...campos, categoria: escolheuRef.current ? categoria : null }, tipo);
  const chaveDoTipo = comTipos && <TipoDoGasto tipo="vez" desligado={salvo || ocupado} onMudar={tipo => {
    haptic('light');
    if (tipo === 'vez') return setSoNaCasa(null);
    if (naCasa) paraAConta(tipo);
    else setSoNaCasa(tipo);
  }} />;
  const avisoSoNaCasa = comTipos && soNaCasa && !naCasa && (
    <div className="fade-in" style={{ padding: '8px 8px 8px 12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', borderRadius: T.rP, background: T.yellowLight, color: T.yellowText }}>
      <span role="alert" style={{ flex: '1 1 160px', fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.3 }}>{soNaCasa === 'mes' ? 'O que entra todo mês' : 'Compra parcelada'} fica só na Casa, por enquanto.{outro && ` ${outro.curto} também vê.`}</span>
      <button type="button" onClick={() => paraAConta(soNaCasa)} style={{ ...BOTAO_DA_PERGUNTA, background: T.marcaTexto }}>Abrir na Casa</button>
    </div>
  );
  const inicioDoDia = naCasa ? inicioDaCasa : inicioDoMeu;
  const campoDaData = (
    <NativeDatePicker label="Data" value={dia} onChange={setDiaTocado} minValue={inicioDoDia && inicioDoDia <= hoje ? inicioDoDia : undefined} maxValue={hoje}
      emLinha={emJanela} curto={!emJanela} nota={dia !== hoje ? 'Outro dia' : null} />
  );

  const confirmar = (
    <button type="button" data-confirmar onClick={salvar} disabled={salvo || semValor} aria-disabled={ocupado || undefined} aria-describedby={planejado ? 'planejado-da-categoria' : undefined} style={{
      borderRadius: T.rM, border: 'none', cursor: semValor ? 'default' : 'pointer', background: salvo ? T.greenText : semValor ? T.bgAlt : T.marcaTexto, color: semValor ? T.textTer : '#FFFFFF',
      fontSize: T.fForte, fontWeight: 800, fontFamily: T.font, minHeight: 56, ...(emJanela ? { minWidth: 220, padding: '0 24px' } : { width: '100%' }),
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    }}>
      {salvo ? <><Icone nome="ok" tamanho={18} cor="#FFFFFF" /> Pronto, anotado</> : ocupado ? 'Salvando…'
        : ladoDeAgora && ladoDeAgora.lado !== area ? (naCasa ? 'Mudar para Casa' : 'Mudar para Meu') : ladoDeAgora ? 'Salvar alteração' : naCasa ? 'Lançar na Casa' : 'Lançar como meu'}
    </button>
  );
  // Nas perguntas que apagam algo da Casa, o botão cheio é o de ficar. No Meu, a pergunta é a de sempre.
  const tiraDaCasa = Boolean(pergunta?.exclui) && ladoDeAgora?.lado === 'casa';
  const caixaDaPergunta = pergunta && (
    <Guarda chave={pergunta}><div role="group" aria-labelledby="pergunta-da-casa" className="fade-in" style={{
      width: '100%', padding: '8px 8px 8px 16px', borderRadius: T.rP, background: pergunta.exclui ? T.redLight : T.yellowLight, color: pergunta.exclui ? T.redText : T.yellowText,
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    }}>
      <span id="pergunta-da-casa" role="alert" style={{ flex: '1 1 160px', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4 }}>{pergunta.texto}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' }}>
        <button type="button" autoFocus aria-disabled={ocupado || undefined} onClick={() => { if (!ocupado) largarPergunta(); }} style={tiraDaCasa ? { ...BOTAO_DA_PERGUNTA, background: T.marcaTexto } : BOTAO_CONTINUAR}>Cancelar</button>
        <button type="button" aria-disabled={ocupado || undefined} onClick={() => { if (!ocupado) pergunta.acao(); }}
          style={tiraDaCasa ? { ...BOTAO_CONTINUAR, color: T.redText } : { ...BOTAO_DA_PERGUNTA, background: pergunta.exclui ? T.redText : T.marcaTexto }}>{ocupado ? 'Um momento…' : pergunta.sim}</button>
      </div>
    </div></Guarda>
  );
  const botaoExcluir = ladoDeAgora && onExcluir && !pergunta && (
    <button ref={excluirRef} type="button" disabled={salvo || ocupado} onClick={() => { haptic('light'); perguntar({ texto: ladoDeAgora.lado === 'casa' ? 'Excluir este gasto da Casa?' : 'Excluir este lançamento?', sim: 'Excluir', exclui: true, acao: () => excluir() }); }} style={{
      minHeight: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.redText, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      fontSize: T.fTexto, fontWeight: 700, fontFamily: T.font, cursor: 'pointer', ...(emJanela ? { marginLeft: -16, marginRight: 'auto' } : { width: 'fit-content', margin: '0 auto' }),
    }}><Icone nome="lixo" tamanho={20} /> {emJanela ? 'Excluir' : 'Excluir lançamento'}</button>
  );
  const sairSemSalvar = confirmSaida && (
    <PerguntaDeSaida role="alert" texto={deAntes ? 'Descartar as alterações?' : 'Sair sem salvar?'} emJanela={emJanela}>
      <button type="button" onClick={() => { setConfirmSaida(false); (formRef.current?.querySelector('[data-foco-inicial]') ?? tituloRef.current)?.focus(); }} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={() => onVoltar()} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
  const janelas = janela?.fim === 'repetido' ? (
    <JanelaDoRepetido {...janela} pessoas={pessoas} hoje={hojeNaCasa} ocupado={ocupado} recado={recado} onFechar={() => { if (!ocupado) setJanela(null); }}
      onOutra={() => { if (!ocupado) gravarNaCasa({ ...janela.escolha, repetido: 'lancar' }); }}
      onPrincipal={() => { if (ocupado) return; if (janela.achado.tipo === 'preencher') gravarNaCasa({ ...janela.escolha, repetido: 'preencher' }); else onVoltar(); }} />
  ) : janela?.fim === 'fechado' && (
    <JanelaDoMesFechado {...janela} campos={campos} ocupado={ocupado} recado={recado} onFechar={() => { if (!ocupado) setJanela(null); }} onReabrir={() => { if (!ocupado) gravarNaCasa(janela.escolha); }} />
  );
  const noPe = (recado && !janela || caixaDaPergunta) && <>{!janela && <Recado>{recado}</Recado>}{caixaDaPergunta}</>;

  if (emJanela) return <>
    <Janela titulo={titulo} avisoNoTitulo onFechar={voltar} onTecla={teclaNaJanela} largura={720} aoLado={chaveDoTipo} abaixo={sairSemSalvar} rodape={<>
      {noPe}
      {!pergunta && <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {botaoExcluir}
        <button type="button" onClick={voltar} style={{ height: T.toque, padding: '0 16px', border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto, fontSize: T.fForte, fontWeight: 700, fontFamily: T.font, cursor: 'pointer' }}>Cancelar</button>
        {confirmar}
      </div>}
    </>}>
      <div ref={formRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {avisoSoNaCasa}
        <CampoDeValor value={valor} gasto onChange={setValor} onConfirmar={salvar} />
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginBottom: 8 }}><span id="rotulo-categoria" style={ROTULO}>Categoria</span>{linhaDoPlanejado}</div>
          {categorias}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: quemPagouFoi ? 'minmax(0, 2fr) minmax(0, 3fr)' : 'minmax(0, 1fr)', gap: 24 }}>{deQuemE}{quemPagouFoi}</div>
          {motivoDoMeu}
          {textoDeAjuda}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 12 }}>
          <div><label htmlFor="campo-descricao" style={ROTULO_DE_CAMPO}>O que foi? (opcional)</label>{campoDaDescricao}</div>
          <div>{campoDaData}</div>
        </div>
      </div>
    </Janela>
    {janelas}
  </>;

  return (
    <div ref={formRef} style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }} className="screen-enter">
      <ScreenHeader tituloRef={tituloRef} title={titulo} onBack={voltar} abaixo={sairSemSalvar} junto noLugar={chaveDoTipo} />
      <div className="campos" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {avisoSoNaCasa && <div style={{ padding: '0 16px' }}>{avisoSoNaCasa}</div>}
        <div style={{ padding: '0 16px' }}><MoneyInput junto value={valor} gasto onChange={setValor} onConfirmar={salvar} onVoltar={voltar} /></div>
        <div style={{ padding: '0 16px' }}>{categorias}</div>
        <div style={{ padding: '0 16px' }}>{deQuemE}</div>
        {quemPagouFoi && <div style={{ padding: '0 16px' }}>{quemPagouFoi}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 16px' }}>
          <div style={{ flex: '999 1 200px', minWidth: 0 }}>{campoDaDescricao}</div>
          <div style={{ flex: '1 0 auto' }}>{campoDaData}</div>
        </div>
        {botaoExcluir && <div style={{ padding: '0 16px' }}>{botaoExcluir}</div>}
        <div style={{ flex: 1 }} />
        <div className="pe" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', background: T.card, borderTop: `1px solid ${T.borda}`, ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1 }) }}>
          <Guarda naPagina>{noPe}{!pergunta && confirmar}</Guarda>
        </div>
      </div>
      {janelas}
    </div>
  );
}

// Excluir pela lista do computador: a mesma pergunta, numa janela pequena.
export function JanelaExcluirDaCasa({ item, pessoas, hoje, onExcluir, onFechar }) {
  const [estado, setEstado] = React.useState({ texto: 'Ele sai da conta das duas pessoas.' });
  const [ocupado, setOcupado] = React.useState(false);
  const pedidoRef = React.useRef({ item });
  async function excluir() {
    if (ocupado) return;
    setOcupado(true);
    const r = await onExcluir(pedidoRef.current, estado.escolha);
    if (!r || r.fim === 'feito') return; // a janela já fechou
    setOcupado(false);
    setEstado(r);
  }
  const quem = quemEh(pessoas, item.pago_por);
  return (
    <Janela titulo="Excluir este gasto da Casa?" chave={estado.texto} onFechar={() => { if (!ocupado) onFechar(); }} rodape={<>
      <BotaoDeJanela principal data-foco-inicial onClick={() => { if (!ocupado) onFechar(); }}>{estado.fim === 'nao' ? 'Fechar' : 'Cancelar'}</BotaoDeJanela>
      {estado.fim !== 'nao' && <BotaoDeJanela secundario cor={T.redText} aria-disabled={ocupado} onClick={excluir}>{ocupado ? 'Excluindo…' : 'Excluir'}</BotaoDeJanela>}
    </>}>
      <GastoDaPergunta categoria={item.categoria} nome={item.descricao || getCat(item.categoria).label} valor={item.valor}
        abaixo={<><CirculoDaPessoa pessoa={quem} tamanho={20} /><span><strong style={{ fontWeight: 700, color: T.text }}>{quem.eu ? 'Você' : quem.curto}</strong>, {quandoFoi(item, hoje)}</span></>} />
      <p role={estado.fim ? 'alert' : undefined} style={{ margin: '12px 0 8px', fontSize: T.fTexto, lineHeight: 1.4, color: estado.fim ? T.text : T.textSec }}>{estado.fim || pessoas.length > 1 ? estado.texto : 'Ele sai da conta da Casa, e não dá para desfazer.'}</p>
    </Janela>
  );
}

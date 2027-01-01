// O convite da Casa, dos dois lados: quem convida (JanelaConvidar) e quem recebeu o link (TelaConvite).
import React from 'react';
import { BotaoDeJanela, Card, Icone, LINK_DE_CARTAO, SO_PARA_LEITOR, useLayout, emDuasPartes } from '../base.jsx';
import { chaveConviteCriado, saiuDaCasa } from '../dados/casaChaves.js';
import { novoUuid } from '../dados/converter.js';
import { linkDoConvite } from '../dados/recursos.js';
import { iniciaisDaCasa, nomesDaCasa, textoDaResposta, validadeDoConvite } from '../dados/regrasCasa.js';
import { T } from '../tokens.js';
import { LinhaComIcone, PaginaDaCasa, PePreso, Resposta } from './campos.jsx';
import { CirculoDaPessoa, Par } from './Pessoas.jsx';
import { oQueTemNaCasa } from './textos.js';
import { Janela } from './guarda.jsx';

const NA_COR = { background: T.gradFolha, color: '#FFFFFF' };
const TITULO_NA_COR = { fontSize: T.fTela, fontWeight: 800, lineHeight: 1.25, letterSpacing: '-0.01em', textWrap: 'balance' };

// ─── Convidar ───────────────────────────────────────────────────────────────
// O código sai do banco uma vez só: o link inteiro existe apenas no aparelho que o criou.
export function lerConviteCriado(uid) {
  try { return JSON.parse(localStorage.getItem(chaveConviteCriado(uid))); } catch { return null; }
}
function guardarConviteCriado(uid, convite) {
  if (saiuDaCasa(localStorage, uid)) return;
  try { localStorage.setItem(chaveConviteCriado(uid), JSON.stringify(convite)); } catch { /* fica na tela enquanto ela estiver aberta */ }
}

export const conviteAberto = (retrato, agora) => (retrato?.convite && Date.parse(retrato.convite.vence_em) > agora ? retrato.convite : null);

// Tela inteira no celular; janela no computador.
export function JanelaConvidar({ situacao, uid, pessoas, executar, onFechar }) {
  const { formato } = useLayout();
  const convite = conviteAberto(situacao.retrato, Date.now() + situacao.diferenca);
  const [criado, setCriado] = React.useState(() => lerConviteCriado(uid)); // { id, codigo }
  const [recado, setRecado] = React.useState(null);
  const [ocupado, setOcupado] = React.useState(false);
  const [semLink, setSemLink] = React.useState(false); // a pessoa pediu outro link no lugar do que não está aqui
  const pedidoRef = React.useRef(null); // o mesmo id ao repetir um pedido que não teve resposta
  const vistoRef = React.useRef(null);  // o convite que a pessoa sabe que vai deixar de valer
  const campoRef = React.useRef(null);
  const conteudoRef = React.useRef(null);
  const focoRef = React.useRef(null); // o que recebe o foco quando a tela trocar: o botão tocado some com ela
  const codigo = convite && criado?.id === convite.id ? criado.codigo : null;
  const link = codigo && linkDoConvite(window.location.origin, codigo);
  const completa = pessoas.length > 1;
  // A outra pessoa entrou com esta tela aberta, ou a Casa mudou: não há mais o que convidar
  React.useEffect(() => { if (completa) onFechar(); }, [completa]);
  React.useEffect(() => {
    const alvo = focoRef.current && conteudoRef.current?.querySelector(`[data-foco="${focoRef.current}"]`);
    if (!alvo) return;
    focoRef.current = null;
    alvo.focus({ preventScroll: true });
  });

  async function pedir(nome, args) {
    setOcupado(true);
    setRecado(null);
    const r = await executar(nome, args);
    setOcupado(false);
    return r;
  }
  async function criar() {
    if (ocupado) return;
    pedidoRef.current ??= novoUuid();
    const id = pedidoRef.current;
    const r = await pedir('casa_convidar', { p_id: id, p_atual: vistoRef.current ?? convite?.id ?? null });
    if (r.situacao !== 'sem_rede' && !(r.situacao === 'erro' && r.definitivo === false)) pedidoRef.current = null;
    vistoRef.current = r.situacao === 'mudou' ? r.atual.id : r.situacao === 'ja_criado' ? id : null;
    if (r.situacao === 'criado') {
      const novo = { id, codigo: r.codigo, vence_em: r.vence_em };
      guardarConviteCriado(uid, novo);
      setCriado(novo);
      setSemLink(false);
      focoRef.current = 'link';
    } else setRecado(textoDaResposta('casa_convidar', r, { eu: uid }).texto);
  }
  async function cancelar() {
    if (ocupado) return;
    const r = await pedir('casa_cancelar_convite', { p_id: convite.id });
    if (['cancelado', 'nao_havia'].includes(r.situacao)) focoRef.current = 'titulo';
    setRecado(textoDaResposta('casa_cancelar_convite', r, { eu: uid }).texto);
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setRecado('Link copiado.');
    } catch {
      campoRef.current.focus();
      campoRef.current.select();
      setRecado('Não deu para copiar sozinho. O link está selecionado: copie por aqui.');
    }
  }
  async function enviar() {
    try { await navigator.share({ title: 'Hoje Dá', text: 'Vamos cuidar da casa juntos no Hoje Dá? O link vale por 7 dias.', url: link }); }
    catch (erro) { if (erro?.name !== 'AbortError') copiar(); }
  }
  const compartilha = typeof navigator.share === 'function';
  const acaoCriar = <BotaoDeJanela principal data-foco-inicial onClick={criar} aria-disabled={ocupado}>{ocupado ? 'Criando…' : convite ? 'Criar outro link' : 'Criar link de convite'}</BotaoDeJanela>;
  const esperando = convite && !semLink;

  const conteudo = esperando ? (
    <>
      <Card style={{ boxShadow: formato === 'celular' ? T.sombraFolha : T.sombra }}>
        <div style={{ ...NA_COR, padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: T.fTexto, lineHeight: 1.4 }}><Icone nome="relogio" tamanho={20} />Esperando a outra pessoa</div>
          <div style={TITULO_NA_COR}>{validadeDoConvite(convite.vence_em).replace(/\.$/, '')}</div>
        </div>
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {link ? (
            <>
              <div className="campo" style={{ minHeight: 48, padding: '0 4px 0 16px', display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${T.campo}`, borderRadius: T.rP, outlineOffset: -2 }}>
                <input ref={campoRef} readOnly value={link.replace(/^https?:\/\//, '')} aria-label="Link do convite" className="campo-interno" onFocus={e => e.target.select()}
                  style={{ flex: 1, minWidth: 0, height: 44, padding: 0, border: 'none', background: 'none', color: T.text, fontFamily: T.font, fontSize: T.fTexto, textOverflow: 'ellipsis' }} />
                <button type="button" data-foco={compartilha ? undefined : 'link'} onClick={copiar} style={{ minHeight: T.toque, flexShrink: 0, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 8, border: 'none', borderRadius: T.rP, background: 'none', color: T.marcaTexto, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 }}>
                  <Icone nome="copiar" tamanho={20} />Copiar
                </button>
              </div>
              {compartilha && <BotaoDeJanela principal data-foco-inicial data-foco="link" onClick={enviar}>Enviar link</BotaoDeJanela>}
              <p style={{ fontSize: T.fPeq, lineHeight: 1.45, color: T.textSec }}>Depois que alguém entrar por ele, deixa de funcionar.</p>
            </>
          ) : (
            <>
              <p style={{ fontSize: T.fTexto, lineHeight: 1.45, color: T.text }}>O link só aparece no aparelho em que foi criado. Para enviar daqui, crie outro: o anterior deixa de funcionar.</p>
              {acaoCriar}
            </>
          )}
          <Resposta>{recado}</Resposta>
        </div>
      </Card>
      <div style={{ padding: '12px 16px', borderRadius: T.rG, background: T.marcaClara }}>
        <strong style={{ display: 'block', fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.3, color: T.marcaTexto }}>Enquanto isso, a Casa já funciona</strong>
        <span style={{ display: 'block', marginTop: 4, fontSize: T.fPeq, lineHeight: 1.45, color: T.text }}>Lance os gastos normalmente. Quem entrar vê tudo o que já foi lançado na Casa.</span>
      </div>
      <Card style={{ padding: '4px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px' }}>
        <span style={{ fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>Foi para a pessoa errada?</span>
        <button type="button" onClick={cancelar} aria-disabled={ocupado} style={{ minHeight: T.toque, padding: 0, border: 'none', background: 'none', color: T.marcaTexto, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 }}>Cancelar link</button>
      </Card>
    </>
  ) : (
    <Card style={{ boxShadow: formato === 'celular' ? T.sombraFolha : T.sombra }}>
      <div style={{ ...NA_COR, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
        <Par pessoas={pessoas} tamanho={64} naCor />
        <div data-foco="titulo" role="heading" aria-level="3" tabIndex={-1} style={{ ...TITULO_NA_COR, outline: 'none' }}>Vocês dois cuidam da Casa do mesmo jeito</div>
      </div>
      <ul style={{ padding: '8px 20px' }}>
        <LinhaComIcone primeira icone="casa" titulo="O que a outra pessoa vai ver">Gastos, contas, meta e acerto da Casa, inclusive o que já foi lançado.</LinhaComIcone>
        <LinhaComIcone icone="cadeado" titulo="O que continua só seu">Seus gastos pessoais: ciclo, cota e lançamentos.</LinhaComIcone>
        <LinhaComIcone icone="relogio" titulo="Como é o link">Vale por 7 dias e para uma pessoa. O e-mail dela precisa estar liberado no app.</LinhaComIcone>
      </ul>
    </Card>
  );
  const pe = esperando
    ? <BotaoDeJanela secundario onClick={onFechar}>Voltar para a Casa</BotaoDeJanela>
    : <><Resposta>{recado}</Resposta>{acaoCriar}<BotaoDeJanela onClick={onFechar}>Agora não</BotaoDeJanela></>;

  if (formato === 'celular') return <PaginaDaCasa titulo="Convidar para a Casa" onVoltar={onFechar} pe={pe}><div ref={conteudoRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{conteudo}</div></PaginaDaCasa>;
  return (
    <Janela titulo="Convidar para a Casa" largura={560} onFechar={onFechar} rodape={pe}>
      <div ref={conteudoRef} style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '4px 0 8px' }}>{conteudo}</div>
    </Janela>
  );
}

// O voltar do aparelho, numa tela que está no lugar do app: ela põe uma entrada no histórico, com a mesma marca das dele, e o app a
// reconhece como sua se abrir por cima. Ao sair de cena o app tira as dele com um `go()`, que chega depois.
function useVoltarDoAparelho(ligado, aoVoltarRef) {
  React.useEffect(() => {
    if (!ligado) return;
    const minha = () => history.state?.hd === 'voltar';
    let posta = false, vivo = true, espera;
    const por = () => { clearTimeout(espera); posta = true; history.pushState({ hd: 'voltar', nivel: 1 }, ''); };
    const aoAndar = () => {
      if (!posta) { if (!minha()) por(); }
      else if (!minha()) { posta = false; aoVoltarRef.current().then(continua => { if (continua && vivo) por(); }); }
    };
    window.addEventListener('popstate', aoAndar);
    if (minha()) espera = setTimeout(por, 500); else por();
    return () => { vivo = false; clearTimeout(espera); window.removeEventListener('popstate', aoAndar); };
  }, [ligado]);
}

// ─── Aceitar ────────────────────────────────────────────────────────────────
// `ler`, `entrar(apagarMinha)` e `concluir`: as de conviteRecebido.js. `criadoAqui`: o link é da própria pessoa.
// `onEntrou`; `onAgoraNao` esquece o convite; `onDepois` abre o app e o guarda para a próxima vez; `onSair` troca de conta, e o link
// fica. `tentou`: esta pessoa já tocou em "Entrar na Casa" e a resposta não veio. `onVoltar`: veio de "Tenho um convite".
export function TelaConvite({ ler, entrar, concluir, eu, email, criadoAqui = false, tentou = false, onEntrou, onAgoraNao, onDepois, onSair, onVoltar }) {
  const { largura } = useLayout();
  const largo = emDuasPartes(largura);
  const [convite, setConvite] = React.useState(criadoAqui ? { situacao: 'meu' } : null);
  const [recado, setRecado] = React.useState(null);
  const [ocupado, setOcupado] = React.useState(false);
  const [pergunta, setPergunta] = React.useState(false); // "Apagar a minha casa": a segunda pergunta
  const tituloRef = React.useRef(null);
  const vivoRef = React.useRef(true);
  const tentouRef = React.useRef(tentou);
  const situacao = convite?.situacao;

  async function rodar(acao) {
    if (ocupado) return;
    setOcupado(true);
    setRecado(null);
    const r = await acao();
    if (!vivoRef.current) return;
    setOcupado(false);
    const semResposta = ['sem_rede', 'erro'].includes(r.situacao);
    if (!semResposta) tentouRef.current = false;
    else if (acao !== ler) tentouRef.current = true;
    if (r.situacao === 'entrou') return onEntrou();
    if (r.situacao === 'aceito') return rodar2(concluir);
    const semSaber = semResposta && acao !== ler;
    // Sem resposta no meio do caminho: a tela de quem convidou continua, com o motivo
    if (situacao === 'valido' && semResposta) return setRecado(textoDaResposta('casa_aceitar', r).texto);
    setPergunta(false);
    setConvite(antes => (semSaber ? { situacao: 'sem_saber' } : r.situacao === 'valido' ? r : { ...antes, ...r }));
  }
  const rodar2 = async acao => {
    setOcupado(true);
    const r = await acao();
    if (!vivoRef.current) return;
    setOcupado(false);
    if (r.situacao === 'entrou') onEntrou();
    else setConvite(r);
  };
  // Depois de um pedido sem resposta, a pessoa pode já estar na Casa: quem desiste precisa saber. Responde se a tela continua.
  async function desistir(seguir) {
    if (ocupado) return true;
    if (!tentouRef.current) return seguir();
    setOcupado(true);
    setRecado(null);
    const r = await ler();
    if (!vivoRef.current) return;
    setOcupado(false);
    const nova = r.situacao === 'aceito' ? 'ja_entrou' : ['sem_rede', 'erro'].includes(r.situacao) && 'sem_saber';
    if (nova) { setConvite({ situacao: nova }); return true; }
    seguir();
  }
  const voltarRef = React.useRef(null);
  voltarRef.current = () => desistir(onVoltar);
  useVoltarDoAparelho(Boolean(onVoltar), voltarRef);
  React.useEffect(() => {
    vivoRef.current = true;
    if (!criadoAqui) rodar(ler);
    return () => { vivoRef.current = false; };
  }, []);
  // A tela troca sozinha: o foco vai para o título, que é então lido
  React.useEffect(() => { tituloRef.current?.focus({ preventScroll: true }); }, [situacao, pergunta]);

  const meuNome = nomesDaCasa([eu.p_nome])[0];
  const [quem, euMesmo] = nomesDaCasa([convite?.nome || '', eu.p_nome]);
  const iniciais = iniciaisDaCasa([convite?.nome || '?', eu.p_nome]);
  const daCasa = convite && oQueTemNaCasa(convite);
  const falhou = ['sem_rede', 'erro', 'falta_modo', 'sem_saber'].includes(situacao);
  const TEXTOS = {
    undefined: ['Abrindo o convite…', ''],
    meu: ['Este link é o que você criou', 'Envie para quem divide a casa com você. Quem abrir o link é que entra na sua Casa.'],
    invalido: ['Este convite não vale mais', 'Ele pode ter sido usado, cancelado ou ter passado dos 7 dias. Se você já entrou na Casa por ele, está tudo certo. Se não, peça um link novo.'],
    cheia: ['Esta Casa já tem duas pessoas', 'A Casa é para duas pessoas. Confira com quem enviou o link.'],
    tem_casa_com_outra_pessoa: ['Você já está em uma Casa com outra pessoa', 'Para continuar nela, não precisa fazer nada. O convite não muda nada na sua Casa.'],
    tem_casa_com_dados: pergunta
      ? ['Apagar a sua casa?', `Você perde ${daCasa}, e não dá para desfazer. Seus gastos pessoais continuam como estão.`]
      : ['Você já tem uma casa', `Ela tem ${daCasa}. Cada pessoa fica em uma casa só: para entrar nesta, a sua precisa ser apagada.`],
    sem_rede: ['Sem internet agora', 'O convite fica guardado aqui. Tente de novo quando a internet voltar.'],
    erro: ['Não deu para abrir o convite', 'O convite fica guardado aqui. Tente de novo daqui a pouco.'],
    ja_entrou: ['Você já entrou na Casa', 'O seu pedido chegou, mesmo sem a resposta aparecer aqui. A outra pessoa já vê você na Casa.'],
    sem_saber: ['Você pode já ter entrado na Casa', 'O seu pedido saiu, mas a resposta não chegou. O convite fica guardado aqui até a internet voltar e dar para conferir.'],
    falta_modo: ['Você entrou na Casa', 'Falta só guardar que você usa o app com outra pessoa. Tente de novo.'],
  };
  const valido = situacao === 'valido';
  const [titulo, apoio] = valido ? [convite.nome ? `${quem} convidou você para cuidar da Casa` : 'Você recebeu um convite para cuidar da Casa', null] : TEXTOS[situacao] ?? TEXTOS.erro;
  const botao = (texto, acao, espera = 'Um momento…') => <BotaoDeJanela principal onClick={acao} aria-disabled={ocupado}>{ocupado ? espera : texto}</BotaoDeJanela>;
  const tentar = () => rodar(situacao === 'falta_modo' ? concluir : ler);

  const acoes = valido ? (
    <>{botao('Entrar na Casa', () => rodar(() => entrar(false)), 'Entrando…')}<BotaoDeJanela onClick={() => desistir(onAgoraNao)}>Agora não</BotaoDeJanela></>
  ) : !situacao ? null : falhou ? (
    <>{botao('Tentar de novo', tentar)}{situacao !== 'falta_modo' && <BotaoDeJanela onClick={onDepois}>Abrir o app</BotaoDeJanela>}</>
  ) : situacao === 'ja_entrou' ? botao('Ir para a Casa', () => rodar2(concluir)) : situacao === 'tem_casa_com_dados' ? (
    pergunta
      ? <>{botao('Continuar na minha casa', () => desistir(onAgoraNao))}<BotaoDeJanela secundario cor={T.redText} onClick={() => rodar(() => entrar(true))} aria-disabled={ocupado}>{ocupado ? 'Entrando…' : 'Apagar e entrar'}</BotaoDeJanela></>
      : <>{botao('Continuar na minha casa', () => desistir(onAgoraNao))}<BotaoDeJanela cor={T.redText} onClick={() => setPergunta(true)}>Apagar a minha casa e entrar</BotaoDeJanela></>
  ) : botao('Abrir o app', () => desistir(onAgoraNao));

  const linhas = valido && (
    <ul>
      <LinhaComIcone primeira icone="pessoas" titulo="Vocês dois veem e mudam tudo na Casa">Inclusive o que já foi lançado. Seus gastos pessoais continuam só seus.</LinhaComIcone>
      <LinhaComIcone icone="repetir" titulo="A conta é meio a meio">No fim do mês, o app diz quem passa quanto para quem.</LinhaComIcone>
      <LinhaComIcone icone="agenda" titulo="Lance também o que você já pagou neste mês">{convite.tem_mes_anterior ? 'Os meses anteriores só são divididos se vocês escolherem.' : 'Assim o acerto deste mês já sai certo.'}</LinhaComIcone>
    </ul>
  );
  const cabeca = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: largo ? 'flex-start' : 'center', gap: 16, textAlign: largo ? 'left' : 'center' }}>
      {valido && convite.nome && <CirculoDaPessoa pessoa={{ posicao: 1, foto_url: convite.foto_url, inicial: iniciais[0] }} tamanho={84} naCor />}
      {(!valido || !convite.nome) && <Icone nome="casa" tamanho={44} />}
      <h1 ref={tituloRef} tabIndex={-1} style={{ ...TITULO_NA_COR, outline: 'none' }}>{titulo}</h1>
      {valido && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fTexto, lineHeight: 1.4 }}>
          <CirculoDaPessoa pessoa={{ posicao: 2, foto_url: eu.p_foto, inicial: iniciais[1] }} tamanho={32} naCor />Você entra como {euMesmo || meuNome}
        </span>
      )}
    </div>
  );
  const texto = apoio && <p style={{ fontSize: T.fTexto, lineHeight: 1.5, color: T.text, textWrap: 'pretty' }}>{apoio}</p>;
  const conta = situacao && !['ja_entrou', 'falta_modo'].includes(situacao) && (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 12px', borderTop: T.border, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>Você está como {email}</span>
      <button type="button" onClick={() => { if (!ocupado) onSair(); }} style={{ ...LINK_DE_CARTAO, margin: 0 }}>Sair</button>
    </div>
  );
  const anuncio = <span role="status" style={SO_PARA_LEITOR}>{ocupado && valido ? 'Entrando…' : ''}</span>;

  if (largo) return (
    <main style={{ position: 'fixed', inset: 0, overflowY: 'auto', display: 'flex', padding: 24, background: T.fundoCheio, fontFamily: T.font, color: T.text }}>
      <Card className="screen-enter" style={{ width: '100%', maxWidth: 1000, minHeight: 440, margin: 'auto', display: 'grid', gridTemplateColumns: '1fr 1fr', boxShadow: T.sombraFolha }}>
        <div style={{ ...NA_COR, padding: 48, display: 'flex', alignItems: 'center' }}>{cabeca}</div>
        <div style={{ padding: 40, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12 }}>
          {valido && <h2 style={{ fontSize: T.fTela, fontWeight: 800, lineHeight: 1.25 }}>Antes de entrar</h2>}
          {linhas}{texto}{anuncio}<Resposta>{recado}</Resposta>{acoes}{conta}
        </div>
      </Card>
    </main>
  );
  return (
    <main style={{ position: 'fixed', inset: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', background: T.fundoCheio, fontFamily: T.font, color: T.text }}>
      <div className="screen-enter" style={{ flex: 1, width: '100%', maxWidth: 560, margin: '0 auto', padding: 'calc(32px + env(safe-area-inset-top)) 16px 24px' }}>
        <Card style={{ boxShadow: T.sombraFolha }}>
          <div style={{ ...NA_COR, padding: '32px 20px 24px' }}>{cabeca}</div>
          {(linhas || texto) && <div style={{ padding: linhas ? '8px 20px' : 20 }}>{linhas}{texto}</div>}
          {conta && <div style={{ padding: '0 20px 4px' }}>{conta}</div>}
        </Card>
      </div>
      {acoes && <PePreso>{anuncio}<Resposta>{recado}</Resposta>{acoes}</PePreso>}
    </main>
  );
}

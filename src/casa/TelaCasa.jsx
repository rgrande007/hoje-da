// A aba Casa: abrindo, sem casa e começar uma. Com casa, `MesDaCasa`.
import React from 'react';
import { BotaoDeJanela, Card, getCat, Icone, LINK_DE_CARTAO, NumeroGrande, TituloNoPapel, useLayout } from '../base.jsx';
import { retratoComFila } from '../dados/casaSync.js';
import { novoUuid } from '../dados/converter.js';
import { lerConvite } from '../dados/recursos.js';
import { avisoDoRecusado, contaDaCasa, hojeDaCasa, mesQueContem, nomeDoMes, previaDaMeta, reais, textoDaResposta } from '../dados/regrasCasa.js';
import { T } from '../tokens.js';
import { CampoDaMeta, DiaDoMes, LinhaComIcone, PaginaDaCasa, Resposta, TEXTO_DOS_DIAS } from './campos.jsx';
import { AvisoDaCasa, MesDaCasa } from './MesDaCasa.jsx';
import { mesDeAgora } from './mesDaCasa.js';

const minuscula = nome => nome.charAt(0).toLowerCase() + nome.slice(1);
const NA_COR = { background: T.gradFolha, color: '#FFFFFF' };
const TITULO_DE_CARTAO = { fontSize: T.fTitulo, fontWeight: 800, lineHeight: 1.3, color: T.text };

// `doMes`: o que só a tela do mês usa (ver `MesDaCasa`).
export function TelaCasa({ situacao, uid, dados, pessoas, comecando, comConvite = false, direita, executar, onComecar, onComecou, onSincronizar, onConvite, ...doMes }) {
  const { retrato, carregado, indisponivel, diferenca } = situacao;
  const hoje = hojeDaCasa(Date.now(), diferenca);
  const [rascunho, setRascunho] = React.useState({ meta: null, inicio: 1, acerto: 10 }); // continua se a pessoa voltar e abrir de novo
  const temCasa = Boolean(retrato?.casa);
  const comFila = React.useMemo(() => retratoComFila(retrato, situacao.pendentes), [retrato, situacao.pendentes]);
  // Criada aqui ou em outro aparelho: a tela de começar não tem mais o que fazer
  React.useEffect(() => { if (comecando && temCasa) onComecou(); }, [comecando, temCasa]);

  if (comecando && !temCasa) return <Comecar hoje={hoje} rascunho={rascunho} onMudar={setRascunho} uid={uid} dados={dados} executar={executar} onVoltar={onComecou} />;
  if (!carregado || indisponivel) return <Espera direita={direita} situacao={situacao} onSincronizar={onSincronizar} />;
  if (!temCasa) return <SemCasa antes={<SemDestino situacao={situacao} hoje={hoje} uid={uid} executar={executar} {...doMes} />} direita={direita} comConvite={comConvite} onComecar={onComecar} onConvite={onConvite} />;
  if (!mesDeAgora(comFila.meses, hoje)) return <Espera direita={direita} situacao={situacao} onSincronizar={onSincronizar} />;
  return <MesDaCasa {...doMes} situacao={situacao} retrato={comFila} hoje={hoje} agora={Date.now() + diferenca} pessoas={pessoas} uid={uid} direita={direita} executar={executar} />;
}

function Pagina({ direita, children }) {
  const { formato } = useLayout();
  return (
    <div className="screen-enter" style={{ padding: formato === 'celular' ? '0 16px 24px' : '0 36px 36px', maxWidth: 1840, margin: '0 auto', fontFamily: T.font }}>
      <TituloNoPapel titulo="Casa" direita={direita} />
      {children}
    </div>
  );
}

function Espera({ direita, situacao, onSincronizar }) {
  const texto = situacao.indisponivel ? ['A Casa ainda não está disponível', 'Tente de novo mais tarde.']
    : situacao.erro ? [situacao.erro.semRede ? 'Sem internet agora' : 'Não deu para abrir a Casa', 'Os dados dela ainda não estão neste aparelho. O resto do app continua funcionando.']
    : null;
  return (
    <Pagina direita={direita}>
      <Card style={{ maxWidth: 560, margin: '0 auto', padding: 24, textAlign: 'center' }}>
        <div role="status">
          <strong style={{ ...TITULO_DE_CARTAO, display: 'block' }}>{texto ? texto[0] : 'Abrindo a Casa…'}</strong>
          {texto && <span style={{ display: 'block', margin: '4px 0 16px', fontSize: T.fTexto, lineHeight: 1.45, color: T.textSec }}>{texto[1]}</span>}
        </div>
        {texto && <BotaoDeJanela secundario onClick={onSincronizar}>Tentar de novo</BotaoDeJanela>}
      </Card>
    </Pagina>
  );
}

// ─── Sem casa ───────────────────────────────────────────────────────────────
// "Tenho um convite" existe porque, no app instalado do iPhone, o link abre no navegador e não aqui.
// O que foi lançado e ainda não tinha chegado quando a pessoa deixou de estar na Casa: só ela decide o que fazer.
function SemDestino({ situacao, descartar, onCorrigir, onAvisar, ...resto }) {
  const { formato } = useLayout();
  const presos = [...situacao.recusados, ...(situacao.semDestino ?? [])];
  if (!presos.length) return null;
  return (
    <ul aria-label="Avisos da Casa" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: formato === 'celular' ? 'none' : 560, margin: '0 auto 16px' }}>
      {presos.map(op => <AvisoDaCasa key={op.id} aviso={{ tipo: 'recusado', id: op.id, op, ...avisoDoRecusado(op, { rotulo: getCat(op.categoria).label, semCasa: true }) }} {...resto} retrato={situacao.retrato}
        celular={formato === 'celular'} descartar={descartar} onCorrigir={onCorrigir} onAvisar={onAvisar} onFim={() => {}} />)}
    </ul>
  );
}

function SemCasa({ antes, direita, comConvite, onComecar, onConvite }) {
  const { formato } = useLayout();
  const [aberto, setAberto] = React.useState(comConvite); // de volta da tela do convite
  const [texto, setTexto] = React.useState('');
  const [erro, setErro] = React.useState(null);
  const campoRef = React.useRef(null);
  const id = React.useId();
  React.useEffect(() => { if (aberto) campoRef.current.focus(); }, [aberto]);
  function abrir(e) {
    e.preventDefault();
    const codigo = lerConvite(texto);
    if (codigo) return onConvite(codigo);
    setErro(texto.trim() ? 'Não achei um convite aqui. Cole a mensagem inteira que você recebeu.' : 'Cole aqui o link que você recebeu.');
    campoRef.current.focus();
  }
  return (
    <Pagina direita={direita}>
      {antes}
      <Card style={{ maxWidth: formato === 'celular' ? 'none' : 560, margin: '0 auto', boxShadow: T.sombraFolha }}>
        <div style={{ ...NA_COR, padding: 20 }}>
          <Icone nome="casa" tamanho={44} />
          <h2 style={{ marginTop: 12, fontSize: T.fTela, fontWeight: 800, lineHeight: 1.25, textWrap: 'balance' }}>Os gastos da casa, juntos num lugar só</h2>
        </div>
        <ul style={{ padding: '8px 20px 0' }}>
          <LinhaComIcone primeira icone="pessoas" titulo="Vocês dois lançam e veem tudo">Mercado, contas e o que mais for da casa.</LinhaComIcone>
          <LinhaComIcone icone="repetir" titulo="A conta é meio a meio">No fim do mês, o app diz quem passa quanto para quem.</LinhaComIcone>
          <LinhaComIcone icone="cadeado" titulo="Seus gastos pessoais continuam só seus">Ciclo, cota e lançamentos ninguém mais vê.</LinhaComIcone>
        </ul>
        <div style={{ padding: '12px 20px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <BotaoDeJanela principal onClick={onComecar}>Criar a casa</BotaoDeJanela>
          {!aberto && <BotaoDeJanela secundario onClick={() => setAberto(true)}>Tenho um convite</BotaoDeJanela>}
          {aberto && (
            <form onSubmit={abrir} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, paddingTop: 16, borderTop: T.border }}>
              <label htmlFor={id} style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.text }}>Tenho um convite</label>
              <div className="campo" style={{ minHeight: 48, padding: '0 16px', border: `1px solid ${T.campo}`, borderRadius: T.rP, outlineOffset: -2 }}>
                <input ref={campoRef} id={id} className="campo-interno" value={texto} onChange={e => { setTexto(e.target.value); setErro(null); }} placeholder="Cole aqui o link" autoComplete="off" autoCapitalize="none" spellCheck={false}
                  aria-invalid={Boolean(erro)} aria-describedby={id + '-erro'}
                  style={{ width: '100%', height: 48, padding: 0, border: 'none', background: 'none', color: T.text, fontFamily: T.font, fontSize: T.fTexto }} />
              </div>
              <div id={id + '-erro'}><Resposta>{erro}</Resposta></div>
              <BotaoDeJanela secundario type="submit">Abrir o convite</BotaoDeJanela>
            </form>
          )}
        </div>
      </Card>
    </Pagina>
  );
}

// ─── Começar ────────────────────────────────────────────────────────────────
function Comecar({ hoje, rascunho, onMudar, uid, dados, executar, onVoltar }) {
  const { formato, baixo } = useLayout();
  const mes = mesQueContem(hoje, rascunho.inicio);
  const nome = nomeDoMes(mes);
  const dias = contaDaCasa({ mes: { ...mes, meta_centavos: null }, hoje, ocorrencias: [], lancamentos: [] }).dias;
  const previa = previaDaMeta({ meta: rascunho.meta, mes });
  const [ocupado, setOcupado] = React.useState(false);
  const [recado, setRecado] = React.useState(null);
  const idRef = React.useRef(null);
  const mudar = parte => { onMudar(r => ({ ...r, ...parte })); setRecado(null); };
  const celular = formato === 'celular';

  async function criar() {
    if (ocupado) return;
    setOcupado(true);
    setRecado(null);
    idRef.current ??= novoUuid();
    const r = await executar('casa_criar', { p_id: idRef.current, ...dados, p_dia_inicio: rascunho.inicio, p_dia_acerto: rascunho.acerto, p_meta: rascunho.meta });
    setOcupado(false);
    if (!['criada', 'ja_tem'].includes(r.situacao)) setRecado(textoDaResposta('casa_criar', r, { eu: uid }).texto); // dando certo, a leitura que vem junto troca a tela
  }

  const linha = (rotulo, valor) => <div key={rotulo} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '12px 0', borderTop: T.border, fontSize: T.fTexto, lineHeight: 1.4 }}><span>{rotulo}</span><span style={{ fontWeight: T.pesoValor }}>{valor}</span></div>;
  const folha = (
    <Card style={{ boxShadow: T.sombraFolha }}>
      <div style={{ ...NA_COR, padding: 20 }}>
        <div style={{ marginBottom: 12, fontSize: T.fTexto, lineHeight: 1.4 }}>{previa ? previa.rotulo : `Mês de ${minuscula(nome)}`}</div>
        {previa ? <NumeroGrande valor={previa.valor / 100} maximo={T.nDia} largura={300} cor="#FFFFFF" /> : <div style={{ fontFamily: T.fonteNumero, fontSize: T.nValor, fontWeight: 800, lineHeight: 1 }}>{dias} dias</div>}
        {(celular || !previa) && <div style={{ marginTop: 16, fontSize: T.fTexto, lineHeight: 1.4 }}>{previa ? previa.conta : 'Com uma meta, aparece aqui quanto dá por dia.'}</div>}
      </div>
      {!celular && previa && <div style={{ padding: '4px 20px 8px', color: T.text }}>{linha('Meta do mês', reais(rascunho.meta))}{linha(`Dias de ${minuscula(nome)}`, dias)}</div>}
    </Card>
  );
  const campos = (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <CampoDaMeta rotulo="Quanto vocês querem gastar juntos por mês?" ajuda="Com aluguel e contas. Qualquer um dos dois pode mudar depois." valor={rascunho.meta} onMudar={meta => mudar({ meta })} />
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <DiaDoMes rotulo="O mês começa no" dia={rascunho.inicio} onMudar={inicio => mudar({ inicio })} />
          <DiaDoMes rotulo="Dia do acerto" dia={rascunho.acerto} onMudar={acerto => mudar({ acerto })} />
        </div>
        <p style={{ marginTop: 8, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>{TEXTO_DOS_DIAS} No dia do acerto, um passa ao outro o que faltou.</p>
      </div>
    </Card>
  );
  const botao = <BotaoDeJanela principal onClick={criar} aria-disabled={ocupado}>{ocupado ? 'Criando…' : `Começar ${minuscula(nome)}`}</BotaoDeJanela>;
  const convida = <span style={{ fontSize: T.fPeq, lineHeight: 1.4, color: T.text, textAlign: 'center' }}>Depois você pode convidar a outra pessoa.</span>;
  if (celular) return <PaginaDaCasa titulo="Começar a Casa" onVoltar={onVoltar} pe={<>{convida}<Resposta>{recado}</Resposta>{botao}</>}>{folha}{campos}</PaginaDaCasa>;
  return (
    <div className="screen-enter tela-do-ciclo" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', fontFamily: T.font }}>
      <div style={{ flex: 1, width: '100%', maxWidth: 960, margin: '0 auto', padding: '0 24px 24px' }}>
        <TituloDaPagina titulo="Começar a Casa" onVoltar={onVoltar} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 24, alignItems: 'start' }}>{folha}{campos}</div>
      </div>
      <div className="pe" style={{ padding: '12px 24px', ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1, background: T.card, borderTop: `1px solid ${T.borda}` }) }}>
        <div style={{ maxWidth: 912, margin: '0 auto' }}><Resposta>{recado}</Resposta></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '8px 24px' }}>{convida}<div style={{ width: 280 }}>{botao}</div></div>
      </div>
    </div>
  );
}

function TituloDaPagina({ titulo, onVoltar }) {
  const ref = React.useRef(null);
  React.useEffect(() => { ref.current.focus({ preventScroll: true }); }, []);
  return <TituloNoPapel titulo={titulo} tituloRef={ref} onVoltar={onVoltar} />;
}

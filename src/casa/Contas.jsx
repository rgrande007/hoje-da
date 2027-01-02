// As contas do mês da Casa: o que ainda entra, o que já entrou, preencher, criar, mudar e encerrar.
// As contas e as frases vêm de regrasCasa. Todas as janelas são de `JanelasDasContas`, que qualquer tela da Casa pode usar.
import React from 'react';
import {
  T, BOTAO_CONTINUAR, BOTAO_DESCARTAR, CATS_DA_CASA, CabecalhoDaFolha, Card, CartaoDeAviso, BotaoDeAviso, Icone, NumeroGrande,
  TituloNoPapel, getCat, novoId, semFoco, useLayout, useSegurarSaida,
} from '../base.jsx';
import {
  altoDasContas, comecoDaConta, contaDaCasa, contasAtivas, contasDoMes, dadosDaConta, faltaNaConta, fraseDaConta, linhaDaConta, mudancasDaConta, nomeDoMes,
  ocorrenciasNoPeriodo, pessoasDoMes, previaDaMeta, reais, resumoDaParcela, textoDaResposta, textoSemInternet, textosDaParcela, textosDeEncerrar, textosDeNaoTeve, textosDeQuandoVale,
  contasNosDias, contasPorPessoa, saemDepois, textoDoDiaNovo, textosDoPreencher, ultimoMes, valoresDaConta,
} from '../dados/regrasCasa.js';
import {
  Botao, CampoDeCentavos, CampoEmLinha, CartaoDeOpcao, Emoji, EscolhaDePessoa, FOLHA, LINK, LINK_NO_PAPEL, Moldura, NO_PE, PeDaTela, PerguntaDeSair, Pessoa, ROTULO, Recado, VALOR, VERMELHO,
  doMes, pessoasDaTela, teclaNaJanela, useAvisoNaAbertura, useCentavos, useDetalhes, useEnvio,
} from './pecas.jsx';
import {
  MUDANCA_SALVA, NAO_TEVE_SALVO, SEM_CONFIRMAR, SEM_RESPOSTA, contaJaEnviada, contaQueChegou, contasEnviadas, correcaoDoPreenchimento, mudancaChegou, mudancasDepoisDe, preenchimentoMeu,
  textoDaContaQueChegou, textoDaContaRepetida, textoDaContaSalva, textoDoPreenchido,
} from './respostaPerdida.js';
import { TipoDoGasto } from './campos.jsx';
import { Guarda, Janela, PerguntaDeSaida } from './guarda.jsx';

const NOTA = { fontSize: T.fPeq, lineHeight: '20px', color: T.textSec };
const comMinuscula = t => t.charAt(0).toLowerCase() + t.slice(1);
const mesDeHoje = (meses, hoje) => meses.find(m => m.inicio <= hoje && hoje <= m.fim) ?? [...meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
// No celular o formulário da conta é uma tela inteira, no lugar da que o abriu; nos outros formatos, uma janela sobre ela.
export const contaEmTela = (janela, formato) => janela?.nome === 'conta' && formato === 'celular';

// ─── A tela ─────────────────────────────────────────────────────────────────
export function Contas(props) {
  const { retrato, hoje, eu, mesId, conectado, lerMes, janela = null, onJanela, onVoltar, onAbrirMes } = props;
  const { formato, largura, altura } = useLayout();
  const { meses, contas, membros } = retrato;
  const mes = meses.find(m => m.id === mesId);
  const { dados, falhou, tentar } = useDetalhes({ retrato, mes, lerMes });
  const tituloRef = React.useRef(null);
  const raizRef = React.useRef(null);
  const emTela = contaEmTela(janela, formato);
  useVoltaDaTela(raizRef, tituloRef, emTela, mesId);
  useFocoDaVolta(raizRef, tituloRef, janela);
  if (!mes) return <Moldura><TituloNoPapel titulo="Contas da Casa" tituloRef={tituloRef} onVoltar={onVoltar} /><CartaoDeAviso icone={<Icone nome="info" />} texto="Este mês não está mais na Casa." /></Moldura>;

  const largo = formato === 'largo';
  const nome = nomeDoMes(mes).toLowerCase();
  const pessoas = pessoasDaTela(membros, eu);
  const aberto = mes.estado === 'aberto';
  const { faltaPreencher, proximas, entraram, aEntrar } = contasDoMes({ ...(dados ?? { lancamentos: [], ocorrencias: [] }), hoje });
  const ativas = contasAtivas({ contas, mes: mesDeHoje(meses, hoje) });
  const alto = altoDasContas({ mes, aEntrar, entraram });
  const parcelasDe = o => contas.find(c => c.id === o.conta_id)?.parcelas;
  const editar = aberto && conectado ? id => onJanela({ nome: 'conta', id }) : null;
  const linhaDe = o => <LinhaDaConta key={o.id} id={o.id} {...{ pessoas }} categoria={o.categoria} nome={o.descricao} quem={o.lancamento?.pago_por ?? o.quem_paga} linha={linhaDaConta(o, { hoje, parcelas: parcelasDe(o) })}
    valor={o.lancamento ? -o.lancamento.valor_centavos : o.previsto_centavos} onClick={editar && (() => editar(o.id))} />;
  const vindo = [...entraram].reverse(); // a mais nova primeiro
  const soEntraram = faltaPreencher.length + proximas.length === 0;
  const vao = largo && altura >= 860 ? 24 : 16;
  const porPessoa = formato !== 'celular' && dados && pessoas.todas.length > 1 && contasPorPessoa({ ...dados, pessoas: pessoas.todas.map(p => p.id) });
  const temPessoas = Boolean(porPessoa) && porPessoa.some(p => p.total > 0);
  // Que cartões ficam em cada coluna do computador: os que terminam mais perto uns dos outros. Sem nada por vir, o que entrou fica na folha.
  const { naFolha, aoLado, pessoasEm, todasEm, pede, ate } = formato === 'celular' ? { naFolha: faltaPreencher.length ? [] : proximas, aoLado: faltaPreencher.length ? proximas : [] }
    : arranjoDasListas({ falta: faltaPreencher.length, proximas, entraram: soEntraram ? 0 : vindo.length, noAlto: soEntraram ? vindo.length : 0, todas: largo ? ativas.length : 0, temPessoas, vao });

  const folha = (
    // Sozinha na coluna, acompanha a do lado; só com linhas bastantes para repartir a diferença sem abrir vazios.
    <Card style={{ ...FOLHA, display: 'flex', flexDirection: 'column', minWidth: 0, ...(ate && pessoasEm !== 0 && faltaPreencher.length + naFolha.length + (soEntraram ? vindo.length : 0) > 3 && { flex: '1 1 auto' }) }}>
      <CabecalhoDaFolha titulo={alto.rotulo}>
        {alto.valor === null ? <p style={{ fontSize: T.fTexto, lineHeight: '24px' }}>{aberto ? 'Aluguel, luz, internet: o app separa cada uma antes de dizer quanto dá por dia.' : 'Este mês não teve conta que se repete.'}</p>
          : <NumeroGrande valor={alto.valor / 100} maximo={T.nValor} largura={(largo ? 400 : Math.min(largura, 560) - 32) - 40} cor="inherit" />}
      </CabecalhoDaFolha>
      {alto.valor === null && aberto && (
        <div style={{ padding: 20 }}><Categorias ids={COMUNS} onEscolher={conectado ? categoria => onJanela({ nome: 'conta', inicial: { categoria } }) : null} /></div>
      )}
      {(faltaPreencher.length > 0 || naFolha.length > 0 || soEntraram && vindo.length > 0) && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '8px 20px' }}>
          {faltaPreencher.length > 0 && (
            <>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0 4px', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', color: T.yellowText }}><Icone nome="alerta" tamanho={20} />Falta preencher o valor</h2>
              {faltaPreencher.map(o => (
                <LinhaDaConta key={o.id} id={o.id} {...{ pessoas }} categoria={o.categoria} nome={o.descricao} linha={linhaDaConta(o, { hoje })} onClick={editar && (() => editar(o.id))} direita={aberto && (
                  <Botao tipo="secundario" icone={conectado ? null : 'semNuvem'} desligado={!conectado} descricao={conectado ? undefined : 'motivo-das-contas'} aria-label={`Preencher ${o.descricao}`} onClick={() => onJanela({ nome: 'preencher', id: o.id })}
                    style={{ minHeight: T.toque, padding: '8px 12px', marginLeft: 'auto', borderRadius: T.rP, fontWeight: 700, ...(conectado && { background: T.marcaClara, boxShadow: 'none' }) }}>Preencher</Botao>
                )} />
              ))}
              {naFolha.length > 0 && <h2 style={{ marginTop: 8, padding: '12px 0 4px', borderTop: T.border, ...ROTULO, marginBottom: 0 }}>Próximas</h2>}
            </>
          )}
          {naFolha.map(linhaDe)}{soEntraram && vindo.map(linhaDe)}
        </div>
      )}
    </Card>
  );
  const lista = (titulo, linhas, emDuas = false) => (
    <Card style={{ flex: `${linhas.length} 1 auto`, padding: '16px 20px 8px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <h2 style={{ padding: '4px 0', fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{titulo}</h2>
      {emDuas ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 32 }}>{linhas}</div> : linhas}
    </Card>
  );
  const jaEntraram = !soEntraram && vindo.length > 0 && lista('Já entraram', vindo.map(linhaDe));
  // De tablet não cabe uma terceira coluna: a lista geral vai embaixo, em duas, se couber na janela; senão, abre em "Ver todas".
  const embaixo = formato === 'trilho' && ativas.length > 0 && pede + vao + 56 + Math.ceil(ativas.length / 2) * 64 <= altura - FORA_DAS_COLUNAS;
  const todas = (largo || embaixo) && ativas.length > 0 && lista('Contas que se repetem', LinhasAtivas({ ativas, pessoas, onAbrir: conectado ? c => onJanela({ nome: 'conta', id: idParaMudar(c, retrato) }) : null }), embaixo);
  const cartaoDasProximas = aoLado.length > 0 && lista('Próximas', aoLado.map(linhaDe));
  const cartaoDasPessoas = temPessoas && <QuemPaga key="pessoas" nome={nome} linhas={porPessoa} pessoas={pessoas} />;
  const colunas = [[folha], [cartaoDasProximas, jaEntraram], []].map((c, i) => [...c, i === todasEm && largo && todas, i === pessoasEm && cartaoDasPessoas].filter(Boolean)).filter(c => c.length);
  // O mês dia a dia, embaixo das colunas, quando cabe inteiro na janela: nunca faz a tela rolar.
  const larguraDasColunas = Math.min(colunas.length * 640 + (colunas.length - 1) * vao, 1768, largura - 152);
  const nosDias = largo && dados && colunas.length > 1 && ocorrenciasVivas(dados).length > 0 && contasNosDias({ ...dados, mes, hoje });
  const livre = altura - FORA_DAS_COLUNAS;
  const comValor = nosDias && larguraDasColunas / nosDias.dias.length >= 52;
  const alturaDosDias = !comValor ? 124 : Math.max(148, Math.min(176, livre - vao - Math.max(pede ?? 0, ate ?? 0)));
  const comDias = nosDias && pede + vao + alturaDosDias <= livre;

  return (
    <div ref={raizRef} style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {!emTela && (
        <div className="fade-in" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Moldura>
            <TituloNoPapel titulo={`Contas de ${nome}`} tituloRef={tituloRef} onVoltar={onVoltar} direita={!largo && !embaixo && ativas.length > 0 && <button type="button" onClick={() => onJanela({ nome: 'todas' })} style={LINK_NO_PAPEL}>Ver todas</button>} />
            {!dados && <CartaoDeAviso icone={<Icone nome={falhou ? 'alerta' : 'relogio'} />} texto={falhou ? 'Não deu para ler as contas deste mês.' : 'Lendo as contas deste mês…'}>{falhou && <BotaoDeAviso onClick={tentar}>Tentar de novo</BotaoDeAviso>}</CartaoDeAviso>}
            {dados && (formato === 'celular' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>{folha}{cartaoDasProximas}{jaEntraram}</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colunas.length}, minmax(0, ${colunas.length === 1 ? 480 : 640}px))`, justifyContent: 'center', alignItems: ate ? 'stretch' : 'start', gridTemplateRows: ate ? `minmax(${Math.min(livre - (comDias ? vao + alturaDosDias : 0), ate)}px, auto)` : 'auto', gap: vao }}>
                {colunas.map((c, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: vao, minWidth: 0 }}>{c.map((cartao, k) => <React.Fragment key={k}>{cartao}</React.Fragment>)}</div>)}
                {embaixo && <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', minWidth: 0 }}>{todas}</div>}
                {comDias && <DiaADia {...nosDias} titulo={`${nomeDoMes(mes)}, dia a dia`} comValor={comValor} altura={alturaDosDias} />}
              </div>
            ))}
          </Moldura>
          <PeDaTela idDoTexto="motivo-das-contas" icone={conectado ? null : 'semNuvem'} texto={!conectado ? 'Sem internet. Preencher e mudar as contas espera a conexão.' : aberto ? null : `${nomeDoMes(mes)} já está fechado, e as contas dele não mudam.`}>
            {aberto ? <Botao key="acao" desligado={!conectado} descricao={conectado ? undefined : 'motivo-das-contas'} onClick={() => onJanela({ nome: 'conta' })} style={{ ...NO_PE(formato), ...(largo && { minWidth: 280 }) }}>Adicionar conta</Botao>
              : mesDeHoje(meses, hoje).id !== mes.id && <Botao key="acao" onClick={() => onAbrirMes(mesDeHoje(meses, hoje).id)} style={NO_PE(formato)}>Ver contas de {nomeDoMes(mesDeHoje(meses, hoje)).toLowerCase()}</Botao>}
          </PeDaTela>
        </div>
      )}
      <JanelasDasContas {...props} />
    </div>
  );
}

const ocorrenciasVivas = ({ ocorrencias }) => ocorrencias.filter(o => !o.dispensada);
// Título, respiros e pé: o que a tela ocupa fora das colunas.
const FORA_DAS_COLUNAS = 192;

// Cada linha vai de 64 a 72 px de altura, e o cartão das pessoas, de 104 a 132. `pede`: a altura das colunas sem esticar nada;
// `ate`: até onde elas crescem e terminam juntas; 0, cada uma tem o tamanho do que mostra.
function arranjoDasListas({ falta, proximas, entraram, noAlto, todas, temPessoas, vao }) {
  const p = proximas.length;
  const lista = n => (n ? [[56, n]] : []);
  const daFolha = n => [152 + (n && 16) + (falta && 32) + (falta && n > falta && 44), n];
  const jeitos = [[true, [[daFolha(falta + p + noAlto)], lista(entraram)]]];
  if (falta && p) jeitos.push([false, [[daFolha(falta)], [...lista(p), ...lista(entraram)]]]);
  const medidas = [];
  for (const [dentro, [folha, meio]] of jeitos) for (const todasEm of todas && meio.length ? [2, 1] : [2]) {
    const colunas = todasEm === 1 ? [folha, [...meio, ...lista(todas)]] : [folha, meio, lista(todas)];
    for (const pessoasEm of temPessoas ? [0, 1, 2].filter(i => colunas[i]?.length) : [null]) {
      const alturas = colunas.map((c, i) => {
        const soma = (linha, quem) => c.reduce((s, [fixo, n]) => s + fixo + n * linha, 0) + (i === pessoasEm && quem) + (c.length + (i === pessoasEm) - 1) * vao;
        return c.length ? [soma(64, 104), soma(72, 132)] : null;
      }).filter(Boolean);
      const [pede, enche] = [Math.max(...alturas.map(a => a[0])), Math.min(...alturas.map(a => a[1]))];
      medidas.push({ dentro, todasEm, pessoasEm, pede, desigual: Math.max(0, pede - enche), ate: Math.max(pede, enche) });
    }
  }
  // Até 40 px de diferença as linhas absorvem; entre os que terminam juntos, o mais baixo.
  const [{ dentro, desigual, ate, ...resto }] = medidas.sort((a, b) => Math.max(40, a.desigual) - Math.max(40, b.desigual) || a.pede - b.pede);
  return { ...resto, naFolha: dentro ? proximas : [], aoLado: dentro ? [] : proximas, ate: desigual <= 40 ? ate : 0 };
}

// Quanto das contas do mês é de cada pessoa, lado a lado.
function QuemPaga({ nome, linhas, pessoas }) {
  return (
    <Card style={{ flex: '1 0 auto', maxHeight: 148, minHeight: 104, padding: '12px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, minWidth: 0 }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>Quem paga em {nome}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        {linhas.map(l => {
          const pessoa = pessoas.de(l.pessoa);
          return (
            <div key={l.pessoa} style={{ flex: '1 1 128px', minWidth: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
              <Pessoa pessoa={pessoa} tamanho={32} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', ...NOTA, lineHeight: '18px', overflowWrap: 'anywhere' }}>{pessoa.rotulo}</span>
                <span style={{ display: 'block', ...VALOR, marginLeft: 0, textAlign: 'left' }}>{reais(l.total)}</span>
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// O mês numa linha: em cada dia, as contas dele. Cheio já entrou; só o contorno, ainda entra. As listas acima dizem o mesmo e são o que se toca.
function DiaADia({ titulo, dias, falado, comValor, altura }) {
  const lado = altura >= 168 ? 44 : 36;
  const caixa = entrou => ({ background: entrou ? T.marcaMedia : 'none', boxShadow: entrou ? 'none' : `inset 0 0 0 1px ${T.campo}` });
  return (
    <Card style={{ gridColumn: '1 / -1', height: altura, padding: '12px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{titulo}</h2>
        <span aria-hidden="true" style={{ ...NOTA, display: 'flex', gap: 16 }}>
          {[[true, 'Já entrou'], [false, 'Ainda entra']].map(([entrou, texto]) => <span key={texto} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 16, height: 16, borderRadius: T.rQuadro, ...caixa(entrou) }} />{texto}</span>)}
        </span>
      </div>
      <div role="img" aria-label={falado} style={{ display: 'grid', gridTemplateColumns: `repeat(${dias.length}, minmax(0, 1fr))` }}>
        {dias.map(d => (
          <div key={d.data} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minWidth: 0 }}>
            {comValor && d.contas.length > 0 && <span style={{ fontSize: T.fNav, fontWeight: 700, lineHeight: '16px', whiteSpace: 'nowrap', color: T.text }}>{reais(d.valor).replace(/^R\$\s*/, '')}</span>}
            {d.contas.length > 0 && <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, width: d.contas.length > 1 ? '100%' : lado, height: lado, borderRadius: T.rP, ...caixa(d.contas.every(c => c.entrou)) }}><Emoji tamanho={lado > 36 ? T.fTela : T.fTitulo}>{getCat(d.contas[0].categoria).emoji}</Emoji>{d.contas.length > 1 && <span style={{ fontSize: T.fNav, fontWeight: 700, color: T.text }}>+{d.contas.length - 1}</span>}</span>}
            <span style={{ minWidth: 24, height: 20, padding: '0 4px', borderRadius: T.rPilula, textAlign: 'center', fontSize: T.fPeq, lineHeight: '20px', fontWeight: d.hoje || d.contas.length ? 700 : 400, background: d.hoje ? T.marcaTexto : 'none', color: d.hoje ? '#FFFFFF' : d.contas.length ? T.text : T.textSec }}>{d.dia}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// Quando o formulário ocupa a tela, a rolagem e a linha de onde a pessoa saiu são guardadas para a volta.
function useVoltaDaTela(raizRef, tituloRef, emTela, mesId) {
  const guardado = React.useRef(null);
  React.useEffect(() => { if (!emTela) tituloRef.current?.focus({ preventScroll: true }); }, [mesId]);
  const rolaDe = el => { while (el && el !== document.body && !/auto|scroll/.test(getComputedStyle(el).overflowY)) el = el.parentElement; return el; };
  React.useLayoutEffect(() => {
    const rola = rolaDe(raizRef.current);
    if (!rola) return;
    if (emTela) {
      rola.scrollTop = 0;
      return () => {};
    }
    if (guardado.current) {
      rola.scrollTop = guardado.current.topo;
      (raizRef.current.querySelector(`[data-conta="${guardado.current.linha}"]`) ?? tituloRef.current)?.focus({ preventScroll: true });
      guardado.current = null;
    }
    const lembrar = () => { ultimo.topo = rola.scrollTop; };
    const ultimo = { topo: rola.scrollTop, linha: null };
    const focou = e => { ultimo.linha = e.target.closest?.('[data-conta]')?.dataset.conta ?? null; };
    rola.addEventListener('scroll', lembrar, { passive: true });
    raizRef.current.addEventListener('focusin', focou);
    const raiz = raizRef.current;
    return () => { rola.removeEventListener('scroll', lembrar); raiz.removeEventListener('focusin', focou); guardado.current = ultimo; };
  }, [emTela]);
}

// Fechou a janela e o botão que a abriu não existe mais (a conta foi preenchida, ou encerrada): o foco vai para a linha dela, ou para o título.
function useFocoDaVolta(raizRef, tituloRef, janela) {
  const ultimaRef = React.useRef(null);
  React.useEffect(() => {
    if (janela) { ultimaRef.current = { id: janela.id }; return; }
    if (!semFoco()) return;
    if (ultimaRef.current) (raizRef.current?.querySelector(`[data-conta="${ultimaRef.current.id}"]`) ?? tituloRef.current)?.focus({ preventScroll: true });
    ultimaRef.current = null;
  }, [janela]);
}

// Uma conta numa lista. Com `onClick`, a parte do nome abre a edição; `direita` fica no lugar do valor.
function LinhaDaConta({ id, categoria, nome, linha, quem, valor, pessoas, direita = null, onClick }) {
  const pessoa = quem && pessoas.todas.length > 1 && pessoas.de(quem); // com uma pessoa só, o nome não diz nada
  const Parte = onClick ? 'button' : 'div';
  const entrou = valor < 0;
  return (
    <div className="linha-da-conta" style={{ flex: '1 1 auto', minHeight: 64, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px' }}>
      <Parte {...(onClick && { type: 'button', onClick, 'data-conta': id })} style={{ flex: '1 1 152px', minWidth: 0, minHeight: 64, padding: '8px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', border: 'none', background: 'none', textAlign: 'left', fontFamily: T.font, color: T.text, cursor: onClick ? 'pointer' : 'default' }}>
        <Emoji tamanho={T.fTela}>{getCat(categoria).emoji}</Emoji>
        <span style={{ flex: '1 1 120px', minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', overflowWrap: 'anywhere' }}>{nome}</span>
          <span style={{ display: 'flex', alignItems: 'flex-start', gap: 8, ...NOTA }}>{pessoa ? <><Pessoa pessoa={pessoa} tamanho={20} /><span><strong style={{ fontWeight: 700, color: T.text }}>{pessoa.rotulo}</strong>, {comMinuscula(linha)}</span></> : linha}</span>
        </span>
        {valor !== undefined && <span style={{ ...VALOR, ...(entrou && { color: T.redText }) }}>{reais(valor)}</span>}
      </Parte>
      {direita}
    </div>
  );
}

// A vez que se muda ao tocar numa conta da lista geral: a de um mês aberto, a mais antiga; sem nenhuma, a própria conta.
function idParaMudar(conta, { ocorrencias, meses }) {
  const abertos = new Set(meses.filter(m => m.estado === 'aberto').map(m => m.id));
  return ocorrencias.filter(o => o.conta_id === conta.id && !o.dispensada && abertos.has(o.mes_id)).sort((a, b) => (a.dia < b.dia ? 1 : -1))[0]?.id ?? conta.id;
}

const LinhasAtivas = ({ ativas, pessoas, onAbrir }) => ativas.map(({ conta, proxima, linha }) => (
  <LinhaDaConta key={conta.id} id={conta.id} pessoas={pessoas} categoria={conta.categoria} nome={conta.descricao} quem={conta.quem_paga} linha={linha} valor={proxima.valor} onClick={onAbrir && (() => onAbrir(conta))} />
));

// ─── O passo "Contas que se repetem", depois de criar a Casa ────────────────
const COMUNS = ['aluguel', 'luz', 'agua', 'internet', 'faxina', 'assinaturas'];
export function ContasQueSeRepetem(props) {
  const { retrato, hoje, eu, conectado, janela = null, onJanela, onVoltar, onPronto } = props;
  const { formato, largura } = useLayout();
  const { meses, contas, membros, casa } = retrato;
  const mes = mesDeHoje(meses, hoje);
  const tituloRef = React.useRef(null), raizRef = React.useRef(null);
  const emTela = contaEmTela(janela, formato);
  useVoltaDaTela(raizRef, tituloRef, emTela, 'passo');
  useFocoDaVolta(raizRef, tituloRef, janela);
  const nome = nomeDoMes(mes).toLowerCase();
  const pessoas = pessoasDaTela(membros, eu);
  const ativas = contasAtivas({ contas, mes });
  const { contas: somaDasContas } = contaDaCasa({ mes: { ...mes, ...pessoasDoMes(mes, membros) }, hoje, ocorrencias: doMes(retrato.ocorrencias, mes.id), lancamentos: doMes(retrato.lancamentos, mes.id) });
  const previa = previaDaMeta({ meta: casa.meta_centavos, contas: somaDasContas, mes }) ?? { rotulo: `Contas de ${nome}`, valor: somaDasContas, conta: null };
  const abrir = conectado ? c => onJanela({ nome: 'conta', id: idParaMudar(c, retrato) }) : null;
  const nova = categoria => onJanela({ nome: 'conta', inicial: { categoria } });
  const emLinha = formato !== 'celular';
  const alto = (
    <CabecalhoDaFolha titulo={previa.rotulo}>
      <NumeroGrande valor={previa.valor / 100} maximo={T.nValor} largura={(emLinha ? 360 : Math.min(largura, 560) - 32) - 40} cor="inherit" />
      {previa.conta && <p style={{ marginTop: 12, fontSize: T.fPeq, lineHeight: '20px' }}>{previa.conta}</p>}
    </CabecalhoDaFolha>
  );
  const corpo = ativas.length > 0 ? (
    <div style={{ padding: '4px 20px 8px' }}>
      <LinhasAtivas {...{ ativas, pessoas }} onAbrir={abrir} />
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', borderTop: T.border }}>
        <Botao tipo="texto" icone="mais" desligado={!conectado} descricao={conectado ? undefined : 'pe-do-passo'} onClick={() => nova()} style={{ padding: 0 }}>Adicionar outra</Botao>
        <Botao tipo="texto" onClick={onPronto} style={{ padding: 0 }}>Agora não</Botao>
      </div>
    </div>
  ) : (
    <div style={{ padding: '16px 20px 20px' }}>
      <p style={{ marginBottom: 12, fontSize: T.fTexto, lineHeight: '24px', color: T.text }}>O que a casa paga todo mês? O app separa antes de dizer quanto dá por dia.</p>
      <Categorias ids={COMUNS} onEscolher={conectado ? nova : null} />
      <Botao tipo="texto" icone="mais" desligado={!conectado} descricao={conectado ? undefined : 'pe-do-passo'} onClick={() => nova()} style={{ marginTop: 8, padding: 0 }}>Outra conta</Botao>
    </div>
  );
  return (
    <div ref={raizRef} style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {!emTela && (
        <div className="fade-in" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Moldura>
            <div style={{ width: '100%', maxWidth: emLinha ? 560 : 'none', margin: '0 auto' }}>
              <TituloNoPapel titulo="Contas que se repetem" tituloRef={tituloRef} onVoltar={onVoltar} />
              <Card style={FOLHA}>{alto}{corpo}</Card>
            </div>
          </Moldura>
          <PeDaTela idDoTexto="pe-do-passo" icone={conectado ? null : 'semNuvem'} texto={!conectado ? textoSemInternet('casa_conta_criar') : pessoas.todas.length < 2 ? 'Depois você pode convidar a outra pessoa.' : null}>
            <Botao onClick={onPronto} style={{ ...NO_PE(formato), ...(emLinha && { minWidth: 280 }) }}>Começar {nome}</Botao>
          </PeDaTela>
        </div>
      )}
      <JanelasDasContas {...props} />
    </div>
  );
}

function Categorias({ ids, escolhida, onEscolher }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(max(96px, 28%), 1fr))', gap: 8 }}>
      {ids.map(getCat).map(c => (
        <button key={c.id} type="button" aria-disabled={!onEscolher || undefined} {...(escolhida !== undefined && { 'aria-pressed': c.id === escolhida })} onClick={() => onEscolher?.(c.id)} style={{
          minHeight: 72, minWidth: 0, padding: '8px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, border: 'none', borderRadius: T.rM, cursor: onEscolher ? 'pointer' : 'not-allowed',
          background: c.id === escolhida ? T.marcaClara : onEscolher ? T.card : T.bgAlt, boxShadow: c.id === escolhida ? T.contorno : `inset 0 0 0 1px ${T.borda}`, fontFamily: T.font, fontSize: T.fPeq, fontWeight: 600, lineHeight: '18px', color: T.text,
        }}><Emoji tamanho={T.fTela}>{c.emoji}</Emoji><span style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{c.label}</span></button>
      ))}
    </div>
  );
}

// ─── As janelas ─────────────────────────────────────────────────────────────
// `janela`: { nome: 'preencher', id } , { nome: 'conta', id?, inicial? } ou { nome: 'todas' }. `passo` é um nível a mais, por cima.
// `voltarRef.current()` desfaz um nível, como o Esc: o voltar do aparelho chama a mesma coisa.
export function JanelasDasContas(props) {
  const { janela, onJanela, retrato, hoje, eu, conectado } = props;
  const envio = useEnvio(props);
  const voltaRef = React.useRef(false);
  useAvisoNaAbertura(janela, props.avisar, voltaRef);
  const abrir = j => { envio.limpar(); onJanela(j); };
  const fechar = () => { voltaRef.current = Boolean(janela.de); abrir(janela.de ? { nome: janela.de } : null); };
  const { voltarRef } = props;
  // Uma conta enviada sem resposta que aparece depois de a janela fechar: a pessoa fica sabendo antes de criar outra.
  const chave = `${retrato.casa.id} ${eu}`, criando = janela?.nome === 'conta' && !janela.id;
  React.useEffect(() => {
    if (criando) return;
    for (const { id } of contasEnviadas.de(chave)) {
      const conta = retrato.contas.find(c => c.id === id);
      if (conta) { contasEnviadas.tirar(chave, id); props.avisar(textoDaContaQueChegou(conta), 'aviso'); }
    }
  }, [retrato, criando]);
  React.useEffect(() => { if (voltarRef && !['conta', 'preencher'].includes(janela?.nome)) voltarRef.current = () => (janela?.passo ? abrir({ ...janela, passo: undefined }) : fechar()); });
  if (!janela) return null;
  const comuns = { ...props, envio, abrir, fechar, pessoas: pessoasDaTela(retrato.membros, eu) };
  if (janela.nome === 'preencher') return <JanelaPreencher key={janela.id} {...comuns} />;
  if (janela.nome === 'conta') return <ContaDaCasa key={janela.id ?? 'nova'} {...comuns} />;
  if (janela.nome === 'todas') {
    const ativas = contasAtivas({ contas: retrato.contas, mes: mesDeHoje(retrato.meses, hoje) });
    return (
      <Janela titulo="Contas que se repetem" onFechar={fechar}>
        <div style={{ display: 'flex', flexDirection: 'column' }}><LinhasAtivas ativas={ativas} pessoas={comuns.pessoas} onAbrir={conectado ? c => abrir({ nome: 'conta', id: idParaMudar(c, retrato), de: 'todas' }) : null} /></div>
        {!conectado && <Recado recado={{ tom: 'aviso', texto: textoSemInternet('casa_conta_mudar') }} style={{ marginTop: 8 }} />}
      </Janela>
    );
  }
  return null;
}

// Uma vez da conta, com tudo o que as janelas precisam dela.
function acharVez(retrato, id) {
  const ocorrencia = retrato.ocorrencias.find(o => o.id === id) ?? null;
  const conta = retrato.contas.find(c => c.id === (ocorrencia?.conta_id ?? id)) ?? null;
  const mes = ocorrencia && retrato.meses.find(m => m.id === ocorrencia.mes_id);
  return { ocorrencia, conta, mes, lancamento: ocorrencia ? retrato.lancamentos.find(l => l.ocorrencia_id === ocorrencia.id) ?? null : null };
}
const doContexto = ({ retrato, eu }, conta, mes) => ({ eu, membros: retrato.membros, mes, contaId: conta?.id, ocorrencias: retrato.ocorrencias, meses: retrato.meses });

function JanelaPreencher(props) {
  const { retrato, hoje, janela, envio, abrir, fechar, conectado, pessoas, voltarRef } = props;
  const agora = acharVez(retrato, janela.id);
  const vista = React.useRef(agora); // se a conta sumir enquanto a janela está aberta, ela continua com o que mostrava
  if (agora.ocorrencia && agora.mes) vista.current = agora;
  const { ocorrencia: o, conta, mes, lancamento } = vista.current;
  const campo = useCentavos();
  const [quemPagou, setQuemPagou] = React.useState(null);
  const padraoRef = React.useRef(null); // quem costuma pagar, como estava ao abrir: o que já foi salvo não muda a escolha
  padraoRef.current ??= o && (pessoas.todas.some(p => p.id === o.quem_paga) ? o.quem_paga : props.eu);
  const pago = quemPagou ?? padraoRef.current;
  const [enviados, setEnviados] = React.useState([]); // [{ valor, pago }]
  const [tirou, setTirou] = React.useState(false); // "Não teve este mês", sem resposta
  const formRef = React.useRef(null);
  formRef.current = pago;
  const salvo = preenchimentoMeu({ enviados, lancamento: agora.lancamento, eu: props.eu }) ? agora.lancamento : null;
  const foiTirada = tirou && Boolean(agora.ocorrencia?.dispensada);
  const naoTeve = janela.passo === 'naoTeve';
  const pronto = (acao, situacao, extra) => { props.avisar(textoDaResposta(acao, { situacao }, { ...doContexto(props, conta, mes), ...extra }).texto, 'ok'); fechar(); };
  React.useEffect(() => {
    if (!salvo) return;
    if (!correcaoDoPreenchimento({ lancamento: salvo, valor: campo.agora(), pago })) pronto('casa_preencher', 'preenchida');
    else { envio.limpar(); if (naoTeve) abrir({ ...janela, passo: undefined }); }
  }, [salvo?.id, salvo?.versao]);
  React.useEffect(() => { if (foiTirada) { if (naoTeve || !campo.centavos) pronto('casa_conta_encerrar', 'salvo', { alcance: 'este' }); else envio.limpar(); } }, [foiTirada]);
  // O banco disse que já estava preenchida, e foi por esta janela: vale o recado de baixo, que diz o que falta.
  React.useEffect(() => { if (salvo && envio.recado?.recarregar) envio.limpar(); }, [salvo, envio.recado]);
  const perguntando = janela.passo === 'sair', semPasso = () => abrir({ ...janela, passo: undefined });
  const digitou = campo.centavos > 0 && !salvo && !lancamento && !envio.enviando;
  useSegurarSaida(digitou);
  const sair = () => (janela.passo ? semPasso() : digitou ? abrir({ ...janela, passo: 'sair' }) : fechar());
  React.useEffect(() => { if (voltarRef) voltarRef.current = sair; });
  if (!o || !mes) return null;
  const contexto = doContexto(props, conta, mes);
  const ehAgora = mes.inicio <= hoje && hoje <= mes.fim && mes.meta_centavos != null;
  const contaCom = mais => contaDaCasa({ mes: { ...mes, ...pessoasDoMes(mes, retrato.membros) }, hoje, ocorrencias: doMes(retrato.ocorrencias, mes.id),
    lancamentos: [...doMes(retrato.lancamentos, mes.id).filter(l => !mais || l.ocorrencia_id !== o.id), ...(mais ? [mais] : [])] });
  const antes = ehAgora ? contaCom(null) : null, depois = antes && campo.centavos ? contaCom({ ocorrencia_id: o.id, valor_centavos: campo.centavos, pago_por: pago, dia: hoje }) : null;
  const textos = { ...textosDoPreencher({ valor: campo.centavos, previsto: o.previsto_centavos, hojeDa: antes?.hojeDa ?? null, novo: depois?.hojeDa ?? null, resta: depois?.livre <= 0, descricao: o.descricao, mes: nomeDoMes(mes) }),
    ...(lancamento && !salvo && { depois: null }) }; // de outra pessoa: o "Hoje dá" já conta com ele
  const velho = (situacao, extra) => ({ ...textoDaResposta('casa_preencher', { situacao, ...extra }, contexto), tom: 'aviso' });
  const parado = !agora.ocorrencia ? velho('sumiu') : lancamento && !salvo ? velho('ja_preenchida', { lancamento }) : mes.estado !== 'aberto' ? velho('mes_fechado') : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_preencher') } : null;
  async function confirmar() {
    const valor = campo.agora();
    if (!valor) return envio.mostrar({ tom: 'erro', texto: 'Digite o valor.' });
    if (parado) return;
    const mexeu = () => campo.agora() !== valor || formRef.current !== pago; // enquanto a resposta vinha
    const correcao = salvo && correcaoDoPreenchimento({ lancamento: salvo, valor, pago });
    if (salvo && !correcao) return pronto('casa_preencher', 'preenchida');
    const r = correcao
      ? await envio.enviar('casa_conta_mudar', { p_ocorrencia: o.id, p_versao: o.versao, p_versao_conta: conta.versao, p_alcance: 'este', p_dados: correcao }, contexto, mexeu)
      : await envio.enviar('casa_preencher', { p_ocorrencia: o.id, p_versao: o.versao, p_valor: valor, p_pago_por: pago, p_data: null }, contexto, mexeu);
    if (!r) return;
    const chegou = !r.manter;
    if (chegou && !mexeu()) return fechar();
    if (chegou) envio.mostrar(SEM_CONFIRMAR); // até a leitura mostrar o que ficou
    // O app repete sozinho o pedido que ficou sem resposta: o banco diz então que já estava preenchida, e pode ter sido por ele.
    if (chegou || [...SEM_RESPOSTA, 'ja_preenchida'].includes(r.r.situacao)) setEnviados(lista => [...lista, { valor, pago }]);
  }
  async function tirar() {
    const r = await envio.enviar('casa_conta_encerrar', { p_ocorrencia: o.id, p_versao: o.versao, p_versao_conta: conta.versao, p_alcance: 'este' }, { ...contexto, alcance: 'este' });
    if (r && !r.manter) fechar(); else if (r && SEM_RESPOSTA.includes(r.r.situacao)) setTirou(true);
  }
  const nota = salvo ? correcaoDoPreenchimento({ lancamento: salvo, valor: campo.centavos, pago }) && textoDoPreenchido({ lancamento: salvo, quem: salvo.pago_por === props.eu ? 'você' : pessoas.de(salvo.pago_por).nome }) : foiTirada ? NAO_TEVE_SALVO : null;
  const recado = <Recado recado={parado ?? envio.recado ?? (nota && { tom: 'aviso', texto: nota })} id="motivo-do-preencher" />;
  const corrigir = lancamento && !salvo && mes.estado === 'aberto' && conectado && <Botao tipo="secundario" onClick={() => abrir({ nome: 'conta', id: o.id })}>Corrigir</Botao>;
  if (naoTeve) {
    const t = textosDeNaoTeve({ descricao: o.descricao, mes, previsto: o.previsto_centavos });
    return (
      <Janela key="naoTeve" titulo={t.titulo} onFechar={() => abrir({ ...janela, passo: undefined })} rodape={
        <>{recado}{corrigir}<Botao data-foco-inicial onClick={() => abrir({ ...janela, passo: undefined })}>Voltar</Botao>
          <Botao tipo="secundario" desligado={Boolean(parado)} enviando={envio.enviando && 'Tirando…'} descricao={parado ? 'motivo-do-preencher' : undefined} onClick={tirar} style={parado ? undefined : VERMELHO}>Não teve este mês</Botao></>
      }><p style={{ fontSize: T.fTexto, lineHeight: '24px' }}>{t.texto}</p></Janela>
    );
  }
  return (
    <Janela key="valor" titulo={textos.pergunta} onFechar={sair} abaixo={perguntando && <PerguntaDeSair onContinuar={semPasso} onDescartar={fechar} />} onTecla={e => teclaNaJanela(e, campo, confirmar)} rodape={
      <>{recado}{corrigir}<Botao desligado={Boolean(parado)} enviando={envio.enviando && 'Confirmando…'} descricao={parado ? 'motivo-do-preencher' : undefined} onClick={confirmar}>{salvo ? 'Corrigir valor' : 'Confirmar valor'}</Botao></>
    }>
      <CampoDeCentavos campo={campo} rotulo={textos.pergunta} gasto onConfirmar={confirmar} />
      <div role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', minHeight: 72, margin: '12px 0', padding: '12px 16px', borderRadius: T.rM, background: T.marcaClara }}>
        {textos.diferenca ? (
          <div><div style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.marcaTexto }}>{textos.diferenca.charAt(0).toUpperCase() + textos.diferenca.slice(1)}</div>{textos.depois && <div style={{ fontSize: T.fPeq, lineHeight: '20px' }}>{textos.depois}</div>}</div>
        ) : <><span style={{ fontSize: T.fTexto, lineHeight: '20px' }}>Previsto: <strong>{reais(o.previsto_centavos)}</strong></span><button type="button" onClick={e => { campo.por(o.previsto_centavos); e.currentTarget.closest('dialog')?.querySelector('[data-foco-inicial]')?.focus({ preventScroll: true }); }} style={{ ...LINK, padding: 0, marginLeft: 'auto' }}>Usar este valor</button></>}
      </div>
      <EscolhaDePessoa rotulo="Quem pagou?" todas={pessoas.todas} valor={pago} onMudar={setQuemPagou} />
      {!salvo && !foiTirada && <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}><button type="button" onClick={() => abrir({ ...janela, passo: 'naoTeve' })} style={{ ...LINK, padding: 0 }}>Não teve este mês</button></div>}
    </Janela>
  );
}

// ─── O formulário da conta ──────────────────────────────────────────────────
const PARA_CONTAS = ['aluguel', 'luz', 'agua', 'internet', 'faxina', 'assinaturas', 'educacao', 'saude', 'outros'];
const TODAS = [...PARA_CONTAS.slice(0, -1), ...CATS_DA_CASA.map(c => c.id).filter(id => !PARA_CONTAS.includes(id)), 'outros'];
const DE_VALOR_VARIAVEL = ['luz', 'agua'];

function ContaDaCasa(props) {
  const { retrato, hoje, eu, janela, envio, abrir, fechar, conectado, pessoas, avisar, voltarRef, onUmaVez = null } = props;
  const { formato, largura, altura } = useLayout();
  const emTela = formato === 'celular';
  // Uma conta nova que o banco já tem e que a pessoa mudou depois do toque: a mesma janela passa a corrigi-la.
  const [salva, setSalva] = React.useState(null); // { id, nota }
  const editando = Boolean(janela.id || salva);
  const agora = acharVez(retrato, salva ? idParaMudar({ id: salva.id }, retrato) : janela.id);
  // Na edição, a comparação é com o que a pessoa viu ao abrir. Se a conta mudou no caminho, o banco recusa, e a base passa a ser a nova.
  const [base, setBase] = React.useState(agora);
  const [conferir, setConferir] = React.useState(false);
  const mes = editando ? base.mes ?? mesDeHoje(retrato.meses, hoje) : mesDeHoje(retrato.meses, hoje);
  const antes = editando && base.conta ? valoresDaConta(base) : null;
  const inicial = janela.inicial ?? {};
  const [mexido, setMexido] = React.useState({}); // só o que a pessoa mudou
  const [erro, setErro] = React.useState(null);
  const [nota, setNota] = React.useState(null); // o que já está salvo, quando o formulário tem mais
  const [abertas, setAbertas] = React.useState(false); // a lista de categorias
  const campoValor = useCentavos(antes?.valor ?? inicial.valor ?? 0), campoTotal = useCentavos(antes ? 0 : inicial.valor ?? 0);
  const raiz = React.useRef(null), tituloRef = React.useRef(null);
  const idRef = React.useRef(null); // o mesmo em todo reenvio: a conta não é criada duas vezes
  const enviadosRef = React.useRef([]); // os dados de cada envio dela
  const chave = `${retrato.casa.id} ${eu}`;
  const retomadaRef = React.useRef(false); // a conta já tinha sido enviada por outra janela, que foi fechada sem resposta
  const abertaRef = React.useRef(true);
  React.useEffect(() => { abertaRef.current = true; return () => { abertaRef.current = false; }; }, []);
  const [incerto, setIncerto] = React.useState(false);
  const [encerrou, setEncerrou] = React.useState(null); // o alcance pedido, sem resposta
  const [semResposta, setSemResposta] = React.useState(null); // os dados de uma mudança que pode ter chegado
  const categoriaInicial = inicial.categoria ?? null;
  const padrao = antes ?? { tipo: inicial.tipo ?? 'mes', categoria: categoriaInicial, descricao: inicial.descricao ?? (categoriaInicial ? getCat(categoriaInicial).label : ''), dia: inicial.dia ?? Number(hoje.slice(8)), quemPaga: inicial.quemPaga ?? eu };
  const v = { parcelas: 10, inicial: 1, jaEntra: true, ...padrao, ...mexido };
  const parcelada = editando ? Boolean(base.conta?.parcelas) : v.tipo === 'parcelada';
  const variavel = editando ? Boolean(base.conta?.variavel) : !parcelada && (mexido.variavel ?? DE_VALOR_VARIAVEL.includes(v.categoria));
  const por = novo => { setErro(null); setMexido(m => ({ ...m, ...novo })); };
  const comValor = () => ({ ...v, parcelada, variavel, valor: campoValor.agora(), total: campoTotal.agora() });
  // Uma compra parcelada recém-salva se corrige pelo total, que foi o que a pessoa digitou.
  const peloTotal = Boolean(salva) && parcelada;
  const mudancasDe = form => {
    const m = mudancasDaConta(antes, form);
    return peloTotal && form.total > 0 && form.total !== base.conta.total_centavos ? { dados: { ...m.dados, total_centavos: form.total }, mudou: true, soODia: false, comDia: m.comDia } : m;
  };
  const mudancas = antes && mudancasDe({ ...v, valor: campoValor.centavos, total: campoTotal.centavos });
  // `digitado`: o que veio do formulário de lançar também se perderia
  const porSalvar = editando ? Boolean(mudancas?.mudou) : Boolean(inicial.digitado) || Object.keys(mexido).some(k => k !== 'tipo') || (campoValor.centavos > 0 && !campoValor.intocado) || campoTotal.centavos > 0;
  useSegurarSaida(porSalvar);
  const contexto = doContexto(props, base.conta, mes);
  const comValorRef = React.useRef(comValor), mexeuRef = React.useRef(null); // o formulário de agora, para quem espera uma resposta
  comValorRef.current = comValor;

  React.useEffect(() => { if (emTela) tituloRef.current?.focus({ preventScroll: true }); }, []);
  // A pergunta "Descartar?" some com o foco dentro: ele volta para onde estava
  const perguntando = janela.passo === 'sair', deOndeRef = React.useRef(null);
  React.useLayoutEffect(() => {
    if (!perguntando && deOndeRef.current) (raiz.current?.contains(deOndeRef.current) ? deOndeRef.current : raiz.current?.querySelector('[data-campo] input') ?? tituloRef.current)?.focus({ preventScroll: true });
    if (!perguntando) deOndeRef.current = null;
  }, [perguntando]);
  React.useEffect(() => {
    const acabou = () => { avisar(textoDaResposta('casa_conta_encerrar', { situacao: 'salvo' }, { ...contexto, alcance: encerrou }).texto, 'ok'); fechar(); };
    if (conferir && encerrou && !agora.conta) return acabou();
    if (!conferir || !agora.conta || (agora.conta.versao === base.conta.versao && agora.ocorrencia?.versao === base.ocorrencia?.versao)) return;
    if (encerrou && (agora.conta.ultima_competencia !== base.conta.ultima_competencia || (agora.ocorrencia?.dispensada && !base.ocorrencia?.dispensada))) return acabou();
    setEncerrou(null);
    if (campoValor.intocado || (!semResposta && campoValor.centavos === antes.valor)) campoValor.por(valoresDaConta(agora).valor);
    setBase(agora);
    setConferir(false);
    if (!semResposta) return;
    setSemResposta(null);
    if (!mudancaChegou({ dados: semResposta, vez: agora })) return;
    // A mudança anterior valeu. Se o formulário é ela, acabou; senão, o que falta continua aqui.
    if (!mudancasDaConta(valoresDaConta(agora), comValor()).mudou && !(peloTotal && campoTotal.agora() !== agora.conta.total_centavos)) { avisar('Conta salva.', 'ok'); fechar(); return; }
    abrir({ ...janela, passo: undefined });
    setNota(MUDANCA_SALVA);
  }, [conferir, retrato]);
  // Sem resposta, a conta pode ter chegado: se ela aparecer na lista, está salva.
  const nova = incerto ? retrato.contas.find(c => c.id === idRef.current) : null;
  React.useEffect(() => {
    if (!nova) return;
    setIncerto(false);
    contasEnviadas.tirar(chave, nova.id);
    const { igual, fixo } = contaQueChegou({ enviados: enviadosRef.current, conta: nova, dados: dadosDaConta({ ...comValor(), competencia: comeco.competencia }) });
    if (igual && retomadaRef.current) {
      abrir({ nome: 'conta', id: idParaMudar(nova, retrato), ...(janela.de && { de: janela.de }) });
      return envio.mostrar({ tom: 'aviso', texto: textoDaContaRepetida(nova) });
    }
    if (igual) { avisar(textoDaResposta('casa_conta_criar', { situacao: 'criada' }, contexto).texto, 'ok'); fechar(); return; }
    const vez = acharVez(retrato, idParaMudar(nova, retrato)), eraParcelada = parcelada;
    setMexido({ categoria: v.categoria, descricao: v.descricao, dia: v.dia, quemPaga: v.quemPaga, tipo: nova.parcelas ? 'parcelada' : 'mes', jaEntra: v.jaEntra, ...(nova.parcelas && { parcelas: nova.parcelas, inicial: nova.parcela_inicial }) });
    if (nova.parcelas) { campoValor.por(valoresDaConta(vez).valor); if (!eraParcelada) campoTotal.por(nova.total_centavos); }
    else if (eraParcelada) campoValor.por(valoresDaConta(vez).valor);
    setBase(vez);
    setSalva({ id: nova.id });
    setNota(textoDaContaSalva({ conta: nova, fixo }));
    abrir({ ...janela, passo: undefined });
    // Um campo que saiu da tela levaria o foco junto.
    requestAnimationFrame(() => { if (semFoco()) (raiz.current?.querySelector('[data-campo] input') ?? tituloRef.current)?.focus({ preventScroll: true }); });
  }, [nova]);

  const sair = () => { if (janela.passo) abrir({ ...janela, passo: undefined }); else if (porSalvar) { deOndeRef.current = document.activeElement; abrir({ ...janela, passo: 'sair' }); } else fechar(); };
  React.useEffect(() => { if (voltarRef) voltarRef.current = sair; });

  const comeco = comecoDaConta({ dia: v.dia, mes, hoje, jaEntra: v.jaEntra });
  mexeuRef.current = () => JSON.stringify(dadosDaConta({ ...comValor(), competencia: comeco.competencia }));
  const sumiu = editando && !agora.conta;
  const fechou = editando && agora.mes && agora.mes.estado !== 'aberto';
  const parado = sumiu ? textoDaResposta('casa_conta_mudar', { situacao: 'sumiu' }, contexto) : fechou ? textoDaResposta('casa_conta_mudar', { situacao: 'mes_fechado' }, contexto)
    : !conectado ? { tom: 'aviso', texto: textoSemInternet(editando ? 'casa_conta_mudar' : 'casa_conta_criar') } : null;
  const recado = parado ? { ...parado, tom: 'aviso' } : envio.recado ?? (nota && { tom: 'aviso', texto: nota });

  function salvar() {
    if (parado) return;
    const form = comValor();
    const falta = peloTotal && !form.total ? { campo: 'total', texto: 'Digite o valor total da compra.' } : faltaNaConta({ ...form, editando });
    if (falta) {
      setErro(falta);
      if (falta.campo === 'categoria') setAbertas(true);
      requestAnimationFrame(() => { const el = raiz.current?.querySelector(`[data-campo="${falta.campo}"]`); el?.scrollIntoView({ block: 'nearest' }); (el?.matches('input') ? el : el?.querySelector('input, button'))?.focus({ preventScroll: true }); });
      return;
    }
    if (!editando) return criar(form);
    const m = mudancasDe(form);
    if (!m.mudou && !semResposta) { if (nota) avisar('Conta salva.', 'ok'); return fechar(); }
    if (salva || !base.ocorrencia || m.soODia) return mudar('proximos');
    abrir({ ...janela, passo: 'quando' });
  }
  async function criar(form) {
    const dados = dadosDaConta({ ...form, competencia: comeco.competencia });
    const jaFoi = !idRef.current && contaJaEnviada({ enviadas: contasEnviadas.de(chave), dados });
    if (jaFoi) { retomadaRef.current = true; idRef.current = jaFoi.id; enviadosRef.current = jaFoi.dados; }
    idRef.current ??= novoId();
    const id = idRef.current;
    enviadosRef.current = [...enviadosRef.current, dados];
    contasEnviadas.guardar(chave, { id, dados: enviadosRef.current });
    const varios = enviadosRef.current.some(d => JSON.stringify(d) !== JSON.stringify(dados));
    // Se a pessoa mexeu enquanto a resposta vinha, ou se o banco já tinha outra versão dela, quem decide é a conta que está lá.
    const conferirAntes = () => mexeuRef.current() !== JSON.stringify(dados);
    const r = await envio.enviar('casa_conta_criar', { p_casa: retrato.casa.id, p_id: id, p_dados: dados }, contexto, () => varios || retomadaRef.current || conferirAntes());
    if (!r) return;
    if (SEM_RESPOSTA.includes(r.r.situacao)) return setIncerto(true);
    if (r.manter || !abertaRef.current) contasEnviadas.tirar(chave, id);
    if (!abertaRef.current) return;
    if (r.r.situacao === 'id_em_uso' || r.r.situacao === 'dados_invalidos') { idRef.current = null; enviadosRef.current = []; }
    if (r.manter) return;
    const repetida = retomadaRef.current && r.r.situacao === 'ja_existe';
    if (!varios && !repetida && !conferirAntes()) {
      contasEnviadas.tirar(chave, id);
      if (retomadaRef.current) avisar(r.texto, r.tom);
      return fechar();
    }
    envio.mostrar(SEM_CONFIRMAR); // até a leitura mostrar o que ficou
    setIncerto(true);
  }
  async function mudar(alcance) {
    const dados = peloTotal ? mudancasDe(comValor()).dados : mudancasDepoisDe({ antes, form: comValor(), enviado: semResposta });
    if (alcance === 'este') delete dados.dia;
    const enviado = JSON.stringify(comValor()), mexeu = () => JSON.stringify(comValorRef.current()) !== enviado;
    const r = await envio.enviar('casa_conta_mudar', { p_ocorrencia: base.ocorrencia?.id ?? base.conta.id, p_versao: base.ocorrencia?.versao ?? null, p_versao_conta: base.conta.versao, p_alcance: alcance, p_dados: dados }, contexto, mexeu);
    depois(r, dados, mexeu());
  }
  async function encerrar(alcance) {
    const r = await envio.enviar('casa_conta_encerrar', { p_ocorrencia: base.ocorrencia?.id ?? base.conta.id, p_versao: base.ocorrencia?.versao ?? null, p_versao_conta: base.conta.versao, p_alcance: alcance }, { ...contexto, alcance });
    if (r && SEM_RESPOSTA.includes(r.r.situacao)) setEncerrou(alcance);
    depois(r);
  }
  function depois(r, dados = null, mexeu = false) {
    if (!r) return;
    const perdida = SEM_RESPOSTA.includes(r.r.situacao);
    if (perdida || (!r.manter && mexeu)) setSemResposta(dados);
    if (r.r.situacao === 'mudou' || perdida || mexeu) setConferir(true);
    if (!r.manter && !mexeu) fechar();
  }

  if (editando && !base.conta) return emTela ? <Moldura><TituloNoPapel titulo="Conta da casa" tituloRef={tituloRef} onVoltar={fechar} /><CartaoDeAviso icone={<Icone nome="info" />} texto="Esta conta não está mais na Casa." /></Moldura>
    : <Janela titulo="Conta da casa" onFechar={fechar}><p style={{ fontSize: T.fTexto }}>Esta conta não está mais na Casa.</p></Janela>;

  // ─── Os campos ───
  const trocarCategoria = id => {
    const nomeDaAntiga = v.categoria && getCat(v.categoria).label;
    por({ categoria: id, ...((!v.descricao.trim() || v.descricao === nomeDaAntiga) && id !== 'outros' && { descricao: getCat(id).label }) });
    setAbertas(false);
    requestAnimationFrame(() => raiz.current?.querySelector('[data-campo="descricao"]')?.focus({ preventScroll: true }));
  };
  // "Todo mês" ou "Parcelada" com um valor já digitado no outro: ele vai junto. "Uma vez" leva tudo de volta ao lançamento.
  const mudarTipo = tipo => {
    if (tipo === v.tipo) return;
    const digitado = (parcelada ? campoTotal : campoValor).agora();
    if (tipo === 'vez') {
      const semNome = !v.descricao.trim() || (v.categoria && v.descricao === getCat(v.categoria).label);
      return onUmaVez({ valor: digitado, categoria: v.categoria, descricao: semNome ? '' : v.descricao.trim(), dia: inicial.data ?? null, pago_por: mexido.quemPaga ?? inicial.pagoPor ?? eu, area: inicial.area ?? 'casa' });
    }
    const para = tipo === 'parcelada' ? campoTotal : campoValor;
    if (digitado > 0 && !para.agora()) para.por(digitado);
    por({ tipo });
  };
  const chaveDoTipo = !editando && <TipoDoGasto tipo={v.tipo} comUmaVez={Boolean(onUmaVez)} desligado={incerto || Boolean(envio.enviando)} onMudar={mudarTipo} />;
  const mostraLista = abertas || !v.categoria;
  const erroDe = campo => erro?.campo === campo && <div role="alert" style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', color: T.redText }}>{erro.texto}</div>;
  const rotuloDoValor = parcelada ? 'Valor da parcela' : variavel ? base.lancamento ? `Quanto veio em ${nomeDoMes(mes).toLowerCase()}` : 'Valor previsto' : 'Valor';
  const compra = { total: campoTotal.centavos, parcelas: v.parcelas, inicial: v.inicial, primeiraCompetencia: salva ? base.conta.primeira_competencia : comeco.competencia, dia: v.dia, casaDesde: retrato.meses.map(m => m.inicio).sort()[0] };
  const duas = !emTela && !janela.id && largura >= 1000;
  // Em janela baixa o formulário cabe sem rolar: tudo mais junto, e primeiro só a categoria; o resto aparece quando ela é escolhida.
  const junto = duas && altura < 760;
  const soCategoria = junto && !v.categoria;
  const dia = <Contador rotulo="Dia do mês" antes="Dia" valor={v.dia} min={1} max={31} onMudar={n => por({ dia: n })} />;
  const campos = (
    <div ref={raiz} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: junto ? 12 : 16, minWidth: 0 }}>
      {editando && <p style={NOTA}>{parcelada ? `Parcelada em ${base.conta.parcelas}${base.ocorrencia ? `. Esta é a ${base.ocorrencia.parcela}ª.` : '.'}` : variavel ? 'Todo mês. O valor muda.' : 'Todo mês, com o mesmo valor.'}</p>}

      <div>
        <label htmlFor="nome-da-conta" style={{ ...ROTULO, display: 'block' }}>O que é?</label>
        {v.categoria && (
          <div className="campo" style={{ minHeight: 52, padding: '0 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', borderRadius: T.rM, border: `1px solid ${erro?.campo === 'descricao' ? T.redText : T.campo}`, background: T.card, outlineOffset: -2 }}>
            <Emoji tamanho={T.fTela}>{getCat(v.categoria).emoji}</Emoji>
            <input id="nome-da-conta" data-campo="descricao" data-foco-inicial={!emTela && editando ? true : undefined} className="campo-interno" value={v.descricao} maxLength={200} autoComplete="off" placeholder="Nome da conta" enterKeyHint="next" onChange={e => por({ descricao: e.target.value })}
              style={{ flex: '1 1 100px', minWidth: 0, height: 48, padding: 0, border: 'none', background: 'none', fontFamily: T.font, fontSize: T.fTexto, color: T.text }} />
            <button type="button" aria-expanded={mostraLista} aria-label="Trocar a categoria" onClick={() => setAbertas(a => !a)} style={{ ...LINK, padding: 0 }}>Trocar</button>
          </div>
        )}
        {mostraLista && <div data-campo="categoria" style={{ marginTop: v.categoria ? 8 : 0 }}><Categorias ids={abertas ? TODAS : PARA_CONTAS} escolhida={v.categoria} onEscolher={trocarCategoria} />{!abertas && <button type="button" onClick={() => setAbertas(true)} style={{ ...LINK, padding: 0 }}>Mais categorias</button>}</div>}
        {erroDe('categoria')}{erroDe('descricao')}
      </div>

      {!soCategoria && <>
      {!editando && !parcelada && (
        <div>
          <div id="como-e-o-valor" style={ROTULO}>O valor</div>
          <div role="group" aria-labelledby="como-e-o-valor" style={{ display: 'grid', gridTemplateColumns: duas ? '1fr 1fr' : 'minmax(0, 1fr)', gap: duas ? 12 : 8 }}>
            <CartaoDeOpcao titulo="É sempre igual" texto={duas ? 'Entra sozinha.' : 'Entra sozinha na conta do mês.'} {...(junto && { style: { padding: 12 } })} escolhido={!variavel} onClick={() => por({ variavel: false })} />
            <CartaoDeOpcao titulo="Muda todo mês" texto={duas ? 'O app pede no dia.' : 'O app pede o valor quando chega o dia.'} {...(junto && { style: { padding: 12 } })} escolhido={variavel} onClick={() => por({ variavel: true })} />
          </div>
        </div>
      )}

      {peloTotal ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(136px, 1fr))', gap: 12 }}>
          <div data-campo="total"><div id="total-da-compra" style={ROTULO}>Valor total da compra</div><CampoEmLinha campo={campoTotal} idDoRotulo="total-da-compra" erro={erro?.campo === 'total'} />{erroDe('total')}</div>
          {dia}
        </div>
      ) : parcelada && !editando ? (
        <>
          <div data-campo="total"><div id="total-da-compra" style={ROTULO}>Valor total da compra</div><CampoEmLinha campo={campoTotal} idDoRotulo="total-da-compra" erro={erro?.campo === 'total'} />{erroDe('total')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(136px, 1fr))', gap: 12 }}>
            <Contador rotulo="Parcelas" valor={v.parcelas} min={2} max={120} onMudar={n => por({ parcelas: n, ...(v.inicial > n && { inicial: n }) })} />
            <Contador rotulo="Começar na parcela" valor={v.inicial} min={1} max={v.parcelas} onMudar={n => por({ inicial: n })} />
            <div style={{ gridColumn: emTela ? '1 / -1' : 'auto', minWidth: 0 }}>{dia}</div>
          </div>
        </>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(136px, 1fr))', gap: 12 }}>
          <div data-campo="valor"><div id="valor-da-conta" style={ROTULO}>{rotuloDoValor}</div><CampoEmLinha campo={campoValor} idDoRotulo="valor-da-conta" erro={erro?.campo === 'valor'} />{erroDe('valor')}</div>
          {dia}
        </div>
      )}

      {!editando && comeco.passou && (
        <div>
          <div id="ja-entra" style={ROTULO}>{comeco.pergunta}</div>
          <div role="group" aria-labelledby="ja-entra" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {[[true, comeco.sim], [false, comeco.nao]].map(([sim, texto]) => (
              <button key={texto} type="button" aria-pressed={v.jaEntra === sim} onClick={() => por({ jaEntra: sim })} style={{ flex: '1 1 120px', minHeight: 52, padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', borderRadius: T.rM, cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: v.jaEntra === sim ? 700 : 500, color: T.text,
                background: v.jaEntra === sim ? T.marcaClara : T.card, boxShadow: v.jaEntra === sim ? T.contorno : `inset 0 0 0 1px ${T.borda}` }}>{texto}{v.jaEntra === sim && <span style={{ display: 'flex', color: T.marcaTexto }}><Icone nome="ok" tamanho={20} /></span>}</button>
            ))}
          </div>
        </div>
      )}

      <EscolhaDePessoa rotulo={parcelada || base.lancamento ? 'Quem paga?' : 'Quem costuma pagar?'} todas={pessoas.todas} valor={v.quemPaga} onMudar={id => por({ quemPaga: id })} />
      {editando && !parado && <div><button type="button" onClick={() => abrir({ ...janela, passo: 'encerrar' })} style={{ ...LINK, padding: 0, color: T.redText }}>Tirar do mês ou encerrar</button></div>}
      </>}
    </div>
  );

  const soODia = editando && mudancas?.soODia;
  const doPe = <><strong role="status" style={{ fontWeight: 700, color: T.text }}>{soODia && textoDoDiaNovo({ meses: retrato.meses })}</strong>{!soODia && fraseDaConta({ descricao: v.descricao, dia: v.dia, variavel, parcelada })}</>;
  const rotuloDeSalvar = editando ? 'Salvar alterações' : 'Salvar na Casa';
  const enviando = !['quando', 'encerrar'].includes(janela.passo) && envio.enviando && 'Salvando…';
  const pergunta = janela.passo === 'sair' && (
    <PerguntaDeSaida texto={editando ? 'Descartar as alterações?' : 'Descartar esta conta?'} emJanela={!emTela} role="alert">
      <button type="button" autoFocus onClick={() => abrir({ ...janela, passo: undefined })} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={fechar} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
  const resumo = !janela.id && parcelada && <ResumoDaParcela compra={compra} />;
  const janelas = editando && (
    <>
      {janela.passo === 'quando' && <JanelaQuandoVale {...{ base, antes, mes, retrato, envio, recado, parado, dados: mudancas.dados }} nome={v.descricao.trim() || base.conta.descricao} categoria={v.categoria} onFechar={sair} onEscolher={mudar} />}
      {janela.passo === 'encerrar' && <JanelaEncerrar {...{ base, mes, retrato, envio, recado, parado }} onFechar={sair} onEscolher={encerrar} />}
    </>
  );
  if (emTela) {
    return (
      <div className="fade-in" style={{ flex: 1, minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
        {pergunta && <div style={{ position: 'sticky', top: 0, zIndex: 3 }}>{pergunta}</div>}
        <Moldura>
          <TituloNoPapel titulo="Conta da casa" tituloRef={tituloRef} onVoltar={sair} junto={Boolean(chaveDoTipo)} noLugar={chaveDoTipo} />
          <Card style={{ ...FOLHA, padding: 20 }}>{campos}</Card>
          {resumo && <div style={{ marginTop: 16 }}>{resumo}</div>}
        </Moldura>
        <Guarda naPagina chave={editando}><PeDaTela texto={parado ? null : doPe} recado={janela.passo ? null : recado}>
          <Botao desligado={Boolean(parado)} enviando={enviando} onClick={salvar} style={{ flex: '1 1 0' }}>{rotuloDeSalvar}</Botao>
        </PeDaTela></Guarda>
        {janelas}
      </div>
    );
  }
  return (
    <>
      <Janela titulo="Conta da casa" aoLado={chaveDoTipo} largura={duas ? 920 : 560} onFechar={sair} abaixo={pergunta} rodape={
        <>
          {!janela.passo && <Recado recado={recado} id="motivo-da-conta" />}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: '8px 16px' }}>
            {!recado && <span style={{ ...NOTA, flex: '1 1 120px' }}>{doPe}</span>}
            <Botao tipo="texto" onClick={sair}>Cancelar</Botao>
            <Botao desligado={Boolean(parado)} enviando={enviando} descricao={parado ? 'motivo-da-conta' : undefined} onClick={salvar} style={{ minWidth: 220 }}>{rotuloDeSalvar}</Botao>
          </div>
        </>
      }>
        {duas ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.32fr) minmax(0, 1fr)', gap: 28 }}>{campos}<ListaDasVezes {...{ junto, compra, parcelada, variavel, valor: campoValor.centavos }} /></div>
          : <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>{campos}{resumo}</div>}
      </Janela>
      {janelas}
    </>
  );
}

// − e +, e o número no meio também se digita.
function Contador({ rotulo, antes = null, valor, min, max, onMudar }) {
  const id = React.useId();
  const [texto, setTexto] = React.useState(null); // o que está sendo digitado; `null` mostra o valor
  const dentro = n => Math.max(min, Math.min(max, n));
  const passo = n => { setTexto(null); onMudar(dentro(valor + n)); };
  const botao = (nome, dito, n, parado) => (
    <button type="button" aria-label={dito} aria-disabled={parado || undefined} onClick={() => passo(n)} style={{ width: T.toque, height: 48, flexShrink: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', borderRadius: T.rP, background: 'none', color: parado ? T.textSec : T.marcaTexto, cursor: parado ? 'default' : 'pointer', outlineOffset: -4 }}><Icone nome={nome} tamanho={20} /></button>
  );
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={id} style={{ ...ROTULO, display: 'block' }}>{rotulo}</label>
      <div className="campo" style={{ height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: T.rM, border: `1px solid ${T.campo}`, background: T.card, outlineOffset: -2 }}>
        {botao('menos', `${rotulo}: menos um`, -1, valor <= min)}
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, fontSize: T.fTexto, color: T.text }}>
          {antes && <span aria-hidden="true">{antes}</span>}
          <input id={id} className="campo-interno" inputMode="numeric" autoComplete="off" value={texto ?? valor} onFocus={e => e.target.select()}
            onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 3); setTexto(t); if (Number(t) >= min && Number(t) <= max) onMudar(Number(t)); }}
            onBlur={() => { if (texto) onMudar(dentro(Number(texto))); setTexto(null); }}
            onKeyDown={e => { const n = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (n) { e.preventDefault(); passo(n); } }}
            style={{ width: `${Math.max(1, String(texto ?? valor).length) + 0.5}ch`, minWidth: 0, height: 44, padding: 0, border: 'none', background: 'none', textAlign: antes ? 'left' : 'center', fontFamily: T.font, fontSize: 'inherit', color: 'inherit' }} />
        </span>
        {botao('mais', `${rotulo}: mais um`, 1, valor >= max)}
      </div>
    </div>
  );
}

function ResumoDaParcela({ compra }) {
  const t = textosDaParcela(compra);
  if (!t) return null;
  return (
    <div role="status" style={{ padding: 16, borderRadius: T.rM, background: T.marcaClara, fontSize: T.fPeq, lineHeight: '20px', color: T.text }}>
      <div style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.marcaTexto }}>{t.titulo}</div>
      <div>{t.entram}</div>{t.antes && <div>{t.antes}</div>}
    </div>
  );
}

// No computador, ao lado do formulário: cada vez que a conta entra. Compra longa mostra o começo e diz até quando vai.
function ListaDasVezes({ junto, compra, parcelada, variavel, valor }) {
  const semTotal = parcelada && !resumoDaParcela(compra); // sem o total, os meses já aparecem
  const r = parcelada ? resumoDaParcela(semTotal ? { ...compra, total: compra.parcelas * 100 } : compra) : null;
  const [ano, mes] = compra.primeiraCompetencia.split('-').map(Number);
  const nomeDe = dia => nomeDoMes({ inicio: `${dia.slice(0, 8)}01`, fim: `${dia.slice(0, 8)}28` });
  const caixa = { padding: 20, borderRadius: T.rM, background: T.bgSuave, border: T.border, display: 'flex', flexDirection: 'column', minWidth: 0 };
  const titulo = t => <div style={{ marginBottom: 8, fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.marcaTexto }}>{t}</div>;
  const linha = (chave, numero, nome, fim, destaque, apagada) => (
    <div key={chave} style={{ flex: '1 1 auto', minHeight: 36, maxHeight: 52, margin: '0 -8px', padding: '0 8px', display: 'flex', alignItems: 'center', gap: 12, borderRadius: T.rP, background: destaque ? T.marcaClara : 'none', fontSize: T.fTexto, lineHeight: '20px' }}>
      <span style={{ minWidth: 72, fontSize: T.fPeq, fontWeight: destaque ? 700 : 400, color: T.textSec }}>{numero}</span><span style={{ fontWeight: destaque ? 700 : 500 }}>{nome}</span>
      <span style={apagada ? { ...NOTA, marginLeft: 'auto' } : VALOR}>{fim}</span>
    </div>
  );
  if (parcelada) {
    const antes = r.lista.filter(p => p.antes), daCasa = r.lista.filter(p => !p.antes);
    const longa = r.lista.length > (junto ? 9 : 12), cabem = junto ? 7 : 8;
    const mostra = longa ? [...antes.slice(-2), ...daCasa.slice(0, cabem - (junto ? Math.min(2, antes.length) : 0))] : r.lista;
    const resto = r.lista.length - mostra.length - Math.max(0, longa ? antes.length - 2 : 0);
    return (
      <div style={caixa}>
        {titulo(semTotal ? `${compra.parcelas} parcelas` : textosDaParcela(compra).titulo)}
        {mostra.map(p => linha(p.parcela, `${p.parcela} de ${compra.parcelas}`, nomeDe(p.dia), p.antes ? (p.dia >= compra.casaDesde ? 'mês fechado' : 'antes da Casa') : semTotal ? '' : reais(p.valor), p === daCasa[0], p.antes))}
        {resto > 0 && <p style={{ ...NOTA, padding: '8px 0' }}>E mais {resto}, até {r.ate}.</p>}
        <div style={{ marginTop: 'auto', paddingTop: 12, display: 'flex', flexWrap: 'wrap', borderTop: T.border, fontSize: T.fTexto, lineHeight: '24px' }}><span>{r.quantas === 1 ? 'Entra na Casa' : 'Entram na Casa'}</span><span style={{ ...VALOR, fontWeight: 800 }}>{semTotal ? `${r.quantas} ${r.quantas === 1 ? 'parcela' : 'parcelas'}` : reais(r.soma)}</span></div>
      </div>
    );
  }
  const vezes = ocorrenciasNoPeriodo({ dia: compra.dia, primeira_competencia: compra.primeiraCompetencia, valor_centavos: valor }, { inicio: `${compra.primeiraCompetencia}-01`, fim: `${ano + (mes > 4 ? 1 : 0)}-${String((mes + 7) % 12 + 1).padStart(2, '0')}-28` }).slice(0, 8);
  return (
    <div style={caixa}>
      {titulo(valor ? `${reais(valor)} todo mês${variavel ? ', previsto' : ''}` : 'As próximas vezes')}
      {vezes.map((o, i) => linha(o.competencia, `Dia ${Number(o.dia.slice(8))}`, nomeDe(o.dia), valor ? reais(o.valor) : '', i === 0, false))}
      <p style={{ ...NOTA, marginTop: 'auto', paddingTop: 12, borderTop: T.border }}>{variavel ? 'O previsto fica separado até você preencher o valor que veio.' : 'Continua assim até alguém encerrar a conta.'} Metade de cada um, como todo gasto da casa.</p>
    </div>
  );
}

// ─── Quando vale ────────────────────────────────────────────────────────────
// O último mês fechado em que esta conta entrou: a janela diz que ele não muda.
function fechadoAntes({ meses, ocorrencias }, conta, mes) {
  const dela = new Set(ocorrencias.filter(o => o.conta_id === conta.id).map(o => o.mes_id));
  return meses.filter(m => m.estado !== 'aberto' && m.inicio < mes.inicio && dela.has(m.id)).sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0] ?? null;
}

// `opcoes`: [{ alcance, nome, texto, pode }], na ordem em que aparecem. O foco abre na primeira que se pode tocar.
function Escolhas({ titulo, topo, opcoes, fechado, envio, recado, parado, onFechar, onEscolher }) {
  const [tocada, setTocada] = React.useState(null);
  const primeira = opcoes.find(o => o.pode !== false);
  return (
    <Janela titulo={titulo} onFechar={onFechar}>
      <div style={{ display: 'grid', gap: 12 }}>
        {topo}
        <Recado recado={recado} />
        {opcoes.map(o => (
          <CartaoDeOpcao key={o.alcance} data-foco-inicial={o === primeira || undefined} titulo={envio.enviando && tocada === o.alcance ? 'Só um instante…' : o.nome} texto={o.texto}
            desligado={o.pode === false || Boolean(parado) || Boolean(envio.enviando)} onClick={() => { setTocada(o.alcance); onEscolher(o.alcance); }} />
        ))}
        {fechado && <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', ...NOTA }}><Icone nome="cadeado" tamanho={20} />{fechado}</div>}
      </div>
    </Janela>
  );
}
const Assunto = ({ categoria, titulo, texto }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Emoji tamanho={T.fTela}>{getCat(categoria).emoji}</Emoji><div style={{ minWidth: 0 }}><div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', overflowWrap: 'anywhere' }}>{titulo}</div>{texto && <div style={{ fontSize: T.fTexto, lineHeight: '20px' }}>{texto}</div>}</div></div>
);

function JanelaQuandoVale({ base, antes, mes, retrato, dados, nome, categoria, ...resto }) {
  const { conta, lancamento } = base;
  const textos = textosDeQuandoVale({ dados, antes, mes, parcelada: Boolean(conta.parcelas), variavel: conta.variavel, preenchida: Boolean(lancamento), ultimo: ultimoMes(retrato.meses), fechado: fechadoAntes(retrato, conta, mes) });
  const opcoes = [{ alcance: 'este', nome: 'Só este mês', texto: textos.soEste, pode: textos.soEstePode }, { alcance: 'proximos', nome: 'Este e os próximos', texto: textos.proximos }];
  return <Escolhas {...resto} titulo="Quando vale a mudança?" opcoes={opcoes} fechado={textos.fechado} topo={<Assunto categoria={categoria} titulo={`${nome}, em ${nomeDoMes(mes).toLowerCase()}`} texto={textos.titulo} />} />;
}

function JanelaEncerrar({ base, mes, retrato, ...resto }) {
  const { conta, ocorrencia, lancamento } = base;
  const { titulo, ...textos } = textosDeEncerrar({
    descricao: conta.descricao, mes, parcelada: Boolean(conta.parcelas), entrou: lancamento?.valor_centavos ?? null, depois: saemDepois({ ocorrencia, ...retrato }), semVez: !ocorrencia,
    ultima: Boolean(ocorrencia) && (ocorrencia.parcela !== null && ocorrencia.parcela === conta.parcelas || conta.ultima_competencia !== null && conta.ultima_competencia <= ocorrencia.competencia), fechado: fechadoAntes(retrato, conta, mes),
  });
  return <Escolhas {...resto} {...textos} titulo={titulo} />;
}

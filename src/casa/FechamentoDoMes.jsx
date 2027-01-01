// Um mês da Casa: conferir, fechar, registrar o que foi passado e reabrir. O app só anota: não move dinheiro.
// As contas e as frases vêm de regrasCasa; quem envia é `executar`, e quem abre e fecha as janelas é o dono da tela (`janela`).
import React from 'react';
import {
  T, Card, CabecalhoDaFolha, CartaoDeAviso, BotaoDeAviso, Icone, NumeroGrande, TituloNoPapel,
  GRUPOS, cantosDaParte, getCat, grupoDaCategoria, novoId, parteDaBarra, porcentagem, porcentagensDosGrupos, useLayout, useSegurarSaida,
} from '../base.jsx';
import {
  cabecalhoDoMes, contasDoMes, escolhasDoFechamento, fraseDoAcerto, linhaParaEscolher, linhasDoAcerto, linhasParaDesfazer, linhaDaTransferencia,
  maioresEOutras, nomeDoMes, oQueCadaUmPagou, oQueMudou, paraOndeFoi, peDoFechamento, podeFechar, reais, textoDaResposta, textoDeDesfazer, textoSemInternet,
  textosDaMeta, textosDeReabrir, textosDoPagamento, textosDoQueMudou, valorParaCopiar, visaoDoMes,
} from '../dados/regrasCasa.js';
import { estadoDoMes } from './estadoDoMes.js';
import {
  Botao, CampoDeCentavos, CartaoCom, CartaoDeOpcao, Emoji, EtiquetaDoMes, FOLHA, LEITOR, LINK, LINK_NO_PAPEL, Moldura, NO_PE, PeDaTela, PerguntaDeSair, Pessoa, Recado, VALOR, VERMELHO,
  doMes, pessoasDaTela, teclaNaJanela, useCentavos, useAvisoNaAbertura, useDetalhes, useEnvio,
} from './pecas.jsx';
import { SEM_CONFIRMAR, SEM_RESPOSTA, acertoSemOMeu, pagamentosEnviados, pedidoValeu, textoDaOutraEscolha, textoDoPagamentoQueChegou, textoDoPago, textoDoRefeito } from './respostaPerdida.js';
import { Guarda, Janela } from './guarda.jsx';

const LANCA = 'Lendo os lançamentos deste mês…';
const NAO_LEU = 'Não deu para ler os lançamentos deste mês.';

export function FechamentoDoMes({ retrato, hoje, eu, mesId, conectado, executar, lerMes, avisar, janela = null, onJanela, voltarRef, onVoltar, onVerLancamentos, onVerContas, onAbrirMes }) {
  const { formato, largura, altura } = useLayout();
  const { membros, meses, contas, transferencias } = retrato;
  const mes = meses.find(m => m.id === mesId);
  const detalhes = useDetalhes({ retrato, mes, lerMes });
  const envio = useEnvio({ executar, avisar });
  useAvisoNaAbertura(janela, avisar);
  const tituloRef = React.useRef(null);
  React.useEffect(() => { tituloRef.current?.focus({ preventScroll: true }); }, [mesId]);
  // Fechar, reabrir ou desfazer sem resposta: se o mês mostra que valeu, está feito. O recado antigo não fica embaixo de um mês que já mudou.
  const [pedido, setPedido] = React.useState(null); // { acao, versao, id, escolha }
  const escolhaRef = React.useRef('dividir'), quandoMudar = React.useRef(null), vistoRef = React.useRef(null);
  quandoMudar.current = null;
  const desteMes = transferencias.filter(t => t.mes_id === mesId).length;
  // Um pagamento enviado sem resposta que aparece depois de a janela fechar: a pessoa fica sabendo antes de registrar outro.
  const pagando = janela?.nome === 'pagar', chave = `${mesId} ${eu}`;
  React.useEffect(() => {
    if (pagando) return;
    for (const { id, valor } of pagamentosEnviados.de(chave)) {
      if (transferencias.some(t => t.id === id)) { pagamentosEnviados.tirar(chave, id); avisar(textoDoPagamentoQueChegou(valor), 'aviso'); }
    }
  }, [transferencias, pagando, chave]);
  React.useEffect(() => quandoMudar.current?.(), [mesId, mes?.versao, mes?.estado, desteMes, pedido]);

  if (!mes) return <Moldura><TituloNoPapel titulo="Mês da Casa" tituloRef={tituloRef} onVoltar={onVoltar} /><CartaoDeAviso icone={<Icone nome="info" />} texto="Este mês não está mais na Casa." /></Moldura>;

  const nome = nomeDoMes(mes), minusculo = nome.toLowerCase();
  const { dados, falhou, tentar } = detalhes;
  const { lancamentos, ocorrencias } = dados ?? { lancamentos: [], ocorrencias: [] };
  const pessoas = pessoasDaTela(membros, eu);
  const visao = visaoDoMes({ mes, membros, eu, hoje, lancamentos, ocorrencias, transferencias });
  const titulo = mes.estado === 'aberto' && hoje > mes.fim && !mes.reaberto_em ? `Conferir ${minusculo}` : nome;
  const verLancamentos = <button type="button" onClick={() => onVerLancamentos(mes.id)} style={LINK_NO_PAPEL}>Ver lançamentos</button>;

  if (!visao) {
    return (
      <Moldura>
        <TituloNoPapel titulo={titulo} tituloRef={tituloRef} onVoltar={onVoltar} direita={verLancamentos} />
        <div style={{ maxWidth: 640 }}>
          <CartaoDeAviso icone={<Icone nome="alerta" />} titulo="A conta deste mês não fecha" texto="Há um gasto de quem não está mais na Casa. Mude quem pagou, e o acerto aparece." >
            <BotaoDeAviso principal onClick={() => onVerLancamentos(mes.id)}>Ver lançamentos</BotaoDeAviso>
          </CartaoDeAviso>
        </div>
      </Moldura>
    );
  }

  const { acerto, outro } = visao;
  const semAcerto = mes.escolha === 'sem_acerto';
  const abrir = j => { envio.limpar(); onJanela(j); };
  const pagamentos = linhasParaDesfazer({ mes, transferencias, membros, eu });
  const contexto = { eu, membros, mes: visao.mes, semAcerto };

  // Depois de uma ação, o que a pessoa vê é o mês como ficou: o foco vai para o título, porque o botão tocado muda ou some.
  function mostrarResultado() {
    envio.limpar();
    onJanela(null);
    requestAnimationFrame(() => tituloRef.current?.focus());
  }
  const marcar = (r, dados) => setPedido(r && SEM_RESPOSTA.includes(r.r.situacao) ? { versao: mes.versao, mes: mes.id, ...dados } : null);
  quandoMudar.current = () => {
    const deOutro = pedido && pedido.mes !== mes.id;
    if (pedido && !deOutro && pedidoValeu({ pedido, mes, transferencias, eu })) {
      setPedido(null);
      if (janela?.nome === 'comoFechar' && mes.escolha && mes.escolha !== escolhaRef.current) return envio.limpar(); // a pessoa trocou a escolha depois: a janela diz qual valeu
      const situacao = { casa_fechar: acerto.falta ? 'fechado' : 'quites', casa_reabrir: 'reaberto', casa_desfazer_pagamento: 'desfeito' }[pedido.acao];
      const { texto, tom } = textoDaResposta(pedido.acao, { situacao, falta: acerto.falta }, contexto);
      avisar(texto, tom);
      return mostrarResultado();
    }
    if (deOutro || (pedido && mes.versao !== pedido.versao)) setPedido(null);
    const visto = [mes.id, mes.versao, mes.estado].join();
    if (!naJanela && vistoRef.current !== null && vistoRef.current !== visto) envio.limpar();
    vistoRef.current = visto;
  };
  async function fechar(escolha = null) {
    const r = await envio.enviar('casa_fechar', { p_mes: mes.id, p_versao: mes.versao, p_pago_1: visao.pago1, p_pago_2: visao.pago2, p_escolha: escolha }, { ...contexto, semAcerto: escolha === 'sem_acerto' });
    if (!r) return;
    marcar(r, { acao: 'casa_fechar' });
    if (r.r.situacao === 'escolher' && !escolha) onJanela({ nome: 'comoFechar' });
    else if (!r.manter) mostrarResultado();
  }
  async function reabrir() {
    const r = await envio.enviar('casa_reabrir', { p_mes: mes.id, p_versao: mes.versao }, contexto);
    marcar(r, { acao: 'casa_reabrir' });
    if (r && !r.manter) mostrarResultado();
  }
  async function desfazer(id) {
    const r = await envio.enviar('casa_desfazer_pagamento', { p_mes: mes.id, p_versao: mes.versao, p_pagamento: id }, contexto);
    marcar(r, { acao: 'casa_desfazer_pagamento', id });
    if (r && !r.manter) mostrarResultado();
  }
  async function copiar() {
    const texto = valorParaCopiar(acerto.falta);
    try {
      await navigator.clipboard.writeText(texto);
      avisar(`Valor copiado: ${texto}`, 'ok');
    } catch {
      envio.mostrar({ tom: 'aviso', texto: `Não deu para copiar. O valor é ${texto}.`, detalhes: [] });
    }
  }

  const largo = formato === 'largo';
  const naJanela = janela && ['pagar', 'reabrir', 'pagamentos', 'desfazer', 'comoFechar'].includes(janela.nome);
  const comuns = { avisar, mes, visao, envio, conectado, hoje, eu, membros, transferencias, pessoas, contexto, onFechar: () => abrir(null) };

  // ─── O pé ───
  const pode = podeFechar({ mes, hoje, membros, ocorrencias, lancamentos });
  const { faltaPreencher, proximas } = contasDoMes({ ocorrencias, lancamentos, hoje });
  const faltamContas = mes.estado === 'aberto' && hoje > mes.fim && !pode.pode && visao.outro && faltaPreencher.length + proximas.length > 0;
  const passo = acerto.falta !== 0 && (acerto.falta > 0) === (visao.eu === 1);
  const seguinte = [...meses].sort((a, b) => (a.inicio < b.inicio ? -1 : 1)).find(m => m.inicio <= hoje && hoje <= m.fim && m.id !== mes.id);
  const acao = mes.estado === 'aberto' ? 'casa_fechar' : 'casa_pagar';
  const semRede = !conectado && mes.estado !== 'pago' && (mes.estado === 'fechado' || pode.pode);
  const fraseDoPe = semRede ? textoSemInternet(acao) : mes.estado === 'aberto' && !pode.pode ? pode.motivo
    : peDoFechamento({ mes, hoje, membros, eu, lancamentos, transferido: acerto.transferido });
  const noPe = NO_PE(formato);
  // O principal é sempre o mesmo botão: se a outra pessoa fecha o mês agora, o foco não se perde.
  const principal = faltamContas ? { rotulo: `Ver contas de ${minusculo}`, fazer: () => onVerContas(mes.id) }
    : mes.estado === 'aberto' ? { rotulo: mes.reaberto_em ? `Fechar ${minusculo} de novo` : `Fechar ${minusculo}`, desligado: !pode.pode || !conectado,
      enviando: !naJanela && envio.enviando === 'casa_fechar' && 'Fechando…', fazer: () => (pode.pede === 'escolha' ? abrir({ nome: 'comoFechar' }) : fechar()) }
    : mes.estado === 'fechado' ? { rotulo: 'Marcar como pago', desligado: !conectado, fazer: () => abrir({ nome: 'pagar' }) }
    : seguinte ? { rotulo: `Ver ${nomeDoMes(seguinte).toLowerCase()}`, fazer: () => onAbrirMes(seguinte.id) } : null;

  // ─── A folha ───
  const momento = mes.estado !== 'aberto' ? mes.estado : hoje <= mes.fim ? 'aberto' : pode.pede === 'escolha' ? 'dividindo' : 'conferir';
  const frase = fraseDoAcerto({ falta: acerto.falta, transferido: acerto.transferido, eu: visao.eu, outro, momento, semAcerto });
  const mudou = mes.estado === 'aberto' ? textosDoQueMudou({ mudou: oQueMudou({ mes: visao.mes, lancamentos }), membros, eu, rotuloDe: id => getCat(id).label }) : null;
  const conta = outro && visao.total > 0 ? linhasDoAcerto({ acerto, eu: visao.eu, outro, semAcerto }) : [];
  const daVez = mes.estado === 'fechado' || (mes.estado === 'pago' && pagamentos.length > 1) ? pagamentos : [];
  const larguraDaFolha = largo ? 400 : formato === 'trilho' ? 300 : Math.min(largura, 560) - 32;
  const deitada = formato === 'trilho'; // largura de tablet: a conta fica ao lado do que cada um pagou, e nada estica
  const folha = (
    <Card style={{ ...FOLHA, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <AltoDoMes {...{ mes, hoje, membros, eu, frase, visao, pessoas, deitada }} largura={larguraDaFolha - 40} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '8px 20px 12px' }}>
        {mudou && <OQueMudou mudou={mudou} pessoas={pessoas} onVerTudo={() => onVerLancamentos(mes.id)} />}
        <div style={{ flex: '1 1 auto', display: 'flex', flexDirection: deitada ? 'row' : 'column', gap: deitada ? 24 : 8, alignItems: deitada ? 'center' : 'stretch', maxHeight: deitada ? 'none' : 216 + conta.length * 72 }}>
          <QuemPagou visao={visao} pessoas={pessoas} />
          {conta.length > 0 && <BlocoDaConta conta={conta} cores={estadoDoMes(mes, hoje).cores} />}
        </div>
        {daVez.length > 0 && (
          <div style={{ marginTop: 'auto', paddingTop: 12 }}>
            {daVez.map(p => (
              <div key={p.id} style={{ minHeight: 60, padding: '8px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', borderTop: T.border }}>
                <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                  <div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', color: T.text }}>{p.titulo}</div>
                  <div style={{ fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{p.texto}</div>
                </div>
                <button type="button" aria-label={`${p.titulo}: não aconteceu`} onClick={() => abrir({ nome: 'desfazer', id: p.id })} style={{ ...LINK, marginLeft: 'auto' }}>Não aconteceu</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );

  // ─── Os cartões do computador ───
  const cadaUm = formato !== 'celular' && dados ? oQueCadaUmPagou({ mes: visao.mes, ocorrencias, lancamentos, contas }) : [];
  const destino = formato !== 'celular' && dados ? paraOndeFoi(lancamentos, id => grupoDaCategoria(id)) : null;
  const comCartoes = destino && destino.total > 0;
  const arranjo = largo && comCartoes ? arranjar({ altura, cadaUm, destino, conta: conta.length, pagamentos: daVez.length, mudou: mudou ? Math.min(3, mudou.linhas.length) + 1 : 0 }) : null;
  const pagou = comCartoes && <OQueCadaUmPagou {...{ cadaUm, minusculo, pessoas }} total={visao.total} />;
  const foi = comCartoes && <ParaOndeFoi destino={destino} meta={mes.meta_centavos} quantas={arranjo?.quantas ?? 5} />;
  const espera = formato !== 'celular' && !dados && (
    <CartaoDeAviso icone={<Icone nome={falhou ? 'alerta' : 'relogio'} />} texto={falhou ? NAO_LEU : LANCA}>{falhou && <BotaoDeAviso onClick={tentar}>Tentar de novo</BotaoDeAviso>}</CartaoDeAviso>
  );

  return (
    <div className="fade-in tela-do-fechamento" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <Moldura>
        <TituloNoPapel titulo={titulo} tituloRef={tituloRef} onVoltar={onVoltar}
          direita={mes.estado === 'aberto' ? verLancamentos : <button type="button" onClick={() => abrir({ nome: 'reabrir' })} style={LINK_NO_PAPEL}>Reabrir</button>} />
        {arranjo?.tres ? (
          <div style={{ display: 'grid', gridTemplateColumns: '400px minmax(0, 1fr) minmax(0, 1fr)', gap: 24, minHeight: `min(100dvh - 184px, ${arranjo.teto}px)` }}>{folha}{pagou}{foi}</div>
        ) : arranjo?.abaixo ? (
          <div style={{ display: 'grid', gridTemplateColumns: '440px minmax(0, 640px)', justifyContent: 'center', gap: 24 }}><div style={{ display: 'grid', alignContent: 'start', gap: 24, minWidth: 0 }}>{folha}{pagou}</div>{foi}</div>
        ) : largo && (comCartoes || espera) ? (
          <div style={{ display: 'grid', gridTemplateColumns: '400px minmax(0, 560px)', justifyContent: 'center', alignItems: 'start', gap: 24 }}>{folha}<div style={{ display: 'grid', gap: 24 }}>{comCartoes ? <>{pagou}{foi}</> : espera}</div></div>
        ) : deitada ? (
          <div style={{ display: 'grid', gap: 16 }}>{folha}{comCartoes ? <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>{pagou}{foi}</div> : espera}</div>
        ) : <div style={{ width: '100%', maxWidth: largo ? 480 : 'none', margin: '0 auto' }}>{folha}</div>}
      </Moldura>

      <Guarda naPagina chave={`${mes.id} ${mes.estado} ${mes.reaberto_em}`}><PeDaTela texto={fraseDoPe} idDoTexto="motivo-do-pe" icone={semRede ? 'semNuvem' : null} recado={!naJanela && envio.recado}>
        {principal && (
          <>
            {mes.estado === 'fechado' && passo && <Botao tipo="secundario" icone="copiar" onClick={copiar} style={noPe}>Copiar valor</Botao>}
            <Botao key="principal" desligado={principal.desligado} enviando={principal.enviando} descricao={principal.desligado ? 'motivo-do-pe' : undefined} onClick={principal.fazer} style={{ ...noPe, ...(largo && { minWidth: 280 }) }}>{principal.rotulo}</Botao>
          </>
        )}
      </PeDaTela></Guarda>

      {janela?.nome === 'pagar' && <JanelaPagar {...comuns} {...{ janela, onJanela, voltarRef }} onFeito={mostrarResultado} />}
      {janela?.nome === 'comoFechar' && <JanelaComoFechar {...comuns} escolhaRef={escolhaRef} onConfirmar={fechar} />}
      {janela?.nome === 'reabrir' && <JanelaReabrir {...comuns} pagamentos={pagamentos} onReabrir={reabrir} onDesfazer={() => (pagamentos.length > 1 ? abrir({ nome: 'pagamentos' }) : desfazer(pagamentos[0].id))} />}
      {janela?.nome === 'pagamentos' && <JanelaPagamentos {...comuns} pagamentos={pagamentos} onEscolher={id => abrir({ nome: 'desfazer', id })} />}
      {janela?.nome === 'desfazer' && <JanelaDesfazer {...comuns} id={janela.id} onConfirmar={() => desfazer(janela.id)} />}
    </div>
  );
}

// Três colunas que terminam juntas, até onde as linhas enchem; com pouca coisa, os dois cartões ficam um sobre o outro ao lado da folha.
// As alturas são as das linhas de cada cartão, com o mínimo e o máximo que elas têm no desenho.
function arranjar({ altura, cadaUm, destino, conta, pagamentos, mudou }) {
  const linhas = cadaUm.reduce((n, p) => n + p.linhas.length, 0);
  const grupos = Object.values(destino.grupos).filter(v => v > 0).length;
  const folha = l => 312 + mudou * 56 + 3 * l + (conta ? 36 + conta * l : 0) + pagamentos * 61 + 20;
  const pagou = l => 88 + cadaUm.length * 92 + cadaUm.filter(p => !p.linhas.length).length * 44 + linhas * l; // 44: "Nenhum gasto registrado."
  const foi = (l, n) => 88 + (grupos > 1 ? 56 + grupos * 40 : 0) + n * l;
  const livre = Math.max(altura - 184, folha(44), pagou(44));
  const quantas = Math.max(3, Math.min(destino.categorias.length, Math.floor((livre - foi(0, 0)) / 60)));
  const mostradas = Math.min(quantas, destino.categorias.length);
  const teto = Math.min(folha(68), pagou(72), foi(100, mostradas));
  if (teto >= folha(44) - 24) return { tres: true, quantas, teto };
  // Duas colunas: os cartões juntos ao lado da folha, ou "O que cada um pagou" embaixo dela, o que deixar as pontas mais perto.
  const todas = Math.min(8, destino.categorias.length);
  const juntos = Math.abs(folha(44) - pagou(44) - foi(56, todas)) > Math.abs(folha(44) + pagou(44) - foi(72, todas));
  return { tres: false, abaixo: juntos, quantas: juntos ? 8 : 5 };
}

// ─── A folha: o alto e as partes ────────────────────────────────────────────
function AltoDoMes({ mes, hoje, membros, eu, frase, visao, pessoas, largura, deitada }) {
  const { periodo, linha } = cabecalhoDoMes({ mes, hoje, membros, eu });
  const { acerto, outra } = visao;
  const saldo = acerto.falta || (mes.estado === 'pago' ? acerto.transferido : 0);
  const [de, para] = saldo > 0 === (visao.eu === 1) ? [eu, outra] : [outra, eu];
  return (
    <CabecalhoDaFolha titulo={periodo} apoio={linha}>
      <Passos mes={mes} hoje={hoje} sozinho={pessoas.todas.length < 2} />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px 24px', marginTop: 12 }}>
        <div style={{ flex: deitada ? '0 1 auto' : '1 1 100%', minWidth: 0 }}>
          <div style={{ fontSize: frase.valor === null ? T.fTela : T.fTexto, fontWeight: frase.valor === null ? 800 : 500, lineHeight: frase.valor === null ? '28px' : '20px' }}>{frase.antes}</div>
          {frase.valor === null ? frase.depois && <div style={{ marginTop: 4, fontSize: T.fTexto, lineHeight: '20px' }}>{frase.depois}</div>
            : <NumeroGrande valor={frase.valor / 100} maximo={T.nDia} largura={largura} cor="inherit" style={{ marginTop: 12, ...(deitada && { width: largura }) }} />}
        </div>
        {frase.valor !== null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 2 }}>
            <Pessoa pessoa={pessoas.de(de)} tamanho={36} naCor /><Icone nome="seta" tamanho={20} /><Pessoa pessoa={pessoas.de(para)} tamanho={36} naCor />
            <span style={{ fontSize: T.fTitulo, fontWeight: 700, lineHeight: '24px' }}>{frase.depois}</span>
          </div>
        )}
      </div>
    </CabecalhoDaFolha>
  );
}

// Os três estados em ordem. Quem encerrou sem acerto não passou por "A pagar".
function Passos({ mes, hoje, sozinho }) {
  const estreito = useLayout().largura < 360; // sem a marca de feito, os três cabem numa linha; o leitor de tela continua dizendo
  const agora = estadoDoMes(mes, hoje, sozinho);
  const semAcerto = mes.escolha === 'sem_acerto' && mes.estado === 'pago';
  const passos = (semAcerto ? ['aberto', 'pago'] : ['aberto', 'fechado', 'pago']).map(estado => estadoDoMes({ ...mes, estado }, estado === mes.estado ? hoje : mes.fim, sozinho)); // a etapa já feita é "Em andamento"
  const onde = passos.findIndex(p => p.id === agora.id);
  return (
    <ol aria-label="Etapas do mês" style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 4px', fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px' }}>
      {passos.map((p, i) => (
        <li key={p.id} aria-current={i === onde ? 'step' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 4, flex: i ? '0 1 auto' : 'none' }}>
          {i > 0 && <span aria-hidden="true" style={{ width: estreito ? 8 : 'clamp(12px, 4vw, 40px)', height: 2, marginRight: estreito ? 0 : 4, background: 'rgba(255,255,255,0.7)' }} />}
          {i === onde ? <EtiquetaDoMes mes={mes} hoje={hoje} sozinho={sozinho} /> : (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>{i < onde && <>{!estreito && <Icone nome="ok" tamanho={16} traco={2.5} />}<span style={LEITOR}>Feito: </span></>}{p.rotulo}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

const LINHA = { flex: '1 1 auto', minHeight: 40, maxHeight: 72, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 8px', fontSize: T.fTexto, lineHeight: '20px', color: T.text };
function QuemPagou({ visao, pessoas }) {
  const linhas = [[visao.mes.pessoa_1, visao.pago1], [visao.mes.pessoa_2, visao.pago2]].filter(([id]) => id);
  return (
    <div style={{ flex: '3 1 0', minWidth: 0, minHeight: 'fit-content', display: 'flex', flexDirection: 'column' }}>
      {linhas.map(([id, valor]) => {
        const p = pessoas.de(id);
        return <div key={id} style={LINHA}><Pessoa pessoa={p} /><span>{p.rotulo} pagou</span><span style={VALOR}>{reais(valor)}</span></div>;
      })}
      <div style={{ ...LINHA, borderTop: T.border, fontWeight: 700 }}><span>Total da casa</span><span style={{ ...VALOR, fontSize: T.fTitulo, fontWeight: 800 }}>{reais(visao.total)}</span></div>
    </div>
  );
}

function BlocoDaConta({ conta, cores }) {
  return (
    <div style={{ flex: `${conta.length} 1 0`, minWidth: 0, minHeight: 'fit-content', display: 'flex', flexDirection: 'column', margin: '0 -8px', padding: '4px 12px', borderRadius: T.rM, background: cores.fundo, border: `1px solid ${cores.borda}` }}>
      {conta.map((l, i) => {
        const fim = i === conta.length - 1;
        return (
          <div key={l.rotulo} style={{ ...LINHA, ...(fim && { borderTop: `1px solid ${cores.borda}`, fontWeight: 700 }) }}>
            <span>{l.rotulo}</span><span style={{ ...VALOR, ...(fim && { fontSize: T.fTitulo, fontWeight: 800, color: cores.texto }) }}>{reais(l.valor)}</span>
          </div>
        );
      })}
    </div>
  );
}

function OQueMudou({ mudou, pessoas, onVerTudo }) {
  const mostradas = mudou.linhas.slice(0, 3), resto = mudou.linhas.length - mostradas.length;
  return (
    <section aria-label="O que mudou" style={{ marginBottom: 4, paddingBottom: 8, borderBottom: T.border }}>
      <h2 style={{ padding: '8px 0 4px', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', color: T.textSec }}>O que mudou</h2>
      {mostradas.map(l => (
        <div key={l.id} style={{ minHeight: 52, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px' }}>
          <Emoji tamanho={T.fTela}>{getCat(l.categoria).emoji}</Emoji>
          <div style={{ flex: '1 1 140px', minWidth: 0 }}>
            <div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', color: T.text, overflowWrap: 'anywhere' }}>{l.titulo}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}><Pessoa pessoa={pessoas.de(l.pessoa)} tamanho={20} /><span><strong style={{ fontWeight: 700, color: T.text }}>{l.nome}</strong>, {l.complemento}</span></div>
          </div>
          <span style={{ ...VALOR, color: T.redText }}>{reais(l.valor)}</span>
        </div>
      ))}
      {mudou.nota && <p style={{ padding: '4px 0', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>{mudou.nota}</p>}
      {resto > 0 && <button type="button" onClick={onVerTudo} style={{ ...LINK, padding: 0, textAlign: 'left' }}>Ver mais {resto}</button>}
    </section>
  );
}

// ─── Os cartões do computador ───────────────────────────────────────────────
function OQueCadaUmPagou({ cadaUm, total, minusculo, pessoas }) {
  return (
    <CartaoCom titulo="O que cada um pagou" apoio={`Contas, parcelas e compras de ${minusculo}`}>
      {cadaUm.map((p, i) => {
        const pessoa = pessoas.de(p.pessoa);
        return (
          <section key={p.pessoa} aria-label={pessoa.rotulo} style={{ flex: p.linhas.length ? `${p.linhas.length + 1} 1 auto` : '0 0 auto', maxHeight: p.linhas.length ? 92 + p.linhas.length * 72 : 'none', display: 'flex', flexDirection: 'column', marginTop: 12, ...(i > 0 && { paddingTop: 12, borderTop: T.border }) }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
              <Pessoa pessoa={pessoa} tamanho={44} /><h3 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{pessoa.rotulo}</h3>
              <span style={{ ...VALOR, fontSize: T.fTitulo, fontWeight: 800 }}>{reais(p.total)}</span>
            </div>
            <div aria-hidden="true" className="desenho" style={{ flexShrink: 0, height: 8, margin: '12px 0 4px', borderRadius: T.rPilula, overflow: 'hidden', background: T.trilhoDaBarra }}>
              {p.total > 0 && <div style={{ ...parteDaBarra(p.total / total), background: p.posicao === 1 ? T.pessoaA : T.pessoaB }} />}
            </div>
            {p.linhas.length ? p.linhas.map(l => (
              <div key={l.id} style={{ flex: '1 1 auto', minHeight: 44, maxHeight: 72, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', fontSize: T.fTexto, lineHeight: '20px', color: T.text }}>
                <Emoji>{l.categoria ? getCat(l.categoria).emoji : '🛍️'}</Emoji><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{l.rotulo}</span><span style={VALOR}>{reais(l.valor)}</span>
              </div>
            )) : <p style={{ padding: '12px 0', fontSize: T.fTexto, lineHeight: '20px', color: T.textSec }}>Nenhum gasto registrado.</p>}
          </section>
        );
      })}
    </CartaoCom>
  );
}

export const DO_GRUPO = { essencial: { background: T.marca }, desejos: { background: T.marcaMedia }, outros: { background: T.card, boxShadow: T.contornoDaBarra } }; // "Outros" vazado, como na Análise
function ParaOndeFoi({ destino, meta, quantas }) {
  const grupos = [...GRUPOS, { id: 'outros', label: 'Outros', emoji: '📦' }].map(g => ({ ...g, valor: destino.grupos[g.id] })).filter(g => g.valor > 0);
  const partes = porcentagensDosGrupos(grupos.map(g => g.valor / 100));
  const linhas = maioresEOutras(destino.categorias, quantas);
  const resumo = textosDaMeta({ total: destino.total, meta })?.resumo;
  return (
    <CartaoCom titulo="Para onde foi" apoio={`${reais(destino.total)} no total${resumo ? `, ${resumo}` : ''}`}>
      {grupos.length > 1 && (
        <div style={{ paddingBottom: 8, borderBottom: T.border }}>
          <div aria-hidden="true" style={{ display: 'flex', gap: 2, height: 16, margin: '16px 0 4px' }}>
            {grupos.map((g, i) => <div key={g.id} style={{ flex: `${g.valor} 1 0`, minWidth: 12, borderRadius: cantosDaParte(i, grupos.length), ...DO_GRUPO[g.id] }} />)}
          </div>
          {grupos.map((g, i) => (
            <div key={g.id} style={{ minHeight: 40, display: 'flex', alignItems: 'center', gap: 12, fontSize: T.fTexto, fontWeight: 700, lineHeight: '20px', color: T.text }}>
              <span aria-hidden="true" style={{ width: 12, height: 12, flexShrink: 0, borderRadius: T.rQuadro, ...DO_GRUPO[g.id] }} /><Emoji>{g.emoji}</Emoji><span>{g.label}</span><span style={{ marginLeft: 'auto' }}>{partes[i]}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', marginTop: 4 }}>
        {linhas.map(c => {
          const cat = c.id === null ? { label: 'Outras categorias', emoji: '🗂️' } : getCat(c.id);
          return (
            <div key={c.id ?? 'resto'} style={{ flex: '1 1 auto', minHeight: 52, maxHeight: 100, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', fontSize: T.fTexto, lineHeight: '24px', color: T.text }}>
                <Emoji>{cat.emoji}</Emoji><span>{cat.label}</span>
                <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}><span style={VALOR}>{reais(c.valor)}</span><span style={{ minWidth: 44, textAlign: 'right', fontSize: T.fPeq, color: T.textSec }}>{porcentagem(c.valor, destino.total)}</span></span>
              </div>
              <div aria-hidden="true" style={{ height: 8, borderRadius: T.rPilula, overflow: 'hidden' }}><div style={{ ...parteDaBarra(c.valor / destino.total), background: T.marca }} /></div>
            </div>
          );
        })}
      </div>
    </CartaoCom>
  );
}

// ─── Janelas ────────────────────────────────────────────────────────────────
// Se a outra pessoa resolveu antes, a janela diz isso no lugar e desliga o botão, sem fechar sozinha.
const jaMudou = (acao, situacao, contexto) => ({ ...textoDaResposta(acao, { situacao }, contexto), tom: 'aviso' });
const NOTA = { fontSize: T.fPeq, lineHeight: '20px', color: T.textSec };

function JanelaPagar({ avisar, mes, visao, envio, conectado, hoje, eu, transferencias, contexto, janela, onJanela, voltarRef, onFechar, onFeito }) {
  const { outro } = visao;
  // O que esta janela mandou e pode ter chegado: [{ id, valor, falta }]. O mesmo valor vai de novo com o mesmo id, que o banco não
  // registra duas vezes, nem com a janela fechada e aberta de novo. Se um deles aparece no mês com o formulário já diferente, o próximo toque desfaz esse e registra o novo.
  const chave = `${mes.id} ${eu}`;
  const [enviados, setEnviados] = React.useState(() => pagamentosEnviados.de(chave));
  const [refazer, setRefazer] = React.useState(null); // { id, valor }: desfeito, falta registrar o novo
  const [desfeito, setDesfeito] = React.useState(null); // o valor do que saiu
  const usadosRef = React.useRef(new Set()); // ids que já se tentou desfazer: não servem para um pagamento novo
  const { pagamento, ...acerto } = acertoSemOMeu({ enviados, transferencias, mes: visao.mes, ...visao.acerto });
  const campo = useCentavos(Math.abs(acerto.falta));
  React.useEffect(() => {
    if (!pagamento) { if (desfeito) envio.limpar(); return; }
    pagamentosEnviados.tirar(chave, pagamento.id);
    if (refazer) return;
    if (campo.agora() !== pagamento.valor_centavos) return envio.limpar();
    const { texto, tom } = textoDaResposta('casa_pagar', { situacao: mes.estado === 'pago' ? 'pago' : 'registrado', falta: visao.acerto.falta }, { ...contexto, faltaAntes: acerto.falta });
    avisar(texto, tom);
    onFeito();
  }, [pagamento?.id]);
  React.useEffect(() => { if (pagamento && envio.recado?.recarregar) envio.limpar(); }, [pagamento, envio.recado]);
  const valeu = mes.estado === 'fechado' || Boolean(pagamento && mes.estado === 'pago');
  // O que falta mudou, e a pessoa ainda não digitou: o valor acompanha. O que ela digitou nunca muda.
  React.useEffect(() => { if (campo.intocado && valeu) campo.por(Math.abs(acerto.falta)); }, [acerto.falta]);
  const perguntando = janela.passo === 'sair', digitou = valeu && !campo.intocado && campo.centavos > 0 && campo.centavos !== Math.abs(acerto.falta) && !envio.enviando && !pagamento;
  useSegurarSaida(digitou);
  const continuar = () => onJanela({ nome: 'pagar' });
  const sair = () => (perguntando ? continuar() : digitou ? onJanela({ nome: 'pagar', passo: 'sair' }) : onFechar());
  React.useEffect(() => { voltarRef.current = sair; });
  const textos = textosDoPagamento({ falta: acerto.falta, transferido: acerto.transferido, eu: visao.eu, outro, valor: campo.centavos, mes });
  async function registrar() {
    const valor = campo.agora();
    if (!valor || !conectado || !valeu) return;
    if (pagamento && pagamento.valor_centavos !== valor) return corrigir(valor);
    if (pagamento) { avisar('Pagamento registrado.', 'ok'); return onFeito(); }
    const { falta } = acerto;
    const pedido = enviados.find(e => e.valor === valor && !usadosRef.current.has(e.id)) ?? { id: novoId(), valor, falta };
    const mexeu = () => campo.agora() !== valor; // enquanto a resposta vinha
    pagamentosEnviados.guardar(chave, pedido);
    const r = await envio.enviar('casa_pagar', { p_mes: mes.id, p_versao: mes.versao, p_id: pedido.id, p_falta: falta, p_valor: valor }, { ...contexto, faltaAntes: falta }, mexeu);
    if (!r) return;
    if (!SEM_RESPOSTA.includes(r.r.situacao)) pagamentosEnviados.tirar(chave, pedido.id);
    if (r.r.situacao === 'mudou') setEnviados(lista => lista.filter(e => e.id !== pedido.id)); // não está no mês, ou já foi desfeito: o próximo é outro
    if (!r.manter && !mexeu()) return onFeito();
    if (!r.manter) envio.mostrar(SEM_CONFIRMAR); // até a leitura mostrar o que ficou
    if (!r.manter || SEM_RESPOSTA.includes(r.r.situacao)) setEnviados(lista => (lista.includes(pedido) ? lista : [...lista, pedido]));
  }
  async function corrigir(valor) {
    const { id, valor_centavos: saiu } = pagamento;
    usadosRef.current.add(id);
    const r = await envio.enviar('casa_desfazer_pagamento', { p_mes: mes.id, p_versao: mes.versao, p_pagamento: id }, contexto, () => true);
    if (!r || (r.manter && !SEM_RESPOSTA.includes(r.r.situacao))) return;
    setDesfeito(saiu);
    if (!r.manter) setRefazer({ id, valor });
  }
  // O novo só vai quando o mês já aparece sem o antigo, com a versão nova.
  React.useEffect(() => { if (refazer && !pagamento && mes.estado === 'fechado') { setRefazer(null); registrar(); } }, [refazer, pagamento, mes.versao]);
  const { cores } = estadoDoMes({ ...mes, estado: 'fechado' }, hoje);
  const parado = !valeu ? jaMudou('casa_pagar', mes.estado === 'pago' ? 'ja_pago' : 'nao_fechado', contexto) : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_pagar') } : null;
  const outroValor = pagamento && campo.centavos !== pagamento.valor_centavos;
  const nota = outroValor ? textoDoPago(pagamento.valor_centavos) : desfeito && !pagamento ? textoDoRefeito(desfeito) : null;
  const recado = parado && !envio.enviando ? parado : nota ? { tom: envio.recado?.tom ?? 'aviso', texto: envio.recado ? `${envio.recado.texto} ${nota}` : nota } : envio.recado;
  return (
    <Janela titulo={valeu ? textos.pergunta : 'Registrar pagamento'} onFechar={sair} abaixo={perguntando && <PerguntaDeSair onContinuar={continuar} onDescartar={onFechar} />} onTecla={e => teclaNaJanela(e, campo, registrar)} rodape={
      <>
        <Recado recado={recado} id="motivo-de-pagar" />
        <Botao desligado={Boolean(parado) || !campo.centavos} enviando={(envio.enviando || refazer) && 'Registrando…'} descricao={parado ? 'motivo-de-pagar' : undefined} onClick={registrar}>{outroValor && campo.centavos ? `Corrigir para ${reais(campo.centavos)}` : textos.botao ?? 'Registrar'}</Botao>
      </>
    }>
      <CampoDeCentavos campo={campo} rotulo={visao.eu === (acerto.falta > 0 ? 1 : 2) ? 'Valor que você passou' : 'Valor que você recebeu'} onConfirmar={registrar} />
      {valeu && textos.resto && (
        <div role="status" style={{ marginTop: 12, padding: '12px 16px', borderRadius: T.rM, background: cores.fundo }}>
          <div style={{ fontSize: T.fTexto, fontWeight: 800, lineHeight: '24px', color: cores.texto }}>{textos.resto}</div>
          {textos.nota && <div style={{ fontSize: T.fPeq, lineHeight: '20px', color: T.text }}>{textos.nota}</div>}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 12px', marginTop: 8 }}>
        <span style={{ ...NOTA, flex: '1 1 auto' }}>O app só anota. Não move dinheiro.</span>
        {valeu && campo.centavos !== Math.abs(acerto.falta) && <button type="button" onClick={() => campo.por(Math.abs(acerto.falta))} style={{ ...LINK, padding: 0 }}>{textos.tudo}</button>}
      </div>
    </Janela>
  );
}

function JanelaComoFechar({ mes, visao, envio, conectado, eu, membros, transferencias, contexto, escolhaRef, onFechar, onConfirmar }) {
  const [escolha, setEscolha] = React.useState('dividir');
  escolhaRef.current = escolha;
  const { texto, opcoes } = escolhasDoFechamento({ mes: visao.mes, pago1: visao.pago1, pago2: visao.pago2, transferencias, membros, eu });
  const minusculo = nomeDoMes(mes).toLowerCase();
  const parado = mes.estado !== 'aberto' ? { ...jaMudou('casa_fechar', 'ja_fechado', contexto), ...(mes.fechado_por === eu && mes.escolha && mes.escolha !== escolha && { texto: textoDaOutraEscolha(mes) }) } : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_fechar') } : null;
  return (
    <Janela titulo={`Como fechar ${minusculo}?`} onFechar={onFechar} rodape={
      <>
        <Recado recado={envio.recado ?? parado} id="motivo-de-fechar" />
        <Botao desligado={Boolean(parado)} enviando={envio.enviando && 'Fechando…'} descricao={parado ? 'motivo-de-fechar' : undefined} onClick={() => onConfirmar(escolha)}>Fechar {minusculo}</Botao>
      </>
    }>
      <p style={{ fontSize: T.fTexto, lineHeight: '24px', color: T.text }}>{texto}</p>
      <div role="group" aria-label={`Como fechar ${minusculo}`} style={{ display: 'grid', gap: 12, margin: '12px 0' }}>
        {opcoes.map(o => <CartaoDeOpcao key={o.id} titulo={o.titulo} texto={o.texto} escolhido={escolha === o.id} onClick={() => setEscolha(o.id)} />)}
      </div>
      <p style={NOTA}>Vocês dois veem qual foi a escolha. Reabrir o mês desfaz.</p>
    </Janela>
  );
}

function JanelaReabrir({ mes, visao, envio, conectado, pessoas, contexto, pagamentos, onFechar, onReabrir, onDesfazer }) {
  const { acerto, eu, outro } = visao;
  const { titulo, opcoes, aviso } = textosDeReabrir({ mes, falta: acerto.falta, transferido: acerto.transferido, pagamentos: pagamentos.length, eu, outro });
  const parado = mes.estado === 'aberto' ? jaMudou('casa_reabrir', 'ja_aberto', contexto) : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_reabrir') } : null;
  const recado = envio.recado ?? parado;
  return (
    <Janela titulo={titulo} onFechar={onFechar}>
      <div style={{ display: 'grid', gap: 12 }}>
        <Recado recado={recado} />
        {opcoes.map((o, i) => <CartaoDeOpcao key={o.id} data-foco-inicial={i === 0 || undefined} titulo={envio.enviando === (o.id === 'mudar' ? 'casa_reabrir' : 'casa_desfazer_pagamento') ? 'Só um instante…' : o.titulo} texto={o.texto}
          desligado={Boolean(parado) || Boolean(envio.enviando)} onClick={o.id === 'mudar' ? onReabrir : onDesfazer} />)}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}><Pessoa pessoa={pessoas.de(visao.outra)} /><span style={NOTA}>{aviso}</span></div>
      </div>
    </Janela>
  );
}

function JanelaPagamentos({ pagamentos, onFechar, onEscolher }) {
  return (
    <Janela titulo="Qual não aconteceu?" onFechar={onFechar}>
      {pagamentos.length ? <div style={{ display: 'grid', gap: 12 }}>{pagamentos.map((p, i) => <CartaoDeOpcao key={p.id} data-foco-inicial={i === 0 || undefined} titulo={p.titulo} texto={p.texto} onClick={() => onEscolher(p.id)} />)}</div>
        : <p style={{ fontSize: T.fTexto, lineHeight: '24px' }}>Não há mais nenhum pagamento registrado.</p>}
    </Janela>
  );
}

function JanelaDesfazer({ id, mes, visao, envio, conectado, eu, membros, transferencias, contexto, onFechar, onConfirmar }) {
  const alvo = transferencias.find(t => t.id === id);
  const visto = React.useRef(alvo).current;
  const linha = visto && linhaDaTransferencia(visto, { membros, eu });
  const parado = !alvo ? jaMudou('casa_desfazer_pagamento', 'nao_pago', contexto) : mes.estado === 'aberto' ? jaMudou('casa_desfazer_pagamento', 'nao_fechado', contexto)
    : !conectado ? { tom: 'aviso', texto: textoSemInternet('casa_desfazer_pagamento') } : null;
  return (
    <Janela titulo="Este pagamento não aconteceu?" onFechar={onFechar} rodape={
      <>
        <Recado recado={envio.recado ?? parado} id="motivo-de-desfazer" />
        <Botao data-foco-inicial onClick={onFechar}>Deixar como está</Botao>
        <Botao tipo="secundario" desligado={Boolean(parado)} enviando={envio.enviando && 'Desfazendo…'} descricao={parado ? 'motivo-de-desfazer' : undefined} onClick={onConfirmar} style={parado ? undefined : VERMELHO}>Desfazer o pagamento</Botao>
      </>
    }>
      {linha && <><p style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px' }}>{linha.titulo}</p><p style={NOTA}>{linha.texto}</p></>}
      {alvo && mes.estado !== 'aberto' && <p style={{ marginTop: 12, fontSize: T.fTexto, lineHeight: '24px' }}>{textoDeDesfazer({ mes: visao.mes, falta: visao.acerto.falta, transferencia: alvo, eu: visao.eu, outro: visao.outro })}</p>}
    </Janela>
  );
}

// ─── Escolher o mês ─────────────────────────────────────────────────────────
// Aberta de qualquer tela da Casa. Tocar leva ao mês.
export function EscolherMes({ retrato, hoje, eu, mesId = null, onEscolher, onFechar }) {
  const { membros, transferencias } = retrato;
  const meses = [...retrato.meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  const anoDe = m => m.fim.slice(0, 4);
  return (
    <Janela titulo="Escolher o mês" onFechar={onFechar}>
      <ul style={{ listStyle: 'none' }}>
        {meses.map((mes, i) => {
          const visao = visaoDoMes({ mes, membros, eu, hoje, transferencias, lancamentos: doMes(retrato.lancamentos, mes.id), ocorrencias: doMes(retrato.ocorrencias, mes.id) });
          return (
            <li key={mes.id} style={{ borderTop: i ? T.border : 'none' }}>
              <button type="button" aria-current={mes.id === mesId ? 'true' : undefined} data-foco-inicial={mes.id === mesId || undefined} onClick={() => onEscolher(mes.id)} style={{
                width: 'calc(100% + 16px)', minHeight: 72, margin: '0 -8px', padding: '12px 8px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: T.font, color: T.text, outlineOffset: 0,
              }}>
                <span style={{ flex: '1 1 160px', minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px' }}>{nomeDoMes(mes)}{anoDe(mes) !== hoje.slice(0, 4) && ` de ${anoDe(mes)}`}</span>
                  <span style={{ display: 'block', ...NOTA }}>{linhaParaEscolher({ mes, hoje, visao, membros, eu })}</span>
                </span>
                <EtiquetaDoMes mes={mes} hoje={hoje} sozinho={pessoasDaTela(membros, eu).todas.length < 2} />
              </button>
            </li>
          );
        })}
      </ul>
    </Janela>
  );
}

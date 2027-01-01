// Quanto planejar para cada categoria da Casa, e o grupo dela. Vale para as duas pessoas; só o que mudou é enviado.
import React from 'react';
import {
  T, BOTAO_CONTINUAR, BOTAO_DESCARTAR, CATS_DA_CASA, CampoDoPlanejado, GRUPOS, Icone, emCentavos, getCat, grupoDaCategoria, haptic, useLayout, useSegurarSaida,
} from '../base.jsx';
import { mudancasDoPlanejado, planejadoChegou, reais, resumoDoPlanejado, textoDaResposta, textoSemInternet } from '../dados/regrasCasa.js';
import { Botao, Emoji, Recado, useEnvio } from './pecas.jsx';
import { MUDANCA_SALVA, SEM_RESPOSTA } from './respostaPerdida.js';
import { Janela, PerguntaDeSaida } from './guarda.jsx';

const noBanco = casa => Object.fromEntries(CATS_DA_CASA.map(c => [c.id, { valor: casa.planejado_categorias?.[c.id] ?? 0, grupo: grupoDaCategoria(c.id, casa.grupos_categorias) }]));
const padrao = id => getCat(id).grupo;

// `voltarRef`: o voltar do navegador chama o que estiver nele, que pergunta antes de perder uma mudança.
export function PlanejarACasa({ retrato, conectado, executar, avisar, voltarRef, onFechar }) {
  const { formato, largura, baixo } = useLayout();
  const { casa } = retrato, computador = formato !== 'celular', duas = largura >= 900;
  const envio = useEnvio({ executar, avisar });
  // Só o que a pessoa mexeu fica aqui: o resto acompanha o que chegar da outra pessoa com a janela aberta
  const [mexido, setMexido] = React.useState({});
  const [enviado, setEnviado] = React.useState(null); // sem resposta: pode ter chegado
  const [nota, setNota] = React.useState(null);
  const [perguntando, setPerguntando] = React.useState(false);
  const salvo = noBanco(casa);
  const plano = Object.fromEntries(Object.entries(salvo).map(([id, c]) => [id, { ...c, ...mexido[id] }]));
  const mudancas = mudancasDoPlanejado({ salvo, plano, padrao, enviado });
  const porSalvar = mudancasDoPlanejado({ salvo, plano, padrao }) !== null;
  const planoRef = React.useRef(plano);
  planoRef.current = plano;
  useSegurarSaida(porSalvar);
  const mudar = (id, campo) => { envio.limpar(); setNota(null); setMexido(m => ({ ...m, [id]: { ...m[id], ...campo } })); };

  // A pergunta some com o foco dentro: ele volta para o campo em que estava
  const deOndeRef = React.useRef(null);
  React.useLayoutEffect(() => { if (!perguntando && deOndeRef.current) { deOndeRef.current.focus({ preventScroll: true }); deOndeRef.current = null; } }, [perguntando]);
  function fechar() {
    if (!porSalvar) return onFechar();
    if (!perguntando) deOndeRef.current = document.activeElement;
    return setPerguntando(true);
  }
  React.useLayoutEffect(() => { if (!voltarRef) return undefined; voltarRef.current = fechar; return () => { voltarRef.current = null; }; });

  // O pedido sem resposta chegou: fecha se a janela ainda for o que foi enviado. Senão, diz o que já está salvo, e o resto espera o toque.
  const chegou = Boolean(enviado) && planejadoChegou({ enviado, casa });
  React.useEffect(() => {
    if (!chegou || envio.enviando) return;
    setEnviado(null);
    envio.limpar();
    if (porSalvar) setNota({ tom: 'aviso', texto: MUDANCA_SALVA });
    else { avisar(textoDaResposta('casa_planejar', { situacao: 'salvo' }).texto, 'ok'); onFechar(); }
  }, [chegou, envio.enviando]);

  async function salvar() {
    setPerguntando(false);
    if (!mudancas) return onFechar();
    setNota(null);
    const aoTocar = JSON.stringify(plano), igual = () => JSON.stringify(planoRef.current) === aoTocar;
    const r = await envio.enviar('casa_planejar', { p_planejado: mudancas.planejado, p_grupos: mudancas.grupos }, {}, () => !igual());
    if (!r) return undefined;
    if (r.tom === 'ok') { setEnviado(null); if (igual()) onFechar(); else setNota({ tom: 'aviso', texto: MUDANCA_SALVA }); }
    else if (SEM_RESPOSTA.includes(r.r.situacao) && !r.r.definitivo) setEnviado(mudancas);
    return undefined;
  }

  const r = resumoDoPlanejado({ plano, meta: casa.meta_centavos });
  const parado = !conectado && mudancas ? { tom: 'aviso', texto: textoSemInternet('casa_planejar') } : null;
  const resumo = (
    <div style={{ flexShrink: 0, margin: baixo ? '4px 0 8px' : `${perguntando ? 8 : 0}px ${computador ? 28 : 20}px 8px`, padding: '12px 16px', borderRadius: T.rP, background: T.marcaClara, color: T.tinta }}>
      <div aria-live="polite" aria-atomic="true" style={{ fontSize: T.fTexto, fontWeight: 500, lineHeight: 1.4 }}>
        Planejado: <strong style={{ fontSize: T.fTitulo, fontWeight: 800, whiteSpace: 'nowrap' }}>{reais(r.total)}</strong> <span style={{ display: 'inline-block' }}>{r.de}</span>
        {r.aviso && <span style={{ display: 'block', fontSize: T.fPeq, fontWeight: 700 }}>{r.aviso}</span>}
      </div>
      {r.parte !== null && (
        <div aria-hidden="true" className="desenho" style={{ display: 'flex', height: 8, marginTop: 8, borderRadius: T.rPilula, background: T.card, overflow: 'hidden' }}>
          <div style={{ width: `${r.parte * 100}%`, background: T.marca }} />{r.acima > 0 && <div style={{ flex: 1, background: T.acento }} />}
        </div>
      )}
    </div>
  );
  const pergunta = perguntando && (
    <PerguntaDeSaida role="alert" texto="Descartar as alterações?" emJanela={computador}>
      <button type="button" autoFocus onClick={() => setPerguntando(false)} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={onFechar} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
  const metade = Math.ceil(CATS_DA_CASA.length / 2);
  const salvarBotao = <Botao desligado={Boolean(parado)} descricao={parado ? 'motivo-do-planejado' : undefined} enviando={envio.enviando && 'Salvando…'} onClick={salvar} style={computador ? { minWidth: 220 } : { width: '100%' }}>Salvar planejado</Botao>;
  return (
    <Janela titulo="Planejar a Casa" onFechar={fechar} largura={duas ? 880 : 560} abaixo={<>{pergunta}{!baixo && resumo}</>} rodape={(
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Recado recado={envio.enviando ? null : parado ?? envio.recado ?? nota} id="motivo-do-planejado" />
        {computador ? <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}><Botao tipo="texto" onClick={fechar}>Cancelar</Botao>{salvarBotao}</div> : salvarBotao}
      </div>
    )}>
      {baixo && resumo}
      <p style={{ margin: '4px 0 8px', fontSize: T.fPeq, lineHeight: 1.5, color: T.textSec }}>Preencha só o que quiserem acompanhar. Vale para este mês e os próximos. Mês fechado não muda.</p>
      <div style={{ display: 'grid', columnGap: 40, ...(duas ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoFlow: 'column', gridTemplateRows: `repeat(${metade}, auto)` } : { gridTemplateColumns: 'minmax(0, 1fr)' }) }}>
        {CATS_DA_CASA.map((c, i) => (
          <div key={c.id} role="group" aria-label={c.label} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', minHeight: 60, padding: '8px 0', borderTop: i % (duas ? metade : 99) ? T.border : 'none' }}>
            <Emoji tamanho={T.fTela}>{c.emoji}</Emoji>
            <div style={{ flex: '1 1 0', minWidth: 'min-content' }}>
              <div style={{ fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.25, color: T.text }}>{c.label}</div>
              {c.grupo ? (
                <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', color: T.marcaTexto }}>
                  <select value={plano[c.id].grupo} onChange={e => { haptic('light'); mudar(c.id, { grupo: e.target.value }); }} aria-label={`Grupo de ${c.label}`} style={{
                    height: T.toque, margin: '-8px 0', padding: '0 20px 0 0', border: 'none', borderRadius: T.rP, background: 'none', appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', color: T.marcaTexto, fontSize: T.fPeq, fontWeight: 600, fontFamily: T.font,
                  }}>{GRUPOS.map(g => <option key={g.id} value={g.id}>{g.emoji} {g.label}</option>)}</select>
                  <span style={{ position: 'absolute', right: 0, display: 'flex', pointerEvents: 'none' }}><Icone nome="baixo" tamanho={14} /></span>
                </span>
              ) : <div style={{ marginTop: 4, fontSize: T.fPeq, fontWeight: 500, color: T.textSec }}>Sem grupo</div>}
            </div>
            <CampoDoPlanejado nome={c.label} valor={plano[c.id].valor / 100} onMudar={v => mudar(c.id, { valor: emCentavos(v) })} focoInicial={computador && i === 0} />
          </div>
        ))}
      </div>
    </Janela>
  );
}

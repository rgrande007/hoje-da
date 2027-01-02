// "Ajustes da Casa": meta, dia em que o mês começa, dia do acerto e o convite, na mesma janela de "Editar ciclo".
import React from 'react';
import { BOTAO_CONTINUAR, BOTAO_DESCARTAR, BotaoDeJanela, LINK_DE_CARTAO, useLayout, useSegurarSaida } from '../base.jsx';
import { hojeDaCasa, nomeDoMes, previaComAsContas, previaDoProximoMes, textoDaResposta, reais, validadeDoConvite } from '../dados/regrasCasa.js';
import { T } from '../tokens.js';
import { CampoDaMeta, DiaDoMes, Resposta, TEXTO_DOS_DIAS } from './campos.jsx';
import { conviteAberto } from './Convite.jsx';
import { mesDeAgora } from './mesDaCasa.js';
import { textoDosAjustesMudados } from './textos.js';
import { Janela, PerguntaDeSaida } from './guarda.jsx';

const CAMPOS = ['meta_centavos', 'dia_inicio', 'dia_acerto'];
const soOsAjustes = casa => ({ versao: casa.versao, ...Object.fromEntries(CAMPOS.map(c => [c, casa[c]])) });

// `base`: os ajustes como estavam ao abrir, com a versão deles. O banco recusa se outra pessoa mudou depois disso; aí a base
// passa a ser a nova, e o que esta pessoa mexeu continua no lugar. `fecharRef`: o voltar do aparelho também pergunta.
export function AjustesDaCasa({ situacao, uid, pessoas, executar, fecharRef, onFechar, onConvidar, onPlanejar }) {
  const { retrato, diferenca } = situacao;
  const { formato } = useLayout();
  const [base, setBase] = React.useState(() => soOsAjustes(retrato.casa));
  const [mudancas, setMudancas] = React.useState({});
  const [saindo, setSaindo] = React.useState(false);
  const [ocupado, setOcupado] = React.useState(false);
  const [recado, setRecado] = React.useState(null);
  const valores = { ...base, ...mudancas };
  const mudadas = Object.fromEntries(CAMPOS.filter(c => valores[c] !== base[c]).map(c => [c, valores[c]]));
  const mudou = Object.keys(mudadas).length > 0;
  useSegurarSaida(mudou);
  const hoje = hojeDaCasa(Date.now(), diferenca), mes = mesDeAgora(retrato.meses, hoje);
  const convite = conviteAberto(retrato, Date.now() + diferenca);
  const previa = mes && previaComAsContas({ meta: valores.meta_centavos, mes, hoje, retrato });
  const mudar = (campo, valor) => { setMudancas(m => ({ ...m, [campo]: valor })); setRecado(null); setSaindo(false); };

  function pedirParaFechar() {
    if (ocupado) return;
    if (!mudou) onFechar();
    else setSaindo(s => !s); // com a pergunta aberta, voltar fecha só ela
  }
  fecharRef.current = pedirParaFechar;
  React.useEffect(() => () => { fecharRef.current = null; }, []);

  async function salvar() {
    if (ocupado) return;
    if (!mudou) return onFechar();
    setOcupado(true);
    setRecado(null);
    const r = await executar('casa_ajustar', { p_mudancas: mudadas, p_versao: base.versao });
    setOcupado(false);
    if (r.situacao === 'salvo') return onFechar('Ajustes salvos.');
    if (r.situacao === 'mudou') setBase(soOsAjustes(r.atual));
    setRecado(r.situacao === 'mudou' ? textoDosAjustesMudados({ base, atual: r.atual, membros: retrato.membros, eu: uid }) : textoDaResposta('casa_ajustar', r, { eu: uid }).texto);
  }

  const celular = formato === 'celular';
  const nota = { marginTop: 8, fontSize: T.fPeq, lineHeight: 1.45, color: T.textSec };
  return (
    <Janela titulo="Ajustes da Casa" largura={800} onFechar={pedirParaFechar}
      abaixo={saindo && (
        <PerguntaDeSaida emJanela={!celular} role="alert" texto="Descartar as alterações?">
          <button type="button" autoFocus onClick={() => setSaindo(false)} style={BOTAO_CONTINUAR}>Continuar</button>
          <button type="button" onClick={() => onFechar()} style={BOTAO_DESCARTAR}>Descartar</button>
        </PerguntaDeSaida>
      )}
      rodape={<><Resposta>{recado}</Resposta>
        <div style={{ display: 'flex', flexDirection: celular ? 'column' : 'row-reverse', gap: 8 }}>
          <div style={{ minWidth: 200 }}><BotaoDeJanela principal onClick={salvar} aria-disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar alterações'}</BotaoDeJanela></div>
          {!celular && <div><BotaoDeJanela onClick={pedirParaFechar}>Cancelar</BotaoDeJanela></div>}
        </div></>}>
      <div style={{ display: 'grid', gridTemplateColumns: celular ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: celular ? 20 : 32, padding: '8px 0' }}>
        <div>
          <CampoDaMeta rotulo="Meta do mês, para vocês dois" valor={valores.meta_centavos} onMudar={v => mudar('meta_centavos', v)}
            ajuda={mes ? `Com aluguel e contas. Vale já em ${nomeDoMes(mes).toLowerCase()} e nos próximos meses.` : 'Com aluguel e contas.'} />
          <p aria-live="polite" style={{ ...nota, color: T.text, fontWeight: 600 }}>{previa ? `${previa.rotulo}: ${reais(previa.valor)}` : 'Sem meta, a Casa mostra só o total gasto.'}</p>
        </div>
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <DiaDoMes rotulo="O mês começa no" dia={valores.dia_inicio} onMudar={v => mudar('dia_inicio', v)} />
            <DiaDoMes rotulo="Dia do acerto" dia={valores.dia_acerto} onMudar={v => mudar('dia_acerto', v)} />
          </div>
          <p style={nota}>{TEXTO_DOS_DIAS}</p>
          {mes && <p aria-live="polite" style={{ ...nota, color: T.text, fontWeight: valores.dia_inicio === base.dia_inicio ? 400 : 600 }}>{nomeDoMes(mes)} continua como está. {previaDoProximoMes(mes.fim, valores.dia_inicio)}</p>}
        </div>
        {/* Quem procura um limite para o mercado vem aqui, pela meta: a meta é do mês inteiro, e o de cada categoria fica em "Planejar a Casa" */}
        {onPlanejar && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 12px', padding: '16px 0 4px', borderTop: T.border }}>
            <span style={{ fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>Quer um limite por categoria, como mercado ou luz?</span>
            <button type="button" onClick={mudou ? () => setSaindo(true) : onPlanejar} style={{ ...LINK_DE_CARTAO, margin: 0 }}>Planejar a Casa</button>
          </div>
        )}
        {pessoas.length < 2 && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '4px 12px', padding: '16px 0 4px', borderTop: T.border }}>
            <span style={{ fontSize: T.fTexto, lineHeight: 1.4, color: T.text }}>{convite ? `Esperando a outra pessoa. ${validadeDoConvite(convite.vence_em)}` : 'Só você está na Casa, por enquanto.'}</span>
            <button type="button" onClick={mudou ? () => setSaindo(true) : onConvidar} style={{ ...LINK_DE_CARTAO, margin: 0 }}>{convite ? 'Ver o convite' : 'Convidar'}</button>
          </div>
        )}
      </div>
    </Janela>
  );
}

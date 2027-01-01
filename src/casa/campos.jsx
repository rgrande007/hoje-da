// Peças das telas de criar, convidar e ajustar a Casa.
import React from 'react';
import { CABECALHO_PRESO, entrouDeUmaVez, Icone, LIMITE_DO_PLANEJADO, planejadoDigitado, TituloNoPapel, useLayout, valorDeTexto } from '../base.jsx';
import { T } from '../tokens.js';

export const TEXTO_DOS_DIAS = 'De 1 a 28, para existir em todos os meses.';

const comoCampo = centavos => (centavos / 100).toFixed(2).replace('.', ',');
const comoTexto = centavos => (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

// A meta do mês, em centavos; null é sem meta. As mesmas regras do "Valor do ciclo": digitado são reais, e o que entra de uma
// vez só vale com um sentido só. Enquanto a pessoa não digita, o campo acompanha `valor`.
export function CampoDaMeta({ rotulo, ajuda, valor, onMudar, focoInicial }) {
  const id = React.useId();
  const [focado, setFocado] = React.useState(false);
  const [texto, setTexto] = React.useState(null);
  const inputRef = React.useRef(null);
  const intocado = focado && texto === null;
  React.useEffect(() => { if (intocado) inputRef.current.select(); }, [intocado, valor]);
  function mudar(e) {
    let digitado = null;
    if (entrouDeUmaVez(e.nativeEvent)) {
      const lido = valorDeTexto(e.target.value);
      if (lido && lido <= LIMITE_DO_PLANEJADO) digitado = { texto: lido.toFixed(2).replace('.', ','), valor: lido };
    } else digitado = planejadoDigitado(e.target.value);
    if (!digitado) return;
    setTexto(digitado.texto);
    onMudar(Math.round(digitado.valor * 100) || null);
  }
  return (
    <div>
      <label htmlFor={id} style={{ display: 'block', marginBottom: 8, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.4, color: T.text }}>{rotulo}</label>
      <div className="campo" onMouseDown={e => { if (e.target !== inputRef.current) { e.preventDefault(); inputRef.current.focus(); } }} style={{
        height: 56, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8, cursor: 'text',
        border: `2px solid ${T.marcaTexto}`, borderRadius: T.rP, background: T.card, outlineOffset: -2,
      }}>
        <span aria-hidden="true" style={{ flexShrink: 0, fontSize: T.fTexto, fontWeight: 700, color: T.textSec }}>R$</span>
        <input ref={inputRef} id={id} className="campo-interno" type="text" inputMode="decimal" autoComplete="off" placeholder="0,00" data-foco-inicial={focoInicial || undefined}
          aria-describedby={id + '-ajuda'} value={texto ?? (!valor ? '' : focado ? comoCampo(valor) : comoTexto(valor))} onChange={mudar}
          onFocus={() => setFocado(true)} onBlur={() => { setFocado(false); setTexto(null); }} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }}
          style={{ flex: 1, minWidth: 0, height: 48, padding: 0, border: 'none', background: 'none', color: T.text, fontFamily: T.fonteNumero, fontSize: T.fTela, fontWeight: 800 }} />
      </div>
      <p id={id + '-ajuda'} style={{ marginTop: 8, fontSize: T.fPeq, lineHeight: 1.4, color: T.textSec }}>{ajuda}</p>
    </div>
  );
}

// Como o gasto entra. A mesma chave, no mesmo lugar, em quem lança uma vez e em quem cria uma conta: trocar não faz procurar nada.
const TIPOS = [['vez', 'Uma vez'], ['mes', 'Todo mês'], ['parcelada', 'Parcelada']];
export function TipoDoGasto({ tipo, comUmaVez = true, desligado = false, onMudar }) {
  const { largura } = useLayout();
  return (
    <div role="group" aria-label="Como este gasto entra" style={{ display: 'flex', flexWrap: 'wrap', padding: 2, borderRadius: T.rM, background: T.trilhoDaChave }}>
      {TIPOS.filter(([id]) => comUmaVez || id !== 'vez').map(([id, texto]) => (
        <button key={id} type="button" data-escolha aria-pressed={tipo === id} aria-disabled={desligado || undefined} onClick={() => { if (!desligado) onMudar(id); }} style={{
          flex: '1 1 0', minWidth: 'max-content', minHeight: T.toque, padding: largura < 360 ? '4px' : '4px 12px', border: 'none', borderRadius: T.rM, background: tipo === id ? T.marcaTexto : 'none', color: tipo === id ? '#FFFFFF' : T.text,
          fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.25, cursor: desligado ? 'default' : 'pointer', outlineOffset: -4,
        }}>{texto}</button>
      ))}
    </div>
  );
}

// Um dia do mês, de 1 a 28. No limite o botão continua no lugar e com o foco.
export function DiaDoMes({ rotulo, dia, onMudar }) {
  const botao = (nome, novo, icone) => {
    const parado = novo < 1 || novo > 28;
    return (
      <button type="button" aria-label={nome} aria-disabled={parado} onClick={() => { if (!parado) onMudar(novo); }} style={{
        width: T.toque, height: T.toque, flexShrink: 0, padding: 0, border: 'none', borderRadius: T.rP, background: 'none', cursor: parado ? 'default' : 'pointer',
        color: parado ? T.campo : T.marcaTexto, display: 'flex', alignItems: 'center', justifyContent: 'center', outlineOffset: -4,
      }}><Icone nome={icone} tamanho={20} /></button>
    );
  };
  return (
    <div role="group" aria-label={rotulo} style={{ flex: '1 1 140px', minWidth: 0 }}>
      <div aria-hidden="true" style={{ marginBottom: 8, fontSize: T.fPeq, fontWeight: 700, lineHeight: 1.4, color: T.text }}>{rotulo}</div>
      <div style={{ minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: `1px solid ${T.campo}`, borderRadius: T.rP, background: T.card }}>
        {botao('Um dia antes', dia - 1, 'menos')}
        <span aria-live="polite" style={{ fontSize: T.fTexto, fontWeight: 700, color: T.text, whiteSpace: 'nowrap' }}>Dia {dia}</span>
        {botao('Um dia depois', dia + 1, 'mais')}
      </div>
    </div>
  );
}

// Uma explicação com ícone, numa lista delas. `primeira`: sem a linha de cima.
export function LinhaComIcone({ icone, titulo, children, primeira = false }) {
  return (
    <li style={{ display: 'flex', gap: 12, padding: '12px 0', borderTop: primeira ? 'none' : T.border, listStyle: 'none' }}>
      <span style={{ flexShrink: 0, color: T.marcaTexto }}><Icone nome={icone} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: 'block', fontSize: T.fTexto, fontWeight: 700, lineHeight: 1.4, color: T.text }}>{titulo}</strong>
        <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: 1.45, color: T.textSec }}>{children}</span>
      </span>
    </li>
  );
}

// O que a ação respondeu, junto dela. A região existe antes do texto, para o leitor de tela anunciar.
export function Resposta({ children }) {
  return (
    <div role="status">
      {children && <div style={{ margin: '4px 0 8px', padding: '12px 16px', borderRadius: T.rP, background: T.yellowLight, color: T.yellowText, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4 }}>{children}</div>}
    </div>
  );
}

// O pé com a ação, preso embaixo; em tela baixa vem no fim do conteúdo.
export function PePreso({ children }) {
  const { baixo } = useLayout();
  return (
    <div className="pe" style={{ padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', ...(!baixo && { position: 'sticky', bottom: 0, zIndex: 1, background: T.card, borderTop: `1px solid ${T.borda}` }) }}>
      <div style={{ maxWidth: 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 4 }}>{children}</div>
    </div>
  );
}

// Tela inteira do celular, com o título preso no alto e a ação no pé. O foco começa no título.
export function PaginaDaCasa({ titulo, onVoltar, pe, children }) {
  const tituloRef = React.useRef(null);
  React.useEffect(() => { tituloRef.current.focus({ preventScroll: true }); }, []);
  return (
    <div className="screen-enter tela-do-ciclo" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', fontFamily: T.font }}>
      <header style={CABECALHO_PRESO}><div style={{ padding: '0 16px' }}><TituloNoPapel titulo={titulo} tituloRef={tituloRef} onVoltar={onVoltar} /></div></header>
      <div style={{ flex: 1, padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>{children}</div>
      <PePreso>{pe}</PePreso>
    </div>
  );
}

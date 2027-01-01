// A proteção contra o toque duplo, a mesma em toda janela e pergunta da Casa: as daqui entram no lugar das de base.jsx.
import React from 'react';
import { Janela as JanelaDoApp, PerguntaDeSaida as PerguntaDoApp } from '../base.jsx';
import { toqueDe, toqueDeSobra, ultimoToque } from './toqueDuplo.js';

// `chave`: o que, ao mudar, põe outra ação no mesmo lugar (o mês que fechou, a pergunta seguinte): conta como abrir de novo.
// Nada muda na aparência. Esc, algarismos e o resto do teclado passam sempre.
export function Guarda({ chave, naPagina = false, children }) {
  const abriu = React.useRef(null);
  React.useLayoutEffect(() => { abriu.current = { em: performance.now(), por: ultimoToque() }; }, [chave]);
  const segurar = e => {
    if (e.type === 'keydown' && e.key !== 'Enter') return;
    const digita = Boolean(e.target.closest('[data-digitos]')); // quem abre e já começa a digitar não perde o primeiro algarismo
    if (!e.repeat && !toqueDeSobra({ toque: toqueDe(e), agora: performance.now(), abriu: abriu.current, naPagina: naPagina || digita })) return;
    e.preventDefault(); // o Enter não vira clique
    e.stopPropagation();
  };
  return <div style={{ display: 'contents' }} onClickCapture={segurar} onKeyDownCapture={segurar}>{children}</div>;
}

export const Janela = ({ chave, ...resto }) => <Guarda chave={chave}><JanelaDoApp {...resto} /></Guarda>;
export const PerguntaDeSaida = props => <Guarda><PerguntaDoApp {...props} /></Guarda>;

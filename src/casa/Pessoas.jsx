// As duas pessoas da Casa: o círculo com a foto ou a letra, sempre na cor de quem é. A cor é da pessoa, nunca do lugar.
import React from 'react';
import { iniciaisDaCasa, nomesDaCasa } from '../dados/regrasCasa.js';
import { T } from '../tokens.js';

export const corDaPessoa = posicao => (posicao === 2 ? { fundo: T.pessoaB, texto: T.pessoaBTexto } : { fundo: T.pessoaA, texto: T.pessoaATexto });

// Quem está na Casa agora, com o nome curto e a letra. `eu`: quem está usando.
export function pessoasDaCasa(retrato, eu) {
  const membros = (retrato?.membros ?? []).filter(m => !m.saiu_em).sort((a, b) => a.posicao - b.posicao);
  const nomes = membros.map(m => m.nome ?? ''), curtos = nomesDaCasa(nomes), letras = iniciaisDaCasa(nomes);
  return membros.map((m, i) => ({ ...m, curto: curtos[i], inicial: letras[i], eu: m.pessoa === eu }));
}

// `naCor`: sobre o gradiente, com um contorno branco. O nome vem escrito ao lado: o círculo é só desenho.
export function CirculoDaPessoa({ pessoa, tamanho = 44, naCor = false }) {
  const [quebrada, setQuebrada] = React.useState(null); // o endereço: outra foto ganha nova chance
  const cor = corDaPessoa(pessoa.posicao);
  const foto = /^https:\/\//.test(pessoa.foto_url) && quebrada !== pessoa.foto_url ? pessoa.foto_url : null;
  const anel = foto ? (tamanho < T.toque ? 2 : 3) : 0;
  const contornos = [anel && `0 0 0 ${anel}px ${cor.fundo}`, naCor && `0 0 0 ${anel + 2}px #FFFFFF`].filter(Boolean).join(', ');
  const circulo = { width: tamanho, height: tamanho, flexShrink: 0, borderRadius: '50%', boxShadow: contornos || 'none' };
  if (foto) return <img src={foto} alt="" referrerPolicy="no-referrer" onError={() => setQuebrada(foto)} style={{ ...circulo, objectFit: 'cover', background: T.bgAlt }} />;
  return (
    <span aria-hidden="true" className="no-grafico" style={{
      ...circulo, display: 'flex', alignItems: 'center', justifyContent: 'center', background: cor.fundo, color: cor.texto,
      fontSize: tamanho >= 64 ? T.fTela : tamanho >= T.toque ? T.fTitulo : tamanho >= 28 ? T.fTexto : T.fNav, fontWeight: 800, lineHeight: 1,
    }}>{pessoa.inicial}</span>
  );
}

// O lugar de quem ainda não entrou.
export function LugarVago({ tamanho = 44 }) {
  return (
    <span aria-hidden="true" className="no-grafico" style={{
      width: tamanho, height: tamanho, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: T.card, color: T.marcaTexto, border: `2px dashed ${T.marca}`, fontSize: tamanho >= T.toque ? T.fTela : T.fTexto, fontWeight: 700, lineHeight: 1,
    }}>+</span>
  );
}

// Os dois círculos, um sobre a borda do outro.
export function Par({ pessoas, tamanho = 44, naCor = false, vago = true }) {
  const lista = pessoas.map(p => <CirculoDaPessoa key={p.pessoa} pessoa={p} tamanho={tamanho} naCor={naCor} />);
  if (lista.length === 1 && vago) lista.push(<LugarVago key="vago" tamanho={tamanho} />);
  return <span style={{ flexShrink: 0, display: 'flex' }}>{lista.map((c, i) => <span key={c.key} style={{ display: 'flex', borderRadius: '50%', marginLeft: i ? -8 : 0 }}>{c}</span>)}</span>;
}

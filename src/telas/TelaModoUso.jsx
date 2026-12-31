// Escolha do modo de uso: depois do primeiro acesso e, pelo menu, a qualquer momento.
import React from 'react';
import { Aviso, Botao, ContaAtual, Emoji, Moldura } from './TelaLogin.jsx';

const OPCOES = [
  { modo: 'so_eu', emoji: '🙋', titulo: 'Só eu', descricao: 'Cuide do seu próprio dinheiro.' },
  { modo: 'com_outra_pessoa', emoji: '🏡', titulo: 'Com outra pessoa', descricao: 'Vocês dividem os gastos da casa.', nota: 'A área Casa chega na próxima atualização.' },
];

function Opcao({ T, opcao, marcada, onMarcar }) {
  const { modo, emoji, titulo, descricao, nota } = opcao;
  return (
    // A borda desmarcada passa de 3:1 no branco: o cartão precisa ser visto como algo que se toca
    <label style={{
      position: 'relative', display: 'flex', alignItems: 'center', gap: 12, minHeight: 88, padding: '12px 16px', borderRadius: T.rM, textAlign: 'left', cursor: 'pointer',
      background: marcada ? T.marcaClara : T.card, border: `2px solid ${marcada ? T.marca : T.textTer}`, transition: 'background 0.15s, border-color 0.15s',
    }}>
      {/* Cobre o cartão: assim o toque e o contorno de foco valem para ele inteiro. */}
      <input type="radio" name="modo" value={modo} checked={marcada} onChange={onMarcar} aria-labelledby={modo + '-titulo'} aria-describedby={modo + '-texto'} style={{
        position: 'absolute', inset: -2, width: 'calc(100% + 4px)', height: 'calc(100% + 4px)', appearance: 'none', borderRadius: T.rM, cursor: 'pointer',
      }} />
      <span aria-hidden="true" style={{ fontSize: T.fTela, lineHeight: 1.25, flexShrink: 0 }}>{emoji}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span id={modo + '-titulo'} style={{ display: 'block', fontSize: T.fForte, fontWeight: 700, color: T.text }}>{titulo}</span>
        <span id={modo + '-texto'}>
          <span style={{ display: 'block', marginTop: 2, fontSize: T.fTexto, lineHeight: 1.4, textWrap: 'balance', color: marcada ? T.text : T.textSec }}>{descricao}</span>
          {nota && <span style={{ display: 'block', marginTop: 4, fontSize: T.fPeq, lineHeight: 1.4, fontWeight: 600, textWrap: 'balance', color: T.marcaTexto }}>{nota}</span>}
        </span>
      </span>
      <span aria-hidden="true" style={{
        width: 24, height: 24, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: marcada ? T.marca : T.card, border: `2px solid ${marcada ? T.marca : T.textTer}`,
      }}>
        {marcada && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6.5 4.8 9 10 3.2" /></svg>}
      </span>
    </label>
  );
}

// `modoAtual`: o que já vale, quando a tela é reaberta. `onEscolher` grava e lança se não der.
// `onVoltar`: só existe quando a pessoa já tem um modo.
export function TelaModoUso({ T, painel, email, modoAtual, onEscolher, onVoltar, onSair }) {
  const [modo, setModo] = React.useState(modoAtual);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState(false);

  async function salvar() {
    setSalvando(true);
    setErro(false);
    try {
      await onEscolher(modo); // dando certo, esta tela sai
    } catch {
      setErro(true);
      setSalvando(false);
    }
  }

  return (
    <Moldura T={T} painel={painel} ancora={<Emoji T={T}>👋</Emoji>} titulo="Como você vai usar?" apoio="Dá para mudar depois, nas opções.">
      <div role="radiogroup" aria-label="Modo de uso" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 24 }}>
        {OPCOES.map(opcao => (
          <Opcao key={opcao.modo} T={T} opcao={opcao} marcada={modo === opcao.modo} onMarcar={() => { if (!salvando) setModo(opcao.modo); }} />
        ))}
      </div>
      <Botao T={T} ocupado={salvando} textoOcupado="Salvando…" inativo={!modo} onClick={salvar}>{modo ? 'Continuar' : 'Escolha uma opção'}</Botao>
      <Aviso T={T}>{erro && 'Não deu para salvar agora. Tente de novo.'}</Aviso>
      {onVoltar && <Botao T={T} discreto ocupado={salvando} onClick={onVoltar}>Voltar</Botao>}
      <ContaAtual T={T} email={email} onSair={salvando ? undefined : onSair} />
    </Moldura>
  );
}

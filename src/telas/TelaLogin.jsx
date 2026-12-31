// Telas de antes do app: entrar, acesso não liberado, sem conexão e espera.
// Brilho serve também ao app. Moldura, Emoji, Botao, Aviso e ContaAtual servem também às outras telas de tela cheia desta pasta.
// Recebem os tokens de main.jsx em `T`, para as cores e raios terem uma só origem.
import React from 'react';

// O brilho pêssego sobre o gradiente da marca, também na faixa do topo e nas telas cheias do app. Fica atrás do conteúdo
// de quem o contém (que precisa de `position` e `isolation: 'isolate'`) e é mais largo do que ele: o passeio nunca mostra a borda.
export function Brilho({ T }) {
  const [escondida, setEscondida] = React.useState(document.hidden);
  const [passo] = React.useState(() => `-${Math.round(performance.now() % 32000)}ms`); // cada tela tem a sua faixa: a luz segue de onde estava
  React.useEffect(() => {
    const aoTrocar = () => setEscondida(document.hidden);
    document.addEventListener('visibilitychange', aoTrocar);
    return () => document.removeEventListener('visibilitychange', aoTrocar);
  }, []);
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, overflow: 'hidden', pointerEvents: 'none' }}>
      <div className="brilho" style={{ position: 'absolute', inset: '0 -8%', background: T.brilhoTopo, animationDelay: passo, ...(escondida && { animationPlayState: 'paused' }) }} />
    </div>
  );
}

// Fundo em toda a tela e um cartão central; no computador o cartão não passa de 440px.
export function Moldura({ T, ancora, titulo, apoio, children }) {
  // A tela troca sozinha (acesso recusado, saída): o foco vai para o título, que é então lido.
  const tituloRef = React.useRef(null);
  React.useEffect(() => { tituloRef.current.focus(); }, [titulo]);

  return (
    <div style={{ position: 'fixed', inset: 0, isolation: 'isolate', background: T.gradTopo }}>
    <Brilho T={T} />{/* fora do que rola */}
    <main style={{
      height: '100%', overflowY: 'auto', fontFamily: T.font, display: 'flex',
      padding: 'calc(24px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom))',
    }}>
      <section className="screen-enter" style={{
        width: '100%', maxWidth: 440, margin: 'auto', textAlign: 'center',
        background: T.card, borderRadius: T.rG, padding: 24,
        boxShadow: T.sombraAlta,
      }}>
        <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {ancora}
        </div>
        <h1 ref={tituloRef} tabIndex={-1} style={{ outline: 'none', fontSize: T.fTela, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.25, color: T.text, marginBottom: 8, textWrap: 'balance' }}>
          {titulo}
        </h1>
        <p style={{ fontSize: T.fTexto, lineHeight: 1.5, color: T.textSec, textWrap: 'balance', overflowWrap: 'anywhere' }}>{apoio}</p>
        {children}
      </section>
    </main>
    </div>
  );
}

const Icone = ({ T }) => (
  <img src="/icons/icon-192.png" width="84" height="84" alt="" style={{ borderRadius: T.rM, boxShadow: T.sombraAlta }} />
);
export const Emoji = ({ T, children }) => <span aria-hidden="true" style={{ fontSize: T.fNumero, lineHeight: 1.25 }}>{children}</span>;

// Lido pelo leitor de tela sem aparecer.
const OCULTO = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' };

// Ocupado, o botão ignora o toque mas não usa `disabled`, que tiraria o foco do teclado dele.
// `textoOcupado` aparece no lugar do texto e é anunciado. `inativo`: ainda falta escolher algo na tela.
export function Botao({ T, discreto, ocupado, inativo, textoOcupado, icone, onClick, children }) {
  const parado = Boolean(ocupado || inativo);
  const estilo = discreto
    ? { minHeight: 48, marginTop: 8, background: 'none', color: T.textSec, fontSize: T.fTexto, fontWeight: 700 }
    : inativo ? { minHeight: 60, marginTop: 24, background: T.bgAlt, color: T.textSec, fontSize: T.fForte, fontWeight: 700 }
    : { minHeight: 60, marginTop: 24, background: ocupado ? T.textSec : T.gradBotao, color: '#FFFFFF', fontSize: T.fForte, fontWeight: 800,
        boxShadow: ocupado ? 'none' : T.sombraBotao };
  return (
    <>
      <button onClick={() => { if (!parado) onClick(); }} aria-disabled={parado} style={{
        width: '100%', padding: '8px 20px', borderRadius: T.rPilula, border: 'none', fontFamily: T.font, lineHeight: 1.25,
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
        cursor: parado ? 'default' : 'pointer', ...estilo,
      }}>{icone}{(ocupado && textoOcupado) || children}</button>
      <span role="status" style={OCULTO}>{ocupado ? textoOcupado : ''}</span>
    </>
  );
}

// Erro logo abaixo da ação; sem texto, só a região que o leitor de tela acompanha.
export function Aviso({ T, children }) {
  return (
    <div role="alert">
      {children && (
        <div style={{ marginTop: 12, padding: '12px 16px', borderRadius: T.rP, background: T.redLight, color: T.redText, fontSize: T.fTexto, fontWeight: 600, lineHeight: 1.4, textWrap: 'balance' }}>
          {children}
        </div>
      )}
    </div>
  );
}

// Rodapé das telas entre o login e o app: de quem é a conta e como sair dela. Sem `onSair`, só a conta.
export function ContaAtual({ T, email, onSair }) {
  return (
    <div style={{ marginTop: 16, paddingTop: 8, borderTop: T.border, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 4, fontSize: T.fTexto, color: T.textSec }}>
      <span style={{ overflowWrap: 'anywhere' }}>Entrou como {email || 'sua conta'}</span>
      {onSair && (
        <button onClick={onSair} style={{ minHeight: 44, padding: '0 12px', border: 'none', background: 'none', cursor: 'pointer', color: T.marcaTexto, fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700 }}>Sair</button>
      )}
    </div>
  );
}

// Marca do Google nas cores oficiais, sobre branco como ela pede.
function LogoGoogle() {
  return (
    <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: '50%', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width="18" height="18" viewBox="0 0 48 48">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    </span>
  );
}

// `falhouAoVoltar`: a pessoa foi ao Google e a volta não trouxe uma sessão.
export function TelaLogin({ T, onEntrar, naoAutorizado, onSair, email, falhouAoVoltar }) {
  const [ocupado, setOcupado] = React.useState(false);
  const [erro, setErro] = React.useState(null);

  // Voltar do Google pelo navegador pode trazer a página como estava, com o botão ocupado.
  React.useEffect(() => {
    const aoMostrar = e => { if (e.persisted) setOcupado(false); };
    window.addEventListener('pageshow', aoMostrar);
    return () => window.removeEventListener('pageshow', aoMostrar);
  }, []);

  async function entrar() {
    setOcupado(true);
    setErro(null);
    try {
      await onEntrar(); // dando certo, o navegador sai desta página
    } catch (e) {
      setErro(e.semRede ? 'Sem internet. Tente de novo.' : 'Não foi possível abrir o Google. Tente de novo.');
      setOcupado(false);
    }
  }

  async function sair() {
    setOcupado(true);
    try { await onSair(); } finally { setOcupado(false); }
  }

  if (naoAutorizado) {
    return (
      <Moldura T={T} ancora={<Emoji T={T}>🔒</Emoji>} titulo="Seu acesso ainda não foi liberado."
        apoio={`Peça a liberação de ${email || 'sua conta'} a quem cuida do app.`}>
        <Botao T={T} ocupado={ocupado} textoOcupado="Saindo…" onClick={sair}>Sair</Botao>
      </Moldura>
    );
  }

  const aviso = erro || (falhouAoVoltar && !ocupado ? 'Não foi possível entrar. Tente de novo.' : null);
  return (
    <Moldura T={T} ancora={<Icone T={T} />} titulo="Entre no Hoje Dá" apoio="Veja quanto ainda dá para gastar hoje, no celular ou no computador.">
      <Botao T={T} icone={<LogoGoogle />} ocupado={ocupado} textoOcupado="Abrindo o Google…" onClick={entrar}>Entrar com Google</Botao>
      <Aviso T={T}>{aviso}</Aviso>
    </Moldura>
  );
}

// Há sessão, mas não deu para confirmar o acesso ou baixar os dados, e este aparelho não tem dados da
// pessoa ou só uma cópia sem ciclo. `onVerRecusa`: um item recusado segura a fila, e sem tirá-lo dela
// o download nunca acontece.
export function TelaSemAcessoAoServidor({ T, semRede, onTentar, onVerRecusa, onSair }) {
  const [saindo, setSaindo] = React.useState(false);
  async function sair() {
    setSaindo(true);
    try { await onSair(); } finally { setSaindo(false); }
  }
  return (
    <Moldura T={T} ancora={<Emoji T={T}>{semRede ? '📡' : '😕'}</Emoji>}
      titulo={semRede ? 'Sem internet' : 'Não foi possível abrir'}
      apoio={semRede ? 'Neste aparelho, o primeiro acesso precisa de conexão.' : onVerRecusa ? 'Sua conta não aceitou um item deste aparelho, e ele está segurando o resto.' : 'O servidor não respondeu. Tente de novo em instantes.'}>
      <Botao T={T} ocupado={saindo} onClick={onVerRecusa || onTentar}>{onVerRecusa ? 'Ver o item' : 'Tentar de novo'}</Botao>
      <Botao T={T} discreto ocupado={saindo} textoOcupado="Saindo…" onClick={sair}>Sair</Botao>
    </Moldura>
  );
}

const ESPERA_NORMAL = 8000; // ms

export function TelaEspera({ T, onTentar }) {
  const [demorou, setDemorou] = React.useState(false);
  React.useEffect(() => {
    const relogio = setTimeout(() => setDemorou(true), ESPERA_NORMAL);
    return () => clearTimeout(relogio);
  }, []);

  return (
    <main className="fundo-escuro" style={{
      position: 'fixed', inset: 0, isolation: 'isolate', background: T.gradTopo, fontFamily: T.font, color: '#FFFFFF', padding: 20, textAlign: 'center',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20,
    }}>
      <Brilho T={T} />
      <Icone T={T} />
      <p role="status" style={{ fontSize: T.fForte, fontWeight: 600 }}>
        {demorou ? 'Está demorando mais que o normal' : 'Entrando…'}
      </p>
      {demorou && (
        <button className="fade-in" onClick={onTentar} style={{
          width: '100%', maxWidth: 280, minHeight: 60, borderRadius: T.rPilula, border: 'none', cursor: 'pointer',
          background: T.card, color: T.marcaTexto, fontFamily: T.font, fontSize: T.fForte, fontWeight: 800,
          boxShadow: T.sombraAlta,
        }}>Tentar de novo</button>
      )}
    </main>
  );
}

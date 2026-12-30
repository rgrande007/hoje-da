// Telas de antes do app: entrar, acesso não liberado, sem conexão e espera.
// Recebem os tokens de main.jsx em `T`, para as cores e raios terem uma só origem.
import React from 'react';

// Os mesmos gradientes do fechamento de ciclo e dos botões principais em main.jsx.
const FUNDO = 'linear-gradient(160deg, #0A1628 0%, #163B75 55%, #1E4FA0 100%)';
const BOTAO = 'linear-gradient(135deg, #163B75 0%, #2F6FED 100%)';

// Fundo em toda a tela e um cartão central; no computador o cartão não passa de 440px.
function Moldura({ T, ancora, titulo, apoio, children }) {
  return (
    <main style={{
      position: 'fixed', inset: 0, overflowY: 'auto', background: FUNDO, fontFamily: T.font, display: 'flex',
      padding: 'calc(24px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom))',
    }}>
      <div aria-hidden="true" style={{
        position: 'fixed', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(circle at 50% 30%, rgba(123,174,255,0.28) 0%, rgba(123,174,255,0) 55%)',
      }} />
      <section className="screen-enter" style={{
        position: 'relative', width: '100%', maxWidth: 440, margin: 'auto', textAlign: 'center',
        background: T.card, borderRadius: T.r28, padding: '36px 24px 24px',
        boxShadow: '0 24px 64px rgba(10,22,40,0.45)',
      }}>
        <div style={{ height: 88, marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {ancora}
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.25, color: T.text, marginBottom: 8, textWrap: 'balance' }}>
          {titulo}
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.5, color: T.textSec, textWrap: 'balance', overflowWrap: 'anywhere' }}>{apoio}</p>
        {children}
      </section>
    </main>
  );
}

const Icone = () => (
  <img src="/icons/icon-192.png" width="88" height="88" alt="" style={{ borderRadius: 24, boxShadow: '0 12px 28px rgba(22,59,117,0.32)' }} />
);
const Emoji = ({ children }) => <span aria-hidden="true" style={{ fontSize: 64, lineHeight: 1 }}>{children}</span>;

function BotaoPrincipal({ T, ocupado, onClick, children }) {
  return (
    <button onClick={onClick} disabled={ocupado} style={{
      width: '100%', minHeight: 56, marginTop: 28, padding: '8px 20px', borderRadius: 999, border: 'none',
      background: ocupado ? T.textSec : BOTAO, color: '#fff', fontFamily: T.font, fontSize: 17, fontWeight: 700,
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
      cursor: ocupado ? 'default' : 'pointer', boxShadow: ocupado ? 'none' : '0 10px 24px rgba(47,111,237,0.35)',
    }}>{children}</button>
  );
}

function BotaoDiscreto({ T, ocupado, onClick, children }) {
  return (
    <button onClick={onClick} disabled={ocupado} style={{
      width: '100%', minHeight: 48, marginTop: 8, borderRadius: 999, border: 'none', background: 'none',
      color: T.textSec, fontFamily: T.font, fontSize: 15, fontWeight: 600, cursor: ocupado ? 'default' : 'pointer',
    }}>{children}</button>
  );
}

// Marca do Google nas cores oficiais, sobre branco como ela pede.
function LogoGoogle() {
  return (
    <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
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
      <Moldura T={T} ancora={<Emoji>🔒</Emoji>} titulo="Seu acesso ainda não foi liberado."
        apoio={`Peça a liberação de ${email || 'sua conta'} a quem cuida do app.`}>
        <BotaoPrincipal T={T} ocupado={ocupado} onClick={sair}>{ocupado ? 'Saindo…' : 'Sair'}</BotaoPrincipal>
      </Moldura>
    );
  }

  const aviso = erro || (falhouAoVoltar && !ocupado ? 'Não foi possível entrar. Tente de novo.' : null);
  return (
    <Moldura T={T} ancora={<Icone />} titulo="Entre no Hoje Dá" apoio="Veja quanto ainda dá para gastar hoje, no celular ou no computador.">
      <BotaoPrincipal T={T} ocupado={ocupado} onClick={entrar}>
        <LogoGoogle />{ocupado ? 'Abrindo o Google…' : 'Entrar com Google'}
      </BotaoPrincipal>
      <div role="alert">
        {aviso && (
          <div style={{ marginTop: 14, padding: '12px 16px', borderRadius: T.r14, background: T.redLight, color: T.redText, fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
            {aviso}
          </div>
        )}
      </div>
    </Moldura>
  );
}

// Há sessão, mas não deu para confirmar o acesso e este aparelho não tem dados da pessoa.
export function TelaSemAcessoAoServidor({ T, semRede, onTentar, onSair }) {
  const [saindo, setSaindo] = React.useState(false);
  async function sair() {
    setSaindo(true);
    try { await onSair(); } finally { setSaindo(false); }
  }
  return (
    <Moldura T={T} ancora={<Emoji>{semRede ? '📡' : '😕'}</Emoji>}
      titulo={semRede ? 'Sem internet. Tente de novo.' : 'Não foi possível abrir. Tente de novo.'}
      apoio={semRede ? 'Neste aparelho, o primeiro acesso precisa de conexão.' : 'O servidor não respondeu como esperado.'}>
      <BotaoPrincipal T={T} ocupado={saindo} onClick={onTentar}>Tentar de novo</BotaoPrincipal>
      <BotaoDiscreto T={T} ocupado={saindo} onClick={sair}>{saindo ? 'Saindo…' : 'Sair'}</BotaoDiscreto>
    </Moldura>
  );
}

export function TelaEspera({ T }) {
  return (
    <main role="status" style={{
      position: 'fixed', inset: 0, background: FUNDO, fontFamily: T.font, color: '#fff',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20,
    }}>
      <Icone />
      <span className="fade-in" style={{ fontSize: 16, fontWeight: 600 }}>Entrando…</span>
    </main>
  );
}

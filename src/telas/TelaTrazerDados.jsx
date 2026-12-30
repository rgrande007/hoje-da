// Oferta de levar para a conta o que já está neste aparelho, e o resultado disso.
import { textoDoPeriodo, textoDoResumo } from '../dados/primeiroAcesso.js';
import { Aviso, Botao, Emoji, Moldura } from './TelaLogin.jsx';

// O que foi encontrado ou trazido. `andamento`: um trecho se move na borda de baixo, sem mudar a altura.
function Resumo({ T, resumo, andamento }) {
  const periodo = textoDoPeriodo(resumo.periodo);
  return (
    <div style={{ position: 'relative', overflow: 'hidden', marginTop: 16, padding: '16px', borderRadius: T.r16, background: T.blueLight, color: T.blueDark, fontSize: 16, fontWeight: 700, lineHeight: 1.35 }}>
      {textoDoResumo(resumo)}
      {periodo && <div style={{ marginTop: 2, fontSize: 14, fontWeight: 500 }}>{periodo}</div>}
      {andamento && <span aria-hidden="true" className="barra-andamento" style={{ background: T.blue }} />}
    </div>
  );
}

const nota = (T, espaco) => ({ marginTop: espaco, fontSize: 14, lineHeight: 1.45, color: T.textSec, textWrap: 'balance' });
const alerta = T => ({ marginTop: 12, fontSize: 15, lineHeight: 1.4, fontWeight: 600, color: T.text, textWrap: 'balance' });

const ficaramDeFora = n => n === 1
  ? '1 lançamento ficou de fora: o valor é menor que 1 centavo ou o registro é inválido.'
  : `${n} lançamentos ficaram de fora: o valor é menor que 1 centavo ou o registro é inválido.`;

// email              conta que vai receber os dados
// resumo, resultado  { lancamentos, ciclosAnteriores }; o resumo traz também { periodo }; o resultado, { ignorados, saldoPendente }
// contaTemDados      a conta já tem ciclos
// encerraAtual       a conta tem outro ciclo aberto, e o deste aparelho entra encerrado
// pelaMetade         uma tentativa parou no meio, e a conta pode ter só uma parte
// semCiclo           pela metade e sem ciclo aberto para mostrar: só resta terminar ou sair
// reaberta           pelo menu: a saída é voltar
// erro               texto a mostrar, ou null
// onDesistir         só quando a conta recusa os dados e repetir não adianta
export function TelaTrazerDados({ T, email, resumo, contaTemDados, encerraAtual, pelaMetade, semCiclo, reaberta, ocupado, erro, resultado, onTrazer, onPular, onDesistir, onContinuar, onSair }) {
  if (resultado) {
    return (
      <Moldura T={T} ancora={<Emoji>✅</Emoji>} titulo="Dados trazidos" apoio="Agora eles estão na sua conta, em qualquer aparelho.">
        <Resumo T={T} resumo={resultado} />
        {resultado.ignorados > 0 && <p style={nota(T, 14)}>{ficaramDeFora(resultado.ignorados)}</p>}
        {resultado.saldoPendente === 'mantido_da_conta' && <p style={nota(T, 14)}>O saldo que já estava na sua conta foi mantido.</p>}
        <Botao T={T} onClick={onContinuar}>Continuar</Botao>
        <p style={nota(T, 16)}>A cópia deste aparelho continua guardada.</p>
      </Moldura>
    );
  }

  const apoio = pelaMetade ? 'A última tentativa parou no meio. Ao continuar, nada se repete.'
    : contaTemDados ? 'Sua conta já tem dados. Os deste aparelho serão somados.'
    : 'Leve tudo para a sua conta e veja em qualquer aparelho.';
  const preso = pelaMetade && semCiclo;
  const sairEmbaixo = !preso || onDesistir; // preso, sair é a única outra saída, e fica no lugar do botão
  return (
    <Moldura T={T} ancora={<Emoji>📦</Emoji>} titulo="Dados neste aparelho" apoio={apoio}>
      <Resumo T={T} resumo={resumo} andamento={ocupado} />
      {pelaMetade
        ? <p style={alerta(T)}>{preso ? 'Parte dos dados já está na sua conta. Termine de trazer para continuar.' : 'Parte dos dados já está na sua conta. Os valores podem estar incompletos.'}</p>
        : <p style={alerta(T)}>Traga só se estes dados forem seus.</p>}
      {encerraAtual && <p style={nota(T, 6)}>O ciclo atual deste aparelho entra como encerrado.</p>}
      <Botao T={T} ocupado={ocupado} textoOcupado="Trazendo seus dados…" onClick={onTrazer}>{erro || preso ? 'Tentar de novo' : 'Trazer para minha conta'}</Botao>
      <Aviso T={T}>{erro}</Aviso>
      {ocupado
        ? <p style={{ minHeight: 48, marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, color: T.textSec }}>Deixe o app aberto até terminar.</p>
        : (!preso || !onDesistir) && <Botao T={T} discreto onClick={preso ? onSair : onPular}>{preso ? 'Sair' : pelaMetade ? 'Terminar depois' : reaberta ? 'Voltar' : 'Começar sem eles'}</Botao>}
      {!ocupado && onDesistir && (
        <>
          <Botao T={T} discreto onClick={onDesistir}>Desistir de trazer</Botao>
          <p style={{ ...nota(T, 0), marginBottom: 12 }}>O que já entrou na sua conta fica lá. O resto não será trazido.</p>
        </>
      )}
      <p style={nota(T, 4)}>{!pelaMetade && !reaberta && <>Dá para trazer depois, nas opções.<br /></>}A cópia deste aparelho continua guardada.</p>
      <div style={{ marginTop: 16, paddingTop: 8, borderTop: T.border, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 4, fontSize: 14, color: T.textSec }}>
        <span style={{ overflowWrap: 'anywhere' }}>Entrou como {email || 'sua conta'}</span>
        {!ocupado && sairEmbaixo && (
          <button onClick={onSair} style={{ minHeight: 44, padding: '0 12px', border: 'none', background: 'none', cursor: 'pointer', color: T.blueText, fontFamily: T.font, fontSize: 14, fontWeight: 700 }}>Sair</button>
        )}
      </div>
    </Moldura>
  );
}

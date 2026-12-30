// Oferta de levar para a conta o que já está neste aparelho, e o resultado disso.
import { textoDoResumo } from '../dados/primeiroAcesso.js';
import { Aviso, Botao, Emoji, Moldura } from './TelaLogin.jsx';

// O que foi encontrado ou trazido. `andamento`: a barra de baixo se move, sem mudar a altura.
function Resumo({ T, resumo, andamento }) {
  return (
    <div style={{ position: 'relative', overflow: 'hidden', marginTop: 24, padding: '18px 16px', borderRadius: T.r16, background: T.blueLight, color: T.blueDark, fontSize: 16, fontWeight: 700, lineHeight: 1.35 }}>
      {textoDoResumo(resumo)}
      {andamento && (
        <span aria-hidden="true" style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, height: 5, backgroundSize: '200% 100%', animation: 'shimmer 1.6s linear infinite',
          backgroundImage: `linear-gradient(90deg, ${T.blueMid} 0%, ${T.blue} 50%, ${T.blueMid} 100%)`,
        }} />
      )}
    </div>
  );
}

const nota = (T, espaco) => ({ marginTop: espaco, fontSize: 14, lineHeight: 1.45, color: T.textSec, textWrap: 'balance' });

const ficaramDeFora = n => n === 1
  ? '1 lançamento ficou de fora: o valor é menor que 1 centavo ou o registro é inválido.'
  : `${n} lançamentos ficaram de fora: o valor é menor que 1 centavo ou o registro é inválido.`;

// resumo, resultado  { lancamentos, ciclosAnteriores }; o resultado traz também { ignorados, saldoPendente }
// contaTemDados      a conta já tem ciclos
// interrompida       uma tentativa anterior parou no meio
// erro               texto a mostrar, ou null
// textoPular         reaberta pelo menu, a saída é só voltar
export function TelaTrazerDados({ T, resumo, contaTemDados, interrompida, ocupado, erro, resultado, onTrazer, onPular, textoPular = 'Começar sem eles', onContinuar }) {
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

  const apoio = interrompida ? 'A última tentativa parou no meio. Ao continuar, nada se repete.'
    : contaTemDados ? 'Sua conta já tem dados. Os deste aparelho serão somados.'
    : 'Leve tudo para a sua conta e veja em qualquer aparelho.';
  return (
    <Moldura T={T} ancora={<Emoji>📦</Emoji>} titulo="Encontramos dados neste aparelho" tamanhoTitulo="clamp(15px, 4.4vw, 24px)" apoio={apoio}>
      <Resumo T={T} resumo={resumo} andamento={ocupado} />
      <Botao T={T} ocupado={ocupado} textoOcupado="Trazendo seus dados…" onClick={onTrazer}>{erro ? 'Tentar de novo' : 'Trazer para minha conta'}</Botao>
      <Aviso T={T}>{erro}</Aviso>
      {ocupado
        ? <p style={{ minHeight: 48, marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, color: T.textSec }}>Deixe o app aberto até terminar.</p>
        : <Botao T={T} discreto onClick={onPular}>{textoPular}</Botao>}
      <p style={nota(T, 8)}>A cópia deste aparelho continua guardada.</p>
    </Moldura>
  );
}

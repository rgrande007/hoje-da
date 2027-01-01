// Oferta de levar para a conta o que já está neste aparelho, e o resultado disso.
import { useState } from 'react';
import { textoDoPeriodo, textoDoResumo } from '../dados/primeiroAcesso.js';
import { Aviso, Botao, ContaAtual, Emoji, Moldura } from './TelaLogin.jsx';

// O que foi encontrado ou trazido. `andamento`: um trecho se move na borda de baixo, sem mudar a altura.
function Resumo({ T, resumo, andamento }) {
  const periodo = textoDoPeriodo(resumo.periodo);
  return (
    <div style={{ position: 'relative', overflow: 'hidden', marginTop: 16, padding: 16, borderRadius: T.rP, background: T.marcaClara, color: T.tinta, fontSize: T.fForte, fontWeight: 700, lineHeight: 1.35 }}>
      {textoDoResumo(resumo)}
      {periodo && <div style={{ marginTop: 2, fontSize: T.fTexto, fontWeight: 500 }}>{periodo}</div>}
      {andamento && <span aria-hidden="true" className="barra-andamento" style={{ background: T.marca }} />}
    </div>
  );
}

const nota = (T, espaco) => ({ marginTop: espaco, fontSize: T.fTexto, lineHeight: 1.45, color: T.textSec, textWrap: 'balance' });
const alerta = T => ({ marginTop: 12, fontSize: T.fTexto, lineHeight: 1.4, fontWeight: 600, color: T.text, textWrap: 'balance' });

const ficaramDeFora = n => n === 1
  ? '1 lançamento ficou de fora: o valor é menor que 1 centavo ou o registro é inválido.'
  : `${n} lançamentos ficaram de fora: o valor é menor que 1 centavo ou o registro é inválido.`;

// email              conta que vai receber os dados
// resumo, resultado  { lancamentos, ciclosAnteriores }; o resumo traz também { periodo }; o resultado, { ignorados, saldoPendente }
// confirmar          outra pessoa já respondeu neste aparelho: pergunta de quem são antes de mostrar quantos e de quando
// contaTemDados      a conta já tem ciclos
// encerraAtual       a conta tem outro ciclo aberto, e o deste aparelho entra encerrado
// pelaMetade         uma tentativa parou no meio, e a conta pode ter só uma parte
// semCiclo           pela metade e sem ciclo aberto para mostrar: só resta terminar ou sair
// reaberta           pelo menu: a saída é voltar
// erro               texto a mostrar, ou null
// notaDaCasa         quantos lançamentos já estão na Casa e ficaram de fora, ou null
// onDesistir         só quando a conta recusa os dados e repetir não adianta
export function TelaTrazerDados({ T, painel, email, resumo, confirmar, contaTemDados, encerraAtual, pelaMetade, semCiclo, reaberta, ocupado, erro, resultado, notaDaCasa, onTrazer, onPular, onDesistir, onContinuar, onSair }) {
  const [saoMeus, setSaoMeus] = useState(false);
  if (confirmar && !saoMeus) {
    return (
      <Moldura T={T} painel={painel} ancora={<Emoji T={T}>📦</Emoji>} titulo="Estes dados são seus?" apoio="Há dados guardados neste aparelho, e outra pessoa também já usou o app aqui.">
        <Botao T={T} onClick={() => setSaoMeus(true)}>Sim, são meus</Botao>
        <Botao T={T} discreto onClick={onPular}>Não são meus</Botao>
        <ContaAtual T={T} email={email} onSair={onSair} />
      </Moldura>
    );
  }

  if (resultado) {
    return (
      <Moldura T={T} painel={painel} ancora={<Emoji T={T}>✅</Emoji>} titulo="Dados trazidos" apoio="Agora eles estão na sua conta, em qualquer aparelho.">
        <Resumo T={T} resumo={resultado} />
        {resultado.ignorados > 0 && <p style={nota(T, 12)}>{ficaramDeFora(resultado.ignorados)}</p>}
        {notaDaCasa && <p style={nota(T, 12)}>{notaDaCasa}</p>}
        {resultado.saldoPendente === 'mantido_da_conta' && <p style={nota(T, 12)}>O saldo que já estava na sua conta foi mantido.</p>}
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
    <Moldura T={T} painel={painel} ancora={<Emoji T={T}>📦</Emoji>} titulo="Dados neste aparelho" apoio={apoio}>
      <Resumo T={T} resumo={resumo} andamento={ocupado} />
      {pelaMetade
        ? <p style={alerta(T)}>{preso ? 'Parte dos dados já está na sua conta. Termine de trazer para continuar.' : 'Parte dos dados já está na sua conta. Os valores podem estar incompletos.'}</p>
        : <p style={alerta(T)}>Traga só se estes dados forem seus.</p>}
      {encerraAtual && <p style={nota(T, 4)}>O ciclo atual deste aparelho entra como encerrado.</p>}
      <Botao T={T} ocupado={ocupado} textoOcupado="Trazendo seus dados…" onClick={onTrazer}>{erro || preso ? 'Tentar de novo' : 'Trazer para minha conta'}</Botao>
      <Aviso T={T}>{erro}</Aviso>
      {ocupado
        ? <p style={{ minHeight: 48, marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTexto, color: T.textSec }}>Deixe o app aberto até terminar.</p>
        : (!preso || !onDesistir) && <Botao T={T} discreto onClick={preso ? onSair : onPular}>{preso ? 'Sair' : pelaMetade ? 'Terminar depois' : reaberta ? 'Voltar' : 'Começar sem eles'}</Botao>}
      {!ocupado && onDesistir && (
        <>
          <Botao T={T} discreto onClick={onDesistir}>Desistir de trazer</Botao>
          <p style={{ ...nota(T, 0), marginBottom: 12 }}>O que já entrou na sua conta fica lá. O resto não será trazido.</p>
        </>
      )}
      <p style={nota(T, 4)}>{!pelaMetade && !reaberta && <>Dá para trazer depois, nas opções.<br /></>}A cópia deste aparelho continua guardada.</p>
      <ContaAtual T={T} email={email} onSair={!ocupado && sairEmbaixo ? onSair : undefined} />
    </Moldura>
  );
}

// Peças que as telas da Casa dividem: quem é cada pessoa, o estado do mês, o envio que espera a resposta e o campo de valor.
import React from 'react';
import {
  T, BOTAO_CONTINUAR, BOTAO_DESCARTAR, Card, Icone, NumeroGrande, TremorDaMoldura, SO_PARA_LEITOR, VALOR_EM_COLUNA,
  entrouDeUmaVez, focoDoElemento, haptic, teclaDoValor, useLayout, valorDeTexto,
} from '../base.jsx';
import { iniciaisDaCasa, nomesDaCasa, reais, textoDaResposta } from '../dados/regrasCasa.js';
import { estadoDoMes } from './estadoDoMes.js';
import { PerguntaDeSaida } from './guarda.jsx';

const DESENHOS = {
  copiar: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1" /></>,
  semNuvem: <><path d="M3 3l18 18" /><path d="M6.7 7.3A6 6 0 0 0 6 19h11" /><path d="M10 5.3A6 6 0 0 1 17.7 10 4.5 4.5 0 0 1 20.6 17" /></>,
};
export function IconeDaCasa({ nome, tamanho = 24 }) {
  if (!DESENHOS[nome]) return <Icone nome={nome} tamanho={tamanho} />;
  return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{DESENHOS[nome]}</svg>;
}

// ─── Pessoas ────────────────────────────────────────────────────────────────
// `de(id)`: o que mostrar de uma pessoa, na visão de quem olha. `todas`: as que estão na Casa, a posição 1 primeiro.
export function pessoasDaTela(membros, eu) {
  const nomes = nomesDaCasa(membros.map(m => m.nome)), iniciais = iniciaisDaCasa(membros.map(m => m.nome));
  const vistas = membros.map((m, i) => ({
    id: m.pessoa, posicao: m.posicao, inicial: iniciais[i], foto: m.foto_url, nome: nomes[i], sou: m.pessoa === eu, rotulo: m.pessoa === eu ? 'Você' : nomes[i], saiu: Boolean(m.saiu_em),
  }));
  const de = id => vistas.find(p => p.id === id) ?? { id, posicao: 2, inicial: '?', foto: null, nome: 'a outra pessoa', sou: false, rotulo: 'Outra pessoa' };
  return { de, todas: vistas.filter(p => !p.saiu).sort((a, b) => a.posicao - b.posicao) };
}

// A foto, ou a inicial, na cor da pessoa. O nome está sempre escrito ao lado. `naCor`: sobre o gradiente, com anel branco.
export function Pessoa({ pessoa, tamanho = 28, naCor = false }) {
  const [falhou, setFalhou] = React.useState(null);
  const [fundo, texto] = pessoa.posicao === 1 ? [T.pessoaA, T.pessoaATexto] : [T.pessoaB, T.pessoaBTexto];
  const caixa = { width: tamanho, height: tamanho, flexShrink: 0, borderRadius: '50%', boxShadow: naCor ? '0 0 0 2px #FFFFFF' : 'none' };
  if (/^https:\/\//.test(pessoa.foto ?? '') && falhou !== pessoa.foto) {
    return <img src={pessoa.foto} alt="" referrerPolicy="no-referrer" onError={() => setFalhou(pessoa.foto)} style={{ ...caixa, objectFit: 'cover', border: `2px solid ${fundo}`, background: T.bgAlt }} />;
  }
  return (
    <span aria-hidden="true" className="no-grafico" style={{ ...caixa, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: fundo, color: texto, fontSize: tamanho < 28 ? T.fNav : tamanho < 40 ? T.fPeq : T.fTitulo, fontWeight: 800, lineHeight: 1, letterSpacing: pessoa.inicial.length > 1 ? '-0.04em' : 0 }}>{pessoa.inicial}</span>
  );
}

// "Quem pagou?": só as pessoas da Casa. Com uma só não há o que escolher.
export function EscolhaDePessoa({ rotulo, todas, valor, onMudar }) {
  const id = React.useId();
  if (todas.length < 2) return null;
  return (
    <div>
      <div id={id} style={ROTULO}>{rotulo}</div>
      <div role="group" aria-labelledby={id} style={{ display: 'flex', gap: 12 }}>
        {todas.map(p => {
          const escolhida = p.id === valor;
          return (
            <button key={p.id} type="button" data-escolha aria-pressed={escolhida} onClick={() => onMudar(p.id)} style={{
              flex: '1 1 0', minWidth: 0, minHeight: 52, padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer', borderRadius: T.rM,
              border: 'none', boxShadow: escolhida ? T.contorno : `inset 0 0 0 1px ${T.borda}`, background: escolhida ? T.marcaClara : T.card, color: T.text, fontFamily: T.font, fontSize: T.fTexto, fontWeight: escolhida ? 700 : 500,
            }}>
              <Pessoa pessoa={p} tamanho={32} /><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.rotulo}</span>
              {escolhida && <span style={{ display: 'flex', color: T.marcaTexto }}><Icone nome="ok" tamanho={20} /></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export const ROTULO = { marginBottom: 8, fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px', color: T.text };

// ─── Estado do mês ──────────────────────────────────────────────────────────
export function EtiquetaDoMes({ mes, hoje, sozinho }) {
  const { rotulo, icone, cores } = estadoDoMes(mes, hoje, sozinho);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 28, flexShrink: 0, padding: '4px 12px 4px 8px', borderRadius: T.rPilula, border: `1px solid ${cores.borda}`, background: cores.fundo, color: cores.texto, fontSize: T.fPeq, fontWeight: 700, lineHeight: '18px' }}>
      <Icone nome={icone} tamanho={16} traco={2.5} />{rotulo}
    </span>
  );
}

// ─── Envio ──────────────────────────────────────────────────────────────────
// Uma ação de cada vez: o segundo toque não envia, e nada é dado por feito antes da resposta. `recado` é o que não deu certo, para
// mostrar onde a pessoa está; o que deu certo vai para `avisar`, o aviso do app. `enviar` devolve a resposta, ou `null` no toque repetido.
export function useEnvio({ executar, avisar }) {
  const ocupadoRef = React.useRef(false);
  const [enviando, setEnviando] = React.useState(null);
  const [recado, setRecado] = React.useState(null);
  async function enviar(acao, args, contexto, calado) {
    if (ocupadoRef.current) return null;
    ocupadoRef.current = true;
    setRecado(null);
    setEnviando(acao);
    let r;
    try { r = await executar(acao, args); } catch (erro) { r = { situacao: 'erro', erro }; }
    const resposta = textoDaResposta(acao, r, contexto);
    ocupadoRef.current = false;
    setEnviando(null);
    if (resposta.manter) setRecado(resposta);
    else if (resposta.texto && !calado?.()) avisar([resposta.texto, ...resposta.detalhes].join(' '), resposta.tom);
    return { ...resposta, r };
  }
  return { enviar, enviando, recado, limpar: () => setRecado(null), mostrar: setRecado };
}

// Abrir uma janela, ou um passo dela, dispensa o aviso de sucesso do que veio antes, como no resto do app: `avisar(null)`.
// Falha e "Desfazer" ficam; quem decide é quem mostra o aviso. `volta`: a janela que reaparece depois de salvar não é uma nova.
export function useAvisoNaAbertura(janela, avisar, voltaRef) {
  const chave = janela ? `${janela.nome} ${janela.id ?? ''} ${janela.passo ?? ''}` : null;
  React.useEffect(() => {
    if (chave && !voltaRef?.current) avisar(null);
    if (voltaRef) voltaRef.current = false;
  }, [chave]);
}

// Numa pergunta que apaga, ficar é o botão cheio, e apagar, o de contorno, em vermelho.
export const VERMELHO = { color: T.redText, boxShadow: `inset 0 0 0 2px ${T.redText}` };

// `motivo`: por que está desligado, dito também ao leitor de tela. O botão continua no lugar e com o foco: se a internet cai, ou enquanto
// envia, quem usa o teclado não se perde.
export function Botao({ tipo = 'principal', icone = null, desligado = false, enviando = null, descricao, onClick, children, style, ...resto }) {
  const parado = desligado || Boolean(enviando);
  const cheio = tipo === 'principal';
  return (
    <button type="button" {...resto} aria-disabled={parado || undefined} aria-busy={Boolean(enviando) || undefined} aria-describedby={descricao}
      onClick={e => { if (!parado) onClick(e); }} style={{
        minHeight: tipo === 'texto' ? T.toque : 56, minWidth: 0, padding: '8px 16px', border: 'none', borderRadius: tipo === 'texto' ? T.rP : T.rM, cursor: parado ? 'not-allowed' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: T.font, fontSize: T.fTexto, fontWeight: tipo === 'texto' ? 700 : 800, lineHeight: 1.25,
        background: desligado && tipo !== 'texto' ? T.bgAlt : cheio ? T.marcaTexto : tipo === 'texto' ? 'none' : T.card,
        color: desligado ? T.textSec : cheio ? '#FFFFFF' : T.marcaTexto, boxShadow: tipo === 'secundario' && !desligado ? T.contorno : 'none', ...style,
      }}>
      {icone && <IconeDaCasa nome={icone} tamanho={20} />}<span style={{ minWidth: 0 }}>{enviando || children}</span>
    </button>
  );
}

// O que não deu certo, ou o motivo de um botão desligado. `id` liga o texto ao botão.
export function Recado({ recado, id, style }) {
  if (!recado) return null;
  const erro = recado.tom === 'erro';
  return (
    <div id={id} role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: T.rP, textAlign: 'left', background: erro ? T.redLight : T.yellowLight, color: erro ? T.redText : T.yellowText, fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', ...style }}>
      <span style={{ display: 'flex', flexShrink: 0 }}><Icone nome={erro ? 'alerta' : 'info'} tamanho={20} /></span>
      <span>{[recado.texto, ...(recado.detalhes ?? [])].join(' ')}</span>
    </div>
  );
}

// O pé branco da tela, com a frase e os botões. Preso, menos quando tomaria mais de um terço da altura (letra ampliada).
export function PeDaTela({ texto, idDoTexto, icone = null, recado = null, children }) {
  const { formato, altura } = useLayout();
  const emLinha = formato !== 'celular';
  const ref = React.useRef(null);
  const [alto, setAlto] = React.useState(false);
  React.useLayoutEffect(() => {
    const medir = () => setAlto(ref.current.offsetHeight > altura / 3);
    medir();
    const olheiro = new ResizeObserver(medir);
    olheiro.observe(ref.current);
    return () => olheiro.disconnect();
  }, [altura]);
  return (
    <div ref={ref} className="pe" style={{
      ...(!alto && { position: 'sticky', bottom: 0, zIndex: 2 }), marginTop: 'auto', background: T.card, borderTop: T.border,
      padding: `${texto || recado ? 8 : 12}px calc(16px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left))`,
      display: 'flex', flexDirection: emLinha ? 'row' : 'column', alignItems: emLinha ? 'center' : 'stretch', justifyContent: 'center', gap: emLinha ? 24 : 8, ...(emLinha && { paddingTop: 12 }),
    }}>
      {recado ? <Recado recado={recado} style={emLinha ? { maxWidth: 560 } : {}} /> : texto && (
        <p id={idDoTexto} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: emLinha ? T.fTexto : T.fPeq, lineHeight: '20px', color: T.text, textAlign: emLinha ? 'right' : 'center', textWrap: 'balance', ...(emLinha && { maxWidth: 620 }) }}>
          {icone && <span style={{ display: 'flex', flexShrink: 0, color: T.yellowText }}><IconeDaCasa nome={icone} tamanho={20} /></span>}<span>{texto}</span>
        </p>
      )}
      {children && <div style={{ display: 'flex', flexShrink: 0, gap: 12 }}>{children}</div>}
    </div>
  );
}
export const NO_PE = formato => (formato === 'celular' ? { flex: '1 1 0' } : { minWidth: formato === 'trilho' ? 180 : 220 });

// ─── Escolhas numa janela ───────────────────────────────────────────────────
// Sem `escolhido`, tocar já faz (a seta diz isso); com ele, é uma opção marcada, e o botão da janela confirma.
export function CartaoDeOpcao({ titulo, texto, escolhido, desligado = false, onClick, style, ...resto }) {
  const marca = escolhido !== undefined;
  return (
    <button type="button" {...resto} aria-disabled={desligado || undefined} {...(marca && { 'data-escolha': true, 'aria-pressed': escolhido })} onClick={() => { if (!desligado) onClick(); }} style={{
      width: '100%', padding: 16, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', borderRadius: T.rM, border: 'none', fontFamily: T.font, color: T.text, cursor: desligado ? 'not-allowed' : 'pointer',
      background: escolhido ? T.marcaClara : desligado ? T.bgAlt : T.card, boxShadow: escolhido ? T.contorno : `inset 0 0 0 1px ${marca ? T.borda : T.campo}`, ...style,
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: marca ? T.fTexto : T.fTitulo, fontWeight: marca ? 700 : 800, lineHeight: '24px' }}>{titulo}</span>
        <span style={{ display: 'block', fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{texto}</span>
      </span>
      <span style={{ display: 'flex', flexShrink: 0, minWidth: 24, color: T.marcaTexto }}>{marca ? escolhido && <Icone nome="ok" /> : <Icone nome="dir" />}</span>
    </button>
  );
}

// ─── Valor ──────────────────────────────────────────────────────────────────
// Em centavos inteiros, até R$ 999.999,99, o limite do banco para um lançamento.
const MAIS_DIGITOS = 8;
export function useCentavos(inicial = 0) {
  const rawRef = React.useRef(inicial ? String(inicial) : '');
  const [raw, setRaw] = React.useState(rawRef.current);
  const [intocado, setIntocado] = React.useState(inicial > 0); // veio preenchido: o primeiro algarismo põe outro valor no lugar
  const intocadoRef = React.useRef(inicial > 0);
  const [noLimite, setNoLimite] = React.useState(false);
  const relogio = React.useRef(null);
  React.useEffect(() => () => clearTimeout(relogio.current), []);
  function por(novo, veioPronto = false) {
    const limpo = novo.replace(/\D/g, '').replace(/^0+/, '');
    clearTimeout(relogio.current);
    const passou = limpo.length > MAIS_DIGITOS && limpo.length >= rawRef.current.length;
    setNoLimite(passou);
    if (passou) {
      haptic('error');
      relogio.current = setTimeout(() => setNoLimite(false), 1600);
      return;
    }
    rawRef.current = limpo;
    intocadoRef.current = veioPronto;
    setRaw(limpo);
    setIntocado(veioPronto);
  }
  return {
    centavos: Number(raw || 0), intocado, noLimite,
    agora: () => Number(rawRef.current || 0), // o Enter logo depois do algarismo já vale o valor novo
    por: centavos => por(String(centavos), true),
    texto: por,
    colar(texto) { const lido = Math.round(valorDeTexto(texto) * 100); if (lido) por(String(lido)); },
    teclar(tecla) {
      if (tecla === 'C') return por('');
      if (tecla === '⌫') return por(rawRef.current.slice(0, -1));
      haptic('light');
      por((intocadoRef.current ? '' : rawRef.current) + tecla);
    },
  };
}

// O teclado físico numa janela com o teclado desenhado: `onTecla` da Janela.
export function teclaNaJanela(e, campo, confirmar) {
  const tecla = teclaDoValor(e, focoDoElemento(document.activeElement));
  if (!tecla || tecla === 'voltar') return;
  e.preventDefault();
  if (tecla === 'confirmar') confirmar(); else campo.teclar(tecla);
}

const LIMITE = `O valor máximo é ${reais(99999999)}`;
const comPontos = centavos => (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

// No celular, o número grande e o teclado; nos outros formatos, um campo de texto. `gasto`: vermelho e com −, porque é um gasto que entra.
export function CampoDeCentavos({ campo, rotulo, gasto = false, onConfirmar }) {
  const { formato, largura } = useLayout();
  const { centavos, noLimite, intocado } = campo;
  const cor = !centavos ? T.textSec : gasto ? T.redText : T.text;
  if (formato !== 'celular') return <CampoEmLinha campo={campo} rotulo={rotulo} gasto={gasto} grande focoInicial onConfirmar={onConfirmar} />;
  // O foco abre no valor, não no X: assim o Enter confirma o que foi digitado, em vez de fechar a janela.
  return (
    <div role="group" aria-label={rotulo}>
      <div data-foco-inicial tabIndex={-1} aria-live="polite" style={{ position: 'relative', width: 'fit-content', maxWidth: '100%', margin: '0 auto', padding: '4px 12px', borderRadius: T.rP, background: intocado ? T.marcaClara : 'none' }}>
        {noLimite && <TremorDaMoldura />}
        <NumeroGrande valor={(gasto ? -centavos : centavos) / 100} maximo={T.nJanela} largura={Math.min(largura, 560) - 80} cor={cor} falado={`${gasto && centavos ? 'Gasto de ' : ''}${reais(centavos)}`}
          depois={!intocado && <span className="cursor-do-valor" style={{ position: 'absolute', left: '100%', top: 0, width: 2, height: '0.74em', marginLeft: 4, borderRadius: T.rPilula, background: T.marca }} />} />
      </div>
      {noLimite && <div role="status" style={AVISO_DO_LIMITE}>{LIMITE}</div>}
      <div data-digitos style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map(k => (
          <button key={k} type="button" onClick={() => campo.teclar(k)} aria-label={k === '⌫' ? 'Apagar último dígito' : k === 'C' ? 'Limpar valor' : undefined} style={{
            height: 46, borderRadius: T.rP, border: `1px solid ${T.borda}`, background: k === '⌫' ? T.bgAlt : T.card, color: T.text, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: T.fTela, fontWeight: 700, lineHeight: 1, fontFamily: T.font,
          }}>{k === '⌫' ? <Icone nome="apagar" /> : k}</button>
        ))}
      </div>
    </div>
  );
}
const AVISO_DO_LIMITE = { marginTop: 4, textAlign: 'center', fontSize: T.fPeq, fontWeight: 700, lineHeight: '20px', color: T.yellowText };

// Um campo de texto de verdade. Os algarismos entram pelos centavos; o que é colado é lido em reais.
export function CampoEmLinha({ campo, rotulo, idDoRotulo, gasto = false, grande = false, focoInicial = false, erro = null, onConfirmar }) {
  const { centavos, noLimite, intocado } = campo;
  const ref = React.useRef(null);
  function manterNoFim({ target }) {
    const fim = target.value.length;
    if (target.selectionStart === target.selectionEnd && target.selectionStart !== fim) target.setSelectionRange(fim, fim);
  }
  return (
    <div>
      <div className="campo" onMouseDown={e => { if (e.target !== ref.current) { e.preventDefault(); ref.current.focus(); } }} style={{
        position: 'relative', height: grande ? 76 : 52, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 4, cursor: 'text', background: T.card, borderRadius: T.rM, outlineOffset: -2,
        border: grande ? `2px solid ${T.marcaTexto}` : `1px solid ${erro ? T.redText : T.campo}`, color: !centavos ? T.textSec : gasto ? T.redText : T.text, fontFamily: T.fonteNumero, fontSize: grande ? T.nJanela : T.nLista, fontWeight: 800,
      }}>
        {noLimite && <TremorDaMoldura raio={T.rM} />}
        <span aria-hidden="true" style={{ flexShrink: 0, fontSize: grande ? T.fTela : T.fTexto }}>{gasto && centavos ? '−' : ''}R$</span>
        <input ref={ref} className="campo-interno" data-foco-inicial={focoInicial || undefined} inputMode="decimal" autoComplete="off" enterKeyHint="done"
          aria-label={idDoRotulo ? undefined : rotulo} aria-labelledby={idDoRotulo} aria-invalid={Boolean(erro) || undefined} placeholder="0,00" value={centavos ? comPontos(centavos) : ''}
          onFocus={e => { if (intocado || !grande) e.target.select(); }}
          onChange={({ nativeEvent, target }) => (entrouDeUmaVez(nativeEvent) ? campo.colar(nativeEvent.data ?? target.value) : campo.texto(target.value))}
          onPaste={e => { e.preventDefault(); campo.colar(e.clipboardData.getData('text')); }}
          onSelect={manterNoFim}
          onKeyDown={e => { if (e.key === 'Enter' && !e.repeat && onConfirmar) { e.preventDefault(); onConfirmar(); } }}
          style={{ flex: 1, width: '100%', minWidth: 0, height: '100%', padding: 0, border: 'none', background: 'none', color: 'inherit', fontSize: 'inherit', fontWeight: 'inherit', letterSpacing: '-0.012em', fontFamily: 'inherit' }} />
      </div>
      {noLimite && <div role="status" style={{ ...AVISO_DO_LIMITE, textAlign: 'left' }}>{LIMITE}</div>}
    </div>
  );
}

// Sair com um valor digitado: a mesma pergunta do lançamento, presa sob o título da janela.
export function PerguntaDeSair({ onContinuar, onDescartar }) {
  const { formato } = useLayout();
  const ref = React.useRef(null);
  return (
    <PerguntaDeSaida role="alert" texto="Sair sem salvar?" emJanela={formato !== 'celular'}>
      <button ref={ref} type="button" onClick={() => { ref.current.closest('dialog')?.querySelector('[data-foco-inicial]')?.focus(); onContinuar(); }} style={BOTAO_CONTINUAR}>Continuar</button>
      <button type="button" onClick={onDescartar} style={BOTAO_DESCARTAR}>Descartar</button>
    </PerguntaDeSaida>
  );
}

// ─── Linhas ─────────────────────────────────────────────────────────────────
// O emoji da categoria, numa coluna que cresce com a letra.
export const Emoji = ({ children, tamanho = T.fTitulo }) => <span aria-hidden="true" style={{ minWidth: 28, flexShrink: 0, fontSize: tamanho, lineHeight: 1.25, textAlign: 'center' }}>{children}</span>;
export const VALOR = { ...VALOR_EM_COLUNA, flexShrink: 0, marginLeft: 'auto', fontSize: T.fTexto, fontWeight: T.pesoValor, color: T.text };
export const LINK_NO_PAPEL = { minHeight: T.toque, padding: '0 0 0 12px', marginLeft: 'auto', border: 'none', background: 'none', cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.linkNoFundo };
export const LINK = { minHeight: T.toque, minWidth: T.toque, padding: '0 0 0 12px', border: 'none', background: 'none', cursor: 'pointer', fontFamily: T.font, fontSize: T.fTexto, fontWeight: 700, color: T.marcaTexto };
export const FOLHA = { boxShadow: T.sombraFolha };
export const LEITOR = SO_PARA_LEITOR;

export function CartaoCom({ titulo, apoio, children, style }) {
  return (
    <Card style={{ padding: 20, display: 'flex', flexDirection: 'column', minWidth: 0, ...style }}>
      <h2 style={{ fontSize: T.fTitulo, fontWeight: 800, lineHeight: '24px', color: T.text }}>{titulo}</h2>
      {apoio && <div style={{ fontSize: T.fPeq, lineHeight: '20px', color: T.textSec }}>{apoio}</div>}
      {children}
    </Card>
  );
}

// ─── O mês ──────────────────────────────────────────────────────────────────
export const doMes = (lista, id) => lista.filter(item => item.mes_id === id);

// Os lançamentos do mês. Os três últimos e os abertos vêm no retrato; os outros são lidos na hora, e de novo se o mês mudar.
export function useDetalhes({ retrato, mes, lerMes }) {
  const noRetrato = mes && (mes.estado === 'aberto' || [...retrato.meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1)).slice(0, 3).some(m => m.id === mes.id));
  const chave = mes && !noRetrato ? `${mes.id}/${mes.versao}` : null;
  const [lido, setLido] = React.useState({ chave: null });
  const [vez, setVez] = React.useState(0);
  React.useEffect(() => {
    if (!chave) return;
    let vale = true;
    setLido(atual => (atual.chave === chave && atual.dados ? atual : { chave }));
    Promise.resolve(lerMes(mes.id)).catch(() => null).then(r => { if (vale) setLido(r?.lancamentos ? { chave, dados: r } : { chave, falhou: true }); });
    return () => { vale = false; };
  }, [chave, vez]);
  if (noRetrato) return { dados: { lancamentos: doMes(retrato.lancamentos, mes.id), ocorrencias: doMes(retrato.ocorrencias, mes.id) } };
  return { dados: lido.chave === chave ? lido.dados : undefined, falhou: lido.chave === chave && lido.falhou, tentar: () => setVez(v => v + 1) };
}

export function Moldura({ children }) {
  const { formato } = useLayout();
  const lado = formato === 'largo' ? 36 : formato === 'trilho' ? 24 : 16;
  return <div style={{ width: '100%', maxWidth: 1768 + 2 * lado, margin: '0 auto', padding: `0 ${lado}px 24px` }}>{children}</div>;
}

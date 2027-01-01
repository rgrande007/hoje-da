// O estado de um mês da Casa. Única fonte do rótulo, do ícone e da cor: toda tela que mostra um mês usa os três juntos.
import { T } from '../tokens.js';

const ESTADOS = {
  aberto: { id: 'andamento', rotulo: 'Em andamento', icone: 'relogio', cores: T.mesAndamento },
  // terminou e ninguém fechou: a única etiqueta branca, com contorno escuro. Amarelo, vermelho e laranja já dizem outra coisa
  terminado: { id: 'falta_fechar', rotulo: 'Falta fechar', icone: 'agenda', cores: { fundo: T.card, borda: T.tinta, texto: T.tinta } },
  sozinho: { id: 'terminou', rotulo: 'Terminou', icone: 'agenda', cores: { fundo: T.card, borda: T.tinta, texto: T.tinta } },
  fechado: { id: 'a_pagar', rotulo: 'A pagar', icone: 'seta', cores: T.mesAPagar },
  pago: { id: 'pago', rotulo: 'Pago', icone: 'ok', cores: T.mesPago },
};

// `mes`: a linha de `casa_meses`. Aberto é "Em andamento" até o último dia e "Falta fechar" depois dele, também reaberto:
// por isso `hoje` é obrigatório. Com uma pessoa só na Casa não há como fechar, e ele só "Terminou" (`sozinho`). Quem escolheu "Encerrar sem acerto" não pagou nada: só o rótulo muda.
export function estadoDoMes(mes, hoje, sozinho = false) {
  const lido = ESTADOS[mes?.estado] ?? ESTADOS.aberto, estado = lido === ESTADOS.aberto && hoje > mes?.fim ? (sozinho ? ESTADOS.sozinho : ESTADOS.terminado) : lido;
  return mes?.escolha === 'sem_acerto' && estado === ESTADOS.pago ? { ...estado, rotulo: 'Sem acerto' } : estado;
}

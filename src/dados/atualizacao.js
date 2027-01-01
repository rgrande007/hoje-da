// Quando a página passa para uma versão nova do app. O service worker novo instala inteiro e espera; quem o faz assumir é a
// página, e só quando recarregar não tira nada de ninguém: nada aberto e nenhum toque desde que o app abriu ou voltou à vista.
// Senão, na próxima volta ao app ou na próxima abertura. Na primeira visita não há versão antiga: nunca recarrega.
// Quem pede para tentar de novo passa para ela na hora: `abrirMaisNova`, no index.html, que funciona mesmo se este programa quebrar.

const UMA_HORA = 60 * 60 * 1000;

// A volta do Google e o convite valem uma vez: recarregar os gastaria.
export const enderecoDeUmaVezSo = ({ search = '', hash = '' }) => /[?&]code=/.test(search) || hash.startsWith('#convite=');

// Na primeira visita a letra chegou antes de haver quem a guardasse: pede os mesmos endereços de novo, para o app abrir com ela sem internet.
function guardarLetra({ performance, fetch }) {
  for (const { name } of performance.getEntriesByType('resource')) if (/^https:\/\/fonts\.g/.test(name)) fetch(name).catch(() => {});
}

export function criarAtualizacao(janela) {
  const servico = janela.navigator.serviceWorker;
  if (!servico) return { quandoPuder: () => () => {} };
  const documento = janela.document;
  let registro = null, livre = null, tocou = false, intacto = true, trocou = false; // `intacto`: nenhum toque desde que a página abriu
  let primeiraVisita = !servico.controller;
  let conferida = Date.now(); // abrir o app já confere se há versão nova

  function tentar() {
    if (tocou || !livre?.(intacto) || documento.visibilityState !== 'visible' || enderecoDeUmaVezSo(janela.location)) return;
    // Recarregar enquanto a versão nova ainda assume deixa a página aberta até 1 s, e o que se digita nela se perde: espera ela terminar.
    if (trocou) { if (servico.controller?.state !== 'activating') janela.location.reload(); }
    else registro?.waiting?.postMessage({ type: 'ASSUMIR' });
  }

  servico.addEventListener('controllerchange', () => {
    if (primeiraVisita) { primeiraVisita = false; guardarLetra(janela); return; }
    trocou = true; // pedido daqui ou de outra aba: o que já está aberto continua funcionando até recarregar
    servico.controller?.addEventListener('statechange', tentar);
    tentar();
  });
  servico.ready.then(r => {
    registro = r;
    const vigiar = () => r.installing?.addEventListener('statechange', tentar);
    vigiar();
    r.addEventListener('updatefound', vigiar);
    tentar();
  });
  for (const tipo of ['pointerdown', 'keydown', 'wheel']) janela.addEventListener(tipo, () => { tocou = true; intacto = false; }, { capture: true, passive: true });
  documento.addEventListener('visibilitychange', () => {
    tocou = false;
    // Um app que nunca é fechado também fica sabendo da versão nova
    if (registro && documento.visibilityState === 'visible' && Date.now() - conferida >= UMA_HORA) { conferida = Date.now(); registro.update().catch(() => {}); }
    tentar();
  });

  return {
    // `fn(intacto)` diz se não há nada aberto, por salvar ou sendo enviado. Sem ela (trazer dados, tela de erro) nada recarrega.
    quandoPuder(fn) {
      livre = fn;
      tentar();
      return () => { if (livre === fn) livre = null; };
    },
  };
}

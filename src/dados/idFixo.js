// Ids calculados a partir do conteúdo, em vez de sorteados: os mesmos dados viram os mesmos ids para a
// mesma pessoa, em qualquer aparelho. A pessoa entra na conta porque o id é único no banco inteiro.
// SHA-1 próprio porque o do navegador (crypto.subtle) é assíncrono e só existe em HTTPS/localhost. Aqui
// ele só evita coincidências; não protege nada.
function sha1(texto) {
  const bytes = new TextEncoder().encode(texto);
  const bloco = new DataView(new ArrayBuffer((((bytes.length + 8) >> 6) + 1) << 6));
  bytes.forEach((b, i) => bloco.setUint8(i, b));
  bloco.setUint8(bytes.length, 0x80);
  bloco.setUint32(bloco.byteLength - 4, bytes.length * 8);

  const girar = (n, bits) => (n << bits) | (n >>> (32 - bits));
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Int32Array(80);
  for (let inicio = 0; inicio < bloco.byteLength; inicio += 64) {
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      w[i] = i < 16 ? bloco.getInt32(inicio + i * 4) : girar(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999]
        : i < 40 ? [b ^ c ^ d, 0x6ed9eba1]
        : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
        : [b ^ c ^ d, 0xca62c1d6];
      const novo = (girar(a, 5) + f + e + k + w[i]) | 0;
      [a, b, c, d, e] = [novo, a, girar(b, 30), c, d];
    }
    [a, b, c, d, e].forEach((n, i) => { h[i] = (h[i] + n) >>> 0; });
  }
  return h.map(n => n.toString(16).padStart(8, '0')).join('');
}

const marcaDe = uid => sha1(uid.toLowerCase()).slice(0, 8);

// UUID versão 8 (conteúdo livre), em minúsculas. Os 8 últimos dígitos são a marca da pessoa.
// `partes`: o que identifica o item; precisa sobreviver a JSON.stringify.
export function idFixo(uid, partes) {
  const h = sha1(JSON.stringify([uid.toLowerCase(), ...partes]));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(12, 15)}-8${h.slice(15, 18)}-${h.slice(18, 22)}${marcaDe(uid)}`;
}

const FORMATO = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/i;

// Se o id foi calculado para esta pessoa: nenhuma outra conta pode ter um igual.
export const ehIdFixo = (id, uid) => FORMATO.test(id) && id.toLowerCase().endsWith(marcaDe(uid));

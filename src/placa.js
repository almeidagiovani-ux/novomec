// Utilidades de placa (Fase 3): suporte a formato Mercosul (LLLNLNN) e antigo (LLLNNNN).
// Os dois convivem oficialmente no Brasil; nenhum formato válido deve ser rejeitado.

const RE_ANTIGA = /^[A-Z]{3}[0-9]{4}$/;          // ex.: ABC1234
const RE_MERCOUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/; // ex.: ABC1D23

function normalizarPlaca(p) {
  return String(p || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);
}

// Retorna { valido, formato, erro }.
function validarPlaca(p) {
  const placa = normalizarPlaca(p);
  if (placa.length !== 7) {
    return { valido: false, formato: null, erro: 'Placa deve ter 7 caracteres' };
  }
  if (RE_MERCOUL.test(placa)) return { valido: true, formato: 'mercosul', erro: null };
  if (RE_ANTIGA.test(placa)) return { valido: true, formato: 'antiga', erro: null };
  return { valido: false, formato: null, erro: 'Formato de placa invalido' };
}

// Formata para exibicao: "ABC 1D23" ou "ABC 1234".
function formatarPlaca(p) {
  const placa = normalizarPlaca(p);
  if (placa.length !== 7) return placa;
  return placa.slice(0, 3) + ' ' + placa.slice(3);
}

module.exports = { normalizarPlaca, validarPlaca, formatarPlaca, RE_ANTIGA, RE_MERCOUL };

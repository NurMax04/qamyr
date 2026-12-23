// Сапа деңгейі. lite — телефон мен әлсіз видеокарта: жеңіл модель, арзан шейдер. full — компьютер.
// ?lite немесе ?full арқылы қолмен таңдауға болады.
const q = new URLSearchParams(globalThis.location?.search || '');
export const PHONE = !!globalThis.matchMedia?.('(max-width: 760px), (pointer: coarse)').matches;
export const LITE = !q.has('full') && (q.has('lite') || PHONE || !!globalThis.qamyrWeak);

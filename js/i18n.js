// Беттің тілі <html lang>-тан алынады: index.html — қазақша, ru/index.html — орысша.
export const RU = document.documentElement.lang === 'ru';
export const tr = (kk, ru) => (RU ? ru : kk);

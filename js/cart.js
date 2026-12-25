// Себет: localStorage-та сақталады, тапсырыс WhatsApp хабарламасына айналады.
import { PIZZAS, WHATSAPP, FREE_FROM, DELIVERY, money, priceOf } from './data.js';
import { tr } from './i18n.js';

const KEY = 'qamyr-cart', $ = (id) => document.getElementById(id);
const pizzas = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'пицца' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'пиццы' : 'пицц');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };

export function initCart() {
  let items = load().filter((i) => PIZZAS.some((p) => p.id === i.id) && i.n > 0);
  const dlg = $('cart'), list = $('cartList');
  const dish = (i) => PIZZAS.find((p) => p.id === i.id);
  const render = () => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* жеке режим */ }
    const n = items.reduce((s, i) => s + i.n, 0), sum = items.reduce((s, i) => s + priceOf(dish(i), i.size) * i.n, 0), free = sum >= FREE_FROM, total = sum + (free ? 0 : DELIVERY);
    $('cartCount').textContent = n; $('cartOpen').setAttribute('aria-label', tr(`Себет, ${n} пицца`, `Корзина, ${n} ${pizzas(n)}`));
    $('cartEmpty').hidden = n > 0; $('cartFoot').hidden = n === 0; list.hidden = n === 0;
    list.innerHTML = items.map((i, k) => `<li class="line"><div><p class="line__name">${dish(i).name}</p><p class="line__meta">${i.size} см, ${money(priceOf(dish(i), i.size))}</p></div>
      <div class="qty"><button type="button" data-k="${k}" data-d="-1" aria-label="${dish(i).name}: ${tr('біреуін алып тастау', 'убрать одну')}">−</button><b>${i.n}</b><button type="button" data-k="${k}" data-d="1" aria-label="${dish(i).name}: ${tr('тағы біреу', 'ещё одну')}">+</button></div></li>`).join('');
    $('cartSum').textContent = money(total); $('cartNote').textContent = free ? tr('Жеткізу тегін.', 'Доставка бесплатная.') : tr(`Жеткізу ${money(DELIVERY)}. Тағы ${money(FREE_FROM - sum)} қоссаңыз, тегін.`, `Доставка ${money(DELIVERY)}. Добавьте ещё на ${money(FREE_FROM - sum)}, и привезём бесплатно.`);
    const msg = [tr('Сәлем, Qamyr! Тапсырыс:', 'Здравствуйте, Qamyr! Заказ:'), ...items.map((i) => `${dish(i).name}, ${i.size} см × ${i.n} = ${money(priceOf(dish(i), i.size) * i.n)}`), `${tr('Барлығы', 'Итого')}: ${money(total)}`, tr('Мекенжайым: ', 'Мой адрес: ')].join('\n');
    $('cartSend').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
  };
  const open = () => { dlg.showModal(); }, close = () => { dlg.classList.add('is-closing'); setTimeout(() => { dlg.classList.remove('is-closing'); dlg.close(); }, 220); };
  list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const { k, d } = b.dataset, i = items[k]; i.n += +d; if (i.n < 1) items.splice(k, 1); render(); (list.querySelector(`[data-k="${k}"][data-d="${d}"]`) || $('cartClose')).focus(); });
  $('cartOpen').addEventListener('click', open); $('cartClose').addEventListener('click', close);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); }); dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  $('cartToMenu').addEventListener('click', () => { close(); document.getElementById('menu').scrollIntoView({ behavior: 'smooth' }); });
  render();
  return { add(p, size) { const f = items.find((i) => i.id === p.id && i.size === size); f ? f.n++ : items.push({ id: p.id, size, n: 1 }); render(); const c = $('cartCount'); c.classList.remove('is-pop'); void c.offsetWidth; c.classList.add('is-pop'); } };
}

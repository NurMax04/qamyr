// 3D ашылмаса да (WebGL жоқ, CDN жетпейді) мәзір мен тапсырыс жұмыс істей береді. Бұл файл сыртқы кітапханаға тәуелсіз.
import { PIZZAS, money, priceOf } from './data.js';
import { initCart } from './cart.js';

export function runFallback(cart = initCart()) {
  const $ = (id) => document.getElementById(id); let dish = PIZZAS[0], size = 30;
  document.body.classList.remove('is-loading', 'is-dark'); document.body.classList.add('no-3d'); $('loader')?.remove();
  const label = () => { $('menuDesc').textContent = dish.desc; $('price').textContent = money(priceOf(dish, size)); };
  $('menuList').innerHTML = PIZZAS.map((p, i) => `<label class="dish"><input type="radio" name="pizza" value="${p.id}"${i ? '' : ' checked'}><span class="dish__name"><i>${p.name}</i><i aria-hidden="true">${p.name}</i></span></label>`).join('');
  $('menuList').onchange = (e) => { dish = PIZZAS.find((p) => p.id === e.target.value); label(); };
  $('sizes').onchange = (e) => { size = +e.target.value; label(); };
  $('addBtn').onclick = () => cart.add(dish, size);
  label();
}

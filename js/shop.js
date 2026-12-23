// Мәзір тізімі, баға және себет. 3D-ге тәуелсіз: бет ашылған бойда жұмыс істейді, 3D пицца кейін қосылады (js/menu.js).
import { PIZZAS, money, priceOf } from './data.js';
import { initCart } from './cart.js';

export function initShop() {
  const $ = (id) => document.getElementById(id), cart = initCart(), shop = { cart, dish: PIZZAS[2], size: 30, on: {} };
  const label = () => { $('menuDesc').textContent = shop.dish.desc; $('price').textContent = money(priceOf(shop.dish, shop.size)); };
  $('menuList').innerHTML = PIZZAS.map((p) => `<label class="dish"><input type="radio" name="pizza" value="${p.id}"${p === shop.dish ? ' checked' : ''}><span class="dish__name"><i>${p.name}</i><i aria-hidden="true">${p.name}</i></span></label>`).join('');
  $('menuList').addEventListener('change', (e) => { shop.dish = PIZZAS.find((p) => p.id === e.target.value); label(); shop.on.select?.(shop.dish); });
  $('sizes').addEventListener('change', (e) => { shop.size = +e.target.value; label(); shop.on.size?.(shop.size); });
  $('addBtn').addEventListener('click', () => { cart.add(shop.dish, shop.size); shop.on.add?.(); });
  label(); return shop;
}

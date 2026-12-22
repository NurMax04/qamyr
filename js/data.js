// Мәзір мен байланыс деректері. Бағаны, құрамын және телефонды осы жерден өзгертіңіз.
export const WHATSAPP = '77000000000';
export const FREE_FROM = 5000, DELIVERY = 700;
export const SIZES = { 25: .8, 30: 1, 40: 1.45 };
export const PIZZAS = [
  { id: 'margarita', name: 'Маргарита', price: 2690, desc: 'Сан-Марцано қызанағы, фиор ди латте, насыбайгүл. Қалғаны осыдан басталған.' },
  { id: 'pepperoni', name: 'Пепперони', price: 3290, desc: 'Он алты тілім пепперони. Он жетіншісін Бәке жеп қойған.' },
  { id: 'qazy', name: 'Қазы', price: 4490, desc: 'Жылқы қазысы, қызыл пияз, моцарелла. Жұмада түске дейін бітеді.' },
  { id: 'cheese', name: 'Төрт ірімшік', price: 3690, desc: 'Моцарелла, пекорино, пармезан, горгонзола. Соуссыз, өкінішсіз.' },
  { id: 'mushroom', name: 'Саңырауқұлақ', price: 3190, desc: 'Пеште қуырылған шампиньон, моцарелла, жас шөп.' },
  { id: 'garden', name: 'Бақша', price: 2990, desc: 'Болгар бұрышы, шие қызанақ, зәйтүн, қызыл пияз. Етсіз.' },
];
export const money = (n) => n.toString().replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0₸';
export const priceOf = (p, size) => Math.round(p.price * SIZES[size] / 10) * 10;

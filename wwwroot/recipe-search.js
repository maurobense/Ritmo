import { searchFoods } from './food-search.js?v=54';

export function bindRecipeSearch(container) {
  const input=container.querySelector('[data-recipe-search]'),grid=container.querySelector('[data-own-recipes]');
  if(!input||!grid)return;
  const cards=[...grid.children],empty=container.querySelector('[data-recipe-search-empty]'),count=container.querySelector('[data-recipe-count]');
  input.addEventListener('input',()=>{
    const matches=searchFoods(cards,input.value,card=>card.dataset.recipeName);
    cards.forEach(card=>{card.hidden=true;});matches.forEach(({item})=>{item.hidden=false;grid.append(item);});
    empty.hidden=matches.length>0;count.textContent=`${matches.length} ${matches.length===1?'receta':'recetas'}`;
  });
}

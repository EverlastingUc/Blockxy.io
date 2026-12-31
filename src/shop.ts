export const shopCategories=["All","Body","Hat","Hair","Eyes","Face","Top","Back","Bottom","Hands","Shoes","Emotes","Titles","Emblems"] as const;
type Category=typeof shopCategories[number];
export type ShopItem={id:string;name:string;category:Exclude<Category,"All">;image:string;owned?:boolean;wishlisted?:boolean};
export const shopItems:readonly ShopItem[]=[];
export function filterShop(items:readonly ShopItem[],category:Category,tab:"Catalog"|"Owned"|"Wishlist"){
  return items.filter(item=>(category==="All"||item.category===category)&&(tab==="Catalog"||tab==="Owned"&&item.owned||tab==="Wishlist"&&item.wishlisted));
}
export function mountShop(root:HTMLElement){
  let category:Category="All",tab:"Catalog"|"Owned"|"Wishlist"="Catalog";
  const node=(tag:string,text="",className="")=>{const n=document.createElement(tag);n.textContent=text;n.className=className;return n;};
  function button(text:string,selected:boolean,action:()=>void){const b=document.createElement("button");b.type="button";b.textContent=text;b.setAttribute("aria-pressed",String(selected));b.addEventListener("click",action);return b;}
  function render(){
    root.replaceChildren();
    const toolbar=node("nav","","shop-toolbar");toolbar.setAttribute("aria-label","Shop collections");
    for(const value of ["Catalog","Owned","Wishlist"] as const)toolbar.append(button(value,tab===value,()=>{tab=value;render();}));
    const layout=node("div","","shop-layout"),sidebar=node("nav","","shop-categories");sidebar.setAttribute("aria-label","Shop categories");
    for(const value of shopCategories)sidebar.append(button(value,category===value,()=>{category=value;render();}));
    const products=node("section","","shop-products"),heading=node("div","","shop-heading");
    const items=filterShop(shopItems,category,tab);
    heading.append(node("h3",category==="All"?"All items":category),node("span",items.length+" items"));products.append(heading);
    if(!items.length){const empty=node("div","","shop-empty");empty.append(node("strong",tab==="Owned"?"No owned items":tab==="Wishlist"?"No wishlist items":"No items released yet"));products.append(empty);}
    else{const grid=node("div","","shop-grid");for(const item of items){const card=node("article","","shop-item");const image=document.createElement("img");image.src=item.image;image.alt=item.name;card.append(image,node("strong",item.name));grid.append(card);}products.append(grid);}
    layout.append(sidebar,products);root.append(toolbar,layout);
  }
  return {open(){category="All";tab="Catalog";render();}};
}

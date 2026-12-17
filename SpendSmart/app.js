const $ = s => document.querySelector(s);
const CATS = ["Food","Transport","Shopping","Bills","Education","Health","Entertainment","Salary","Other"];
const fmt = new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2});
const money = n => fmt.format(n);
const esc = v => String(v).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const today = () => { const d=new Date(); return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10); };
const read = (k,f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)); } catch { toast("Couldn't save. Browser storage is full or blocked."); } };
const list = k => { const v=read(k,[]); return Array.isArray(v)?v:[]; };

// Same keys as the old version, so existing data carries over
const K = {tx:"spendsmart_transactions_v1",budget:"spendsmart_monthly_budget_v1",goals:"spendsmart_goals",bills:"spendsmart_bills",theme:"spendsmart_theme"};
let tx=list(K.tx), goals=list(K.goals), bills=list(K.bills), budget=Number(read(K.budget,10000))||10000;
let editing=null, limit=50, query="", kind="all", timer;

function toast(msg,undo){
  const t=$("#toast"); t.textContent=msg;
  if(undo){const b=document.createElement("button");b.textContent="Undo";b.onclick=()=>{undo();t.className="";};t.append(b);}
  t.className="show"; clearTimeout(timer); timer=setTimeout(()=>t.className="",4000);
}
function stats(){
  const month=today().slice(0,7), s={in:0,out:0,month:0,cats:{}};
  for(const t of tx){
    if(t.type==="income"){s.in+=t.amount;continue;}
    s.out+=t.amount;
    if(t.date.startsWith(month)){s.month+=t.amount;s.cats[t.category]=(s.cats[t.category]||0)+t.amount;}
  }
  return s;
}
const bar=(v,max)=>`<div class="bar"><i class="${v>max?"over":""}" style="width:${Math.min(100,max?v/max*100:0)}%"></i></div>`;
const row=t=>`<div class="line"><span>${esc(t.title)}<small>${esc(t.category)}, ${esc(t.date)}</small></span><b class="${t.type==="income"?"in":"out"}">${t.type==="income"?"+":"−"}${money(t.amount)}</b><button class="ghost" data-act="edit" data-id="${esc(t.id)}">Edit</button><button class="ghost" data-act="del" data-id="${esc(t.id)}">Delete</button></div>`;
const sorted=()=>[...tx].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);

const views={
  home(){
    const s=stats(), now=new Date(), days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()-now.getDate()+1;
    const cats=Object.entries(s.cats).sort((a,b)=>b[1]-a[1]);
    return `<section class="hero">Safe to spend today<strong>${money(Math.max(0,(budget-s.month)/days))}</strong>${s.month>budget?`You are ${money(s.month-budget)} over this month's budget.`:`${money(budget-s.month)} left for ${days} day(s).`}</section>
    <div class="grid"><section class="card"><h2>All time</h2><div class="line"><span>Balance</span><b>${money(s.in-s.out)}</b></div><div class="line"><span>Income</span><b class="in">${money(s.in)}</b></div><div class="line"><span>Expenses</span><b class="out">${money(s.out)}</b></div></section>
    <section class="card"><h2>This month by category</h2>${cats.map(([c,v])=>`<div><div class="row"><span>${esc(c)}</span><b>${money(v)}</b></div>${bar(v,s.month)}</div>`).join("")||"Add an expense to see where your money goes."}</section>
    <section class="card"><h2>Recent</h2>${sorted().slice(0,4).map(row).join("")||"Tap + to add your first transaction."}</section></div>`;
  },
  activity(){
    return `<div class="row"><input id="q" type="search" placeholder="Search" aria-label="Search" value="${esc(query)}"><select id="kind" aria-label="Type">${["all","expense","income"].map(k=>`<option ${k===kind?"selected":""}>${k}</option>`).join("")}</select><button data-act="csv">Export</button></div><section class="card" id="rows">${rows()}</section>`;
  },
  plan(){
    const s=stats();
    return `<div class="grid"><section class="card"><h2>Monthly budget</h2><span>${money(s.month)} of ${money(budget)}</span>${bar(s.month,budget)}<form data-form="budget"><input name="v" type="number" min="1" value="${budget}" aria-label="Budget" required><button>Save budget</button></form></section>
    <section class="card"><h2>Monthly bills</h2>${bills.map(b=>`<div class="line"><span>${esc(b.name)}<small>Due on day ${b.day}, ${money(b.amount)}</small></span>${b.paid===today().slice(0,7)?"Paid":`<button data-act="pay" data-id="${b.id}">Mark paid</button>`}<button class="ghost" data-act="unbill" data-id="${b.id}">Remove</button></div>`).join("")}<form data-form="bill"><input name="name" placeholder="Bill name" required><div class="row"><input name="amount" type="number" min="1" placeholder="Amount" required><input name="day" type="number" min="1" max="31" placeholder="Due day" required></div><button>Add bill</button></form></section>
    <section class="card"><h2>Savings goals</h2>${goals.map(g=>`<div><div class="row"><span>${esc(g.name)}<small>${money(g.saved)} of ${money(g.target)}</small></span><button data-act="save" data-id="${g.id}">Add money</button><button class="ghost" data-act="ungoal" data-id="${g.id}">Remove</button></div><div class="bar"><i style="width:${Math.min(100,g.saved/g.target*100)}%"></i></div></div>`).join("")}<form data-form="goal"><input name="name" placeholder="Goal name" required><input name="target" type="number" min="1" placeholder="Target amount" required><button>Add goal</button></form></section></div>`;
  },
  tools(){
    return `<div class="grid"><section class="card"><h2>Split a bill</h2><form data-form="split"><input name="total" type="number" min="1" step="0.01" placeholder="Bill total" required><input name="n" type="number" min="2" placeholder="People" required><button>Split</button><output></output></form></section>
    <section class="card"><h2>EMI calculator</h2><form data-form="emi"><input name="p" type="number" min="1" placeholder="Loan amount" required><input name="r" type="number" min="0" step="0.01" placeholder="Interest % per year" required><input name="n" type="number" min="1" placeholder="Months" required><button>Calculate</button><output></output></form></section></div>`;
  }
};
function rows(){
  const found=sorted().filter(t=>(kind==="all"||t.type===kind)&&`${t.title} ${t.category} ${t.note||""}`.toLowerCase().includes(query.toLowerCase()));
  return (found.slice(0,limit).map(row).join("")||"No matching transactions.")+(found.length>limit?'<button data-act="more">Show more</button>':"");
}
function render(){
  const name=views[location.hash.slice(1)]?location.hash.slice(1):"home";
  $("#view").innerHTML=views[name]();
  document.querySelectorAll("nav a").forEach(a=>a.hash==="#"+name?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
}
const commit=()=>{write(K.tx,tx);write(K.goals,goals);write(K.bills,bills);render();};

function open(t){
  const f=$("#tx"); f.reset(); editing=t||null;
  $("#sheet-title").textContent=t?"Edit transaction":"Add transaction";
  f.elements.date.value=today();
  if(t) for(const k of ["type","amount","title","category","date","note"]) f.elements[k].value=t[k]??"";
  $("#sheet").returnValue=""; $("#sheet").showModal();
}
$("#tx").category.innerHTML=CATS.map(c=>`<option>${c}</option>`).join("");
$("#add").onclick=()=>open();
$("#tx").addEventListener("submit",e=>{
  if(e.submitter?.value!=="save")return;
  const d=Object.fromEntries(new FormData(e.target));
  const item={...d,title:d.title.trim(),amount:Number(d.amount),id:editing?.id||uid(),createdAt:editing?.createdAt||Date.now()};
  if(!item.title){e.preventDefault();toast("Enter a title.");return;}
  tx=editing?tx.map(t=>t.id===item.id?item:t):[...tx,item];
  commit(); toast("Transaction saved");
});

const actions={
  edit:id=>open(tx.find(t=>t.id===id)),
  del:id=>{const old=tx.find(t=>t.id===id);tx=tx.filter(t=>t!==old);commit();toast("Transaction deleted",()=>{tx.push(old);commit();});},
  more:()=>{limit+=50;$("#rows").innerHTML=rows();},
  pay:id=>{const b=bills.find(b=>b.id===id);b.paid=today().slice(0,7);tx.push({id:uid(),type:"expense",title:b.name,amount:b.amount,category:"Bills",date:today(),note:"",createdAt:Date.now()});commit();toast("Bill paid and added to expenses");},
  unbill:id=>{const old=bills.find(b=>b.id===id);bills=bills.filter(b=>b!==old);commit();toast("Bill removed",()=>{bills.push(old);commit();});},
  save:id=>{const n=Number(prompt("Amount to add (₹)"));if(n>0){goals.find(g=>g.id===id).saved+=n;commit();}},
  ungoal:id=>{const old=goals.find(g=>g.id===id);goals=goals.filter(g=>g!==old);commit();toast("Goal removed",()=>{goals.push(old);commit();});},
  csv:()=>{
    if(!tx.length)return toast("Nothing to export yet.");
    const cell=v=>`"${String(v??"").replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`;
    const csv=[["Title","Type","Category","Date","Amount (INR)","Note"],...tx.map(t=>[t.title,t.type,t.category,t.date,t.amount,t.note])].map(r=>r.map(cell).join(",")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv"}));a.download="spendsmart.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
};
$("#view").addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(b)actions[b.dataset.act](b.dataset.id);});
$("#view").addEventListener("submit",e=>{
  e.preventDefault();
  const f=e.target, d=Object.fromEntries(new FormData(f)), out=f.querySelector("output");
  switch(f.dataset.form){
    case "budget": budget=Number(d.v);write(K.budget,budget);render();toast("Budget saved");break;
    case "bill": bills.push({id:uid(),name:d.name,amount:+d.amount,day:+d.day});commit();break;
    case "goal": goals.push({id:uid(),name:d.name,target:+d.target,saved:0});commit();break;
    case "split": out.textContent=`Each person pays ${money(d.total/d.n)}`;break;
    case "emi": {const r=d.r/1200,n=+d.n,emi=r?d.p*r/(1-(1+r)**-n):d.p/n;out.textContent=`EMI ${money(emi)} per month, total interest ${money(emi*n-d.p)}`;}
  }
});
let wait;
$("#view").addEventListener("input",e=>{
  if(!["q","kind"].includes(e.target.id))return;
  clearTimeout(wait);wait=setTimeout(()=>{if(!$("#q"))return;query=$("#q").value;kind=$("#kind").value;limit=50;$("#rows").innerHTML=rows();},150);
});
const theme=t=>document.documentElement.dataset.theme=t;
theme(read(K.theme,matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"));
$("#theme").onclick=()=>{const t=document.documentElement.dataset.theme==="dark"?"light":"dark";theme(t);write(K.theme,t);};
addEventListener("hashchange",render);
render();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");

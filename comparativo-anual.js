/* Fortal · períodos equivalentes. Somente leitura da visão executiva. */
(function(root){
'use strict';
const names='Janeiro Fevereiro Março Abril Maio Junho Julho Agosto Setembro Outubro Novembro Dezembro'.split(' ');
const pad=n=>String(n).padStart(2,'0'),month=(y,i)=>y+'-'+pad(i+1);
const last=(y,i)=>new Date(Date.UTC(y,i+1,0)).getUTCDate();
const date=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+'T12:00Z').toJSON()?.slice(0,10)===d;
const cents=n=>Math.round((Number(n)||0)*100+1e-6);
const round=n=>cents(n)/100;
const sum=(xs,f)=>xs.reduce((n,x)=>n+cents(f(x)),0)/100;
const pct=(n,d)=>d>0?round(n*100/d):null;
const brDate=d=>date(d)?d.split('-').reverse().join('/'):'—';
const label=k=>names[+k.slice(5)-1]+' de '+k.slice(0,4);
const esc=s=>String(s??'').replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const br=n=>money.format(n||0),dec=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
const defs=(group,rows)=>rows.map(([id,name,dir=1,format='money'])=>({id,name,dir,format,group}));
const sales=defs('Vendas',[
 ['vgv','VGV vendido'],['n','Vendas',1,'n'],['ticket','Ticket médio vendido'],['valendo','VGV ativo'],
 ['ativas','Vendas ativas',1,'n'],['ticketAtivo','Ticket médio ativo'],['distratos','Taxa de distratos',-1,'pct'],
 ['caiu','VGV que caiu',-1],['perdas','Vendas que caíram',-1,'n'],['pendenteCRM','VGV por lançar',0],
 ['gerada','Comissões geradas'],['fortal','Comissão da Fortal'],['equipe','Comissão da equipe',0],
 ['taxa','Comissão sobre VGV ativo',1,'pct'],['comVenda','Comissão por venda ativa'],
 ['fortalVenda','Fortal por venda ativa'],['retencao','Parte da Fortal sobre a comissão',1,'pct']
]);
const received=defs('Recebimentos',[
 ['bruto','Comissões recebidas'],['recebido','Recebido pela Fortal'],['repasses','Parte da equipe nas baixas',0],
 ['parcelas','Parcelas recebidas',1,'n'],['entradas','Entradas de clientes',0],['pagas','Entradas pagas',0,'n']
]);
const open=defs('Em aberto hoje',[
 ['aberta','A receber · Fortal',0],['abertaBruta','A receber · bruto',0],['equipeAberta','Parte da equipe',0],
 ['atraso','Em atraso',0],['prazo','No prazo',0],['repassesN','Parcelas a receber',0,'n'],['atrasoN','Parcelas em atraso',0,'n'],
 ['pctAtraso','Percentual em atraso · Fortal',0,'pct'],['confirmar','A confirmar',0],['confirmarBruto','A confirmar · bruto',0],['programada','Programado a confirmar',0]
]);
const finance=defs('Caixa PJ',[
 ['ll','Lucro líquido operacional'],['lb','Lucro bruto'],['receita','Receita de intermediação'],
 ['corr','Repasses pagos',0],['gastos','Custos operacionais',-1],['ml','Margem líquida',1,'pct'],['mb','Margem bruta',1,'pct'],
 ['pesoCustos','Custos sobre a receita',-1,'pct'],['custoVenda','Custo operacional por venda ativa',-1],
 ['mktVenda','Marketing por venda ativa',-1],['retMkt','Comissão da Fortal por R$ 1 de marketing'],
 ['socios','Retiradas líquidas dos sócios',0],['sobra','Sobra após retiradas'],['aplicacoes','Aplicações líquidas',0],
 ['entra','Entradas no extrato',0],['sai','Saídas no extrato',0],['variacao','Variação do saldo',0]
]);
const stock=x=>x.group==='Em aberto hoje';
const bank=x=>['Caixa PJ','Custos detalhados','Receita e repasses'].includes(x.group);
function compare(a,b,d){
 if(!Number.isFinite(a)||!Number.isFinite(b)||stock(d))return null;
 const delta=round(a-b);
 return {delta,percent:d.format==='pct'||b<=0?null:pct(delta,b),result:Math.sign(delta)*d.dir||0};
}
// Uma parcela só ocupa um fechamento. A pontualidade usa o prazo contratual.
function totals(rows,today){
 const sure=rows.filter(x=>x.sure),maybe=rows.filter(x=>!x.sure);
 const sub=list=>({emp:sum(list,x=>x.emp),com:sum(list,x=>x.com),n:list.length});
 return {pendente:sub(sure),atraso:sub(sure.filter(x=>x.ref<today)),prazo:sub(sure.filter(x=>x.ref>=today)),
  aConfirmar:sub(maybe),programada:sub(maybe.filter(x=>x.fase==='programado'))};
}
const eligible=x=>!x.p.pago&&!x.p.saldoFluxo&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x.fechamento);
function carry(M){
 const rows=M.lists.aberto.filter(x=>eligible(x)&&x.fechamento<M.period&&x.fechamento<=M.current);
 const groups=new Map();
 for(const x of rows){
  if(!groups.has(x.fechamento))groups.set(x.fechamento,[]);
  groups.get(x.fechamento).push(x);
 }
 const meses=[...groups].sort(([a],[b])=>b.localeCompare(a)).map(([k,linhas])=>({k,linhas,...totals(linhas,M.today)}));
 const prev=totals(rows,M.today),now=M.summary.pendente;
 return {...prev,meses,acumulado:{emp:round(prev.pendente.emp+now.emp),com:round(prev.pendente.com+now.com)}};
}
function book({data,M,match,pctCorretor}){
 const sold=data.sold('').filter(l=>date(l.data)&&l.data<=M.today);
 const soldRows=sold.filter(match),active=data.records.filter(({s,sc})=>!sc.distrato&&match(s));
 const paid=M.lists.historico.filter(x=>date(x.ref)&&x.ref<=M.today);
 const pending=M.lists.aberto.filter(eligible);
 const first=[...sold.map(x=>x.data),...data.records.flatMap(({s,sc})=>[s.dataVenda,s.dataEntrada,...sc.list.map(p=>p.dataPago)])].filter(date).sort()[0];
 return (start,end)=>{
  const k=start.slice(0,7),u=end.slice(0,7),within=d=>date(d)&&d>=start&&d<=end;
  const rows=pending.filter(x=>x.fechamento>=k&&x.fechamento<=u);
  const a=totals(rows,M.today);
  const result={aberta:a.pendente.emp,abertaBruta:a.pendente.com,equipeAberta:round(a.pendente.com-a.pendente.emp),
    atraso:a.atraso.emp,prazo:a.prazo.emp,repassesN:a.pendente.n,atrasoN:a.atraso.n,pctAtraso:pct(a.atraso.emp,a.pendente.emp),
    confirmar:a.aConfirmar.emp,confirmarBruto:a.aConfirmar.com,programada:a.programada.emp};
  if(!first||end<first||start>M.today)return rows.length?result:{};
  const s=data.sum(soldRows.filter(l=>within(l.data)));
  const records=data.records.filter(({s})=>match(s)&&within(s.dataVenda||s.dataEntrada));
  const generated=records.filter(({sc})=>!sc.distrato),n=generated.length;
  const property=sum(generated,x=>x.s.valorImovel);
  const gerada=sum(generated,x=>x.sc.total);
  const fortal=round(generated.reduce((n,{s,sc})=>n+(Number(sc.total)||0)*(100-pctCorretor(s))/100,0));
  const fee=active.filter(({s})=>!s.semEntrada&&within(s.dataEntrada)&&
    (s.entradaPaga===true||s.entradaPaga!==false&&String(s.statusEntrada||'').trim().toLowerCase()==='pago'));
  const flows=paid.filter(x=>within(x.ref)),bruto=sum(flows,x=>x.com),recebido=sum(flows,x=>x.emp);
  return {...result,vgv:s.vgv,n:s.n,ticket:s.n?round(s.vgv/s.n):null,valendo:s.partes.valendo.vgv,
   caiu:s.partes.caiu.vgv,perdas:s.partes.caiu.n,pendenteCRM:s.partes.falta.vgv,
   ativas:n,ticketAtivo:n?round(property/n):null,distratos:pct(records.length-n,records.length),
   gerada,fortal,equipe:round(gerada-fortal),taxa:pct(gerada,property),
   comVenda:n?round(gerada/n):null,fortalVenda:n?round(fortal/n):null,retencao:pct(fortal,gerada),
   bruto,recebido,repasses:round(bruto-recebido),parcelas:flows.length,
   entradas:fee.some(x=>!(x.s.entrada>0))?null:sum(fee,x=>x.s.entrada),pagas:fee.length};
 };
}
// O extrato cobre também dias sem movimento. Unir intervalos antes da leitura
// permite identificar lacunas dentro do mês mesmo com PDFs sobrepostos.
function extratos(cfg){
 const ranges=(Array.isArray(cfg?.importacoes)?cfg.importacoes:[])
  .filter(r=>date(r?.de)&&date(r.ate)&&r.de<=r.ate).sort((a,b)=>a.de.localeCompare(b.de));
 const merged=[];
 for(const {de,ate} of ranges){
  const prev=merged.at(-1);
  if(!prev||Date.parse(de)-Date.parse(prev.ate)>86400000)merged.push({de,ate});
  else if(ate>prev.ate)prev.ate=ate;
 }
 return merged;
}
// Reutiliza o demonstrativo da empresa. O corte é feito antes da soma.
function cashReader(cx,nucleo,today){
 if(!cx||!date(cx.ultimoDia)||!Array.isArray(cx.lancs)||!nucleo?.resultado)return null;
 const until=cx.ultimoDia<today?cx.ultimoDia:today;
 const lines=cx.lancs.filter(l=>date(l.data)&&l.data<=until);
 const initial=cx.cfg?.inicio?.data;
 const ranges=extratos(cx.cfg);
 const first=[date(initial)?initial:null,ranges[0]?.de,lines.map(l=>l.data).sort()[0]].filter(Boolean).sort()[0];
 if(!first)return null;
 function read(start,end){
  if(start>until||end>until||end<first||start>end)return {};
  const included=lines.filter(x=>x.data>=start&&x.data<=end);
  const covered=ranges.some(r=>r.de<=start&&end<=r.ate);
  if(!included.length&&!covered)return {gap:!!ranges.length};
  const r=nucleo.resultado(included,+start.slice(0,4),{},null);
  const val=n=>r.linhas[n-1].total;
  const receita=val(6),lb=val(10),ll=val(22);
  const obj={receita,lb,ll,gastos:round(lb-ll),corr:round(receita-lb),ml:pct(ll,receita),mb:pct(lb,receita),
   socios:-val(23)||0,sobra:val(24),aplicacoes:-val(25)||0,variacao:val(27),
   entra:sum(included,x=>Math.max(0,x.sinal)),sai:sum(included,x=>Math.max(0,-x.sinal))};
  for(const x of r.linhas)if(!x.soma&&x.pos<=21)obj['linha'+x.pos]=x.total*(x.pos<5?1:-1)||0;
  obj.pesoCustos=pct(obj.gastos,receita);
  // Em bases antigas sem datas de importação, manter o teste mensal.
  const gap=ranges.length?!covered:
    r.comMov.slice(+start.slice(5,7)-1,+end.slice(5,7)).includes(false)||first>start;
  return {obj,gap};
 }
 return {read,first,until};
}
function build(input){
 const {M,nucleo,access=false}=input;
 const year=+M.period.slice(0,4),prior=year-1,today=M.today;
 const cash=access?cashReader(input.cx,nucleo,today):null;
 const metrics=[...sales,...received,...open];
 if(access){
  metrics.push(...finance);
  for(const [i,[title,type]] of (nucleo?.LINHAS||[]).entries())if(type==='l'&&i<21)
   metrics.push(...defs(i<9?'Receita e repasses':'Custos detalhados',[['linha'+(i+1),title,i<4?1:i<9?0:-1]]));
 }
 const read=book(input);
 function pair(i,annual=false){
  const k=month(year,i),p=month(prior,i),future=k>today.slice(0,7);
  const cut=k===today.slice(0,7)?+today.slice(8):null;
  const start=annual?year+'-01-01':k+'-01',before=annual?prior+'-01-01':p+'-01';
  const end=k+'-'+pad(cut||last(year,i));
  const partial=!!cut&&cut<last(year,i);
  const prev=p+'-'+pad(partial?Math.min(cut,last(prior,i)):last(prior,i));
  const left=read(start,end),right=read(before,prev);
  let cxEnd=end,cxPrev=prev;
  if(cash&&cash.until>=start&&cash.until<end){
   cxEnd=cash.until;
   const mi=+cxEnd.slice(5,7)-1,day=+cxEnd.slice(8);
   cxPrev=month(prior,mi)+'-'+pad(day===last(year,mi)?last(prior,mi):Math.min(day,last(prior,mi)));
  }
  const a=cash?.read(start,cxEnd)||{},b=cash?.read(before,cxPrev)||{};
  const gap=!!(a.gap||b.gap);
  function join(out,info,from,to,full){
   if(!info.obj)return;
   const sales=to===full?out:read(from,to),n=sales.ativas;
   Object.assign(out,info.obj);
   out.custoVenda=n?round(out.gastos/n):null;
   out.mktVenda=n?round(out.linha11/n):null;
   out.retMkt=out.linha11>0&&Number.isFinite(sales.fortal)?round(sales.fortal/out.linha11):null;
  }
  join(left,a,start,cxEnd,end);join(right,b,before,cxPrev,prev);
  // Valor de referência do período anterior, sem afetar os dois cortes da variação.
  const fullPrev=annual?prior+'-12-31':p+'-'+pad(last(prior,i));
  const refEnd=cash&&cash.until<fullPrev?cash.until:fullPrev;
  let previousFull=right,previousGap=!!b.gap;
  if(prev!==fullPrev||cxPrev!==refEnd){
   previousFull=read(before,fullPrev);
   const full=cash?.read(before,refEnd)||{};
   join(previousFull,full,before,refEnd,fullPrev);
   previousGap=!!full.gap;
  }
  return {previousFull,previousGap,refEnd,fullPrev,currentGap:!!a.gap,k,p,start,before,end,prev,cxEnd,cxPrev,partial,future,gap,left,right,
   row(d){
    const x=left[d.id]??null,y=right[d.id]??null;
    const diff=future||bank(d)&&gap?null:compare(x,y,d);
    return {x,y,diff};
   }};
 }
 const months=names.map((_,i)=>pair(i)),index=+M.period.slice(5,7)-1;
 const annual=pair(year===+today.slice(0,4)?+today.slice(5,7)-1:11,true);
 return {year,prior,months,annual,index,selected:months[index],metrics,cash:cash?.until,undated:M.lists.baixasSemData.length};
}

function renderCarry(M,ui){
 const a=M.anteriores;
 if(!a?.meses.length)return '';
 const shown=ui.fvOpen===M.period;
 const item=(title,v,style='')=>`<span class="fv-val ${style}"><small>${title}</small><strong>${br(v.emp)}</strong><small>Bruta ${br(v.com)}</small></span>`;
 const group=g=>{
  const active=ui.fvMonth===g.k;
  const lines=active?g.linhas.map(({s,p,ref,sure,emp,com},i)=>{
   const stage=!sure?'A confirmar':ref<M.today?'Em atraso':'No prazo';
   const prazo=p.diaAConfirmar?label(ref.slice(0,7))+' · dia a confirmar':brDate(ref);
   const desc=[s.empreendimento||s.construtora,s.unidade?'Un. '+s.unidade:'',s.corretor].filter(Boolean).join(' · ');
   return `<button type="button" class="fv-parcela" data-fv-line="${i}">
    <span><b>${esc(s.cliente||'Sem nome')}</b><small>${esc(desc)}</small></span>
    <span>${stage}<small>${prazo} · Parcela ${Number(p.idx)+1}</small></span>
    <span><b>${br(emp)}</b><small>Bruta ${br(com)}</small></span></button>`;
  }).join(''):'';
  return `<div class="fv-title fv-month"><button type="button" class="fx-link" data-fv-go="${g.k}">${label(g.k)}</button>
    <button type="button" class="fx-btn" data-fv-month="${g.k}" aria-expanded="${active}">${active?'Fechar':'Detalhar'} · ${g.linhas.length} ${g.linhas.length===1?'parcela':'parcelas'}</button></div>
    <div class="fv-grid">${item('A receber · '+g.pendente.n,g.pendente)}${item('Em atraso · '+g.atraso.n,g.atraso,'fv-red')}${item('No prazo · '+g.prazo.n,g.prazo)}${item('A confirmar · '+g.aConfirmar.n,g.aConfirmar,'fv-amber')}</div>${lines}`;
 };
 const last=a.meses[0];
 return `<section class="fx-panel" id="fvPast" aria-label="Pendências de meses anteriores">
  <div class="fv-title"><div><h2>Pendências de meses anteriores</h2>
    <span class="fx-muted">Parte da Fortal em ${brDate(M.today)} · ${a.meses.length} ${a.meses.length===1?'fechamento':'fechamentos'}</span></div>
    <button type="button" class="fx-btn" data-fv-open aria-controls="fvGroups" aria-expanded="${shown}">${shown?'Fechar meses':'Ver por mês'}</button></div>
  <div class="fv-grid">${item('A receber anterior',a.pendente)}${item('A receber · '+label(M.period),M.summary.pendente)}
   ${item('Mês + anteriores',a.acumulado,'fv-total')}${item('A confirmar anterior',a.aConfirmar,'fv-amber')}</div>
  <div class="fv-foot"><button type="button" class="fx-link" data-fv-month="${last.k}">${label(last.k)} · ${br(last.pendente.emp)} a receber</button>
   <span>Anteriores em atraso <b class="fv-red">${br(a.atraso.emp)}</b></span><span>No prazo <b>${br(a.prazo.emp)}</b></span>
   <span>${a.pendente.n} ${a.pendente.n===1?'parcela anterior confirmada':'parcelas anteriores confirmadas'}. O total exclui valores a confirmar.</span></div>
  <div id="fvGroups"${shown?'':' hidden'}>${shown?a.meses.map(group).join(''):''}</div></section>`;
}

function view(input,ui={}){
 const v=build(input),mode=ui.fyMode||'mes',p=mode==='mes'?v.selected:v.annual;
 const {year,prior,months,metrics}=v;
 const d=metrics.find(t=>t.id===ui.fyMetric)||metrics.find(t=>t.id==='ll'&&v.cash&&p.left.ll!=null)||metrics[0];
 const groupNames=[...new Set(metrics.map(t=>t.group))];
 const group=name=>metrics.filter(t=>t.group===name);
 const fmt=(x,m,delta=false)=>!Number.isFinite(x)?'—':(delta&&x>0?'+':'')+
   (m.format==='money'?br(x):dec(x)+(m.format==='pct'?(delta?' p.p.':'%'):''));
 function change({diff},m,detail=true){
  if(!diff)return '—';
  const {delta,result,percent}=diff;
  const sign=percent>0?'+':'';
  const pctText=percent==null?'':sign+dec(percent)+'%';
  const who=!delta?'Empate':result?(result>0?year:prior)+' melhor':'';
  const text=[pctText,detail?who:''].filter(Boolean).join(' · ');
  return `<span class="fy-change" data-fy-tone="${result>0?'up':result<0?'down':'neutral'}"><b>${fmt(delta,m,true)}</b>${text?`<small>${text}</small>`:''}</span>`;
 }
 const row=p.row(d),max=Math.max(Math.abs(row.x||0),Math.abs(row.y||0),1);
 function bar(yr,x){
  return `<div class="fy-bar"><span>${yr}</span><i aria-hidden="true"><em class="${x<0?'fy-neg':''}" style="width:${Math.abs(x||0)*100/max}%"></em></i><strong>${fmt(x,d)}</strong></div>`;
 }
 const title=stock(d)?'Em aberto hoje':!row.diff?'Sem base comparável':!row.diff.delta?'Mesmo resultado':!row.diff.result?'Variação':
   (row.diff.result>0?year:prior)+(d.dir<0?' · menor custo ou perda':' · maior resultado');
 function table(items,monthly=false){
  const rows=items.map(item=>{
   const t=monthly?item:p,m=monthly?d:item,r=t.row(m);
   const label=monthly?names[+t.k.slice(5)-1]:esc(m.name);
   const attr=monthly?`data-fy-month="${t.k}"`:`data-fy-metric="${m.id}"`;
   const active=monthly?t.k===v.selected.k:m===d;
   const note=stock(m)?'':monthly&&t.future?'A iniciar':bank(m)&&t.gap?'Extrato incompleto':
    monthly&&(t.partial||bank(m)&&t.cxEnd<t.end)?'Parcial':'';
   const refEnd=bank(m)?t.refEnd:t.fullPrev,compareEnd=bank(m)?t.cxPrev:t.prev;
   const showRef=monthly&&!stock(m)&&prior<+input.M.today.slice(0,4)&&refEnd!==compareEnd&&
    Number.isFinite(t.previousFull[m.id])&&(!bank(m)||!t.previousGap);
   const extra=showRef?`<small>${refEnd===t.fullPrev?'Mês inteiro':'Até '+brDate(refEnd).slice(0,5)} · ${fmt(t.previousFull[m.id],m)}</small>`:'';
   return `<tr${active?' class="fy-active"':''}><th scope="row"><button type="button" ${attr}>${label}</button>${note?`<small>${note}</small>`:''}</th>
    <td data-fy-year="${year}">${fmt(r.x,m)}</td><td data-fy-year="${prior}">${fmt(r.y,m)}${extra}</td><td>${change(r,m)}</td></tr>`;
  }).join('');
  return `<div class="fy-table"><table><thead><tr><th scope="col">${monthly?esc(d.name):'Indicador'}</th><th scope="col">${year}</th><th scope="col">${prior}</th><th scope="col">Diferença</th></tr></thead><tbody>${rows}</tbody></table></div>`;
 }
 function best(side,yr){
  const options=months.filter(t=>{
   if(side==='previousFull')return yr<input.M.today.slice(0,4)&&(!bank(d)||!t.previousGap&&t.refEnd===t.fullPrev)&&Number.isFinite(t.previousFull[d.id]);
   const end=t.end;
   const complete=end===end.slice(0,8)+pad(last(yr,+end.slice(5,7)-1));
   return complete&&end<=input.M.today&&(!bank(d)||(!t.currentGap&&end===t.cxEnd))&&Number.isFinite(t[side][d.id]);
  });
  const amount=options.map(t=>t[side][d.id]).sort((x,y)=>d.dir*(y-x))[0];
  const winners=options.filter(t=>t[side][d.id]===amount).map(t=>names[+t.k.slice(5)-1]);
  const text=!options.length?'Aguardando mês completo':(winners.length>2?winners.length+' meses empatados':winners.join(' e '))+' · '+fmt(amount,d);
  return `<div><small>${d.dir<0?'Menor valor':'Melhor mês'} de ${yr} · meses completos</small><b>${text}</b></div>`;
 }
 const summary=['ll','lb','ml','gastos','vgv','gerada','recebido','aberta'].map(id=>metrics.find(t=>t.id===id)).filter(Boolean);
 function reference(t,name){
  const amount=t.previousFull[d.id];
  if(!Number.isFinite(amount)||stock(d)||prior>=+input.M.today.slice(0,4))return '';
  const note=!bank(d)?'':t.previousGap?' · extrato incompleto':t.refEnd<t.fullPrev?' · até '+brDate(t.refEnd):'';
  return `<div><small>${name}${note}</small><b>${fmt(amount,d)}</b></div>`;
 }
 const lastSale=d.group==='Vendas'?input.data.sold('').filter(l=>input.match(l)&&date(l.data)&&l.data.startsWith(prior+'-'))
  .reduce((latest,l)=>l.data>latest?l.data:latest,''):'';
 const priorLabel='Ano de '+prior+(lastSale?' · última venda em '+brDate(lastSale):'');
 const ref=year===+input.M.today.slice(0,4)?
  reference(v.selected,label(v.selected.p))+reference(v.annual,priorLabel):'';
 const benchmark=ref?`<div class="fy-best" aria-label="Referência do ano anterior"><div><small>Referência de ${prior}</small><b>${esc(d.name)}</b></div>${ref}</div>`:'';
 const detail=mode==='meses'?(d.dir?`<div class="fy-best">${best('left',year)}${best('previousFull',prior)}</div>`:'')+table(months,true):
  table(summary)+groupNames.map(name=>`<details class="fy-block"><summary>${esc(name)}<small>${group(name).length} indicadores</small></summary>${table(group(name))}</details>`).join('');
 const end=bank(d)?p.cxEnd:p.end,prev=bank(d)?p.cxPrev:p.prev;
 const range=(start,end)=>start===end?brDate(end):brDate(start)+' a '+brDate(end);
 const period=stock(d)?'Por mês de origem · posição em '+brDate(input.M.today):
  `${range(p.start,end)} × ${range(p.before,prev)}`;
 const coverage=input.filtered?'Limpe os filtros de corretor e construtora para consultar o Caixa PJ, se tiver acesso.':
  input.access?v.cash?'Extrato PJ até '+brDate(v.cash)+'.'+(p.gap?' Cobertura incompleta. Comparação de caixa suspensa.':
   v.cash<p.start?' Aguardando extrato do período.':p.cxEnd<p.end?' Valores do caixa comparados até essa data nos dois anos.':''):'Caixa PJ sem extrato disponível.':'';
 const opts=groupNames.map(name=>`<optgroup label="${esc(name)}">${group(name).map(t=>`<option value="${t.id}"${t===d?' selected':''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('');
 return `<section id="fyCompare" class="fx-panel" aria-label="Comparativo anual">
  <div class="fy-top"><div><small>Comparativo anual</small><h2>${year} × ${prior}</h2></div>
  <div class="fy-switch">${[['mes',names[v.index]],['ano','Acumulado'],['meses','12 meses']].map(([key,name])=>`<button type="button" data-fy-mode="${key}" aria-pressed="${mode===key}">${name}</button>`).join('')}</div></div>
  <div class="fy-lead"><div><label class="fy-metric">Indicador<select id="fyMetric">${opts}</select></label>
  <div class="fy-note">${mode==='mes'?'Mês selecionado':'Acumulado anual'} · ${period}</div></div>
  <div class="fy-bars">${bar(year,row.x)}${bar(prior,row.y)}</div>
  <div class="fy-winner" aria-live="polite"><strong>${title}</strong>${row.diff?change(row,d,false):''}</div></div>
  <div class="fy-caption">${p.future?'Período futuro. ':p.partial?'Período parcial. Mesmo intervalo nos dois anos. ':''}${coverage} O traço indica ausência de base ou de comparação. ${mode==='meses'?'Toque no mês para abrir todos os indicadores.':'Toque no indicador para comparar os 12 meses.'}</div>
  ${benchmark}${detail}
  <details class="fy-method"><summary>Como ler o comparativo</summary>
   <p>VGV segue as vendas do CRM e do Radar, com as que caíram discriminadas. As comissões geradas consideram os contratos ativos. Recebimentos entram pela data da baixa.${v.undated?' Baixas sem data fora da comparação mensal e anual · '+v.undated+'.':''}</p>
   <p>Em aberto mostra o saldo que resta hoje em cada fechamento. Uma baixa retira a parcela dessa lista. Essa posição não reconstitui o saldo histórico. Valores a confirmar ficam separados.</p>
   <p>A referência mostra o mês selecionado e o ano anterior até o último dado disponível. A variação usa apenas os mesmos períodos nos dois anos.</p>
   ${input.access?'<p>Lucro bruto é a receita de intermediação após repasses. O lucro líquido operacional desconta os custos do Caixa PJ, antes das retiradas dos sócios. Os custos são exibidos como despesas positivas. Menores custos e perdas favorecem o período. Quando há datas de importação, o Radar confere a cobertura do extrato, inclusive em dias sem movimento. Se faltar um trecho, não indica vencedor.</p>':''}
   <p>Variação em relação ao ano anterior. Bases nulas ou negativas ficam sem percentual. Margens variam em pontos percentuais. O melhor mês considera apenas meses completos com dados, inclusive o mês inteiro do ano anterior quando o atual está em andamento.</p>
  </details></section>`;
}
const api={build,view,compare,carry,renderCarry};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.RadarComparativo=api;
})(typeof window==='undefined'?globalThis:window);

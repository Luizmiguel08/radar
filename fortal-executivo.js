/* Fortal · visão operacional. Valores e permissões continuam no motor de vendas do Radar. */
(function(root){
'use strict';
const num=v=>Number.isFinite(Number(v))?Number(v):0;
const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const shortMoney=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const br=v=>money.format(num(v)), reais=v=>shortMoney.format(num(v));
const compact=v=>Math.abs(v)>=1e6?'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi':
  Math.abs(v)>=1000?'R$ '+(v/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil':reais(v);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=x=>String(x??'').trim()||'Não informado';
const key=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const count=(n,one,many)=>n+' '+(n===1?one:many);
const contracts=n=>count(n,'contrato','contratos');
const distinct=xs=>new Set(xs.map(x=>x.s.id)).size;
const total=(xs,f)=>xs.reduce((a,x)=>a+num(f(x)),0);
const iso=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(0,10):'';
const date=d=>iso(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'Sem data';
const dm=d=>iso(d)?d.slice(8,10)+'/'+d.slice(5,7):'Sem data';
const months=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const monthLabel=k=>months[Number(k.slice(5,7))-1]+'/'+k.slice(2,4);
const stepMonth=(d,n)=>{const m=new Date(d.slice(0,7)+'-01T12:00:00Z');m.setUTCMonth(m.getUTCMonth()+n);return m.toISOString().slice(0,7)};
const stepDay=(d,n)=>{const k=new Date(d+'T12:00:00Z');k.setUTCDate(k.getUTCDate()+n);return k.toISOString().slice(0,10)};
const inMonth=(d,k,today)=>!!iso(d)&&iso(d)<=today&&d.slice(0,7)===k;
const activeEntry=s=>s.entradaPaga===true||(s.entradaPaga!==false&&key(s.statusEntrada)==='pago');
const match=(s,f)=>(!f.broker||label(s.corretor)===f.broker)&&(!f.builder||label(s.construtora)===f.builder);
const byName=(a,b)=>a.localeCompare(b,'pt-BR',{numeric:true,sensitivity:'base'});
const emp=x=>x.emp,gross=x=>x.com;
const clientDue=x=>x.tipo==='entrada'?(num(x.s.entrada)>0?num(x.s.entrada):null):
  x.ps.length&&x.ps.every(p=>num(p.valorCliente)>0)?total(x.ps,p=>p.valorCliente):null;

// Um único cronograma por contrato em cada leitura. A fila de cobrança usa exatamente o mesmo cronograma.
function snapshot(t,receber){
  const sales=(t.vendas()||[]).filter(s=>s&&!s.excluida), schedules=new Map();
  for(const s of sales)schedules.set(s,t.motor.schedule(s));
  const mirror={vendas:()=>sales,config:()=>t.config(),hoje:()=>t.hoje(),motor:{...t.motor,schedule:s=>schedules.get(s)}};
  const {L}=receber.fila(mirror), bySale=new Map();
  for(const x of [...L.vencida,...L.falta,...L.avencer]){
    const kind=x.lista==='vencida'?x.tipo:x.lista==='avencer'?'cliente':x.grupo==='atrasou'?'atraso':
      ['cronograma','financ'].includes(x.grupo)?'semdata':'confirmado';
    if(!bySale.has(x.s))bySale.set(x.s,[]);
    bySale.get(x.s).push({...x,kind});
  }
  const records=sales.map(s=>({s,sc:schedules.get(s),cases:bySale.get(s)||[]}));
  const names=field=>[...new Set(sales.map(s=>label(s[field])))].sort(byName);
  return {today:t.hoje(),records,brokers:names('corretor'),builders:names('construtora')};
}
function group(map,name){
  name=label(name);
  if(!map.has(name))map.set(name,{name,vgv:0,sales:0,paid:0,open:0,payout:0,late:0,lateClients:0,lateBuilders:0,pending:0,paidEntries:0});
  return map.get(name);
}
const delayed=new Set(['entrada','parcela','atraso']);
const priority={atraso:0,entrada:1,parcela:1,semdata:2,confirmado:3,cliente:4};
const longest=(a,b)=>(b.dias||0)-(a.dias||0)||b.emp-a.emp;
const sortPriority=(a,b)=>priority[a.kind]-priority[b.kind]||longest(a,b);
const latest=(a,b)=>String(b.ref||'').localeCompare(String(a.ref||''));
const soonest=(a,b)=>(a.ref||'9999').localeCompare(b.ref||'9999');
function model(data,filters={}){
  const today=data.today, current=today.slice(0,7), period=filters.period||current;
  const brokers=new Map(),builders=new Map();
  const lists={vendas:[],recebido:[],aberto:[],repasse:[],pagas:[],entrada:[],parcela:[],atraso:[],confirmado:[],semdata:[],cliente:[],indefinido:[],revisar:[],residual:[]};
  const calendar=Array.from({length:12},(_,i)=>({k:stepMonth(today,i),rows:[],sure:0,maybe:0}));
  const limits=[30,60,90].map(days=>({days,until:stepDay(today,days-1),rows:[],sure:0,maybe:0}));
  const addForecast=(o,x)=>{o.rows.push(x);o[x.sure?'sure':'maybe']+=x.emp};
  for(const {s,sc,cases} of data.records){
    if(!match(s,filters))continue;
    const active=!sc.distrato, pending=sc.list.filter(p=>!p.pago&&num(p.comissao)>.005);
    const rows=[group(brokers,s.corretor),group(builders,s.construtora)];
    const inc=(field,v=1)=>rows.forEach(g=>g[field]+=v);
    const sold=iso(s.dataVenda)||iso(s.dataEntrada);
    const paidEntry=active&&!s.semEntrada&&activeEntry(s)&&inMonth(s.dataEntrada,period,today);
    const row={s,sc,emp:total(pending,p=>p.empresa),com:total(pending,p=>p.comissao),ps:pending,idx:pending[0]?.idx??sc.list[0]?.idx??0};
    if(active&&inMonth(sold,period,today)){
      lists.vendas.push({...row,kind:'vendas',ref:sold,value:num(s.valorImovel)});inc('vgv',num(s.valorImovel));inc('sales');
    }
    if(paidEntry){
      const state=cases.some(x=>x.kind==='atraso')?'Repasse atrasado':cases.some(x=>x.kind==='semdata')?'Repasse sem data':
        cases.some(x=>x.kind==='confirmado')?'Repasse no prazo':cases.some(x=>x.kind==='parcela')?'Parcela vencida':
        pending.length?'Aguardando parcela':sc.restante>.005?'Revisar cronograma':sc.list.some(p=>p.pago)?'Comissão recebida':'A conferir';
      lists.pagas.push({...row,kind:'pagas',ref:s.dataEntrada,value:num(s.entrada)>0?num(s.entrada):null,state});
      inc('paidEntries');
    }
    if(active){
      for(const x of cases)lists[x.kind].push(x);
      const late=cases.filter(x=>delayed.has(x.kind));
      if(late.length){inc('late');inc('pending',total(late,emp));}
      if(late.some(x=>x.lista==='vencida'))inc('lateClients');
      inc('lateBuilders',total(late.filter(x=>x.kind==='atraso'),emp));
      if(sc.restante>.005)lists.residual.push({...row,kind:'residual',ref:'',value:num(sc.restante)});
    }
    for(const p of sc.list){
      const x={s,p,idx:p.idx,emp:num(p.empresa),com:num(p.comissao),sure:s.entradaPaga!==false&&(window.RadarReceber?.confirmacao?.(s,p)??!!p.clientePagou),ref:iso(p.dataRecebimento)};
      if(p.pago){
        if(inMonth(p.dataPago,period,today)){lists.recebido.push({...x,kind:'recebido',ref:iso(p.dataPago)});inc('paid',x.emp);}
        if(!p.repassado&&num(p.corretor)>.005){
          lists.repasse.push({...x,kind:'repasse',ref:iso(p.dataPago),value:num(p.corretor)});inc('payout',num(p.corretor));
        }
        continue;
      }
      if(!active||x.com<=.005)continue;
      x.kind='aberto';lists.aberto.push(x);inc('open',x.emp);
      if(!x.ref){lists.indefinido.push(x);continue;}
      if(x.ref<today){if(!x.sure)lists.revisar.push(x);continue;}
      const m=calendar.find(o=>o.k===x.ref.slice(0,7));if(m)addForecast(m,x);
      for(const o of limits)if(x.ref<=o.until)addForecast(o,x);
    }
  }
  lists.clientes=[...lists.entrada,...lists.parcela].sort(longest);
  lists.prioridades=[...lists.atraso,...lists.clientes,...lists.semdata].sort(sortPriority);
  lists.pendente=[...lists.atraso,...lists.confirmado,...lists.semdata].sort(sortPriority);
  for(const k of ['vendas','recebido','pagas'])lists[k].sort(latest);
  for(const k of ['cliente','aberto','repasse','revisar','confirmado'])lists[k].sort(soonest);
  for(const k of ['atraso','entrada','parcela'])lists[k].sort(longest);
  for(const k of ['semdata','indefinido'])lists[k].sort((a,b)=>b.emp-a.emp);
  for(const x of [...calendar,...limits])x.rows.sort(soonest);
  const summary={};for(const [k,xs] of Object.entries(lists))summary[k]={n:distinct(xs),lines:xs.length,emp:total(xs,emp),com:total(xs,gross),value:total(xs,x=>x.value)};
  const ages=[{key:'curto',name:'1 a 7 dias',a:1,b:7},{key:'medio',name:'8 a 30 dias',a:8,b:30},{key:'longo',name:'Mais de 30 dias',a:31,b:Infinity}];
  const roster=map=>[...map.values()].filter(g=>g.sales||g.open||g.paid||g.payout||g.late||g.paidEntries);
  return {today,period,current,summary,lists,calendar,limits,ages,brokers:roster(brokers),builders:roster(builders),paidWaiting:lists.pagas.filter(x=>x.ps.some(p=>p.clientePagou)).length};
}
if(typeof module!=='undefined'&&module.exports){module.exports={snapshot,model,clientDue};return;}
const $=id=>document.getElementById(id), role=()=>root.RadarApp?.nivel?.(), allowed=()=>['admin','time'].includes(role());
const fresh=()=>({period:'',broker:'',builder:'',filter:'prioridades',age:'',q:'',sort:'',limit:7,analysis:false,ranking:'brokers',rankSort:'vgv',rankSearch:'',rankAll:false,projection:'30',projectionType:'all'});
let E=fresh(),data=null,M=null,visible=[],ranked=[],resume=false;
const names={prioridades:'Prioridades',clientes:'Clientes em atraso',entrada:'Entradas vencidas',parcela:'Parcelas vencidas',pagas:'Entradas pagas',atraso:'Construtoras em atraso',confirmado:'Repasses no prazo',pendente:'Cliente pagou, falta receber',semdata:'Repasse sem data',cliente:'Vencimentos em 30 dias',vendas:'Vendas',recebido:'Recebido pela Fortal',aberto:'Comissões em aberto',repasse:'A repassar aos corretores',previsao:'Previsão de recebimentos',indefinido:'Comissões sem data',revisar:'Previsões a revisar',residual:'Saldo sem parcelas'};
const choices=['prioridades','clientes','entrada','parcela','pagas','atraso','confirmado','semdata','pendente','cliente','vendas','recebido','aberto','repasse','previsao','indefinido','revisar','residual'];
const tones={atraso:'red',entrada:'red',parcela:'red',semdata:'amber',confirmado:'blue',cliente:'blue',recebido:'green',repasse:'amber',pagas:'green',vendas:'blue',residual:'amber'};
const markup=(attr,title,cl='')=>`<button type="button" class="${cl}" ${attr}>${title}</button>`;
const button=(action,title,cl='fx-btn')=>markup(`data-ex-route="${action}"`,title,cl);
const chip=(k,title,cl='fx-chip')=>markup(`data-ex-filter="${k}" aria-pressed="${E.filter===k}"`,title,cl);
const opts=(values,value,empty)=>`${empty?`<option value="">${empty}</option>`:''}${values.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v)}</option>`).join('')}`;
const opt=(id,title,selected)=>`<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(title)}</option>`;

const projection=()=>[...M.limits,...M.calendar].find(m=>(m.k||String(m.days))===E.projection)||M.limits[0];
const forecastRows=()=>projection().rows.filter(x=>E.projectionType==='all'||(E.projectionType==='sure')===x.sure);
const forecastLabel=()=>projection().k?monthLabel(projection().k):'próximos '+projection().days+' dias';
const contractCount=xs=>contracts(distinct(xs));
const moneyText=v=>`<span class="fx-reais">${br(v)}</span>`;
const dot=(tone,title)=>`<span class="fx-status fx-${tone}">${esc(title)}</span>`;
const arrow='<span class="fx-go" aria-hidden="true">›</span>';
function mainHeader(){
  const finance=document.querySelector('#nav [data-v="caixa"]');
  return `<header class="fx-heading"><div><div class="fx-kicker">Fortal · Financeiro</div><h1>Radar de comissões</h1></div>
    <div class="fx-actions">${button('team','Equipe','fx-btn fx-quick')}${button('forecast','Previsão','fx-btn fx-quick')}${finance?button('caixa','Caixa'):''}${markup('data-ex-analysis',E.analysis?'Voltar à visão geral':matchMedia('(max-width:820px)').matches?'Análises':'Análises detalhadas','fx-btn')}${role()==='admin'?button('new','<span>＋</span> Nova venda','fx-btn fx-primary'):''}</div></header>`;
}
function filters(){
  const narrow=matchMedia('(max-width:820px)').matches;
  const from=[...new Set([M.current,...data.records.flatMap(({s,sc})=>[s.dataVenda,s.dataEntrada,...sc.list.filter(p=>p.pago).map(p=>p.dataPago)]).map(iso).filter(x=>x&&x<=M.today).map(x=>x.slice(0,7))])].sort().reverse();
  return `<div class="fx-scope"><div class="fx-pickers">
    <select aria-label="Mês de vendas, entradas pagas e recebimentos" id="fxPeriod">${from.map(k=>opt(k,monthLabel(k),E.period)).join('')}</select>
    <select aria-label="Filtrar por corretor" id="fxBroker">${opts(data.brokers,E.broker,narrow?'Corretores':'Todos os corretores')}</select>
    <select aria-label="Filtrar por construtora" id="fxBuilder">${opts(data.builders,E.builder,narrow?'Construtoras':'Todas as construtoras')}</select>
    ${E.builder||E.broker||E.period!==M.current?button('clear','Limpar filtros','fx-link'):''}</div>
    <span class="fx-asof">Pendências de ${date(M.today)}</span></div>`;
}
function metric(k,t,v,n){
  return chip(k,`<span>${t} ${arrow}</span><strong>${moneyText(v)}</strong><small>${n}</small>`,'fx-metric');
}
function kpis(){
  const c=M.summary,month=monthLabel(E.period);
  const m=metric('vendas','VGV · '+month,c.vendas.value,contracts(c.vendas.n))+
    metric('recebido','Recebido · '+month,c.recebido.emp,'Parte da Fortal')+
    metric('aberto','Comissão em aberto',c.aberto.emp,'Parte da Fortal · '+contracts(c.aberto.n))+
    metric('repasse','A repassar à equipe',c.repasse.value,contracts(c.repasse.n)+' com saldo');
  const card=(k,color,title,v,d)=>chip(k,`<span class="fx-tag">${title}${arrow}</span><strong>${v}</strong><small>${d}</small>`,'fx-card fx-'+color);
  const unpaid=card('clientes','red','Clientes em atraso',contracts(c.clientes.n),br(c.clientes.emp)+' em comissão Fortal');
  const paid=card('pagas','green','Entradas pagas · '+month,contracts(c.pagas.n),count(M.paidWaiting,'aguarda repasse','aguardam repasse'));
  const missing=M.lists.pagas.filter(x=>x.value==null).length;
  const entryTotal=missing&&missing===c.pagas.lines?'Valor a conferir':(missing?'Parcial · ':'')+moneyText(c.pagas.value)+(missing?'':' de entrada');
  const overdue=card('atraso','red','Construtoras em atraso',moneyText(c.atraso.emp),contracts(c.atraso.n)+' · parte Fortal');
  const coming=card('confirmado','blue','Repasses no prazo',moneyText(c.confirmado.emp),contracts(c.confirmado.n)+' · parte Fortal');
  return `<div class="fx-strip">${m}</div>
  <div class="fx-cards">
    <section class="fx-tile fx-red">${unpaid}<div class="fx-split">${chip('entrada',count(c.entrada.n,'entrada','entradas'))}${chip('parcela',count(c.parcela.lines?total(M.lists.parcela,x=>x.ps.length):0,'parcela','parcelas'))}</div></section>
    <section class="fx-tile fx-green">${paid}<div class="fx-under">${entryTotal}</div></section>
    <section class="fx-tile fx-red">${overdue}<div class="fx-under">${c.atraso.lines?'Maior atraso · '+count(M.lists.atraso[0].dias,'dia','dias'):'Sem atrasos de repasse'}</div></section>
    <section class="fx-tile fx-blue">${coming}<div class="fx-under">${c.confirmado.lines?'Próximo em '+date(M.lists.confirmado[0].ref):'Sem repasses agendados'}</div></section>
  </div>`;
}
function queueHeader(){
  const s=M.summary;
  const quick=[['prioridades','Prioridades'],['semdata','Sem data'],['pendente','Cliente pagou'],['cliente','A vencer']];
  const more=choices.map(k=>opt(k,names[k],E.filter)).join('');
  const ageFilter=['prioridades','atraso','clientes','entrada','parcela'].includes(E.filter);
  return `<div class="fx-headrow"><div><h2>${esc(names[E.filter])}${['vendas','pagas','recebido'].includes(E.filter)?' · '+monthLabel(E.period):E.filter==='previsao'?' · '+forecastLabel():''}</h2>
    <span class="fx-muted" role="status" id="fxResultCount"></span></div>${button('falta','Cobranças ›','fx-link')}</div>
    <div class="fx-tabs">${quick.map(([k,t])=>chip(k,t+` <b>${s[k].n}</b>`)).join('')}</div>
    <div class="fx-tools"><input id="fxSearch" type="search" value="${esc(E.q)}" placeholder="Buscar na lista" aria-label="Buscar na lista">
    <select id="fxKind" aria-label="Escolher lista">${more}</select>
    ${ageFilter?`<select class="fx-small" id="fxAge" aria-label="Dias de atraso">${opt('','Atraso',E.age)}${M.ages.map(a=>opt(a.key,a.name,E.age)).join('')}</select>`:''}
    <select class="fx-small" id="fxOrder" aria-label="Ordenar a fila">${[['','Ordem'],['valor','Maior valor'],['cedo','Mais antigo'],['nome','Nome']].map(([k,t])=>opt(k,t,E.sort)).join('')}</select></div>`;
}
function queueRows(){
  const age=M.ages.find(a=>a.key===E.age),q=key(E.q);
  const src=E.filter==='previsao'?forecastRows():M.lists[E.filter];
  const xs=src.filter(x=>(!age||delayed.has(x.kind)&&x.dias>=age.a&&x.dias<=age.b)&&(!q||
    key([x.s.cliente,x.s.corretor,x.s.construtora,x.s.empreendimento,x.s.unidade].join(' ')).includes(q)));
  if(E.sort==='valor')xs.sort((a,b)=>num(b.value??b.emp)-num(a.value??a.emp));
  if(E.sort==='nome')xs.sort((a,b)=>byName(label(a.s.cliente),label(b.s.cliente)));
  if(E.sort==='cedo')xs.sort(soonest);
  visible=xs.slice(0,E.limit);
  const special=['vendas','pagas','repasse','residual'].includes(E.filter);
  const totalLabel=special?{vendas:'VGV',pagas:'Entradas informadas',repasse:'A repassar',residual:'Saldo bruto'}[E.filter]:'Parte Fortal';
  const amount=total(xs,special?x=>x.value:emp);
  const amountLabel=E.filter==='pagas'&&xs.length&&xs.every(x=>x.value==null)?'Valores a conferir':totalLabel+' '+br(amount);
  const sub=$('fxResultCount');
  if(sub)sub.textContent=contractCount(xs)+' · '+amountLabel+(E.filter==='previsao'&&E.projectionType!=='all'?(E.projectionType==='sure'?' · cliente pagou':' · condicional'):'');
  const more=xs.length>visible.length?markup('data-ex-more','Mostrar mais ('+(xs.length-visible.length)+')','fx-link'):'';
  const none=`<div class="fx-empty">${q||age?'Nenhum resultado para estes filtros.':'Nenhum registro nesta seleção.'} ${q||age?button('resetSearch','Limpar busca','fx-link'):''}</div>`;
  return visible.length?`<div class="fx-row fx-colheads" aria-hidden="true"><span>Cliente e unidade</span><span>Situação</span><span>${totalLabel}</span><span></span></div>${visible.map(line).join('')}${more?`<div class="fx-more">${more}</div>`:''}`:none;
}
function line(x,i){
  const k=x.kind,p=x.p||x.ps?.[0],s=x.s;
  let text='',color=tones[k],note=date(x.ref),v=x.value===null?'Sem valor':br(x.value??x.emp),detail='';
  if(k==='atraso'){text='Cobrar construtora';note=dm(x.ref)+' · '+count(x.dias,'dia','dias')+' de atraso';detail='Bruta '+br(x.com);}
  if(k==='entrada'||k==='parcela'||k==='cliente'){
    text=k==='entrada'?'Entrada vencida':k==='parcela'?'Parcela vencida':x.tipo==='entrada'?'Entrada a vencer':'Parcela a vencer';
    note=dm(x.ref)+(k==='cliente'?(x.ref===M.today?' · hoje':''):' · '+count(x.dias,'dia','dias')+' de atraso');
    const amount=clientDue(x);detail=amount!=null?'Cliente '+br(amount):'Valor a conferir';
  }
  if(k==='semdata'){text=x.grupo==='financ'?'Financiamento':'Pedir cronograma';note=x.pagou?'Cliente pagou em '+dm(x.pagou):'Data a definir';detail='Bruta '+br(x.com);}
  if(k==='confirmado'){text='No prazo';note=x.ref===M.today?'Repasse hoje':'Até '+date(x.ref);detail='Bruta '+br(x.com);}
  if(k==='vendas'){text='Venda ativa';detail='Comissão '+br(x.sc.total);}
  if(k==='pagas'){text=x.state;color=x.state.includes('atrasado')||x.state.includes('vencida')?'red':x.state.includes('sem data')?'amber':x.state.includes('recebida')?'green':'blue';note='Entrada em '+dm(x.ref);detail='Em aberto '+br(x.emp);}
  if(k==='recebido'){text='Recebido';detail='Bruta '+br(x.com);}
  if(k==='repasse'){text='A repassar';note=x.ref?'Recebido em '+dm(x.ref):'Recebido sem data';detail='Parte do corretor';}
  if(k==='residual'){text='Rever parcelas';note='Sem cronograma';detail='Valor bruto';}
  if(k==='aberto'){
    const late=x.ref&&x.ref<M.today;
    color=late?'red':!x.ref?'amber':x.sure?'blue':'amber';
    text=late?(x.sure?'Repasse atrasado':'A conferir'):!x.ref?'Sem data':x.sure?'No prazo':'Condicional';
    detail=String(p.tipo||'Comissão');
  }
  const project=[s.construtora,s.empreendimento&&key(s.empreendimento)!==key(s.construtora)?s.empreendimento:'',s.unidade?'Un. '+s.unidade:''].filter(Boolean).join(' · ');
  return markup(`data-ex-case="${i}"`,`<span class="fx-person"><b>${esc(label(s.cliente))}</b><small>${esc(project||'Sem unidade')}</small><small>${esc(label(s.corretor))}</small></span>
    <span class="fx-sit">${dot(color,text)}<small>${esc(note)}</small></span><span class="fx-amount"><b>${esc(v)}</b><small>${esc(detail)}</small></span>${arrow}`,'fx-row');
}
const initials=name=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function rankingHead(){
  const agent=E.ranking==='brokers';
  const sorts=agent?[['vgv','VGV do mês'],['late','Atrasos'],['payout','A repassar'],['paid','Recebido'],['open','Em aberto']]:
    [['lateBuilders','Repasse atrasado'],['lateClients','Clientes em atraso'],['open','Em aberto'],['vgv','VGV do mês'],['paid','Recebido']];
  return `<div class="fx-rank-tabs" role="group" aria-label="Visão da carteira">${['brokers','builders'].map((k,i)=>markup(`data-ex-list="${k}" aria-pressed="${E.ranking===k}"`,i?'Construtoras':'Corretores')).join('')}</div>
    <div class="fx-rank-tools"><input id="fxRankSearch" type="search" aria-label="Pesquisar na carteira" placeholder="${agent?'Buscar corretor':'Buscar construtora'}" value="${esc(E.rankSearch)}">
    <select id="fxRankSort" aria-label="Ordenar carteira">${sorts.map(([k,n])=>opt(k,n,E.rankSort)).join('')}</select></div>`;
}
function rankingRows(){
  const agent=E.ranking==='brokers', field=E.rankSort,query=key(E.rankSearch),picked=agent?E.broker:E.builder;
  const all=M[E.ranking].filter(x=>!query||key(x.name).includes(query)).sort((a,b)=>b[field]-a[field]||b.open-a.open||byName(a.name,b.name));
  const max=Math.max(1,...all.map(x=>x[field]));
  ranked=E.rankAll?all:all.slice(0,6);
  const rows=ranked.map((x,i)=>{
    const amount=field==='late'||field==='lateClients'?contracts(x[field]):compact(x[field]);
    const desc=agent?count(x.sales,'venda','vendas')+' · '+count(x.late,'contrato em atraso','contratos em atraso'):
      count(x.lateClients,'contrato com cliente em atraso','contratos com cliente em atraso')+' · '+compact(x.open)+' em aberto';
    const hint=agent?'A repassar '+br(x.payout):'Repasse atrasado '+br(x.lateBuilders);
    return markup(`data-ex-actor="${i}" aria-pressed="${picked===x.name}"`,
      `<span class="fx-avatar" aria-hidden="true">${esc(initials(x.name))}</span><span class="fx-rankname"><b>${esc(x.name)}</b><small>${desc}</small><small>${hint}</small></span>
      <span class="fx-rankvalue"><b>${amount}</b><span class="fx-progress"><i style="width:${Math.max(0,x[field])/max*100}%"></i></span></span>${arrow}`,'fx-rank');
  }).join('');
  return (rows||'<div class="fx-empty">Nenhum resultado nesta seleção.</div>')+`<div class="fx-rank-foot">${all.length>6?markup('data-ex-all',E.rankAll?'Mostrar menos':'Ver todos ('+all.length+')','fx-link'):''}
    ${agent?button('brokers','Desempenho da equipe ›','fx-link'):button('falta','Ver cobranças ›','fx-link')}</div>`;
}
function forecast(){
  const f=projection(),max=Math.max(1,...M.calendar.map(x=>x.sure+x.maybe));
  const list=M.limits.map(x=>markup(`data-ex-range="${x.days}" aria-pressed="${x===f}"`,`<span>${x.days} dias</span><b>${reais(x.sure+x.maybe)}</b>`,'fx-range')).join('');
  const bar=M.calendar.map(x=>{
    const h=x.sure+x.maybe,txt=monthLabel(x.k);
    return markup(`data-ex-month="${x.k}" aria-pressed="${x===f}" aria-label="${txt}, ${br(h)}" title="${txt} · ${br(h)}"`,`<span class="fx-track"><span class="fx-stack" style="height:${100*h/max}%"><i style="flex:${x.maybe}"></i><i style="flex:${x.sure}"></i></span></span><span>${txt}</span>`,'fx-bar-button');
  }).join('');
  const option=(k,name,amount)=>markup(`data-ex-projection="${k}"`,`<span>${name}</span><b>${br(amount)} ${arrow}</b>`,'fx-fv fx-'+k);
  const outs=[['atraso','Repasses atrasados'],['indefinido','Sem data'],['revisar','Data passada, cliente a confirmar'],['residual','Saldo bruto sem parcelas']].filter(([k])=>M.summary[k].lines);
  return `<div class="fx-headrow"><div><h2>Previsão de recebimentos</h2><span class="fx-muted">Parte da Fortal a partir de ${date(M.today)} · próximos 12 meses</span></div>${button('installments','Cronograma ›','fx-link')}</div>
    <div class="fx-outlook"><div class="fx-chart-main"><div class="fx-ranges">${list}</div><div class="fx-chart">${bar}</div></div>
    <div class="fx-breakdown"><h3>${esc(forecastLabel())}</h3>
    ${option('sure','Pago pelo cliente ou programado',f.sure)}${option('maybe','Depende do cliente',f.maybe)}${option('all','Total previsto',f.sure+f.maybe)}</div></div>
    ${outs.length?`<div class="fx-excluded"><span>Fora da previsão</span>${outs.map(([k,n])=>chip(k,n+' · '+br(k==='residual'?M.summary[k].value:M.summary[k].emp))).join('')}</div>`:''}`;
}
function compose(){
  const el=$('fortalExecutivo');
  if(!el||!M)return;
  const header=mainHeader();
  el.innerHTML=header+`<div class="fx-content">${filters()}${kpis()}
    <div class="fx-work">
      <section class="fx-panel fx-queue" id="fxQueue" tabindex="-1"><div id="fxQueueHead">${queueHeader()}</div><div id="fxQueueRows"></div></section>
      <section class="fx-panel fx-roster" id="fxTeam"><div id="fxRankHead">${rankingHead()}</div><div id="fxRankRows">${rankingRows()}</div></section>
    </div><section class="fx-panel fx-future" id="fxForecast">${forecast()}</section>
    <div class="fx-info">A fila acompanha contratos com comissão pendente. O mês selecionado vale para vendas, entradas pagas e comissões recebidas. As pendências e a previsão usam a posição de hoje. A parte da Fortal já desconta a participação do corretor e ainda não desconta impostos ou despesas.</div></div>`;
  $('fxQueueRows').innerHTML=queueRows();setAnalysis(E.analysis);
}
function setAnalysis(on){
  E.analysis=!!on;
  document.body.classList.toggle('exec-detalhes',E.analysis);
  const el=$('fortalExecutivo');if(!el)return;
  el.classList.toggle('fx-analise',E.analysis);
  const b=el.querySelector('[data-ex-analysis]');if(b)b.textContent=E.analysis?'Voltar à visão geral':matchMedia('(max-width:820px)').matches?'Análises':'Análises detalhadas';
}
function jump(el){
  if(!el)return;
  const phone=matchMedia('(max-width:820px)').matches;
  if(phone||el.getBoundingClientRect().top>innerHeight*.50||el.getBoundingClientRect().top<0)el.scrollIntoView({block:'start',behavior:'instant'});
}
function updateQueue(){
  $('fxQueueHead').innerHTML=queueHeader();
  $('fxQueueRows').innerHTML=queueRows();
  document.querySelectorAll('#fortalExecutivo [data-ex-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.exFilter===E.filter)));
}
function select(k,go=false){
  if(!choices.includes(k))return;
  Object.assign(E,{filter:k,q:'',limit:7,age:'',sort:''});
  if(k!=='previsao')E.projectionType='all';
  updateQueue();
  if(go){$('fxQueue').focus({preventScroll:true});jump($('fxQueue'));}
}
function filterModel(){
  M=model(data,E);E.limit=7;E.rankSearch='';E.rankAll=false;E.q='';E.age='';E.sort='';
  compose();
}
function openLine(x,i){
  if(!x)return;
  if(x.lista){
    resume=true;
    root.RadarReceber.abrir(x.lista,'',{kind:x.kind,grupo:x.grupo,tipo:x.tipo,id:x.s.id,ref:x.ref,selected:x.k,executivo:true});
  }else root.RadarCronograma.detalhe(x.s.id,x.idx??0,`#fortalExecutivo [data-ex-case="${i}"]`);
}
function route(k){
  if(k==='team'||k==='forecast'){jump(k==='team'?$('fxTeam'):$('fxForecast'));return;}
  if(k==='new'){if(role()==='admin')$('btnNew')?.click();return;}
  if(k==='clear'){E.period=M.current;E.broker='';E.builder='';filterModel();return;}
  if(k==='resetSearch'){select(E.filter);return;}
  if(k==='falta'){root.RadarReceber.abrir(['clientes','parcela','entrada'].includes(E.filter)?'vencida':E.filter==='cliente'?'avencer':'falta','');return;}
  if(k==='installments'){root.RadarCronograma.abrir('tudo');return;}
  if(k==='caixa'&&!document.querySelector('#nav [data-v="caixa"]'))return;
  if(['brokers','caixa','sales'].includes(k))root.RadarTelas.ir(k);
}
function bind(el){
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!allowed())return;
    const d=b.dataset;
    if('exAnalysis' in d){setAnalysis(!E.analysis);return;}
    if('exFilter' in d){select(d.exFilter,!b.closest('#fxQueue'));return;}
    if('exRoute' in d){route(d.exRoute);return;}
    if('exCase' in d){openLine(visible[+d.exCase],+d.exCase);return;}
    if('exMore' in d){E.limit+=12;$('fxQueueRows').innerHTML=queueRows();return;}
    if('exList' in d){
      E.ranking=d.exList;E.rankSort=d.exList==='brokers'?'vgv':'lateBuilders';E.rankSearch='';E.rankAll=false;
      $('fxRankHead').innerHTML=rankingHead();$('fxRankRows').innerHTML=rankingRows();return;
    }
    if('exAll' in d){E.rankAll=!E.rankAll;$('fxRankRows').innerHTML=rankingRows();return;}
    if('exActor' in d){
      const x=ranked[+d.exActor];if(!x)return;
      const k=E.ranking==='brokers'?'broker':'builder';E[k]=E[k]===x.name?'':x.name;
      E.filter=E[k]?(x.late?'prioridades':x.open?'aberto':x.payout?'repasse':x.paid?'recebido':'vendas'):'prioridades';
      filterModel();el.scrollIntoView({block:'start'});return;
    }
    if('exMonth' in d||'exRange' in d){
      E.projection=d.exMonth||d.exRange;E.projectionType='all';$('fxForecast').innerHTML=forecast();select('previsao');
      const selector=d.exMonth?`[data-ex-month="${d.exMonth}"]`:`[data-ex-range="${d.exRange}"]`;
      $('fxForecast').querySelector(selector)?.focus({preventScroll:true});return;
    }
    if('exProjection' in d){E.projectionType=d.exProjection;select('previsao',true);}
  });
  el.addEventListener('input',e=>{
    if(e.target.id==='fxSearch'){E.q=e.target.value;E.limit=7;$('fxQueueRows').innerHTML=queueRows();}
    if(e.target.id==='fxRankSearch'){E.rankSearch=e.target.value;E.rankAll=false;$('fxRankRows').innerHTML=rankingRows();}
  });
  el.addEventListener('change',e=>{
    const id=e.target.id,v=e.target.value;
    if(['fxBroker','fxBuilder','fxPeriod'].includes(id)){
      E[{fxBroker:'broker',fxBuilder:'builder',fxPeriod:'period'}[id]]=v;
      if(id==='fxPeriod'&&!['pagas','vendas','recebido'].includes(E.filter))E.filter='recebido';
      filterModel();$(id)?.focus({preventScroll:true});return;
    }
    if(id==='fxKind')select(v);
    if(id==='fxAge'||id==='fxOrder'){if(id==='fxAge')E.age=v;else E.sort=v;E.limit=7;$('fxQueueRows').innerHTML=queueRows();}
    if(id==='fxRankSort'){E.rankSort=v;$('fxRankRows').innerHTML=rankingRows();}
  });
}
function clear(){
  $('fortalExecutivo')?.remove();E=fresh();M=null;data=null;visible=[];ranked=[];resume=false;
  document.body.classList.remove('exec-ativo','exec-detalhes');
}
root.FortalExecutivo={
  desenhar(){
    const sec=$('sec-overview');if(!sec)return;
    if(!allowed()){clear();return;}
    try{
      const input=document.activeElement;
      const focus=input&&$('fortalExecutivo')?.contains(input)&&input.id?input.id:null;
      const offset=focus&&input.type==='search'?input.selectionStart:null;
      data=snapshot(root.RadarTelas,root.RadarReceber);
      if(!E.period||E.period===M?.current)E.period=data.today.slice(0,7);
      if(E.broker&&!data.brokers.includes(E.broker))E.broker='';
      if(E.builder&&!data.builders.includes(E.builder))E.builder='';
      M=model(data,E);
      let el=$('fortalExecutivo');
      if(!el){el=document.createElement('div');el.id='fortalExecutivo';sec.prepend(el);bind(el);}
      document.body.classList.add('exec-ativo');compose();
      if(focus&&$(focus)){$(focus).focus({preventScroll:true});if(offset!=null)$(focus).setSelectionRange(offset,offset);}
      if(root.RadarCronograma?.estado?.aberto)root.RadarCronograma.repintar();
      if(resume){resume=false;requestAnimationFrame(()=>{if(document.body.dataset.tela==='overview')jump($('fxQueue'));});}
    }catch(e){console.error('Painel executivo',e);clear();}
  },
  mostrarAnalises:setAnalysis,
  limpar:clear
};
})(typeof window==='undefined'?globalThis:window);

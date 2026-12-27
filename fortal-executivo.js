/* Fortal · CRM financeiro. Visão de leitura: o motor do Radar continua sendo a fonte de cálculo e de ações. */
(function(root){
'use strict';
const num = x => Number.isFinite(Number(x)) ? Number(x) : 0;
const sum = (xs,f) => xs.reduce((a,x)=>a+num(f(x)),0);
const key = x => String(x||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:2});
const mon = new Intl.DateTimeFormat('pt-BR',{month:'short',year:'2-digit',timeZone:'UTC'});
const br = x => money.format(num(x));
const small = x => Math.abs(x)>=1e6 ? 'R$ '+(x/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi' : Math.abs(x)>=1000 ? 'R$ '+(x/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil' : br(x);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=x=>x ? x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4) : 'Sem data';
const plus=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const month=(d,n)=>{const x=new Date(d.slice(0,7)+'-01T00:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);return x.toISOString().slice(0,7)};
const contractCount=xs=>new Set(xs.map(x=>String(x.s.id))).size;
function model(t,source){
  const today=t.hoje(), current=today.slice(0,7), m=t.motor, L=source.L, entries=L.vencida.filter(x=>x.tipo==='entrada'), parcels=L.vencida.filter(x=>x.tipo==='parcela'), overdue=L.falta.filter(x=>x.grupo==='atrasou'), confirmed=L.falta, undated=L.falta.filter(x=>['cronograma','financ'].includes(x.grupo));
  const builders=new Map(), brokers=new Map(), forecasts=Array.from({length:12},(_,i)=>({k:month(today,i),sure:0,maybe:0})), all=[], paid=[], outstanding=[], unpaidRep=[], noDate=[], oldConditional=[];
  let salesCount=0,vgv=0,generated=0, remainder=0;
  const obtain=(map,name)=>{name=String(name||'').trim()||'Não informado';const k=key(name);if(!map.has(k))map.set(k,{name,n:0,vgv:0,generated:0,received:0,open:0,late:0,confirmed:0,repasses:0,cases:0,ids:new Set()});return map.get(k)};
  for(const s of t.vendas()||[]){
    if(!s||s.excluida)continue;
    const sc=m.schedule(s), active=!sc.distrato, sold=String(s.dataVenda||s.dataEntrada||'').startsWith(current), b=obtain(builders,s.construtora), r=obtain(brokers,s.corretor);
    if(active&&sold){salesCount++;vgv+=num(s.valorImovel);generated+=num(sc.total);[b,r].forEach(x=>{x.n++;x.vgv+=num(s.valorImovel);x.generated+=num(sc.total)})}
    for(const p of sc.list||[]){
      const x={s,p}; all.push(x);
      if(p.pago){if(String(p.dataPago||'').startsWith(current)){paid.push(x);b.received+=num(p.empresa);r.received+=num(p.empresa)}
        if(!p.repassado&&p.corretor>0){unpaidRep.push(x);r.repasses+=num(p.corretor)}continue;}
      if(!active||num(p.comissao)<=0.005)continue;
      outstanding.push(x);b.open+=num(p.empresa);r.open+=num(p.empresa);
      if(p.clientePagou){b.confirmed+=num(p.empresa);r.confirmed+=num(p.empresa);if(p.status==='atrasado'){b.late+=num(p.empresa);r.late+=num(p.empresa);b.ids.add(s.id);}}
      const d=p.dataRecebimento;
      if(!d){noDate.push(x);continue;}
      if(d<today){if(!p.clientePagou)oldConditional.push(x);continue;}
      const f=forecasts.find(f=>f.k===d.slice(0,7));if(f)f[p.clientePagou?'sure':'maybe']+=num(p.empresa);
    }
    if(active&&sc.semParcela&&sc.restante>0.005) remainder+=num(sc.restante);
  }
  for(const x of [...entries,...parcels,...overdue])obtain(brokers,x.s.corretor).ids.add(x.s.id);
  for(const x of brokers.values())x.cases=x.ids.size;
  for(const x of builders.values())x.cases=x.ids.size;
  const cards={
    entrada:{rows:entries,emp:sum(entries,x=>x.emp),gross:sum(entries,x=>x.com),n:contractCount(entries)},
    parcela:{rows:parcels,emp:sum(parcels,x=>x.emp),gross:sum(parcels,x=>x.com),n:contractCount(parcels)},
    atraso:{rows:overdue,emp:sum(overdue,x=>x.emp),gross:sum(overdue,x=>x.com),n:contractCount(overdue)},
    confirmado:{rows:confirmed,emp:sum(confirmed,x=>x.emp),gross:sum(confirmed,x=>x.com),n:contractCount(confirmed)},
    semdata:{rows:undated,emp:sum(undated,x=>x.emp),gross:sum(undated,x=>x.com),n:contractCount(undated)},
    cliente:{rows:L.avencer,emp:sum(L.avencer,x=>x.emp),gross:sum(L.avencer,x=>x.com),n:contractCount(L.avencer)}
  };
  // Os grupos da cobrança são os mesmos do Radar (não deduplicar pagamentos diferentes de uma mesma venda).
  const queue=[...overdue.map(x=>({...x,kind:'atraso'})),...entries.map(x=>({...x,kind:'entrada'})),...parcels.map(x=>({...x,kind:'parcela'})),...undated.map(x=>({...x,kind:'semdata'})),...confirmed.filter(x=>!['atrasou','cronograma','financ'].includes(x.grupo)).map(x=>({...x,kind:'confirmado'})),...L.avencer.map(x=>({...x,kind:'cliente'}))];
  const order={atraso:0,entrada:1,parcela:2,semdata:3,confirmado:4,cliente:5};
  queue.sort((a,b)=>order[a.kind]-order[b.kind]||(a.kind==='confirmado'||a.kind==='cliente'?(a.ref||'9').localeCompare(b.ref||'9'):b.dias-a.dias)||b.emp-a.emp);
  return {today,current,cards,queue,forecasts,builders:[...builders.values()].filter(x=>x.open||x.received||x.n).sort((a,b)=>b.late-a.late||b.confirmed-a.confirmed||b.open-a.open),brokers:[...brokers.values()].filter(x=>x.open||x.repasses||x.n||x.received).sort((a,b)=>b.vgv-a.vgv||b.cases-a.cases||b.open-a.open),salesCount,vgv,generated,paid:sum(paid,x=>x.p.empresa),paidGross:sum(paid,x=>x.p.comissao),open:sum(outstanding,x=>x.p.empresa),openGross:sum(outstanding,x=>x.p.comissao),repasses:sum(unpaidRep,x=>x.p.corretor),nRep:contractCount(unpaidRep),noDate:sum(noDate,x=>x.p.empresa),oldConditional:sum(oldConditional,x=>x.p.empresa),remainder};
}
if(typeof module!=='undefined'&&module.exports){module.exports={model};return;}
const $=id=>document.getElementById(id);
const E={filter:'todos',search:'',limit:8,month:0,analysis:false,broker:''};
let M=null, last='';
const labels={todos:'Prioridades',atraso:'Comissão atrasada',entrada:'Entrada vencida',parcela:'Parcela vencida',semdata:'Sem cronograma',confirmado:'Entrada / pagamento confirmado',cliente:'Cliente a vencer'};
const tone={atraso:'red',entrada:'red',parcela:'amber',semdata:'amber',confirmado:'green',cliente:'blue'};
const role=()=>root.RadarApp?.nivel?.();
function allow(){return ['admin','time'].includes(role())}
function setAnalysis(on){E.analysis=!!on;document.body.classList.toggle('exec-detalhes',E.analysis);const el=$('fortalExecutivo');if(el){el.classList.toggle('fx-analise',E.analysis);const b=el.querySelector('[data-ex-analysis]');if(b)b.textContent=E.analysis?'Voltar ao painel executivo':'Análises detalhadas';}}
function btn(action,text,cls=''){return '<button type="button" class="fx-btn '+cls+'" data-ex-route="'+esc(action)+'">'+text+'</button>';}
function card(k, title, subtitle, c, color){
  return '<button type="button" class="fx-card fx-'+color+'" data-ex-filter="'+k+'" aria-pressed="'+(E.filter===k)+'"><span class="fx-card-top"><span class="fx-dot"></span>'+title+'<span class="fx-arrow">→</span></span><strong>'+br(c.emp)+'</strong><span class="fx-card-detail">'+c.n+' '+(c.n===1?'contrato':'contratos')+' · '+subtitle+'</span><small>Comissão bruta '+br(c.gross)+'</small></button>';
}
function routeCard(route,title,value,description,extra,color){return '<button type="button" class="fx-card fx-'+color+'" data-ex-route="'+route+'"><span class="fx-card-top"><span class="fx-dot"></span>'+title+'<span class="fx-arrow">→</span></span><strong>'+br(value)+'</strong><span class="fx-card-detail">'+description+'</span><small>'+extra+'</small></button>'}
function queueRows(){
  if(!M)return '';
  const q=key(E.search), rows=M.queue.filter(x=>(E.filter==='todos'?['atraso','entrada','parcela','semdata'].includes(x.kind):E.filter==='confirmado'?x.lista==='falta':x.kind===E.filter)&&(!E.broker||key(x.s.corretor)===key(E.broker))&&(!q||key([x.s.cliente,x.s.corretor,x.s.construtora,x.s.unidade].join(' ')).includes(q)));
  const slice=rows.slice(0,E.limit);
  const rowsHtml=slice.map(x=>{
    const due=x.ref?date(x.ref):'Sem data', n=x.ps.length;
    const known=x.kind==='entrada'?num(x.s.entrada):x.kind==='parcela'&&x.ps.every(p=>num(p.valorCliente)>0)?sum(x.ps,p=>p.valorCliente):0;
    const info=x.kind==='semdata'?'A definir':x.kind==='atraso'||x.kind==='entrada'||x.kind==='parcela'?Math.abs(x.dias)+' d em atraso':x.ref?'Previsto '+due:'Sem data';
    return '<button type="button" class="fx-row" data-ex-case="'+M.queue.indexOf(x)+'"><span class="fx-client"><b>'+esc(x.s.cliente||'Cliente não informado')+'</b><small>'+esc([x.s.construtora,x.s.unidade].filter(Boolean).join(' · ')||'Sem empreendimento')+'</small></span><span class="fx-status"><i class="fx-pill fx-'+tone[x.kind]+'">'+labels[x.kind]+'</i><small>'+esc(info)+'</small>'+(known>0?'<small>Cliente: '+br(known)+'</small>':'')+'</span><span class="fx-broker">'+esc(x.s.corretor||'Não informado')+'</span><span class="fx-money"><b>'+br(x.emp)+'</b><small>'+br(x.com)+' bruto'+(n>1?' · '+n+' lanç.':'')+'</small></span><span class="fx-chevron">›</span></button>';
  }).join('');
  return '<div class="fx-table-head"><span>Cliente / unidade</span><span>Situação</span><span>Corretor</span><span>Comissão Fortal</span><span></span></div>'+(rowsHtml||'<div class="fx-empty">Nenhum contrato nesta seleção.</div>')+'<div class="fx-queue-foot"><span>'+rows.length+' '+(rows.length===1?'ocorrência':'ocorrências')+'</span>'+(rows.length>E.limit?'<button type="button" class="fx-btn" data-ex-more>Mostrar mais</button>':'')+'</div>';
}
function queuePaint(){const n=$('fxQueueRows');if(n)n.innerHTML=queueRows();const b=$('fxQueueTitle');if(b)b.textContent=(E.filter==='todos'?'Prioridades de cobrança':labels[E.filter])+(E.broker?' · '+E.broker:'');const more=$('fxClearBroker');if(more)more.hidden=!E.broker;
  document.querySelectorAll('#fortalExecutivo [data-ex-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.exFilter===E.filter)));
}
function forecast(){
  const max=Math.max(1,...M.forecasts.map(x=>x.sure+x.maybe)), f=M.forecasts[E.month]||M.forecasts[0];
  return '<div class="fx-chart-key"><span><i></i> Pagamento cliente confirmado / programado</span><span><i></i> Depende do pagamento do cliente</span></div><div class="fx-chart" aria-label="Previsão por mês">'+M.forecasts.map((x,i)=>'<button type="button" class="fx-bar-button" aria-pressed="'+(i===E.month)+'" data-ex-month="'+i+'" title="'+esc(mon.format(new Date(x.k+'-01T00:00:00Z'))+' · '+br(x.sure+x.maybe))+'"><span class="fx-track"><span class="fx-stack" style="height:'+((x.sure+x.maybe)/max*100)+'%"><i style="flex:'+x.maybe+'"></i><i style="flex:'+x.sure+'"></i></span></span><span>'+esc(mon.format(new Date(x.k+'-01T00:00:00Z')).replace(' de ','/').replace('.',''))+'</span></button>').join('')+'</div><div class="fx-chart-tot"><div><small>'+esc(mon.format(new Date(f.k+'-01T00:00:00Z')))+' · previsão</small><strong>'+br(f.sure+f.maybe)+'</strong></div><div><small>Confirmada / programada</small><b>'+br(f.sure)+'</b></div><div><small>Condicional</small><b>'+br(f.maybe)+'</b></div></div><div class="fx-note">Atrasadas de repasse: '+br(M.cards.atraso.emp)+' · Sem data de repasse: '+br(M.noDate)+(M.oldConditional>0?' · Previsão passada sem confirmação: '+br(M.oldConditional):'')+(M.remainder>0?' · Saldo bruto ainda sem parcelas: '+br(M.remainder):'')+'. Valores projetados não são caixa realizado.</div>';
}
function rankings(){
  const builder=M.builders.slice(0,8).map((x,i)=>'<button type="button" class="fx-rank" data-ex-builder="'+i+'"><span><b>'+esc(x.name)+'</b><small>'+x.cases+' '+(x.cases===1?'contrato atrasado':'contratos atrasados')+' · '+small(x.confirmed)+' confirmado</small></span><strong class="'+(x.late>0?'fx-text-red':'')+'">'+br(x.late)+'</strong><span>›</span></button>').join('');
  const broker=M.brokers.slice(0,8).map((x,i)=>'<button type="button" class="fx-rank" data-ex-broker="'+i+'"><span><b>'+esc(x.name)+'</b><small>'+x.n+' vendas no mês · '+x.cases+' contratos com atraso · '+small(x.repasses)+' a repassar</small></span><strong>'+small(x.vgv)+'</strong><span>›</span></button>').join('');
  return '<section class="fx-panel"><div class="fx-panel-head"><div><h2>Construtoras</h2><p>Comissão Fortal vencida, da maior à menor</p></div>'+btn('falta','Ver todas')+'</div><div class="fx-ranklist">'+(builder||'<p class="fx-empty">Sem registros.</p>')+'</div></section><section class="fx-panel"><div class="fx-panel-head"><div><h2>Corretores</h2><p>VGV do mês e contratos que exigem atenção</p></div>'+btn('brokers','Visão completa')+'</div><div class="fx-ranklist">'+(broker||'<p class="fx-empty">Sem registros.</p>')+'</div></section>';
}
function render(){
  const el=$('fortalExecutivo');
  if(!el||!M)return;
  const c=M.cards, urgent=M.queue.filter(x=>['atraso','entrada','parcela'].includes(x.kind)), html='<header class="fx-header"><div><div class="fx-brand">FORTAL <span>INTELIGÊNCIA IMOBILIÁRIA</span></div><h1>Visão executiva</h1><p>'+date(M.today)+' · Gestão de comissões e cobranças</p></div><div class="fx-actions"><button type="button" data-ex-analysis class="fx-btn">'+(E.analysis?'Voltar ao painel executivo':'Análises detalhadas')+'</button>'+btn('sales','Vendas')+ (role()==='admin'?btn('new','+ Nova venda','fx-primary'):'')+'</div></header><div class="fx-content"><section class="fx-hero"><div><span>Comissão recebida no mês · parte Fortal</span><strong>'+br(M.paid)+'</strong><small>'+br(M.paidGross)+' de comissão bruta recebida</small></div><div><span>VGV vendido no mês</span><b>'+br(M.vgv)+'</b><small>'+M.salesCount+' contratos · '+small(M.generated)+' comissão gerada</small></div><div><span>Comissão em aberto · parte Fortal</span><b>'+br(M.open)+'</b><small>'+br(M.openGross)+' bruta com cronograma ou lançamento</small></div><button type="button" class="fx-hero-link" data-ex-route="caixa">Abrir financeiro <span>→</span></button></section><div class="fx-section-title"><h2>O que precisa de atenção</h2><span>'+contractCount(urgent)+' contratos com atraso</span></div><section class="fx-cards">'+card('atraso','Construtora em atraso','cliente pagou',c.atraso,'red')+card('entrada','Entrada vencida','comissão travada',c.entrada,'red')+card('parcela','Parcela vencida','comissão travada',c.parcela,'amber')+card('confirmado','Cliente pagou','falta receber comissão',c.confirmado,'green')+card('semdata','A definir repasse','sem data confirmada',c.semdata,'amber')+card('cliente','Clientes a vencer','próximos 30 dias',c.cliente,'blue')+routeCard('repasses','Repasses a corretores',M.repasses,M.nRep+' '+(M.nRep===1?'contrato':'contratos')+' com repasse pendente','Comissão já recebida','blue')+routeCard('received','Recebido no mês',M.paid,'Parte Fortal','Ver lançamentos do mês','green')+'</section><section class="fx-panel fx-queue" id="fxQueue"><div class="fx-panel-head"><div><h2 id="fxQueueTitle"></h2><p>Abra uma ocorrência para cobrar, confirmar o pagamento ou consultar a venda.</p></div><button type="button" class="fx-btn" data-ex-clear-broker id="fxClearBroker" hidden>Limpar corretor</button>'+btn('falta','Todas as cobranças')+'</div><div class="fx-toolbar"><div class="fx-tabs">'+Object.keys(labels).map(k=>'<button type="button" data-ex-filter="'+k+'" aria-pressed="'+(E.filter===k)+'">'+(k==='todos'?'Prioridades':k==='atraso'?'Construtora':k==='entrada'?'Entradas':k==='parcela'?'Parcelas':k==='semdata'?'Sem data':k==='confirmado'?'Cliente pagou':'A vencer')+'</button>').join('')+'</div><input type="search" id="fxSearch" placeholder="Cliente, unidade, corretor…" aria-label="Pesquisar ocorrências" value="'+esc(E.search)+'"></div><div id="fxQueueRows"></div></section><section class="fx-panel"><div class="fx-panel-head"><div><h2>Previsibilidade de recebimento</h2><p>Próximos 12 meses · parte Fortal · a partir de hoje</p></div>'+btn('installments','Cronograma completo')+'</div><div id="fxForecast">'+forecast()+'</div></section><div class="fx-ranks">'+rankings()+'</div><p class="fx-note fx-footer">As comissões Fortal são os valores após a participação contratual do corretor, antes de impostos e outras despesas. Valores de entrada e parcela acima representam a comissão associada, não a dívida total do comprador. Os grupos podem se sobrepor; não some os cards. As situações seguem as confirmações gravadas no Radar.</p></div>';
  if(html!==last||!el.firstChild){el.innerHTML=html;last=html;}
  queuePaint();setAnalysis(E.analysis);
}
function filter(k,scroll){E.filter=k;E.limit=8;queuePaint();if(scroll)$('fxQueue')?.scrollIntoView({behavior:'smooth',block:'start'});}
function route(k){
  const t=root.RadarTelas;
  if(k==='new'){if(role()==='admin')$('btnNew')?.click();return;}
  if(k==='falta'){root.RadarReceber.abrir('falta','');return;}
  if(k==='received'){root.RadarCronograma.abrir('recebido',{periodo:'mes'});return;}
  t.ir(k);
}
function bind(el){
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!allow())return;
    if(b.hasAttribute('data-ex-analysis')){setAnalysis(!E.analysis);return;}
    if(b.hasAttribute('data-ex-filter')){if(b.classList.contains('fx-card')){E.broker='';E.search='';$('fxSearch').value='';}filter(b.dataset.exFilter,b.classList.contains('fx-card'));return;}
    if(b.hasAttribute('data-ex-route')){route(b.dataset.exRoute);return;}
    if(b.hasAttribute('data-ex-case')){const x=M.queue[Number(b.dataset.exCase)];if(x)root.RadarReceber.abrir(x.lista,'',{kind:x.kind,grupo:x.grupo,tipo:x.tipo,id:x.s.id,ref:x.ref,selected:x.k});return;}
    if(b.hasAttribute('data-ex-month')){E.month=Number(b.dataset.exMonth);$('fxForecast').innerHTML=forecast();return;}
    if(b.hasAttribute('data-ex-more')){E.limit+=12;queuePaint();return;}
    if(b.hasAttribute('data-ex-builder')){const x=M.builders[Number(b.dataset.exBuilder)];if(x)root.RadarReceber.abrir('falta','',{builder:x.name,...(x.late>0?{grupo:'atrasou'}:{})});return;}
    if(b.hasAttribute('data-ex-broker')){const x=M.brokers[Number(b.dataset.exBroker)];if(!x)return;E.broker=x.name;E.search='';$('fxSearch').value='';filter('todos',true);return;}
    if(b.hasAttribute('data-ex-clear-broker')){E.broker='';filter(E.filter,false);}
  });
  el.addEventListener('input',e=>{if(e.target.id==='fxSearch'){E.search=e.target.value;E.limit=8;queuePaint();}});
}
root.FortalExecutivo={
  desenhar(){const sec=$('sec-overview');if(!sec)return;let el=$('fortalExecutivo');if(!allow()){el?.remove();document.body.classList.remove('exec-ativo','exec-detalhes');M=null;last='';return;}try{const t=root.RadarTelas;M=model(t,root.RadarReceber.fila(t));if(!el){el=document.createElement('div');el.id='fortalExecutivo';sec.prepend(el);bind(el);last='';}document.body.classList.add('exec-ativo');render();}catch(e){console.error('Painel executivo',e);el?.remove();document.body.classList.remove('exec-ativo','exec-detalhes');}},
  mostrarAnalises:setAnalysis,
  limpar(){ $('fortalExecutivo')?.remove();M=null;last='';E.filter='todos';E.search='';E.broker='';E.analysis=false;document.body.classList.remove('exec-ativo','exec-detalhes');}
};
})(typeof window==='undefined'?globalThis:window);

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
// Arredondar cada parcela como na conciliação, antes de somar os valores exibidos.
const centavos=v=>Math.round(num(v)*100+1e-6);
const moeda=v=>centavos(v)/100;
const total=(xs,f)=>xs.reduce((a,x)=>a+centavos(f(x)),0)/100;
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
// crm: a lista de vendas do CRM ({itens, mapa}) ou null; regras: a conta do VGV (RadarRegras ou, sem ele, só o Radar)
function snapshot(t,receber,crm,regras){
  const every=t.vendas()||[], sales=every.filter(s=>s&&!s.excluida), schedules=new Map(), soldBy=new Map();
  const sold=k=>{if(!soldBy.has(k))soldBy.set(k,regras.vendido(crm,every,k).linhas);return soldBy.get(k)};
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
  const names=field=>[...new Set([...sales,...sold('')].map(s=>label(s[field])))].sort(byName);
  return {today:t.hoje(),records,sold,sum:regras.somarVendido,recorteRepasse:receber.recorteRepasse,mesRepasse:receber.mesRepasse,schedules,brokers:names('corretor'),builders:names('construtora')};
}
function group(map,name){
  name=label(name);
  if(!map.has(name))map.set(name,{name,vgv:0,sales:0,fell:0,paid:0,open:0,late:0,lateClients:0,lateBuilders:0,pending:0,paidEntries:0});
  return map.get(name);
}
const delayed=new Set(['entrada','parcela','atraso']);
const priority={atraso:0,entrada:1,parcela:1,semdata:2,confirmado:3,cliente:4};
const longest=(a,b)=>(b.dias||0)-(a.dias||0)||b.emp-a.emp;
const sortPriority=(a,b)=>priority[a.kind]-priority[b.kind]||longest(a,b);
const latest=(a,b)=>String(b.ref||'').localeCompare(String(a.ref||''));
// venda do CRM que não está no Radar (recusada ou por lançar): só o que a lista precisa para mostrar
const shadow=l=>{
  const d=l.item.dados||{},name=String(d.lead?.nome||'').trim();
  return {id:'crm:'+l.item.crmId,cliente:name||'Sem nome no CRM',corretor:l.corretor,construtora:l.construtora,unidade:[d.bloco,d.unidade].filter(Boolean).join(' · ')};
};
const soonest=(a,b)=>(a.ref||'9999').localeCompare(b.ref||'9999');
// Usar o mesmo recorte de parcelas de A receber, inclusive no fechamento
// antecipado. Uma venda pode ter parcelas em situações diferentes.
function dividirRepasses(pendentes){
  const parcelas=pendentes.flatMap(({s,ps,kind})=>ps.map(p=>{
    const bruta=centavos(p.comissao),fortal=centavos(p.empresa);
    const parte=(bruta-fortal)/100,pago=p.repassado||p.adiantado;
    return {s,p,atraso:kind==='atraso',bruta:bruta/100,fortal:fortal/100,
      corretores:pago?0:parte,adiantamentos:pago?parte:0};
  })).sort((a,b)=>iso(a.p.dataRecebimento).localeCompare(iso(b.p.dataRecebimento))||byName(label(a.s.cliente),label(b.s.cliente)));
  const resumo=linhas=>{
    const valor=total(linhas,x=>x.valor),atraso=total(linhas,x=>x.atraso?x.valor:0);
    return {valor,atraso,prazo:moeda(valor-atraso),linhas};
  };
  const coluna=campo=>{
    const linhas=parcelas.filter(x=>x[campo]>0).map(x=>({...x,valor:x[campo]}));
    const porNome=new Map();
    for(const x of linhas){
      const nome=label(x.s.corretor);
      if(!porNome.has(nome))porNome.set(nome,[]);
      porNome.get(nome).push(x);
    }
    const grupos=Array.from(porNome,([nome,xs])=>({nome,...resumo(xs)}))
      .sort((a,b)=>b.valor-a.valor||byName(a.nome,b.nome));
    return {...resumo(linhas),grupos};
  };
  return {bruta:coluna('bruta'),fortal:coluna('fortal'),corretores:coluna('corretores'),adiantamentos:coluna('adiantamentos')};
}
function model(data,filters={}){
  const today=data.today, current=today.slice(0,7), period=filters.period||current;
  const brokers=new Map(),builders=new Map();
  const lists={programado:[],vendas:[],gerada:[],planejado:[],recebido:[],historico:[],aberto:[],abertoMes:[],pagas:[],entrada:[],parcela:[],atrasoGeral:[],atraso:[],confirmado:[],semdata:[],cliente:[],indefinido:[],revisar:[],residual:[]};
  const calendar=Array.from({length:12},(_,i)=>({k:stepMonth(today,i),rows:[],sure:0,maybe:0,programado:0}));
  const base=period.slice(0,4);
  const referencia=k=>({k,vgv:0,comissao:0,pagas:0,recebido:0,previsto:0,incompletas:0,n:{vgv:0,comissao:0,pagas:0,recebido:0,previsto:0}});
  const evolucao=Array.from({length:12},(_,i)=>referencia(base+'-'+String(i+1).padStart(2,'0')));
  const dezembro=referencia((Number(base)-1)+'-12'),porMes=new Map([dezembro,...evolucao].map(m=>[m.k,m]));
  function registrar(d,campo,v){
    const x=porMes.get(iso(d).slice(0,7));if(!x||campo!=='previsto'&&iso(d)>today)return;
    x[campo]=moeda(x[campo]+moeda(v));x.n[campo]++;
    if(campo==='pagas'&&!(num(v)>0))x.incompletas++;
  }
  const limits=[30,60,90].map(days=>({days,until:stepDay(today,days-1),rows:[],sure:0,maybe:0,programado:0}));
  const addForecast=(o,x)=>{o.rows.push(x);o[x.fase]=moeda(o[x.fase]+x.emp)};
  // VGV do mês: tudo o que foi vendido, como no CRM. A que caiu depois continua na conta, à parte
  const soldRows=data.sold(period).filter(l=>match(l,filters)),sold=data.sum(soldRows);
  for(const l of soldRows){
    const s=l.venda||shadow(l),sc=l.venda?data.schedules.get(l.venda):{total:0,list:[]};
    const ps=l.parte==='valendo'?sc.list.filter(p=>!p.pago&&num(p.comissao)>.005):[];
    lists.vendas.push({s,sc,ps,emp:total(ps,p=>p.empresa),com:total(ps,p=>p.comissao),idx:ps[0]?.idx??sc.list[0]?.idx??0,
      kind:'vendas',ref:iso(l.data),value:num(l.valor),part:l.parte,why:l.motivo,here:!!l.venda});
    for(const g of [group(brokers,l.corretor),group(builders,l.construtora)]){g.vgv+=num(l.valor);g.sales++;if(l.parte==='caiu')g.fell++;}
  }
  // o gráfico e o ano contam do mesmo jeito
  const soldYear=data.sold(base).filter(l=>match(l,filters));
  for(const l of [...soldYear,...data.sold(dezembro.k).filter(l=>match(l,filters))])registrar(l.data,'vgv',l.valor);
  for(const {s,sc,cases} of data.records){
    if(!match(s,filters))continue;
    const active=!sc.distrato, pending=sc.list.filter(p=>!p.pago&&num(p.comissao)>.005);
    const rows=[group(brokers,s.corretor),group(builders,s.construtora)];
    const inc=(field,v=1)=>rows.forEach(g=>g[field]+=v);
    const soldAt=iso(s.dataVenda)||iso(s.dataEntrada);
    const paidEntry=active&&!s.semEntrada&&activeEntry(s)&&inMonth(s.dataEntrada,period,today);
    const row={s,sc,emp:total(pending,p=>p.empresa),com:total(pending,p=>p.comissao),ps:pending,idx:pending[0]?.idx??sc.list[0]?.idx??0};
    if(active){
      registrar(soldAt,'comissao',sc.total);
      if(!s.semEntrada&&activeEntry(s))registrar(s.dataEntrada,'pagas',s.entrada);
    }
    if(active&&inMonth(soldAt,period,today))lists.gerada.push({...row,kind:'gerada',ref:soldAt,value:num(sc.total)});
    if(paidEntry){
      const state=cases.some(x=>x.kind==='atraso')?'Repasse atrasado':cases.some(x=>x.kind==='semdata')?'Repasse sem data':
        cases.some(x=>x.kind==='confirmado')?'Repasse no prazo':cases.some(x=>x.kind==='parcela')?'Parcela vencida':
        pending.some(p=>p.status==='programado')?'Repasse programado':pending.length?'Aguardando parcela':sc.restante>.005?'Revisar cronograma':sc.list.some(p=>p.pago)?'Comissão recebida':'A conferir';
      lists.pagas.push({...row,kind:'pagas',ref:s.dataEntrada,value:num(s.entrada)>0?num(s.entrada):null,state});
      inc('paidEntries');
    }
    if(active){
      // A carteira de cobrança é global. Na visão mensal, recortar antes de
      // somar: um contrato pode ter várias parcelas, até em anos diferentes.
      for(const x of cases){
        if(x.kind==='atraso')lists.atrasoGeral.push(x);
        if(x.kind==='atraso'||x.kind==='confirmado'){
          const parte=data.recorteRepasse(x,period,today);
          if(parte)lists[x.kind].push(parte);
        }else lists[x.kind].push(x);
      }
      const late=cases.filter(x=>delayed.has(x.kind));
      if(late.length){inc('late');inc('pending',total(late,emp));}
      if(late.some(x=>x.lista==='vencida'))inc('lateClients');
      inc('lateBuilders',total(late.filter(x=>x.kind==='atraso'),emp));
      if(sc.restante>.005)lists.residual.push({...row,kind:'residual',ref:'',value:num(sc.restante)});
    }
    const confirmadas=new Set(cases.filter(x=>x.lista==='falta').flatMap(x=>x.ps));
    for(const p of sc.list){
      if(!(num(p.comissao)>.005))continue;
      const x={s,p,idx:p.idx,emp:moeda(p.empresa),com:moeda(p.comissao),sure:confirmadas.has(p),ref:iso(p.dataRecebimento)};
      const etapa=root.RadarReceber?.etapa?.(s,p,today)??p.status;
      x.etapa=etapa;
      x.fase=x.sure?'sure':etapa==='programado'?'programado':'maybe';
      if(p.pago){
        registrar(p.dataPago,'recebido',x.emp);
        lists.historico.push({...x,kind:'recebido',ref:iso(p.dataPago)});
        if(inMonth(p.dataPago,period,today)){lists.recebido.push({...x,kind:'recebido',ref:iso(p.dataPago)});inc('paid',x.emp);}
        continue;
      }
      if(!active||x.com<=.005)continue;
      x.kind='aberto';lists.aberto.push(x);
      if(x.fase==='programado')lists.programado.push(x);
      inc('open',x.emp);
      if(!x.ref){lists.indefinido.push(x);continue;}
      // Fechamento de cobrança e previsão de caixa são datas independentes.
      x.fechamento=x.sure&&data.mesRepasse?data.mesRepasse(s,p):x.ref.slice(0,7);
      if(x.fechamento===period)lists.abertoMes.push(x);
      if(x.ref<today){if(!x.sure)lists.revisar.push(x);continue;}
      registrar(x.ref,'previsto',x.emp);
      if(x.ref.startsWith(period))lists.planejado.push(x);
      const m=calendar.find(o=>o.k===x.ref.slice(0,7));if(m)addForecast(m,x);
      for(const o of limits)if(x.ref<=o.until)addForecast(o,x);
    }
  }
  lists.baixasSemData=lists.historico.filter(x=>!x.ref);
  lists.clientes=[...lists.entrada,...lists.parcela].sort(longest);
  lists.atrasosGerais=[...lists.atrasoGeral,...lists.clientes].sort(sortPriority);
  lists.prioridades=[...lists.atrasosGerais,...lists.semdata].sort(sortPriority);
  for(const k of ['vendas','gerada','recebido','historico','pagas'])lists[k].sort(latest);
  for(const k of ['programado','planejado','cliente','aberto','abertoMes','revisar','confirmado'])lists[k].sort(soonest);
  for(const k of ['atraso','atrasoGeral','entrada','parcela'])lists[k].sort(longest);
  for(const k of ['semdata','indefinido'])lists[k].sort((a,b)=>b.emp-a.emp);
  // Cada fila já está ordenada. A mesma venda pode ter vários repasses.
  lists.pendente=[...lists.atraso,...lists.confirmado];
  // A confirmação é por parcela. Uma venda pode ter repasses nos dois grupos.
  const faltaConfirmar=x=>!x.sure&&!x.p.saldoFluxo;
  lists.aConfirmar=lists.abertoMes.filter(faltaConfirmar);
  lists.aConfirmarGeral=lists.aberto.filter(faltaConfirmar);
  for(const x of [...calendar,...limits])x.rows.sort(soonest);
  const summary={};for(const [k,xs] of Object.entries(lists))summary[k]={n:distinct(xs),lines:xs.length,emp:total(xs,emp),com:total(xs,gross),value:total(xs,x=>x.value)};
  const ages=[{key:'curto',name:'1 a 7 dias',a:1,b:7},{key:'medio',name:'8 a 30 dias',a:8,b:30},{key:'longo',name:'Mais de 30 dias',a:31,b:Infinity}];
  const roster=map=>[...map.values()].filter(g=>g.sales||g.open||g.paid||g.late||g.paidEntries);
  const rateio=dividirRepasses(lists.pendente);
  const result={today,period,current,evolucao,dezembro,summary,sold,soldYear,lists,rateio,calendar,limits,ages,brokers:roster(brokers),builders:roster(builders),paidWaiting:lists.pagas.filter(x=>x.ps.some(p=>p.clientePagou&&(root.RadarReceber?.confirmacao?.(x.s,p)??true))).length};
  if(root.RadarComparativo)result.anteriores=root.RadarComparativo.carry(result);
  return result;
}
if(typeof module!=='undefined'&&module.exports){module.exports={snapshot,model,clientDue};return;}
const $=id=>document.getElementById(id), role=()=>root.RadarApp?.nivel?.(), allowed=()=>['admin','time'].includes(role());
const fresh=()=>({ind:false,fyMode:'mes',fyMetric:'',fvOpen:'',fvMonth:'',mix:'n',serie:'vgv',baseRec:'caixa',period:'',broker:'',builder:'',rateio:'',pessoa:null,filter:'pendente',part:'',escopo:'mes',serieManual:false,age:'',q:'',sort:'',limit:7,analysis:false,ranking:'brokers',rankSort:'vgv',rankSearch:'',rankAll:false,projection:'30',projectionType:'all'});
let E=fresh(),data=null,M=null,visible=[],ranked=[],resume=false;
const names={aConfirmar:'A confirmar',aConfirmarGeral:'A confirmar · todos os meses',baixasSemData:'Recebidas sem data',programado:'Repasses programados',gerada:'Comissão bruta do mês',planejado:'Repasse previsto no mês',prioridades:'Prioridades',clientes:'Clientes em atraso',entrada:'Entradas vencidas',parcela:'Parcelas vencidas',pagas:'Entradas pagas',atrasoGeral:'Repasses em atraso · geral',atrasosGerais:'Todos os atrasos',atraso:'Repasses em atraso',confirmado:'Repasses no prazo',pendente:'A receber',semdata:'Repasse sem data · geral',cliente:'Vencimentos em 30 dias',vendas:'Vendas',recebido:'Recebido pela Fortal',aberto:'Comissões em aberto',abertoMes:'Em aberto no mês',historico:'Já recebido · histórico',previsao:'Previsão de recebimentos',indefinido:'Comissões sem data',revisar:'Previsões a revisar',residual:'Saldo sem parcelas'};
const repassesMes=new Set(['pendente','atraso','confirmado','aConfirmar']);
const aConfirmar=k=>k==='aConfirmar'||k==='aConfirmarGeral';
const qtdComissoes=n=>count(n,'comissão','comissões');
const listasMes=new Set([...repassesMes,'vendas','pagas','recebido','gerada','planejado','abertoMes']);
const choices=['aConfirmar','aConfirmarGeral','atrasoGeral','atrasosGerais','baixasSemData','programado','abertoMes','historico','prioridades','gerada','planejado','clientes','entrada','parcela','pagas','atraso','confirmado','semdata','pendente','cliente','vendas','recebido','aberto','previsao','indefinido','revisar','residual'];
const tones={gerada:'green',atraso:'red',entrada:'red',parcela:'red',semdata:'amber',confirmado:'blue',cliente:'blue',recebido:'green',pagas:'green',vendas:'blue',residual:'amber'};
const markup=(attr,title,cl='')=>`<button type="button" class="${cl}" ${attr}>${title}</button>`;
const button=(action,title,cl='fx-btn')=>markup(`data-ex-route="${action}"`,title,cl);
const chip=(k,title,cl='fx-chip')=>markup(`data-ex-filter="${k}" aria-pressed="${E.filter===k}"`,title,cl);
const opts=(values,value,empty)=>`${empty?`<option value="">${empty}</option>`:''}${values.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v)}</option>`).join('')}`;
const opt=(id,title,selected)=>`<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(title)}</option>`;

const projection=()=>[...M.limits,...M.calendar].find(m=>(m.k||String(m.days))===E.projection)||M.limits[0];
const somaPrevisao=f=>f.sure+f.programado+f.maybe;
const forecastRows=()=>projection().rows.filter(x=>E.projectionType==='all'||E.projectionType===x.fase);
const forecastLabel=()=>projection().k?monthLabel(projection().k):'próximos '+projection().days+' dias';
const contractCount=xs=>contracts(distinct(xs));
const numeroRepasses=xs=>xs.reduce((n,x)=>n+(x.ps?.length||1),0);
const qtdRepasses=xs=>count(numeroRepasses(xs),'repasse','repasses');
const moneyText=v=>`<span class="fx-reais">${br(v)}</span>`;
const dot=(tone,title)=>`<span class="fx-status fx-${tone}">${esc(title)}</span>`;
const arrow='<span class="fx-go" aria-hidden="true">›</span>';
function mainHeader(){
  if(E.ind)return `<header class="fx-heading"><div><div class="fx-kicker">Fortal · Financeiro</div><h1>Indicadores</h1></div><div class="fx-actions">${button('home','‹ Visão executiva','fx-btn')+button('forecast','Previsão','fx-btn')}</div></header>`;
  const finance=document.querySelector('#nav [data-v="caixa"]');
  return `<header class="fx-heading"><div><div class="fx-kicker">Fortal · Financeiro</div><h1>Radar de comissões</h1></div>
    <div class="fx-actions">${button('indicadores','Indicadores','fx-btn')}${button('team','Equipe','fx-btn fx-quick')}${button('forecast','Previsão','fx-btn fx-quick')}${finance?button('caixa','Caixa'):''}${markup('data-ex-analysis',E.analysis?'Voltar à visão geral':matchMedia('(max-width:820px)').matches?'Análises':'Análises detalhadas','fx-btn')}${role()==='admin'?button('new','<span>＋</span> Nova venda','fx-btn fx-primary'):''}</div></header>`;
}
// Um calendário completo preserva no gráfico os meses sem movimento.
const nomesMes=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const nomePeriodo=k=>nomesMes[Number(k.slice(5))-1]+' de '+k.slice(0,4);
const chaveMes=(y,i)=>y+'-'+String(i+1).padStart(2,'0');
const percentual=(n,d)=>d?Number(n/d*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—';
const series={
  vgv:['VGV vendido','Tudo o que foi vendido, como no CRM','vendas'],
  comissao:['Comissão bruta','Comissão gerada pelas vendas','gerada'],
  pagas:['Entradas','Entradas dos clientes na compra dos imóveis · por data de pagamento registrada','pagas'],
  recebido:['Recebido','Parte da Fortal nas parcelas com data de recebimento registrada','recebido'],
  previsto:['Previsão','Parte da Fortal prevista a partir de hoje · inclui valores que dependem do cliente','planejado']
};
function anosDisponiveis(){
  const anos=root.RadarContas.anos(root.RadarTelas,data.records.flatMap(x=>x.sc.list));
  const y=+M.current.slice(0,4);
  return [...new Set([y,y+1,+E.period.slice(0,4),...anos])].filter(n=>n>=1900&&n<2200).sort((a,b)=>b-a);
}
function filters(){
  const ano=E.period.slice(0,4);
  const filtra=E.builder||E.broker||E.period!==M.current;
  return `<div class="fx-scope"><div class="fx-pickers">
    <select aria-label="Mês de referência" id="fxPeriod">${nomesMes.map((m,i)=>opt(chaveMes(ano,i),m,E.period)).join('')}</select>
    <select aria-label="Ano de referência" id="fxYear">${anosDisponiveis().map(y=>opt(String(y),y,ano)).join('')}</select>
    <select aria-label="Filtrar por corretor" id="fxBroker">${opts(data.brokers,E.broker,'Todos os corretores')}</select>
    <select aria-label="Filtrar por construtora" id="fxBuilder">${opts(data.builders,E.builder,'Todas as construtoras')}</select>
    ${filtra?button('clear','Limpar filtros','fx-link'):''}</div>
    <span class="fx-asof">${E.ind?'Vendas de '+ano+' · ':''}Pendências em ${date(M.today)}</span></div>`;
}
function composicaoPrevista(){
  const grupos=[['Cliente pagou','green',[]],['Só programado','blue',[]],['Depende do cliente','amber',[]]];
  for(const x of M.lists.planejado)grupos[x.sure?0:x.fase==='programado'?1:2][2].push(x);
  const arredonda=v=>Math.round((v+Number.EPSILON)*100);
  const ajuste=total(grupos,g=>arredonda(total(g[2],emp)))!==arredonda(M.summary.planejado.emp);
  return `<div class="fi-projecao" aria-label="Composição da previsão">
    ${grupos.map(([nome,cor,linhas])=>`<div><span>${nome} · ${linhas.length}</span><b style="color:var(--${cor})">${br(total(linhas,emp))}</b></div>`).join('')}
    <small>A previsão segue a data de repasse. A receber segue o mês de fechamento e inclui atrasos.${ajuste?' Os valores são arredondados separadamente.':''}</small>
  </div>`;
}
// Uma única fonte para o ano inteiro. Não somar baixas por venda aos movimentos bancários.
function caixaRecebido(){
  if(!allowed()||E.broker||E.builder||!document.querySelector('#nav [data-v="caixa"]'))return null;
  const contas=root.RadarContas,cx=contas?.caixa?.();
  if(!cx?.M?.ultimoDia||cx.erro||cx.sem)return null;
  const corte=iso(cx.M.ultimoDia)<M.today?iso(cx.M.ultimoDia):M.today;
  const ano=E.period.slice(0,4);
  const lancs=cx.M.lancs.filter(x=>iso(x.data)&&x.data<=corte&&x.data.startsWith(ano+'-'));
  if(!lancs.length)return null;
  const dados=contas.extrato({...cx.M,lancs,ultimoDia:corte},+ano);
  if(!dados)return null;
  const meses=new Set(lancs.map(x=>x.data.slice(0,7)));
  return {dados,meses};
}
function detalheCaixa(fonte){
  const {dados:c,meses}=fonte,i=+E.period.slice(5)-1,tem=meses.has(E.period);
  const linhas=[
    ['Receita de intermediação',c.receita[i],c.tot.receita],
    ['Repasses à equipe e parceiros',-c.corr[i],-c.tot.corr],
    ['Recebido após repasses',c.lb[i],c.tot.lb,true],
    ['Gastos e outros ajustes',-c.gastos[i],-c.tot.gastos],
    ['Resultado operacional',c.ll[i],c.tot.ll,true],
    ['Retiradas líquidas dos sócios',-c.socios[i],-c.tot.socios],
    ['Sobra após retiradas',c.ll[i]-c.socios[i],c.tot.ll-c.tot.socios,true]
  ];
  const valor=v=>br(Math.round(v*100)/100||0);
  return `<details class="fi-recebido-conta" open><summary>Do recebido à sobra após retiradas</summary>
    <table aria-label="Conferência do caixa da Fortal"><thead><tr><th>Caixa</th><th>${monthLabel(E.period)}</th><th>${c.ano}</th></tr></thead>
    <tbody>${linhas.map(([nome,v,a,dest])=>`<tr class="${dest?'fi-subtotal':''}"><th scope="row">${nome}</th><td>${tem?valor(v):'—'}</td><td>${valor(a)}</td></tr>`).join('')}</tbody></table>
    <small class="fi-tip">Movimentos do extrato até ${date(c.ate)}. As retiradas já descontam as entradas dos sócios.</small></details>`;
}
function grafico(){
  const k=E.serie,[titulo,descricao,kind]=series[k],ano=E.period.slice(0,4);
  const rec=k==='recebido',fonte=rec?caixaRecebido():null,banco=fonte&&E.baseRec==='caixa';
  const legenda=banco?'Receita da Fortal após repasses a corretores e parceiros, antes dos gastos':descricao;
  const lista=banco?M.evolucao.map((m,i)=>({...m,recebido:fonte.dados.lb[i],n:{...m.n,recebido:+fonte.meses.has(m.k)}})):M.evolucao;
  const mes=lista.find(z=>z.k===E.period),anterior=lista[+E.period.slice(5)-2]||(banco?{k:M.dezembro.k,recebido:0}:M.dezembro);
  const elegivel=x=>k==='previsto'?x.k>=M.current:x.k<=M.current;
  const valor=mes[k],ant=anterior[k],real=k!=='previsto',tem=!!mes.n[k],visivel=elegivel(mes);
  const pico=Math.max(...lista.map(x=>Math.abs(x[k])),0);
  const unidade=pico?10**Math.floor(Math.log10(pico)):1,escala=pico?Math.ceil(2*pico/unidade)*unidade/2:1;
  const destaque=tem&&visivel&&ant>0&&real&&elegivel(anterior)?((valor-ant>0?'+':'')+percentual(valor-ant,ant)+' vs. '+monthLabel(anterior.k)):'';
  const rot=x=>Math.abs(x)>=1e6?(x/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi':Math.abs(x)>=1000?(x/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil':x.toLocaleString('pt-BR',{maximumFractionDigits:2});
  const negativo=lista.some(x=>x[k]<0),zero=negativo?50:0;
  const eixo=pico?`<div class="fi-y" aria-hidden="true"><span>${rot(escala)}</span><span>${negativo?'0':rot(escala/2)}</span><span>${negativo?rot(-escala):'0'}</span></div>`:'';
  const dados=lista.map((x,i)=>{
    const on=x.k===E.period,parcial=x.k===M.current,off=!elegivel(x),v=x[k],temValor=x.n[k]>0;
    const t=nomePeriodo(x.k)+' · '+titulo+' · '+(off?(real?'Mês futuro':'Mês encerrado'):!temValor?'Sem registros':k==='pagas'&&x.incompletas===x.n[k]?'Valor a conferir':br(v));
    const h=(100-zero)*Math.min(1,Math.abs(v)/escala);
    return markup(`data-fx-mes="${x.k}" aria-pressed="${on}" aria-label="${t}" title="${t}"`,`<span class="fi-via"><i style="height:${h}%;${negativo?(v<0?'top:50%':'bottom:50%'):''}"></i></span>
      <span>${months[i]}${parcial?'*':''}</span>`,'fi-mes'+(off?' fi-off':'')+(temValor&&v!==0?' fi-tem':''));
  }).join('');
  const comparativo=!visivel?(real?'Mês futuro':'Mês encerrado'):!tem?(real?'Sem registros no mês':'Sem repasse previsto'):k==='pagas'&&mes.incompletas?count(mes.incompletas,'valor a conferir','valores a conferir'):destaque||count(mes.n[k],k==='vgv'?'venda':'lançamento',k==='vgv'?'vendas':'lançamentos');
  const totalAno=total(lista,x=>x[k]),tag=rec?(banco?'Caixa após repasses':'Baixas com data')+' · '+ano:k==='pagas'?'Entradas dos clientes · '+ano:real?'Acumulado de '+ano:'Previsão restante · '+ano;
  const baixas=total(lista,x=>x.n.recebido),semData=M.summary.baixasSemData.lines;
  const fonteBotoes=fonte?`<div class="fi-origem-rec" role="group" aria-label="Origem dos recebimentos">${[['caixa','Extrato da Fortal'],['baixas','Por venda']].map(([id,t])=>markup(`data-fx-base="${id}" aria-pressed="${E.baseRec===id}"`,t,'fi-toggle')).join('')}</div>`:'';
  const detalheMes=banco&&visivel?(tem?destaque||'Após os repasses':'Sem extrato no mês'):rec&&visivel&&!tem?'Sem baixa com data':comparativo;
  const notaRec=banco?'Extrato até '+date(fonte.dados.ate):count(baixas,'parcela com data','parcelas com data')+' no ano';
  const rodapeRec=!rec?'':banco?detalheCaixa(fonte):`<div class="fi-tip fi-baixas">${E.builder||E.broker?'O filtro por corretor ou construtora se aplica apenas às vendas. ':''}O acumulado inclui somente as parcelas com data de recebimento. ${fonte?'Esses valores podem já estar no extrato. ':''}${semData?markup('data-fx-detalhe="baixasSemData"',count(semData,'parcela recebida sem data','parcelas recebidas sem data')+' no histórico · conferir '+arrow,'fx-link'):''}</div>`;
  const informadas=total(lista,x=>x.n.pagas-x.incompletas),faltantes=total(lista,x=>x.incompletas);
  const op=Object.entries(series).map(([id,[nome]])=>markup(`data-fx-serie="${id}" aria-pressed="${k===id}"`,nome,'fi-toggle')).join('');
  return `<section id="fxTrend" class="fx-panel fi-trend" aria-labelledby="fiTitulo">
    <div class="fi-title"><div><h2 id="fiTitulo">Evolução mensal · ${ano}</h2><span class="fx-muted">${legenda} · R$</span></div>
    <div class="fi-switch" role="group" aria-label="Medida do gráfico">${op}</div></div>
    ${fonteBotoes}
    <div class="fi-trend-body"><div class="fi-plot"><div class="fi-chart${negativo?' fi-negativos':''}">${eixo}<div class="fi-bars" role="group" aria-label="${titulo} em ${ano}">${dados}</div>
    ${pico?'':`<span class="fi-empty-chart">${rec?(banco?'Saldo de repasses zerado':'Sem baixas com data'):real?'Sem valores registrados':'Sem repasses previstos'} em ${ano}${E.broker||E.builder?' com esses filtros':''}</span>`}</div>
    <small class="fi-tip">Selecione um mês para ver os valores.${ano===M.current.slice(0,4)?' * Mês em andamento.':''}</small></div>
    <div class="fi-spot" aria-live="polite"><div><span>${nomePeriodo(E.period)}</span>
      <b>${!visivel||!tem||k==='pagas'&&mes.incompletas===mes.n[k]?'—':br(valor)}</b>
      <small>${detalheMes}</small></div><div><span>${tag}</span><strong>${k==='pagas'&&!informadas||rec&&!baixas?'—':br(totalAno)}</strong>
      ${rec?`<small>${notaRec}</small>`:k==='pagas'?`<small>${informadas} de ${informadas+faltantes} com valor${faltantes?' · '+faltantes+' sem valor':''}</small>`:''}</div>
      ${banco?button('caixa','Ver no Caixa '+arrow,'fx-link'):tem?markup(`data-fx-detalhe="${kind}"`,'Ver lançamentos '+arrow,'fx-link'):''}</div></div>
    ${rodapeRec}
    ${k==='previsto'&&tem?composicaoPrevista():''}
    ${k==='pagas'?'<small class="fi-tip">As entradas dos clientes fazem parte do preço dos imóveis. Para ver as comissões que entraram na Fortal, selecione Recebido.</small>':''}
  </section>`;
}
function statusNav(){
  if(document.body.dataset.tela!=='overview')return;
  const pares=[['#nav [data-v="overview"]',!E.ind],['#nav [data-ind]',E.ind],['#mobileMore',E.ind],['#mobileNav [data-v="overview"]',!E.ind]];
  for(const [q,ativo] of pares){
    const b=document.querySelector(q);if(!b)continue;b.classList.toggle('active',ativo);
    if(ativo)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
}
function abrirIndicadores(visivel=true){
  if(!allowed()||!M)return;
  E.ind=visivel;E.analysis=false;
  compose();window.scrollTo({top:0,behavior:'instant'});
}
function alterouPeriodo(k,origem){
  if(!allowed()||!M||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(k))return;
  const veioDoFuturo=E.period>M.current;
  E.period=k;
  if(origem!=='serie'&&origem!=='barra'){
    if(k>M.current)E.serie='previsto';
    else if(veioDoFuturo&&E.serie==='previsto')E.serie='vgv';
    else if(k<M.current&&E.serie==='previsto')E.serie='vgv';
  }
  E.escopo='mes';
  if(origem==='barra')E.serieManual=true;
  const noCaixa=E.serie==='recebido'&&E.baseRec==='caixa'&&caixaRecebido();
  // Trocar o seletor de mês mantém a fila de repasses e a situação escolhida.
  // O detalhe do extrato já aparece no gráfico. Não trocar a lista de
  // contratos por boletos em aberto quando a pessoa consulta o caixa.
  if(origem!=='barra'&&aConfirmar(E.filter))E.filter='aConfirmar';
  else if(!noCaixa&&(origem==='barra'||!repassesMes.has(E.filter)))
    E.filter=E.serieManual?series[E.serie][2]:['recebido','historico'].includes(E.filter)?'recebido':'abertoMes';
  root.RadarTelas?.definirPeriodo?.(k);
  filterModel();
}
function serieSelecionada(k){
  if(!Object.hasOwn(series,k))return;
  E.serie=k;
  if(!E.ind&&!(k==='recebido'&&E.baseRec==='caixa'&&caixaRecebido()))select(series[k][2]);
  E.serieManual=true;
  $('fxTrend').outerHTML=grafico();
  $('fxTrend').querySelector('[data-fx-serie="'+k+'"]')?.focus({preventScroll:true});
}
function composicao(label,valor,total,cor,sub){
  const pct=total>0?Math.max(0,Math.min(100,100*valor/total)):0;
  return `<div class="fi-part ${cor}"><div><span>${esc(label)}</span><b>${br(valor)}</b></div>
    <span class="fi-track"><i style="width:${pct}%"></i></span><small>${esc(sub||percentual(valor,total))}</small></div>`;
}
function rankingAnual(lista,titulo,chave){
  const max=lista[0]?.com||1;
  return `<section class="fx-panel fi-panel"><h2>${titulo}</h2><span class="fx-muted">Comissão bruta gerada em ${E.period.slice(0,4)}</span>
    <div class="fi-ranking">${lista.length?lista.slice(0,5).map((x,i)=>markup(`data-fx-pick="${chave}" data-fx-nome="${esc(x.nome)}"`,
      `<span class="fi-pos">${i+1}</span><span class="fi-rank-name"><b>${esc(x.nome)}</b><small>${count(x.n,'venda','vendas')} · ${compact(x.vgv)} em VGV</small>
      <span class="fi-track"><i style="width:${Math.max(0,100*x.com/max)}%"></i></span></span><strong>${br(x.com)} ${arrow}</strong>`,'fi-rank-row')).join(''):'<div class="fx-empty">Sem vendas para esses filtros.</div>'}</div></section>`;
}
// Indicadores mensais. Todos os gráficos usam o mesmo mês e o mesmo ano do painel.
function escalaMensal(valores,proporcao){
  if(proporcao)return [0,25,50,75,100];
  const min=Math.min(0,...valores),max=Math.max(0,...valores);
  const ideal=(max-min||1)/4,base=10**Math.floor(Math.log10(ideal));
  const passo=base*[1,2,2.5,5,10].find(x=>x*base>=ideal);
  const de=Math.floor(min/passo),ate=Math.ceil(max/passo)||(!min?4:0);
  return Array.from({length:ate-de+1},(_,i)=>(de+i)*passo);
}
function graficoMensal({id,titulo,nota,nomes,cores,serie,acum,tipo='barras',formatar,opcoes='',vazio,ano}){
  const percentualGrafico=tipo!=='barras',linhas=tipo==='linhas',pilha=tipo==='pilha';
  const vals=serie.flatMap(r=>r?r.slice(0,cores.length):[]).filter(Number.isFinite);
  const eixo=escalaMensal(vals,pilha),lo=eixo[0],hi=eixo.at(-1),y=v=>(hi-v)/(hi-lo)*100;
  const unidade=Math.max(Math.abs(lo),Math.abs(hi));
  const div=unidade>=1e6?1e6:unidade>=1e3?1e3:1;
  const rotulo=v=>(v/div).toLocaleString('pt-BR',{maximumFractionDigits:2})+(!v?'':div===1e6?' mi':div===1e3?' mil':'')+(percentualGrafico?'%':'');
  const grades=eixo.map(v=>`<span class="fi-guia${v===0?' fi-origem':''}" style="top:${y(v)}%"><span>${rotulo(v)}</span></span>`).join('');
  const fmt=(r,j)=>r&&Number.isFinite(r[j])?(formatar?formatar(r,j):percentualGrafico?percentual(r[j],100):br(r[j])):'—';
  const valorParte=(r,j)=>r&&pilha&&j<2&&E.mix!=='n'?br(r[j+3]):'';
  const colunas=M.evolucao.map(({k},i)=>{
    const r=serie[i],ativo=k===E.period;
    const texto=nomePeriodo(k)+' · '+(r?nomes.map((n,j)=>[n,fmt(r,j),valorParte(r,j)].filter(Boolean).join(' ')).join(' · '):vazio);
    const barras=(!r||linhas)?'':cores.map((cor,j)=>{
      const v=r[j];if(!Number.isFinite(v)||!v)return pilha?'':'<i></i>';
      const fim=pilha&&j?100:v;
      return `<i style="--tinta:var(--${cor});top:${y(Math.max(fim,0))}%;height:${100*Math.abs(v)/(hi-lo)}%" class="${v<0?'fi-negativa':''}"></i>`;
    }).join('');
    return markup(`data-fi-mes="${k}" aria-pressed="${ativo}" aria-label="${esc(texto)}" title="${esc(texto)}"`,
      `<span class="fi-coluna">${barras}</span><span class="fi-legmes">${months[i]}</span>`,'fi-alvo'+(r?'':' fi-ausente'));
  }).join('');
  const linhasSvg=linhas?cores.map((cor,j)=>{
    let path='',pontos='';
    serie.forEach((r,i)=>{
      if(!r)return;
      const x=(i+.5)*100,top=y(r[j]);
      path+=(serie[i-1]?'L':'M')+x+' '+top+' ';
      pontos+=`<i style="left:${x/12}%;top:${top}%;background:var(--${cor})"></i>`;
    });
    return `<svg viewBox="0 0 1200 100" preserveAspectRatio="none"><path d="${path}" stroke="var(--${cor})" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>${pontos}`;
  }).join(''):'';
  const mes=serie[Number(E.period.slice(5))-1];
  const celula=(r,j)=>{
    const extra=valorParte(r,j),parte=extra?`<small>${extra}</small>`:'';
    return `<b class="${r&&r[j]<0?'fi-perda':''}">${fmt(r,j)}${parte}</b>`;
  };
  const chave=nomes.map((n,j)=>`<div><span>${cores[j]?`<i style="background:var(--${cores[j]})"></i>`:''}${n}</span>${celula(mes,j)}${celula(acum,j)}</div>`).join('');
  return `<section class="fx-panel fi-panel fi-mensal" data-fi-chart="${id}" aria-label="${titulo}">
    <div><div class="fi-topo"><h2>${titulo}</h2>${opcoes}</div><div class="fi-nota">${nota}</div></div>
    <div class="fi-canvas fi-tipo-${tipo}">
      <div class="fi-linhas" aria-hidden="true">${vals.length?grades:`<span class="fi-sem">${vazio}</span>`}</div>
      <div class="fi-selecao">${colunas}</div><div class="fi-linhas" aria-hidden="true">${linhasSvg}</div>
    </div>
    <div class="fi-chave" aria-live="polite" aria-atomic="true"><div><span>${percentualGrafico?(linhas?'Sobre a receita':'Participação'):'Valores em R$'}</span><b>${monthLabel(E.period)}</b><b>Acum. ${ano}</b></div>${chave}</div>
  </section>`;
}
function graficoComissoes(ano,ativos,mapa){
  const modo=E.mix;
  const vendas=root.RadarContas.vista(ativos,ano+'-12-31');
  // A baixa pertence ao mês de recebimento, mesmo que a venda seja de outro ano.
  const baixas=vendas.map(()=>[0,0]);
  if(modo==='r')for(const sc of mapa.values()){
    const av=sc.list.length===1&&!(sc.restante>.005);
    for(const p of sc.list){
      const d=iso(p.dataPago);
      if(!p.pago||!d.startsWith(ano+'-')||d>M.today)continue;
      const par=baixas[Number(d.slice(5,7))-1];if(par)par[av?0:1]+=num(p.comissao);
    }
  }
  const base=vendas.map((x,i)=>modo==='r'?baixas[i]:modo==='v'?[x.vVista,x.v-x.vVista]:[x.vista,x.n-x.vista]);
  const dividir=([a,b])=>a+b>0?[100*a/(a+b),100*b/(a+b),a+b,a,b]:null;
  const opcoes='<div class="fi-switch" role="group" aria-label="Base da comissão">'+
    [['n','Contratos'],['v','Contratada'],['r','Recebido']].map(([k,n])=>markup(`data-fi-mix="${k}" aria-pressed="${modo===k}"`,n,'fi-toggle')).join('')+'</div>';
  const nota=modo==='r'?'Comissão bruta recebida por data da baixa. Só entram recebimentos com data.':
    (modo==='n'?'Contratos ativos':'Comissão bruta contratada')+' por mês da venda. À vista indica um único repasse que cobre a comissão.';
  return graficoMensal({ano,id:'comissoes',titulo:'Comissão à vista ou parcelada',nota,opcoes,
    nomes:['À vista','Parcelada',modo==='n'?'Contratos':'Total bruto'],cores:['verde','ouro'],tipo:'pilha',
    serie:base.map(dividir),acum:dividir([total(base,x=>x[0]),total(base,x=>x[1])]),
    formatar:(r,j)=>j===2?(modo==='n'?String(r[j]):br(r[j])):percentual(r[j],100)+(modo==='n'?' ('+r[j+3]+')':''),
    vazio:modo==='r'?'Sem recebimentos com data':'Sem comissões no período'});
}
function graficosFinanceiros(ano,ativos,mapa,lancs,extrato,filtrado,folga){
  const mix=graficoComissoes(ano,ativos,mapa);
  const permissao=document.querySelector('#nav [data-v="caixa"]');
  const topo=`<div class="fi-title fi-asof"><div><h2>Financeiro mês a mês · ${ano}</h2>
    <span class="fx-muted">Toque em um mês para comparar com o acumulado do ano.${permissao?' '+esc(folga):''}</span></div>
    ${permissao&&filtrado?markup('data-fi-geral','Ver toda a empresa','fx-btn'):''}</div>`;
  if(!lancs.length)return topo+`<div class="fi-grid fi-financeiro">${mix}</div>`;
  // O extrato soma todos os movimentos. Para lucro e margem, conservar as regras do Caixa.
  const fluxos=M.evolucao.map(()=>[0,0]);
  for(const x of lancs){
    const par=fluxos[Number(x.data.slice(5,7))-1];
    if(par)par[x.sinal<0?1:0]+=Math.round(Math.abs(x.sinal)*100);
  }
  const liquido=([a,b])=>[a/100,b/100,(a-b)/100];
  const tem=fluxos.map(([a,b])=>a+b>0);
  const fluxo=graficoMensal({ano,id:'extrato',titulo:'Extrato · entradas e saídas',
    nota:'Toda a movimentação, inclusive aplicações e retiradas. A diferença mostra a variação no período.',
    nomes:['Entradas','Saídas','Diferença'],cores:['verde','rosa'],serie:fluxos.map((par,i)=>tem[i]?liquido(par):null),
    acum:liquido([total(fluxos,x=>x[0]),total(fluxos,x=>x[1])]),vazio:'Sem movimentação no extrato'});
  let resultado='';
  if(extrato){
    const {receita,lb,gastos,ll,tot}=extrato;
    const lucros=receita.map((v,i)=>tem[i]?[v,lb[i],gastos[i],ll[i],v-lb[i]]:null);
    const anoTodo=[tot.receita,tot.lb,tot.gastos,tot.ll,tot.corr];
    const margens=r=>r&&r[0]>0?[100*r[1]/r[0],100*r[3]/r[0]]:null;
    resultado=graficoMensal({ano,id:'lucro',titulo:'Lucro bruto e líquido',
      nota:'O lucro bruto já desconta os repasses a corretores e parceiros. O líquido desconta também os gastos, antes das retiradas dos sócios.',
      nomes:['Receita bruta','Lucro bruto','Gastos','Lucro líquido','Repasses'],cores:['nevoa','azul','ouro','verde'],
      serie:lucros,acum:anoTodo,vazio:'Sem movimentação no extrato'})+
      graficoMensal({ano,id:'margens',titulo:'Margem bruta e líquida',tipo:'linhas',
        nota:'Lucro dividido pela receita bruta do período. Meses sem receita ficam sem percentual.',
        nomes:['Margem bruta','Margem líquida'],cores:['azul','verde'],
        serie:lucros.map(margens),acum:margens(anoTodo),vazio:'Sem receita para calcular as margens'});
  }
  return topo+`<div class="fi-grid fi-financeiro">${fluxo}${mix}${resultado}</div>`;
}

function indicadores(){
  const c=root.RadarContas,ano=Number(E.period.slice(0,4)),filtrado=!!(E.builder||E.broker);
  const mapa=new Map(data.records.filter(x=>match(x.s,E)).map(x=>[x.s,x.sc]));
  const t=root.RadarTelas,mirror={hoje:()=>M.today,vendas:()=>[...mapa.keys()],motor:{...t.motor,schedule:s=>mapa.get(s)}};
  const caixaVisivel=!!(!filtrado&&document.querySelector('#nav [data-v="caixa"]')),cx=caixaVisivel?c.caixa():{};
  const caixa=caixaVisivel&&cx.M&&!cx.erro&&!cx.sem?cx.M:null;
  const corte=caixa?.ultimoDia>M.today?M.today:caixa?.ultimoDia;
  const lancs=caixa?caixa.lancs.filter(x=>x.data<=(corte||M.today)):[];
  const extrato=caixa&&corte?c.extrato({...caixa,lancs,ultimoDia:corte},ano):null;
  const ativos={...mirror,vendas:()=>mirror.vendas().filter(s=>iso(s.dataVenda||s.dataEntrada)<=M.today)};
  const y=c.porAno(ativos,ano,extrato?.ate),a=y.tot;
  const recompor=(items)=>total(items,x=>x.com);
  const aberto={v:M.summary.aberto.com,emp:M.summary.aberto.emp,atr:M.summary.atrasoGeral.com,atrN:total(M.lists.atrasoGeral,x=>x.ps.length)};
  for(const r of M.limits)aberto['d'+r.days]=recompor(r.rows);
  const doMes=k=>data.sum(M.soldYear.filter(l=>String(l.data).startsWith(k))).vgv;
  const grupos=c.indicadores(y,extrato,aberto,M.today,{ano:data.sum(M.soldYear),mes:M.evolucao.map(m=>doMes(m.k))});
  const mes=M.evolucao.find(z=>z.k===E.period),V=data.sum(M.soldYear);
  const vendidoDe=campo=>{const g=new Map();for(const l of M.soldYear){const k=key(label(l[campo])),x=g.get(k)||{n:0,vgv:0};x.n++;x.vgv+=l.valor;g.set(k,x);}return lista=>lista.map(x=>{const v=g.get(key(x.nome));return v?{...x,n:v.n,vgv:v.vgv}:x;});};
  const item=(nome,valor,sub)=>`<div class="fi-kpi"><span>${nome}</span><strong>${valor}</strong><small>${sub}</small></div>`;

  const cab=item('VGV vendido · '+ano,br(V.vgv),count(V.n,'venda','vendas')+(V.n>V.partes.valendo.n?' · valendo '+br(V.partes.valendo.vgv):''))+item('Comissão bruta',br(a.com),a.vgv?percentual(a.com,a.vgv)+' do que está valendo':'Sem VGV no ano')+
    item('Parte da Fortal',br(a.emp),'Após divisão com a equipe')+item('Ticket médio',a.n?br(a.vgv/a.n):'—',count(a.dn,'distrato','distratos')+' no ano');
  const pos=(k,n,v,d,t)=>`<section class="fx-tile fx-${t}">${markup(`data-fx-detalhe="${k}"`,`<span class="fx-tag">${n} ${arrow}</span><strong>${v}</strong><small>${d}</small>`,'fx-card')}</section>`;
  const paineis=grupos.filter(([nome])=>nome!=='Recebimento').map(([nome,items])=>{
    const tt=nome==='Caixa'?'Saldo no extrato':nome==='Resultado'?'Resultado operacional':nome;
    return `<section class="fx-panel fi-panel fi-facts"><h3>${esc(tt)}</h3>${items.map(o=>`<details data-indicador="${esc(o.n)}"><summary><span>${esc(o.n)}</span><b>${esc(o.v)}</b></summary><p>${esc(o.c)}${o.x?' · '+esc(o.x):''}</p></details>`).join('')}</section>`;
  }).join('');
  const anoLancs=lancs.filter(x=>x.data.startsWith(ano+'-'));
  const folga=caixaVisivel?extrato?'Extrato de '+date(extrato.de)+' a '+date(extrato.ate)+(extrato.parcial?' · último mês parcial.':'.'):anoLancs.length?'Extrato sem fechamento. Lucros e margens aguardam o fechamento do Caixa.':cx.pedindo?'Consultando o resumo do Caixa…':cx.erro?'Não foi possível consultar o Caixa.':'Sem extrato da empresa neste ano.':filtrado?'Retire os filtros de corretor e construtora para consultar os resultados gerais da empresa.':'';
  const liquidado=Math.max(0,a.rec),falta=Math.max(0,a.com-a.rec);
  const compare=root.RadarComparativo?.view({M,data,match:s=>match(s,E),
    pctCorretor:s=>t.motor.pctCorretor?.(s)??(t.motor.isCeo?.(s.corretor)?0:50),
    access:caixaVisivel,filtered:filtrado,cx:caixa,nucleo:root.RadarCaixaNucleo},E)||'';
  return `${compare}<div class="fi-strip fx-strip">${cab}</div>${graficosFinanceiros(ano,ativos,mapa,anoLancs,extrato,filtrado,folga)}${grafico()}
    <section class="fx-panel fi-panel fi-recap"><h2>${nomePeriodo(E.period)}</h2>
    <div class="fi-details">${[
      ['vendas','Vendas',mes.n.vgv],['gerada','Comissão gerada',br(mes.comissao)],['pagas','Entradas dos clientes',contracts(mes.n.pagas)],['recebido','Baixas por venda',mes.n.recebido?br(mes.recebido):'—'],['planejado','Repasse previsto',br(mes.previsto)]
    ].map(([k,n,v])=>markup(`data-fx-detalhe="${k}"`,`<span>${n}</span><b>${v} ${arrow}</b>`,'fi-detail')).join('')}</div></section>
    <div class="fi-grid">
      <section class="fx-panel fi-panel"><h2>Divisão das comissões</h2><span class="fx-muted">Vendas ativas de ${ano} · ${br(a.com)} em comissão</span>
      ${composicao('Fortal',a.emp,a.com,'fi-green')+composicao('Corretores',a.com-a.emp,a.com,'fi-blue')}</section>
      <section class="fx-panel fi-panel"><h2>Quanto já entrou</h2><span class="fx-muted">Comissão bruta das vendas de ${ano}, apurada até ${date(M.today)}</span>
      ${composicao('Recebido',liquidado,a.com,'fi-green')+composicao('Saldo das vendas do ano',falta,a.com,'fi-gold')}</section>
    </div>
    <div class="fi-title fi-asof"><div><h2>Carteira em aberto</h2><span class="fx-muted">Parte da Fortal · saldo geral, previsão de 30 dias e repasses do mês · ${date(M.today)}</span></div>${button('falta','Cobranças de todos os meses '+arrow,'fx-link')}</div>
    <div class="fx-cards">
    ${pos('aberto','Saldo total',br(M.summary.aberto.emp),contracts(M.summary.aberto.n),'blue')}
    ${pos('previsao','Próximos 30 dias',br(somaPrevisao(M.limits[0])),'Inclui valores condicionais','amber')}
    ${cardReceber(true)}
    </div>
    ${root.RadarComparativo?.renderCarry(M,E)||''}${painelRateio()}
    <div class="fi-grid">${rankingAnual(vendidoDe('corretor')(y.cor),'Corretores · '+ano,'broker')}${rankingAnual(vendidoDe('construtora')(y.proj),'Construtoras · '+ano,'builder')}</div>
    <div class="fi-title fi-asof"><div><h2>Indicadores de ${ano}</h2><span class="fx-muted">Selecione um indicador para conferir o cálculo. ${esc(folga)}</span></div></div>
    <div class="fi-grid fi-fact-grid">${paineis||'<div class="fx-panel fi-panel">Sem indicadores anuais para esta seleção.</div>'}</div>`;
}

function metric(k,t,v,n){
  return chip(k,`<span>${t} ${arrow}</span><strong>${moneyText(v)}</strong><small>${n}</small>`,'fx-metric');
}
const parts={valendo:'Valendo',caiu:'Caíram',falta:'Falta lançar'};
function soldTile(month){
  const S=M.sold,P=S.partes,note=count(S.n,'venda','vendas')+(S.n&&S.crm.n===S.n?', igual ao CRM':'');
  const cell=k=>P[k].n?markup(`data-ex-part="${k}" aria-pressed="${E.filter==='vendas'&&E.part===k}"`,`<span>${parts[k]}</span><b>${br(P[k].vgv)}</b><small>${count(P[k].n,'venda','vendas')}</small>`,'fx-part'):'';
  return `<div class="fx-sold">${metric('vendas','VGV vendido · '+month,S.vgv,note)}${P.caiu.n||P.falta.n?`<div class="fx-parts">${Object.keys(parts).map(cell).join('')}</div>`:''}</div>`;
}
function cardReceber(indicadores=false){
  const {pendente,atraso,confirmado}=M.summary;
  const linha=(titulo,valor,tom)=>`<span class="fx-due-line fx-${tom}">${titulo}<b>${br(valor)}</b></span>`;
  const dias=atraso.lines?'Maior atraso · '+count(M.lists.atraso[0].dias,'dia','dias'):'Sem atrasos no mês';
  const proximo=M.lists.confirmado[0];
  const prox=proximo?(proximo.ps[0].diaAConfirmar?'Dia a confirmar':'Próximo em '+date(proximo.ref)):'';
  const corpo=`<span class="fx-tag">A receber · ${monthLabel(M.period)} ${arrow}</span>
    <span class="fx-due-main"><strong>${moneyText(pendente.emp)}</strong><small>${qtdRepasses(M.lists.pendente)} · parte da Fortal</small><small>Bruta ${br(pendente.com)}</small></span>
    <span class="fx-due-values">${linha('Em atraso',atraso.emp,atraso.lines?'red':'blue')}${linha('No prazo',confirmado.emp,'blue')}</span>
    <span class="fx-under"><span>${dias}</span><span>${prox}</span></span>`;
  return `<section class="fx-tile fx-blue fx-due">${indicadores?markup('data-fx-detalhe="pendente"',corpo,'fx-card'):chip('pendente',corpo,'fx-card')}</section>`;
}
function faixaRecebido(){
  const c=M.summary,month=monthLabel(E.period);
  const caixa=caixaRecebido();
  const receb=caixa?.meses.has(E.period)?
    markup('data-fx-entrada-caixa',`<span>Recebido · ${month} ${arrow}</span><strong>${moneyText(caixa.dados.lb[+E.period.slice(5)-1])}</strong><small>Caixa após repasses</small>`,'fx-metric'):
    chip('recebido',`<span>Baixas por venda · ${month} ${arrow}</span><strong>${c.recebido.lines?moneyText(c.recebido.emp):'—'}</strong><small>${c.recebido.lines?'Parte da Fortal · com data':'Sem baixa com data'}</small>`,'fx-metric');
  const m=soldTile(month)+
    receb+
    metric('aberto','Em aberto · geral',c.aberto.emp,'Parte da Fortal · '+contracts(c.aberto.n));
  return `<div class="fx-strip fx-vendido">${m}</div>`;
}
function kpis(){
  const c=M.summary,month=monthLabel(E.period);
  const card=(k,color,title,v,d)=>chip(k,`<span class="fx-tag">${title}${arrow}</span><strong>${v}</strong><small>${d}</small>`,'fx-card fx-'+color);
  const unpaid=card('clientes','red','Clientes em atraso · geral',contracts(c.clientes.n),br(c.clientes.emp)+' em comissão Fortal');
  const paid=card('pagas','green','Entradas pagas · '+month,contracts(c.pagas.n),count(M.paidWaiting,'aguarda a construtora','aguardam a construtora'));
  const missing=M.lists.pagas.filter(x=>x.value==null).length;
  const entryTotal=missing&&missing===c.pagas.lines?'Valor a conferir':(missing?'Parcial · ':'')+moneyText(c.pagas.value)+(missing?'':' de entrada');
  return `${faixaRecebido()}
  <div class="fx-cards">
    <section class="fx-tile fx-red">${unpaid}<div class="fx-split">${chip('entrada',count(c.entrada.n,'entrada','entradas'))}${chip('parcela',count(c.parcela.lines?total(M.lists.parcela,x=>x.ps.length):0,'parcela','parcelas'))}</div></section>
    <section class="fx-tile fx-green">${paid}<div class="fx-under">${entryTotal}</div></section>
    ${cardReceber()}
  </div>`;
}
// A divisão usa apenas os repasses confirmados do fechamento selecionado.
const titulosRateio={
  bruta:'Comissão bruta',fortal:'Parte da Fortal',
  corretores:'A repassar aos corretores',adiantamentos:'Adiantamentos a recuperar'
};
const porCorretor=k=>k==='corretores'||k==='adiantamentos';
function grupoAberto(){
  return M.rateio[E.rateio]?.grupos.find(g=>g.nome===E.pessoa);
}
function linhasRateio(linhas,k){
  return linhas.map(({s,p,valor,atraso,bruta,fortal,corretores,adiantamentos},i)=>{
    const projeto=[s.construtora,s.empreendimento&&key(s.empreendimento)!==key(s.construtora)?s.empreendimento:'',
      s.unidade?'Un. '+s.unidade:''].filter(Boolean).join(' · ');
    const prazo=p.diaAConfirmar?monthLabel(p.dataRecebimento.slice(0,7))+' · dia a confirmar':date(p.dataRecebimento);
    const titulo=p.programado&&!p.boleto?'Repasse '+(p.idx+1):p.tipo;
    const detalhe=k==='bruta'?'Fortal '+br(fortal):'Bruta '+br(bruta);
    const parte=adiantamentos?'Já adiantado '+br(adiantamentos):corretores?'A repassar '+br(corretores):'Integral da Fortal';
    const pago=adiantamentos&&p.dataRepasse?'Pago em '+date(p.dataRepasse):'';
    return markup(`data-fx-parcela="${i}"`,`<span class="fx-person"><b>${esc(label(s.cliente))}</b>
      <small>${esc(projeto||'Sem unidade')}</small><small>${esc([s.corretor,titulo].filter(Boolean).join(' · '))}</small></span>
      <span class="fx-sit">${dot(atraso?'red':'blue',atraso?'Em atraso':'No prazo')}<small>${esc(prazo)}</small></span>
      <span class="fx-amount"><b>${br(valor)}</b><small>${detalhe}</small>${!porCorretor(k)?'<small>'+parte+'</small>':pago?'<small>'+pago+'</small>':''}</span>${arrow}`,'fx-row');
  }).join('');
}
function detalhesRateio(k){
  const parte=M.rateio[k],{grupos,linhas}=parte;
  if(!linhas.length)return '<p class="fx-empty" role="status">Nenhum valor nesta categoria para o mês e os filtros selecionados.</p>';
  const nota=({
    bruta:'Total que as construtoras ainda devem repassar.',
    fortal:'Parte da empresa antes de impostos e despesas.',
    corretores:'Valores que ainda faltam repassar. Selecione um corretor para ver as parcelas.',
    adiantamentos:'A Fortal já pagou esses valores aos corretores. Selecione um nome para conferir.'
  })[k];
  const topo=`<div class="fr-info"><div><h3>${titulosRateio[k]} · ${monthLabel(M.period)}</h3><span class="fx-muted">${nota}</span></div>
    <span class="fr-prazos">Prazo da construtora <span>Em atraso <b>${br(parte.atraso)}</b></span><span>No prazo <b>${br(parte.prazo)}</b></span></span></div>`;
  if(!porCorretor(k))return topo+linhasRateio(linhas,k);
  const valor=(v,rot)=>`<span><small>${rot}</small>${v?br(v):'—'}</span>`;
  return topo+`<div class="fr-pessoa fr-colunas" aria-hidden="true"><span>Corretor</span><span>Em atraso</span><span>No prazo</span><span>Total</span></div>`+
    grupos.map((g,i)=>{
      const aberta=E.pessoa===g.nome;
      const corpo=`<span class="fr-nome"><span class="fx-avatar" aria-hidden="true">${esc(initials(g.nome))}</span><span><b>${esc(g.nome)}</b><small>${qtdRepasses(g.linhas)}</small></span></span>
        ${valor(g.atraso,'Em atraso')}${valor(g.prazo,'No prazo')}<b>${br(g.valor)}</b>${arrow}`;
      return markup(`data-fx-pessoa="${i}" aria-expanded="${aberta}" aria-controls="fxParcelas${i}"`,corpo,'fr-pessoa')+
        `<div id="fxParcelas${i}" class="fr-parcelas"${aberta?'':' hidden'}>${aberta?linhasRateio(g.linhas,k):''}</div>`;
    }).join('');
}
function conteudoRateio(){
  const botoes=Object.entries(titulosRateio).map(([k,nome])=>{
    const {valor,linhas,grupos}=M.rateio[k],aberto=E.rateio===k;
    const n=porCorretor(k)?count(grupos.length,'corretor','corretores')+' · ':'';
    return markup(`data-fx-rateio="${k}" aria-expanded="${aberto}" aria-controls="fxRateioDetalhe"`,
      `<span>${nome}${arrow}</span><strong>${br(valor)}</strong><small>${n}${qtdRepasses(linhas)}</small>`,'fr-parte');
  }).join('');
  return `<div class="fr-top"><h2>Comissões a receber · ${monthLabel(M.period)}</h2>
    <span class="fx-muted">Somente repasses confirmados</span></div>
    <div class="fr-cartoes">${botoes}</div>
    <div id="fxRateioDetalhe"${E.rateio?'':' hidden'}>${E.rateio?detalhesRateio(E.rateio)+markup('data-fx-recolher','Fechar detalhes','fx-link fr-fechar'):''}</div>`;
}
function painelRateio(){
  if(!grupoAberto())E.pessoa=null;
  return `<section class="fx-panel" id="fxRateio" aria-label="Divisão dos repasses do mês">${conteudoRateio()}</section>`;
}
function acionarRateio(d){
  const el=$('fxRateio');
  if(!el)return;
  let foco;
  if('fxParcela' in d){
    const grupo=porCorretor(E.rateio)?grupoAberto():M.rateio[E.rateio];
    const x=grupo?.linhas[+d.fxParcela];
    if(x)root.RadarCronograma.detalhe(x.s.id,x.p.idx,`#fxRateio [data-fx-parcela="${+d.fxParcela}"]`);
    return;
  }
  if('fxPessoa' in d){
    const g=M.rateio[E.rateio]?.grupos[+d.fxPessoa];
    if(!g||!porCorretor(E.rateio))return;
    E.pessoa=E.pessoa===g.nome?null:g.nome;
    foco=`[data-fx-pessoa="${+d.fxPessoa}"]`;
  }else{
    const k=d.fxRateio||E.rateio;
    if(!Object.hasOwn(titulosRateio,k))return;
    E.rateio=E.rateio===k?'':k;
    E.pessoa=null;
    foco=`[data-fx-rateio="${k}"]`;
  }
  el.innerHTML=conteudoRateio();
  const alvo=el.querySelector(foco);
  alvo?.focus({preventScroll:true});
  jump('fxPessoa' in d?alvo:el);
}
function carteira(){
  const s=M.summary;
  const mensal=E.escopo==='mes',pend=mensal?'aConfirmar':'aConfirmarGeral',rec=mensal?'recebido':'historico';
  const resumo=(k,nome,cor)=>markup(`data-fx-saldo="${k}" aria-pressed="${E.filter===k}"`,
    `<span>${nome} ${arrow}</span>${k==='recebido'&&!s[k].lines?'<strong>—</strong><small>Sem baixa com data</small>':`<strong>${br(s[k].emp)}</strong><small>Bruta ${br(s[k].com)}</small>`}`,'fi-balance '+cor);
  const escopo=(k,nome)=>markup(`data-fx-escopo="${k}" aria-pressed="${E.escopo===k}"`,nome,'fi-toggle');
  const pendencias=markup(`data-fx-saldo="${pend}" aria-controls="fxQueueRows" aria-pressed="${E.filter===pend}"`,
    `<span>A confirmar ${arrow}</span><strong>${br(s[pend].emp)}</strong><small>${qtdComissoes(s[pend].lines)}</small>`,'fi-balance fi-gold fx-amber');
  const aviso='Quando o pagamento do cliente é confirmado, a comissão passa de “A confirmar” para “A receber”.';
  const saldo=!mensal&&s.residual.lines?chip('residual','Revisar saldo sem parcelas · '+br(s.residual.value)+' brutos','fx-link'):'';
  return `<section class="fi-wallet" aria-label="Comissões">
    <div class="fi-title"><h3>Comissões · parte da Fortal</h3><div class="fi-switch" role="group" aria-label="Período das comissões">
    ${escopo('tudo','Todo o período')+escopo('mes',monthLabel(E.period))}</div></div>
    <div class="fi-balances">${pendencias+resumo(rec,mensal?'Baixas por venda':'Já recebido','fi-green')}</div>
    <small>${aviso}</small>${saldo}
    ${!mensal&&s.baixasSemData.lines&&['historico','baixasSemData'].includes(E.filter)?chip('baixasSemData',count(s.baixasSemData.lines,'baixa sem data','baixas sem data')+' · conferir','fx-link'):''}</section>`;
}
function queueHeader(){
  const s=M.summary;
  const porRepasse=repassesMes.has(E.filter)||aConfirmar(E.filter)||['semdata','atrasoGeral'].includes(E.filter);
  const quick=porRepasse?[['pendente','A receber'],[E.filter==='aConfirmarGeral'?'aConfirmarGeral':'aConfirmar','A confirmar'],['atraso','Em atraso'],['confirmado','No prazo'],['atrasoGeral','Atrasos gerais de repasse'],['semdata','Sem data']]:
    [['prioridades','Prioridades'],['semdata','Sem data'],['pendente','A receber'],...(s.programado.lines?[['programado','Programados']]:[]),['cliente','A vencer']];
  const more=choices.map(k=>opt(k,names[k],E.filter)).join('');
  const ageFilter=['prioridades','atrasoGeral','atrasosGerais','atraso','clientes','entrada','parcela'].includes(E.filter);
  return carteira()+`<div class="fx-headrow" id="fxListTitle" tabindex="-1"><div><h2>${esc(names[E.filter])}${listasMes.has(E.filter)?' · '+monthLabel(E.period):E.filter==='previsao'?' · '+forecastLabel():''}</h2>
    <span class="fx-muted" role="status" id="fxResultCount"></span></div>${button('fila',aConfirmar(E.filter)?'Ver detalhes ›':'Cobranças ›','fx-link')}</div>
    <div class="fx-tabs">${E.filter==='vendas'?partTabs():quick.map(([k,t])=>chip(k,t+` <b>${aConfirmar(k)?s[k].lines:repassesMes.has(k)?numeroRepasses(M.lists[k]):s[k].n}</b>`)).join('')}</div>
    <div class="fx-tools"><input id="fxSearch" type="search" value="${esc(E.q)}" placeholder="Buscar na lista" aria-label="Buscar na lista">
    <select id="fxKind" aria-label="Escolher lista">${more}</select>
    ${ageFilter?`<select class="fx-small" id="fxAge" aria-label="Dias de atraso">${opt('','Atraso',E.age)}${M.ages.map(a=>opt(a.key,a.name,E.age)).join('')}</select>`:''}
    <select class="fx-small" id="fxOrder" aria-label="Ordenar a fila">${[['','Ordem'],['valor','Maior valor'],['cedo','Mais antigo'],['nome','Nome']].map(([k,t])=>opt(k,t,E.sort)).join('')}</select></div>`;
}
function partTabs(){
  const P=M.sold.partes,tab=(k,t,n)=>markup(`data-ex-part="${k}" aria-pressed="${E.part===k}"`,t+` <b>${n}</b>`,'fx-chip');
  return tab('','Todas',M.sold.n)+Object.keys(parts).filter(k=>P[k].n).map(k=>tab(k,parts[k],P[k].n)).join('');
}
function queueRows(){
  const age=M.ages.find(a=>a.key===E.age),q=key(E.q);
  const src=E.filter==='previsao'?forecastRows():M.lists[E.filter];
  const xs=src.filter(x=>(E.filter!=='vendas'||!E.part||x.part===E.part)&&(!age||delayed.has(x.kind)&&x.dias>=age.a&&x.dias<=age.b)&&(!q||
    key([x.s.cliente,x.s.corretor,x.s.construtora,x.s.empreendimento,x.s.unidade].join(' ')).includes(q)));
  if(E.sort==='valor')xs.sort((a,b)=>num(b.value??b.emp)-num(a.value??a.emp));
  if(E.sort==='nome')xs.sort((a,b)=>byName(label(a.s.cliente),label(b.s.cliente)));
  if(E.sort==='cedo')xs.sort(soonest);
  visible=xs.slice(0,repassesMes.has(E.filter)?Math.max(12,E.limit):E.limit);
  const special=['vendas','gerada','pagas','residual'].includes(E.filter);
  const totalLabel=special?{gerada:'Comissão bruta',vendas:'VGV',pagas:'Entradas informadas',residual:'Saldo bruto'}[E.filter]:'Parte Fortal';
  const amount=total(xs,special?x=>x.value:emp);
  const amountLabel=E.filter==='pagas'&&xs.length&&xs.every(x=>x.value==null)?'Valores a conferir':totalLabel+' '+br(amount);
  const sub=$('fxResultCount');
  if(sub)sub.textContent=(E.filter==='vendas'?count(xs.length,'venda','vendas'):aConfirmar(E.filter)?qtdComissoes(xs.length):repassesMes.has(E.filter)?qtdRepasses(xs)+' · '+contractCount(xs)+' · Bruta '+br(total(xs,gross)):contractCount(xs))+' · '+amountLabel+(E.filter==='previsao'&&E.projectionType!=='all'?(E.projectionType==='sure'?' · cliente pagou':E.projectionType==='programado'?' · programado pela construtora':' · condicional'):'');
  const more=xs.length>visible.length?markup('data-ex-more','Mostrar mais ('+(xs.length-visible.length)+')','fx-link'):'';
  const semRegistro=listasMes.has(E.filter)?'Sem registros em '+nomePeriodo(E.period).toLowerCase()+' para esta seleção.':'Nenhum registro nesta seleção.';
  const none=`<div class="fx-empty">${q||age?'Nenhum resultado para estes filtros.':semRegistro} ${q||age?button('resetSearch','Limpar busca','fx-link'):''}</div>`;
  return visible.length?`<div class="fx-row fx-colheads" aria-hidden="true"><span>Cliente e unidade</span><span>Situação</span><span>${totalLabel}</span><span></span></div>${visible.map(line).join('')}${more?`<div class="fx-more">${more}</div>`:''}`:none;
}
function line(x,i){
  const k=x.kind,p=x.p||x.ps?.[0],s=x.s;
  let text='',color=tones[k],note=date(x.ref),v=x.value===null?'Sem valor':br(x.value??x.emp),detail='';
  if(k==='atraso'){text='Em atraso';note=date(x.ref)+' · '+count(x.dias,'dia','dias')+' de atraso';detail='Bruta '+br(x.com);}
  if(k==='entrada'||k==='parcela'||k==='cliente'){
    text=k==='entrada'?'Entrada vencida':k==='parcela'?'Parcela vencida':x.tipo==='entrada'?'Entrada a vencer':'Parcela a vencer';
    note=dm(x.ref)+(k==='cliente'?(x.ref===M.today?' · hoje':''):' · '+count(x.dias,'dia','dias')+' de atraso');
    const amount=clientDue(x);detail=amount!=null?'Cliente '+br(amount):'Valor a conferir';
  }
  if(k==='semdata'){text=x.grupo==='financ'?'Financiamento':'Pedir cronograma';note=x.pagou?'Cliente pagou em '+dm(x.pagou):'Data a definir';detail='Bruta '+br(x.com);}
  if(k==='confirmado'){text='No prazo';note=x.ref===M.today?'Repasse hoje':'Até '+date(x.ref);detail='Bruta '+br(x.com);}
  if(k==='gerada'){text='Comissão gerada';detail='VGV '+br(s.valorImovel);}
  if(k==='vendas'){
    const state={ativa:['Valendo','blue'],distrato:['Distrato','red'],recusada:['Recusada','red'],excluida:['Apagada do Radar','red']}[x.why]||['Falta lançar','amber'];
    const got=total(x.sc.list,p=>p.pago?p.comissao:0);
    [text,color]=state;note='Venda em '+dm(x.ref);
    detail=x.part==='valendo'?(Math.abs(num(s.valorImovel)-x.value)>.005?'No Radar '+br(s.valorImovel):'Comissão '+br(x.sc.total)):
      x.why==='distrato'?(got>.005?'Recebido '+br(got):'Sem comissão'):x.why==='recusada'?'Não entrou no Radar':x.why==='lancar'?'Na fila do CRM':x.why==='fora'?'Saiu da fila do CRM':'';
  }
  if(k==='pagas'){text=x.state;color=x.state.includes('atrasado')||x.state.includes('vencida')?'red':x.state.includes('sem data')?'amber':x.state.includes('recebida')?'green':'blue';note='Entrada em '+dm(x.ref);detail='Em aberto '+br(x.emp);}
  if(k==='recebido'){text='Recebido';if(!x.ref)note='Baixa sem data';detail='Bruta '+br(x.com);}
  if(k==='residual'){text='Rever parcelas';note='Sem cronograma';detail='Valor bruto';}
  if(k==='aberto'){
    const late=x.ref&&x.ref<M.today;
    color=late?'red':!x.ref?'amber':x.sure?'blue':'amber';
    text=late?(x.sure?'Repasse atrasado':'A conferir'):!x.ref?'Sem data':x.sure?'No prazo':'Condicional';
    detail=String(p.tipo||'Comissão');
    if(p.status==='aguardando'){text='Aguarda entrada';color='amber';}
    if(p.status==='cliente'){text='Parcela a conferir';color='red';note='Venceu em '+date(p.dataCliente);}
    if(x.fase==='programado'){
      color=late?'amber':'blue';text=late?'Conferir repasse':'Programado';
      note='Previsto · '+date(x.ref);detail='Repasse '+(p.idx+1)+' · sem confirmação';
    }
  }
  if(k==='aberto'&&aConfirmar(E.filter)){
    color='amber';
    text=({entrada:'Entrada a confirmar',programado:'Repasse programado',revisar:'A conferir'})[x.etapa]||'Parcela a confirmar';
    note=x.ref?'Previsão · '+(p.diaAConfirmar?monthLabel(x.ref.slice(0,7)):date(x.ref)):'Sem previsão';
    detail='Bruta '+br(x.com);
  }
  if(k==='confirmado'||k==='atraso'||k==='aberto'&&x.sure){
    if(p?.diaAConfirmar&&x.ref)note=monthLabel(x.ref.slice(0,7))+' · dia a confirmar';
    const mes=x.fechamento||data.mesRepasse?.(s,p);
    if(mes&&x.ref&&mes!==x.ref.slice(0,7))note+=' · fechamento '+monthLabel(mes);
  }
  const project=[s.construtora,s.empreendimento&&key(s.empreendimento)!==key(s.construtora)?s.empreendimento:'',s.unidade?'Un. '+s.unidade:''].filter(Boolean).join(' · ');
  return markup(`data-ex-case="${i}"`,`<span class="fx-person"><b>${esc(label(s.cliente))}</b><small>${esc(project||'Sem unidade')}</small><small>${esc(label(s.corretor))}</small></span>
    <span class="fx-sit">${dot(color,text)}<small>${esc(note)}</small></span><span class="fx-amount"><b>${esc(v)}</b><small>${esc(detail)}</small></span>${arrow}`,'fx-row');
}
const initials=name=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function rankingHead(){
  const agent=E.ranking==='brokers';
  const sorts=agent?[['vgv','VGV do mês'],['late','Atrasos · geral'],['paid','Baixas do mês'],['open','Em aberto · geral']]:
    [['lateBuilders','Repasse atrasado · geral'],['lateClients','Clientes em atraso'],['open','Em aberto · geral'],['vgv','VGV do mês'],['paid','Baixas do mês']];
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
    const desc=agent?count(x.sales,'venda','vendas')+(x.fell?' · '+count(x.fell,'caiu','caíram'):''):
      count(x.lateClients,'contrato com cliente em atraso','contratos com cliente em atraso')+' · '+compact(x.open)+' em aberto';
    const hint=agent?count(x.late,'contrato em atraso','contratos em atraso'):'Repasse atrasado '+br(x.lateBuilders);
    return markup(`data-ex-actor="${i}" aria-pressed="${picked===x.name}"`,
      `<span class="fx-avatar" aria-hidden="true">${esc(initials(x.name))}</span><span class="fx-rankname"><b>${esc(x.name)}</b><small>${desc}</small><small>${hint}</small></span>
      <span class="fx-rankvalue"><b>${amount}</b><span class="fx-progress"><i style="width:${Math.max(0,x[field])/max*100}%"></i></span></span>${arrow}`,'fx-rank');
  }).join('');
  return (rows||'<div class="fx-empty">Nenhum resultado nesta seleção.</div>')+`<div class="fx-rank-foot">${all.length>6?markup('data-ex-all',E.rankAll?'Mostrar menos':'Ver todos ('+all.length+')','fx-link'):''}
    ${agent?button('brokers','Desempenho da equipe ›','fx-link'):button('falta','Cobranças de todos os meses ›','fx-link')}</div>`;
}
function forecast(){
  const f=projection(),max=Math.max(1,...M.calendar.map(x=>somaPrevisao(x)));
  const list=M.limits.map(x=>markup(`data-ex-range="${x.days}" aria-pressed="${x===f}"`,`<span>${x.days} dias</span><b>${reais(somaPrevisao(x))}</b>`,'fx-range')).join('');
  const bar=M.calendar.map(x=>{
    const h=somaPrevisao(x),txt=monthLabel(x.k);
    return markup(`data-ex-month="${x.k}" aria-pressed="${x===f}" aria-label="${txt}, ${br(h)}" title="${txt} · ${br(h)}"`,`<span class="fx-track"><span class="fx-stack" style="height:${100*h/max}%"><i style="flex:${x.maybe}"></i><i style="flex:${x.programado}"></i><i style="flex:${x.sure}"></i></span></span><span>${txt}</span>`,'fx-bar-button');
  }).join('');
  const option=(k,name,amount)=>markup(`data-ex-projection="${k}"`,`<span>${name}</span><b>${br(amount)} ${arrow}</b>`,'fx-fv fx-'+k);
  const outs=[['atrasoGeral','Repasses atrasados · geral'],['indefinido','Sem data'],['revisar','Previsão passada sem confirmação'],['residual','Saldo bruto sem parcelas']].filter(([k])=>M.summary[k].lines);
  return `<div class="fx-headrow"><div><h2>Previsão de recebimentos</h2><span class="fx-muted">Parte da Fortal a partir de ${date(M.today)} · próximos 12 meses</span></div>${button('installments','Cronograma ›','fx-link')}</div>
    <div class="fx-outlook"><div class="fx-chart-main"><div class="fx-ranges">${list}</div><div class="fx-chart">${bar}</div></div>
    <div class="fx-breakdown"><h3>${esc(forecastLabel())}</h3>
    ${option('sure','Cliente pagou',f.sure)}${f.programado?option('programado','Programado pela construtora',f.programado):''}${option('maybe','Depende do cliente',f.maybe)}${option('all','Total previsto',somaPrevisao(f))}</div></div>
    ${outs.length?`<div class="fx-excluded"><span>Fora da previsão</span>${outs.map(([k,n])=>chip(k,n+' · '+br(k==='residual'?M.summary[k].value:M.summary[k].emp))).join('')}</div>`:''}`;
}
function compose(){
  const el=$('fortalExecutivo');
  if(!el||!M)return;
  E.escopo=listasMes.has(E.filter)?'mes':'tudo';
  const header=mainHeader();
  statusNav();
  if(E.ind){
    el.innerHTML=header+`<div class="fx-content fi-content">${filters()}${indicadores()}</div>`;
    setAnalysis(false,true);return;
  }
  el.innerHTML=header+`<div class="fx-content">${filters()}${kpis()}${root.RadarComparativo?.renderCarry(M,E)||''}${painelRateio()}${grafico()}
    <div class="fx-work">
      <section class="fx-panel fx-queue" id="fxQueue" tabindex="-1"><div id="fxQueueHead">${queueHeader()}</div><div id="fxQueueRows"></div></section>
      <section class="fx-panel fx-roster" id="fxTeam"><div id="fxRankHead">${rankingHead()}</div><div id="fxRankRows">${rankingRows()}</div></section>
    </div><section class="fx-panel fx-future" id="fxForecast">${forecast()}</section>
    <div class="fx-info">O VGV do mês é tudo o que foi vendido, como no CRM: a venda que caiu continua na conta, à parte. A receber soma os repasses do fechamento após confirmação do pagamento do cliente. As previsões de caixa seguem os prazos da construtora. As prioridades, os atrasos gerais e os repasses sem data continuam em todos os períodos. A parte da Fortal já desconta a participação do corretor e ainda não desconta impostos ou despesas. Baixas sem data entram apenas no histórico.</div></div>`;
  $('fxQueueRows').innerHTML=queueRows();setAnalysis(E.analysis,true);
}
function setAnalysis(on,refresh=false){
  if(!refresh&&E.ind){E.ind=false;E.analysis=false;if(M&&allowed())compose();}
  if(on&&!refresh&&M)root.RadarPainel?.periodo?.(E.period,true);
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
  document.querySelectorAll('#fortalExecutivo [data-ex-part]').forEach(b=>b.setAttribute('aria-pressed',String(E.filter==='vendas'&&b.dataset.exPart===E.part)));
}
function select(k,go=false,part=''){
  if(!choices.includes(k))return;
  E.escopo=listasMes.has(k)?'mes':'tudo';
  E.serieManual=Object.values(series).some(z=>z[2]===k)&&series[E.serie][2]===k;
  Object.assign(E,{filter:k,part,q:'',limit:7,age:'',sort:''});
  if(k!=='previsao')E.projectionType='all';
  updateQueue();
  if(go){$('fxQueue').focus({preventScroll:true});jump($('fxQueue'));}
}
function filterModel(){
  M=model(data,E);E.part='';E.limit=7;E.rankSearch='';E.rankAll=false;E.q='';E.age='';E.sort='';
  compose();
}
function openLine(x,i){
  if(!x)return;
  if(x.kind==='vendas'&&(!x.here||!x.sc.list.length)){ // sem parcela para mostrar: a do CRM abre a fila e o distrato abre a venda
    if(role()!=='admin')return;
    if(x.here)root.RadarTelas.acoes.abrirVenda(x.s.id);else root.RadarApp.abrirCrm();
    return;
  }
  if(x.lista){
    resume=true;
    root.RadarReceber.abrir(x.lista,'',{kind:x.kind,grupo:x.grupo,tipo:x.tipo,id:x.s.id,ref:x.ref,selected:x.k,executivo:true,mes:repassesMes.has(E.filter)?M.period:''});
  }else root.RadarCronograma.detalhe(x.s.id,x.idx??0,`#fortalExecutivo [data-ex-case="${i}"]`);
}
function route(k){
  if(k==='indicadores'||k==='home'){abrirIndicadores(k==='indicadores');return;}
  if(k==='team'||k==='forecast'){
    if(E.ind)abrirIndicadores(false);jump(k==='team'?$('fxTeam'):$('fxForecast'));return;}
  if(k==='new'){if(role()==='admin')$('btnNew')?.click();return;}
  if(k==='clear'){
    const ind=E.ind;E={...fresh(),ind,period:M.current};
    root.RadarTelas?.definirPeriodo?.(E.period);filterModel();return;
  }
  if(k==='resetSearch'){select(E.filter);return;}
  if(k==='falta'||k==='fila'){
    const f=k==='fila'?E.filter:'';
    const aba=aConfirmar(f)?'aConfirmar':({atraso:'atraso',atrasoGeral:'atraso',confirmado:'espera',semdata:'semdata',
      clientes:'vencida',entrada:'entrada',parcela:'parcela',cliente:'avencer'})[f]||'falta';
    const mes=repassesMes.has(f)?M.period:'';
    root.RadarReceber.abrir(aba,'',{mes,base:mes?'pr':'ref',broker:E.broker,builder:E.builder});return;
  }
  if(k==='installments'){root.RadarCronograma.abrir('tudo');return;}
  if(k==='caixa'&&!document.querySelector('#nav [data-v="caixa"]'))return;
  if(['brokers','caixa','sales'].includes(k))root.RadarTelas.ir(k);
}
function bind(el){
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!allowed())return;
    const d=b.dataset;
    if(E.ind&&('fyMode' in d||'fyMetric' in d||'fyMonth' in d)){
      if('fyMonth' in d){E.fyMode='mes';alterouPeriodo(d.fyMonth,'select');}
      else{
        if('fyMetric' in d){E.fyMetric=d.fyMetric;E.fyMode='meses';}
        else E.fyMode=d.fyMode;
        compose();
      }
      el.querySelector('[data-fy-mode][aria-pressed="true"]')?.focus({preventScroll:true});
      if(!('fyMode' in d))$('fyCompare')?.scrollIntoView({block:'start'});
      return;
    }
    if('fvOpen' in d||'fvMonth' in d){
      if('fvOpen' in d){
        E.fvOpen=E.fvOpen===M.period?'':M.period;E.fvMonth='';
      }else{
        E.fvMonth=E.fvMonth===d.fvMonth&&E.fvOpen===M.period?'':d.fvMonth;E.fvOpen=M.period;
      }
      compose();
      el.querySelector('#fvPast [data-fv-open]')?.focus({preventScroll:true});
      return;
    }
    if('fvGo' in d){
      const g=M.anteriores?.meses.find(x=>x.k===d.fvGo);
      if(g){E.ind=false;E.filter=g.pendente.n?'pendente':'aConfirmar';alterouPeriodo(g.k,'select');window.scrollTo({top:0});}
      return;
    }
    if('fvLine' in d){
      const x=M.anteriores?.meses.find(g=>g.k===E.fvMonth)?.linhas[Number(d.fvLine)];
      if(x)root.RadarCronograma.detalhe(x.s.id,x.p.idx,'#fvPast [data-fv-line="'+Number(d.fvLine)+'"]');
      return;
    }
    if('fxRateio' in d||'fxPessoa' in d||'fxParcela' in d||'fxRecolher' in d){acionarRateio(d);return;}
    if(E.ind&&'fiMes' in d){
      const graf=b.closest('[data-fi-chart]').dataset.fiChart;
      alterouPeriodo(d.fiMes,'barra');
      el.querySelector('[data-fi-chart="'+graf+'"] [data-fi-mes="'+d.fiMes+'"]')?.focus({preventScroll:true});return;
    }
    if(E.ind&&['n','v','r'].includes(d.fiMix)){
      E.mix=d.fiMix;compose();
      el.querySelector('[data-fi-mix="'+E.mix+'"]')?.focus({preventScroll:true});return;
    }
    if(E.ind&&'fiGeral' in d){E.broker=E.builder='';filterModel();return;}

    if('fxMes' in d){
      alterouPeriodo(d.fxMes,'barra');
      $('fxTrend')?.querySelector('[data-fx-mes="'+d.fxMes+'"]')?.focus({preventScroll:true});return;
    }
    if('fxSaldo' in d){
      select(d.fxSaldo);E.serieManual=false;
      if(aConfirmar(d.fxSaldo)){
        const titulo=$('fxListTitle');
        titulo?.focus({preventScroll:true});jump(titulo);return;
      }
      el.querySelector('[data-fx-saldo="'+d.fxSaldo+'"]')?.focus({preventScroll:true});return;
    }
    if('fxEscopo' in d){
      const rec=['recebido','historico'].includes(E.filter);
      const mes=d.fxEscopo==='mes';
      if(aConfirmar(E.filter))select(mes?'aConfirmar':'aConfirmarGeral');
      else if(mes&&repassesMes.has(E.filter))select(E.filter);
      else select(mes?(rec?'recebido':'pendente'):(rec?'historico':'aberto'));
      E.serieManual=false;
      el.querySelector('[data-fx-escopo="'+d.fxEscopo+'"]')?.focus({preventScroll:true});return;
    }
    if('fxEntradaCaixa' in d){
      E.baseRec='caixa';serieSelecionada('recebido');jump($('fxTrend'));return;
    }
    if('fxBase' in d&&['caixa','baixas'].includes(d.fxBase)){
      E.baseRec=d.fxBase;serieSelecionada('recebido');
      $('fxTrend').querySelector('[data-fx-base="'+d.fxBase+'"]')?.focus({preventScroll:true});return;
    }
    if('fxSerie' in d){serieSelecionada(d.fxSerie);return;}
    if('fxDetalhe' in d){
      const serie=Object.keys(series).find(k=>series[k][2]===d.fxDetalhe);
      if(serie){E.serie=serie;if(serie==='recebido')E.baseRec='baixas';}
      if(d.fxDetalhe==='previsao'){E.projection='30';E.projectionType='all';}
      if(E.ind){E.ind=false;compose();}
      select(d.fxDetalhe,true);return;
    }
    if('fxPick' in d){
      const k=d.fxPick;if(!['broker','builder'].includes(k))return;
      const campo=k==='broker'?'corretor':'construtora';
      const x=data.records.find(({s})=>match(s,E)&&key(s[campo]||'Sem nome')===key(d.fxNome));
      if(!x)return;const nome=label(x.s[campo]);E[k]=E[k]===nome?'':nome;filterModel();window.scrollTo({top:0});return;
    }
    if('exAnalysis' in d){setAnalysis(!E.analysis);return;}
    if('exPart' in d){E.serie='vgv';$('fxTrend').outerHTML=grafico();select('vendas',!b.closest('#fxQueue'),d.exPart);return;}
    if('exFilter' in d){
      const tipo=Object.keys(series).find(k=>series[k][2]===d.exFilter);
      if(tipo){E.serie=tipo;if(tipo==='recebido')E.baseRec='baixas';$('fxTrend').outerHTML=grafico();}
      select(d.exFilter,!b.closest('#fxQueue'));return;
    }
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
      E.serieManual=false;
      // A lista aberta tem de corresponder à coluna escolhida no ranking.
      E.filter=({late:'atrasosGerais',lateClients:'clientes',lateBuilders:'atrasoGeral',
        open:'aberto',paid:'recebido',vgv:'vendas'})[E.rankSort]||'prioridades';
      filterModel();jump($('fxQueue'));return;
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
    if(E.ind&&id==='fyMetric'){E.fyMetric=v;compose();$('fyMetric')?.focus({preventScroll:true});return;}
    if(id==='fxPeriod'||id==='fxYear'){
      const k=id==='fxPeriod'?v:v+E.period.slice(4);
      alterouPeriodo(k,'select');$(id)?.focus({preventScroll:true});return;
    }
    if(['fxBroker','fxBuilder'].includes(id)){
      E[{fxBroker:'broker',fxBuilder:'builder',fxPeriod:'period'}[id]]=v;

      filterModel();$(id)?.focus({preventScroll:true});return;
    }
    if(id==='fxKind'){
      const tipo=Object.keys(series).find(k=>series[k][2]===v);
      if(tipo){E.serie=tipo;if(tipo==='recebido')E.baseRec='baixas';$('fxTrend').outerHTML=grafico();}
      select(v);
    }
    if(id==='fxAge'||id==='fxOrder'){if(id==='fxAge')E.age=v;else E.sort=v;E.limit=7;$('fxQueueRows').innerHTML=queueRows();}
    if(id==='fxRankSort'){E.rankSort=v;$('fxRankRows').innerHTML=rankingRows();}
  });
}
function clear(){
  $('fortalExecutivo')?.remove();E=fresh();M=null;data=null;visible=[];ranked=[];resume=false;
  document.body.classList.remove('exec-ativo','exec-detalhes');
}
root.addEventListener('radar-resultado',()=>{
  if(!M||!allowed()||document.body.dataset.tela!=='overview')return;
  if(E.ind){compose();return;}
  const faixa=$('fortalExecutivo')?.querySelector('.fx-strip.fx-vendido');
  if(faixa)faixa.outerHTML=faixaRecebido();
  if(E.serie==='recebido'&&$('fxTrend'))$('fxTrend').outerHTML=grafico();
});
// chegou venda do CRM ou a lista dele: o VGV do mês muda na hora
root.addEventListener('radar-crm',()=>{if(document.body.dataset.tela==='overview'&&$('fortalExecutivo'))root.FortalExecutivo.desenhar();});
root.FortalExecutivo={
  desenhar(){
    const sec=$('sec-overview');if(!sec)return;
    if(!allowed()){clear();return;}
    try{
      const input=document.activeElement;
      const focus=input&&$('fortalExecutivo')?.contains(input)&&input.id?input.id:null;
      const offset=focus&&input.type==='search'?input.selectionStart:null;
      data=snapshot(root.RadarTelas,root.RadarReceber,root.RadarApp?.vgv?.()||null,root.RadarTelas.contaVgv());
      const p=root.RadarTelas.periodo?.();
      if(p?.ano&&p.mes>=1&&p.mes<=12)E.period=chaveMes(p.ano,p.mes-1);
      else if(!E.period||E.period===M?.current)E.period=data.today.slice(0,7);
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
  mostrarIndicadores:()=>abrirIndicadores(true),
  periodo(k){if(E.period!==k)alterouPeriodo(k,'analise');},
  emIndicadores:()=>E.ind,
  limpar:clear
};
})(typeof window==='undefined'?globalThis:window);

// Integração sem rede. Executa o motor do próprio Radar com contratos fictícios.
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const ler = nome => readFileSync(join(__dirname,'..',nome),'utf8');
const hoje = '2026-12-30';
const html = ler('index.html');
function trecho(de,ate) {
  const ini=html.indexOf(de),fim=html.indexOf(ate,ini);
  assert.ok(ini>=0 && fim>ini);
  return html.slice(ini,fim);
}
function venda(id, datas, extra={}) {
  const programado=datas.map(([data,valor])=>({data,valor}));
  return {
    id,cliente:'Teste '+id,construtora:'Projeto A',corretor:'Equipe A',unidade:id,
    entrada:400,entradaPaga:true,dataEntrada:'2026-10-08',dataVenda:'2026-10-01',
    valorImovel:10000,comissaoManual:programado.reduce((a,p)=>a+p.valor,0),
    programado,clientePagou:Object.fromEntries(datas.map((_,i)=>[i,{pago:true,data:'2026-10-10'}])),
    ...extra
  };
}
function ambiente(vendas,hoje='2026-12-30',cx=null) {
  const nos={}, eventos={},classList={add(){},remove(){},toggle(){}};
  const elemento=()=>({
    classList,querySelector:()=>null,querySelectorAll:()=>[],focus(){},scrollIntoView(){},
    getBoundingClientRect:()=>({top:0}),contains:()=>false,addEventListener(tipo,fn){eventos[this.id+tipo]=fn;}
  });
  nos['sec-overview']={prepend(el){nos[el.id]=el;}};
  nos['sec-receber']={appendChild(el){nos[el.id]=el;}};
  for(const id of ['fxResultCount','fxQueueRows','fxQueueHead','fxQueue','fxTrend','fxRankHead','fxRankRows','fxForecast','fxRateio']) nos[id]=elemento();
  const ctx=vm.createContext({
    hoje,TextEncoder,innerHeight:900,scrollTo(){},addEventListener(){},
    console:{error(...xs){throw xs.at(-1);}},
    matchMedia:()=>({matches:false,addEventListener(){}}),RadarApp:{nivel:()=>'admin'},
    document:{getElementById:id=>nos[id],body:{dataset:{tela:'overview'},classList},
      querySelector:()=>null,querySelectorAll:()=>[],head:{appendChild(){}},createElement:elemento}
  });
  ctx.window=ctx;
  ctx.RadarCaixaNucleo=require('../caixa.js');
  const motor=vm.runInContext('(()=>{const cfg={corretores:[],construtoras:[]},today=hoje;'+
    trecho('const pad = n =>','const monthKey =')+'const weekBounds=()=>["2026-12-28","2027-01-03"];'+
    trecho('function isCeo(nome)','function allInstallments()')+
    'return {schedule,isActive,isCeo,pctCorretor,nUnits}})()',ctx);
  let periodo={ano:2026,mes:12};
  const t=ctx.RadarTelas={vendas:()=>vendas,hoje:()=>hoje,config:()=>({}),motor,
    contaVgv:()=>ctx.RadarRegras,periodo:()=>periodo,definirPeriodo(k){periodo={ano:+k.slice(0,4),mes:+k.slice(5)};},
    ir(aba){if(aba==='receber')ctx.RadarReceber.desenhar();}
  };
  for(const nome of ['regras.js','painel.js','planilha.js','receber.js','cronograma.js','comparativo-anual.js','fortal-executivo.js']){
    let fonte=ler(nome);
    if(nome==='cronograma.js') fonte=fonte.replace('window.RadarCronograma = {','window.RadarCronograma = {montar,filtrar,contar,daSituacao,intervalo,');
    if(nome==='fortal-executivo.js') fonte=fonte.replace('root.FortalExecutivo={','root.FortalExecutivo={snapshot,model,');
    vm.runInContext(fonte,ctx,{filename:nome});
  }
  const {FortalExecutivo:fx,RadarCronograma:cr,RadarContas:c,RadarReceber:r,RadarPlanilha:pl}=ctx;
  const dados=fx.snapshot(t,r,null,ctx.RadarRegras);
  const clicar=dataset=>eventos.fortalExecutivoclick({target:{closest:()=>({dataset,closest:()=>null})}});
  const mudar=(id,value)=>eventos.fortalExecutivochange({target:{id,value}});
  if(cx){
    c.caixa=()=>({M:cx});
    ctx.document.querySelector=q=>q.includes('data-v="caixa"')?{classList}:null;
  }
  return {dados,ctx,t,c,r,cr,fx,nos,pl,clicar,mudar,model:period=>fx.model(dados,{period})};
}
const cent=v=>Math.round(v*100);
const contratos=()=>[
  venda('serie',[['2026-11-30',20],['2026-12-20',11.01],['2026-12-30',15.01],['2027-07-31',50],['2027-12-10',60]]),
  venda('semdata',[],{jeito:'financiamento',comissaoManual:100}),
  venda('pago',[['2026-11-15',4]],{recebimentos:{0:{pago:true,dataPago:'2026-12-02'}}}),
  venda('semconfirmacao',[['2026-12-26',6],['2026-12-31',70]],{clientePagou:{1:{pago:true,auto:true}},recebimentos:{0:{pago:true}}}),
  venda('distrato',[['2026-12-24',22]],{statusContrato:'distrato'}),
  venda('excluida',[['2026-12-30',42]],{excluida:true})
];

test('motor, painel, Análises, cronograma, conciliação e planilha interna fecham mês a mês',()=>{
  const vs=contratos(), antes=JSON.stringify(vs),{t,c,r,cr,pl,model}=ambiente(vs);
  const L=c.lancamentos(t),X=pl.linhas(vs,t.motor,{},hoje);
  const D=cr.montar(t);
  for(const [period,bruto,fortal] of [['2026-11',2000,1000],['2026-12',2602,1302],['2027-01',0,0],['2027-07',5000,2500],['2027-12',6000,3000]]){
    t.definirPeriodo(period);
    const ex=model(period).summary,d=c.doMes(L,c.mesDe(period,hoje),hoje);
    const fila=r.fila(t,period).L.falta;
    const F=cr.filtrar(D),tot=cr.contar(F).falta;
    cr.estado.balde='falta';
    const itens=cr.daSituacao(F);
    const plan=X.filter(x=>x.estado==='receber' && x.data.startsWith(period));
    const conc=r.registrosIA().filter(x=>['atraso','espera'].includes(x.sit)&&x.pr.startsWith(period));
    assert.equal(cent(ex.pendente.emp),fortal,period);
    assert.equal(cent(ex.atraso.emp+ex.confirmado.emp),fortal);
    assert.equal(cent(d.emp),fortal);
    assert.equal(cent(tot.empresa),fortal);
    assert.equal(cent(tot.valor),bruto);
    assert.equal(tot.n,itens.length);
    assert.equal(cent(fila.reduce((s,x)=>s+x.emp,0)),fortal);
    assert.equal(cent(conc.reduce((s,x)=>s+x.emp,0)),fortal);
    assert.equal(cent(plan.reduce((s,x)=>s+x.fortal,0)),fortal);
    assert.equal(cent(Object.values(d.dd).reduce((s,x)=>s+x.a+x.p,0)),bruto);
  }
  const dez=model('2026-12');
  assert.equal(cent(dez.summary.recebido.emp),200);
  assert.equal(cent(dez.summary.baixasSemData.emp),300);
  assert.equal(cent(dez.summary.semdata.emp),5000);
  assert.equal(cent(dez.summary.atrasoGeral.emp),1551);
  assert.equal(cent(dez.summary.programado.emp),3500);
  assert.equal(cent(dez.summary.planejado.emp),4251);
  assert.equal(cent(dez.evolucao[11].previsto),4251);
  assert.equal(JSON.stringify(vs),antes);
});

test('30 dias incluem hoje e o 30º dia, sem avançar um dia a mais no outro ano',()=>{
  const vs=[venda('limite',[['2026-12-30',10],['2027-01-28',20],['2027-01-29',40]])];
  const {t,c,r,cr,pl,model}=ambiente(vs);
  assert.equal(c.emAberto(t,c.lancamentos(t)).d30,30);
  assert.equal(model().limits[0].sure,15);
  assert.equal(r.fila(t).L.falta.find(x=>x.grupo==='prazo').com,30);
  assert.equal(pl.fechamentos(pl.linhas(vs,t.motor,{},hoje))[0].total,30);
  cr.estado.periodo='prox30';
  assert.equal(cr.contar(cr.filtrar(cr.montar(t))).falta.valor,30);
});

test('cliques no cartão, status, virada do ano e Cobranças preservam a seleção',()=>{
  const {fx,nos,clicar,mudar}=ambiente(contratos());
  fx.desenhar();
  const soma=()=>nos.fxResultCount.textContent;
  assert.match(nos.fortalExecutivo.innerHTML,/A receber · dez\/26/);
  assert.match(soma(),/13,02/);
  clicar({exFilter:'pendente'});
  assert.match(nos.fxQueueRows.innerHTML,/20\/12\/2026/);
  assert.doesNotMatch(nos.fxQueueRows.innerHTML,/2027|30\/11\/2026/);
  clicar({exFilter:'atraso'}); assert.match(soma(),/5,51/);
  clicar({exFilter:'confirmado'}); assert.match(soma(),/7,51/);
  mudar('fxYear','2027'); assert.match(soma(),/30,00/);
  mudar('fxPeriod','2027-07'); assert.match(soma(),/25,00/);
  clicar({exRoute:'fila'});
  assert.match(nos.raReceber.innerHTML,/jul.*2027/);
  assert.match(nos.raReceber.innerHTML,/25,00/);
  assert.doesNotMatch(nos.raReceber.innerHTML,/10\/12\/2027/);
});

test('Indicadores abre o detalhamento de cada cartão com o mesmo período, sem misturar previsões',()=>{
  const {fx,nos,clicar}=ambiente(contratos());
  fx.desenhar();
  for (const [k,valor] of [['pendente','13,02'],['recebido','2,00'],['planejado','42,51'],['previsao','42,51'],['aberto','163,02']]){
    fx.mostrarIndicadores();
    assert.match(nos.fortalExecutivo.innerHTML,/data-fx-detalhe="pendente"/);
    clicar({fxDetalhe:k});
    assert.equal(fx.emIndicadores(),false);
    assert.ok(nos.fxResultCount.textContent.endsWith(valor),k+' / '+nos.fxResultCount.textContent);
  }
});

test('ranking de construtora abre o atraso geral. Baixas e VGV respeitam a coluna e o mês',()=>{
  const {fx,nos,clicar,mudar}=ambiente(contratos());
  fx.desenhar();
  clicar({exList:'builders'});clicar({exActor:'0'});
  assert.match(nos.fxResultCount.textContent,/15,51/);
  clicar({exRoute:'clear'});
  mudar('fxRankSort','paid');clicar({exActor:'0'});
  assert.match(nos.fxResultCount.textContent,/2,00/);
  clicar({exRoute:'clear'});
  mudar('fxPeriod','2026-10');mudar('fxRankSort','vgv');clicar({exActor:'0'});
  assert.match(nos.fxResultCount.textContent,/VGV/);
});

test('adiantamento já feito não volta para o corretor e a baixa troca de mês pela data efetiva',()=>{
  const v=venda('adiantamento',[['2026-12-11',20],['2026-12-30',10],['2027-01-06',30]],{
    repasses:{0:{pago:true,adiantamento:true}},recebimentos:{2:{pago:true,dataPago:'2026-12-16'}}
  });
  const {c,t,model}=ambiente([v]);
  const d=c.doMes(c.lancamentos(t),c.mesDe('2026-12',hoje),hoje);
  assert.equal(d.cor,5);
  assert.equal(d.porCor[0][1],5);
  assert.equal(d.emp,15);
  assert.equal(d.entrouEmp,15);
  assert.equal(model().summary.recebido.emp,15);
  assert.equal(model('2027-01').summary.pendente.lines,0);
});

test('voltar de outra aba preserva mês e ano e respeita atualização do lançamento',()=>{
  const vs=contratos(),{t,fx,nos}=ambiente(vs);
  fx.desenhar();
  t.definirPeriodo('2027-07');
  fx.desenhar();
  assert.match(nos.fortalExecutivo.innerHTML,/A receber · jul\/27/);
  assert.match(nos.fxResultCount.textContent,/25,00/);
  vs[0].recebimentos={3:{pago:true,dataPago:'2026-12-30'}};
  fx.desenhar();
  assert.match(nos.fxResultCount.textContent,/0 contratos/);
  t.definirPeriodo('2026-12');
  fx.desenhar();
  assert.match(nos.fxResultCount.textContent,/13,02/);
});

test('ao virar o ano só a tela que acompanhava o mês corrente deve avançar',()=>{
  const virar=trecho('const acompanhandoMes =','renderPeriod(); renderNav();');
  const rodar=(ano,mes)=>vm.runInNewContext(
    'let selYear=ano,selMonth=mes,today="2026-12-31",todayKey="2026-12";'+
    'const pad=n=>String(n).padStart(2,"0"),iso=()=>"2027-01-01",monthKey=s=>s.slice(0,7);'+
    trecho('const periodKey = () =>','const prevPeriodKey =')+virar+'periodKey()',{ano,mes});
  assert.equal(rodar(2026,12),'2027-01');
  assert.equal(rodar(2026,11),'2026-11');
  assert.equal(rodar(2026,0),'2026');
});

test('atalho semanal termina no domingo e não recupera dias já passados',()=>{
  const {cr}=ambiente([]);
  assert.deepEqual(Array.from(cr.intervalo('ateDom',hoje)),[hoje,'2027-01-03']);
  assert.deepEqual(Array.from(cr.intervalo('ateDom','2027-01-03')),['2027-01-03','2027-01-03']);
});

// Tudo fictício. O prazo normal da construtora é de sete dias. Os dois
// repasses pertencem ao mesmo grupo da fila e só o primeiro foi antecipado
// no fechamento, sem alterar nenhum prazo ou registrar uma baixa.
function vendaComFechamento(extra={}) {
  return venda('ciclo',[],{
    entrada:120, parcela:104, comissaoManual:112,
    dataVenda:'2026-12-18',dataEntrada:'2026-12-29',
    clientePagou:{1:{pago:true,data:'2026-12-30'}},
    fechamentoRepasse:{0:{mes:'2026-12',previsto:'2027-01-05'}},
    ...extra
  });
}

test('fechamento excepcional é por parcela. A previsão financeira conserva o dia e o mês reais',()=>{
  const v=vendaComFechamento(),antes=JSON.stringify(v);
  const {t,model,r}=ambiente([v]);
  for(const [periodo,idx,prazo,valor] of [
    ['2026-12',0,'2027-01-05',30],['2027-01',1,'2027-01-06',26]
  ]){
    const m=model(periodo);
    assert.equal(m.summary.pendente.emp,valor,periodo);
    assert.equal(m.summary.pendente.com,valor*2);
    assert.equal(m.summary.confirmado.emp,valor);
    assert.equal(m.summary.atraso.emp,0);
    assert.equal(m.summary.aberto.emp,56);
    const x=m.lists.pendente[0];
    assert.equal(x.idx,idx);
    assert.equal(x.ref,prazo);
    assert.deepEqual(Array.from(x.ps,p=>p.idx),[idx]);
    const fila=r.fila(t,periodo).L.falta;
    assert.equal(fila.length,1);
    assert.equal(fila[0].emp,valor);
    assert.equal(fila[0].ref,prazo);
  }
  assert.equal(model('2026-12').summary.planejado.emp,0);
  assert.equal(model('2027-01').summary.planejado.emp,56);
  assert.deepEqual(Array.from(t.motor.schedule(v).list,p=>p.dataRecebimento),['2027-01-05','2027-01-06']);
  assert.equal(JSON.stringify(v),antes);
});

test('painel e cronograma por referência isolam a mesma parcela em cada fechamento',()=>{
  const {c,cr,t}=ambiente([vendaComFechamento()]);
  const L=c.lancamentos(t),D=cr.montar(t);
  cr.estado.periodo='referencia';
  cr.estado.balde='falta';
  for(const [periodo,idx,valor] of [['2026-12',0,30],['2027-01',1,26]]){
    t.definirPeriodo(periodo);
    const d=c.doMes(L,c.mesDe(periodo,hoje),hoje);
    assert.equal(d.emp,valor,'painel '+periodo);
    assert.deepEqual(Array.from(d.certo,x=>x.p.idx),[idx]);
    const F=cr.filtrar(D), totais=cr.contar(F).falta;
    assert.equal(totais.empresa,valor,'cronograma '+periodo);
    assert.equal(totais.valor,valor*2);
    assert.deepEqual(Array.from(cr.daSituacao(F),x=>x.p.idx),[idx]);
  }
});

test('clique em A receber e Cobranças mantém o fechamento escolhido e exibe o prazo original',()=>{
  for(const [periodo,idx,prazo,valor] of [
    ['2026-12',0,'05/01/2027','30,00'],['2027-01',1,'06/01/2027','26,00']
  ]){
    const {t,fx,nos,clicar}=ambiente([vendaComFechamento()]);
    t.definirPeriodo(periodo);
    fx.desenhar();
    clicar({exFilter:'pendente'});
    assert.ok(nos.fxResultCount.textContent.endsWith(valor),periodo);
    assert.ok(nos.fxQueueRows.innerHTML.includes(prazo));
    clicar({exRoute:'fila'});
    const tela=nos.raReceber.innerHTML;
    const linhas=Array.from(tela.matchAll(/<li data-cli="([^"]+)"/g),m=>m[1]);
    assert.deepEqual(linhas,['r:ciclo:'+idx],periodo);
    assert.ok(tela.includes(prazo));
    assert.ok(tela.includes(valor));
  }
});

test('mudar o prazo invalida o fechamento anterior e retirar a confirmação não libera repasse',()=>{
  const alterada=vendaComFechamento({dataEntrada:'2026-12-28'});
  const {model,t,c,cr}=ambiente([alterada]);
  assert.equal(t.motor.schedule(alterada).list[0].dataRecebimento,'2027-01-04');
  assert.equal(model('2026-12').summary.pendente.emp,0);
  assert.equal(model('2027-01').summary.pendente.emp,56);
  assert.equal(c.doMes(c.lancamentos(t),c.mesDe('2026-12',hoje),hoje).emp,0);
  assert.equal(cr.contar(cr.filtrar(cr.montar(t))).falta.n,0);
  const retirada=ambiente([vendaComFechamento({entradaPaga:false,clientePagou:{}})]);
  for(const k of ['2026-12','2027-01']) assert.equal(retirada.model(k).summary.pendente.n,0);
});

test('baixa real prevalece sobre fechamento e previsão sem reabrir o repasse em janeiro',()=>{
  const v=vendaComFechamento({comissaoManual:100,recebimentos:{0:{pago:true,dataPago:hoje,valor:48}}});
  const {t,c,r,cr,model}=ambiente([v]);
  const dez=model('2026-12'), jan=model('2027-01');
  assert.equal(dez.summary.pendente.emp,0);
  assert.equal(dez.summary.recebido.emp,24);
  assert.equal(jan.summary.recebido.emp,0);
  assert.equal(jan.summary.pendente.emp,26);
  assert.equal(jan.summary.aberto.emp,26);
  assert.equal(r.fila(t,'2026-12').L.falta.length,0);
  const d=c.doMes(c.lancamentos(t),c.mesDe('2026-12',hoje),hoje);
  assert.equal(d.emp,0);
  assert.equal(d.entrouEmp,24);
  const T=cr.contar(cr.filtrar(cr.montar(t)));
  assert.equal(T.falta.n,0);
  assert.equal(T.recebido.empresa,24);
});

test('um mês indicativo aparece sem promessa de dia no cartão e na lista',()=>{
  const v=venda('mensal',[['2027-02-28',80]]);
  v.programado[0].diaAConfirmar=true;
  const {t,fx,nos,model}=ambiente([v]);
  t.definirPeriodo('2027-02');fx.desenhar();
  assert.equal(model('2027-02').summary.pendente.com,80);
  assert.equal(model('2027-03').summary.pendente.com,0);
  assert.match(nos.fxQueueRows.innerHTML,/dia a confirmar/i);
  assert.doesNotMatch(nos.fxQueueRows.innerHTML,/Até 28\/02\/2027/);
  assert.match(nos.fortalExecutivo.innerHTML,/Dia a confirmar/);
});

test('calendário e previsão mantêm os prazos reais mesmo com antecipação do fechamento',()=>{
  const {t,c,model}=ambiente([vendaComFechamento()]);
  const L=c.lancamentos(t);
  const dez=c.doMes(L,c.mesDe('2026-12',hoje),hoje);
  const jan=c.doMes(L,c.mesDe('2027-01',hoje),hoje);
  assert.equal(dez.dd['05'].p,0);
  assert.equal(jan.dd['05'].p,60);
  assert.equal(dez.agenda.length,0);
  assert.equal(jan.agenda.length,2);
  assert.equal(model('2026-12').summary.abertoMes.emp,30);
  assert.equal(model('2027-01').summary.abertoMes.emp,26);
});

// Três entradas sem confirmação e três repasses programados no mesmo
// contrato. A entrada deste último já está confirmada e não libera os demais.
function loteAConfirmar(){
  const entradas=[8,12,18].map((valor,i)=>venda('sinal'+i,[],{
    jeito:'vista',entradaPaga:false,dataEntrada:'2026-12-'+(11+i),comissaoManual:valor
  }));
  return [
    ...entradas,
    venda('lote',[['2026-12-10',90],['2026-12-16',22],['2026-12-24',24],
      ['2026-12-31',26],['2027-01-08',14]],{clientePagou:{}}),
    vendaComFechamento(),
    venda('liquidada',[['2026-12-15',42]],{recebimentos:{0:{pago:true,dataPago:'2026-12-19'}}}),
    venda('indefinida',[],{jeito:'financiamento',comissaoManual:80})
  ];
}

test('A confirmar separa seis parcelas sem confirmação dos repasses já liberados do fechamento',()=>{
  const {model}=ambiente(loteAConfirmar());
  const m=model('2026-12'), s=m.summary;
  assert.equal(s.aConfirmar.lines,6);
  assert.equal(s.aConfirmar.n,4);
  assert.equal(s.aConfirmar.emp,55);
  assert.equal(s.aConfirmar.com,110);
  assert.equal(s.pendente.emp,75);
  assert.equal(s.abertoMes.emp,s.aConfirmar.emp+s.pendente.emp);
  assert.equal(s.abertoMes.com,s.aConfirmar.com+s.pendente.com);
  assert.deepEqual(Array.from(m.lists.aConfirmar,x=>x.s.id+':'+x.idx).sort(),
    ['lote:1','lote:2','lote:3','sinal0:0','sinal1:0','sinal2:0']);
  assert.ok(m.lists.aConfirmar.every(x=>!x.sure&&!x.p.pago));
  const jan=model('2027-01').summary;
  assert.equal(jan.aConfirmar.lines,1);
  assert.equal(jan.aConfirmar.emp,7);
  assert.equal(jan.pendente.emp,26);
  assert.equal(jan.abertoMes.emp,33);
});

test('cartão mensal A confirmar abre só as pendências e mantém o filtro ao mudar de mês',()=>{
  const {fx,nos,clicar,mudar}=ambiente(loteAConfirmar());
  fx.desenhar();
  const cartao=nos.fortalExecutivo.innerHTML.match(/<button[^>]*data-fx-saldo="aConfirmar"[^>]*>[^]*?<\/button>/)?.[0];
  assert.ok(cartao,'cartão mensal A confirmar');
  assert.match(cartao,/A confirmar/i);
  assert.match(cartao,/55,00/);
  assert.doesNotMatch(nos.fortalExecutivo.innerHTML,/data-fx-saldo="abertoMes"/);
  clicar({fxSaldo:'aConfirmar'});
  const linhas=()=>nos.fxQueueRows.innerHTML;
  const quantidade=()=>Array.from(linhas().matchAll(/data-ex-case="/g)).length;
  assert.equal(quantidade(),6);
  assert.ok(nos.fxResultCount.textContent.endsWith('55,00'));
  for(const id of ['sinal0','sinal1','sinal2','lote']) assert.ok(linhas().includes('Teste '+id));
  assert.doesNotMatch(linhas(),/Teste (ciclo|liquidada|indefinida)|10\/12\/2026|2027/);
  mudar('fxYear','2027');
  mudar('fxPeriod','2027-01');
  assert.equal(quantidade(),1);
  assert.match(linhas(),/08\/01\/2027/);
  assert.doesNotMatch(linhas(),/Teste ciclo/);
  assert.ok(nos.fxResultCount.textContent.endsWith('7,00'));
  mudar('fxPeriod','2027-02');
  assert.equal(quantidade(),0);
});

test('Ver detalhes preserva as seis parcelas a confirmar após alternar o período',()=>{
  const {fx,nos,clicar}=ambiente(loteAConfirmar());
  fx.desenhar();
  clicar({fxSaldo:'aConfirmar'});
  clicar({fxEscopo:'tudo'});
  assert.match(nos.fxQueueHead.innerHTML,/data-fx-saldo="aConfirmarGeral"/);
  assert.ok(nos.fxResultCount.textContent.endsWith('62,00'));
  clicar({fxEscopo:'mes'});
  assert.ok(nos.fxResultCount.textContent.endsWith('55,00'));
  clicar({exRoute:'fila'});
  const linhas=Array.from(nos.raReceber.innerHTML.matchAll(/<li data-cli="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(linhas.sort(),['r:lote:1','r:lote:2','r:lote:3','r:sinal0:0','r:sinal1:0','r:sinal2:0']);
});

test('confirmação transfere a parcela uma vez para A receber e baixa só aumenta o recebido',()=>{
  const vs=loteAConfirmar(),v=vs.find(x=>x.id==='lote');
  const saldos=()=>{
    const {summary:s}=ambiente(vs).model('2026-12');
    return [s.aConfirmar.lines,s.aConfirmar.emp,s.pendente.emp,s.abertoMes.emp,s.recebido.emp];
  };
  assert.deepEqual(saldos(),[6,55,75,130,21]);
  v.clientePagou[1]={pago:true,data:'2026-12-16'};
  assert.deepEqual(saldos(),[5,44,86,130,21]);
  v.recebimentos={1:{pago:true,dataPago:hoje}};
  assert.deepEqual(saldos(),[5,44,75,119,32]);
});

test('rateio fecha em centavos por parcela e separa os valores já repassados ao corretor',()=>{
  const vs=[
    venda('dupla',[['2026-12-11',22.01],['2026-12-17',14.01],['2026-12-21',8.01],
      ['2026-12-30',10.01],['2026-12-31',4.01]],{
      corretor:'Equipe B',repasses:{0:{pago:true,adiantamento:true},2:{pago:true}}
    }),
    venda('vizinha',[['2026-12-31',12]],{corretor:'Equipe B'}),
    venda('menor',[['2026-12-19',8]],{corretor:'Equipe A'})
  ];
  const antes=JSON.stringify(vs),{model,t,c,cr,pl}=ambiente(vs);
  const {rateio:q,summary:s}=model('2026-12');
  const {bruta,fortal,corretores,adiantamentos}=q;
  assert.deepEqual([bruta,fortal,corretores,adiantamentos].map(x=>cent(x.valor)),[7805,3905,2400,1500]);
  assert.equal(cent(bruta.valor),cent(fortal.valor)+cent(corretores.valor)+cent(adiantamentos.valor));
  assert.equal(bruta.valor,s.pendente.com);
  assert.equal(fortal.valor,s.pendente.emp);
  assert.equal(bruta.linhas.length,7);
  assert.deepEqual(Array.from(corretores.grupos,g=>[g.nome,g.valor,g.atraso,g.prazo,g.linhas.length]),
    [['Equipe B',20,7,13,4],['Equipe A',4,4,0,1]]);
  assert.deepEqual(Array.from(adiantamentos.linhas,l=>[l.s.id,l.p.idx,l.valor]).sort(),
    [['dupla',0,11],['dupla',2,4]]);
  const d=c.doMes(c.lancamentos(t),c.mesDe('2026-12',hoje),hoje);
  assert.equal(d.cor,corretores.valor);
  assert.equal(d.emp,fortal.valor);
  assert.deepEqual(Array.from(d.porCor,([nome,v])=>[nome,v]),[['Equipe B',20],['Equipe A',4]]);
  const T=cr.contar(cr.filtrar(cr.montar(t)));
  assert.equal(cent(T.atrasado.corretor+T.pago.corretor),cent(corretores.valor+adiantamentos.valor));
  const planilha=pl.linhas(vs,t.motor,{},hoje);
  for(const l of [...corretores.linhas,...adiantamentos.linhas]){
    const x=planilha.find(y=>y.id===l.s.id&&y.idx===l.p.idx);
    assert.equal(cent(l.valor),cent(x.doCorretor));
    assert.equal(cent(l.valor)+cent(x.fortal),cent(x.comissao));
  }
  assert.equal(JSON.stringify(vs),antes);
});

test('rateio usa o fechamento de A receber, sem as seis previsões, as baixas ou os repasses sem data',()=>{
  const vs=loteAConfirmar(),{model}=ambiente(vs);
  const ids=q=>Array.from(q.linhas,x=>x.s.id+':'+x.p.idx).sort();
  for(const [mes,esperado,valor] of [
    ['2026-12',['ciclo:0','lote:0'],75],
    ['2027-01',['ciclo:1'],26],
    ['2027-02',[],0]
  ]){
    const {bruta,fortal,corretores,adiantamentos}=model(mes).rateio;
    for(const parte of [bruta,fortal,corretores]) assert.deepEqual(ids(parte),esperado,mes);
    assert.equal(fortal.valor,valor);
    assert.equal(corretores.valor,valor);
    assert.equal(adiantamentos.valor,0);
    assert.equal(adiantamentos.grupos.length,0);
  }
  vs.find(x=>x.id==='ciclo').recebimentos={0:{pago:true,dataPago:hoje}};
  assert.deepEqual(ids(ambiente(vs).model('2026-12').rateio.bruta),['lote:0']);
});

test('clique no corretor mostra somente suas parcelas e abre o índice certo no cronograma',()=>{
  const {fx,nos,cr,clicar}=ambiente([
    venda('menor',[['2026-12-19',8]],{corretor:'Equipe A'}),
    venda('maior',[['2026-12-05',40],['2026-12-31',32.01]],{
      corretor:'Equipe B',unidade:'B-807',empreendimento:'Bosque Azul',
      repasses:{0:{pago:true,adiantamento:true}}
    })
  ]);
  const abertas=[];
  cr.detalhe=(id,idx)=>abertas.push([id,idx]);
  fx.desenhar();
  for(const k of ['bruta','fortal','corretores','adiantamentos']){
    assert.ok(nos.fortalExecutivo.innerHTML.includes('data-fx-rateio="'+k+'"'),k);
  }
  clicar({fxRateio:'corretores'});
  const painel=()=>nos.fxRateio.innerHTML;
  assert.match(painel(),/Equipe A/);
  assert.match(painel(),/Equipe B/);
  clicar({fxPessoa:'0'});
  for(const campo of ['Teste maior','Bosque Azul','B-807','31/12/2026','16,00']) assert.ok(painel().includes(campo),campo);
  assert.doesNotMatch(painel(),/Teste menor|05\/12\/2026/);
  clicar({fxParcela:'0'});
  assert.deepEqual(abertas,[['maior',1]]);
});

test('as quatro divisões abrem com o mesmo mês, filtro e prazo original na visão geral e em Indicadores',()=>{
  const {fx,nos,clicar,mudar,cr}=ambiente([vendaComFechamento(),
    venda('paga',[['2026-12-15',60]],{corretor:'Outra equipe',construtora:'Projeto B',
      repasses:{0:{pago:true,data:'2026-12-13',adiantamento:true}}})]);
  const tela=()=>nos.fxRateio.innerHTML,apresentado=()=>nos.fortalExecutivo.innerHTML;
  fx.desenhar();
  clicar({fxRateio:'bruta'});
  assert.match(tela(),/05\/01\/2027/);
  assert.match(tela(),/15\/12\/2026/);
  assert.doesNotMatch(tela(),/06\/01\/2027/);
  clicar({fxRateio:'fortal'});
  assert.equal(tela().split('data-fx-parcela="').length-1,2);
  clicar({fxRateio:'adiantamentos'});
  clicar({fxPessoa:'0'});
  assert.match(tela(),/Pago em 13\/12\/2026/);
  assert.doesNotMatch(tela(),/Teste ciclo/);
  let aberta;
  cr.detalhe=(id,idx)=>{aberta=[id,idx]};
  clicar({fxParcela:'0'});
  assert.deepEqual(aberta,['paga',0]);
  mudar('fxBuilder','Projeto A');
  assert.match(apresentado(),/Nenhum valor nesta categoria/);
  clicar({fxRateio:'corretores'});
  clicar({fxPessoa:'0'});
  assert.match(tela(),/05\/01\/2027/);
  mudar('fxPeriod','2027-01');
  assert.match(apresentado(),/06\/01\/2027/);
  mudar('fxBuilder','');
  mudar('fxBroker','Outra equipe');
  assert.match(apresentado(),/Nenhum valor nesta categoria/);
  fx.mostrarIndicadores();
  assert.match(apresentado(),/data-fx-rateio="adiantamentos"/);
  clicar({fxRecolher:''});
  assert.doesNotMatch(tela(),/data-fx-pessoa=|data-fx-parcela=/);
});

test('o nome do corretor e os dados da parcela são exibidos como texto',()=>{
  const s=venda('segura',[['2026-12-31',8]],{corretor:'A <B>',cliente:'C <D>',unidade:'E & F'});
  const {fx,nos,clicar}=ambiente([s]);
  fx.desenhar();clicar({fxRateio:'corretores'});clicar({fxPessoa:'0'});
  assert.match(nos.fxRateio.innerHTML,/A &lt;B&gt;/);
  assert.match(nos.fxRateio.innerHTML,/C &lt;D&gt;/);
  assert.match(nos.fxRateio.innerHTML,/E &amp; F/);
});


// Virada de ano. Os fechamentos não são regravados.
const cxTeste=()=>({
  cfg:{inicio:{data:'2026-01-01'}},saldos:{},ultimoDia:'2027-01-10',
  lancs:[
    ['2026-01-01',1,1000],['2026-01-05',7,-300],['2026-01-09',11,-200],
    ['2026-01-11',1,5000],['2027-01-01',1,1100],['2027-01-05',7,-300],
    ['2027-01-08',11,-100],['2027-01-11',1,9000]
  ].map(([data,k,sinal])=>({data,linha:require('../caixa.js').LINHAS[k-1][0],sinal}))
});
function construir(a,period,cx=null){
  return a.ctx.RadarComparativo.build({M:a.model(period),data:a.dados,match:()=>true,
    pctCorretor:a.t.motor.pctCorretor,access:!!cx,cx,nucleo:a.ctx.RadarCaixaNucleo});
}
test('janeiro preserva dezembro e novembro sem incluir baixas, distratos, exclusões ou mês futuro',()=>{
  const vs=[...contratos(),vendaComFechamento(),venda('janeiro',[['2027-01-20',80]])];
  const original=JSON.stringify(vs),a=ambiente(vs,'2027-01-01');
  const jan=a.model('2027-01'),x=jan.anteriores;
  assert.equal(x.meses.map(g=>g.k).join(','),'2026-12,2026-11');
  assert.equal(x.pendente.emp,53.02);
  assert.equal(x.aConfirmar.emp,35);
  assert.equal(x.prazo.emp,30);
  assert.equal(x.atraso.emp,23.02);
  assert.equal(x.acumulado.emp,cent(53.02+jan.summary.pendente.emp)/100);
  assert.equal(x.meses[0].pendente.emp,a.model('2026-12').summary.pendente.emp);
  assert.equal(x.meses[1].pendente.emp,a.model('2026-11').summary.pendente.emp);
  assert.equal(JSON.stringify(vs),original);
});
test('baixa em janeiro sai dos anteriores e entra uma vez em janeiro, pelo dia da baixa',()=>{
  const s=venda('baixa',[['2026-12-18',110]],{recebimentos:{0:{pago:true,dataPago:'2027-01-01'}}});
  const a=ambiente([s],'2027-01-02');
  assert.equal(a.model('2027-01').anteriores.meses.length,0);
  const v=construir(a,'2027-01');
  assert.equal(v.selected.left.recebido,55);
  assert.equal(v.annual.left.bruto,110);
  assert.equal(construir(a,'2026-12').selected.left.recebido,0);
});
test('pendências na tela abrem meses, parcela e fechamento de origem e respeitam corretor',()=>{
  const a=ambiente([...contratos(),vendaComFechamento(),venda('outra',[['2026-12-01',90]],{corretor:'Outra'})],'2027-01-01');
  const {t,fx,cr,nos,clicar,mudar}=a,html=()=>nos.fortalExecutivo.innerHTML;
  t.definirPeriodo('2027-01');fx.desenhar();
  assert.match(html(),/Dezembro de 2026/);
  mudar('fxBroker','Outra');
  clicar({fvOpen:''});clicar({fvMonth:'2026-12'});
  assert.match(html(),/data-fv-line="0"/);assert.doesNotMatch(html(),/data-fv-line="1"/);
  let abriu;cr.detalhe=(id,i)=>{abriu=[id,i];};clicar({fvLine:'0'});
  assert.deepEqual(abriu,['outra',0]);
  clicar({fvGo:'2026-12'});
  assert.equal(t.periodo().ano,2026);assert.equal(t.periodo().mes,12);
  assert.match(nos.fxQueueRows.innerHTML,/Teste outra/);
});
test('VGV, comissões geradas, baixas e posições em aberto têm datas independentes',()=>{
  const vendas=[
    venda('ano1',[['2026-01-01',100]],{dataVenda:'2026-01-01',dataEntrada:'2026-01-01'}),
    venda('fora',[['2026-01-02',200]],{dataVenda:'2026-01-02',dataEntrada:'2026-01-02'}),
    venda('ano2',[['2027-01-03',150]],{dataVenda:'2027-01-01',dataEntrada:'2027-01-01',valorImovel:12000})
  ];
  const v=construir(ambiente(vendas,'2027-01-01'),'2027-01'),p=v.selected;
  assert.equal(p.end,'2027-01-01');assert.equal(p.prev,'2026-01-01');
  assert.equal(p.left.vgv,12000);assert.equal(p.right.vgv,10000);
  assert.equal(p.left.gerada,150);assert.equal(p.right.gerada,100);
  assert.equal(p.left.recebido,0);assert.equal(p.left.aberta,75);
  assert.equal(p.row(v.metrics.find(d=>d.id==='vgv')).diff.percent,20);
  assert.equal(p.row(v.metrics.find(d=>d.id==='aberta')).diff,null);
  assert.equal(v.annual.left.vgv,12000);assert.equal(v.annual.right.vgv,10000);
  assert.equal(v.months[1].row(v.metrics[0]).x,null);
});
test('lucro e despesas usam o mesmo corte de extrato e direção de melhora apropriada',()=>{
  const cx=cxTeste(),a=ambiente(contratos(),'2027-01-20',cx),v=construir(a,'2027-01',cx);
  const line=id=>v.selected.row(v.metrics.find(d=>d.id===id));
  assert.equal(v.selected.cxEnd,'2027-01-10');assert.equal(v.selected.cxPrev,'2026-01-10');
  assert.equal(line('lb').x,800);assert.equal(line('lb').y,700);
  assert.equal(line('ll').x,700);assert.equal(line('ll').y,500);
  assert.equal(line('gastos').x,100);assert.equal(line('gastos').y,200);
  assert.equal(line('gastos').diff.result,1);assert.equal(line('linha11').diff.percent,-50);
  assert.equal(line('ll').diff.percent,40);assert.equal(line('ml').diff.percent,null);
  assert.equal(v.annual.left.ll,700);assert.equal(v.annual.right.ll,500);
  assert.equal(v.metrics.filter(x=>x.group==='Custos detalhados').length,11);
});
test('sem permissão de Caixa, não consulta extrato nem expõe métricas financeiras',()=>{
  const {c,t,fx,nos,clicar}=ambiente(contratos(),'2027-01-01');
  c.caixa=()=>{throw Error('consulta de caixa indevida');};
  t.definirPeriodo('2027-01');fx.desenhar();clicar({exRoute:'indicadores'});
  const tela=nos.fortalExecutivo.innerHTML;
  assert.match(tela,/2027 × 2026/);assert.doesNotMatch(tela,/data-fy-metric="ll"|value="linha11"/);
});
test('alternar entre mês, acumulado, série anual e filtros de equipe',()=>{
  const {fx,t,nos,clicar,mudar}=ambiente(contratos(),'2027-01-18',cxTeste());
  const tela=()=>nos.fortalExecutivo.innerHTML;
  t.definirPeriodo('2027-01');fx.desenhar();clicar({exRoute:'indicadores'});
  assert.match(tela(),/data-fy-metric="ll"/);
  clicar({fyMode:'ano'});assert.match(tela(),/Acumulado anual/);
  clicar({fyMetric:'gastos'});assert.equal((tela().match(/data-fy-month="/g)||[]).length,12);
  mudar('fyMetric','vgv');assert.match(tela(),/value="vgv" selected/);
  clicar({fyMonth:'2027-02'});assert.equal(t.periodo().mes,2);
  mudar('fxBroker','Equipe A');assert.doesNotMatch(tela(),/data-fy-metric="ll"|value="linha11"/);
});
test('sem extrato, lacunas, bases zero e valores negativos não inventam percentuais ou vencedores',()=>{
  const a=ambiente(contratos(),'2027-04-02'),cx=cxTeste(),d={dir:1,format:'money'};
  assert.equal(a.ctx.RadarComparativo.compare(1,0,d).percent,null);
  assert.equal(a.ctx.RadarComparativo.compare(-3,-5,d).percent,null);
  assert.equal(a.ctx.RadarComparativo.compare(null,20,d),null);
  cx.ultimoDia='2027-04-01';
  const v=construir(a,'2027-04',cx),ll=v.metrics.find(d=>d.id==='ll');
  assert.equal(v.annual.row(ll).diff,null);
  assert.equal(v.selected.row(ll).x,null);
  assert.equal(v.annual.gap,true);
});
test('fevereiro bissexto limita o dia equivalente e compara meses fechados inteiros',()=>{
  const v=construir(ambiente(contratos(),'2029-02-28'),'2029-02');
  assert.equal(v.selected.prev,'2028-02-29');
  assert.equal(v.annual.prev,'2028-02-29');
  const u=construir(ambiente(contratos(),'2028-02-15'),'2028-02');
  assert.equal(u.selected.prev,'2027-02-15');
});

test('melhor mês considera janeiro anterior inteiro sem inflar a comparação parcial',()=>{
  const cx=cxTeste(),a=ambiente(contratos(),'2027-01-20',cx),v=construir(a,'2027-01',cx);
  assert.equal(v.selected.right.ll,500);
  assert.equal(v.selected.previousFull.ll,5500);
  a.t.definirPeriodo('2027-01');a.fx.desenhar();a.clicar({exRoute:'indicadores'});a.clicar({fyMetric:'ll'});
  const s=a.nos.fortalExecutivo.innerHTML;
  assert.match(s,/Melhor mês de 2026[^]*?Janeiro · R\$\s*5\.500,00/);
  assert.match(s,/Melhor mês de 2027[^]*?Aguardando mês completo/);
});
test('custo por venda e marketing usam apenas vendas até o fim do extrato',()=>{
  const cx=cxTeste(),a=ambiente([
    venda('ok',[['2027-01-01',400]],{dataVenda:'2027-01-02'}),
    venda('tarde',[['2027-01-12',600]],{dataVenda:'2027-01-12'})
  ],'2027-01-20',cx);
  const v=construir(a,'2027-01',cx);
  assert.equal(v.selected.left.ativas,2);assert.equal(v.selected.left.mktVenda,100);
  assert.equal(v.selected.left.custoVenda,100);assert.equal(v.selected.left.retMkt,2);
});
test('pendências sem data, dados de clientes e valores a confirmar permanecem separados',()=>{
  const a=ambiente([venda('oculto',[['2026-12-18',700]],{cliente:'<nome & teste>',entradaPaga:false,clientePagou:{}}),
    venda('indefinido',[],{jeito:'financiamento',comissaoManual:500})],'2027-01-01');
  const m=a.model('2027-01'),x=m.anteriores;
  assert.equal(x.pendente.emp,0);assert.equal(x.aConfirmar.emp,350);
  assert.equal(x.meses.length,1);
  const bloco=a.ctx.RadarComparativo.renderCarry(m,{fvOpen:m.period,fvMonth:'2026-12'});
  assert.match(bloco,/&lt;nome &amp; teste&gt;/);assert.doesNotMatch(bloco,/<nome & teste>/);
});
test('scripts e folhas de estilo estão na mesma versão no Radar e no cache offline',()=>{
  const sw=ler('sw.js');
  for(const path of ['comparativo-anual.js','fortal-executivo.js','fortal-executivo.css']){
    const ref=html.split(path+'?v=')[1].split('"')[0];
    assert.match(ref,/^[a-f0-9]{10}$/);assert.ok(sw.includes('"./'+path+'?v='+ref+'"'));
  }
  assert.ok(html.indexOf('comparativo-anual.js?v=')<html.indexOf('fortal-executivo.js?v='));
});

test('lacunas dentro de um mês bloqueiam o vencedor e preservam as somas disponíveis',()=>{
  const a=ambiente(contratos(),'2027-02-01'),cx=cxTeste();
  cx.ultimoDia='2027-01-31';
  cx.cfg.importacoes=[{de:'2026-01-01',ate:'2026-12-31'},{de:'2027-01-15',ate:'2027-01-31'}];
  cx.lancs=cx.lancs.filter(x=>x.data<'2027-01-01');
  cx.lancs.push({...cx.lancs[0],sinal:12000,data:'2027-01-19'});
  const check=()=>{
    const v=construir(a,'2027-01',cx),ll=v.metrics.find(d=>d.id==='ll');
    assert.equal(v.selected.left.ll,12000);
    assert.equal(v.selected.row(ll).diff,null);
    assert.equal(v.annual.row(ll).diff,null);
    assert.equal(v.selected.currentGap,true);
  };
  check();
  cx.cfg.importacoes.push({de:'2027-01-01',ate:'2027-01-13'});
  check();
});

test('extratos contíguos ou sobrepostos cobrem dias sem movimento e não duplicam o acumulado',()=>{
  const a=ambiente(contratos(),'2027-02-01'),cx=cxTeste();
  cx.ultimoDia='2027-02-01';
  cx.cfg.importacoes=[{de:'2027-01-11',ate:'2027-02-01'},{de:'2027-01-01',ate:'2027-01-10'},
    {de:'2026-01-01',ate:'2026-12-31'},{de:'2027-01-05',ate:'2027-01-07'},null,{de:'2027-02-30',ate:'2027-02-01'}];
  const before=JSON.stringify(cx),v=construir(a,'2027-02',cx),ll=v.metrics.find(d=>d.id==='ll');
  assert.equal(v.selected.left.ll,0);
  assert.equal(v.selected.right.ll,0);
  assert.equal(v.annual.row(ll).diff.delta,4200);
  assert.equal(v.annual.gap,false);
  assert.equal(v.annual.left.ll,9700);
  assert.equal(JSON.stringify(cx),before);
});

test('na virada o extrato parcial do ano anterior serve de referência e fica fora do ranking',()=>{
  const cx=cxTeste();
  cx.ultimoDia='2026-12-27';
  cx.cfg.importacoes=[{de:'2026-01-01',ate:cx.ultimoDia}];
  cx.lancs.push({...cx.lancs[0],sinal:20000,data:'2026-12-15'});
  const a=ambiente(contratos(),'2027-01-01',cx);
  const v=construir(a,'2027-01',cx),ll=v.metrics.find(d=>d.id==='ll');
  assert.equal(v.annual.right.ll,1000);
  assert.equal(v.annual.previousFull.ll,25500);
  assert.equal(v.annual.row(ll).diff,null);
  assert.equal(v.selected.row(ll).x,null);
  a.t.definirPeriodo('2027-01');a.fx.desenhar();a.clicar({exRoute:'indicadores'});a.clicar({fyMetric:'ll'});
  const tela=a.nos.fortalExecutivo.innerHTML;
  assert.match(tela,/Ano de 2026 · até 27\/12\/2026<\/small><b>R\$\s*25\.500,00/);
  assert.match(tela,/Melhor mês de 2026[^]*?Janeiro · R\$\s*5\.500,00/);
  assert.match(tela,/Aguardando extrato do período/);
  assert.match(tela,/Até 27\/12 · R\$\s*20\.000,00/);
  assert.match(tela,/Mês inteiro · R\$\s*5\.500,00/);
});

test('referência de vendas separa o mês completo da comparação até hoje e respeita filtros',()=>{
  const a=ambiente([venda('a',[['2026-01-20',10]],{dataVenda:'2026-01-12',corretor:'Um'}),
    venda('b',[['2026-12-20',10]],{dataVenda:'2026-12-20',corretor:'Dois'})],'2027-01-01');
  a.t.definirPeriodo('2027-01');a.fx.desenhar();a.clicar({exRoute:'indicadores'});
  const tela=()=>a.nos.fortalExecutivo.innerHTML;
  assert.match(tela(),/Janeiro de 2026<\/small><b>R\$\s*10\.000,00/);
  assert.match(tela(),/última venda em 20\/12\/2026<\/small><b>R\$\s*20\.000,00/);
  a.mudar('fxBroker','Um');
  assert.match(tela(),/última venda em 12\/01\/2026<\/small><b>R\$\s*10\.000,00/);
  assert.doesNotMatch(tela(),/última venda em 20\/12\/2026/);
});

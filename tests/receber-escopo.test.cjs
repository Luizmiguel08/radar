'use strict';
// Dados sintéticos. Os cliques passam pelos mesmos handlers da aba e da ficha.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function venda(id,extra={}){
  const list=['2026-11-30','2026-12-24','2027-01-05','2026-12-10','2026-12-12','','2027-07-08']
    .map((dataRecebimento,idx)=>({idx,dataRecebimento,comissao:10.005,empresa:5.005,
      tipo:'Parcela '+idx,dataCliente:'2026-10-02',clientePagou:true}));
  const clientePagou=Object.fromEntries(list.map(p=>[p.idx,{pago:true,data:'2026-10-1'+p.idx}]));
  return {id,list,clientePagou,cliente:'Teste '+id,entradaPaga:true,dataEntrada:'2026-10-01',
    dataVenda:'2026-09-01',corretor:'Equipe A',construtora:'Obra A',...extra};
}
function montar(...vendas){
  const eventos={},elementos={},acoes=[];
  elementos['sec-receber']={appendChild(el){elementos[el.id]=el;}};
  const ctx=vm.createContext({
    console:{error(e){throw e;}},
    document:{
      getElementById:id=>elementos[id],head:{appendChild(){}},
      createElement:()=>({addEventListener:(k,f)=>{eventos[k]=f;},querySelector:()=>null,querySelectorAll:()=>[]})
    },
    matchMedia:()=>({matches:false,addEventListener(){}}),
    RadarApp:{nivel:()=>'admin'}
  });
  ctx.window=ctx;
  const t=ctx.RadarTelas={
    hoje:()=>'2026-12-20',config:()=>({}),vendas:()=>vendas,
    motor:{schedule:s=>({list:s.list,distrato:s.distrato})},
    ir:aba=>{if(aba==='receber')ctx.RadarReceber.desenhar();},
    acoes:{pode:()=>true,recebido:(id,idx)=>acoes.push([id,idx]),
      cobradoLote:xs=>xs.forEach(x=>acoes.push([x.id,x.idx]))}
  };
  for(const file of ['painel.js','receber.js']){
    vm.runInContext(readFileSync(join(__dirname,'..',file),'utf8'),ctx,{filename:file});
  }
  const html=()=>elementos.raReceber.innerHTML.replace(/\s+/gu,' ');
  const clicar=(seletor,dataset={})=>eventos.click({target:{closest:s=>s===seletor?{dataset}:null}});
  const selecionar=(selecao,value)=>eventos.change({target:{dataset:{selecao},value}});
  const cartao=()=>html().match(/<button [^>]*data-sit="falta".*?<\/button>/)[0];
  const linhas=()=>Array.from(html().matchAll(/<li data-cli="([^"]+)"/g),m=>m[1]);
  return {r:ctx.RadarReceber,t,html,clicar,selecionar,cartao,linhas,acoes};
}

test('menu direto mantém a carteira geral, mas o cartão e seu clique apontam ao mês do painel',()=>{
  const {r,t,html,clicar,cartao,linhas}=montar(venda('a'));
  t.periodo=()=>({ano:2027,mes:1});
  r.desenhar();
  assert.equal(linhas().length,7);
  assert.match(cartao(),/A receber · jan\/27.*R\$ 10,01.*No prazo <b>R\$ 10,01.*Parte da Fortal <b>R\$ 5,01/);
  clicar('[data-sit]',{sit:'falta'});
  assert.deepEqual(linhas(),['r:a:2']);
  assert.match(html(),/value="pr" selected>Fechamento do repasse/);
  assert.match(html(),/value="2027-01" selected/);
  assert.match(html(),/1 venda · R\$ 10,01.*Comissão bruta na seleção.*Parte da Fortal <b>R\$ 5,01/);
  t.periodo=()=>({ano:2026,mes:12});
  r.limparSelecao();r.desenhar();
  assert.match(cartao(),/A receber · dez\/26.*R\$ 30,03.*Parte da Fortal <b>R\$ 15,03/);
  clicar('[data-sit]',{sit:'falta'});
  assert.deepEqual(linhas(),['r:a:3','r:a:4','r:a:1']);
});

test('a escolha explícita de período, obra e situação prevalece sobre o mês padrão',()=>{
  const {r,cartao,linhas,selecionar,clicar}=montar(venda('a'),venda('b',{construtora:'Obra B'}));
  r.desenhar();
  assert.match(cartao(),/A receber · dez\/26.*R\$ 60,06/);
  selecionar('grupo','Obra A');
  selecionar('base','cp');
  selecionar('mes','2027-07');
  assert.match(cartao(),/A receber · jul\/27.*R\$ 10,01/);
  selecionar('situacao','falta');
  assert.deepEqual(linhas(),['r:a:6']);
  selecionar('mes','sem');
  assert.match(cartao(),/A receber · Sem data.*R\$ 10,01/);
  clicar('[data-sit]',{sit:'falta'});
  assert.deepEqual(linhas(),['r:a:5']);
  selecionar('mes','');
  assert.match(cartao(),/A receber · Todos os meses.*R\$ 70,07/);
  clicar('[data-sit]',{sit:'falta'});
  assert.equal(linhas().length,7);
  clicar('[data-recorte]',{recorte:'semdata'});
  assert.deepEqual(linhas(),['r:a:5']);
  clicar('[data-recorte]',{recorte:'falta'});
  assert.equal(linhas().length,7);
  clicar('[data-repasses]');
  assert.deepEqual(linhas(),['r:a:6']);
  r.abrir('falta');
  assert.match(cartao(),/A receber · Todos os meses.*R\$ 140,14/);
});

test('o horizonte de 30 dias inclui hoje e termina no dia 29 após hoje, na fila e no filtro',()=>{
  const s=venda('a');
  s.list=['2026-12-20','2027-01-18','2027-01-19'].map((dataCliente,i)=>({
    idx:i+1,dataCliente,tipo:'Parcela',comissao:10,empresa:5
  }));
  s.clientePagou={};
  const {r,t,linhas}=montar(s);
  const {fim,L}=r.fila(t);
  assert.equal(fim,'2027-01-18');
  assert.deepEqual(Array.from(L.avencer.flatMap(x=>x.ps),p=>p.idx),[1,2]);
  r.abrir('avencer');
  assert.deepEqual(linhas(),['r:a:1','r:a:2']);
});

test('a fila e a conciliação usam as mesmas confirmações e arredondam por parcela',()=>{
  const s=venda('a');
  s.list.push({idx:7,programado:true,clientePagou:true,comissao:500,dataRecebimento:'2026-12-10'},
    {idx:8,pago:true,comissao:800,dataRecebimento:'2026-12-10'},
    {idx:9,comissao:400,dataCliente:'2026-12-15',dataRecebimento:'2026-12-29'});
  s.clientePagou[7]={pago:true,auto:true};
  const {r,t}=montar(s,venda('b',{entradaPaga:false}),venda('c',{distrato:true}),venda('d',{excluida:true}));
  const toda=r.fila(t).L,dez=r.fila(t,'2026-12').L;
  const atraso=toda.falta.find(x=>x.grupo==='atrasou');
  const mensal=r.recorteRepasse(atraso,'2026-12',t.hoje());
  assert.deepEqual(mensal,dez.falta.find(x=>x.grupo==='atrasou'));
  assert.deepEqual(Array.from(mensal.ps,p=>p.idx),[3,4]);
  assert.deepEqual([mensal.idx,mensal.ref,mensal.dias,mensal.pagou,mensal.com,mensal.emp],
    [3,'2026-12-10',10,'2026-10-13',20.02,10.02]);
  assert.equal(atraso.ps.length,3);
  assert.equal(r.recorteRepasse(atraso,'2027-01',t.hoje()),null);
  assert.deepEqual(dez.vencida,toda.vencida);
  assert.deepEqual(dez.avencer,toda.avencer);
  const registros=r.registrosIA().filter(x=>['espera','atraso'].includes(x.sit)&&x.pr.startsWith('2026-12'));
  const indices=ps=>Array.from(ps,p=>p.idx).sort();
  assert.deepEqual(indices(dez.falta.flatMap(x=>x.ps)),[1,3,4]);
  assert.deepEqual(indices(registros.map(x=>x.p)),[1,3,4]);
});

test('fluxo misto distingue parcelas com e sem dependência da entrada',()=>{
  const s=venda('a',{entradaPaga:false});
  s.list=s.list.slice(0,3);
  Object.assign(s.list[1],{semEntrada:true,fluxo:true});
  Object.assign(s.list[2],{semEntrada:true,fluxo:true,clientePagou:false});
  delete s.clientePagou[2];
  const {r,t}=montar(s);
  const {vencida,falta}=r.fila(t,'2026-12').L;
  assert.deepEqual(Array.from(vencida,x=>x.tipo),['entrada','parcela']);
  assert.notEqual(vencida[0].k,vencida[1].k);
  assert.deepEqual(Array.from(vencida.flatMap(x=>x.ps),p=>p.idx),[0,2]);
  assert.deepEqual(Array.from(falta.flatMap(x=>x.ps),p=>p.idx),[1]);
  assert.deepEqual(Array.from(r.registrosIA(),x=>x.sit),['entrada','espera','parcela']);
});

test('a ficha e as ações usam somente a ocorrência e o mês abertos na fila',()=>{
  const s=venda('a'),{r,t,html,clicar,acoes}=montar(s);
  const x=r.fila(t).L.falta.find(l=>l.grupo==='prazo');
  r.abrir('falta','',{executivo:true,mes:'2027-01',selected:x.k,id:s.id,tipo:x.tipo,grupo:x.grupo,ref:'2027-01-05'});
  assert.match(html(),/Repasse no prazo/);
  assert.match(html(),/05\/01\/2027/);
  assert.match(html(),/R\$ 10,01.*R\$ 5,01/);
  assert.deepEqual(Array.from(html().matchAll(/data-idx="(\d+)"/g),m=>m[1]),['2']);
  clicar('[data-faz]',{faz:'recebido',id:'a',idx:'2'});
  const atraso=r.fila(t).L.falta.find(l=>l.grupo==='atrasou');
  r.abrir('falta','',{executivo:true,mes:'2026-12',selected:atraso.k,id:s.id,grupo:'atrasou',ref:'2026-12-10'});
  assert.deepEqual(Array.from(html().matchAll(/data-idx="(\d+)"/g),m=>m[1]),['3','4']);
  clicar('[data-faz="cobrado"]',{k:atraso.k});
  assert.deepEqual(acoes,[['a',2],['a',3]]);
  s.list[3].pago=true;
  r.desenhar();
  assert.match(html(),/saiu da seleção/);
  assert.doesNotMatch(html(),/data-faz=/);
});

test('atalho transfere período, equipe e situação. Somatórios e linhas acompanham os cliques',()=>{
  const {r,html,clicar,linhas}=montar(venda('a'),venda('b',{corretor:'Equipe B'}),venda('c',{construtora:'Obra B'}));
  const filtro={base:'pr',mes:'2026-12',broker:'Equipe A',builder:'Obra A'};
  r.abrir('falta','',filtro);
  assert.deepEqual(linhas(),['r:a:3','r:a:4','r:a:1']);
  assert.match(html(),/1 venda · R\$ 30,03.*Parte da Fortal <b>R\$ 15,03/);
  assert.match(html(),/Em atraso <b>R\$ 20,02.*No prazo <b>R\$ 10,01/);
  assert.match(html(),/value="pr" selected>Fechamento do repasse/);
  assert.match(html(),/value="2026-12" selected/);
  clicar('[data-recorte]',{recorte:'atraso'});
  assert.deepEqual(linhas(),['r:a:3','r:a:4']);
  r.abrir('espera','',filtro);
  assert.deepEqual(linhas(),['r:a:1']);
  clicar('[data-remover-equipe]');
  assert.equal(linhas().length,3);
  r.abrir('atraso','',filtro);
  assert.deepEqual(linhas(),['r:a:3','r:a:4']);
  clicar('[data-limpar]');
  assert.match(html(),/Todos os meses/);
  assert.doesNotMatch(html(),/data-remover-equipe/);
});

test('fechamento exige previsão válida e idêntica, confirmação do cliente e ausência de baixa',()=>{
  const s=venda('f'),p=s.list[2],{r}=montar(s);
  const previsto=p.dataRecebimento;
  s.fechamentoRepasse={2:{previsto,mes:'2026-12'}};
  assert.equal(r.mesRepasse(s,p),'2026-12');
  assert.equal(r.mesRepasse(s,{...p,pago:true}),'2027-01');
  assert.equal(r.mesRepasse(s,{...p,dataRecebimento:'2027-01-06'}),'2027-01');
  assert.equal(r.mesRepasse({...s,clientePagou:{}},p),'2027-01');
  assert.equal(r.mesRepasse({...s,clientePagou:{2:{pago:true,auto:true}}},p),'2027-01');
  for(const mes of ['2026-00','2027-13','2027-1','0000-01','2026-12-01',{},null]){
    s.fechamentoRepasse[2]={previsto,mes};
    assert.equal(r.mesRepasse(s,p),'2027-01');
  }
  for(const d of ['2027-02-29','2026-04-31','2027-13-01','sem data','',null]){
    s.fechamentoRepasse[2]={previsto:d,mes:'2026-12'};
    assert.equal(r.mesRepasse(s,{...p,dataRecebimento:d}),'');
  }
});

test('exceção aparece uma única vez no fechamento e mantém o prazo no cronograma e no assistente',()=>{
  const s=venda('f'),p=s.list[2];
  s.fechamentoRepasse={2:{previsto:p.dataRecebimento,mes:'2026-12'}};
  p.diaAConfirmar=true;
  const {r,t,html,clicar,selecionar,cartao,linhas}=montar(s);
  r.desenhar();
  assert.match(cartao(),/dez\/26 · Fechamento.*R\$ 40,04.*Parte da Fortal <b>R\$ 20,04/);
  clicar('[data-sit]',{sit:'falta'});
  assert.deepEqual(linhas(),['r:f:3','r:f:4','r:f:1','r:f:2']);
  assert.match(html(),/05\/01\/2027.*Fechamento · dez\/26.*Dia a confirmar · data de referência do mês/);
  clicar('[data-abre]',{abre:'r:f:2'});
  assert.match(html(),/Mês de fechamento/);
  selecionar('mes','2027-01');
  assert.deepEqual(linhas(),[]);
  selecionar('base','cronograma');
  assert.deepEqual(linhas(),['r:f:2']);
  assert.match(cartao(),/jan\/27 · Cronograma.*R\$ 10,01/);
  selecionar('base','ref');
  assert.deepEqual(linhas(),['r:f:2']);
  const reg=r.registrosIA().find(x=>x.p===p);
  assert.deepEqual([reg.pr,reg.ref,reg.mesRepasse,reg.sit,reg.dias],['2027-01-05','2027-01-05','2026-12','espera',-16]);
  const x=r.fila(t,'2026-12').L.falta.find(y=>y.grupo==='prazo');
  assert.deepEqual(Array.from(x.ps,q=>q.idx),[1,2]);
  assert.equal(r.fila(t,'2027-01').L.falta.length,0);
  r.abrir('falta','',{executivo:true,mes:'2026-12',selected:x.k,id:s.id,tipo:x.tipo,grupo:x.grupo,ref:x.ref});
  assert.match(html(),/Fechamento de .*prazo original em 05\/01\/2027.*Dia a confirmar/);
  assert.deepEqual(Array.from(html().matchAll(/data-idx="(\d+)"/g),m=>m[1]),['1','2']);
});

test('mudar o fechamento mantém atrasos e dias pela previsão original e caduca ao reprogramar',()=>{
  const s=venda('f'),p=s.list[3];
  s.fechamentoRepasse={3:{previsto:p.dataRecebimento,mes:'2027-03'}};
  const {r,t,html,linhas}=montar(s);
  r.abrir('atraso','',{mes:'2027-03',base:'pr'});
  assert.deepEqual(linhas(),['r:f:3']);
  assert.match(html(),/10\/12\/2026.*10 dias de atraso.*Fechamento · mar\/27/);
  assert.doesNotMatch(html(),/Dia a confirmar/);
  const [x]=r.fila(t,'2027-03').L.falta;
  assert.deepEqual([x.ref,x.dias,x.idx,x.grupo],['2026-12-10',10,3,'atrasou']);
  p.dataRecebimento='2026-12-11';
  r.desenhar();
  assert.deepEqual(linhas(),[]);
  assert.equal(r.registrosIA().find(x=>x.p===p).mesRepasse,'2026-12');
});

test('voltar a todos os meses e recuperar o mês do atalho preserva filtros até sair da aba',()=>{
  const {r,html,clicar,linhas}=montar(venda('a'),venda('b',{corretor:'Equipe B'}));
  r.abrir('falta','',{base:'pr',mes:'2027-07',broker:'Equipe A'});
  assert.deepEqual(linhas(),['r:a:6']);
  clicar('[data-repasses]');
  assert.equal(linhas().length,7);
  assert.match(html(),/A receber · jul\/27/);
  clicar('[data-repasses]');
  assert.deepEqual(linhas(),['r:a:6']);
  r.limparSelecao();
  r.desenhar();
  assert.match(html(),/value="ref" selected>Data da etapa/);
  assert.match(html(),/value="tudo" selected>Todas as situações/);
  assert.doesNotMatch(html(),/data-remover-equipe/);
});

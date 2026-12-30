/* Só dados sintéticos. Executa a classificação real de Receber e cobrar no contexto isolado. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const br=(d)=>new Date(d+'T12:00:00Z');
const fmt={
  dias:(a,b)=>(br(b)-br(a))/86400000,
  addD:(a,n)=>new Date(+br(a)+86400000*n).toISOString().slice(0,10),
  nz:t=>String(t||'').toLowerCase().trim()
};
function venda(id,cliente='Frederico Flor',projeto='Solar Norte',unidade='017'){
  return {
    id,cliente,construtora:projeto,unidade,corretor:'Marta Pinho',valorImovel:100000,pct:3,
    dataVenda:'2026-12-01',dataEntrada:'2026-12-02',entrada:4000,entradaPaga:true,
    linhas:[
      {idx:0,tipo:'Entrada',comissao:2000,empresa:1000,pago:true,dataPago:'2026-12-12'},
      {idx:1,tipo:'Parcela 1',comissao:600,empresa:300,dataRecebimento:'2026-12-20',dataCliente:'2026-12-10'},
      {idx:2,tipo:'Parcela 2',comissao:400,empresa:200,programado:true,dataRecebimento:'2027-01-20'}
    ],
    clientePagou:{1:{pago:true,data:'2026-12-10'},2:{pago:true,auto:true,data:'2026-12-02'}}
  };
}
const hoje='2026-12-29';
function carregar(vendas,nivel='admin'){
  const document={createElement:()=>({}),head:{appendChild:()=>{}}};
  const ctx=vm.createContext({document,matchMedia:()=>({matches:false,addEventListener() {}}),RadarApp:{nivel:()=>nivel},
    RadarContas:{fmt},RadarPlanilha:{grupo:(_,nome)=>nome==='Solar Norte'?'Solaris':nome}});
  ctx.window=ctx;
  const t=ctx.RadarTelas={vendas:()=>vendas,hoje:()=>hoje,config:()=>({}),contaVgv:()=>ctx.RadarRegras,motor:{
    schedule:s=>({list:s.linhas,total:3000,distrato:s.statusContrato==='distrato',restante:s.restante})
  }};
  for(const file of ['regras.js','receber.js','radar-comissoes-ia.js']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx,{filename:file});
  }
  const ia=ctx.FortalComissoesIA;
  return {ia,t,ctx,pergunta:(texto,params={})=>ia.responder({texto,hoje,intencao:'comissoes',...params})};
}
const linhas=r=>r.secoes.flatMap(s=>s.linhas);
test('Comissão de cliente com parte paga, atraso e programação futura da mesma obra',()=>{
  const xs=[venda(1),venda(2,'Madalena Luz'),venda(3,'Frederico Flor','Solar Sul')];
  const antes=JSON.stringify(xs),{ia,pergunta}=carregar(xs);
  const q='já recebemos a comissão do Frederico do Solar Norte?';
  assert.equal(ia.identificar(q),'frederico solar norte');
  const r=pergunta(q,{intencao:'recebidas'});
  assert.match(r.resumo,/parcial/i);assert.match(r.resumo,/2\.000,00/);
  assert.match(r.indicadores[1].valor,/1\.000,00/);
  assert.match(r.indicadores[2].valor,/1\.000,00/);
  assert.match(r.indicadores[3].valor,/600,00/);
  assert.ok(linhas(r).every(x=>x.vendaId==='1'));
  assert.match(JSON.stringify(r),/12\/12\/2026/);
  assert.match(JSON.stringify(r),/Programada, sem confirmação/);
  assert.equal(linhas(r).find(l=>l.nome.includes('Programada')).idx,2);
  assert.equal(JSON.stringify(xs),antes);
});
test('Dados carregados são reservados aos gestores',()=>{
  for(const nivel of ['corretor',null,'',undefined,'externo']){
    const {ia,t,pergunta,ctx}=carregar([venda(1)],'admin');
    ctx.RadarApp.nivel=()=>nivel;
    t.vendas=()=>{throw Error('Leitura não autorizada');};
    assert.equal(ia.identificar('Frederico'),'');
    assert.equal(pergunta('Frederico').titulo,'Acesso restrito');
    assert.equal(ctx.RadarReceber.registrosIA(),null);
  }
  assert.match(carregar([venda('v')],'time').pergunta('Frederico').resumo,/parcial/i);
});
test('Distingue homônimos, unidades, exclusões e busca sem correspondência',()=>{
  const {pergunta}=carregar([venda(1),venda(2,'Frederico Melo','Solar Norte','118'),{...venda(3),excluida:true}]);
  const r=pergunta('Comissão do Frederico');
  assert.match(r.titulo,/Qual destes/);
  assert.equal(r.indicadores.length,0);assert.equal(r.perguntas.length,2);
  assert.ok(linhas(pergunta(r.perguntas[0])).every(x=>x.vendaId==='1'));
  const s=pergunta('Frederico un. 118');
  assert.match(s.titulo,/Melo/);
  assert.equal(pergunta('Comissão do Vinícius no Solar Norte').titulo,'Sem correspondência');
  assert.equal(pergunta('Comissão do Fredericco no Solar Norte').titulo,'Confira o nome');
});
test('Mantém o cliente do diálogo e o mês usa a data certa para cada série',()=>{
  const {pergunta}=carregar([venda(1),venda(2,'Fulano')]);
  const r=pergunta('Comissão do Frederico');
  const s=pergunta('E quanto falta receber?',{estado:r.estado,intencao:'pendentes'});
  assert.match(s.indicadores[2].valor,/1\.000,00/);
  const z=pergunta('E a previsão para janeiro?',{estado:s.estado,intencao:'previsao',mes:'2027-01'});
  assert.match(z.indicadores[0].valor,/400,00/);assert.match(z.indicadores[2].valor,/0,00/);
  const b=pergunta('E em outubro?',{estado:s.estado,mes:'2026-10',intencao:'recebidas'});
  assert.match(b.resumo,/Não encontrei baixa/);
  assert.match(pergunta('A receber da Solaris',{intencao:'pendentes'}).indicadores[0].valor,/1\.200,00/);
});
function fechamentoDeDezembro(data=hoje){
  const x=venda(1);
  x.linhas[1].dataRecebimento='2027-01-05';
  x.fechamentoRepasse={1:{mes:'2026-12',previsto:'2027-01-05'},2:{mes:'2026-12',previsto:'2027-01-20'}};
  const {t,pergunta}=carregar([x]);
  t.hoje=()=>data;
  return pergunta;
}
test('A receber usa o fechamento mensal e anual, sem antecipar a parcela não confirmada',()=>{
  const pergunta=fechamentoDeDezembro();
  for(const mes of ['2026-12','2026']){
    const r=pergunta('A receber',{intencao:'pendentes',mes});
    assert.match(r.indicadores[0].valor,/600,00/);
    assert.match(r.indicadores[1].valor,/300,00/);
    assert.equal(linhas(r).length,1);
    assert.match(linhas(r)[0].detalhe,/05\/01\/2027/);
    assert.match(r.nota,/fechamento/i);
    const abertas=pergunta('Comissões em aberto',{intencao:'pendentes',mes});
    assert.match(abertas.indicadores[2].valor,/600,00/);
    const geral=pergunta('Comissões',{mes});
    assert.match(geral.indicadores[0].valor,/2\.000,00/);
    assert.match(geral.indicadores[3].valor,/600,00/);
  }
  for(const mes of ['2027-01','2027']){
    assert.equal(linhas(pergunta('A receber',{intencao:'pendentes',mes})).length,0);
    const abertas=pergunta('Comissões em aberto',{intencao:'pendentes',mes});
    assert.equal(linhas(abertas).length,1);
    assert.equal(linhas(abertas)[0].idx,2);
  }
});
test('O fechamento não altera agenda, vencimentos, previsões, baixas nem atrasos',()=>{
  const pergunta=fechamentoDeDezembro();
  for(const texto of ['Agenda a receber','A receber com vencimento','A receber prevista','A receber dia 5']){
    const r=pergunta(texto,{intencao:'pendentes',mes:'2027-01'});
    assert.equal(linhas(r).length,1,texto);
    assert.equal(linhas(r)[0].idx,1);
  }
  const prev=pergunta('Previsão',{intencao:'previsao',mes:'2027-01'});
  assert.match(prev.indicadores[0].valor,/1\.000,00/);
  assert.match(prev.indicadores[2].valor,/300,00/);
  const baixas=pergunta('Recebidas',{intencao:'recebidas',mes:'2026-12'});
  assert.match(baixas.indicadores[0].valor,/2\.000,00/);
  const depois=fechamentoDeDezembro('2027-02-01');
  const atrasos=mes=>linhas(depois('Repasses em atraso',{intencao:'atrasos',mes,hoje:'2027-02-01'}));
  assert.equal(atrasos('2026-12').length,0);
  assert.equal(atrasos('2027-01').length,1);
});
test('Sem mês de fechamento, A receber mantém a referência da etapa',()=>{
  const {ctx,pergunta}=carregar([venda(1)]);
  const rs=ctx.RadarReceber.registrosIA();
  for(const mesRepasse of [undefined,'','2026-13']){
    ctx.RadarReceber.registrosIA=()=>rs.map(x=>({...x,mesRepasse}));
    assert.equal(linhas(pergunta('A receber',{intencao:'pendentes',mes:'2026-12'})).length,1);
  }
});
test('A receber no fechamento consulta repasses e preserva a conciliação do Caixa',async()=>{
  const x=venda(1);
  x.linhas[1].dataRecebimento='2027-01-05';
  x.fechamentoRepasse={1:{mes:'2026-12',previsto:'2027-01-05'}};
  const {ctx}=carregar([x]);
  ctx.RadarApp.estadoAssistente=()=>({pronto:true,nivel:'admin'});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','radar-consulta.js'),'utf8'),ctx);
  const {responder,planejar}=ctx.FortalConsulta;
  for(const pergunta of ['A receber no fechamento de dezembro de 2026','Comissões a receber no fechamento de 2026']){
    const r=await responder(pergunta);
    assert.equal(r.estado?.intencao,'pendentes',pergunta);
    assert.match(r.indicadores[0].valor,/600,00/);
    assert.match(linhas(r)[0].detalhe,/05\/01\/2027/);
  }
  assert.equal(planejar('Fechamento do Caixa de dezembro de 2026').intencao,'conciliacao');
  assert.equal(planejar('A receber em 05/01/2027').titulo,'Qual período?');
});
test('Data futura e ausência de data não entram no recebido mensal',()=>{
  const x=venda(1),y=venda(2,'Fulano');
  x.linhas[0].dataPago='';y.linhas[0].dataPago='2026-12-31';
  const {pergunta}=carregar([x,y]);
  const r=pergunta('Quanto recebemos?',{intencao:'recebidas',mes:'2026-12'});
  assert.match(r.resumo,/Não encontrei baixa/);assert.match(r.nota,/sem data/);assert.match(r.nota,/futura/);
  const geral=pergunta('Recebemos do Frederico?',{intencao:'recebidas'});
  assert.match(geral.nota,/baixa sem data/);
});
test('Entrada confirmada não quita comissão. Distrato preserva somente baixas',()=>{
  const x=venda(1),y=venda(2,'Fulano');
  x.linhas[0].pago=false;y.statusContrato='distrato';
  const {pergunta}=carregar([x,y]);
  const r=pergunta('Comissão do Frederico');
  assert.match(r.resumo,/Não encontrei baixa/);assert.match(JSON.stringify(r),/Entrada confirmada/);
  assert.match(pergunta('Comissão do Fulano').resumo,/distratado/);
  assert.match(pergunta('Entradas confirmadas',{intencao:'entrada'}).indicadores[0].valor,/4\.000,00/);
});
test('Ranking usa o mesmo VGV de vendas, inclusive distratos',()=>{
  const xs=[venda(1),{...venda(2,'Fulano'),statusContrato:'distrato'}];
  const {pergunta}=carregar(xs);
  const r=pergunta('VGV por corretor',{intencao:'corretores',mes:'2026-12'});
  assert.match(r.indicadores[0].valor,/200\.000,00/);assert.match(r.indicadores[1].valor,/100\.000,00/);
  assert.equal(linhas(r).length,1);
  assert.match(pergunta('Vendas da Marta',{intencao:'vendas'}).resumo,/2 vendas/);
});

test('Obra desconhecida e cliente desconhecido não viram um total parcial',()=>{
  const {pergunta}=carregar([venda(1),venda(2,'Francisca','Parque Verde')]);
  for(const q of ['Recebemos a comissão do Frederico do Solar Sul?', 'Recebemos a comissão do Frederico no Ibirapuera?', 'Comissão da Francisca no Solar Norte', 'Recebemos a comissão do Gustavo do Parque Verde?', 'Comissão de Frederico Alves no Solar Norte?']){
    assert.equal(pergunta(q,{intencao:'recebidas'}).titulo,'Sem correspondência',q);
  }
});
test('Cliente pagou, falta receber só soma o repasse confirmado',()=>{
  const x=venda(1),y=venda(2,'Francisca');
  y.linhas[1].dataRecebimento='2027-01-02';
  const {pergunta}=carregar([x,y]);
  const r=pergunta('Cliente pagou, falta receber',{intencao:'pendentes'});
  assert.equal(linhas(r).length,2);
  assert.match(r.indicadores[0].valor,/1\.200,00/);
  assert.match(r.resumo,/600,00.*atraso/);
  assert.ok(linhas(r).every(l=>l.nome.includes('Parcela 1')));
});
test('Repasse sem data de recebimento não ganha baixa pela entrada',()=>{
  const x=venda(1);
  x.linhas[0].pago=false;x.linhas[0].dataPago=null;
  const {pergunta}=carregar([x]);
  const r=pergunta('A receber',{intencao:'pendentes'});
  assert.match(r.indicadores[0].valor,/2\.600,00/);
  assert.match(r.secoes[1].linhas[0].detalhe,/Repasse sem data/);
});
test('O diálogo local mantém o contrato ao mudar de período ou situação',async()=>{
  const {ctx}=carregar([venda(1),venda(2,'Madalena Luz')]);
  ctx.RadarApp.estadoAssistente=()=>({pronto:true,nivel:'admin'});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','radar-consulta.js'),'utf8'),ctx);
  const consulta=ctx.FortalConsulta.responder;
  const r=await consulta('Já recebemos a comissão do Frederico no Solar Norte?');
  assert.match(r.resumo,/parcial/i);
  const z=await consulta('E quanto falta receber?',r.estado);
  assert.equal(z.estado.intencao,'pendentes');
  assert.match(z.indicadores[2].valor,/1\.000,00/);
  const a=await consulta('E em janeiro de 2027?',z.estado);
  assert.match(a.indicadores[2].valor,/400,00/);
  assert.match(a.resumo,/Restam .*400,00 em aberto.*200,00 para a Fortal/);
  assert.match(a.resumo,/dependem de confirmação/);
  const b=await consulta('Cliente pagou, falta receber');
  assert.match(b.indicadores[0].valor,/1\.200,00/);
});
test('Uma entrada paga não torna os repasses seguintes exigíveis',()=>{
  const x=venda(1),y=venda(2,'Madalena Luz');
  y.linhas[0].pago=false;y.linhas[0].dataRecebimento='2027-01-15';
  const {pergunta}=carregar([x,y]);
  const r=pergunta('Cliente pagou a entrada, falta receber comissão',{intencao:'pendentes'});
  assert.equal(linhas(r).length,1);assert.equal(linhas(r)[0].vendaId,'2');
  assert.match(r.indicadores[0].valor,/2\.000,00/);
});

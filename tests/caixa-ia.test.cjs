'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
global.RadarCaixaNucleo = require('../caixa.js');
global.RadarOpenFinance = require('../open-finance.js');
const {responder} = require('../radar-caixa-ia.js');
function mov(data,nome,valor,ajuste,tipo='Pix'){
  return {data,nome,valor:Math.abs(valor),ajuste,tipo,direcao:valor<0?'saida':'entrada'};
}
function base(){
  return {
    lancamentos:[
      mov('2026-11-20','Teste A',-100,'Marketing (Meta Ads)'),
      mov('2026-12-01','Receita A',1000,'Comissão de construtora'),
      mov('2026-12-01','Corretor A',-250,'Repasse a corretor'),
      mov('2026-12-02','Corretor A',50,'Devolução de corretor'),
      mov('2026-12-03','Teste A',-150.99,'Marketing (Meta Ads)'),
      mov('2026-12-03','Teste A',-150.99,'Marketing (Meta Ads)'),
      mov('2026-12-04','Teste B',-20.02,'Aluguel'),
      mov('2026-12-04','Teste C',2,'Reembolso e estorno'),
      mov('2026-12-05','Teste D',-80,'Sócios'),
      mov('2026-12-05','Teste D',10,'Sócios'),
      mov('2026-12-06','Teste E',-250,'Caixinha'),
      mov('2026-12-07','Teste E',20,'Caixinha'),
      mov('2026-12-08','Teste F',-50,'Entre contas da Fortal'),
      mov('2026-12-09','Teste G',-30),
      mov('2027-01-05','Teste F',700,'Comissão via parceiro')
    ],
    saldos:{'2026-11-30':100,'2026-12-09':200},
    config:{inicio:{data:'2026-11-01',saldo:200},fixos:[{n:'Teste B',dia:7}],caixinha:{data:'2026-11-30',saldo:200}}
  };
}
function ambiente(d=base(),n='admin',banco=null){
  const chamadas=[];
  const fonte={carregar:async()=>{chamadas.push('carregar');return d;},
    banco:async acao=>{chamadas.push(acao);return banco;}};
  global.RadarApp = {nivel:()=>n};
  global.claude = {use:async tipo=>{chamadas.push(tipo);return fonte;}};
  return {chamadas,fonte};
}
const pergunta=(intencao,opts={})=>responder({hoje:'2026-12-29',intencao,...opts});
const indicadores=r=>Object.fromEntries(r.indicadores.map(x=>[x.nome,x.valor.replace(/\s/g,'')]));
const bloco=(r,titulo)=>r.secoes.find(s=>s.titulo.startsWith(titulo))?.linhas;
test('Permissão é verificada antes de pedir qualquer dado e após cada leitura',async()=>{
  for(const n of ['corretor','',null,'outro']){
    const {chamadas}=ambiente(base(),n);
    const r=await pergunta('gastos');
    assert.deepEqual(chamadas,[]);
    assert.deepEqual(r.secoes,[]);
    assert.match(r.resumo,/exclusivo/);
  }
  const {fonte}=ambiente();
  fonte.carregar=async()=>{global.RadarApp.nivel=()=>null;return base();};
  assert.match((await pergunta('caixa')).resumo,/exclusivo/);
  ambiente(base(),'time',{estado:'negado'});
  assert.match((await pergunta('caixa')).resumo,/exclusivo/);
});
test('Sócio pode ler e conciliar sem escrita, nem iniciar sincronização',async()=>{
  const {chamadas}=ambiente(base(),'time');
  const r=await pergunta('conciliacao',{texto:'Conciliação de gastos do mês'});
  assert.deepEqual(chamadas,['caixa','carregar','consultar']);
  assert.deepEqual(indicadores(r),{'Saídas operacionais':'R$352,00','Créditos e ajustes':'R$2,00','Gastos líquidos':'R$350,00'});
  assert.equal(bloco(r,'Conferência')[0].valor,'Confere');
  assert.equal(bloco(r,'Coincidências').length,1);
  assert.equal(bloco(r,'A classificar').length,2);
  assert.equal(bloco(r,'Lançamentos').length,5);
  assert.match(bloco(r,'Por categoria')[0].nome,/Marketing/);
  assert.match(bloco(r,'Gastos líquidos · comparação')[2].valor,/250,00/);
  assert.match(r.nota,/Período em andamento/);
});
test('Lucro usa linhas do Caixa e exclui retiradas, caixinha e transferências',async()=>{
  ambiente();
  const r=await pergunta('lucro');
  assert.deepEqual(indicadores(r),{'Receita de intermediação':'R$1.000,00','Lucro bruto':'R$800,00','Gastos e ajustes':'R$350,00','Lucro operacional':'R$450,00'});
  const sec=bloco(r,'Da receita');
  assert.match(sec.find(l=>l.nome==='Após os sócios').valor,/380,00/);
  assert.match(sec.at(-1).valor,/100,00/);
  assert.match(r.resumo,/45%/);
});
test('Totais de conta e fixos usam as mesmas categorias do Caixa',async()=>{
  const dados=base();
  ambiente(dados);
  const r=await pergunta('caixa');
  const modelo=global.RadarCaixaNucleo.montar(dados,'2026-12-29');
  const esperado=global.RadarOpenFinance.resumo(modelo,2026,12);
  const valores=r.indicadores.map(i=>Math.round(100*Number(i.valor.replace(/[^0-9,-]/g,'').replace(',','.'))));
  assert.deepEqual(valores,[esperado.entradas,esperado.saidas,esperado.liquido,esperado.fixos]);
  const fixos=await pergunta('fixos');
  assert.equal(indicadores(fixos)['Fixos pagos'],'R$20,02');
  assert.equal(bloco(fixos,'Próximas datas')[0].valor,'07/01/2027');
});
test('Retiradas, repasses e aplicações descontam devoluções apenas na linha líquida',async()=>{
  ambiente();
  assert.deepEqual(indicadores(await pergunta('repasses')),{'Repasses pagos':'R$250,00','Devoluções':'R$50,00','Repasses líquidos':'R$200,00'});
  assert.deepEqual(indicadores(await pergunta('retiradas')),{'Retiradas':'R$80,00','Aportes dos sócios':'R$10,00','Retiradas líquidas':'R$70,00'});
  assert.deepEqual(indicadores(await pergunta('investimentos')),{'Aplicações':'R$250,00','Resgates':'R$20,00','Aplicação líquida':'R$230,00','Saldo estimado':'R$430,00'});
});
test('Ano, dados ausentes, termos e contexto de mês anterior',async()=>{
  ambiente();
  const ano=await pergunta('gastos',{escopo:'ano',mes:'2026-09'});
  assert.equal(indicadores(ano)['Gastos líquidos'],'R$450,00');
  assert.equal(bloco(ano,'Gastos líquidos por mês').length,2);
  assert.match(ano.nota,/sem lançamentos/);
  const r=await pergunta('gastos',{texto:'Quanto gastamos em marketing?'});
  assert.equal(indicadores(r)['Gastos líquidos'],'R$301,98');
  const p=await pergunta('gastos',{texto:'E no mês anterior?',estado:r.estado});
  assert.equal(p.estado.mes,'2026-11');
  assert.equal(indicadores(p)['Gastos líquidos'],'R$100,00');
  assert.equal((await pergunta('gastos',{termo:'categoria inexistente'})).indicadores.length,0);
  assert.equal((await pergunta('lucro',{mes:'2027-01'})).indicadores.length,0);
});
test('Open Finance elimina sobreposição com o extrato e exige conciliação posterior',async()=>{
  const b={estado:'pronto',saldo:0,lancamentos:[
    mov('2026-12-09','Teste G',-30),mov('2026-12-11','Teste OF',-5.50),mov('2026-12-31','Futuro',-34)
  ]};
  ambiente(base(),'admin',b);
  const r=await pergunta('conciliacao',{texto:'conciliar gastos'});
  assert.equal(indicadores(r)['Gastos líquidos'],'R$355,50');
  assert.equal(bloco(r,'Conferência')[0].valor,'Em aberto');
  assert.match(bloco(r,'Lançamentos')[0].detalhe,/Open Finance/);
  assert.match(r.nota,/Open Finance acrescentou 1/);
});
test('Conciliação aponta diferença, falta de saldo e indisponibilidade sem fabricar totais',async()=>{
  const d=base();d.saldos['2026-12-09']+=0.01;
  const {fonte}=ambiente(d);
  const r=await pergunta('conciliacao');
  assert.match(bloco(r,'Conferência')[0].valor,/0,01/);
  delete d.saldos['2026-12-09'];
  assert.equal(bloco(await pergunta('conciliacao'),'Conferência')[0].valor,'Em aberto');
  fonte.carregar=async()=>{throw Error('erro interno');};
  const falha=await pergunta('caixa');
  assert.equal(falha.indicadores.length,0);
  assert.doesNotMatch(falha.resumo,/erro interno/);
});
test('Gastos sem categoria mostram apenas saídas, incluindo A classificar',async()=>{
  const d=base();
  d.lancamentos.push(mov('2026-12-08','Teste entrada pendente',270));
  ambiente(d);
  const r=await pergunta('gastos',{texto:'Quais gastos estão sem categoria?'});
  assert.equal(indicadores(r)['Saídas a classificar'],'R$30,00');
  assert.equal(bloco(r,'Lançamentos').length,1);
  assert.match(bloco(r,'Lançamentos')[0].detalhe,/A classificar/);
  assert.doesNotMatch(JSON.stringify(r),/Teste entrada pendente/);
  const geral=await pergunta('gastos');
  assert.equal(indicadores(geral)['Gastos líquidos'],'R$80,00');
});
test('A consulta não abre a partir de uma sessão antiga salva em cache',async()=>{
  const {chamadas}=ambiente();
  global.RadarApp.estadoAssistente=()=>({pronto:false});
  assert.match((await pergunta('caixa')).resumo,/exclusivo/);
  assert.deepEqual(chamadas,[]);
});

/* Cenários fictícios, sem conta externa ou dados da empresa. */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const roteador=require('../radar-consulta.js');
const hoje='2026-12-29';
const planejar=(texto,ant)=>roteador.planejar(texto,ant,hoje);
const lista=[
  {id:'a',cliente:'Ciro Teste',construtora:'Sol Exemplo',unidade:'01'},
  {id:'b',cliente:'Ciro Teste',construtora:'Lua Exemplo',unidade:'05'},
  {id:'c',cliente:'Pessoa Beta',construtora:'Sol Exemplo',unidade:'08'}
];
global.RadarApp={nivel:()=>'time',estadoAssistente:()=>({pronto:true,nivel:'time',online:true})};
global.RadarTelas={hoje:()=>hoje,vendas:()=>lista};
global.RadarReceber={registrosIA:()=>lista.flatMap(s=>[
  {s,nome:'Repasse 1',sit:'recebido',com:500,pg:'2026-11-05',ref:'2026-11-05',p:{empresa:250,idx:0}},
  {s,nome:'Repasse 2',sit:'espera',com:400,pr:'2026-12-31',ref:'2026-12-31',p:{empresa:200,idx:1}}
])};
global.FortalComissoesIA=require('../radar-comissoes-ia.js');
global.RadarCaixaNucleo=require('../caixa.js');
global.RadarOpenFinance=require('../open-finance.js');
global.FortalCaixaIA=require('../radar-caixa-ia.js');
const dados=[
  ['Fornecedor Um',-250,'Aluguel'],['Meta',-120,'Marketing (Meta Ads)'],
  ['Pessoa Gama',-500,'Repasse a corretor'],['Corretor Um',-300,'Repasse a imobiliária parceira'],
  ['Conta Investimento',-220,'Caixinha'],['Construtora Três',3500,'Comissão de construtora']
];
let leituras=0;
global.claude={use:async()=>({carregar:async()=>{
  leituras++;
  return {lancamentos:['2026-11-12','2026-12-14'].flatMap(data=>dados.map(([nome,valor,ajuste])=>({
    nome,data,valor:Math.abs(valor),ajuste,direcao:valor<0?'saida':'entrada'
  }))),config:{fixos:[{n:'Fornecedor Um',dia:10}]}};
}})};
const resposta=(t,ant)=>roteador.responder(t,ant);
test('O nome Marco não pode virar uma soma de março para a obra inteira',()=>{
  assert.match(planejar('Recebemos a comissão do Marco do Sol Exemplo?').erro,/unidade/);
  assert.equal(planejar('Quanto recebemos em março?').mes,'2026-03');
});
test('Pergunta por cliente e projeto verifica somente a venda certa e mantém o recorte',async()=>{
  const inicio=leituras;
  for(const complemento of ['',' no banco']){
    const x=await resposta('Recebemos a comissão do Ciro do Sol Exemplo'+complemento+'?');
    assert.equal(x.origem,'comissoes');
    assert.match(x.resumo,/500,00/);
    assert.match(x.nota,/não comprovam/);
    assert.ok(x.secoes.flatMap(b=>b.linhas).every(l=>l.vendaId==='a'));
    const y=await resposta('E quanto falta receber?',x.estado);
    assert.match(y.resumo,/400,00/);
    assert.equal(y.estado.termo,x.estado.termo);
    const z=await resposta('E em novembro?',x.estado);
    assert.equal(z.estado.mes,'2026-11');
    assert.match(z.resumo,/500,00/);
  }
  assert.equal(leituras,inicio);
});
test('Conciliação permanece em gastos ao alterar só o período',async()=>{
  const x=await resposta('Conciliar gastos do mês');
  assert.match(x.resumo,/370,00/);
  assert.equal(x.estado.intencao,'conciliacao');
  const y=await resposta('E em novembro?',x.estado);
  assert.match(y.resumo,/370,00/);
  assert.equal(y.estado.mes,'2026-11');
  const z=await resposta('E o acumulado do ano?',x.estado);
  assert.match(z.resumo,/740,00/);
  const a=await resposta('Conferir o extrato do mês',x.estado);
  assert.match(a.resumo,/3\.500,00/);
});
test('Favorecidos, repasses, categorias e agenda preservam o recorte pedido',async()=>{
  for(const t of ['Quanto pagamos para os corretores?','Quanto pagamos de comissão aos corretores?','Quanto repassamos aos corretores?','Quanto pagamos para o corretor Pessoa Gama?']){
    const r=await resposta(t);
    assert.match(r.resumo,/500,00/,t);
  }
  assert.match((await resposta('Quanto pagamos aos parceiros?')).resumo,/300,00/);
  assert.match((await resposta('Quanto investimos em publicidade?')).resumo,/120,00/);
  assert.match((await resposta('Quanto gastamos com a Meta?')).resumo,/120,00/);
  assert.match((await resposta('Confira os gastos fixos')).resumo,/250,00/);
  assert.match((await resposta('Gastos por fornecedor em dezembro')).resumo,/370,00/);
  assert.equal(planejar('Qual foi o LL da empresa?').intencao,'lucro');
});
test('Períodos incompatíveis e pedidos sem relação com o Radar não geram totais',async()=>{
  const inicio=leituras;
  const ant={area:'caixa',intencao:'gastos',mes:'2026-11',escopo:'mes'};
  for(const t of ['E o futebol?', 'Qual a previsão do tempo?', 'Conte uma piada','Quem foi o rei da França?',
    'Gastos de 01/26 a 07/26','Gastos de 11/26 e 12/26','Gastos de janeiro até julho','Gastos dos últimos três meses',
    'Gastos em 13/26','Gastos em 2025 e 2026','Gastos do último trimestre','Gastos com aluguel e marketing','Gastos com aluguel, marketing','Previsão de caixa para janeiro?']){
    assert.ok(planejar(t,ant).erro,t);
    assert.equal((await resposta(t,ant)).indicadores,undefined,t);
  }
  assert.equal(leituras,inicio);
  assert.equal(planejar('Gastos em dezembro de 2026').mes,'2026-12');
  assert.equal(planejar('Gastos em 2026-03').mes,'2026-03');
  assert.equal(planejar('Gastos em 03/26').mes,'2026-03');
});

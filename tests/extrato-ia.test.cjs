// Linhas fictícias no formato lido pelo Caixa. Nenhum PDF ou serviço externo.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {comparar}=require('../radar-consulta.js');
const {lerLinhas,comIds}=require('../caixa.js');

async function extrato(saldo='80,00'){
  const r=lerLinhas([
    'EMPRESA EXEMPLO',
    '01 DE DEZEMBRO DE 2026 a 29 DE DEZEMBRO DE 2026',
    'Saldo inicial R$ 100,00','Saldo final do período R$ '+saldo,
    'Total de entradas R$ 20,00','Total de saídas R$ 40,00',
    '12 DEZ 2026 Total de entradas R$ 20,00',
    'Transferência recebida pelo Pix Cliente Exemplo R$ 20,00',
    'Total de saídas R$ 40,00',
    'Transferência enviada pelo Pix Loja Exemplo R$ 20,00',
    'Transferência enviada pelo Pix Loja Exemplo R$ 20,00',
    'Saldo do dia R$ 80,00'
  ]);
  await comIds(r.lancamentos);
  return r;
}

test('Dois pagamentos iguais no mesmo dia correspondem a duas ocorrências distintas',async()=>{
  const r=await extrato();
  assert.equal(r.conferencia.ok,true);
  assert.notEqual(r.lancamentos[1].id,r.lancamentos[2].id);
  const resultado=comparar(r,await extrato());
  assert.match(resultado.resumo,/3 de 3/);
  assert.deepEqual(resultado.secoes.map(s=>[s.titulo,s.linhas.length]),[['Correspondências exatas',3]]);
});

test('Separa a entrada sem par, a saída repetida e os itens exclusivos do Caixa sem alterar os dados',async()=>{
  const r=await extrato();
  const [entrada,saida]=r.lancamentos;
  const d={lancamentos:[saida,{...entrada,id:'outro'},{...saida,id:'anterior',data:'2026-11-30'}]};
  const original=structuredClone({r,d});
  const resultado=comparar(r,d);
  assert.match(resultado.resumo,/1 de 3/);
  assert.deepEqual(resultado.secoes.map(s=>[s.titulo,s.linhas.length]),[
    ['Somente no PDF',2],['Somente no Caixa importado',1],['Correspondências exatas',1]
  ]);
  assert.deepEqual(resultado.secoes[0].linhas.map(l=>l.valor.startsWith('-')),[false,true]);
  assert.deepEqual({r,d},original);
});

test('O mesmo identificador com valor, data ou direção divergente não confirma o lançamento',async()=>{
  const r=await extrato();
  for(const ajuste of [{valor:20.01},{direcao:'saida'},{data:'2026-12-13'}]){
    const d=await extrato();
    Object.assign(d.lancamentos[0],ajuste);
    const resultado=comparar(r,d);
    assert.match(resultado.resumo,/2 de 3/);
    assert.deepEqual(resultado.secoes.map(s=>s.linhas.length),[1,1,2]);
  }
});

test('A divergência de um centavo no saldo do PDF impede apresentar totais conciliados',async()=>{
  const r=await extrato('80,01');
  assert.equal(r.conferencia.ok,false);
  const resultado=comparar(r,await extrato());
  assert.equal(resultado.titulo,'Conferência incompleta');
  assert.equal(resultado.indicadores,undefined);
  assert.equal(resultado.secoes,undefined);
});

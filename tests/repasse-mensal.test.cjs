'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

// Somente scripts locais. Sem fetch, sessão, armazenamento ou acesso à produção.
const ctx = vm.createContext({
  window: {matchMedia: () => ({matches: false, addEventListener() {}})},
  document: {createElement: () => ({}), head: {appendChild() {}}},
  module: {exports: {}}
});
for (const file of ['painel.js', 'regras.js', 'receber.js', 'fortal-executivo.js']) {
  vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), ctx, {filename: file});
}
const {snapshot, model} = ctx.module.exports;
const {RadarReceber, RadarRegras} = ctx.window;
const hoje = '2026-12-28';
const reaisEmCentavos = v => Math.round(v * 100);

function parcela(idx, dataRecebimento, empresa, extra = {}) {
  return {
    idx, tipo: idx ? 'Parcela' : 'Entrada', dataRecebimento, empresa, comissao: empresa * 2,
    dataCliente: '2026-10-01', dataClientePagou: '2026-10-01', clientePagou: true, pago: false,
    status: dataRecebimento && dataRecebimento < hoje ? 'atrasado' : 'pendente', ...extra
  };
}
function venda(id, list, extra = {}) {
  const clientePagou = {};
  for (const p of list) {
    if (p.idx && p.clientePagou) clientePagou[p.idx] = {pago: true, data: p.dataClientePagou};
  }
  return {
    id, cliente: 'Teste ' + id, corretor: 'Equipe A', construtora: 'Obra A',
    entradaPaga: true, dataVenda: '2026-09-01', dataEntrada: '2026-10-01',
    clientePagou, list, ...extra
  };
}
function ler(...vendas) {
  const t = {
    hoje: () => hoje, vendas: () => vendas, config: () => ({}),
    motor: {schedule: s => ({
      list: s.list, distrato: s.statusContrato === 'distrato',
      total: s.list.reduce((a,p) => a + p.comissao, 0), restante: 0
    })}
  };
  return snapshot(t, RadarReceber, null, RadarRegras);
}
function conferir(m, fila, ids, emp, com = emp * 2) {
  const xs = m.lists[fila], resumo = m.summary[fila];
  assert.deepEqual(Array.from(xs, x => x.s.id).sort(), [...ids].sort(), fila + ' / contratos');
  assert.equal(resumo.lines, ids.length, fila + ' / linhas');
  assert.equal(resumo.n, new Set(ids).size, fila + ' / distintos');
  for (const [k, alvo] of Object.entries({emp, com})) {
    assert.equal(reaisEmCentavos(resumo[k]), reaisEmCentavos(alvo), fila + ' / ' + k);
    assert.equal(reaisEmCentavos(xs.reduce((s,x) => s + x[k], 0)), reaisEmCentavos(alvo), fila + ' / soma ' + k);
  }
}

test('mês e ano do repasse, e não da venda, da entrada ou do pagamento do cliente', () => {
  const dados = ler(
    venda('agora', [parcela(0, hoje, 4.33)]),
    venda('futuro', [parcela(0, '2027-07-31', 18.11)]),
    venda('outroAno', [parcela(0, '2027-12-10', 26.22)])
  );
  for (const [period, ids, valor] of [
    [undefined, ['agora'], 4.33], ['2026-09', [], 0], ['2026-10', [], 0],
    ['2027-07', ['futuro'], 18.11], ['2027-12', ['outroAno'], 26.22], ['2028-12', [], 0]
  ]) {
    const m = model(dados, {period});
    for (const k of ['pendente', 'confirmado', 'abertoMes']) conferir(m, k, ids, valor);
    conferir(m, 'aberto', ['agora','futuro','outroAno'], 48.66);
  }
});

test('parcelas de uma mesma fila futura são repartidas e recalculadas sem alterar o snapshot', () => {
  const p1 = parcela(1, '2027-07-31', 10.51);
  const p2 = parcela(2, '2027-12-01', 14.11, {comissao: 14.11});
  const p3 = parcela(3, '2027-12-31', 9.88);
  const dados = ler(venda('serie', [p3, p1, p2]));
  for (const [period, ps, emp, com] of [
    ['2027-07', [p1], 10.51, 21.02],
    ['2027-12', [p2, p3], 23.99, 33.87],
    ['2027-07', [p1], 10.51, 21.02]
  ]) {
    const m = model(dados, {period});
    for (const k of ['confirmado', 'pendente']) {
      conferir(m, k, ['serie'], emp, com);
      const x = m.lists[k][0];
      assert.deepEqual(Array.from(x.ps, p => p.idx), ps.map(p => p.idx));
      assert.equal(x.ref, ps[0].dataRecebimento);
      assert.equal(x.idx, ps[0].idx);
      assert.equal(m.lists.abertoMes.every(o => x.ps.includes(o.p)), true);
    }
    conferir(m, 'abertoMes', ps.map(() => 'serie'), emp, com);
    conferir(m, 'aberto', ['serie', 'serie', 'serie'], 34.50, 54.89);
  }
});

test('atrasos vencidos ficam em seu próprio mês e somam com repasses no prazo uma vez', () => {
  const dados = ler(venda('misto', [
    parcela(0, '2026-11-30', 2), parcela(1, '2026-12-01', 3),
    parcela(2, '2026-12-31', 7), parcela(3, '2027-01-01', 11)
  ]));
  const dez = model(dados);
  conferir(dez, 'atraso', ['misto'], 3);
  conferir(dez, 'confirmado', ['misto'], 7);
  conferir(dez, 'pendente', ['misto', 'misto'], 10);
  assert.equal(dez.lists.atraso[0].dias, 27);
  assert.equal(dez.lists.atraso[0].ref, '2026-12-01');
  assert.equal(dez.lists.atraso[0].idx, 1);
  const nov = model(dados, {period:'2026-11'});
  conferir(nov, 'pendente', ['misto'], 2);
  conferir(nov, 'atraso', ['misto'], 2);
  const jan = model(dados, {period:'2027-01'});
  conferir(jan, 'atraso', [], 0);
  conferir(jan, 'confirmado', ['misto'], 11);
  assert.equal(jan.lists.confirmado[0].idx, 3);
});

test('sem data fica separado, tanto em cronograma indefinido quanto em financiamento', () => {
  const dados = ler(
    venda('sem', [parcela(0, '', 8)]),
    venda('financ', [parcela(0, null, 4, {tipo: 'Financiamento'})]),
    venda('tem', [parcela(0, '2026-12-29', 17)])
  );
  for (const period of ['2026-12', '2027-01']) {
    const m = model(dados, {period}), atual = period === '2026-12';
    conferir(m, 'semdata', ['sem','financ'], 12);
    conferir(m, 'aberto', ['sem','financ','tem'], 29);
    for (const k of ['pendente','confirmado','abertoMes']) conferir(m, k, atual ? ['tem'] : [], atual ? 17 : 0);
  }
});

test('só o repasse confirmado pelo cliente e ainda sem baixa compõe A receber', () => {
  const d = '2026-12-30';
  const dados = ler(
    venda('confirmado', [parcela(1, d, 30)]),
    venda('pago', [parcela(0, '2026-11-22', 4, {pago:true, dataPago:'2026-12-02', status:'pago'})]),
    venda('entrada', [parcela(0, d, 1, {status:'aguardando',clientePagou:false})], {entradaPaga:false}),
    venda('aguarda', [parcela(1, d, 5, {clientePagou:false, dataCliente:'2026-12-29'})]),
    venda('automatico', [parcela(1, d, 6)], {clientePagou:{1:{pago:true,auto:true}}}),
    venda('programado', [parcela(2, d, 7, {programado:true,clientePagou:false,status:'programado'})])
  );
  const m = model(dados);
  conferir(m, 'pendente', ['confirmado'], 30);
  conferir(m, 'recebido', ['pago'], 4);
  conferir(m, 'abertoMes', ['confirmado','entrada','aguarda','automatico','programado'], 49);
  conferir(m, 'aberto', ['confirmado','entrada','aguarda','automatico','programado'], 49);
  conferir(m, 'programado', ['programado'], 7);
});

test('distratos, excluídos e comissões zeradas não entram na carteira. Filtros se combinam', () => {
  const ps = valor => [parcela(0, '2026-12-29', valor)];
  const dados = ler(
    venda('A', ps(1)), venda('B', ps(2), {corretor:'Equipe B'}),
    venda('C', ps(4), {construtora:'Obra B'}),
    venda('distrato', ps(8), {statusContrato:'distrato'}),
    venda('excluida', ps(16), {excluida:true}), venda('zero', ps(0))
  );
  for (const [filtros, ids, valor] of [
    [{}, ['A','B','C'], 7],
    [{broker:'Equipe A'}, ['A','C'], 5],
    [{builder:'Obra A'}, ['A','B'], 3],
    [{broker:'Equipe A',builder:'Obra A'}, ['A'], 1],
    [{broker:'Equipe B',builder:'Obra B'}, [], 0]
  ]) {
    const m = model(dados, filtros);
    for (const k of ['pendente','abertoMes','aberto']) conferir(m, k, ids, valor);
  }
});

test('a soma dos meses recupera cada parcela confirmada com data uma vez, inclusive no limite dos 30 dias', () => {
  // Entre os dias 27 e 28/01 a fila real muda de "prazo" para "depois".
  const datas = [
    '2026-11-30','2026-12-01','2026-12-27','2026-12-28','2026-12-31',
    '2027-01-01','2027-01-27','2027-01-28','2027-01-31','2027-02-01','2027-12-31'
  ];
  const ps = datas.map((d,i) => parcela(i, d, i + 1));
  const dados = ler(venda('serie', ps));
  let soma = 0;
  for (const period of new Set(datas.map(d => d.slice(0,7)))) {
    const m = model(dados, {period});
    const alvo = ps.filter(p => p.dataRecebimento.startsWith(period));
    const reais = alvo.reduce((a,p) => a + p.empresa, 0);
    const indices = Array.from(m.lists.pendente).flatMap(x => Array.from(x.ps, p => p.idx));
    assert.deepEqual(indices.sort((a,b) => a - b), alvo.map(p => p.idx), period);
    assert.equal(m.summary.pendente.n, 1);
    assert.equal(m.summary.pendente.emp, reais);
    assert.equal(m.summary.pendente.com, reais * 2);
    assert.equal(m.summary.atraso.emp + m.summary.confirmado.emp, reais);
    assert.equal(m.summary.abertoMes.emp, reais);
    assert.equal(m.summary.aberto.emp, 66);
    soma += m.summary.pendente.emp;
  }
  assert.equal(soma, 66);
});

/* node --test tests/radar-sincronia.test.cjs
   Adaptador de produção em VM. Só respostas fictícias, sem rede ou relógio real. */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const app = fs.readFileSync(require.resolve('../radar-app.js'), 'utf8');
const passo = () => new Promise(resolve => setImmediate(resolve));
const venda = valor => ({id:'v1', valor});
const lote = (rev, valor) => ({ok:true, completo:true, rev, vendas:[venda(valor)]});

async function ambiente(nivel='admin', cache=null) {
  const ls = new Map([['radar-app-codigo', 'teste'], ['radar-app-nivel', JSON.stringify({nivel})]]);
  if(cache) ls.set('radar-app-cache-v1', JSON.stringify(cache));
  const fila = [], timers = new Map(), eventos = {};
  let agora = new Date(2026, 11, 31, 23, 57).getTime(), poll, id=0, reloads=0;
  class Relogio extends Date {
    static now(){return agora;}
    constructor(...args){super(...(args.length ? args : [agora]));}
  }
  const ctx = {
    console, Event, Date:Relogio, navigator:{},
    location:{search:'',hash:'',reload:()=>reloads++},
    document:{head:{appendChild(){}},getElementById:()=>null,querySelector:()=>null,
      addEventListener(){},createElement:()=>({})},
    localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v),removeItem:k=>ls.delete(k)},
    setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},
    clearTimeout:key=>timers.delete(key),setInterval(fn){poll=fn;},clearInterval(){},
    addEventListener:(k,f)=>{eventos[k]=f;},dispatchEvent(){},
    fetch:(url,o)=>new Promise((resolve,reject)=>{
      fila.push({fn:url.split('/').pop(),desde:JSON.parse(o.body).p_desde,
        ok:r=>resolve({ok:true,text:async()=>JSON.stringify(r)}),offline:()=>reject(new Error('offline'))});
    })
  };
  ctx.window=ctx;
  vm.runInNewContext(app,ctx);
  const db=await ctx.claude.use('db');
  function chamada(fn='radar_dados'){
    const i=fila.findIndex(x=>x.fn===fn);
    assert.ok(i>=0,'Faltou a chamada '+fn);
    return fila.splice(i,1)[0];
  }
  async function disparar(ms){
    for(const [k,t] of [...timers]) if(t.ms<=ms && timers.delete(k)) t.fn();
    await passo();
  }
  async function iniciar(){
    chamada().ok(lote(1,10));await passo();
    if(nivel!=='corretor'){ chamada('radar_crm_vgv').ok({ok:true,itens:[]});await passo(); }
  }
  const doc=db.doc('vendas/v1');
  return {ctx,db,doc,ls,fila,chamada,disparar,iniciar,valor:async()=>(await doc.get()).data()?.valor,
    estado:ctx.RadarApp.estadoAssistente,poll:()=>poll(),avancar:ms=>{agora+=ms;},reloads:()=>reloads};
}

test('consulta anterior ao salvamento não desfaz a baixa confirmada', async ()=>{
  const a=await ambiente();await a.iniciar();
  a.poll();const antiga=a.chamada();
  const gravando=a.doc.update({valor:25});await passo();
  a.chamada('radar_venda_atualizar').ok({ok:true});await gravando;
  antiga.ok({rev:2,vendas:[venda(11)]});await passo();
  assert.equal(await a.valor(),25);
  await a.disparar(500);
  const nova=a.chamada();assert.equal(nova.desde,0);
  nova.ok(lote(3,25));await passo();
  assert.equal(await a.valor(),25);
  await a.disparar(2000);assert.equal(a.fila.length,0);
});

test('resposta no meio de duas gravações não avança o cursor e reconcilia uma vez',async()=>{
  const a=await ambiente();await a.iniciar();
  a.poll();const antiga=a.chamada();
  const v=a.doc.update({valor:20}), cfg=a.db.doc('config/geral').set({prazoEntrada:11});
  antiga.ok({rev:2,removidas:['v1'],geral:{prazoEntrada:9}});await passo();
  assert.equal(await a.valor(),20);
  await a.disparar(1500);assert.ok(!a.ls.has('radar-app-cache-v1'));
  a.chamada('radar_venda_atualizar').ok({ok:true});await v;await passo();
  await a.disparar(500);assert.deepEqual(a.fila.map(x=>x.fn),['radar_ajustes_salvar']);
  a.chamada('radar_ajustes_salvar').ok({ok:true});await cfg;
  await a.disparar(500);const r=a.chamada();assert.equal(r.desde,0);
  r.ok({...lote(4,20),geral:{prazoEntrada:11}});await passo();
  assert.equal((await a.db.doc('config/geral').get()).data().prazoEntrada,11);
  await a.disparar(2000);assert.equal(a.fila.length,0);
  a.poll();assert.equal(a.chamada().desde,4);
});

test('atualização completa pedida durante a incremental é preservada, sem repetição automática',async()=>{
  const a=await ambiente();await a.iniciar();
  a.poll();const r=a.chamada();assert.equal(r.desde,1);
  a.ctx.RadarApp.atualizar();a.ctx.RadarApp.atualizar();a.poll();
  r.ok({rev:2});await passo();await a.disparar(100);
  const nova=a.chamada();assert.equal(nova.desde,0);
  nova.ok(lote(3,13));await passo();await a.disparar(2000);
  assert.equal(await a.valor(),13);assert.equal(a.fila.length,0);
});

test('cache offline permanece utilizável e edição recusada volta ao valor anterior',async()=>{
  const a=await ambiente('admin',lote(4,15));
  a.chamada().offline();await passo();
  assert.equal(a.estado().pronto,false);assert.equal(a.estado().online,false);
  assert.equal(await a.valor(),15);
  const v=a.doc.update({valor:24});await passo();
  a.chamada('radar_venda_atualizar').offline();
  await assert.rejects(v,/Sem internet/);assert.equal(await a.valor(),15);
  await a.disparar(2000);assert.equal(a.fila.length,0);
  a.poll();const nova=a.chamada();assert.equal(nova.desde,0);
  nova.ok(lote(5,23));await passo();assert.equal(await a.valor(),23);
});

test('virada do ano redesenha os prazos mesmo sem alterações no banco',async()=>{
  const a=await ambiente('time');await a.iniciar();
  let dia='2026-12-31',n=0;
  a.ctx.RadarTelas={hoje:()=>dia};
  a.db.collection('vendas').onSnapshot(()=>{if(++n===2)dia='2027-01-01';});
  await a.disparar(0);a.avancar(4*60e3);a.poll();
  a.chamada().ok({rev:1});await passo();
  assert.equal(n,2);a.poll();a.chamada().ok({rev:1});await passo();assert.equal(n,2);
});

test('troca de perfil descarta resposta antiga, corretor não consulta CRM',async()=>{
  const a=await ambiente('corretor');await a.iniciar();
  assert.equal(a.fila.length,0);a.poll();
  a.chamada().ok({...lote(2,99),nivel:'admin'});await passo();
  assert.equal(a.reloads(),1);assert.equal(await a.valor(),10);
  const b=await ambiente('time');await b.iniciar();b.poll();
  b.ls.set('radar-app-codigo','outro-perfil');b.chamada().ok(lote(3,999));await passo();
  await b.disparar(2000);assert.equal(await b.valor(),10);assert.ok(!b.ls.has('radar-app-cache-v1'));
});

test('se a fila muda durante o cálculo de VGV, só a leitura nova atualiza os indicadores',async()=>{
  const a=await ambiente();await a.iniciar();
  a.avancar(11*60e3);a.poll();a.chamada().ok({rev:2,crm:1});await passo();
  const antiga=a.chamada('radar_crm_vgv');
  a.chamada('radar_crm_fila').ok({ok:true,itens:[{status:'pendente'}]});await passo();
  antiga.ok({ok:true,itens:[{id:'antiga'}]});await passo();
  assert.equal(a.ctx.RadarApp.vgv().itens.length,0);
  a.chamada('radar_crm_vgv').ok({ok:true,itens:[{id:'nova'}]});await passo();
  assert.equal(a.ctx.RadarApp.vgv().itens[0].id,'nova');
  await a.disparar(2000);assert.equal(a.fila.length,0);
});

test('gravação pendente nunca vai ao cache e falha preserva o estado anterior',async()=>{
  const a=await ambiente();await a.iniciar();
  const v=a.doc.update({valor:67});await passo();
  await a.disparar(1500);assert.ok(!a.ls.has('radar-app-cache-v1'));
  a.chamada('radar_venda_atualizar').ok({ok:false,erro:'dados_invalidos'});
  await assert.rejects(v,/recusados/);await a.disparar(2000);
  const cache=JSON.parse(a.ls.get('radar-app-cache-v1'));
  assert.equal(cache.vendas[0].valor,10);assert.equal(a.fila.length,0);
});

test('consulta inicial do CRM e VGV em paralelo não causa nova consulta em loop',async()=>{
  const a=await ambiente();a.chamada().ok({...lote(1,20),crm:0});await passo();
  a.chamada('radar_crm_fila').ok({ok:true,itens:[]});await passo();
  a.chamada('radar_crm_vgv').ok({ok:true,itens:[{id:'v2'}]});await passo();
  a.poll();a.chamada().ok({rev:1,crm:0});await passo();await a.disparar(2000);
  assert.equal(a.ctx.RadarApp.vgv().itens[0].id,'v2');assert.equal(a.fila.length,0);
});

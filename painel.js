/* Radar de Comissões · Painel no alto da Visão geral, no visual de pregão (etapa 2 do Radar novo)
   1. Faixa das construtoras: quanto falta receber de cada uma e quantos pagamentos passaram do prazo.
   2. Abas: o mês corrente, os três seguintes e o ano.
   3. No mês: "Fortal recebe" (o cliente já pagou e a construtora ainda não), o que vai para os corretores, as parcelas e
      as entradas em aberto e o atrasado hoje; cada número abre a lista dele e o "Abrir" de cada linha leva para a venda.
      Embaixo, o mês dia a dia (entrou, atrasado e no prazo), o que cai esta semana e as vendas do mês até hoje.
   4. No ano: o que entrou pelo Radar mês a mês e, para quem vê o Caixa, para onde foi o dinheiro pelo extrato.
   5. Sempre: quem está atrasando, quanto cada uma costuma levar e a comissão à vista ou parcelada por mês de venda.
   Regras: certo = o cliente já pagou (entrada paga ou parcela confirmada) ou é cronograma da venda com entrada paga;
   atrasado = certo com prazo antes de hoje e sem baixa. Só dono e sócios veem. Contas do mesmo motor das telas
   (RadarTelas.motor) e do caixa (RadarCaixaNucleo). O Painel fica escuro (pregão) até o visual chegar às outras telas. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nz = t => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const telas = () => window.RadarTelas || null;
const nivel = () => (window.RadarApp && typeof window.RadarApp.nivel === 'function') ? window.RadarApp.nivel() : null;

const BRL0 = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0});
const R0 = v => { const n = Math.round(v || 0) || 0; return (n < 0 ? '−' : '') + BRL0.format(Math.abs(n)); };
const curto = v => { const a = Math.abs(v || 0), sn = v < 0 ? '−' : ''; if(a >= 1e6) return sn + 'R$ ' + (a / 1e6).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' mi'; if(a >= 1e4) return sn + 'R$ ' + Math.round(a / 1e3).toLocaleString('pt-BR') + ' mil'; return sn + BRL0.format(Math.round(a)); };
const pl = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const pd = s => { if(!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const dias = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const dm = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '–';
const dmy = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '–';
const ultimo = (y, m) => new Date(y, m, 0).getDate();
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// o domingo desta semana (a semana vai de segunda a domingo; no domingo, o próprio dia)
const domingo = s => { const d = pd(s); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return iso(d); };
// o que fica na empresa: a comissão menos a parte do corretor (o % do cadastro dele; gestor 0%)
function parteEmp(m, s, c){ const pc = m.pctCorretor ? m.pctCorretor(s) : (m.isCeo(s.corretor) ? 0 : 50);
  return pc === 50 ? c / 2 : pc === 0 ? c : c * (100 - pc) / 100; }

/* ---------- vendas do período (pela data da venda) ---------- */
function vendasDe(t, a, b){
  const m = t.motor; const r = {vgv: 0, n: 0, un: 0, com: 0, emp: 0, dn: 0, dvgv: 0};
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const d = String(s.dataVenda || s.dataEntrada || '');
    if(!d || d < a || d > b) continue;
    if(!m.isActive(s)){ r.dn++; r.dvgv += Number(s.valorImovel) || 0; continue; }
    const c = Number(m.schedule(s).total) || 0;
    r.n++; r.un += Number(m.nUnits(s)) || 1; r.vgv += Number(s.valorImovel) || 0; r.com += c; r.emp += parteEmp(m, s, c);
  }
  return r;
}

/* ---------- comissão gerada pelas vendas do ano (pela data da venda) ---------- */
// bruta: a comissão de cada venda. Líquida: o que fica na Fortal (a venda de gestor inteira; nas dos corretores, o que sobra da % de cada um)
function geradaAno(t, ano){
  const m = t.motor, A = String(ano);
  const g = {n: 0, vgv: 0, com: 0, emp: 0, dn: 0, ges: {n: 0, com: 0, por: {}}, cor: {n: 0, com: 0, emp: 0, pcs: []}, mes: Array.from({length: 12}, () => ({n: 0, com: 0, emp: 0, ges: 0}))};
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const d = String(s.dataVenda || s.dataEntrada || '');
    if(!d.startsWith(A)) continue;
    if(!m.isActive(s)){ g.dn++; continue; }
    const c = Number(m.schedule(s).total) || 0, e = parteEmp(m, s, c), ceo = m.isCeo(s.corretor), x = g.mes[+d.slice(5, 7) - 1];
    g.n++; g.vgv += Number(s.valorImovel) || 0; g.com += c; g.emp += e;
    if(ceo){ g.ges.n++; g.ges.com += c; g.ges.por[s.corretor] = (g.ges.por[s.corretor] || 0) + c; }
    else { g.cor.n++; g.cor.com += c; g.cor.emp += e; const pc = m.pctCorretor ? m.pctCorretor(s) : 50; if(!g.cor.pcs.includes(pc)) g.cor.pcs.push(pc); }
    if(x){ x.n++; x.com += c; x.emp += e; if(ceo) x.ges += c; }
  }
  return g;
}

/* ---------- lançamentos de todas as vendas fora da lixeira ---------- */
function lancamentos(t){
  const m = t.motor, out = [];
  for(const s of (t.vendas() || [])){ if(!s || s.excluida) continue; for(const p of m.schedule(s).list) out.push({s, p}); }
  return out;
}
// o mês corrente e os três seguintes
function meses(hoje){
  const y = +hoje.slice(0, 4), m = +hoje.slice(5, 7);
  return [0, 1, 2, 3].map(i => { const d = new Date(y, m - 1 + i, 1), a = d.getFullYear(), mm = d.getMonth() + 1;
    return {k: `${a}-${String(mm).padStart(2, '0')}`, rot: `${MES3[mm - 1]}/${String(a).slice(2)}`, nome: MESES[mm - 1], titulo: `${cap(MESES[mm - 1])} de ${a}`, ano: a, mm, dias: ultimo(a, mm), atual: i === 0,
      fim: `${a}-${String(mm).padStart(2, '0')}-${String(ultimo(a, mm)).padStart(2, '0')}`}; });
}
// os números de um mês: no mês corrente, parcela e entrada em aberto contam também as que venceram antes
function doMes(L, M, hoje){
  const dentro = d => !!d && (M.atual ? d <= M.fim : d.startsWith(M.k));
  const certo = [], antes = [], parc = [], ent = [], entrou = [];
  for(const x of L){
    const {s, p} = x;
    if(p.pago){ if(p.dataPago && p.dataPago.startsWith(M.k)) entrou.push(x); continue; }
    if(p.clientePagou && p.dataRecebimento && p.dataRecebimento.startsWith(M.k)) certo.push(x);
    // no mês corrente, o que atrasou de meses anteriores também falta receber
    if(M.atual && p.clientePagou && p.dataRecebimento && p.dataRecebimento < `${M.k}-01`) antes.push(x);
    if((p.idx > 0 || p.boleto) && (!p.programado || p.boleto) && !p.clientePagou && s.entradaPaga !== false && dentro(p.dataCliente)) parc.push(x);
    if(p.idx === 0 && s.entradaPaga === false && dentro(s.dataEntrada)) ent.push(x);
  }
  const soma = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const dd = {}; for(let i = 1; i <= M.dias; i++) dd[String(i).padStart(2, '0')] = {e: 0, a: 0, p: 0};
  entrou.forEach(x => { dd[x.p.dataPago.slice(8, 10)].e += x.p.comissao; });
  certo.forEach(x => { dd[x.p.dataRecebimento.slice(8, 10)][x.p.dataRecebimento < hoje ? 'a' : 'p'] += x.p.comissao; });
  const falta = [...antes, ...certo].sort((a, b) => a.p.dataRecebimento.localeCompare(b.p.dataRecebimento));
  const porCor = {}; falta.forEach(x => { if(x.p.corretor > 0.005 && !x.p.repassado) porCor[x.s.corretor || 'Sem corretor'] = (porCor[x.s.corretor || 'Sem corretor'] || 0) + x.p.corretor; });
  return {certo: falta, antes, antesEmp: soma(antes, x => x.p.empresa), parc: parc.sort((a, b) => a.p.dataCliente.localeCompare(b.p.dataCliente)),
    ent: ent.sort((a, b) => String(a.s.dataEntrada).localeCompare(String(b.s.dataEntrada))), entrou: entrou.sort((a, b) => b.p.dataPago.localeCompare(a.p.dataPago)),
    emp: soma(falta, x => x.p.empresa), cor: soma(falta, x => x.p.repassado ? 0 : x.p.corretor) /* o que já foi adiantado ao corretor não vai de novo para ele */, entrouEmp: soma(entrou, x => x.p.empresa),
    parcCli: soma(parc, x => x.p.valorCliente), parcCom: soma(parc, x => x.p.comissao),
    entCli: soma(ent, x => x.p.valorCliente), entCom: soma(ent, x => x.p.comissao), entEmp: soma(ent, x => x.p.empresa),
    dd, porCor: Object.entries(porCor).sort((a, b) => b[1] - a[1])};
}
// faixa: quanto falta receber de cada construtora (tudo o que ainda não teve baixa) e quantos atrasaram
function faixa(L){
  const F = new Map();
  for(const {s, p} of L){ if(p.pago) continue; const k = nz(s.construtora); if(!F.has(k)) F.set(k, {nome: s.construtora || 'Sem construtora', v: 0, n: 0}); const g = F.get(k); g.v += p.comissao; if(p.status === 'atrasado') g.n++; }
  return [...F.values()].filter(g => g.v > 0.005).sort((a, b) => b.v - a.v || a.nome.localeCompare(b.nome));
}
// comissão à vista (um pagamento só, sem resto) ou parcelada, por mês de venda, nos 12 meses até o corrente
function vista(t, hoje){
  const m = t.motor, ks = [];
  for(let i = 11; i >= 0; i--){ const d = new Date(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1 - i, 1); ks.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  const R = Object.fromEntries(ks.map(k => [k, {k, n: 0, vista: 0, v: 0, vVista: 0}]));
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida || !m.isActive(s)) continue;
    const k = String(s.dataVenda || s.dataEntrada || '').slice(0, 7); if(!R[k]) continue;
    const sc = m.schedule(s), av = sc.list.length === 1 && !(sc.restante > 0.005);
    R[k].n++; R[k].v += sc.total || 0; if(av){ R[k].vista++; R[k].vVista += sc.total || 0; }
  }
  return ks.map(k => R[k]);
}
// o que entrou pelo Radar no ano, mês a mês: pela data da baixa (v, emp) e, à parte, o que está como recebido sem a
// data da baixa (as vendas da planilha antiga), no mês em que estava previsto (pv, pemp)
function anoRadar(L, ano){
  const r = Array.from({length: 12}, () => ({v: 0, emp: 0, pv: 0, pemp: 0})), a = String(ano);
  for(const {s, p} of L){
    if(!p.pago) continue;
    if(p.dataPago){ if(p.dataPago.startsWith(a)){ const i = +p.dataPago.slice(5, 7) - 1; r[i].v += p.comissao; r[i].emp += p.empresa; } continue; }
    const d = String(p.dataRecebimento || p.dataCliente || s.dataEntrada || s.dataVenda || '');
    if(d.startsWith(a)){ const i = +d.slice(5, 7) - 1; r[i].pv += p.comissao; r[i].pemp += p.empresa; }
  }
  return r;
}

/* ---------- prazos: quem está atrasando e quanto cada uma costuma levar ---------- */
// atrasando: lançamentos em "atrasado" (passou do prazo da construtora sem baixa), por construtora, do maior valor ao menor.
// costume: dias entre o cliente pagar e a baixa, nos recebimentos com data desde 01/09/2026 (ou dos últimos 183 dias,
// o que for mais recente), fora cronograma da construtora. Data do cliente: a da entrada; na parcela, a confirmada em
// "Cliente pagou" ou a do contrato. Sem data do cliente ou com diferença negativa, fica de fora.
const INICIO_COSTUME = '2026-09-01';
const mediana = xs => { const v = [...xs].sort((a, b) => a - b), i = v.length >> 1; return v.length % 2 ? v[i] : Math.ceil((v[i - 1] + v[i]) / 2); };
function prazos(t){
  const hoje = t.hoje(), m = t.motor;
  const inicio = [INICIO_COSTUME, addD(hoje, -183)].sort().pop();
  const atr = new Map(), cos = new Map();
  const grupo = (mapa, nome) => { const k = nz(nome); if(!mapa.has(k)) mapa.set(k, {nome: nome || 'Sem construtora', itens: []}); return mapa.get(k); };
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    for(const p of m.schedule(s).list){
      if(!p.pago && p.status === 'atrasado') grupo(atr, s.construtora).itens.push({v: p.comissao, d: dias(p.dataRecebimento, hoje)});
      if(p.pago && p.dataPago && p.dataPago >= inicio && !p.programado){
        const cp = (s.clientePagou || {})[p.idx];
        const dc = p.idx === 0 ? (s.entradaPaga !== false ? s.dataEntrada : '') : ((cp && cp.pago && cp.data) || (s.dataPrimeiraParcela ? p.dataCliente : ''));
        if(!dc) continue;
        const d = dias(dc, p.dataPago);
        if(d >= 0) grupo(cos, s.construtora).itens.push(d);
      }
    }
  }
  const atrasando = [...atr.values()].map(g => ({nome: g.nome, n: g.itens.length, v: g.itens.reduce((a, x) => a + x.v, 0), dias: Math.max(...g.itens.map(x => x.d))}))
    .sort((a, b) => b.v - a.v || a.nome.localeCompare(b.nome));
  const costume = [...cos.values()].map(g => ({nome: g.nome, n: g.itens.length, metade: mediana(g.itens), ate7: Math.round(g.itens.filter(d => d <= 7).length / g.itens.length * 100)}))
    .sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
  return {atrasando, costume, inicio};
}

/* ---------- caixa (pelo extrato, mesmas regras da tela Caixa) ---------- */
const CX = {M: null, erro: '', pedindo: false, quando: 0, sem: false};
function lerCaixa(){
  if(CX.pedindo || CX.sem) return;
  if(CX.erro && Date.now() - CX.quando < 60e3) return;
  const cl = window.claude;
  if(!cl || typeof cl.use !== 'function' || !window.RadarCaixaNucleo){ CX.sem = true; return; }
  const t0 = telas(), hoje = t0 ? t0.hoje() : iso(new Date());
  const rc = window.RadarCaixa;
  if(rc && typeof rc.modelo === 'function'){
    // o mesmo modelo da tela Caixa: carrega uma vez e acompanha o que a tela atualizar
    CX.pedindo = true;
    Promise.resolve(cl.use('caixa')).then(f => f ? rc.modelo(f, hoje) : null).then(M => {
      CX.pedindo = false; CX.quando = Date.now();
      if(!M){ CX.sem = true; desenhar(); return; }
      CX.erro = '';
      if(M !== CX.M){ CX.M = M; desenhar(); }
    }).catch(e => { CX.pedindo = false; CX.quando = Date.now(); CX.erro = (e && e.message) || 'erro'; desenhar(); });
    return;
  }
  if(CX.M && Date.now() - CX.quando < 5 * 60e3) return;
  CX.pedindo = true;
  Promise.resolve(cl.use('caixa')).then(f => f ? f.carregar() : null).then(d => {
    CX.pedindo = false; CX.quando = Date.now();
    if(!d){ CX.sem = true; desenhar(); return; }
    CX.M = window.RadarCaixaNucleo.montar(d, hoje); CX.erro = '';
    desenhar();
  }).catch(e => { CX.pedindo = false; CX.quando = Date.now(); CX.erro = (e && e.message) || 'erro'; desenhar(); });
}

// para onde foi o dinheiro no ano, pelas linhas do resultado da tela Caixa (resultado() já devolve reais, com sinal)
function cascata(M, ano){
  const N = window.RadarCaixaNucleo; if(!N || !M || !M.lancs) return null;
  const Rr = N.resultado(M.lancs, ano, M.saldos, M.cfg && M.cfg.inicio);
  const T = pos => Rr.linhas[pos - 1] ? Rr.linhas[pos - 1].total : 0;
  const S = (a, b) => { let x = 0; for(let k = a; k <= b; k++) x += T(k); return x; };
  const liq = (Rr.linhas[9] ? Rr.linhas[9].v : Array(12).fill(0)).slice();
  return {linhas: [
    {l: 'entrou', rot: 'Comissão que entrou', v: T(6), t: 'pos'}, {l: 'corretores', rot: 'Corretores e parceiros', v: S(7, 9), t: 'neg'},
    {l: 'liquido', rot: 'Líquido da Fortal', v: T(10), t: 'sub'}, {l: 'marketing', rot: 'Marketing', v: T(11), t: 'neg'},
    {l: 'outros', rot: 'Outros custos', v: S(12, 21), t: 'neg'}, {l: 'resultado', rot: 'Resultado', v: T(22), t: 'sub'},
    {l: 'socios', rot: 'Retirada dos sócios', v: T(23), t: 'neg'}, {l: 'caixinha', rot: 'Guardado na caixinha', v: T(25), t: 'neg'}
  ], liq, comMov: Rr.comMov || []};
}

/* ---------- desenho ---------- */
const CSS_PAINEL = `
#raResumo.pg{--pg-bg:#070C16;--pg-pn:#0D1524;--pg-pn2:#0A111E;--pg-ln:#1F2B43;--pg-tx:#E8EEF9;--pg-tx2:#B4C0D6;--pg-mut:#8592AC;--pg-sel:#7FA8FF;--pg-selbg:#122039;--pg-hover:#111C30;
  --pg-verde:#16A34A;--pg-verde-t:#4ADE80;--pg-verm:#F05252;--pg-verm-t:#F87171;--pg-azul:#3B82F6;--pg-teal:#1FA79B;--pg-cinza:#5B6887;--pg-lar:#EA580C;--pg-hach:repeating-linear-gradient(135deg,#F05252 0 2px,#3A1418 2px 5px);--pg-verde-hach:repeating-linear-gradient(135deg,#22C55E 0 2px,#0F3320 2px 5px);
  --pg-mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  background:var(--pg-bg);color:var(--pg-tx);border-radius:18px;margin:0 0 22px;padding:0 0 22px;font-family:"Manrope",system-ui,sans-serif;font-size:14px;line-height:1.45;font-variant-numeric:tabular-nums;overflow:hidden;display:flex;flex-direction:column;gap:16px;color-scheme:dark}
#raResumo.pg > *:not(.pg-faixa){margin:0 22px}
:where(#raResumo) button{font:inherit;color:inherit;cursor:pointer;transition:background-color .15s ease-out,border-color .15s ease-out,color .15s ease-out}
#raResumo.pg button:focus-visible{outline:2px solid var(--pg-sel);outline-offset:2px}
#raResumo.pg h2,#raResumo.pg h3{font-family:"Manrope",system-ui,sans-serif;color:var(--pg-tx);margin:0}
#raResumo .pg-mono,#raResumo .v{font-family:var(--pg-mono)}
.pg-faixa{background:var(--pg-pn2);border-bottom:1px solid var(--pg-ln);overflow-x:auto}
.pg-faixa ul{list-style:none;margin:0;padding:0 10px;display:flex;white-space:nowrap}
.pg-faixa button{border:0;background:none;padding:11px 14px;display:flex;gap:10px;align-items:baseline;border-right:1px solid var(--pg-ln);min-height:44px}
.pg-faixa button:hover{background:var(--pg-hover)}
.pg-faixa .n{font-family:var(--pg-mono);font-weight:700;text-transform:uppercase;letter-spacing:.02em}
.pg-faixa .v{color:var(--pg-tx2)}
.pg-faixa .st{font-family:var(--pg-mono);font-weight:700;font-size:12.5px;color:var(--pg-verde-t)}
.pg-faixa .st.at{color:var(--pg-verm-t)}
.pg-topo{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:flex-end;justify-content:space-between}
.pg-topo h2{font-size:24px;font-weight:800}
.pg-topo p{margin:4px 0 0;color:var(--pg-mut)}
.pg-per{display:flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:10px;background:var(--pg-pn);border:1px solid var(--pg-ln)}
.pg-per button{min-height:40px;padding:0 14px;border:0;border-radius:8px;background:none;color:var(--pg-tx2);font-family:var(--pg-mono);font-weight:600}
.pg-per button:hover{background:var(--pg-hover)}
.pg-per button[aria-pressed="true"]{background:var(--pg-tx);color:var(--pg-bg);font-weight:800}
.pg-cards{display:flex;flex-wrap:wrap;gap:12px;align-items:stretch}
.pg-card{box-sizing:border-box;min-width:0;padding:16px;border-radius:12px;text-align:left;display:flex;flex-direction:column;gap:4px;justify-content:space-between;border:1px solid var(--pg-ln);background:var(--pg-pn)}
.pg-card:hover{background:var(--pg-hover)}
.pg-card[aria-pressed="true"]{border:2px solid var(--pg-sel);background:var(--pg-selbg);padding:15px}
.pg-card .r{color:var(--pg-tx2);font-weight:700}
.pg-card .v{font-size:28px;font-weight:700;line-height:1.15}
.pg-card .s{color:var(--pg-mut);font-size:13px}
.pg-big{flex:1.25 1 460px;gap:10px;justify-content:flex-start}
.pg-big .pg-bigt{font-weight:700;color:var(--pg-tx2)}
.pg-big .pg-bigt em{display:block;font-style:normal;font-weight:500;color:var(--pg-mut);font-size:12.5px;margin-top:2px}
.pg-card.pg-big:hover{background:var(--pg-pn)}
.pg-metades{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pg-metades.pg-uma{grid-template-columns:1fr}
.pg-meia{box-sizing:border-box;min-width:0;text-align:left;display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:10px;border:1px solid var(--pg-ln);background:var(--pg-pn2)}
.pg-meia:hover{background:var(--pg-hover)}
.pg-meia[aria-pressed="true"]{border:2px solid var(--pg-sel);background:var(--pg-selbg);padding:11px 13px}
.pg-meia .r{display:flex;align-items:center;gap:8px;font-weight:700;color:var(--pg-tx2)}
.pg-meia .r i{width:10px;height:10px;border-radius:3px;flex:none}
.pg-meia-entrou .r i{background:var(--pg-verde)}
.pg-meia-emp .r i{background:#16233B;border:1px solid #3A4E73}
.pg-meia .v{font-size:30px;font-weight:700;line-height:1.1;white-space:nowrap}
.pg-meia .s{color:var(--pg-mut);font-size:13px}
.pg-bar{display:flex;gap:2px;height:10px;margin-top:8px}
.pg-bar i{display:block;border-radius:4px;background:var(--pg-verde)}
.pg-bar b{display:block;flex:1 1 auto;border-radius:4px;background:#16233B}
.pg-big .pr{color:var(--pg-tx2);font-size:13px}
.pg-cotas{flex:2 1 520px;min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.pg-card.pg-atr{background:#140D12;border-color:#4A1D24}
.pg-card.pg-atr[aria-pressed="true"]{border-color:var(--pg-verm-t);background:#1E1016}
.pg-card.pg-atr .r,.pg-card.pg-atr .v{color:var(--pg-verm-t)}
.pg-quotes{display:flex;flex-wrap:wrap;gap:10px}
.pg-q{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;align-items:baseline;padding:10px 14px;border-radius:10px;border:1px solid var(--pg-ln);background:var(--pg-pn);text-align:left;min-height:44px;box-sizing:border-box;min-width:0}
button.pg-q:hover{background:var(--pg-hover)}
.pg-q .k{color:var(--pg-tx2);font-weight:600}
.pg-q .v{font-weight:700}
.pg-q .d{grid-column:1 / -1;color:var(--pg-mut);font-size:12.5px}
.pg-acao{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-acao > span{font-size:13px;font-weight:700;color:var(--pg-mut);margin-right:4px}
#raResumo .rp-av{border:1px solid var(--pg-ln);background:var(--pg-pn);border-radius:99px;padding:7px 14px;font-size:13px;font-weight:600;display:inline-flex;gap:8px;align-items:center;min-height:36px;text-align:left}
#raResumo .rp-av:hover{background:var(--pg-hover)}
#raResumo .rp-av i{width:8px;height:8px;border-radius:99px;flex:none;background:var(--c)}
.pg-pn{padding:18px 20px;border-radius:14px;background:var(--pg-pn);border:1px solid var(--pg-ln);display:flex;flex-direction:column;gap:12px;min-width:0}
.pg-h{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:baseline;justify-content:space-between}
.pg-h h3{font-size:16px;font-weight:700}
.pg-h p{margin:4px 0 0;color:var(--pg-tx2);max-width:110ch}
.pg-leg{display:flex;flex-wrap:wrap;gap:16px;color:var(--pg-tx2)}
.pg-leg span{display:flex;align-items:center;gap:6px}
.pg-leg i{width:12px;height:12px;border-radius:3px;display:inline-block}
.pg-dias{display:flex;gap:4px;align-items:flex-end;overflow-x:auto;padding-top:4px}
.pg-dias button{flex:1 0 22px;min-width:22px;padding:2px 0;border-radius:6px;border:1px solid transparent;background:none;display:flex;flex-direction:column;align-items:center;gap:4px}
.pg-dias button.hoje{border-color:#2C3C5C}
.pg-dias button[aria-pressed="true"]{border-color:var(--pg-sel);background:var(--pg-selbg)}
.pg-dias .col{height:130px;width:100%;max-width:18px;display:flex;flex-direction:column;justify-content:flex-end;gap:2px}
.pg-dias .col i{display:block;width:100%}
.pg-dias .col .p{background:var(--pg-azul);border-radius:3px 3px 0 0}
.pg-dias .col .a{background:var(--pg-hach)}
.pg-dias .col .e{background:var(--pg-verde)}
.pg-dias .col .z{height:2px;background:var(--pg-ln)}
.pg-dias .d{font-family:var(--pg-mono);font-size:12px;color:var(--pg-mut)}
.pg-dias button.hoje .d{color:var(--pg-tx);font-weight:700}
.pg-dtxt{margin:0;padding-top:10px;border-top:1px solid var(--pg-ln);color:var(--pg-tx2)}
.pg-lista{padding:0;overflow:hidden;gap:0}
.pg-lista .pg-h{padding:16px 20px 12px}
.pg-lista .pg-bts{display:flex;flex-wrap:wrap;gap:8px}
.pg-bt{min-height:36px;padding:0 12px;border-radius:8px;border:1px solid var(--pg-ln);background:var(--pg-pn2);color:var(--pg-sel);font-weight:700}
.pg-bt:hover{background:var(--pg-hover)}
#raResumo table{width:100%;min-width:0;border-collapse:collapse;font-size:13.5px}
#raResumo th{position:static;text-transform:none;letter-spacing:0;font-size:12.5px;font-weight:600;color:var(--pg-mut);background:var(--pg-pn);text-align:left;padding:8px;border-bottom:1px solid var(--pg-ln);white-space:nowrap}
#raResumo th.r{text-align:right}
#raResumo .pg-tw th.r,#raResumo .rp-tab th.r{font-family:"Manrope",system-ui,sans-serif;text-align:right}
#raResumo td{padding:9px 8px;border-bottom:0;border-top:1px solid var(--pg-ln);vertical-align:top;line-height:1.4}
#raResumo tbody tr:first-child td{border-top:0}
#raResumo tbody tr:hover td{background:var(--pg-hover)}
#raResumo .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.pg-tw{max-height:480px;overflow:auto;border-top:1px solid var(--pg-ln)}
#raResumo .pg-tw th{position:sticky;top:0;z-index:1}
#raResumo .pg-tw th:first-child,#raResumo .pg-tw td:first-child{padding-left:20px}
.pg-tw .r{text-align:right;font-family:var(--pg-mono);white-space:nowrap}
.pg-tw .dt{font-family:var(--pg-mono);white-space:nowrap}
.pg-tw .tg{font-size:12px;color:var(--pg-mut)}
.pg-tw .tg.at{color:var(--pg-verm-t)}
.pg-tw .tg.hj{color:var(--pg-verde-t)}
.pg-tw .cl{font-weight:700}
.pg-tw .vd{color:var(--pg-tx2)}
.pg-ab{min-height:34px;padding:0 12px;border-radius:8px;border:1px solid var(--pg-ln);background:none;color:var(--pg-sel);font-weight:700}
.pg-ab:hover{background:var(--pg-hover)}
.pg-vazio{margin:0;padding:14px 20px 18px;border-top:1px solid var(--pg-ln);color:var(--pg-mut)}
.pg-dupla{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);gap:14px;align-items:start}
#raResumo .rp-bloco{padding:16px 18px;border-radius:14px;background:var(--pg-pn);border:1px solid var(--pg-ln);min-width:0}
#raResumo .rp-bloco h3{font-size:15px;font-weight:700;margin:0 0 8px}
#raResumo .rp-atrasando h3{color:var(--pg-verm-t)}
#raResumo .rp-kv{width:100%;border:0;border-top:1px solid var(--pg-ln);background:none;padding:10px 4px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;text-align:left;min-height:44px}
#raResumo .rp-kv:first-of-type{border-top:0}
#raResumo .rp-kv:hover{background:var(--pg-hover)}
#raResumo .rp-kv .k{font-weight:700}
#raResumo .rp-kv .v{font-weight:700;color:var(--pg-verm-t);text-align:right}
#raResumo .rp-kv .d{grid-column:1 / -1;color:var(--pg-mut);font-size:12.5px}
#raResumo .rp-vazio{font-size:13px;color:var(--pg-mut);margin:4px 0}
#raResumo .rp-tw{overflow-x:auto}
#raResumo .rp-tab{width:100%;border-collapse:collapse;font-size:13px}
#raResumo .rp-tab th{font-size:12px;font-weight:600;color:var(--pg-mut);text-align:left;padding:6px 8px;border-bottom:1px solid var(--pg-ln);white-space:nowrap}
#raResumo .rp-tab td{padding:8px;border-top:1px solid var(--pg-ln)}
#raResumo .rp-tab tr:first-child td{border-top:0}
#raResumo .rp-tab .r{text-align:right;white-space:nowrap;font-family:var(--pg-mono)}
#raResumo .rp-tab td:last-child{white-space:nowrap}
#raResumo .rp-tab .cel{display:none}
#raResumo .rp-nota{font-size:12px;color:var(--pg-mut);margin:8px 0 0;line-height:1.4}
.pg-barras{display:flex;gap:6px;align-items:flex-end;overflow-x:auto;padding-top:6px}
.pg-barras button{flex:1 0 56px;padding:6px 2px;border-radius:10px;border:1px solid transparent;background:none;display:flex;flex-direction:column;align-items:center;gap:6px}
.pg-barras button[aria-pressed="true"]{border-color:var(--pg-sel);background:var(--pg-selbg)}
.pg-barras .pc{font-family:var(--pg-mono);font-size:12px;font-weight:700}
.pg-barras .col{height:120px;width:22px;display:flex;flex-direction:column;justify-content:flex-end;gap:2px}
.pg-barras .col i{display:block;width:22px}
.pg-barras .m{font-family:var(--pg-mono);font-size:12px;color:var(--pg-mut)}
.pg-barras button.hoje .m{color:var(--pg-tx);font-weight:700}
.pg-txt{margin:0;padding-top:10px;border-top:1px solid var(--pg-ln);color:var(--pg-tx2)}
.pg-cascata{display:flex;flex-direction:column;gap:6px}
.pg-cascata div{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center}
.pg-cascata .rot{flex:0 0 200px;font-weight:700}
.pg-cascata .neg .rot{font-weight:500;color:var(--pg-tx2)}
.pg-cascata .trilho{flex:1 1 260px;display:flex;height:16px;min-width:120px}
.pg-cascata .trilho i{display:block;height:16px;border-radius:3px}
.pg-cascata .val{flex:0 0 140px;text-align:right;font-family:var(--pg-mono);font-weight:700}
.pg-cascata .neg .val{color:var(--pg-verm-t)}
.pg-ger2{display:flex;flex-wrap:wrap;gap:16px 48px}
.pg-ger-n{flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:2px}
.pg-ger-n .r{color:var(--pg-tx2);font-weight:700}
.pg-ger-n .v{font-size:34px;font-weight:800;line-height:1.15;letter-spacing:-.01em}
.pg-ger-n .s{color:var(--pg-mut);font-size:13px}
.pg-ger-tr{display:flex;gap:2px;height:14px}
.pg-ger-tr i{display:block;height:14px;min-width:3px;border-radius:3px}
.pg-ger-de{display:flex;flex-direction:column}
.pg-ger-de > div{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--pg-ln)}
.pg-ger-de > div:first-child{border-top:0;padding-top:0}
.pg-ger-de i{flex:0 0 12px;height:12px;border-radius:3px}
.pg-ger-de .rot{flex:1 1 auto;min-width:0;font-weight:700}
.pg-ger-de small{display:block;font-weight:500;font-size:13px;color:var(--pg-mut)}
.pg-ger-de b{font-family:var(--pg-mono);white-space:nowrap}
.pg-ger-m .it{flex:1 0 56px;padding:6px 2px;display:flex;flex-direction:column;align-items:center;gap:6px}
.pg-ger-m .it.hoje .m{color:var(--pg-tx);font-weight:700}
.pg-ger-m .f{font-family:var(--pg-mono);font-size:12px;color:var(--pg-tx2)}
@media (max-width:820px){ .pg-ger-n .v{font-size:28px} }
@media (max-width:820px){
  #raResumo.pg > *:not(.pg-faixa){margin:0 12px}
  #raResumo.pg{border-radius:14px}
  .pg-meia .v{font-size:22px}
  .pg-meia{padding:10px 11px}
  .pg-meia[aria-pressed="true"]{padding:9px 10px}
  .pg-dupla{grid-template-columns:minmax(0,1fr)}
  #raResumo .rp-tab thead{display:none}
  #raResumo .rp-tab td:not(:first-child){display:none}
  #raResumo .rp-tab td:first-child{font-weight:700;padding:9px 2px}
  #raResumo .rp-tab .cel{display:block;font-size:12.5px;font-weight:400;color:var(--pg-tx2);margin-top:2px;line-height:1.4}
  .pg-cascata .rot{flex:1 1 100%}
  .pg-cascata .val{flex:1 1 auto}
  .pg-ab,.pg-bt{min-height:44px}
  .pg-acao{flex-direction:column;align-items:stretch}
  #raResumo .rp-av{border-radius:12px;min-height:44px}
  .pg-per{flex-wrap:nowrap;overflow-x:auto;gap:2px}
  .pg-per button{flex:1 0 auto;padding:0 6px;font-size:12.5px}
  .pg-q{flex:1 1 100%}
  /* lista: cada lançamento vira um bloco, com os valores à direita */
  .pg-tw{max-height:none}
  #raResumo .pg-tw table,#raResumo .pg-tw tbody{display:block}
  #raResumo .pg-tw thead{display:none}
  #raResumo .pg-tw tr{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"cl fo" "dt cm" "vd ab" "co ab";gap:2px 12px;padding:12px 16px;border-top:1px solid var(--pg-ln)}
  #raResumo .pg-tw tbody tr:first-child{border-top:0}
  #raResumo .pg-tw td{border:0;padding:0}
  #raResumo .pg-tw td:first-child{padding-left:0}
  #raResumo .pg-tw td:nth-child(1){grid-area:dt}
  #raResumo .pg-tw td:nth-child(2){grid-area:cl}
  #raResumo .pg-tw td:nth-child(3){grid-area:vd}
  #raResumo .pg-tw td:nth-child(4){grid-area:co;color:var(--pg-mut)}
  #raResumo .pg-tw td:nth-child(5){grid-area:cm;color:var(--pg-tx2);font-size:12.5px}
  #raResumo .pg-tw td:nth-child(6){grid-area:fo;font-weight:700}
  #raResumo .pg-tw td:nth-child(7){grid-area:ab;align-self:end;justify-self:end}
  #raResumo .pg-tw td[data-r]::before{content:attr(data-r) " ";font-family:"Manrope",system-ui,sans-serif;font-weight:500;color:var(--pg-mut)}
  #raResumo .pg-tw .tg{display:inline;margin-left:6px}
  #raResumo .pg-tw tbody tr:hover td{background:none}
}
@media (prefers-reduced-motion: reduce){ :where(#raResumo) button{transition:none} }
body.rp-ativo #sec-overview > #cobranca,body.rp-ativo #sec-overview > #kpis,body.rp-ativo #sec-overview > #kpiStrip,body.rp-ativo #sec-overview > #raCrmCob{display:none!important}
`;
const estilo = document.createElement('style'); estilo.textContent = CSS_PAINEL; document.head.appendChild(estilo);
if(!document.querySelector('link[data-pg-fontes]')){
  const f = document.createElement('link'); f.rel = 'stylesheet'; f.dataset.pgFontes = '1';
  f.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@800&family=JetBrains+Mono:wght@500;600;700&display=swap';
  document.head.appendChild(f);
}

const ESTADO = {k: '', card: 'emp', dia: '', vm: ''};
const R$ = v => R0(v);

function cartao(card, extra, rot, v, s, html){
  return `<button type="button" class="pg-card${extra ? ' ' + extra : ''}" data-card="${card}" aria-pressed="${ESTADO.card === card}"><span class="r">${rot}</span><span class="v">${v}</span><span class="s">${s}</span>${html || ''}</button>`;
}
function tagPrazo(t, x, hoje){
  const {s, p} = x;
  if(p.dataRecebimento < hoje){ const n = dias(p.dataRecebimento, hoje); return `<div class="tg at">atrasada ${pl(n, 'dia', 'dias')}</div>`; }
  if(p.dataRecebimento === hoje) return '<div class="tg hj">prazo hoje</div>';
  const m = t.motor;
  return `<div class="tg">${esc(p.programado ? 'cronograma' : (m.regra && m.textoRegra ? m.textoRegra(m.regra(s.construtora)).toLowerCase() : ''))}</div>`;
}
const venda = s => esc([s.construtora, s.unidade ? 'un. ' + s.unidade : ''].filter(Boolean).join(' · '));
const abrir = x => `<button type="button" class="pg-ab" data-ir="venda:${esc(x.s.id)}:${x.p.idx}" aria-label="Abrir a venda de ${esc(x.s.cliente || 'cliente')}">Abrir</button>`;
const quando = d => { const x = pd(d); return x ? `${SEM[x.getDay()]} ${dm(d)}` : '–'; };

function lista(t, M, D, hoje, A){
  const c = ESTADO.card;
  let tit = '', sub = '', bts = '', cab = '', linhas = [];
  if(c === 'entrou'){
    tit = `O que já entrou em ${M.nome}`;
    sub = 'Recebimentos com baixa no mês, do mais recente para o mais antigo. Da Fortal: já sem a parte dos corretores.';
    cab = `<tr><th scope="col">Entrou em</th><th scope="col">Cliente</th><th scope="col">Venda</th><th scope="col">Corretor</th><th scope="col" class="r">Comissão</th><th scope="col" class="r">Da Fortal</th><th scope="col"><span class="sr">Abrir</span></th></tr>`;
    linhas = D.entrou.map(x => `<tr data-linha><td class="dt">${quando(x.p.dataPago)}</td><td class="cl">${esc(x.s.cliente || 'Sem nome')}</td><td class="vd">${venda(x.s)}</td><td>${esc(x.s.corretor || '')}</td><td class="r" data-r="Comissão">${R$(x.p.comissao)}</td><td class="r" data-r="Da Fortal">${R$(x.p.empresa)}</td><td>${abrir(x)}</td></tr>`);
  } else if(c === 'emp' || c === 'cor' || c === 'atr'){
    const base = c === 'atr' ? A : c === 'cor' ? D.certo.filter(x => x.p.corretor > 0.005).slice().sort((a, b) => String(a.s.corretor).localeCompare(String(b.s.corretor)) || a.p.dataRecebimento.localeCompare(b.p.dataRecebimento)) : D.certo;
    tit = c === 'atr' ? 'Atrasado hoje pelas construtoras' : c === 'cor' ? `Quanto cada corretor recebe em ${M.nome}` : M.atual ? `O que falta receber em ${M.nome}` : `Certo para ${M.nome}`;
    sub = c === 'atr' ? 'O cliente já pagou, o prazo da construtora passou e a comissão não entrou.' : c === 'cor' ? (D.porCor.length ? D.porCor.map(([n, v]) => `${esc(n)} ${R$(v)}`).join(', ') + '.' : '') : `O cliente já pagou e a construtora ainda não. Prazo: o "Como paga" de cada construtora, ou a data do cronograma da venda.${D.antes.length ? ' Os primeiros são atrasados de meses anteriores.' : ''}`;
    if(c === 'atr') bts = `<div class="pg-bts"><button type="button" class="pg-bt" data-ir="cobrancas">Cobrar as construtoras</button><button type="button" class="pg-bt" data-ir="atrasado">Ver em Recebimentos</button></div>`;
    cab = `<tr><th scope="col">Prazo</th><th scope="col">Cliente</th><th scope="col">Venda</th><th scope="col">Corretor</th><th scope="col" class="r">Comissão</th><th scope="col" class="r">${c === 'cor' ? 'Do corretor' : 'Da Fortal'}</th><th scope="col"><span class="sr">Abrir</span></th></tr>`;
    linhas = base.map(x => `<tr data-linha><td class="dt">${quando(x.p.dataRecebimento)}${tagPrazo(t, x, hoje)}</td><td class="cl">${esc(x.s.cliente || 'Sem nome')}</td><td class="vd">${venda(x.s)}</td><td>${esc(x.s.corretor || '')}</td><td class="r" data-r="Comissão">${R$(x.p.comissao)}</td><td class="r" data-r="${c === 'cor' ? 'Do corretor' : 'Da Fortal'}">${R$(c === 'cor' ? x.p.corretor : x.p.empresa)}</td><td>${abrir(x)}</td></tr>`);
  } else {
    const parc = c === 'parc', base = parc ? D.parc : D.ent;
    tit = parc ? `Parcelas dos clientes em ${M.nome}` : `Entradas dos clientes em ${M.nome}`;
    sub = parc ? 'Ainda sem pagamento confirmado. Quando o cliente pagar, a comissão passa para "Fortal recebe".' : 'A comissão de cada venda só anda quando o cliente paga a entrada.';
    bts = `<div class="pg-bts"><button type="button" class="pg-bt" data-ir="${parc ? 'cliente' : 'aguardando'}">Ver em Recebimentos</button></div>`;
    cab = `<tr><th scope="col">Vence em</th><th scope="col">Cliente</th><th scope="col">Venda</th><th scope="col">Corretor</th><th scope="col" class="r">${parc ? 'Parcela' : 'Entrada'}</th><th scope="col" class="r">${parc ? 'Comissão' : 'Libera'}</th><th scope="col"><span class="sr">Abrir</span></th></tr>`;
    linhas = base.map(x => { const d = parc ? x.p.dataCliente : x.s.dataEntrada; return `<tr data-linha><td class="dt">${quando(d)}${d < hoje ? '<div class="tg at">vencida</div>' : ''}</td><td class="cl">${esc(x.s.cliente || 'Sem nome')}</td><td class="vd">${venda(x.s)}</td><td>${esc(x.s.corretor || '')}</td><td class="r" data-r="${parc ? 'Parcela' : 'Entrada'}">${R$(x.p.valorCliente)}</td><td class="r" data-r="${parc ? 'Comissão' : 'Libera'}">${R$(x.p.comissao)}</td><td>${abrir(x)}</td></tr>`; });
  }
  return `<section class="pg-pn pg-lista" aria-label="${esc(tit)}"><div class="pg-h"><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${bts}</div>`
    + (linhas.length ? `<div class="pg-tw"><table><thead>${cab}</thead><tbody>${linhas.join('')}</tbody></table></div>` : `<p class="pg-vazio">Nada para mostrar em ${c === 'atr' ? 'atraso agora' : M.nome}.</p>`)
    + `</section>`;
}

// "Pede ação hoje": cobranças vencidas há mais de 30 dias e vendas do CRM esperando revisão (só o dono vê o CRM)
function acoes(L, hoje){
  const av = [];
  const v30 = L.filter(({p}) => !p.pago && ((p.status === 'atrasado' && p.dataRecebimento && dias(p.dataRecebimento, hoje) > 30) || (p.status === 'cliente' && p.dataCliente && dias(p.dataCliente, hoje) > 30)));
  if(v30.length) av.push(`<button type="button" class="rp-av" data-ir="cobrancas" style="--c:var(--pg-verm)"><i></i><span><b>${pl(v30.length, 'cobrança vencida', 'cobranças vencidas')}</b> há mais de 30 dias (${curto(v30.reduce((a, x) => a + x.p.comissao, 0))})</span></button>`);
  const crmN = numeroCrm(); crmVisto = crmN;
  if(crmN) av.push(`<button type="button" class="rp-av" data-ir="crm" style="--c:#F5B544"><i></i><span><b>${pl(crmN, 'venda do CRM', 'vendas do CRM')}</b> esperando revisão</span></button>`);
  return av.length ? `<div class="pg-acao" role="group" aria-label="Pede ação hoje"><span>Pede ação hoje</span>${av.join('')}</div>` : '';
}
// o número do botão do CRM chega depois do desenho e o app o repinta a cada atualização (20 s), mesmo igual:
// o Painel só se redesenha quando o número muda
let obsCrm = null, crmVisto = 0;
function numeroCrm(){ const b = nivel() === 'admin' ? $('raCrmN') : null; return b && !b.hidden ? parseInt(b.textContent, 10) || 0 : 0; }
function vigiarCrm(){
  if(obsCrm) return;
  const b = $('raCrmN'); if(!b) return;
  obsCrm = new MutationObserver(() => { const s = $('sec-overview'); if(s && s.classList.contains('active') && $('raResumo') && numeroCrm() !== crmVisto) desenhar(); });
  obsCrm.observe(b, {attributes: true, childList: true, characterData: true, subtree: true});
}

function textoDia(M, d, o){
  const x = new Date(M.ano, M.mm - 1, +d), tot = o.e + o.a + o.p;
  return `${SEM[x.getDay()]} ${d}/${String(M.mm).padStart(2, '0')}: ` + (tot ? [o.e ? `entrou ${R$(o.e)}` : '', o.a ? `atrasado ${R$(o.a)}` : '', o.p ? `no prazo ${R$(o.p)}` : ''].filter(Boolean).join(', ') : 'nada previsto');
}
function graficoMes(M, D, hoje){
  const ds = Array.from({length: M.dias}, (_, i) => String(i + 1).padStart(2, '0')), max = Math.max(1, ...ds.map(d => D.dd[d].e + D.dd[d].a + D.dd[d].p));
  const h = x => x ? Math.max(3, Math.round(x / max * 124)) : 0;
  const hj = M.atual ? hoje.slice(8, 10) : '';
  const tE = ds.reduce((a, d) => a + D.dd[d].e, 0), tA = ds.reduce((a, d) => a + D.dd[d].a, 0), tP = ds.reduce((a, d) => a + D.dd[d].p, 0);
  const bar = ds.map(d => { const o = D.dd[d], tot = o.e + o.a + o.p, sel = ESTADO.dia === d;
    return `<button type="button" data-dia="${d}" data-e="${o.e.toFixed(2)}" data-a="${o.a.toFixed(2)}" data-p="${o.p.toFixed(2)}" class="${d === hj ? 'hoje' : ''}" aria-pressed="${sel}" aria-label="${esc(textoDia(M, d, o))}"><span class="col" aria-hidden="true">${o.p ? `<i class="p" style="height:${h(o.p)}px"></i>` : ''}${o.a ? `<i class="a" style="height:${h(o.a)}px"></i>` : ''}${o.e ? `<i class="e" style="height:${h(o.e)}px"></i>` : ''}${tot ? '' : '<i class="z"></i>'}</span><span class="d">${d === hj ? 'hoje' : d}</span></button>`; }).join('');
  const txt = ESTADO.dia && D.dd[ESTADO.dia] ? textoDia(M, ESTADO.dia, D.dd[ESTADO.dia]) : `No mês: entrou ${R$(tE)}, atrasado ${R$(tA)}, no prazo ${R$(tP)}. Passe o mouse ou toque num dia.`;
  return `<section class="pg-pn" aria-label="${esc(M.titulo)}, dia a dia"><div class="pg-h"><h3>${esc(M.titulo)}, dia a dia <span style="font-weight:500;color:var(--pg-mut)">(comissão total, Fortal e corretores)</span></h3>`
    + `<div class="pg-leg"><span><i style="background:var(--pg-verde)"></i>Entrou</span><span><i style="background:var(--pg-hach)"></i>Atrasado</span><span><i style="background:var(--pg-azul)"></i>No prazo</span></div></div>`
    + `<div class="pg-dias">${bar}</div><p class="pg-dtxt" aria-live="polite">${txt}</p></section>`;
}

function blocoVista(V){
  const sel = V.find(x => x.k === ESTADO.vm) || [...V].reverse().find(x => x.n) || V[V.length - 1];
  const pc = x => x.n ? Math.round(x.vista / x.n * 100) : 0;
  const bar = V.map(x => { const a = x.n ? x.vista / x.n : 0, b = x.n ? 1 - a : 0, H = 112;
    return `<button type="button" data-mes="${x.k}" data-n="${x.n}" data-vista="${x.vista}" aria-pressed="${x === sel}" aria-label="${esc(`${cap(MESES[+x.k.slice(5, 7) - 1])} de ${x.k.slice(0, 4)}: ${x.vista} de ${x.n} vendas com a comissão à vista`)}"><span class="pc">${x.n ? pc(x) + '%' : '–'}</span><span class="col" aria-hidden="true">${b ? `<i style="height:${Math.round(b * H)}px;background:var(--pg-lar);border-radius:${a ? '3px 3px 0 0' : '3px 3px 0 0'}"></i>` : ''}${a ? `<i style="height:${Math.round(a * H)}px;background:var(--pg-azul);border-radius:${b ? '0' : '3px 3px 0 0'}"></i>` : ''}${x.n ? '' : '<i style="height:2px;background:var(--pg-ln)"></i>'}</span><span class="m">${MES3[+x.k.slice(5, 7) - 1]}/${x.k.slice(2, 4)}</span></button>`; }).join('');
  const nomeSel = `${cap(MESES[+sel.k.slice(5, 7) - 1])} de ${sel.k.slice(0, 4)}`;
  const txt = sel.n ? `${nomeSel}: ${sel.vista} de ${pl(sel.n, 'venda', 'vendas')} com a comissão à vista (${pc(sel)}%), ${sel.v ? Math.round(sel.vVista / sel.v * 100) : 0}% da comissão. Parceladas: ${sel.n - sel.vista}.` : `${nomeSel}: nenhuma venda.`;
  return `<section class="pg-pn pg-vista" aria-label="Comissão à vista ou parcelada, por mês de venda"><div class="pg-h"><div><h3>Comissão à vista ou parcelada, por mês de venda</h3><p>À vista: a comissão num pagamento só. Parcelada: dois pagamentos ou mais. O número em cima é a parte à vista.</p></div>`
    + `<div class="pg-leg"><span><i style="background:var(--pg-azul)"></i>À vista</span><span><i style="background:var(--pg-lar)"></i>Parcelada</span></div></div>`
    + `<div class="pg-barras">${bar}</div><p class="pg-txt" aria-live="polite">${txt}</p></section>`;
}

function blocoAno(t, L, hoje){
  const ano = +hoje.slice(0, 4), RA = anoRadar(L, ano), maxR = Math.max(1, ...RA.map(x => x.v + x.pv));
  const tot = RA.reduce((a, x) => a + x.v, 0), totEmp = RA.reduce((a, x) => a + x.emp, 0);
  const totP = RA.reduce((a, x) => a + x.pv, 0), totPE = RA.reduce((a, x) => a + x.pemp, 0), temP = totP > 0.005;
  const txtR = temP
    ? `Pela data da baixa: ${R$(tot)}, ${R$(totEmp)} da Fortal. Listrado: ${R$(totP)} marcados como recebidos sem a data da baixa, contados no mês em que estavam previstos. No ano: ${R$(tot + totP)}, ${R$(totEmp + totPE)} da Fortal.`
    : `Pela data da baixa de cada recebimento: ${R$(tot)} no ano, ${R$(totEmp)} da Fortal.`;
  const colR = x => { const t = x.v + x.pv; if(!(t > 0.005)) return '<i style="height:2px;background:var(--pg-ln)"></i>';
    const H = Math.max(3, Math.round(t / maxR * 112)), temV = x.v > 0.005, temPv = x.pv > 0.005, ambos = temV && temPv;
    const hp = !temPv ? 0 : ambos ? Math.max(2, Math.round(x.pv / t * H)) : H, hv = !temV ? 0 : ambos ? Math.max(2, H - hp - 2) : H;
    return (hp ? `<i class="prev" style="height:${hp}px;background:var(--pg-verde-hach);border-radius:3px 3px 0 0"></i>` : '')
      + (hv ? `<i style="height:${hv}px;background:var(--pg-verde);border-radius:${hp ? '0' : '3px 3px 0 0'}"></i>` : ''); };
  const ariaR = (i, x) => x.pv > 0.005 ? `${cap(MESES[i])}: entrou ${R$(x.v)} pela data da baixa e ${R$(x.pv)} sem data, pelo mês previsto; ${R$(x.emp + x.pemp)} da Fortal` : `${cap(MESES[i])}: entrou ${R$(x.v)}, ${R$(x.emp)} da Fortal`;
  const radar = `<section class="pg-pn pg-ano-radar" aria-label="Comissão que entrou pelo Radar em ${ano}"><div class="pg-h"><div><h3>Comissão que entrou em ${ano}, pelo Radar</h3><p>${txtR}</p></div>`
    + `<div class="pg-leg"><span><i style="background:var(--pg-verde)"></i>Entrou</span>${temP ? '<span><i style="background:var(--pg-verde-hach)"></i>Sem data da baixa, pelo mês previsto</span>' : ''}</div></div>`
    + `<div class="pg-barras">${RA.map((x, i) => `<button type="button" class="${i === +hoje.slice(5, 7) - 1 ? 'hoje' : ''}" data-mes="${ano}-${String(i + 1).padStart(2, '0')}" data-v="${x.v.toFixed(2)}" data-prev="${x.pv.toFixed(2)}" aria-label="${esc(ariaR(i, x))}"><span class="pc">${x.v + x.pv > 0.005 ? curto(x.v + x.pv).replace('R$ ', '') : '–'}</span><span class="col" aria-hidden="true">${colR(x)}</span><span class="m">${MES3[i]}</span></button>`).join('')}</div></section>`;
  let caixa = '';
  const M = CX.M;
  if(M){
    let C = null; try{ C = cascata(M, ano); }catch(e){ console.error(e); }
    if(C && !C.comMov.some(Boolean)){
      caixa = `<section class="pg-pn pg-semcx"><p style="margin:0;color:var(--pg-mut)">Ainda não tem extrato de ${ano} lançado na aba Caixa. Quando tiver, aparece aqui para onde foi o dinheiro.</p></section>`;
    } else if(C){
      const topo = Math.max(1, C.linhas[0].v); let nivelC = 0;
      const lin = C.linhas.map(x => { let ini, larg;
        if(x.t === 'pos' || x.t === 'sub'){ ini = 0; larg = Math.max(0, x.v); nivelC = x.v; } else { nivelC += x.v; ini = Math.max(0, nivelC); larg = Math.abs(x.v); }
        const fundo = x.t === 'neg' ? 'var(--pg-hach)' : x.t === 'sub' ? 'var(--pg-azul)' : 'var(--pg-verde)';
        return `<div class="${x.t === 'neg' ? 'neg' : ''}" data-linha="${x.l}" data-v="${x.v.toFixed(2)}"><span class="rot">${x.rot}</span><span class="trilho" aria-hidden="true"><i style="flex:0 0 ${(ini / topo * 100).toFixed(2)}%;background:none"></i><i style="flex:0 0 ${(Math.min(larg, topo) / topo * 100).toFixed(2)}%;background:${fundo}"></i></span><span class="val">${R$(x.v)}</span></div>`; }).join('');
      const ult = M.ultimoDia ? dmy(M.ultimoDia) : '';
      const maxL = Math.max(1, ...C.liq.map(v => Math.abs(v)));
      caixa = `<section class="pg-pn" aria-label="Para onde foi o dinheiro de ${ano}"><div class="pg-h"><div><h3>Para onde foi o dinheiro de ${ano}</h3><p>Pelo extrato do Nubank lançado na aba Caixa${ult ? `, até ${ult}` : ''}.</p></div></div><div class="pg-cascata">${lin}</div></section>`
        + `<section class="pg-pn" aria-label="Líquido da Fortal mês a mês"><div class="pg-h"><div><h3>Líquido da Fortal, mês a mês</h3><p>Comissão que entrou menos corretores e parceiros, pelo extrato.</p></div></div>`
        + `<div class="pg-barras">${C.liq.map((v, i) => `<button type="button" aria-label="${esc(`${cap(MESES[i])}: líquido ${R$(v)}`)}"><span class="pc">${C.comMov[i] ? curto(v).replace('R$ ', '') : '–'}</span><span class="col" aria-hidden="true">${C.comMov[i] && v ? `<i style="height:${Math.max(3, Math.round(Math.abs(v) / maxL * 112))}px;background:${v < 0 ? 'var(--pg-hach)' : 'var(--pg-azul)'};border-radius:3px 3px 0 0"></i>` : '<i style="height:2px;background:var(--pg-ln)"></i>'}</span><span class="m">${MES3[i]}</span></button>`).join('')}</div></section>`;
    }
  } else if(CX.erro){
    caixa = `<section class="pg-pn"><p style="margin:0;color:var(--pg-mut)">Não foi possível ler o Caixa agora. O que entrou pelo Radar está acima.</p></section>`;
  }
  // comissão gerada pelas vendas do ano: a bruta, a líquida (parte da Fortal), as médias e de onde a líquida vem
  const G = geradaAno(t, ano), nm = Math.max(1, +hoje.slice(5, 7));
  const pcd = (a, b, c) => b > 0.005 ? (a / b * 100).toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c}) + '%' : '–';
  let gerada;
  if(!G.n){
    gerada = `<section class="pg-pn pg-ano-ger" data-bruta="0.00" data-liquida="0.00" data-n="0" aria-label="Comissão gerada em ${ano}"><div class="pg-h"><div><h3>Comissão gerada em ${ano}</h3><p>Ainda não tem venda de ${ano} lançada no Radar.</p></div></div></section>`;
  } else {
    const corr = G.com - G.emp, maxG = Math.max(1, ...G.mes.map(x => x.com)), crmN = numeroCrm();
    const nomes = Object.entries(G.ges.por).sort((a, b) => b[1] - a[1]).map(x => esc(x[0]));
    const quem = !nomes.length ? 'gestores' : nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
    const pcs = G.cor.pcs.slice().sort((a, b) => b - a).map(p => String(p).replace('.', ',') + '%');
    const fatia = !pcs.length ? '' : pcs.length === 1 ? `; o corretor fica com ${pcs[0]}` : pcs.length === 2 ? `; o corretor fica com ${pcs[0]} ou ${pcs[1]}, conforme o cadastro` : `; o corretor fica com ${pcs[pcs.length - 1]} a ${pcs[0]}, conforme o cadastro`;
    const num = (k, rot, v, s) => `<div class="pg-ger-n ${k}"><span class="r">${rot}</span><span class="v">${R$(v)}</span><span class="s">${s}</span></div>`;
    const seg = (v, cor) => v > 0.005 ? `<i style="flex:${(v / G.com * 100).toFixed(2)} 1 0;background:${cor}"></i>` : '';
    const lin = (k, cor, rot, sub, v, n) => `<div data-grupo="${k}" data-v="${v.toFixed(2)}" data-n="${n}"><i style="background:${cor}" aria-hidden="true"></i><span class="rot">${rot}<small>${sub}</small></span><b>${R$(v)}</b></div>`;
    const colG = x => { if(!(x.com > 0.005)) return '<i style="height:2px;background:var(--pg-ln)"></i>';
      const H = Math.max(3, Math.round(x.com / maxG * 112)), ps = [[x.com - x.emp, 'var(--pg-cinza)'], [x.emp - x.ges, 'var(--pg-teal)'], [x.ges, 'var(--pg-azul)']].filter(p => p[0] > 0.005);
      const livre = Math.max(ps.length * 2, H - (ps.length - 1) * 2); let resto = livre;
      return ps.map((p, i) => { const h = i === ps.length - 1 ? Math.max(2, resto) : Math.max(2, Math.round(p[0] / x.com * livre)); resto -= h; return `<i style="height:${h}px;background:${p[1]};border-radius:${i ? '0' : '3px 3px 0 0'}"></i>`; }).join(''); };
    const mesG = G.mes.map((x, i) => { const rot = `${cap(MESES[i])}: ${pl(x.n, 'venda', 'vendas')}, comissão bruta ${R$(x.com)}, ${R$(x.emp)} da Fortal`;
      return `<div class="it${i === nm - 1 ? ' hoje' : ''}" data-gmes="${ano}-${String(i + 1).padStart(2, '0')}" data-bruta="${x.com.toFixed(2)}" data-emp="${x.emp.toFixed(2)}" role="img" aria-label="${esc(rot)}" title="${esc(rot)}"><span class="pc">${x.com > 0.005 ? curto(x.com).replace('R$ ', '') : '–'}</span><span class="col" aria-hidden="true">${colG(x)}</span><span class="m">${MES3[i]}</span><span class="f">${x.com > 0.005 ? curto(x.emp).replace('R$ ', '') : '–'}</span></div>`; }).join('');
    gerada = `<section class="pg-pn pg-ano-ger" data-bruta="${G.com.toFixed(2)}" data-liquida="${G.emp.toFixed(2)}" data-n="${G.n}" aria-label="Comissão gerada em ${ano}">`
      + `<div class="pg-h"><div><h3>Comissão gerada em ${ano}</h3><p>Pela data da venda, com a comissão de cada venda: ${pl(G.n, 'venda', 'vendas')} e ${R$(G.vgv)} de VGV.${G.dn ? ` ${pl(G.dn, 'distrato fica', 'distratos ficam')} de fora.` : ''}${crmN ? ` ${pl(crmN, 'venda do CRM espera', 'vendas do CRM esperam')} revisão: as novas entram aqui quando forem lançadas.` : ''}</p></div></div>`
      + `<div class="pg-ger2">${num('bruta', 'Comissão bruta', G.com, `Média de ${R$(G.com / nm)} por mês e de ${R$(G.com / G.n)} por venda. Dá ${pcd(G.com, G.vgv, 2)} do VGV.`)}${num('liq', 'Comissão líquida, a parte da Fortal', G.emp, `Média de ${R$(G.emp / nm)} por mês e de ${R$(G.emp / G.n)} por venda. É ${pcd(G.emp, G.com, 1)} da bruta.`)}</div>`
      + `<div class="pg-ger-tr" aria-hidden="true">${seg(G.ges.com, 'var(--pg-azul)')}${seg(G.cor.emp, 'var(--pg-teal)')}${seg(corr, 'var(--pg-cinza)')}</div>`
      + `<div class="pg-ger-de">${lin('gestores', 'var(--pg-azul)', `Vendas de ${quem}`, `${pl(G.ges.n, 'venda', 'vendas')}; a comissão inteira fica na Fortal`, G.ges.com, G.ges.n)}${lin('fortal', 'var(--pg-teal)', 'Parte da Fortal nas vendas dos corretores', `${pl(G.cor.n, 'venda', 'vendas')} que geraram ${R$(G.cor.com)}${fatia}`, G.cor.emp, G.cor.n)}${lin('corretores', 'var(--pg-cinza)', 'Vai para os corretores', `${pcd(corr, G.com, 1)} da bruta`, corr, G.cor.n)}</div>`
      + `<div class="pg-h"><div><h3>Mês a mês</h3><p>Em cima da barra, a comissão bruta das vendas do mês. Embaixo do mês, a parte da Fortal.</p></div>`
      + `<div class="pg-leg"><span><i style="background:var(--pg-azul)"></i>Vendas dos gestores</span><span><i style="background:var(--pg-teal)"></i>Parte da Fortal nas dos corretores</span><span><i style="background:var(--pg-cinza)"></i>Vai para os corretores</span></div></div>`
      + `<div class="pg-barras pg-ger-m">${mesG}</div></section>`;
  }
  return gerada + radar + caixa;
}

function desenhar(){
  const t = telas(); const sec = $('sec-overview');
  if(!t || !t.motor || !sec) return;
  let el = $('raResumo');
  if(nivel() !== 'admin' && nivel() !== 'time'){ if(el) el.remove(); document.body.classList.remove('rp-ativo'); return; }
  if(!el){
    el = document.createElement('div'); el.id = 'raResumo';
    sec.insertBefore(el, sec.firstChild);
    el.addEventListener('click', e => {
      const per = e.target.closest('[data-per]'); if(per){ ESTADO.k = per.dataset.per; ESTADO.dia = ''; desenhar(); return; }
      const cd = e.target.closest('[data-card]'); if(cd){ ESTADO.card = cd.dataset.card; desenhar(); return; }
      const dia = e.target.closest('[data-dia]'); if(dia){ marcarDia(el, dia.dataset.dia); return; }
      const vm = e.target.closest('.pg-vista [data-mes]'); if(vm){ ESTADO.vm = vm.dataset.mes; desenhar(); return; }
      const b = e.target.closest('[data-ir]'); if(b) ir(b.dataset.ir);
    });
    const passar = e => { const dia = e.target.closest && e.target.closest('[data-dia]'); if(dia) marcarDia(el, dia.dataset.dia); };
    el.addEventListener('mouseover', passar); el.addEventListener('focusin', passar);
  }
  el.className = 'pg';
  lerCaixa();
  const hoje = t.hoje(), MS = meses(hoje);
  if(!ESTADO.k || (ESTADO.k !== 'ano' && !MS.some(x => x.k === ESTADO.k))) ESTADO.k = MS[0].k;
  const L = lancamentos(t);
  const A = L.filter(x => !x.p.pago && x.p.status === 'atrasado').sort((a, b) => a.p.dataRecebimento.localeCompare(b.p.dataRecebimento));
  const F = faixa(L);
  const faixaHtml = `<div class="pg-faixa" role="region" aria-label="Construtoras: quanto falta receber e quem está atrasado"><ul>`
    + (F.length ? F.map(g => `<li><button type="button" data-ir="cons:${esc(g.nome)}" aria-label="${esc(`${g.nome}: falta receber ${R$(g.v)}${g.n ? `, ${pl(g.n, 'pagamento atrasado', 'pagamentos atrasados')}` : ', em dia'}`)}"><span class="n">${esc(g.nome)}</span><span class="v">${R$(g.v)}</span><span class="st${g.n ? ' at' : ''}">${g.n ? `▼ ${g.n} ${g.n === 1 ? 'atrasado' : 'atrasados'}` : '● em dia'}</span></button></li>`).join('') : '<li style="padding:12px 14px;color:var(--pg-mut)">Nada a receber das construtoras.</li>')
    + `</ul></div>`;
  const anoSel = ESTADO.k === 'ano';
  const per = `<div class="pg-per" role="group" aria-label="Período">${MS.map(x => `<button type="button" data-per="${x.k}" aria-pressed="${ESTADO.k === x.k}">${x.rot}</button>`).join('')}<button type="button" data-per="ano" aria-pressed="${anoSel}">Ano ${hoje.slice(0, 4)}</button></div>`;
  let corpo = '';
  if(!anoSel){
    const M = MS.find(x => x.k === ESTADO.k), D = doMes(L, M, hoje);
    if(!M.atual && ESTADO.card === 'entrou') ESTADO.card = 'emp';
    const pctE = (D.entrouEmp + D.emp) ? D.entrouEmp / (D.entrouEmp + D.emp) * 100 : 0;
    const sub = M.atual ? `Hoje, ${dm(hoje)}. O que entra, o que já entrou e o que está atrasado no mês.` : 'O que já está certo para o mês e o que ainda depende do cliente pagar.';
    const topo = `<div class="pg-topo"><div><h2>${esc(M.titulo)}</h2><p>${sub}</p></div>${per}</div>`;
    const meia = (card, rot, v, sub) => `<button type="button" class="pg-meia pg-meia-${card}" data-card="${card}" aria-pressed="${ESTADO.card === card}"><span class="r"><i aria-hidden="true"></i>${rot}</span><span class="v">${v}</span><span class="s">${sub}</span></button>`;
    const subFalta = `${D.certo.length ? `${pl(D.certo.length, 'pagamento', 'pagamentos')}. O cliente já pagou, falta a construtora.` : 'Nada certo por receber.'}${D.antesEmp > 0.5 ? ` ${R$(D.antesEmp)} atrasados de meses anteriores.` : ''}`;
    const big = `<div class="pg-card pg-big" role="group" aria-label="${esc(`A Fortal em ${M.nome}`)}"><span class="pg-bigt">A Fortal em ${M.nome} <em>valores da Fortal, já sem a parte dos corretores</em></span>`
      + (M.atual
        ? `<div class="pg-metades">${meia('entrou', 'Já recebeu', R$(D.entrouEmp), D.entrou.length ? `${pl(D.entrou.length, 'recebimento', 'recebimentos')} com baixa no mês.` : 'Nada entrou ainda neste mês.')}${meia('emp', 'Falta receber', R$(D.emp), subFalta)}</div>`
          + `<span class="pg-bar" aria-hidden="true">${pctE ? `<i style="flex:0 0 ${pctE.toFixed(1)}%"></i>` : ''}<b></b></span>`
          + `<span class="pr">${D.entrouEmp > 0.5 ? `Já entrou ${Math.round(pctE)}% do que está certo para o mês.` : ''}${D.entEmp ? `${D.entrouEmp > 0.5 ? ' ' : ''}Mais ${R$(D.entEmp)} se os clientes pagarem as entradas que vencem até ${dm(M.fim)}.` : ''}</span>`
        : `<div class="pg-metades pg-uma">${meia('emp', `Certo para ${M.nome}`, R$(D.emp), D.certo.length ? `${pl(D.certo.length, 'pagamento', 'pagamentos')}. O cliente já pagou, falta a construtora.` : 'Nada certo ainda para o mês.')}</div>`
          + (D.entEmp ? `<span class="pr">Mais ${R$(D.entEmp)} se os clientes pagarem as entradas que vencem em ${M.nome}.</span>` : ''))
      + `</div>`;
    const cotas = `<div class="pg-cotas">`
      + cartao('cor', '', 'Vai para os corretores', R$(D.cor), D.porCor.length ? `${pl(D.porCor.length, 'corretor recebe', 'corretores recebem')}.` : 'Nenhum corretor recebe ainda.')
      + cartao('parc', '', 'Parcelas em aberto', R$(D.parcCli), D.parc.length ? `${pl(D.parc.length, 'parcela', 'parcelas')} dos clientes. ${D.parc.length === 1 ? 'Gera' : 'Geram'} ${R$(D.parcCom)} de comissão.` : 'Nenhuma parcela em aberto.')
      + cartao('ent', '', 'Entradas em aberto', R$(D.entCli), D.ent.length ? `${pl(D.ent.length, 'entrada', 'entradas')}. ${D.ent.length === 1 ? 'Libera' : 'Liberam'} ${R$(D.entCom)} de comissão.` : `Nenhuma entrada vence ${M.atual ? 'até o fim do mês' : 'neste mês'}.`)
      + cartao('atr', 'pg-atr', 'Atrasado hoje pelas construtoras', R$(A.reduce((a, x) => a + x.p.comissao, 0)), A.length ? `${pl(A.length, 'pagamento passou', 'pagamentos passaram')} do prazo e não ${A.length === 1 ? 'entrou' : 'entraram'}.` : 'Nada atrasado.')
      + `</div>`;
    const dom = domingo(hoje);
    const sem = L.filter(x => !x.p.pago && !['atrasado', 'cliente', 'aguardando'].includes(x.p.status) && x.p.dataRecebimento && x.p.dataRecebimento >= hoje && x.p.dataRecebimento <= dom);
    const semV = sem.reduce((a, x) => a + x.p.comissao, 0);
    const V = M.atual ? vendasDe(t, `${M.k}-01`, hoje) : null;
    const GA = M.atual ? geradaAno(t, +hoje.slice(0, 4)) : null;
    const anoQ = GA && GA.n ? `<button type="button" class="pg-q pg-q-ano" data-per="ano" data-bruta="${GA.com.toFixed(2)}" data-liquida="${GA.emp.toFixed(2)}"><span class="k">Comissão bruta gerada em ${hoje.slice(0, 4)}</span><span class="v">${R$(GA.com)}</span><span class="d">Líquida, da Fortal: ${R$(GA.emp)} · ver o ano</span></button>` : '';
    const quotes = M.atual ? `<div class="pg-quotes"><button type="button" class="pg-q" data-ir="semana"><span class="k">Esta semana, até ${dm(dom)}</span><span class="v">${curto(semV)}</span><span class="d">${sem.length ? pl(sem.length, 'lançamento previsto', 'lançamentos previstos') : 'nada previsto até lá'}</span></button>`
      + `<div class="pg-q"><span class="k">Vendas de ${M.nome} até hoje</span><span class="v">${pl(V.n, 'venda', 'vendas')}</span><span class="d">VGV ${curto(V.vgv)} · comissão ${curto(V.com)} · ${curto(V.emp)} da Fortal</span></div>${anoQ}</div>` : '';
    corpo = topo + acoes(L, hoje) + `<div class="pg-cards">${big}${cotas}</div>` + quotes + graficoMes(M, D, hoje) + lista(t, M, D, hoje, A);
  } else {
    corpo = `<div class="pg-topo"><div><h2>Ano de ${hoje.slice(0, 4)}</h2><p>O acumulado do ano: a comissão que as vendas geraram, o que já entrou pelo Radar e, pelo extrato, para onde foi o dinheiro.</p></div>${per}</div>` + acoes(L, hoje) + blocoAno(t, L, hoje);
  }
  // sempre: quem está atrasando, quanto cada uma costuma levar e à vista ou parcelada
  const PZ = prazos(t), m = t.motor;
  const comoPaga = nome => m.regra && m.textoRegra ? m.textoRegra(m.regra(nome)) : '';
  const atrasando = `<div class="rp-bloco rp-atrasando"><h3>Quem está atrasando</h3>`
    + (PZ.atrasando.length
      ? PZ.atrasando.map(g => `<button type="button" class="rp-kv" data-ir="atr:${esc(g.nome)}"><span class="k">${esc(g.nome)}</span><span class="v">${curto(g.v)}</span><span class="d">${pl(g.n, 'pagamento', 'pagamentos')} · até ${pl(g.dias, 'dia', 'dias')} de atraso · prazo: ${esc(comoPaga(g.nome).toLowerCase())}</span></button>`).join('')
      : '<p class="rp-vazio">Nenhuma construtora atrasada.</p>')
    + `</div>`;
  const costume = `<div class="rp-bloco rp-costume"><h3>Quanto cada uma costuma levar</h3>`
    + (PZ.costume.length
      ? `<div class="rp-tw"><table class="rp-tab"><thead><tr><th>Construtora</th><th class="r">Metade em até</th><th class="r">Em até 7 dias</th><th class="r">Pagamentos</th><th>Como paga</th></tr></thead><tbody>`
        + PZ.costume.map(g => `<tr data-cons="${esc(g.nome)}"><td>${esc(g.nome)}<span class="cel">metade em até ${pl(g.metade, 'dia', 'dias')} · ${g.ate7}% em até 7 dias · ${pl(g.n, 'pagamento', 'pagamentos')} · prazo: ${esc(comoPaga(g.nome).toLowerCase())}</span></td><td class="r">${pl(g.metade, 'dia', 'dias')}</td><td class="r">${g.ate7}%</td><td class="r">${g.n.toLocaleString('pt-BR')}</td><td>${esc(comoPaga(g.nome))}</td></tr>`).join('')
        + `</tbody></table></div>`
      : `<p class="rp-vazio">Nenhum recebimento com data desde ${dmy(PZ.inicio)}.</p>`)
    + `<p class="rp-nota">Dias entre o cliente pagar e a baixa, desde ${dmy(PZ.inicio)}, fora cronograma da construtora. "Metade em até" é a mediana.</p></div>`;
  const sempre = `<div class="rp-prazos pg-dupla">${atrasando}${costume}</div>` + blocoVista(vista(t, hoje));
  const foco = document.activeElement && el.contains(document.activeElement) ? (document.activeElement.dataset.per ? `[data-per="${document.activeElement.dataset.per}"]` : document.activeElement.dataset.card ? `[data-card="${document.activeElement.dataset.card}"]` : document.activeElement.dataset.mes ? `.pg-vista [data-mes="${document.activeElement.dataset.mes}"]` : '') : '';
  el.innerHTML = faixaHtml + corpo + sempre;
  if(foco){ const f = el.querySelector(foco); if(f) f.focus({preventScroll: true}); }
  document.body.classList.add('rp-ativo');
  rolar(el);
  vigiarCrm();
}
// gráficos mais largos que a tela (celular) abrem já em hoje ou no mês escolhido
function rolar(el){
  el.querySelectorAll('.pg-dias, .pg-barras').forEach(c => {
    if(c.scrollWidth <= c.clientWidth + 2) return;
    const alvo = c.querySelector('.hoje, [aria-pressed="true"]'); if(!alvo) return;
    const a = alvo.getBoundingClientRect(), r = c.getBoundingClientRect();
    c.scrollLeft += (a.left + a.width / 2) - (r.left + r.width / 2);
  });
}
// mostra o texto de um dia do gráfico sem redesenhar o Painel
function marcarDia(el, d){
  if(ESTADO.dia === d) return;
  ESTADO.dia = d;
  const b = el.querySelector(`[data-dia="${d}"]`), p = el.querySelector('.pg-dtxt');
  el.querySelectorAll('[data-dia]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  if(b && p) p.textContent = b.getAttribute('aria-label');
}

/* ---------- atalhos ---------- */
function ir(k){
  const t = telas();
  const tela = v => { if(t && t.ir){ t.ir(v); return true; } const b = document.querySelector(`#nav [data-v="${v}"], #subnav [data-v="${v}"]`); if(b){ b.click(); return true; } return false; };
  const cr = window.RadarCronograma;
  if(k === 'cobrancas') return tela('cobrancas');
  if(k === 'crm'){ if(window.RadarApp && window.RadarApp.abrirCrm) window.RadarApp.abrirCrm(); return; }
  if(k.startsWith('atr:')){ if(cr && cr.abrir) return cr.abrir('atrasado', {construtora: k.slice(4)}); return tela('installments'); }
  if(k.startsWith('cons:')){ if(cr && cr.abrir) return cr.abrir('tudo', {construtora: k.slice(5)}); return tela('installments'); }
  if(k.startsWith('venda:')){ const [, id, idx] = k.split(':'); tela('installments'); if(cr && cr.abrirVenda) cr.abrirVenda(id, Number(idx) || 0); return; }
  if(['atrasado', 'cliente', 'aguardando', 'areceber', 'semana'].includes(k)){
    if(cr && cr.abrir) return k === 'semana' ? cr.abrir('areceber', {periodo: 'semana'}) : cr.abrir(k);
    return tela('installments');
  }
}

window.RadarPainel = {
  desenhar(){ try{ desenhar(); }catch(e){ console.error(e); document.body.classList.remove('rp-ativo'); } },
  // o modelo do Caixa que o Painel leu (a mesma leitura da aba Caixa)
  caixa: () => CX.M
};
})();

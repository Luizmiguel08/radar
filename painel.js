/* Radar de Comissões · contas da tela de início (sem desenho: quem desenha é o inicio.js)
   Mês: o que já entrou, o que falta receber (o cliente já pagou e a construtora ainda não), a parte dos corretores, as parcelas e as
   entradas em aberto e o mês dia a dia. Ano: a comissão gerada pelas vendas (pela data da venda), o que já entrou dela, projetos e
   corretores. Extrato: receita, lucro bruto, gastos, lucro líquido, sócios e caixinha, pelas linhas do resultado da tela Caixa.
   Construtoras: quanto falta receber, quem atrasa e quanto cada uma costuma levar. Indicadores: cada número com a conta dele.
   Regras: certo = o cliente já pagou (entrada paga ou parcela confirmada). Repasses somente programados ficam à parte. Atrasado = certo
   com prazo antes de hoje e sem baixa. Tudo sai do motor das telas (RadarTelas.motor) e do caixa (RadarCaixaNucleo). */
(function(){
'use strict';
const nz = t => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const telas = () => window.RadarTelas || null;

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
// Valores na precisão da conciliação. Nunca modificar as parcelas do motor.
const moeda = n => Math.round((Number(n)||0)*100+1e-6)/100;
const etapaRepasse = (s,p,hoje) => window.RadarReceber?.etapa?.(s,p,hoje) ??
  (p.status==='programado'?'programado':p.clientePagou?(p.dataRecebimento&&p.dataRecebimento<hoje?'atraso':'espera'):'');
function lancamentos(t){
  const m = t.motor, out = [];
  const hoje=t.hoje();
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const sc=m.schedule(s);
    for(const p of sc.list){
      if(!(p.comissao>.005) || (sc.distrato&&!p.pago)) continue;
      out.push({s,p,etapa:etapaRepasse(s,p,hoje)});
    }
  }
  return out;
}
// um mês qualquer (k = AAAA-MM), já dizendo se é o corrente ou se passou
function mesDe(k, hoje){
  const ano = +k.slice(0, 4), mm = +k.slice(5, 7), dias = ultimo(ano, mm), h = hoje.slice(0, 7);
  return {k, ano, mm, dias, rot: `${MES3[mm - 1]}/${k.slice(2, 4)}`, nome: MESES[mm - 1], titulo: `${cap(MESES[mm - 1])} de ${ano}`, fim: `${k}-${String(dias).padStart(2, '0')}`, atual: k === h, passou: k < h};
}
// o mês que fica `n` meses depois (ou antes) de k
function somaMes(k, n){ const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
// Cada parcela, entrada ou repasse pertence apenas ao mês da sua própria data.
function doMes(L, M, hoje){
  const dentro = d => !!d && d.startsWith(M.k);
  const certo = [], agenda = [], parc = [], ent = [], entrou = [], programados = [];
  for(const x of L){
    const {s, p} = x;
    if(!(p.comissao>.005))continue;
    if(p.pago){ if(p.dataPago && p.dataPago<=hoje && p.dataPago.startsWith(M.k)) entrou.push(x); continue; }
    const etapa=x.etapa||etapaRepasse(s,p,hoje);
    // A data do cronograma é uma previsão de repasse, sem vencimento ou baixa de parcela do cliente.
    if(etapa === 'programado'){
      if(p.dataRecebimento?.startsWith(M.k)) programados.push(x);
      continue;
    }
    // O fechamento pode antecipar a cobrança. A agenda conserva a previsão original.
    if(etapa==='atraso'||etapa==='espera'){
      const mes=window.RadarReceber?.mesRepasse?.(s,p) ?? p.dataRecebimento?.slice(0,7);
      if(mes===M.k) certo.push(x);
      if(p.dataRecebimento?.startsWith(M.k)) agenda.push(x);
      continue;
    }
    if(!p.saldoFluxo && (p.idx > 0 || p.boleto || (p.fluxo && p.semEntrada)) && (!p.programado || p.boleto) && !p.clientePagou && s.entradaPaga !== false && dentro(p.dataCliente)) parc.push(x);
    if(p.idx === 0 && !p.semEntrada && !p.boleto && (p.status === 'aguardando' || s.entradaPaga === false) && dentro(s.dataEntrada)) ent.push(x);
  }
  const soma = (xs, f) => moeda(xs.reduce((a, x) => a + moeda(f(x)), 0));
  const dd = {}; for(let i = 1; i <= M.dias; i++) dd[String(i).padStart(2, '0')] = {e: 0, a: 0, p: 0};
  entrou.forEach(x => { const ponto = dd[x.p.dataPago.slice(8, 10)]; if(ponto) ponto.e += moeda(x.p.comissao); });
  agenda.forEach(x => { const ponto = dd[x.p.dataRecebimento.slice(8, 10)]; if(ponto) ponto[x.p.dataRecebimento < hoje ? 'a' : 'p'] += moeda(x.p.comissao); });
  const falta = certo.sort((a, b) => a.p.dataRecebimento.localeCompare(b.p.dataRecebimento));
  const porCor = {}; falta.forEach(x => { if(x.p.corretor > 0.005 && !x.p.repassado) porCor[x.s.corretor || 'Sem corretor'] = (porCor[x.s.corretor || 'Sem corretor'] || 0) + moeda(x.p.corretor); });
  return {certo: falta, agenda:agenda.sort((a,b)=>a.p.dataRecebimento.localeCompare(b.p.dataRecebimento)), parc: parc.sort((a, b) => a.p.dataCliente.localeCompare(b.p.dataCliente)),
    ent: ent.sort((a, b) => String(a.s.dataEntrada).localeCompare(String(b.s.dataEntrada))), entrou: entrou.sort((a, b) => b.p.dataPago.localeCompare(a.p.dataPago)),
    emp: soma(falta, x => x.p.empresa), cor: soma(falta, x => x.p.repassado ? 0 : x.p.corretor) /* o que já foi adiantado ao corretor não vai de novo para ele */, entrouEmp: soma(entrou, x => x.p.empresa),
    programados: programados.sort((a,b) => a.p.dataRecebimento.localeCompare(b.p.dataRecebimento)),
    progCom: soma(programados, x => x.p.comissao), progEmp: soma(programados, x => x.p.empresa),
    parcCli: soma(parc, x => x.p.valorCliente), parcCom: soma(parc, x => x.p.comissao),
    entCli: soma(ent, x => x.p.valorCliente), entCom: soma(ent, x => x.p.comissao), entEmp: soma(ent, x => x.p.empresa),
    dd, porCor: Object.entries(porCor).sort((a, b) => b[1] - a[1])};
}
// faixa: quanto falta receber de cada construtora (tudo o que ainda não teve baixa) e quantos atrasaram
function faixa(L){
  const F = new Map();
  for(const {s, p, etapa} of L){
    if(p.pago) continue;
    const k = nz(s.construtora);
    if(!F.has(k)) F.set(k, {nome: s.construtora || 'Sem construtora', v: 0, n: 0, prog: 0});
    const g = F.get(k);
    g.v += p.comissao;
    if(etapa === 'atraso') g.n++;
    if(p.status === 'programado') g.prog += p.comissao;
  }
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
    if(p.dataPago){ if(p.dataPago.startsWith(a)){ const i = +p.dataPago.slice(5, 7) - 1; if(r[i]){ r[i].v += p.comissao; r[i].emp += p.empresa; } } continue; }
    const d = String(p.dataRecebimento || p.dataCliente || s.dataEntrada || s.dataVenda || '');
    if(d.startsWith(a)){ const i = +d.slice(5, 7) - 1; if(r[i]){ r[i].pv += p.comissao; r[i].pemp += p.empresa; } }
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
      if(!p.pago && p.comissao>.005 && etapaRepasse(s,p,hoje)==='atraso') grupo(atr, s.construtora).itens.push({v: p.comissao, d: dias(p.dataRecebimento, hoje)});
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
function lerCaixa(chegou){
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
      if(!M){ CX.sem = true; chegou(); return; }
      const recuperou=!!CX.erro; CX.erro = '';
      if(M !== CX.M || recuperou){ CX.M = M; chegou(); }
    }).catch(e => { CX.pedindo = false; CX.quando = Date.now(); CX.erro = (e && e.message) || 'erro'; chegou(); });
    return;
  }
  if(CX.M && Date.now() - CX.quando < 5 * 60e3) return;
  CX.pedindo = true;
  Promise.resolve(cl.use('caixa')).then(f => f ? f.carregar() : null).then(d => {
    CX.pedindo = false; CX.quando = Date.now();
    if(!d){ CX.sem = true; chegou(); return; }
    CX.M = window.RadarCaixaNucleo.montar(d, hoje); CX.erro = '';
    chegou();
  }).catch(e => { CX.pedindo = false; CX.quando = Date.now(); CX.erro = (e && e.message) || 'erro'; chegou(); });
}

/* ---------- o ano, pelas vendas: por mês, projeto e corretor ---------- */
// rec: o que já entrou da comissão das vendas; atr: o que passou do prazo; abre: tudo o que ainda não entrou
const zerado = nome => ({nome, n: 0, un: 0, vgv: 0, com: 0, emp: 0, rec: 0, recEmp: 0, atr: 0, abre: 0, dn: 0, dvgv: 0});
function porAno(t, ano, ateDia){
  const m = t.motor, A = String(ano), tot = zerado('Total'), mes = Array.from({length: 12}, (_, i) => zerado(MESES[i])), proj = new Map(), cor = new Map(), ate = zerado('até o extrato');
  const grupo = (mapa, nome) => { const k = nz(nome); if(!mapa.has(k)) mapa.set(k, zerado(nome || 'Sem nome')); return mapa.get(k); };
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    const d = String(s.dataVenda || s.dataEntrada || ''); if(!d.startsWith(A)) continue;
    const alvos = [tot, mes[+d.slice(5, 7) - 1], grupo(proj, s.construtora), grupo(cor, s.corretor)].filter(Boolean), v = Number(s.valorImovel) || 0;
    if(!m.isActive(s)){ alvos.forEach(x => { x.dn++; x.dvgv += v; }); continue; }
    const sc = m.schedule(s), c = Number(sc.total) || 0, e = parteEmp(m, s, c), un = Number(m.nUnits(s)) || 1; let rec = 0, recEmp = 0, atr = 0, abre = 0;
    for(const p of sc.list){ const q = Number(p.comissao) || 0; if(p.pago){ rec += q; recEmp += Number(p.empresa) || 0; } else { abre += q; if(etapaRepasse(s,p,t.hoje())==='atraso') atr += q; } }
    if(ateDia && d <= ateDia) alvos.push(ate);
    alvos.forEach(x => { x.n++; x.un += un; x.vgv += v; x.com += c; x.emp += e; x.rec += rec; x.recEmp += recEmp; x.atr += atr; x.abre += abre; });
  }
  const lista = mapa => [...mapa.values()].filter(x => x.n).sort((a, b) => b.com - a.com || a.nome.localeCompare(b.nome));
  return {ano: +ano, tot, mes, proj: lista(proj), cor: lista(cor), ate};
}
// Calendário contínuo. Inclui anos de venda, baixa e previsão, mesmo sem entradas no período.
function anos(t, lista){
  const atual = +t.hoje().slice(0, 4);
  let min = Math.min(atual, 2026), max = Math.max(atual + 1, 2027);
  function incluir(d){
    if(typeof d !== 'string' || !/^\d{4}-(?:0[1-9]|1[0-2])(?:-|$)/.test(d)) return;
    const y = +d.slice(0, 4);
    if(y < 1900 || y >= 2200) return;
    min = Math.min(min, y); max = Math.max(max, y);
  }
  for(const s of (t.vendas() || [])){
    if(!s || s.excluida) continue;
    incluir(s.dataVenda); incluir(s.dataEntrada); incluir(s.dataPrimeiraParcela);
  }
  for(const item of (lista || (t.motor?.schedule ? lancamentos(t) : []))){
    const p = item.p || item;
    incluir(p.dataCliente); incluir(p.dataRecebimento); incluir(p.dataPago); incluir(p.dataRepasse);
  }
  for(const x of (CX.M?.lancs || [])) incluir(x.data);
  return Array.from({length:max - min + 1}, (_, i) => max - i);
}
// tudo o que ainda não entrou, de qualquer ano, e o que vence nos próximos 30, 60 e 90 dias
function emAberto(t, L){
  const m = t.motor, hoje = t.hoje(), r = {v: 0, emp: 0, n: 0, atr: 0, atrEmp: 0, atrN: 0, d30: 0, d60: 0, d90: 0}, lim = [30, 60, 90].map(n => addD(hoje, n - 1));
  for(const {s, p} of L){
    if(p.pago || !m.isActive(s) || !(p.comissao>.005)) continue;
    const c = moeda(p.comissao), e = moeda(p.empresa), d = String(p.dataRecebimento || '');
    r.v += c; r.emp += e; r.n++;
    if(etapaRepasse(s,p,hoje)==='atraso'){ r.atr += c; r.atrEmp += e; r.atrN++; }
    if(d >= hoje){ if(d <= lim[0]) r.d30 += c; if(d <= lim[1]) r.d60 += c; if(d <= lim[2]) r.d90 += c; }
  }
  return r;
}

/* ---------- o ano, pelo extrato da tela Caixa ---------- */
// resultado() já devolve reais, com sinal. Linhas: 6 receita, 10 margem depois dos corretores e parceiros, 11 a 21 despesas, 22 resultado, 23 sócios, 25 caixinha
function extrato(M, ano){
  const N = window.RadarCaixaNucleo; if(!N || !M || !M.lancs || !M.ultimoDia) return null;
  const meus = M.lancs.filter(x => x.data.startsWith(ano + '-')); if(!meus.length) return null;
  const Rr = N.resultado(M.lancs, ano, M.saldos, M.cfg && M.cfg.inicio), V = k => Rr.linhas[k - 1].v.slice(), neg = v => v.map(x => -x || 0), S = v => v.reduce((a, x) => a + x, 0);
  const gastos = Array(12).fill(0), grupos = [];
  for(let k = 11; k <= 21; k++){ const l = Rr.linhas[k - 1]; l.v.forEach((x, i) => { gastos[i] -= x; }); grupos.push([l.rot, -l.total || 0]); }
  const receita = V(6), lb = V(10), ll = V(22), corr = receita.map((x, i) => x - lb[i]);
  const fim = `${ano}-12-31`, ate = M.ultimoDia < fim ? M.ultimoDia : fim, n = +ate.slice(5, 7), dia = +ate.slice(8, 10), parcial = dia < ultimo(ano, n);
  // gasto por mês: os seis últimos meses inteiros até o fim do extrato, mesmo que virem o ano
  const nomes = N.LINHAS.slice(10, 21).map(l => l[0]), prim = M.lancs[0].data, porMes = {};
  M.lancs.forEach(x => { if(nomes.includes(x.linha)) porMes[x.data.slice(0, 7)] = (porMes[x.data.slice(0, 7)] || 0) - x.sinal; });
  const cheios = []; for(let k = parcial ? somaMes(ate.slice(0, 7), -1) : ate.slice(0, 7); cheios.length < 6 && k + '-01' >= prim; k = somaMes(k, -1)) cheios.unshift(k);
  if(!cheios.length) cheios.push(ate.slice(0, 7));
  const y0 = cheios[0].slice(0, 4), y1 = cheios[cheios.length - 1].slice(0, 4), nomeMes = k => MESES[+k.slice(5, 7) - 1], de = meus[0].data;
  return {ano, de, ate, n, dia, parcial, receita, lb, gastos, ll, corr, socios: neg(V(23)), caixinha: neg(V(25)), grupos: grupos.sort((a, b) => b[1] - a[1]), mkt: -Rr.linhas[10].total || 0,
    tot: {receita: S(receita), corr: S(corr), lb: S(lb), gastos: S(gastos), ll: S(ll), socios: -Rr.linhas[22].total || 0, caixinha: -Rr.linhas[24].total || 0},
    gastoMes: cheios.reduce((a, k) => a + (porMes[k] || 0), 0) / cheios.length, media: cheios.length === 1 ? nomeMes(cheios[0]) : y0 === y1 ? `${nomeMes(cheios[0])} a ${nomeMes(cheios[cheios.length - 1])}` : `${nomeMes(cheios[0])} de ${y0} a ${nomeMes(cheios[cheios.length - 1])} de ${y1}`,
    emCaixa: (M.saldoConta || 0) + (M.caixinha ? M.caixinha.estimada : 0), caixinhaBase: M.caixinha ? M.caixinha.data : ''};
}

/* ---------- indicadores: cada número com a conta dele ---------- */
// Y = porAno, E = extrato (ou null), B = emAberto. Devolve [grupo, [{n: nome, v: valor, c: conta, x: complemento, serie | pct + cor}]]
const dec = (v, c = 1) => v.toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c});
const pc = (a, b, c = 1) => b ? dec(a / b * 100, c) + '%' : '0%';
const mi = v => Math.abs(v) >= 1e6 ? 'R$\u00a0' + dec(v / 1e6) + ' mi' : R0(v);
// vend: o que foi vendido no ano e em cada mês, igual ao CRM ({ano: RadarRegras.vendido, mes: [12 valores]})
function indicadores(Y, E, B, hoje, vend){
  const T = Y.tot, corrente = Y.ano === +hoje.slice(0, 4), nm = corrente ? Math.max(1, +hoje.slice(5, 7)) : 12, S = f => Y.mes.slice(0, nm).map(f);
  const g = [];
  if(T.n || T.dn){
    g.push(['Vendas', [
      vend && {n: 'VGV vendido', v: mi(vend.ano.vgv), c: `Tudo o que foi vendido: ${pl(vend.ano.n, 'venda', 'vendas')}`, serie: vend.mes.slice(0, nm)},
      {n: 'VGV valendo', v: mi(vend ? vend.ano.partes.valendo.vgv : T.vgv), c: `Soma do valor dos imóveis ${T.n === 1 ? 'da venda ativa' : `das ${T.n} vendas ativas`}`, serie: S(x => x.vgv)},
      T.n && {n: 'Ticket médio', v: R0(T.vgv / T.n), c: 'VGV valendo dividido pelo número de vendas'},
      {n: 'Distratos', v: pc(T.dn, T.n + T.dn), c: `${pl(T.dn, 'distrato', 'distratos')} sobre ${pl(T.n + T.dn, 'venda lançada', 'vendas lançadas')}`, x: T.dn ? `${mi(T.dvgv)} de VGV que voltou` : '', pct: T.dn / (T.n + T.dn) * 100, cor: 'r'}]]);
    if(T.com > 0) g.push(['Comissão', [
      {n: 'Comissão bruta', v: R0(T.com), c: 'Soma da comissão de cada venda', x: `Média de ${R0(T.com / nm)} por mês`, serie: S(x => x.com)},
      {n: 'Comissão líquida', v: R0(T.emp), c: 'Bruta menos a parte dos corretores', x: `Fica na Fortal ${pc(T.emp, T.com)} da bruta`, pct: T.emp / T.com * 100},
      {n: 'Comissão sobre o VGV', v: pc(T.com, T.vgv, 2), c: 'Comissão bruta dividida pelo VGV'},
      {n: 'Comissão por venda', v: R0(T.com / T.n), c: 'Comissão bruta dividida pelo número de vendas', x: `${R0(T.emp / T.n)} ficam na Fortal`}]]);
  }
  g.push(['Recebimento', [
    T.com > 0 && {n: 'Já entrou', v: pc(T.rec, T.com), c: 'Do que foi vendido no ano, quanto já caiu na conta', x: `${R0(T.rec)} de ${R0(T.com)}`, pct: T.rec / T.com * 100},
    {n: 'Ainda a receber', v: R0(B.v), c: 'Comissão em aberto, incluindo repasses previstos', x: `${R0(B.emp)} são da Fortal`},
    {n: 'Atraso', v: pc(B.atr, B.v), c: 'Comissão atrasada sobre o que falta receber', x: B.atrN ? `${R0(B.atr)} em ${pl(B.atrN, 'pagamento', 'pagamentos')}` : 'Nada atrasado hoje', pct: B.v ? B.atr / B.v * 100 : 0, cor: 'r'},
    {n: 'Próximos 30 dias', v: R0(B.d30), c: `Comissões previstas até ${dm(addD(hoje, 29))}, incluindo cronogramas sem confirmação`, x: `${R0(B.d60)} em 60 dias e ${R0(B.d90)} em 90`}]]);
  if(E && E.tot.receita > 0){
    const X = E.tot, parte = T.vgv > 0 ? T.emp / T.vgv : 0;
    g.push(['Resultado', [
      {n: 'Margem bruta', v: pc(X.lb, X.receita), c: 'Lucro bruto sobre a receita que entrou', x: `${R0(X.lb)} depois de corretores e parceiros`, pct: X.lb / X.receita * 100},
      {n: 'Margem líquida', v: pc(X.ll, X.receita), c: 'Lucro líquido sobre a receita que entrou', x: `${R0(X.ll)} depois dos gastos`, pct: Math.max(0, X.ll / X.receita * 100)},
      {n: 'Gasto por mês', v: R0(E.gastoMes), c: `Média dos gastos de ${E.media}`, serie: E.gastos.slice(0, E.n)},
      parte > 0 && {n: 'VGV que paga o mês', v: mi(E.gastoMes / parte), c: `Gasto por mês dividido por ${pc(T.emp, T.vgv, 2)}, a parte da Fortal em cada real vendido`, x: `A média vendida no ano é ${mi(T.vgv / nm)} por mês`},
      E.mkt > 0 && Y.ate.n > 0 && {n: 'Retorno do marketing', v: 'R$\u00a0' + dec(Y.ate.emp / E.mkt, 2), c: 'Comissão líquida gerada para cada R$ 1 de marketing', x: `${R0(E.mkt / Y.ate.n)} de marketing por venda`}]]);
    if(corrente || E.ate.slice(0, 4) === hoje.slice(0, 4)) g.push(['Caixa', [
      {n: 'Em caixa', v: R0(E.emCaixa), c: `Conta mais caixinha, em ${dm(E.ate)}`, x: E.caixinhaBase ? `Caixinha pelo saldo informado em ${dm(E.caixinhaBase)} mais o que foi guardado depois, sem o rendimento` : ''},
      E.gastoMes > 0 && {n: 'Fôlego', v: `${dec(E.emCaixa / E.gastoMes)} meses`, c: 'Em caixa dividido pelo gasto por mês', x: 'Quanto a Fortal aguenta sem entrar nada'}]]);
  }
  if(T.com > 0){
    const t3 = Y.cor.slice(0, 3), nomes = t3.map(x => x.nome), s3 = t3.reduce((a, x) => a + x.com, 0), raj = Y.proj.filter(x => /^(raj|on )/i.test(x.nome)).reduce((a, x) => a + x.com, 0);
    g.push(['Equipe', [
      t3.length === 3 && {n: 'Três maiores corretores', v: pc(s3, T.com), c: `Da comissão bruta, vem de ${nomes[0]}, ${nomes[1]} e ${nomes[2]}`, pct: s3 / T.com * 100, cor: 'b'},
      raj > 0 && {n: 'Peso dos projetos RAJ', v: pc(raj, T.com), c: 'Comissão dos projetos RAJ sobre o total', x: 'Quanto maior, mais a Fortal depende de uma só', pct: raj / T.com * 100, cor: 'b'}]]);
  }
  return g.map(([nome, its]) => [nome, its.filter(Boolean)]).filter(x => x[1].length);
}

window.RadarContas = {
  vendasDe, geradaAno, lancamentos, mesDe, somaMes, doMes, faixa, vista, anoRadar, prazos, porAno, anos, emAberto, extrato, indicadores, lerCaixa, caixa: () => CX,
  fmt: {R0, curto, pl, dm, dmy, dec, pc, mi, cap, dias, addD, domingo, pd, nz, MESES, MES3, SEM}
};
})();

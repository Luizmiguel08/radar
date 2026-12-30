/* Radar de Comissões · planilhas (25/12/2026)
   Duas planilhas, feitas na hora com o que está no Radar:
   1. o fechamento de uma construtora: o que o cliente já pagou e ela ainda não mandou, por projeto, com subtotal e total;
   2. todas as comissões: resumo por construtora, fechamento da JRA, a receber, falta o cliente pagar, recebidas e programadas.
   A primeira parte só conta e monta o arquivo .xlsx (sem biblioteca, com as fórmulas já calculadas, para abrir no celular). A segunda é a
   folha de escolher. Valores de comissão cheia, antes de separar a parte do corretor. */
(function(){
'use strict';
const nz = t => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const cent = v => Math.round((Number(v) || 0) * 100 + 1e-6) / 100, S = (xs, f) => cent(xs.reduce((a, x) => a + f(x), 0));
const dia = d => { const [y, m, x] = d.split('-').map(Number); return Date.UTC(y, m - 1, x) / 864e5; }, dias = (a, b) => dia(b) - dia(a);
const addD = (d, n) => new Date((dia(d) + n) * 864e5).toISOString().slice(0, 10), dmy = (d, s) => d.split('-').reverse().join(s || '/');
const BRL = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}), R2 = v => BRL.format(v || 0).replace(/\u00a0/g, ' ');
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const HORIZONTE = 30; // dias: o mesmo da tela Receber e cobrar
const bonito = n => { const t = String(n || '').trim(), u = t.toUpperCase(), l = t.toLowerCase(); if(t.length < 5 || (t !== u && t !== l)) return t; return l.replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, x => x.toLowerCase()); };
// "RAJ 2 · 222" na Raj 2 é a 222; se o projeto escrito na unidade é outro, fica à mostra para alguém conferir
const limpaUn = (u, projeto) => { const t = String(u || '').replace(/\s*·\s*/g, ' · ').trim(), m = /^(.+?) · (.+)$/.exec(t); return m && nz(m[1]) === nz(projeto) ? m[2] : t; };
const nomeDe = n => { const R = window.RadarRegras; return (R && R.nomeLimpo ? R.nomeLimpo(n) : String(n || '').trim()) || 'Sem nome'; };

/* ---------- de quem é cada projeto ----------
   No Radar cada projeto é uma "construtora". A ficha pode dizer o dono (grupo); sem isso, os projetos Raj e On são da JRA. */
function grupo(cfg, nome){
  const c = ((cfg && cfg.construtoras) || []).find(x => nz(x.nome) === nz(nome)), g = String((c && c.grupo) || '').trim();
  return g || (/^(raj|on|jra)( |$)/.test(nz(nome)) ? 'JRA' : bonito(nome) || 'Sem construtora');
}

/* ---------- cada lançamento, num lugar só ----------
   recebida: já caiu. receber: o cliente pagou e a comissão não chegou (agora: atrasada, sem data ou prevista para os próximos 30 dias).
   cliente: falta o cliente pagar. programado: a construtora informou uma previsão sem confirmação do cliente. */
function linhas(vendas, motor, cfg, hoje){
  const fim = addD(hoje, HORIZONTE - 1), prazo = (n => n >= 1 && n <= 60 ? n : 7)(Math.round(Number(cfg && cfg.prazoEntrada))), L = [];
  for(const s of vendas || []){
    if(!s || s.excluida) continue; const sc = motor.schedule(s), semEntrada = s.entradaPaga === false;
    for(const p of sc.list){
      if(!(p.comissao > 0.005) || (sc.distrato && !p.pago)) continue;
      // Mesma apresentação do cronograma. A soma das duas colunas fecha com a comissão bruta.
      const com = cent(p.comissao), fortal = p.empresa == null ? cent(com-cent(p.corretor)) : cent(p.empresa);
      const doCorretor = cent(com - fortal), x = {id: s.id, idx: p.idx, grupo: grupo(cfg, s.construtora), projeto: bonito(s.construtora) || 'Sem projeto', unidade: limpaUn(s.unidade, s.construtora), cliente: nomeDe(s.cliente), corretor: s.corretor || '',
        parcela: p.programado ? `${p.idx + 1}º pagamento` : p.idx === 0 && !p.semEntrada ? 'Entrada' : /^Parcela \d+$/.test(p.tipo) ? `${p.tipo.slice(8)}ª parcela` : p.tipo, comissao: com, doCorretor, fortal, valorCliente: cent(p.valorCliente)};
      const etapa = window.RadarReceber?.etapa?.(s,p,hoje);
      if(p.pago) Object.assign(x, {estado: 'recebida', sit: sc.distrato ? 'A venda virou distrato depois' : '', data: p.dataPago || ''});
      else if(etapa === 'revisar'){
        Object.assign(x, {estado:'programado', data:p.dataRecebimento||'', sit:'A revisar', tarde:false, agora:false});
      }
      else if(etapa ? etapa === 'programado' : p.status === 'programado'){
        const data = p.dataRecebimento || '';
        Object.assign(x, {estado:'programado', data, sit: !data || data < hoje ? 'Conferir repasse' : 'Repasse programado', tarde:false, agora:false});
      }
      else if(etapa ? etapa === 'espera' || etapa === 'atraso' : p.clientePagou){
        const d = p.dataRecebimento || '', fin = !d && p.tipo === 'Financiamento', tarde = etapa ? etapa === 'atraso' : p.status === 'atrasado', perto = !!d && d <= fim;
        Object.assign(x, {estado: 'receber', data: d, pagouEm: p.dataClientePagou || '', tarde, agora: tarde || perto || (!d && !fin), sit: tarde ? `Atrasada ${pl(dias(d, hoje), 'dia', 'dias')}` : perto ? 'No prazo' : d ? 'Mais para a frente' : fin ? 'No financiamento' : 'Falta o cronograma'});
      }else{
        const ent = semEntrada && p.idx === 0, d = ent ? (s.entradaCombinada && s.entradaCombinada.data) || s.dataEntrada || addD(s.dataVenda || hoje, prazo) : p.dataCliente || '', n = d ? dias(d, hoje) : 0;
        Object.assign(x, {estado: 'cliente', data: d, sit: semEntrada && !ent ? 'Espera a entrada' : !d ? 'Sem data' : n > 0 ? `Vencida há ${pl(n, 'dia', 'dias')}` : n === 0 ? 'Vence hoje' : 'A vencer', tarde: !(semEntrada && !ent) && n > 0});
      }
      L.push(x);
    }
  }
  return L;
}

/* ---------- fechamentos: o que cada construtora deve agora ---------- */
const porUnidade = (a, b) => (parseInt(a.unidade, 10) || 0) - (parseInt(b.unidade, 10) || 0) || a.unidade.localeCompare(b.unidade, 'pt-BR', {numeric: true}) || a.cliente.localeCompare(b.cliente) || a.idx - b.idx;
function projetos(L){
  const G = new Map(); L.forEach(x => { if(!G.has(x.projeto)) G.set(x.projeto, []); G.get(x.projeto).push(x); });
  return [...G].map(([nome, xs]) => ({nome, xs: xs.sort(porUnidade), total: S(xs, x => x.comissao)})).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}
function fechamentos(L){
  const G = new Map(); L.filter(x => x.estado === 'receber' && x.agora).forEach(x => { if(!G.has(x.grupo)) G.set(x.grupo, []); G.get(x.grupo).push(x); });
  return [...G].map(([g, xs]) => ({grupo: g, linhas: projetos(xs).flatMap(p => p.xs), total: S(xs, x => x.comissao), tarde: S(xs.filter(x => x.tarde), x => x.comissao)})).sort((a, b) => (b.grupo === 'JRA') - (a.grupo === 'JRA') || b.total - a.total);
}
// o texto para mandar junto: uma linha por unidade
function texto(g, L){
  const ps = projetos(L.slice()), junta = xs => { const t = xs.map(x => x.parcela), m = t.map(x => /^(\d+ª) parcela$/.exec(x)); if(t.length === 1) return t[0].replace(/^E/, 'e'); const ns = m.every(Boolean) ? m.map(x => x[1]) : t.map(x => x.replace(/^E/, 'e')); return ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1] + (m.every(Boolean) ? ' parcelas' : ''); };
  const bloco = p => { const U = new Map(); p.xs.forEach(x => { if(!U.has(x.id)) U.set(x.id, []); U.get(x.id).push(x); }); return [p.nome, ...[...U.values()].map(xs => `${xs[0].unidade ? `un. ${xs[0].unidade}, ` : ''}${xs[0].cliente}, ${junta(xs)}: ${R2(S(xs, x => x.comissao))}`)].join('\n'); };
  return `Segue o fechamento da Fortal. Estes clientes já pagaram e a comissão ainda está em aberto com a gente:\n\n${ps.map(bloco).join('\n\n')}\n\nTotal: ${R2(S(L, x => x.comissao))}\n\nConseguem me confirmar a data do pagamento?`;
}

/* ---------- o que vai em cada aba ----------
   Célula: valor solto, ou {v: valor, f: fórmula sem o "=", e: estilo}. Data no formato AAAA-MM-DD só vira data com o estilo "dt". */
const c = (v, e, f) => ({v, e, f}), LET = i => String.fromCharCode(65 + i);
function abaFechamento(g, L, hoje){
  const ps = projetos(L.slice()), n = L.length, i0 = 5, fim = i0 + n - 1, R = [[c(`Fechamento da Fortal para a ${g}, ${dmy(hoje)}`, 'titulo')], [c('Clientes que já pagaram, com a comissão em aberto', 'sub')], []];
  if(!n) return {nome: `Fechamento ${g}`, larg: [18, 10, 24, 16, 14, 16], linhas: [...R, [c(`Nada a receber da ${g} agora.`)]]};
  R.push([c('Empreendimento', 'cab'), c('Unidade', 'cab'), c('Cliente', 'cab'), c('Comissão', 'cabD'), c('Parcela', 'cabC'), c('Corretor', 'cab')]);
  ps.forEach(p => p.xs.forEach(x => R.push([c(x.projeto, 'tx'), c(un(x.unidade), 'tx'), c(x.cliente, 'tx'), c(x.comissao, 'din'), c(x.parcela, 'txC'), c(x.corretor, 'tx')])));
  if(ps.length > 1) ps.forEach((p, i) => R.push([c(`Subtotal ${p.nome}`, i ? 'nada' : 'st'), c('', i ? 'nada' : 'st'), c('', i ? 'nada' : 'st'), c(p.total, i ? 'dinS' : 'stD', `SUMIFS(D${i0}:D${fim},A${i0}:A${fim},"${p.nome.replace(/"/g, '""')}")`), c('', i ? 'nada' : 'st'), c('', i ? 'nada' : 'st')]));
  R.push([c('Total', 'tot'), c('', 'tot'), c('', 'tot'), c(S(L, x => x.comissao), 'totD', `SUM(D${i0}:D${fim})`), c('', 'tot'), c('', 'tot')]);
  return {nome: `Fechamento ${g}`, larg: [18, 10, Math.min(34, Math.max(16, ...L.map(x => x.cliente.length + 2))), 16, 14, 16], linhas: R, pe: true};
}
const un = u => /^\d{1,6}$/.test(u) && u[0] !== '0' ? Number(u) : u;
// na lista geral, o projeto da JRA vai junto da unidade: "Raj Mendes 15"
const onde = x => x.grupo === x.projeto ? un(x.unidade) : [x.projeto, x.unidade].filter(Boolean).join(' ');
function abaLista(nome, titulo, cab, L, cel, larg){
  const n = Math.max(1, L.length), alin = {'>': 'cabD', '|': 'cabC', '<': 'cabI'}, R = [[c(titulo, 'titulo')], [c('Total', 'topo'), null, null, c(S(L, x => x.comissao), 'topoD', `SUM(D5:D${4 + n})`)], [], cab.map(t => c(t.replace(/[<>|]$/, ''), alin[t.slice(-1)] || 'cab'))];
  L.forEach(x => R.push(cel(x))); return {nome, larg, linhas: R, filtro: `A4:${LET(cab.length - 1)}${4 + n}`, fixo: 4, deitada: true, n};
}
function livroTudo(L, hoje, hora){
  const de = e => L.filter(x => x.estado === e), seg = (a, b) => (a.data || '9').localeCompare(b.data || '9') || b.comissao - a.comissao, dt = (d, e) => c(d, d ? e || 'dt' : 'txC');
  const ordCli = x => x.sit === 'Espera a entrada' ? 2 : x.tarde ? 0 : 1, rec = de('receber').sort(seg), cli = de('cliente').sort((a, b) => ordCli(a) - ordCli(b) || seg(a, b)), cai = de('recebida').sort((a, b) => (b.data || '0').localeCompare(a.data || '0') || a.grupo.localeCompare(b.grupo) || b.comissao - a.comissao);
  const ini = x => [c(x.grupo, 'tx'), c(onde(x), 'tx'), c(x.cliente, 'tx'), c(x.comissao, 'din')], sit = x => c(x.sit, x.tarde ? 'al' : 'txI'), fim = (x, e) => [c(x.corretor, e || 'tx'), c(x.fortal, 'dinZ'), c(x.doCorretor, 'dinZ')];
  const W = [22, 20, 28, 17], aR = abaLista('A receber', 'A receber: o cliente já pagou', ['Construtora', 'Unidade', 'Cliente', 'Comissão>', 'Situação<', 'Previsto para|', 'Cliente pagou|', 'Parcela|', 'Corretor', 'Fortal>', 'Corretor recebe>'], rec, x => [...ini(x), sit(x), dt(x.data), dt(x.pagouEm), c(x.parcela, 'txC'), ...fim(x)], [...W, 20, 14, 14, 15, 18, 14, 16]);
  const aC = abaLista('Falta o cliente pagar', 'Falta o cliente pagar', ['Construtora', 'Unidade', 'Cliente', 'Comissão>', 'Vence em|', 'Situação<', 'Parcela|', 'Cliente paga>', 'Corretor<', 'Fortal>', 'Corretor recebe>'], cli, x => [...ini(x), dt(x.data), sit(x), c(x.parcela, 'txC'), c(x.valorCliente, 'dinZ'), ...fim(x, 'txI')], [...W, 13, 20, 15, 15, 18, 14, 16]);
  const aP = abaLista('Recebidas', 'Comissões já recebidas', ['Construtora', 'Unidade', 'Cliente', 'Comissão>', 'Recebida em|', 'Parcela|', 'Corretor', 'Fortal>', 'Corretor recebe>', 'Observação'], cai, x => [...ini(x), dt(x.data), c(x.parcela, 'txC'), ...fim(x), c(x.sit, 'tx')], [...W, 14, 15, 18, 14, 16, 25]);
  const aG = abaLista('Programados', 'Repasses programados e lançamentos a revisar, sem cobrança confirmada', ['Construtora', 'Unidade', 'Cliente', 'Comissão>', 'Repasse previsto|', 'Situação<', 'Parcela|', 'Corretor', 'Fortal>', 'Corretor recebe>'], de('programado').sort(seg), x => [...ini(x), dt(x.data), sit(x), c(x.parcela, 'txC'), ...fim(x)], [...W, 18, 24, 15, 18, 14, 16]);
  // resumo: uma linha por construtora, com a JRA na frente
  const gs = [...new Set(L.map(x => x.grupo))].map(g => { const xs = L.filter(x => x.grupo === g), v = f => S(xs.filter(f), x => x.comissao), a = v(x => x.estado === 'receber' && x.agora), f = v(x => x.estado === 'receber' && !x.agora), p = v(x => x.estado === 'cliente'), r = v(x => x.estado === 'recebida'), prog = v(x => x.estado === 'programado'); return {g, a, f, p, r, prog, t: cent(a + f + p + r + prog)}; })
    .sort((a, b) => (b.g === 'JRA') - (a.g === 'JRA') || b.a - a.a || b.t - a.t);
  const faixa = (aba, col, n) => `'${aba}'!$${col}$5:$${col}$${4 + n}`, FR = ['Mais para a frente', 'No financiamento'], i0 = 5, iF = Math.max(i0, i0 + gs.length - 1), rR = k => faixa('A receber', k, aR.n), rC = k => faixa('Falta o cliente pagar', k, aC.n), rP = k => faixa('Recebidas', k, aP.n), rG = k => faixa('Programados', k, aG.n);
  const linha = (g, i) => { const k = i0 + i, frente = FR.map(s => `SUMIFS(${rR('D')},${rR('A')},$A${k},${rR('E')},"${s}")`).join('+'); return [c(g.g, 'tx'), c(g.a, 'dinZ', `SUMIFS(${rR('D')},${rR('A')},$A${k})-C${k}`), c(g.f, 'dinZ', frente), c(g.p, 'dinZ', `SUMIFS(${rC('D')},${rC('A')},$A${k})`), c(g.r, 'dinZ', `SUMIFS(${rP('D')},${rP('A')},$A${k})`), c(g.prog, 'dinZ', `SUMIFS(${rG('D')},${rG('A')},$A${k})`), c(g.t, 'dinZ', `SUM(B${k}:F${k})`)]; };
  const parte = (rot, campo, kR, kC, kP, kG) => { const s = f => S(L.filter(f), x => x[campo]), v = [s(x => x.estado === 'receber' && x.agora), s(x => x.estado === 'receber' && !x.agora), s(x => x.estado === 'cliente'), s(x => x.estado === 'recebida'), s(x => x.estado === 'programado')], k = iF + 2 + (campo === 'fortal' ? 0 : 1); return [c(rot, 'nada'), c(v[0], 'dinS', `SUM(${rR(kR)})-C${k}`), c(v[1], 'dinS', FR.map(z => `SUMIFS(${rR(kR)},${rR('E')},"${z}")`).join('+')), c(v[2], 'dinS', `SUM(${rC(kC)})`), c(v[3], 'dinS', `SUM(${rP(kP)})`), c(v[4], 'dinS', `SUM(${rG(kG)})`), c(S(v, n => n), 'dinS', `SUM(B${k}:F${k})`)]; };
  const tot = k => S(gs, g => g[k]), linhasR = gs.length ? gs.map(linha) : [[c('Nenhuma comissão', 'tx'), ...[0, 0, 0, 0, 0, 0].map(() => c(0, 'dinZ'))]];
  const resumo = {nome: 'Resumo', larg: [28, 19, 20, 22, 21, 20, 21], fixo: 4, deitada: true, linhas: [[c(`Comissões da Fortal, ${dmy(hoje)}`, 'titulo')], [c(`Comissão cheia, antes de separar a parte do corretor. Dados do Radar${hora ? ` às ${hora}` : ''}.`, 'sub')], [],
    [c('Construtora', 'cab'), c('A receber agora', 'cabD'), c('Mais para a frente', 'cabD'), c('Falta o cliente pagar', 'cabD'), c('Já recebida', 'cabD'), c('Programados e revisão', 'cabD'), c('Total', 'cabD')], ...linhasR,
    [c('Total', 'tot'), ...['a', 'f', 'p', 'r', 'prog', 't'].map((k, i) => c(tot(k), 'totD', `SUM(${LET(i + 1)}${i0}:${LET(i + 1)}${iF})`))],
    parte('Fica com a Fortal', 'fortal', 'J', 'J', 'H', 'I'), parte('Vai para os corretores', 'doCorretor', 'K', 'K', 'I', 'J')]};
  const J = fechamentos(L).find(x => x.grupo === 'JRA');
  return {arquivo: `Comissões da Fortal ${dmy(hoje, '-')}.xlsx`, abas: [resumo, abaFechamento('JRA', J ? J.linhas : [], hoje), aR, aC, aP, aG]};
}
const semBarra = t => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const livroFechamento = (g, L, hoje) => ({arquivo: `Fechamento ${semBarra(g)} ${dmy(hoje, '-')}.xlsx`, abas: [abaFechamento(g, L, hoje)]});

/* ---------- o arquivo .xlsx ---------- */
const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, k => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[k]));
const DIN = '"R$"\\ #,##0.00', DINZ = `${DIN};-${DIN};""`, FIO = 'D9D9D9';
const EST = {
  titulo: {b: 1, sz: 14}, sub: {cor: '666666'}, nada: {}, topo: {b: 1}, topoD: {b: 1, fmt: DIN, al: 'right'},
  cab: {b: 1, fundo: 'F3F3F3', pe: ['thin', 'BDBDBD']}, cabD: {b: 1, fundo: 'F3F3F3', pe: ['thin', 'BDBDBD'], al: 'right'}, cabC: {b: 1, fundo: 'F3F3F3', pe: ['thin', 'BDBDBD'], al: 'center'},
  tx: {pe: ['thin', FIO], al: 'left'}, txC: {pe: ['thin', FIO], al: 'center'}, din: {pe: ['thin', FIO], fmt: DIN}, dinZ: {pe: ['thin', FIO], fmt: DINZ}, dt: {pe: ['thin', FIO], fmt: 'dd/mm/yyyy', al: 'center'},
  txI: {pe: ['thin', FIO], al: 'left', rec: 1}, cabI: {b: 1, fundo: 'F3F3F3', pe: ['thin', 'BDBDBD'], al: 'left', rec: 1}, al: {pe: ['thin', FIO], cor: 'B3261E', al: 'left', rec: 1}, alC: {pe: ['thin', FIO], cor: 'B3261E', al: 'center'},
  st: {topo: ['thin', '000000']}, stD: {topo: ['thin', '000000'], fmt: DIN}, dinS: {fmt: DIN}, tot: {b: 1, sz: 12, topo: ['medium', '000000']}, totD: {b: 1, sz: 12, topo: ['medium', '000000'], fmt: DIN}
};
function estilos(){
  const un = xs => [...new Set(xs)], F = ['<font><sz val="10"/><name val="Arial"/><family val="2"/></font>'], P = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], B = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], N = un(Object.values(EST).map(e => e.fmt).filter(Boolean)), poe = (A, x) => { let i = A.indexOf(x); if(i < 0) i = A.push(x) - 1; return i; };
  const lado = (n, l) => l ? `<${n} style="${l[0]}"><color rgb="FF${l[1]}"/></${n}>` : `<${n}/>`, ids = {}, xf = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  for(const [k, e] of Object.entries(EST)){
    const f = poe(F, `<font>${e.b ? '<b/>' : ''}<sz val="${e.sz || 10}"/>${e.cor ? `<color rgb="FF${e.cor}"/>` : ''}<name val="Arial"/><family val="2"/></font>`), p = e.fundo ? poe(P, `<fill><patternFill patternType="solid"><fgColor rgb="FF${e.fundo}"/><bgColor indexed="64"/></patternFill></fill>`) : 0, b = e.topo || e.pe ? poe(B, `<border><left/><right/>${lado('top', e.topo)}${lado('bottom', e.pe)}<diagonal/></border>`) : 0, n = e.fmt ? 164 + N.indexOf(e.fmt) : 0;
    ids[k] = xf.push(`<xf numFmtId="${n}" fontId="${f}" fillId="${p}" borderId="${b}" xfId="0"${n ? ' applyNumberFormat="1"' : ''}${f ? ' applyFont="1"' : ''}${p ? ' applyFill="1"' : ''}${b ? ' applyBorder="1"' : ''}${e.al ? ` applyAlignment="1"><alignment horizontal="${e.al}"${e.rec ? ' indent="1"' : ''}/></xf>` : '/>'}`) - 1;
  }
  const lista = (t, A) => `<${t} count="${A.length}">${A.join('')}</${t}>`;
  return {ids, xml: CAB + `<styleSheet xmlns="${MAIN}">${lista('numFmts', N.map((x, i) => `<numFmt numFmtId="${164 + i}" formatCode="${X(x)}"/>`))}${lista('fonts', F)}${lista('fills', P)}${lista('borders', B)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${lista('cellXfs', xf)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`};
}
const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PAC = 'http://schemas.openxmlformats.org/package/2006/';
function xlsx(livro){
  const E = estilos(), txt = [], onde = new Map(), poe = s => { if(!onde.has(s)) onde.set(s, txt.push(s) - 1); return onde.get(s); };
  const cel = (x, i, j) => {
    if(x == null) return ''; const o = typeof x === 'object' ? x : {v: x}, r = LET(j) + (i + 1), s = o.e ? ` s="${E.ids[o.e]}"` : '';
    if(o.v == null || o.v === '') return s ? `<c r="${r}"${s}/>` : ''; if(o.f) return `<c r="${r}"${s}><f>${X(o.f)}</f><v>${o.v}</v></c>`;
    if(o.e === 'dt') return `<c r="${r}"${s}><v>${dia(o.v) + 25569}</v></c>`; if(typeof o.v === 'number') return `<c r="${r}"${s}><v>${o.v}</v></c>`; return `<c r="${r}"${s} t="s"><v>${poe(o.v)}</v></c>`;
  };
  const folha = (a, k) => CAB + `<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${k ? '' : ' tabSelected="1"'} workbookViewId="0">${a.fixo ? `<pane ySplit="${a.fixo}" topLeftCell="A${a.fixo + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${a.fixo + 1}" sqref="A${a.fixo + 1}"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${a.larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${a.linhas.map((l, i) => { const t = l.map((x, j) => cel(x, i, j)).join(''); return t ? `<row r="${i + 1}">${t}</row>` : ''; }).join('')}</sheetData>${a.filtro ? `<autoFilter ref="${a.filtro}"/>` : ''}`
    + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${a.deitada ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const nome = a => semBarra(a.nome).replace(/[[\]']/g, '').slice(0, 31), fs = livro.abas.map((a, k) => [`xl/worksheets/sheet${k + 1}.xml`, folha(a, k)]), abs = r => r.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2');
  const def = livro.abas.flatMap((a, k) => [a.filtro ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${k}" hidden="1">'${X(nome(a))}'!${abs(a.filtro)}</definedName>` : '', a.fixo ? `<definedName name="_xlnm.Print_Titles" localSheetId="${k}">'${X(nome(a))}'!$${a.fixo}:$${a.fixo}</definedName>` : '']).join('');
  return zip([['[Content_Types].xml', CAB + `<Types xmlns="${PAC}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${fs.map(f => `<Override PartName="/${f[0]}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', CAB + `<Relationships xmlns="${PAC}relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', CAB + `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${livro.abas.map((a, k) => `<sheet name="${X(nome(a))}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</sheets>${def ? `<definedNames>${def}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', CAB + `<Relationships xmlns="${PAC}relationships">${fs.map((f, k) => `<Relationship Id="rId${k + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join('')}<Relationship Id="rId${fs.length + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${fs.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ...fs, ['xl/styles.xml', E.xml], ['xl/sharedStrings.xml', CAB + `<sst xmlns="${MAIN}" uniqueCount="${txt.length}">${txt.map(s => `<si><t xml:space="preserve">${X(s)}</t></si>`).join('')}</sst>`]]);
}
// zip sem compressão: o arquivo inteiro das comissões tem uns 400 KB
const TAB = (() => { const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let k = n; for(let i = 0; i < 8; i++) k = k & 1 ? 0xEDB88320 ^ (k >>> 1) : k >>> 1; t[n] = k >>> 0; } return t; })();
function crc(d){ let k = 0xFFFFFFFF; for(let i = 0; i < d.length; i++) k = TAB[(k ^ d[i]) & 255] ^ (k >>> 8); return (k ^ 0xFFFFFFFF) >>> 0; }
function zip(arqs){
  const enc = new TextEncoder(), P = [], C = []; let pos = 0; const H = (n, f) => { const b = new Uint8Array(n); f(new DataView(b.buffer)); return b; };
  for(const [nome, t] of arqs){
    const n = enc.encode(nome), d = enc.encode(t), k = crc(d), comum = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x5C21, true); v.setUint32(o + 10, k, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
    P.push(H(30, v => { v.setUint32(0, 0x04034B50, true); comum(v, 4); }), n, d); C.push(H(46, v => { v.setUint32(0, 0x02014B50, true); v.setUint16(4, 20, true); comum(v, 6); v.setUint32(42, pos, true); }), n); pos += 30 + n.length + d.length;
  }
  const tc = C.reduce((a, x) => a + x.length, 0); C.push(H(22, v => { v.setUint32(0, 0x06054B50, true); v.setUint16(8, arqs.length, true); v.setUint16(10, arqs.length, true); v.setUint32(12, tc, true); v.setUint32(16, pos, true); }));
  const R = new Uint8Array(pos + tc + 22); let i = 0; [...P, ...C].forEach(x => { R.set(x, i); i += x.length; }); return R;
}

/* ---------- a folha de escolher (celular e computador) ---------- */
const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, k => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[k]));
const telas = () => window.RadarTelas || null, pode = () => { const A = window.RadarApp, n = A && typeof A.nivel === 'function' ? A.nivel() : null; return n === 'admin' || n === 'time'; };
const toque = () => window.matchMedia('(pointer: coarse)').matches && typeof navigator.canShare === 'function'; // no celular o arquivo sai pelo menu de compartilhar
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const V2 = v => BRL.format(v || 0); // com o espaço que não quebra a linha
const U = {L: [], fs: [], aberto: '', fora: new Set(), copiou: false, aviso: '', de: '', erro: false, volta: null};
const CSS = `
#plFolha{width:min(540px,100%);height:100%;overflow:hidden;background:var(--chao);border-left:1px solid var(--fio);display:flex;flex-direction:column;color:var(--tx);font-size:15px;line-height:1.4;font-variant-numeric:tabular-nums;animation:ra-lado .26s cubic-bezier(.2,.7,.3,1)}
:where(#plFolha) :is(h2,h3,p,ul){margin:0;padding:0;list-style:none}
#plFolha .ra-x{width:44px;height:44px;flex:none}
#plFolha :is(button,input):focus-visible{outline:2px solid var(--ouro-t);outline-offset:2px}
.pl-cab{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 22px;border-bottom:1px solid var(--fio);background:linear-gradient(180deg,var(--ceu1),var(--ceu2))}
.pl-cab h2{font:400 28px/1.12 var(--letra-t);outline:none}
.pl-corpo{flex:1;overflow:auto;padding:0 22px 28px;overscroll-behavior:contain}
.pl-sec{padding-top:22px}
.pl-sec h3{font:400 21px/1.15 var(--letra-t);margin-bottom:5px}
.pl-sec .por{color:var(--tx2);font-size:14px;margin-bottom:13px}
.pl-tudo{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 16px;align-items:center;padding-bottom:4px}
.pl-tudo .por{margin:0}.pl-tudo .pl-bt{flex:none;min-width:104px}.pl-tudo .pl-av{grid-column:1/-1}
.pl-g{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 14px;width:100%;min-height:58px;padding:10px 0;border:0;border-top:1px solid var(--fio);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;align-items:baseline}
.pl-g b,.pl-g .v{font-weight:600}.pl-g .v{text-align:right;white-space:nowrap}
.pl-g small{font-size:13.5px;color:var(--tx3)}.pl-g .ac{text-align:right;color:var(--ouro-t);font-weight:600;font-size:13.5px}
#plFolha .al{color:var(--alerta)}.pl-g .al{white-space:nowrap}
.pl-ab{padding:0 0 10px}
.pl-i{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:0 12px;align-items:center;min-height:54px;padding:7px 0;border-top:1px solid var(--fio);cursor:pointer;font-size:14.5px}
.pl-i input{width:20px;height:20px;margin:0;accent-color:var(--ouro)}
.pl-i span{overflow-wrap:anywhere}.pl-i small{display:inline-block;width:100%;color:var(--tx2);font-size:13px}.pl-i .v{white-space:nowrap}
.pl-i:has(input:not(:checked)) :is(span,.v){color:var(--tx3);text-decoration:line-through}
.pl-pe{border-top:1px solid var(--fio2);background:var(--piso);padding:12px 22px calc(14px + env(safe-area-inset-bottom,0px))}
.pl-tot{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding-bottom:11px;color:var(--tx2);font-size:14px}
.pl-tot b{font:400 27px/1.05 var(--letra-t);font-variant-numeric:normal;color:var(--tx);white-space:nowrap}
.pl-bts{display:flex;flex-wrap:wrap;gap:9px}
.pl-bt{flex:1 1 170px;min-height:48px;border-radius:4px;border:1px solid var(--fio2);background:none;color:var(--tx);font:inherit;font-weight:600;padding:0 14px;cursor:pointer}
.pl-bt.cheia{background:var(--bt);color:var(--bt-tx);border-color:transparent}
.pl-bt[disabled]{opacity:.5;cursor:default}
.pl-av{padding-top:10px;font-size:14px;color:var(--tx2)}.pl-av:empty{display:none}
@media (max-width:820px){#plFolha{height:100dvh;border-left:0;animation:ra-sobe .26s cubic-bezier(.2,.7,.3,1)}.pl-cab{padding:calc(12px + env(safe-area-inset-top,0px)) 20px 12px}.pl-corpo{padding:0 20px 24px}.pl-pe{padding-left:20px;padding-right:20px}}
@media (prefers-reduced-motion:reduce){#plFolha{animation:none}}
`;
const chave = x => `${x.id}:${x.idx}`, vao = f => f.linhas.filter(x => !U.fora.has(chave(x)));
function ler(){ const t = telas(); U.L = linhas(t.vendas(), t.motor, t.config(), t.hoje()); U.fs = fechamentos(U.L); }
function item(x){
  const k = chave(x), onde1 = x.grupo === x.projeto ? (x.unidade ? `un. ${x.unidade}` : '') : [x.projeto, x.unidade].filter(Boolean).join(' ');
  return `<label class="pl-i"><input type="checkbox" data-linha="${esc(k)}"${U.fora.has(k) ? '' : ' checked'}><span>${esc([onde1, x.cliente].filter(Boolean).join(', '))}<small>${esc(x.parcela)}${x.tarde ? `, <span class="al">${esc(x.sit.toLowerCase())}</span>` : x.pagouEm ? `, pagou em ${dmy(x.pagouEm).slice(0, 5)}` : ''}</small></span><span class="v">${V2(x.comissao)}</span></label>`;
}
function bloco(f){
  const on = U.aberto === f.grupo, n = new Set(f.linhas.map(x => x.id)).size;
  return `<li><button type="button" class="pl-g" data-g="${esc(f.grupo)}" aria-expanded="${on}"><b>${esc(f.grupo)}</b><span class="v">${V2(f.total)}</span><small>${pl(f.linhas.length, 'parcela', 'parcelas')} de ${pl(n, 'venda', 'vendas')}${f.tarde ? `, <span class="al">${V2(f.tarde)} em atraso</span>` : ''}</small><span class="ac">${on ? 'Fechar' : 'Ver'}</span></button>${on ? `<div class="pl-ab">${f.linhas.map(item).join('')}</div>` : ''}</li>`;
}
const aviso = de => `<p class="pl-av${U.erro ? ' al' : ''}" role="status">${U.de === de ? esc(U.aviso) : ''}</p>`;
// o total e os botões do fechamento aberto ficam presos embaixo, sempre à vista
function pe(f){
  const fica = vao(f), n = f.linhas.length, sem = fica.length ? '' : ' disabled';
  return `<footer class="pl-pe"><p class="pl-tot"><span>${esc(f.grupo)}, ${fica.length === n ? pl(n, 'parcela', 'parcelas') : `${fica.length} de ${n} parcelas`}</span><b data-total>${V2(S(fica, x => x.comissao))}</b></p><div class="pl-bts"><button type="button" class="pl-bt cheia" data-planilha${sem}>${toque() ? 'Mandar a planilha' : 'Baixar a planilha'}</button><button type="button" class="pl-bt" data-texto${sem}>${U.copiou ? 'Texto copiado' : 'Copiar o texto'}</button></div>${aviso('fecha')}</footer>`;
}
function pintar(){
  const el = $('plFolha'); if(!el) return; const c = el.querySelector('.pl-corpo'), y = c ? c.scrollTop : 0, a = document.activeElement, foco = a && el.contains(a) ? ['data-linha', 'data-g', 'data-planilha', 'data-texto', 'data-tudo', 'data-fechar'].filter(k => a.hasAttribute(k)).map(k => `[${k}="${String(a.getAttribute(k)).replace(/["\\]/g, '\\$&')}"]`)[0] : '';
  const f = U.fs.find(x => x.grupo === U.aberto);
  el.innerHTML = '<header class="pl-cab"><h2 id="plTit" tabindex="-1">Planilhas</h2><button class="ra-x" type="button" data-fechar aria-label="Fechar">×</button></header><div class="pl-corpo">'
    + `<section class="pl-sec pl-tudo"><div><h3>Todas as comissões</h3><p class="por">Resumo, JRA, a receber, parcelas de clientes, recebidas e programados</p></div><button type="button" class="pl-bt" data-tudo>${toque() ? 'Mandar' : 'Baixar'}</button>${aviso('tudo')}</section>`
    + `<section class="pl-sec"><h3>Fechamento da construtora</h3><p class="por">${U.fs.length ? 'O que o cliente já pagou e ela ainda não mandou. Desmarque o que não vai agora.' : 'Nenhuma construtora deve comissão agora.'}</p><ul>${U.fs.map(bloco).join('')}</ul></section></div>${f ? pe(f) : ''}`;
  el.querySelector('.pl-corpo').scrollTop = y; if(foco){ const b = el.querySelector(foco); if(b) b.focus({preventScroll: true}); }
}
async function guardar(livro, de){
  U.aviso = ''; U.de = de; U.erro = false;
  try{ const d = await window.claude.use('downloads'); await d.save({filename: livro.arquivo, data: new Blob([xlsx(livro)], {type: TIPO})}); if(!toque()) U.aviso = `${livro.arquivo} está nos downloads.`; }
  catch(e){ if(!(e && e.code === 'declined')){ console.error(e); U.erro = true; U.aviso = 'Não deu para gerar a planilha agora. Tente de novo.'; } }
  pintar();
}
function clicou(e){
  const q = s => e.target.closest(s), t = telas(), f = U.fs.find(x => x.grupo === U.aberto); let b;
  if(q('[data-fechar]')) return fechar();
  if((b = q('[data-g]'))){ U.aberto = U.aberto === b.dataset.g ? '' : b.dataset.g; U.copiou = false; return pintar(); }
  if(q('[data-planilha]') && f) return guardar(livroFechamento(f.grupo, vao(f), t.hoje()), 'fecha');
  if(q('[data-texto]') && f){ if(t.copiar) t.copiar(texto(f.grupo, vao(f))); U.copiou = true; pintar(); return setTimeout(() => { U.copiou = false; pintar(); }, 2500); }
  if(q('[data-tudo]')) return guardar(livroTudo(U.L, t.hoje(), new Date().toTimeString().slice(0, 5)), 'tudo');
}
function marcou(e){ const k = e.target.dataset && e.target.dataset.linha; if(!k) return; if(e.target.checked) U.fora.delete(k); else U.fora.add(k); U.copiou = false; pintar(); }
function tecla(e){
  const el = $('plFolha'); if(!el) return; if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); return fechar(); }
  if(e.key !== 'Tab') return; const xs = [...el.querySelectorAll('button:not([disabled]),input')], i = xs.indexOf(document.activeElement); if(e.shiftKey ? i <= 0 : i === xs.length - 1){ e.preventDefault(); xs[e.shiftKey ? xs.length - 1 : 0].focus(); }
}
function fechar(){ const f = $('plFundo'); if(f) f.remove(); document.removeEventListener('keydown', tecla, true); let v = U.volta; if(v && !v.isConnected) v = document.querySelector('#raReceber [data-plan]'); if(v && v.focus) v.focus({preventScroll: true}); U.volta = null; }
function abrir(g){
  const t = telas(); if(!t || !t.motor || !pode()) return false; if($('plFundo')) fechar();
  if(!$('plCss')){ const s = document.createElement('style'); s.id = 'plCss'; s.textContent = CSS; document.head.appendChild(s); }
  Object.assign(U, {volta: document.activeElement, fora: new Set(), copiou: false, aviso: '', erro: false}); ler(); U.aberto = U.fs.some(f => f.grupo === g) ? g : U.fs.length ? U.fs[0].grupo : '';
  const f = document.createElement('div'); f.className = 'ra-fundo'; f.id = 'plFundo'; f.style.zIndex = '75'; f.innerHTML = '<aside id="plFolha" role="dialog" aria-modal="true" aria-labelledby="plTit"></aside>'; document.body.appendChild(f);
  f.addEventListener('click', e => { if(e.target === f) fechar(); else clicou(e); }); f.addEventListener('change', marcou); document.addEventListener('keydown', tecla, true);
  pintar(); const h = $('plTit'); if(h) h.focus({preventScroll: true}); return true;
}

window.RadarPlanilha = {grupo, linhas, fechamentos, texto, livroFechamento, livroTudo, xlsx, abrir, pode};
})();

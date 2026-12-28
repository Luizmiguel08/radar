/* Radar de Comissões · regras de cada construtora e conferência da venda que chega do CRM (25/12/2026)
   Só conta e compara: não mexe na tela, não grava e não conhece nenhuma venda. Quem usa: lancar.js (Vendas do CRM), receber.js e inicio.js.
   Ficha da construtora (Ajustes › Construtoras): pct, jeito, atoMin, quem e boleto. Jeitos de receber a comissão, gravados em cada venda:
   cliente (acompanha o cliente: metade da entrada e metade de cada parcela), vista (de uma vez, depois da entrada),
   cronograma (parcelada, com as datas da pagadoria ou da construtora) e financiamento (só quando sair o financiamento).
   Na ficha existe também "ato": ato bom paga de uma vez, ato pequeno vai para o cronograma. */
(function(){
'use strict';
const nz = t => String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const cent = v => Math.round(v * 100) / 100;
const JEITOS = {
  cliente: 'Acompanha o cliente', vista: 'De uma vez, depois da entrada', cronograma: 'Parcelada, com cronograma', financiamento: 'Só quando sair o financiamento'
};
const ATO_MIN = 12; // % do imóvel: nas vendas fora da JRA desde agosto de 2026, daqui para cima a comissão caiu de uma vez
const ATO_DUVIDA = 10; // entre isto e o mínimo já aconteceu dos dois jeitos: pede para confirmar

/* ---------- ficha da construtora ---------- */
function ficha(cfg, nome){
  const c = ((cfg && cfg.construtoras) || []).find(x => nz(x.nome) === nz(nome));
  if(!c) return {nome: String(nome || '').trim(), existe: false, pct: null, jeito: '', certa: false, atoMin: ATO_MIN, quem: '', boleto: false};
  const certa = c.jeito === 'ato' || Object.prototype.hasOwnProperty.call(JEITOS, String(c.jeito || ''));
  const atoMin = c.atoMin != null && c.atoMin !== '' && num(c.atoMin) > 0 && num(c.atoMin) <= 100 ? num(c.atoMin) : ATO_MIN;
  return {nome: c.nome, existe: true, pct: c.pct == null || c.pct === '' ? null : num(c.pct), jeito: certa ? c.jeito : num(c.pct) >= 5 ? 'cliente' : 'ato', certa, atoMin, quem: String(c.quem || '').trim(), boleto: !!c.boleto};
}
// o jeito de uma venda, pela ficha e pelo tamanho do ato
function jeitoDaVenda(F, valor, entrada){
  const ato = num(valor) > 0 ? num(entrada) / num(valor) * 100 : 0;
  if(!F || !F.jeito) return {jeito: '', ato, duvida: false};
  if(F.jeito !== 'ato') return {jeito: F.jeito, ato, duvida: false};
  if(ato >= F.atoMin - 0.005) return {jeito: 'vista', ato, duvida: false};
  return {jeito: 'cronograma', ato, duvida: ato >= ATO_DUVIDA};
}

/* ---------- % das últimas vendas da construtora ---------- */
function pctUsadas(vendas, nome, n){
  return (vendas || []).filter(s => s && !s.excluida && s.statusContrato !== 'distrato' && num(s.pct) > 0 && nz(s.construtora) === nz(nome))
    .sort((a, b) => String(b.dataVenda || b.dataEntrada || '').localeCompare(String(a.dataVenda || a.dataEntrada || '')))
    .slice(0, n || 4).map(s => ({pct: num(s.pct), un: s.unidade || '', data: s.dataVenda || s.dataEntrada || ''}));
}
// duas das três últimas com o mesmo %, diferente do cadastro
function pctSugerida(vendas, nome, pct){
  const c = new Map(); pctUsadas(vendas, nome, 3).forEach(x => c.set(x.pct, (c.get(x.pct) || 0) + 1));
  const [p, q] = [...c].sort((a, b) => b[1] - a[1])[0] || [];
  return q >= 2 && p !== pct ? p : null;
}

/* ---------- o projeto do CRM é qual construtora do Radar? ----------
   Vale a venda como está hoje no Radar (o corretor às vezes registra o projeto do lead, e o dono acerta depois). */
function acharProjeto(projeto, {vendas, mapa, nomes, valor, parecido}){
  const k = nz(projeto), usos = new Map(), faixa = {};
  if(!k) return {nome: '', duvida: false, nova: true, opcoes: []};
  (vendas || []).forEach(s => {
    if(!s || s.excluida || !s.construtora) return;
    const v = num(s.valorImovel); if(v > 0){ const f = faixa[s.construtora] || (faixa[s.construtora] = [v, v]); f[0] = Math.min(f[0], v); f[1] = Math.max(f[1], v); }
    if(s.origemCrm && nz(s.origemCrm.projeto) === k) usos.set(s.construtora, (usos.get(s.construtora) || 0) + 1);
  });
  const lista = [...usos].sort((a, b) => b[1] - a[1]), tot = lista.reduce((a, x) => a + x[1], 0);
  if(lista.length === 1 || (lista.length && tot >= 5 && lista[0][1] / tot >= 0.85)) return {nome: lista[0][0], duvida: false, nova: false, opcoes: []};
  if(lista.length){
    const v = num(valor), cabe = v > 0 ? lista.filter(([n]) => { const f = faixa[n]; return f && v >= f[0] * 0.95 && v <= f[1] * 1.05; }) : [];
    return {nome: (cabe[0] || lista[0])[0], duvida: true, nova: false, opcoes: lista.map(([nome, n]) => ({nome, n}))};
  }
  const ensinado = (mapa || {})[projeto];
  const nome = ensinado && (nomes || []).includes(ensinado) ? ensinado : (parecido ? parecido(projeto) : '');
  return {nome: nome || '', duvida: false, nova: !nome, opcoes: []};
}

/* ---------- cronograma colado do portal, do PDF ou escrito por extenso ---------- */
const ultimoDia = (y, m) => new Date(y, m, 0).getDate();
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function maisMeses(data, n){ const [y, m, d] = data.split('-').map(Number), k = y * 12 + m - 1 + n, yy = Math.floor(k / 12), mm = k % 12 + 1; return iso(yy, mm, Math.min(d, ultimoDia(yy, mm))); }
function lerData(d, m, y){ y = +y; if(y < 100) y += 2000; m = +m; d = +d; return y >= 2020 && y <= 2060 && m >= 1 && m <= 12 && d >= 1 && d <= ultimoDia(y, m) ? iso(y, m, d) : ''; }
const lerValor = t => cent(parseFloat(String(t).replace(/\./g, '').replace(',', '.')));
function iguais(n, total, data){
  n = Math.max(1, Math.min(600, Math.round(num(n)))); const v = Math.floor(num(total) / n * 100 + 1e-6) / 100, L = [];
  for(let i = 0; i < n; i++) L.push({data: maisMeses(data, i), valor: i === n - 1 ? cent(num(total) - v * (n - 1)) : v});
  return L;
}
function lerCronograma(texto, total){
  const t = String(texto || ''), fichas = [];
  const re = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)|(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/g; let m;
  while((m = re.exec(t))){
    if(m[7]) fichas.push({v: lerValor(m[7])});
    else fichas.push({d: m[1] ? lerData(m[3], m[2], m[1]) : lerData(m[4], m[5], m[6])});
  }
  // por extenso: "4x de R$ 4.005,08 a partir de 21/12/2026"
  const ext = /(\d{1,3})\s*(?:x|×|vezes|parcelas|boletos|pagamentos)\s*(?:iguais\s*)?(?:de\s*)?(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})/i.exec(t), datas = fichas.filter(f => f.d);
  if(ext && datas.length === 1 && +ext[1] > 1){ const v = lerValor(ext[2]), L = []; for(let i = 0; i < +ext[1]; i++) L.push({data: maisMeses(datas[0].d, i), valor: v}); return {linhas: L, colunas: [{soma: cent(v * L.length)}], escolhida: 0, soma: cent(v * L.length)}; }
  const primeira = fichas.findIndex(f => 'd' in f); if(primeira < 0 || !fichas.some(f => 'v' in f)) return null;
  // valor antes da data ("R$ 100,00 em 10/01") ou depois dela
  const antes = primeira > 0 && 'd' in fichas[fichas.length - 1], linhas = []; let atual = null, soltos = [];
  for(const f of fichas){
    if('v' in f){ if(antes) soltos.push(f.v); else if(atual) atual.vs.push(f.v); continue; }
    if(antes){ linhas.push({data: f.d, vs: soltos}); soltos = []; }
    else if(atual && !atual.vs.length) continue; // duas datas seguidas (vencimento e crédito): vale a primeira
    else linhas.push(atual = {data: f.d, vs: []});
  }
  const boas = linhas.filter(l => l.data && l.vs.length); if(!boas.length) return null;
  const nCol = Math.min(...boas.map(l => l.vs.length)), colunas = [];
  for(let c = 0; c < nCol; c++) colunas.push({soma: cent(boas.reduce((a, l) => a + l.vs[c], 0))});
  let escolhida = 0; if(num(total) > 0) colunas.forEach((c, i) => { if(c.soma > 0 && Math.abs(c.soma - total) < Math.abs(colunas[escolhida].soma - total)) escolhida = i; });
  const da = c => boas.map(l => ({data: l.data, valor: l.vs[c]})).filter(x => x.valor > 0).sort((a, b) => a.data.localeCompare(b.data));
  colunas.forEach((c, i) => { c.linhas = da(i); });
  return {linhas: colunas[escolhida].linhas, colunas, escolhida, soma: colunas[escolhida].soma};
}

/* ---------- nome do cliente ----------
   O lead muitas vezes entra com o nome do WhatsApp: letras em bolinha, letras pequenas de enfeite, emoji. Vira letra comum. */
const PEQUENAS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡ\0ʏᴢ', ABC = 'abcdefghijklmnopqrstuvwxyz';
function nomeLimpo(t){
  let s = '';
  for(const c of String(t == null ? '' : t).normalize('NFKC')){
    const k = c.codePointAt(0), p = PEQUENAS.indexOf(c);
    if(k >= 0x1F150 && k <= 0x1F169) s += String.fromCharCode(65 + k - 0x1F150); else if(k >= 0x1F170 && k <= 0x1F189) s += String.fromCharCode(65 + k - 0x1F170);
    else if(p >= 0) s += ABC[p]; else s += /[\p{L}\p{M}\p{N}'’. -]/u.test(c) ? c : ' ';
  }
  return s.replace(/\s+/g, ' ').trim().split(' ').map((w, i) => {
    if(w.length < 2 || /^[IVX]+$/.test(w) || (w !== w.toUpperCase() && w !== w.toLowerCase())) return w;
    const m = w.toLowerCase(); return i && /^(de|da|do|das|dos|e)$/.test(m) ? m : m.charAt(0).toUpperCase() + m.slice(1);
  }).join(' ');
}

/* ---------- conferência da venda que chega do CRM ----------
   Devolve a venda pronta para gravar e, para cada ponto, o estado: ok, ver (dá para lançar, mas olhe), falta (precisa responder)
   ou depois (entra agora e se completa quando o cronograma chegar). */
const reais = c => c == null ? '' : num(c) / 100;
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
const projetoDe = v => (v.projeto && v.projeto.nome) || v.projetoDigitado || '';
function conferir(item, {cfg, vendas, mapa, hoje, corretor, parecido}){
  const v = item.dados || {}, proj = projetoDe(v), valor = num(v.valorCents) / 100, entrada = num(v.entradaCents) / 100;
  const P = acharProjeto(proj, {vendas, mapa, nomes: ((cfg && cfg.construtoras) || []).map(c => c.nome), valor, parecido});
  const nome = P.nome || proj, F = ficha(cfg, nome), J = jeitoDaVenda(F, valor, entrada);
  const nCor = (v.corretor && v.corretor.nome) || '', cor = corretor ? corretor(nCor) : '';
  const sug = F.existe ? pctSugerida(vendas, F.nome, F.pct) : null;
  const obs = [v.financiamentoCents ? 'Financiamento ' + reais(v.financiamentoCents).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0}) : '', v.condicaoDePagamento || '', v.observacao || ''].filter(Boolean).join(' · ');
  const venda = {
    id: 'crm-' + item.crmId, cliente: nomeLimpo(v.lead && v.lead.nome), corretor: cor, construtora: nome, pct: F.pct == null ? '' : F.pct, valorImovel: valor || '',
    entrada: entrada || '', dataEntrada: v.entradaEm || '', dataVenda: v.dataDaVenda || hoje, parcela: v.semParcelas ? 0 : v.parcelaCents ? reais(v.parcelaCents) : 0,
    dataPrimeiraParcela: v.semParcelas ? '' : v.primeiraParcelaEm || '', unidade: [v.bloco, v.unidade].filter(Boolean).join(' · '), qtdUnidades: null, comissaoManual: null,
    statusContrato: v.cancelamento && v.cancelamento.motivo === 'distrato' ? 'distrato' : 'ativo', entradaPaga: false, statusEntrada: 'Em aberto', jeito: J.jeito, integral: J.jeito === 'vista',
    formaPagamento: J.jeito === 'cronograma' && F.boleto ? 'Pagadoria' : 'Pix', recebimentos: {}, obs,
    origemCrm: {id: item.crmId, revisao: item.revisao, corretor: nCor, projeto: proj, registradaEm: v.registradaEm || null, registradaPor: (v.registradaPor && v.registradaPor.nome) || ''}
  };
  const itens = [];
  itens.push({id: 'projeto', estado: !P.nome || !F.existe ? 'falta' : P.duvida ? 'ver' : 'ok', valor: nome, veio: proj, opcoes: P.opcoes});
  itens.push({id: 'corretor', estado: cor ? 'ok' : 'falta', valor: cor, veio: nCor});
  itens.push({id: 'comissao', estado: F.pct == null ? 'falta' : sug != null ? 'ver' : 'ok', valor: F.pct, sugestao: sug, ultimas: F.existe ? pctUsadas(vendas, F.nome, 3) : []});
  itens.push({id: 'jeito', estado: !J.jeito ? 'falta' : J.duvida ? 'ver' : J.jeito === 'cronograma' || J.jeito === 'financiamento' ? 'depois' : 'ok', valor: J.jeito, ato: J.ato, quem: F.quem, certa: F.certa});
  // a entrada só conta como paga quando alguém confirma: data que já passou não quer dizer que o cliente pagou
  let nota = !v.entradaEm ? 'Sem data de entrada no CRM' : '';
  if(v.entradaEm && v.dataDaVenda){ const d = diasEntre(v.dataDaVenda, v.entradaEm); if(d < -30 || d > 400) nota = 'Confira o ano da data da entrada'; }
  itens.push({id: 'entrada', estado: 'ver', valor: entrada, data: v.entradaEm || '', passou: !!(v.entradaEm && v.entradaEm <= hoje), nota});
  const cru = String((v.lead && v.lead.nome) || '').replace(/\s+/g, ' ').trim(), enfeite = nz(cru) !== nz(venda.cliente) || /\d/.test(cru);
  itens.push({id: 'cliente', estado: !venda.cliente ? 'falta' : enfeite || !venda.cliente.includes(' ') ? 'ver' : 'ok', valor: venda.cliente, veio: cru, nota: !venda.cliente ? 'Sem nome no CRM' : enfeite ? 'O nome veio do WhatsApp. Confira com o contrato' : 'Só o primeiro nome. Confira com o contrato'});
  return {venda, itens, ficha: F, pronta: !itens.some(x => x.estado === 'falta'), cancelada: !!v.cancelamento && venda.statusContrato !== 'distrato'};
}

/* ---------- CRM contra Radar, no mês ----------
   O CRM conta tudo o que está ativo lá; o Radar conta as vendas ativas daqui. Cada diferença cai num motivo, e os motivos somam a diferença. */
function contra(itens, vendas, mes){
  const doMes = d => String(d || '').slice(0, 7) === mes, valorDe = s => num(s.valorImovel);
  const V = (vendas || []).filter(s => s && !s.excluida), porId = new Map(V.map(s => [s.id, s])), vistos = new Set(), noCrm = new Set();
  const G = Object.fromEntries(['lancar', 'distrato', 'recusada', 'fora', 'valor', 'soRadar'].map(id => [id, {id, n: 0, vgv: 0, itens: []}]));
  const por = (id, v, x) => { const g = G[id]; g.n++; g.vgv = cent(g.vgv + v); g.itens.push(x); };
  let nC = 0, vC = 0;
  for(const it of itens || []){
    noCrm.add(it.crmId); const d = it.dados || {}, val = num(d.valorCents) / 100, conta = doMes(d.dataDaVenda) && !d.cancelamento && d.contaNoVgv !== false && (d.status || 'ativa') === 'ativa';
    const s = it.vendaId ? porId.get(it.vendaId) : null; if(s && it.status === 'aprovada') vistos.add(s.id);
    const noRadar = s && it.status === 'aprovada' && s.statusContrato !== 'distrato' && doMes(s.dataVenda) ? valorDe(s) : 0;
    if(!conta){ if(noRadar) por('valor', -noRadar, {item: it, venda: s}); continue; }
    nC++; vC += val;
    if(it.status === 'pendente') por('lancar', val, {item: it});
    else if(it.status === 'recusada') por('recusada', val, {item: it});
    else if(it.status === 'fora' || !s) por('fora', val, {item: it});
    else if(s.statusContrato === 'distrato') por('distrato', val, {item: it, venda: s});
    else if(Math.abs(val - noRadar) > 0.005) por('valor', cent(val - noRadar), {item: it, venda: s});
  }
  let nR = 0, vR = 0;
  for(const s of V){
    if(s.statusContrato === 'distrato' || !doMes(s.dataVenda)) continue;
    nR++; vR += valorDe(s); if(vistos.has(s.id)) continue;
    if(s.origemCrm && !noCrm.has(s.origemCrm.id)){ nC++; vC += valorDe(s); } // lançada há mais de 30 dias: já saiu da lista que o CRM manda
    else por('soRadar', -valorDe(s), {venda: s});
  }
  return {mes, crm: {n: nC, vgv: cent(vC)}, radar: {n: nR, vgv: cent(vR)}, dif: cent(vC - vR), grupos: Object.values(G).filter(g => g.n)};
}

/* ---------- o que foi vendido (VGV) ----------
   Regra do Luiz (26 e 27/12): o VGV é tudo o que foi vendido, igual ao CRM. Quem caiu depois continua na conta, à parte.
   A venda que está no CRM vale a data e o valor de lá; a que só existe aqui (antes do CRM, ou feita à mão), os daqui.
   crm: {itens, mapa} com a lista inteira do CRM, ou null. quando: começo da data, '2026-12' para o mês e '2026' para o ano */
function vendido(crm, vendas, quando){
  const itens = (crm && crm.itens) || [], mapa = (crm && crm.mapa) || {}, no = d => String(d || '').slice(0, quando.length) === quando;
  const porId = new Map((vendas || []).filter(Boolean).map(s => [s.id, s])), vistas = new Set(), linhas = [];
  const quem = nome => (mapa.corretor && mapa.corretor[nome]) || nome || '';
  // a obra das que não estão no Radar: a de mesmo nome daqui ou a que o projeto do CRM já virou em duas vendas ou mais. Uma vez só pode ter sido engano de cadastro
  const obras = new Map(), virou = new Map(); for(const s of porId.values()){ if(s.excluida || !s.construtora) continue; obras.set(nz(s.construtora), s.construtora); const p = s.origemCrm && nz(s.origemCrm.projeto); if(p){ if(!virou.has(p)) virou.set(p, new Map()); const m = virou.get(p); m.set(s.construtora, (m.get(s.construtora) || 0) + 1); } }
  const obra = nome => { const p = nz(nome), mais = [...(virou.get(p) || [])].sort((a, b) => b[1] - a[1])[0]; return obras.get(p) || (mais && mais[1] > 1 ? mais[0] : nome); };
  for(const it of itens){
    const d = it.dados || {}, s = it.vendaId ? porId.get(it.vendaId) : null, caiu = !!s && s.statusContrato === 'distrato';
    if(d.cancelamento || d.contaNoVgv === false || (d.status || 'ativa') !== 'ativa'){ if(s && caiu) vistas.add(s.id); continue; } // cancelada lá: só fica na conta se ainda estiver ativa aqui
    if(s) vistas.add(s.id);
    if(!no(d.dataDaVenda)) continue;
    const motivo = it.status === 'recusada' ? 'recusada' : caiu ? 'distrato' : it.status === 'pendente' ? 'lancar' : it.status === 'fora' ? 'fora' : !s || s.excluida ? 'excluida' : 'ativa';
    linhas.push({parte: motivo === 'ativa' ? 'valendo' : motivo === 'lancar' || motivo === 'fora' ? 'falta' : 'caiu', motivo, item: it, venda: s && !s.excluida ? s : null, data: d.dataDaVenda, valor: num(d.valorCents) / 100,
      corretor: s ? s.corretor : quem(d.corretor && d.corretor.nome), construtora: s ? s.construtora : obra(projetoDe(d))});
  }
  for(const s of porId.values()){
    const data = s.dataVenda || s.dataEntrada; if(s.excluida || vistas.has(s.id) || !no(data)) continue;
    const caiu = s.statusContrato === 'distrato'; linhas.push({parte: caiu ? 'caiu' : 'valendo', motivo: caiu ? 'distrato' : 'ativa', item: null, venda: s, data, valor: num(s.valorImovel), corretor: s.corretor, construtora: s.construtora});
  }
  return {quando, linhas, ...somarVendido(linhas)};
}
// a soma de um grupo de linhas: o total, as três partes e quanto delas está no CRM (para dizer se é igual ao de lá)
function somarVendido(linhas){
  const zero = () => ({n: 0, vgv: 0}), r = {n: 0, vgv: 0, partes: {valendo: zero(), caiu: zero(), falta: zero()}, crm: zero()}, por = (o, v) => { o.n++; o.vgv = cent(o.vgv + v); };
  for(const l of linhas){ por(r, l.valor); por(r.partes[l.parte], l.valor); if(l.item) por(r.crm, l.valor); }
  return r;
}

window.RadarRegras = {JEITOS, ATO_MIN, nz, nomeLimpo, ficha, jeitoDaVenda, pctUsadas, pctSugerida, acharProjeto, lerCronograma, iguais, maisMeses, projetoDe, conferir, contra, vendido, somarVendido};
})();

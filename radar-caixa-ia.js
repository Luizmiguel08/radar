/* Consulta do assistente ao Caixa. Só leitura. Cada resposta parte da sessão atual,
   sem histórico de extratos no chat, envio de movimentos para modelos ou cálculos por IA. */
(function (raiz) {
'use strict';
const BRL = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const real = c => BRL.format((c||0)/100);
const cent = v => Math.round(v * 100);
const soma = (xs, f) => xs.reduce((s,x)=>s+f(x),0);
const total = xs => soma(xs,x=>cent(x.sinal));
const entrou = xs => total(xs.filter(x=>x.direcao==='entrada'));
const saiu = xs => -total(xs.filter(x=>x.direcao==='saida'));
const perc = v => v.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const texto = t => String(t||'').replace(/[<>\u0000-\u001F]/g,' ').replace(/\s+/g,' ').trim().slice(0,135);
const norm = t => texto(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const dataBR = d => d ? d.slice(0,10).split('-').reverse().join('/') : 'sem data';
const anoMes = m => /^\d{4}-(0[1-9]|1[012])$/.test(m||'');
const nomeMes = m => new Date(m+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long', year:'numeric',timeZone:'America/Sao_Paulo'});
const hojeSP = () => new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const linha = (nome,valor,detalhe='')=>({nome,valor,detalhe});
const quant = (n,um='movimento',muitos='movimentos') => n+' '+(n===1?um:muitos);
const dinheiro = (nome,c,detalhe='')=>linha(nome,real(c),detalhe);
const titulo = {caixa:'Movimentações da conta',gastos:'Gastos da Fortal',lucro:'Resultado da operação',
  conciliacao:'Conciliação do Caixa',investimentos:'Caixinha',retiradas:'Retiradas dos sócios',repasses:'Repasses da Fortal',fixos:'Custos fixos'};
const aviso = resumo => ({titulo:'Caixa da Fortal',resumo,indicadores:[],secoes:[],nota:'',estado:{},perguntas:[]});
const nivel = ()=>{
  const app=raiz.RadarApp;
  if(typeof app?.estadoAssistente==='function'&&!app.estadoAssistente()?.pronto)return null;
  return app?.nivel?.();
};
const gestor = n=>n==='admin'||n==='time';
const semAcesso = ()=>aviso('O Caixa é exclusivo para o proprietário e os sócios com acesso ao Radar.');
function agrupar(xs, chave){
  const grupos = new Map();
  for(const x of xs){const k=chave(x);if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(x);}
  return [...grupos];
}
function filtro(t,termo,intencao){
  // O termo do roteador é opcional. As categorias são reconhecidas no próprio aparelho.
  const aliases=[
    [/\b(marketing|meta ads|trafego pago|anuncios|publicidade|facebook|instagram)\b/,'Marketing'],
    [/\b(impostos?|tributos?|das simples|simples nacional)\b/,'Impostos'],
    [/\b(sem categoria|sem classificacao|a classificar|nao classificados?|nao classificadas?)\b/,'A classificar'],
    [/\b(aluguel|alugueis)\b/,'Aluguel'],[/\b(tecnologia|software|sistemas?)\b/,'Tecnologia'],
    [/\b(fatura|cartao|cartoes)\b/,'Fatura do cartão'],[/\b(contador|contabilidade)\b/,'Contabilidade'],
    [/\b(energia|luz|agua|telefone)\b/,'Energia, água e telefone'],[/\b(recrutamento)\b/,'Recrutamento'],
    [/\b(copa|escritorio)\b/,'Escritório e copa'],[/\b(alimentacao|eventos?)\b/,'Alimentação e eventos do time'],
    [/\b(tarifas?|taxas?|creci)\b/,'Taxas, registros e tarifas'],[/\b(equipe|prestadores?)\b/,'Equipe e prestadores']
  ];
  const exp = norm(termo);
  const explicito = exp && !/^(?:todos?|todas?|tudo|geral|empresa|fortal|gastos?|despesas?|custos?|caixa|fixos?|lucro|repasses?|socios?|retiradas?|investimentos?|caixinha|mes|extrato|conciliacao|gastos do mes)$/.test(exp);
  if(!['gastos','conciliacao','caixa','fixos'].includes(intencao))return explicito?texto(termo):'';
  if(explicito) return aliases.find(([re])=>re.test(exp))?.[1]||texto(termo);
  const encontrados = aliases.filter(([re])=>re.test(t));
  return encontrados.length===1 ? encontrados[0][1] : '';
}

function gerar(args,core,M,corte,pronto,hoje){
  const {lancs,fixos,saldos,cfg}=M;
  const t=norm(args.texto), ant=args.estado?.area==='caixa'?args.estado:{};
  const segue=/^(?:e |agora |tambem |detalhe|detalhar|mostre os lancamentos|quais foram|no mes|por categoria|por fornecedor)/.test(t);
  const i=Object.hasOwn(titulo,args.intencao)?args.intencao:segue&&Object.hasOwn(titulo,ant.intencao)?ant.intencao:'caixa';
  const escopo=['mes','ano','todos'].includes(args.escopo)?args.escopo:segue&&ant.escopo||'mes';
  const anterior=m=>core.addMeses(m+'-01',-1).slice(0,7);
  const atual=hoje.slice(0,7);
  const mes=anoMes(args.mes)?args.mes:escopo==='ano'&&/^\d{4}$/.test(args.mes)?args.mes+'-01':/\bmes (?:anterior|passado)\b/.test(t)?anterior(atual):segue&&anoMes(ant.mes)&&!/\b(?:neste|esse|este|desse|deste) mes\b/.test(t)?ant.mes:atual;
  const prefixo=escopo==='todos'?'':escopo==='ano'?mes.slice(0,4):mes;
  const periodo=escopo==='todos'?'todo o histórico':escopo==='ano'?prefixo:nomeMes(mes);
  const termo=filtro(t,args.termo,i)||(segue&&ant.intencao===i&&!/todas|todos|geral|tudo|sem filtro/.test(t)?ant.termo||'':'');
  const busca=norm(termo);
  const estado={area:'caixa',mes,escopo,intencao:i,termo};
  const indicadores=[],secoes=[],notas=[];
  const add=(titulo,linhas)=>{if(linhas.length)secoes.push({titulo,linhas});};
  const ind=(nome,c)=>indicadores.push({nome,valor:real(c)});
  const meses=agrupar(lancs.filter(x=>x.data.startsWith(prefixo)),x=>x.data.slice(0,7));
  const caixa=meses.flatMap(([,xs])=>xs);
  const contas=fixos.filter(f=>!f.fim);
  const nomes=new Set(contas.map(f=>f.n));
  const ix=new Map(core.LINHAS.map(([l],j)=>[l,j+1]));
  const custo=x=>ix.get(x.linha)>=11&&ix.get(x.linha)<=21;
  const repasse=x=>ix.get(x.linha)>=7&&ix.get(x.linha)<=9;
  const socio=x=>ix.get(x.linha)===23;
  const reserva=x=>ix.get(x.linha)===25;
  const fixo=x=>x.direcao==='saida'&&nomes.has(x.contraparte);
  const porTermo=x=>{
    if(!busca)return true;
    if(i==='repasses'&&['corretor','parceir','pagadoria'].includes(busca))return norm(x.categoria).includes(busca);
    return [x.categoria,x.contraparte,x.linha,x.tipo].some(k=>norm(k).includes(busca));
  };
  const gastos=i==='gastos'||(i==='conciliacao'&&(/\b(?:gastos?|custos?|despesas?|gastamos)\b/.test(t)||
    ant.intencao==='conciliacao'&&ant.gastos===true&&!/\b(?:conta|caixa|extrato|banco|saldo|movimentacoes)\b/.test(t)));
  if(i==='conciliacao')estado.gastos=gastos;
  const escolhe=gastos?custo:({retiradas:socio,investimentos:reserva,fixos:fixo,repasses:repasse,lucro:x=>ix.get(x.linha)<=21})[i]||(()=>true);
  const pendencias=gastos&&busca==='a classificar';
  const seleciona=x=>pendencias ? x.linha==='A classificar'&&x.direcao==='saida' : escolhe(x)&&porTermo(x);
  const xs=caixa.filter(seleciona);
  const movBanco=caixa.filter(x=>x.finance).length;
  const abertos=caixa.filter(x=>x.linha==='A classificar');
  const rotuloFiltro=i==='repasses'?({corretor:'Corretores',parceir:'Parceiros',pagadoria:'Pagadorias'})[termo]||termo:termo;
  const txtPeriodo=(i==='conciliacao'&&gastos?'Conciliação de gastos':titulo[i])+' · '+periodo+(termo?' · '+rotuloFiltro:'');
  let resumo='';
  const perguntas=['Quais os gastos deste mês?','Qual foi o lucro no mês?','Quais gastos estão sem categoria?','E as retiradas dos sócios?','Quanto aplicamos na caixinha?'].filter((_,k)=>!['gastos','lucro','conciliacao','retiradas','investimentos'][k].includes(i)).slice(0,3);
  function resposta(){
    return {titulo:txtPeriodo,resumo,indicadores,secoes,nota:notas.join(' '),estado,perguntas};
  }
  notas.push('Fonte · Caixa da Fortal.'+(corte?' Extratos até '+dataBR(corte)+'.':' Sem extrato importado.')+
    (movBanco?' O Open Finance acrescentou '+quant(movBanco)+' após o extrato.':!pronto?' Sem complemento do Open Finance.':''));
  if(caixa.length){
    notas.push('Movimentos no período de '+dataBR(caixa[0].data)+' a '+dataBR(caixa[caixa.length-1].data)+'.');
    if(prefixo===atual||prefixo===atual.slice(0,4))notas.push('Período em andamento.');
    if(cfg.inicio?.data && prefixo && cfg.inicio.data>(prefixo.length===4?prefixo+'-01-01':prefixo+'-01'))notas.push('A base começa depois do início do período.');
    if(abertos.length)notas.push(quant(abertos.length)+' a classificar '+(abertos.length===1?'pode':'podem')+' alterar o resultado.');
  }
  if(i==='fixos'){
    const ns=new Set(xs.map(x=>x.contraparte));
    add('Próximas datas · agenda atual',contas.filter(f=>!busca||norm(f.n).includes(busca)||ns.has(f.n)).map(f=>
      linha(texto(f.n),f.proximo?dataBR(f.proximo):'Sem data',
        [f.situacao,f.proximo&&!f.dia?'Data estimada':'',f.ultimo?'Última saída em '+dataBR(f.ultimo)+' · '+real(cent(f.valorUltimo)):''].filter(Boolean).join(' · '))));
    notas.push('Fixos identificados pelo favorecido ativo no Caixa. Confira o extrato antes de pagar.');
  }
  if(!caixa.length){
    resumo='Não encontrei movimentações neste período. Faltam dados para calcular os valores.';
    return resposta();
  }
  if(!xs.length && (busca||!['caixa','conciliacao','lucro'].includes(i))){
    resumo='Não encontrei lançamentos com esse filtro no período. Confira a classificação no Caixa.';
    return resposta();
  }
  const resultados = new Map();
  function mesDados(m,lista){
    const ano=+m.slice(0,4), j=+m.slice(5,7)-1;
    if(!resultados.has(ano))resultados.set(ano,core.resultado(lancs,ano,saldos,cfg.inicio));
    const R=resultados.get(ano), v=pos=>cent(R.linhas[pos-1].v[j]);
    const fim=Object.keys(saldos).filter(d=>d.startsWith(m)).sort().pop();
    const provisorio=lista.some(x=>x.finance);
    const conf=provisorio||!fim||fim<lista[lista.length-1].data?null:R.conferencia[j];
    return {m,receita:v(6),bruto:v(10),gasto:v(10)-v(22),lucro:v(22),sobra:v(24),fim,provisorio,conf};
  }
  const rs=meses.map(([m,lista])=>mesDados(m,lista));
  const somaR=k=>soma(rs,r=>r[k]);
  const receita=somaR('receita'), bruto=somaR('bruto'), operacional=somaR('lucro'), despesa=somaR('gasto');
  const liquido=-total(xs);
  const debitos=saiu(xs), creditos=entrou(xs);
  const grupos=agrupar(xs,x=>x.categoria);
  if(i==='lucro'&&!busca){
    resumo='O resultado operacional foi de '+real(operacional)+' antes das retiradas.'+(receita>0?' Margem de '+perc(operacional*100/receita)+'.':'');
    ind('Receita de intermediação',receita);ind('Lucro bruto',bruto);ind('Gastos e ajustes',despesa);ind('Lucro operacional',operacional);
  }else if(pendencias){
    resumo='Há '+quant(xs.length,'saída','saídas')+' sem categoria, num total de '+real(debitos)+'.';
    ind('Saídas a classificar',debitos);
  }else if(gastos){
    resumo='Os gastos líquidos somaram '+real(liquido)+' em '+quant(xs.length)+'.';
    ind('Saídas operacionais',debitos);ind('Créditos e ajustes',creditos);ind('Gastos líquidos',liquido);
    notas.push('Os gastos seguem o resultado do Caixa, incluindo ajustes e valores a classificar. Repasses, retiradas e caixinha ficam separados.');
  }else if(i==='retiradas'||i==='investimentos'||i==='repasses'){
    const f=i==='retiradas'?['Retiradas','Aportes dos sócios','Retiradas líquidas']:
      i==='investimentos'?['Aplicações','Resgates','Aplicação líquida']:['Repasses pagos','Devoluções','Repasses líquidos'];
    resumo=f[2]+' de '+real(liquido)+' em '+quant(xs.length)+'.';
    ind(f[0],debitos);ind(f[1],creditos);ind(f[2],liquido);
    if(i==='investimentos'){
      notas.push('A movimentação da caixinha não mede rentabilidade nem lucro.');
      const fim=prefixo===atual||!prefixo||prefixo===atual.slice(0,4)?hoje:prefixo.length===4?prefixo+'-12-31':prefixo+'-31';
      const cx=M.caixinha;
      if(cx&&cx.data<=fim&&!busca){
        ind('Saldo estimado',cent(cx.base)-total(lancs.filter(x=>reserva(x)&&x.data>cx.data&&x.data<=fim)));
        notas.push('Estimativa com base no saldo informado em '+dataBR(cx.data)+' e movimentos posteriores, sem rendimentos adicionais.');
      }
    }
    if(i==='retiradas')notas.push('Retiradas e aportes dos sócios não são gastos operacionais.');
    if(i==='repasses')notas.push(busca?'Repasses do filtro, líquidos de devoluções.':'Inclui pagamentos a corretores, parceiros e pagadorias, líquidos de devoluções.');
  }else if(i==='fixos'){
    resumo='Encontrei '+real(debitos)+' em saídas para os favorecidos cadastrados como fixos.';
    ind('Fixos pagos',debitos);
  }else{
    resumo='Entraram '+real(creditos)+' e saíram '+real(debitos)+' em '+quant(xs.length)+'.';
    ind('Entradas',creditos);ind('Saídas',debitos);ind('Variação da conta',creditos-debitos);ind('Fixos incluídos',saiu(xs.filter(fixo)));
  }
  if(i==='conciliacao'||i==='caixa'&&!busca){
    const diff=rs.filter(r=>r.conf!==null&&r.conf!==0);
    const faltam=rs.filter(r=>r.conf===null);
    if(diff.length)resumo+=' Há divergência entre saldos e movimentos em '+quant(diff.length,'mês','meses')+'.';
    else if(faltam.length)resumo+=' Faltam saldos de extrato para fechar a conferência.';
    else resumo+=' A variação da conta confere com os saldos disponíveis.';
    add('Conferência da conta inteira',rs.map(r=>linha(nomeMes(r.m),r.conf===null?'Em aberto':r.conf===0?'Confere':'Diferença de '+real(cent(r.conf)),r.provisorio?'Open Finance provisório. Aguarde o extrato.':r.conf===null?'Falta saldo inicial ou final.':'Variação dos saldos menos o fluxo até '+dataBR(r.fim))));
    const iguais=agrupar(xs,x=>[x.data,x.direcao,cent(x.valor),norm(x.contraparte),x.tipo].join('|')).filter(([,l])=>l.length>1);
    if(iguais.length){
      add('Coincidências para conferir',iguais.map(([,l])=>linha(texto(l[0].contraparte),l.length+' × '+real(cent(l[0].sinal)),dataBR(l[0].data)+' · '+texto(l[0].tipo))));
      notas.push('Movimentos semelhantes continuam nos totais. Podem ser pagamentos distintos.');
    }
    if(abertos.length)add('A classificar na conta', [dinheiro('Saídas',saiu(abertos)),dinheiro('Entradas',entrou(abertos))]);
  }
  if(!busca&&['caixa','lucro','conciliacao','retiradas'].includes(i)){
    add('Da receita ao saldo da conta',[
      dinheiro('Receita de intermediação',receita),dinheiro('Repasses líquidos',bruto-receita),dinheiro('Lucro bruto',bruto),
      dinheiro('Gastos e ajustes',-despesa),dinheiro('Resultado operacional',operacional,'Antes das retiradas'),
      dinheiro('Sócios',total(caixa.filter(socio)),'Aportes menos retiradas'),dinheiro('Após os sócios',somaR('sobra')),
      dinheiro('Caixinha',total(caixa.filter(reserva)),'Resgates menos aplicações'),
      dinheiro('Entre contas',total(caixa.filter(x=>ix.get(x.linha)===26))),dinheiro('Variação da conta',total(caixa))
    ]);
  }
  const direcao = i==='caixa'||i==='lucro'||i==='conciliacao'&&!gastos?1:-1;
  const metrica=lista=>direcao*total(lista.filter(seleciona));
  const rotulo=pendencias?'Saídas a classificar':gastos?'Gastos líquidos':({lucro:'Resultado operacional',fixos:'Fixos pagos',retiradas:'Retiradas líquidas',investimentos:'Aplicação líquida',repasses:'Repasses líquidos'})[i]||'Fluxo líquido';
  if(escopo==='mes'){
    const p=anterior(mes),antes=lancs.filter(x=>x.data.startsWith(p));
    if(antes.length){
      const a=metrica(antes),b=metrica(caixa);
      add(rotulo+' · comparação',[dinheiro(nomeMes(p),a),dinheiro(nomeMes(mes),b),
        dinheiro('Diferença',b-a,a>0?perc((b-a)*100/a):'')]);
      if(mes===atual)notas.push('Comparação do mês em andamento com os dados disponíveis do mês anterior.');
    }else notas.push('Sem dados do mês anterior para comparar.');
  }else{
    add(rotulo+' por mês',meses.map(([m,l])=>dinheiro(nomeMes(m),metrica(l))));
    if(escopo==='ano'){
      const n=prefixo===atual.slice(0,4)?+atual.slice(5):12;
      const sem=Array.from({length:n},(_,j)=>prefixo+'-'+String(j+1).padStart(2,'0')).filter(m=>!meses.some(([k])=>k===m));
      if(sem.length)notas.push('Meses sem lançamentos · '+sem.map(m=>m.slice(-2)).join(', ')+'.');
    }
  }
  function breakdown(pares){
    return pares.map(([k,l])=>({nome:texto(k),v:direcao*total(l),n:l.length})).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v)).map(d=>dinheiro(d.nome,d.v,quant(d.n)));
  }
  add('Por categoria · '+(direcao===1?'entradas menos saídas':'saídas menos entradas'),breakdown(grupos));
  if(i==='retiradas'||i==='repasses'||gastos||i==='fixos')add('Por favorecido · saídas menos entradas',breakdown(agrupar(xs,x=>x.contraparte)));
  add('Lançamentos · '+xs.length,[...xs].reverse().map(x=>dinheiro(texto(x.contraparte)||'Sem nome',cent(x.sinal),[dataBR(x.data),texto(x.categoria),texto(x.tipo),x.finance?'Open Finance':'PDF'].filter(Boolean).join(' · '))));
  return resposta();
}

async function responder(args={}){
  const n=nivel();
  if(!gestor(n))return semAcesso();
  const core=raiz.RadarCaixaNucleo, of=raiz.RadarOpenFinance;
  const hoje=/^\d{4}-\d{2}-\d{2}$/.test(args.hoje)?args.hoje:hojeSP();
  try{
    const fonte=await raiz.claude?.use?.('caixa');
    if(!fonte||fonte.demo||n!==nivel())return semAcesso();
    const d=await fonte.carregar();
    if(n!==nivel())return semAcesso();
    if(!core||!d||d.ok===false||!Array.isArray(d.lancamentos))throw Error();
    const dados={...d,lancamentos:d.lancamentos.filter(x=>x.data<=hoje)};
    if(dados.lancamentos.some(x=>!Number.isFinite(Number(x.valor))||x.valor<0||!['entrada','saida'].includes(x.direcao)))throw Error();
    let m=core.montar(dados,hoje), corte=of?.corte(dados)||m.ultimoDia, pronto=false;
    const fimPdf=corte||'';
    // Só a mesma leitura da tela. Nenhum pedido para renovar, atualizar ou criar vínculo.
    if(fonte.banco&&of&&fimPdf<hoje&&(!anoMes(args.mes)||args.escopo!=='mes'||args.mes>=fimPdf.slice(0,7))){
      const banco=await Promise.resolve().then(()=>fonte.banco('consultar')).catch(()=>null);
      if(n!==nivel()||banco?.estado==='negado')return semAcesso();
      if(banco?.estado==='pronto'){
        try{m=of.combinar(dados,m,banco,hoje,core).modelo;pronto=true;}catch{ /* Conservar apenas a base do Caixa. */ }
      }
    }else if(fimPdf>=hoje)pronto=true;
    if(n!==nivel())return semAcesso();
    return gerar(args,core,m,corte,pronto,hoje);
  }catch{return aviso('Não consegui consultar o Caixa. Verifique sua conexão e tente de novo. Nenhum valor foi presumido.');}
}
const api={responder};
if(typeof module==='object'&&module.exports)module.exports=api;
else raiz.FortalCaixaIA=api;
})(typeof window!=='undefined'?window:globalThis);

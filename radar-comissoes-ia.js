/* Fortal · consultas locais, sem escrita. As etapas e os valores vêm de Receber e cobrar.
   A pergunta seleciona o recorte. O texto de um modelo nunca define baixas ou valores. */
(function(root){
'use strict';
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const br=v=>brl.format(Number(v)||0);
const soma=(xs,f)=>xs.reduce((n,x)=>n+(Number(f(x))||0),0);
const bruto=xs=>br(soma(xs,x=>x.com));
const parte=xs=>br(soma(xs,x=>x.p?.empresa??x.emp));
const dia=d=>/^\d{4}-\d\d-\d\d$/.test(d||'')?d.split('-').reverse().join('/'):'sem data';
const junta=(...xs)=>xs.filter(Boolean).join(' · ');
const pl=(n,um,muitos)=>n+' '+(n===1?um:muitos);
const norm=x=>String(x??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const cliente=s=>root.RadarRegras?.nomeLimpo?.(s.cliente)||s.cliente||'Sem nome';
const projeto=s=>junta(s.construtora,norm(s.construtora)!==norm(s.empreendimento)&&s.empreendimento,s.unidade&&'Un. '+s.unidade);
const contrato=s=>junta(cliente(s),projeto(s));
const detalheVenda=s=>junta('Venda em '+dia(s.dataVenda),s.corretor&&'Corretor '+s.corretor,s.pct&&String(s.pct).replace('.',',')+'% de comissão',
  s.statusContrato==='distrato'&&'Distrato');
const gestor=()=>['admin','time'].includes(root.RadarApp?.nivel?.());
const resposta=(titulo,resumo,estado=null)=>({titulo,resumo,indicadores:[],secoes:[],nota:'',estado,perguntas:[]});
const indicador=(nome,valor)=>({nome,valor:String(valor)});
const linha=(s,nome,valor,detalhe)=>({nome,valor,detalhe,...(s?.id!=null?{vendaId:String(s.id)}:{})});
const meses='janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro jan fev mar abr mai jun jul ago set out nov dez';
const ignorar=new Set((meses+' '+[
  'a aberto aconteceram adiantamento aguardando ainda algum alguma algumas alguns andamento ano anterior antes ao aos apartamento apt apto aquela',
  'aquele aqui as assim ate atrasada atrasadas atrasado atrasados atraso atrasos atual atualizado baixa baixas bruta buscar cadastrados cair caiu',
  'caixa cliente clientes cobrados cobranca cobrancas com comissao comissoes como completo conferir confira confirmacao confirmadas confirmado confirmados confirmar conosco construtora',
  'construtoras conta contrato contratos corretor corretora corretores credito cronograma custo da dados das data de dela dele demais depois descricao',
  'dessa desse desta deste detalhar detalhe detalhes deu deve devem devemos dia dias do dos e ela ele em empreendimento',
  'empresa entra entrada entradas entrou equipe eram essa esse esta estamos estao este existe falar falta faltam faltando faltou fechado',
  'fechados fechamento fica fim financeiro foi foram fortal gente geral gostaria havia historico hoje identificar imovel individual integral inteira ja juros',
  'lancamento lider liquida maior mais me melhor menor menos mes meses meu minha mostra mostrando mostrar na nao nas negocio',
  'nessa nesse nesta neste no nome nos nossa nosso nova novo o obra onde ontem operacao os ou outra outro',
  'paga pagamento pagamentos pagar pagaram pagas pago pagos pagou para parcela parcelado parcelas parte passado pela pelas pelo pelos pendencias',
  'pendente pendentes periodo pessoal pode por possivel pra prazo precisa previsao previsoes prevista previstas previsto previstos primeira projecao projeto proxima',
  'proximas proximo proximos puxar quais qual qualquer quando quantas quanto quantos que quem quero radar ranking recebemos recebendo receber receberam',
  'recebeu recebi recebida recebidas recebido recebidos recebimento recebimentos referente registrado registro registrou repassar repassaram repasse repasses repassou resultado resumo revisar',
  'saber saldo se seguinte segunda sem semana seria sinal situacao sobre somos status tambem tem temos tempo terceira teve time',
  'tinha toda todas todo todos top total totalizou totalmente trimestre tudo ultima ultimo um uma un unidade vai valor valores',
  'veja vem vencer venceu vencida vencidas vencido vencidos vencimento venda vendas vendemos vendeu vendidas vendido vendidos ver vgv vou',
].join(' ')).split(' '));
const idPalavra=w=>/^\d+$/.test(w)?w.replace(/^0+(?=\d)/,''):w;
const tokens=q=>norm(q).split(' ').filter(Boolean).map(idPalavra);
const semDatas=q=>String(q||'').replace(/\b(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*[/.-]?\s+\d{2}\b/gi,' ').replace(/\b(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[/.-]\d{2}\b/gi,' ').replace(/\b(?:(?:20\d\d|[0-3]?\d)[-/.])?[0-3]?\d[-/.](?:\d{2}|\d{4})\b/g,' ').replace(/\b(?:20\d\d|[0-9]+)\s*(?:dias?|meses|anos?)\b/gi,' ');
const semPeriodo=q=>tokens(semDatas(q)).filter(x=>!ignorar.has(x)&&!/^20\d\d$/.test(x)&&x.length>1);
const unidade=q=>norm(q).match(/\b(?:unidade|un|apto|apt|apartamento)\s+([a-z]?\d+[a-z]?)\b/)?.[1]||'';
const campos=(s,cfg)=>{
  const c=tokens(cliente(s)),b=tokens(s.corretor),u=tokens(s.unidade),p=tokens([s.construtora,s.empreendimento,s.origemCrm?.projeto,root.RadarPlanilha?.grupo?.(cfg,s.construtora)].join(' '));
  return {s,c,b,u,p,palavras:new Set([...c,...b,...u,...p])};
};
function catalogo(t,vendas){
  const cfg=t.config?.()||{};
  return vendas.filter(s=>s&&!s.excluida).map(s=>campos(s,cfg));
}
const unicos=xs=>[...new Set(xs)];
function entidades(texto,docs){
  const busca=semPeriodo(texto).filter(w=>docs.some(x=>x.palavras.has(w)));
  const palavras=tokens(semDatas(texto));
  // Identificadores de unidade e complementos de nomes como “Raj 2”.
  for(let i=1;i<palavras.length;i++){
    const w=palavras[i],ant=palavras[i-1];
    if(/^\d+$/.test(w)&&busca.includes(ant)&&docs.some(x=>x.p.some((p,j)=>p===ant&&x.p[j+1]===w)))busca.push(w);
  }
  const u=unidade(texto);
  if(u)busca.push(idPalavra(u));
  return unicos(busca);
}
function identificar(texto){
  const t=root.RadarTelas;
  if(!gestor()||!t?.vendas)return '';
  return entidades(texto,catalogo(t,t.vendas()||[])).join(' ');
}
const todas=(xs,cond)=>xs.every(cond);
const singular=w=>w.replace(/(.)\1+/g,'$1');
function selecionar(q,docs){
  const anterior=q.estado?.dominio==='comissoes'?q.estado:null;
  const texto=norm(q.texto);
  const un=idPalavra(unidade(q.texto)||unidade(q.termo));
  const termos=entidades(q.texto,docs);
  const explicitos=tokens(q.termo).filter(w=>!ignorar.has(w)&&!/^20\d\d$/.test(w));
  // Um nome desconhecido junto a uma obra conhecida não pode virar o total da obra.
  const palavras=tokens(semDatas(q.texto));
  const marca=/^(de|do|da|no|na|cliente|corretor|corretora|projeto|empreendimento|construtora|obra)$/;
  const conhecidas=new Set(termos);
  for(let i=0;i<palavras.length;i++){
    const w=palavras[i],ant=palavras[i-1];
    if(ignorar.has(w)||!/^[a-z]{3,}$/.test(w))continue;
    if(marca.test(ant)||conhecidas.has(ant)||marca.test(palavras[i+1])&&conhecidas.has(palavras[i+2])||
      /^(recebemos|recebi|recebeu|comissao|venda)$/.test(ant)||/^(pagou|quitou)$/.test(palavras[i+1])||
      i===palavras.length-1&&i<=2&&anterior&&palavras[0]==='e')termos.push(w);
  }
  const semFiltro=/\b(todos os clientes|todos os projetos|todas as vendas|todos os corretores|todas as construtoras|geral|sem filtro|carteira toda)\b/.test(texto);
  const retomar=!semFiltro&&anterior&&!termos.length&&!explicitos.length;
  let busca=retomar?tokens(anterior.termo):unicos([...termos,...explicitos]);
  if(un&&!busca.includes(un))busca.push(un);
  const filtroUn=un||(retomar&&anterior.un)||'';
  const papel=retomar?anterior.papel:/\bcorretor(?:a)?\b/.test(texto)&&!/\b(?:quem|qual|nome|quanto|parte|parcela|para o|do cliente)\b/.test(texto)?'b':/\bcliente\b/.test(texto)?'c':'';
  const grupo=docs.filter(x=>!filtroUn||x.u.includes(filtroUn));
  const iguais=(x,p)=>x.palavras.has(p);
  const bate=(x,fn)=>todas(busca,p=>fn(x,p));
  let lista=grupo.filter(x=>bate(x,iguais));
  // Ao perguntar por um cliente, um corretor de mesmo nome não substitui a venda.
  const nome=busca.find(w=>docs.some(x=>x.c.includes(w)||x.b.includes(w))&&!docs.some(x=>x.p.includes(w)));
  if(nome){
    const coluna=papel||(!/\bcorretor(?:a)?\b/.test(texto)&&docs.some(x=>x.c.includes(nome))?'c':'');
    if(coluna)lista=lista.filter(x=>x[coluna].includes(nome));
  }
  const proximos=!lista.length&&busca.length?grupo.filter(x=>bate(x,(x,w)=>iguais(x,w)||w.length>=4&&[...x.palavras].some(z=>singular(w)===singular(z)))):[];
  const clienteBuscado=busca.some(w=>lista.some(x=>x.c.includes(w))&&!lista.every(x=>x.p.includes(w))&&!lista.every(x=>x.b.includes(w)));
  const ambigua=clienteBuscado&&new Set(lista.map(x=>norm(cliente(x.s)))).size>1;
  return {lista,proximos,ambigua,termo:busca.join(' '),un:filtroUn,papel,clienteBuscado};
}
function escolher(xs,exato,estado){
  const r=resposta(exato?'Qual destes clientes?':'Confira o nome',exato?'Encontrei mais de um cliente. Escolha a venda para consultar a comissão separadamente.':'Não localizei a grafia exata. Confira as opções antes de atribuir o recebimento.',estado);
  r.secoes.push({titulo:'Vendas para conferir',linhas:xs.map(({s})=>linha(s,cliente(s),s.unidade?'Un. '+s.unidade:'',junta(s.construtora,s.empreendimento,detalheVenda(s))))});
  r.perguntas=xs.slice(0,3).map(({s})=>junta('Comissão de '+cliente(s),s.construtora,s.unidade&&'unidade '+String(s.unidade).split('·').pop().trim()));
  return r;
}
function periodo(q,hoje){
  let mes=/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(q.mes||'')?q.mes:'';
  const escopo=q.escopo||(!mes?'todos':mes.length===4?'ano':'mes');
  if(escopo==='ano')mes=(mes||hoje).slice(0,4);
  else if(escopo==='mes')mes=(mes||hoje).slice(0,7);
  else mes='';
  return {mes,escopo,rotulo:mes?mes.split('-').reverse().join('/'):'Todo o período',no:d=>!mes||!!d&&d.startsWith(mes)};
}
function entradaPaga(s){
  return !s.semEntrada&&(s.entradaPaga===true||s.entradaPaga!==false&&norm(s.statusEntrada)==='pago');
}
function entradas(xs,periodo,estado,hoje,txt){
  const pend=/\b(pendente|pendentes|confirmar|aberto|sem confirmacao|nao pagou|atraso|atrasadas|vencidas)\b/.test(txt);
  const soPagas=/\b(pagou|pagaram|pagas?|confirmadas?)\b/.test(txt)&&!pend;
  const rs=xs.map(x=>x.s).filter(s=>s.statusContrato!=='distrato'&&!s.semEntrada&&(s.entrada||s.dataEntrada||s.entradaPaga!=null));
  const data=s=>entradaPaga(s)?s.dataEntrada:s.entradaCombinada?.data||s.dataEntrada;
  const ativos=rs.filter(s=>periodo.no(data(s))&&(!pend||!entradaPaga(s))&&(!soPagas||entradaPaga(s)));
  const pagas=ativos.filter(s=>entradaPaga(s)&&(!data(s)||data(s)<=hoje));
  const outras=ativos.filter(s=>!pagas.includes(s));
  const r=resposta('Entradas dos clientes',ativos.length?pl(pagas.length,'entrada confirmada','entradas confirmadas')+' e '+outras.length+' a conferir no recorte.':'Não encontrei entradas com esses filtros.',estado);
  r.indicadores=[indicador('Valor confirmado',br(soma(pagas,s=>s.entrada))),indicador('Sem confirmação',outras.length)];
  for(const [titulo,ss] of [['Entradas confirmadas',pagas],['A conferir',outras]])if(ss.length)r.secoes.push({titulo,linhas:ss.map(s=>linha(s,contrato(s),Number(s.entrada)>0?br(s.entrada):'Sem valor',junta(dia(data(s)),s.corretor)))});
  r.nota=junta('Vendas do Radar',periodo.rotulo)+'. A entrada é do cliente. Só uma baixa da comissão registra o repasse à Fortal.';
  return r;
}

function vendas(vgv,periodo,estado,ranking){
  const xs=vgv.filter(x=>periodo.no(x.data));
  const ativas=xs.filter(x=>x.parte==='valendo'),abertas=xs.filter(x=>x.parte==='falta'),baixas=xs.filter(x=>x.parte==='caiu');
  const r=resposta(ranking?'Desempenho dos corretores':'Vendas e VGV',xs.length?junta(pl(xs.length,'venda','vendas'),ativas.length+' valendo',abertas.length+' a lançar',baixas.length+' fora da carteira ativa'):'Sem vendas com esses filtros.',estado);
  r.indicadores=[indicador('VGV vendido',br(soma(xs,x=>x.valor))),indicador('VGV ativo',br(soma(ativas,x=>x.valor)))];
  if(ranking){
    const porCorretor=new Map();
    for(const x of xs){
      const nome=x.corretor||'Sem corretor';
      if(!porCorretor.has(nome))porCorretor.set(nome,{nome,valor:0,n:0,ativas:0});
      const item=porCorretor.get(nome);
      item.valor+=Number(x.valor)||0;item.n++;if(x.parte==='valendo')item.ativas++;
    }
    if(xs.length)r.secoes.push({titulo:'Por VGV vendido',linhas:[...porCorretor.values()].sort((a,b)=>b.valor-a.valor).map(x=>linha(null,x.nome,br(x.valor),junta(pl(x.n,'venda','vendas'),x.ativas+' valendo')))});
  }else{
    const status={ativa:'Valendo',distrato:'Distrato',recusada:'Recusada',excluida:'Fora do Radar',lancar:'A lançar',fora:'Fora da fila'};
    if(xs.length)r.secoes.push({titulo:'Contratos',linhas:xs.sort((a,b)=>String(b.data).localeCompare(String(a.data))).map(x=>linha(x.venda,contrato(x.s),br(x.valor),junta(x.corretor,status[x.motivo],dia(x.data))))});
  }
  r.nota=junta('Visão executiva',periodo.rotulo)+'. O VGV soma os imóveis vendidos, inclusive os que caíram depois. Não é receita de comissão.';
  return r;
}
const situacao={recebido:'Recebida',espera:'Aguardando repasse',atraso:'Repasse em atraso',programado:'Programada, sem confirmação',entrada:'Aguarda entrada',futuro:'Aguarda parcela',parcela:'Parcela vencida sem confirmação',revisar:'A conferir',invalida:'Baixa com data futura'};
const baixado=x=>x.sit==='recebido';
const devido=x=>x.sit==='espera'||x.sit==='atraso';
const aberto=x=>!baixado(x)&&x.sit!=='invalida';
const atrasoCliente=(x,hoje)=>x.sit==='parcela'||x.sit==='entrada'&&x.ref&&x.ref<hoje;
const detalhes=x=>{
  const pagar=x.sit==='recebido'||x.sit==='invalida'?'Baixa '+dia(x.pg):x.sit==='revisar'?'A conferir':x.pr?'Previsão '+dia(x.pr):'Repasse sem data';
  const confirmado=x.confirmado?junta(x.situacao,x.cp&&dia(x.cp)):x.sit==='entrada'?junta('Entrada sem confirmação',x.ref&&dia(x.ref)):junta(x.situacao,x.dc&&dia(x.dc));
  const valor=x.p?.empresa!=null?'Fortal '+br(x.p.empresa):'Divisão a conferir';
  return junta(valor,pagar,confirmado,x.alerta,x.s.statusContrato==='distrato'&&'Distrato');
};
function comissoes(filtro,registros,periodo,estado,hoje,txt){
  const tipo=estado.intencao;
  const ids=new Set(filtro.lista.map(x=>x.s.id));
  const um=filtro.lista.length===1&&!!filtro.termo;
  const detalhe=um||filtro.clienteBuscado||!!filtro.un;
  const unico=um?filtro.lista[0].s:null;
  const verHistorico=detalhe&&!periodo.mes&&['recebidas','comissoes'].includes(tipo);
  const apenasCliente=/\b(clientes?|entrada|entradas|parcelas?|compradores?)\b/.test(txt)&&!/\b(repasse|repasses|construtoras?|comissoes|comissao)\b/.test(txt);
  const somenteRepasse=/\b(a receber|repasse|repasses|construtora|construtoras|cliente (?:ja )?pagou|pagaram|entrada (?:paga|confirmada)|cobrar)\b/.test(txt)&&!/\b(em aberto|abert[ao]s?|tudo|clientes em atraso)\b/.test(txt);
  const soEntradaConfirmada=tipo==='pendentes'&&/\b(entrada|entradas|sinal)\b/.test(txt)&&/\b(pagou|pagaram|paga|pagas|confirmada|confirmadas)\b/.test(txt);
  const semDataPedida=/\bsem data\b/.test(txt);
  // O mês do fechamento só agrupa repasses já confirmados. O prazo continua em pr/ref.
  const porData=/\b(agenda|calendario|cronograma|previs\w*|projec\w*|venc\w*|com prazo|data|datas|dias?|hoje|ontem|amanha|quando)\b/.test(txt);
  const porFechamento=periodo.mes&&!porData&&(tipo==='pendentes'||tipo==='comissoes');
  const fechamentoDiferente=x=>porFechamento&&devido(x)&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(x.mesRepasse)&&x.mesRepasse!==x.ref?.slice(0,7);
  const todos=registros.filter(x=>ids.has(x.s.id)).map(x=>baixado(x)&&x.pg>hoje?{...x,sit:'invalida'}:x);
  const selecionados=todos.filter(x=>{
    if(soEntradaConfirmada&&(!entradaPaga(x.s)||x.p.idx!==0||!devido(x)))return false;
    if(semDataPedida&&(baixado(x)?x.pg:x.pr))return false;
    if(verHistorico)return true;
    if(tipo==='recebidas')return baixado(x)&&periodo.no(x.pg);
    if(tipo==='atrasos')return periodo.no(x.ref)&&(apenasCliente?atrasoCliente(x,hoje):somenteRepasse?x.sit==='atraso':x.sit==='atraso'||atrasoCliente(x,hoje));
    if(tipo==='previsao')return aberto(x)&&x.pr&&x.pr>=hoje&&periodo.no(x.pr);
    if(tipo==='pendentes'&&(!aberto(x)||somenteRepasse&&!devido(x)))return false;
    return periodo.no(fechamentoDiferente(x)?x.mesRepasse:x.ref);
  });
  const recebidas=selecionados.filter(baixado),abertas=selecionados.filter(aberto),faltam=abertas.filter(devido);
  const late=faltam.filter(x=>x.sit==='atraso');
  const agendadas=abertas.filter(x=>x.sit==='programado');
  const dependem=abertas.filter(x=>!devido(x)&&x.sit!=='programado');
  const conferir=selecionados.filter(x=>x.sit==='invalida');
  const semData=todos.filter(x=>baixado(x)&&!x.pg).length;
  const nome={recebidas:'Comissões recebidas',pendentes:somenteRepasse?'A receber':'Comissões em aberto',atrasos:'Atrasos',previsao:'Previsão de comissões',comissoes:'Comissões'};
  const r=resposta(um?contrato(unico):junta(nome[tipo]||nome.comissoes,periodo.rotulo),'',estado);
  const contratoUnico=um&&verHistorico;
  const qtd=pl(new Set(selecionados.map(x=>x.s.id)).size,'contrato','contratos');
  const card=(nome,valor)=>r.indicadores.push(indicador(nome,valor));
  if(verHistorico||tipo==='comissoes'||tipo==='recebidas'){
    if(recebidas.length){
      const sim=verHistorico?(abertas.length?'Recebimento parcial. ':conferir.length?'Há baixas para conferir. ':'Sim. '):'';
      r.resumo=sim+'O Radar registra '+bruto(recebidas)+' em comissões brutas recebidas, com '+parte(recebidas)+' para a Fortal.';
      if(abertas.length)r.resumo+=' Restam '+bruto(abertas)+' em aberto.';
    }else{
      r.resumo='Não encontrei baixa de comissão'+(periodo.mes?' em '+periodo.rotulo:'')+' no Radar.';
      if(abertas.length)r.resumo+=' Há '+bruto(abertas)+' em aberto.';
    }
    if(verHistorico&&unico&&recebidas.length===0&&entradaPaga(unico))r.resumo+=' A entrada do cliente consta como confirmada, mas isso não confirma a comissão.';
    if(verHistorico&&unico?.statusContrato==='distrato')r.resumo+=' O contrato está distratado. Só as baixas anteriores permanecem no histórico.';
    card('Bruta recebida',bruto(recebidas));card('Parte da Fortal recebida',parte(recebidas));
    if(tipo!=='recebidas'||verHistorico){card('Bruta em aberto',bruto(abertas));card('A receber · cliente confirmou',bruto(faltam));}
  }else if(tipo==='previsao'){
    r.resumo='Há '+parte(abertas)+' na previsão da Fortal a partir de '+dia(hoje)+'. Só '+parte(faltam)+' têm confirmação do cliente.';
    card('Bruta prevista',bruto(abertas));card('Previsão da Fortal',parte(abertas));card('Cliente confirmado · Fortal',parte(faltam));card('Ainda condicional · Fortal',parte([...agendadas,...dependem]));
  }else if(tipo==='atrasos'){
    r.resumo='Separei os repasses vencidos após confirmação das parcelas que ainda precisam ser conferidas com os clientes.';
    card('Repasses em atraso',bruto(late));card('Parte da Fortal em atraso',parte(late));card('Depende do cliente',bruto(dependem));
  }else{
    r.resumo=somenteRepasse?'':'Restam '+bruto(abertas)+' em aberto, com '+parte(abertas)+' para a Fortal. ';
    r.resumo+=faltam.length?bruto(faltam)+' a receber com pagamento do cliente confirmado.':'Nenhum repasse em aberto tem pagamento do cliente confirmado.';
    if(late.length)r.resumo+=' Desse valor, '+bruto(late)+' estão em atraso.';
    if(!somenteRepasse&&abertas.length>faltam.length)r.resumo+=' Os outros '+bruto([...dependem,...agendadas])+' ainda dependem de confirmação.';
    card('A receber · bruta',bruto(faltam));card('A receber · Fortal',parte(faltam));
    if(!somenteRepasse){card('Total bruto em aberto',bruto(abertas));card('Programado sem confirmação',bruto(agendadas));}
  }
  if(!selecionados.length&&tipo!=='recebidas'&&!verHistorico)r.resumo='Não encontrei lançamentos que atendam a esses filtros no Radar.';
  if(um){
    const pago=entradaPaga(unico);
    const status=unico.semEntrada?'Sem entrada':pago?junta('Entrada confirmada',dia(unico.dataEntrada)):unico.entradaPaga===false?'Entrada a confirmar':'Entrada sem confirmação registrada';
    r.secoes.push({titulo:'Venda',linhas:[linha(unico,detalheVenda(unico),unico.valorImovel?'VGV '+br(unico.valorImovel):'',junta(status,Number(unico.entrada)>0&&br(unico.entrada)))]});
  }
  const ordem=(a,b)=>(a.ref||'9999').localeCompare(b.ref||'9999')||a.p.idx-b.p.idx;
  function listar(nome,xs){
    if(!xs.length)return;
    const titulo=junta(nome,pl(xs.length,'lançamento','lançamentos'),bruto(xs));
    const linhas=xs.slice().sort(ordem).map(x=>({...linha(x.s,junta(!um&&contrato(x.s),x.nome,situacao[x.sit]),br(x.com),junta(!um&&x.s.corretor,detalhes(x))),idx:x.p?.idx}));
    r.secoes.push({titulo,linhas});
  }
  listar('Recebidas',recebidas);
  listar('Repasses vencidos',late);
  listar('Cliente pagou, falta receber',faltam.filter(x=>x.sit==='espera'));
  listar('Programadas pela construtora',agendadas);
  listar('Dependem do cliente',dependem.filter(x=>x.sit!=='revisar'));
  listar('Conferir cadastro',dependem.filter(x=>x.sit==='revisar').concat(conferir));
  const notas=[junta('Receber e cobrar',periodo.rotulo,selecionados.length&&qtd)+'. Valores em destaque por parcela são brutos. As baixas são do Radar e não comprovam o crédito no banco.'];
  if(faltam.some(fechamentoDiferente))notas.push('A receber segue o mês de fechamento. A previsão de cada repasse mostra o prazo real.');
  if(tipo==='previsao')notas.push('Só entram repasses com previsão de hoje em diante.');
  if(semData)notas.push(pl(semData,'baixa sem data','baixas sem data')+(periodo.mes?' fora do período.':' no histórico.'));
  if(conferir.length||periodo.mes&&todos.some(x=>x.sit==='invalida'))notas.push('Baixas com data futura foram excluídas dos recebimentos.');
  if(contratoUnico&&todos[0]?.sc&&!todos[0].sc.distrato&&Math.abs(Number(todos[0].sc.total)-soma(todos,x=>x.com))>.01)notas.push('A soma do cronograma difere da comissão contratada. Confira a venda.');
  r.nota=notas.join(' ');
  r.perguntas=detalhe?['E quanto falta receber?','Qual a previsão desse cliente?']:['Quais repasses estão em atraso?','Quanto já recebemos neste mês?'];
  return r;
}
function responder(q={}){
  if(!gestor())return resposta('Acesso restrito','Consulte a equipe gestora para verificar comissões.');
  const t=root.RadarTelas,rr=root.RadarReceber;
  const indisponivel=()=>resposta('Dados indisponíveis','Aguarde a atualização do Radar e tente outra vez.');
  if(!t?.vendas||!rr?.registrosIA)return indisponivel();
  const hoje=q.hoje||t.hoje(),todos=t.vendas();
  if(!hoje||!Array.isArray(todos))return indisponivel();
  const txt=norm(q.texto),intencao=q.intencao||'comissoes';
  const p=periodo(q,hoje),comVgv=intencao==='vendas'||intencao==='corretores';
  const vgv=comVgv?t.contaVgv().vendido(root.RadarApp?.vgv?.()||null,todos,p.mes).linhas.map(l=>({...l,s:l.venda||{cliente:l.item?.dados?.lead?.nome,corretor:l.corretor,construtora:l.construtora,unidade:l.item?.dados?.unidade}})):null;
  const docs=catalogo(t,comVgv?vgv.map(x=>x.s):todos);
  const filtro=selecionar(q,docs);
  const estado={dominio:'comissoes',intencao,termo:filtro.termo,mes:p.mes,escopo:p.escopo,un:filtro.un,papel:filtro.papel};
  if(!filtro.lista.length){
    if(filtro.proximos.length)return escolher(filtro.proximos,false,estado);
    return resposta('Sem correspondência',filtro.termo?'Não localizei uma venda para “'+filtro.termo+'” nesse recorte. Confira o nome, o empreendimento e a unidade.':'Não há vendas disponíveis nesse recorte.',estado);
  }
  if(filtro.ambigua)return escolher(filtro.lista,true,estado);
  if(comVgv){
    const contratos=new Set(filtro.lista.map(x=>x.s));
    return vendas(vgv.filter(x=>contratos.has(x.s)),p,estado,intencao==='corretores');
  }
  if(intencao==='entrada')return entradas(filtro.lista,p,estado,hoje,txt);
  const registros=rr.registrosIA();
  if(!Array.isArray(registros))return indisponivel();
  return comissoes(filtro,registros,p,estado,hoje,txt);
}
const api={identificar,responder};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.FortalComissoesIA=api;
})(typeof window==='undefined'?globalThis:window);


/* Consultas da Fortal. Linguagem e cálculo separados, sem chamadas a modelos externos.
   O classificador compara palavras e trigramas com exemplos locais. A decisão só pode
   escolher uma leitura existente. Nomes e números vêm do filtro e do motor do Radar. */
(function(raiz){
'use strict';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const meses='janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const mesAno=(ano,mes)=>ano+'-'+String(mes).padStart(2,'0');
function avancar(ym,passos){
 const d=new Date(ym+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+passos);
 return d.toISOString().slice(0,7);
}
const exemplo={
 recebidas:['comissões já recebidas','entrou a nossa comissão','o dinheiro da venda caiu','recebemos do cliente','já deram baixa no repasse','caiu a comissão','comissionamento creditado','quanto embolsamos'],
 pendentes:['cliente pagou falta receber','ainda está para cair','comissões pendentes','comissão em aberto','falta repassar','o que temos a receber','quanto devem para a gente','valor pendente da construtora'],
 atrasos:['repasses atrasados','parcelas vencidas','devedores quem cobrar','construtoras devendo','pagamentos em atraso','inadimplência'],
 previsao:['previsão de recebimentos','quanto vai cair','comissões futuras','próximos repasses','vai entrar dinheiro','projeção de repasse','quando vamos receber'],
 vendas:['vendas fechadas','negócios contratados','vgv total vendido','contratos vendidos','quanto vendemos'],
 entrada:['deu o sinal','pagamento da entrada','entradas pagas','confirmaram o sinal','entrada pendente de confirmação'],
 corretores:['ranking dos corretores','quem vendeu mais','desempenho da equipe de vendas','produção de vendas por corretor'],
 comissoes:['posição da comissão','comissões por cliente','como está a venda','qual a nossa parte','histórico da venda','detalhe do contrato','fluxo do cliente'],
 conciliacao:['conferir extrato','fazer conciliação bancária','movimentos em duplicidade','os saldos batem','encontrar diferenças no caixa','comparar movimentações e saldos','fechamento do caixa','confira os gastos'],
 gastos:['despesas operacionais','quanto a gente gastou','quanto custou','custos da empresa','onde gastamos mais','para onde foi o dinheiro','desembolsamos em despesas','maiores gastos','gasto por categoria'],
 lucro:['resultado da operação','quanto sobrou na empresa','margem de lucro','rentabilidade do mês','quanto lucramos','lucro operacional líquido','receita bruta'],
 retiradas:['saque dos sócios','quanto os sócios tiraram','retiradas dos donos','distribuição de lucros','retiramos este mês'],
 caixa:['entrada e saída da conta','fluxo de caixa','movimentação do banco','extrato da conta','quanto entrou e saiu','saldo bancário'],
 investimentos:['dinheiro da caixinha','aplicações no banco','quanto investimos','resgates de RDB'],
 repasses:['valores pagos para os corretores','pagamos os parceiros','repassamos para a equipe','devoluções dos corretores'],
 fixos:['gastos fixos','despesas recorrentes','contas mensais','custos fixos a vencer']
};
function atributos(s){
 const palavras=norm(s).split(' ').filter(x=>x.length>=3&&!/^(?:mes|ano|por|quem|com|que|qual|quais|quanto|dos|das|para|essa|esse|nos|este|uma|nosso|nossa|temos|nosso|mais|hoje)$/.test(x));
 const a=new Map();
 for(const p of palavras){
   a.set(p,1.75);
   const q='_'+p+'_';
   for(let i=0;i<q.length-2;i++)a.set('#'+q.slice(i,i+3),.65);
 }
 return a;
}
const treinos=Object.entries(exemplo).flatMap(([k,frases])=>frases.map(f=>[k,atributos(f)]));
const idf=new Map();
for(const [,a] of treinos)for(const k of a.keys())idf.set(k,(idf.get(k)||0)+1);
function vetor(a){
 let norma=0;
 for(const [k,v] of a){const p=v*Math.log(1+treinos.length/(idf.get(k)||1));a.set(k,p);norma+=p*p;}
 if(norma)for(const [k,v] of a)a.set(k,v/Math.sqrt(norma));
 return a;
}
treinos.forEach(([,a])=>vetor(a));
function classificar(t){
 const q=vetor(atributos(t)),pontos={};
 for(const [k,a] of treinos){
   let score=0;
   for(const [w,v] of a)score+=v*(q.get(w)||0);
   pontos[k]=Math.max(pontos[k]||0,score);
 }
 const [[k,a],[,b]]=Object.entries(pontos).sort((x,y)=>y[1]-x[1]);
 return a>=.41&&a-b>.075?k:'';
}
function periodo(texto,hoje,anterior){
 const t=norm(texto),atual=hoje.slice(0,7),ano=+atual.slice(0,4);
 const mes=m=>({mes:m,escopo:'mes'});
 const anoTodo=a=>({mes:a+'-01',escopo:'ano'});
 const limite={erro:'Consulte um mês ou um ano por vez. O Caixa mostra uma comparação com o mês anterior.'};
 const datas=[...texto.matchAll(/\b(?:20\d\d[/-]\d{1,2}|\d{1,2}[/.\-](?:20)?\d{2})\b/g)];
 if(new Set(datas.map(x=>x[0])).size>1||/\b(?:ultimos|proximos|primeiros|passados|anteriores|desde|entre|ate|a partir de) (?:os )?(?:\w+ )?(?:meses|anos)\b|\b(?:\d+|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze) (?:meses|anos)\b|\b(?:desde|a partir de|entre|ate) (?:o mes de |o ano de )?(?:20\d\d|jan\w*|fev\w*|mar\w*|abr\w*|mai\w*|jun\w*|jul\w*|ago(?:sto)?|set\w*|out(?:ubro)?|nov(?:embro)?|dez\w*)\b/.test(t))return limite;
 if(datas.length&&!/^(?:20\d\d[/-](?:0[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])[/.\-](?:20)?\d{2})$/.test(datas[0][0]))return limite;
 const semUnidade=t.replace(/\b(?:apto|apartamento|apt|un|unidade|sala|bloco|torre) \d+\b/g,'');
 const nums=[...semUnidade.matchAll(/\b(20\d{2})\b/g)].map(a=>Number(a[1]));
 const ref=semUnidade.split(' ').filter(w=>meses.some(m=>w===m||w===m.slice(0,3)));
 if(new Set(ref).size>1||new Set(nums).size>1||datas.length&&ref.length)return limite;
 if(!ref.length&&!datas.length&&/\b(todos os meses de|ano de|ano todo de) (20\d\d)\b/.test(t))return anoTodo(t.match(/\b20\d\d\b/)[0]);
 if(/\b(todos os meses|todo o periodo|todos os anos|historico (?:todo|completo)|desde o inicio|todo o historico|sem filtro de data|todos os periodos|sempre)\b/.test(t))return {mes:'',escopo:'todos'};
 const literal=texto.match(/\b(0?[1-9]|1[012])[/.-]((?:20)?\d{2})\b/), iso=texto.match(/\b(20\d\d)[/-](0[1-9]|1[0-2])\b/);
 if(iso)return mes(iso[1]+'-'+iso[2]);
 if(literal)return mes(mesAno(2000+Number(literal[2])%100,+literal[1]));
 if(ref.length){
   const n=meses.findIndex(m=>m===ref[0]||m.slice(0,3)===ref[0])+1;
   const dois=t.match(new RegExp('\\b'+ref[0]+' (?:de )?(\\d{2})\\b'));
   const anoBase=nums[0]||(dois?2000+Number(dois[1]):/\b(?:ano que vem|proximo ano)\b/.test(t)?ano+1:/\bano passado\b/.test(t)?ano-1:anterior?.mes?.length>=4?+anterior.mes.slice(0,4):ano);
   return mes(mesAno(anoBase,n));
 }
 if(nums.length)return anoTodo(nums[0]);
 if(/\bmesmo mes (?:do )?ano passado\b/.test(t))return mes(avancar(anterior?.mes?.length===7?anterior.mes:atual,-12));
 if(/\b(ano passado|ano anterior|ultimo ano)\b/.test(t))return anoTodo(ano-1);
 if(/\b(proximo ano|ano que vem)\b/.test(t))return anoTodo(ano+1);
 if(/\b(este ano|esse ano|no ano|acumulado do ano|ano atual|deste ano|desse ano|anual|ano todo)\b/.test(t))return anoTodo(ano);
 if(/\b(mes passado|ultimo mes)\b/.test(t))return mes(avancar(atual,-1));
 if(/\b(mes anterior|mes seguinte|mes retrasado)\b/.test(t))return mes(avancar(anterior?.mes?.length===7?anterior.mes:atual,t.includes('seguinte')?1:t.includes('retrasado')?-2:-1));
 if(/\b(mes que vem|proximo mes)\b/.test(t))return mes(avancar(atual,1));
 if(/\bmes\b/.test(t))return mes(atual);
 return null;
}
const eCaixa=k=>['caixa','gastos','lucro','retiradas','investimentos','repasses','conciliacao','fixos'].includes(k);
const categoria=/\b(marketing|ads|trafego pago|aluguel|anuncios|impostos?|taxas?|prestadores?|publicidade|tarifas?|contabilidade|tecnologia|instagram|facebook|recrutamento|fatura|sem categoria|sem classificacao|a classificar|escritorio|simples nacional|contador|creci|luz|energia)\b/;
function intencao(t,entidade,ant){
 const vendas=/\b(comiss\w+|repasses?|vendas?|parcelas?|sinal|construtora\w*|cliente\w*|empreendimento|corretor\w*|projeto|contrato\w*|unidade|vgv)\b/.test(t);
 const gasto=/\b(gast\w+|despesas?|desembols\w+|custos?|custou|custeio|despend\w+)\b/.test(t);
 const banco=/\b(caixa|conta corrente|banc\w*|nubank|extrato|movimentacoes|entradas e saidas|entrou e saiu|saldo da conta|fluxo de caixa)\b/.test(t);
 const parceria=/\b(corretor(?:a|es|as)?|parceir[oa]s?|pagador(?:ia|ias)?|equipe|time)\b/;
 const pagouEquipe=/\b(?:pagamos|pagamentos?|repassamos|pag[ao]s?|repassad[ao]s?|repasses?|devolucoes|quanto foi) (?:comiss(?:ao|oes) |para |a |ao |aos |dos |pra |o |as |os |do |da |pro |de |pelos |imobiliarias? ){0,6}(?:corretor(?:a|es|as)?|parceir[oa]s?|equipe|time|pagador(?:ia|ias)?)\b/.test(t);
 if(pagouEquipe||ant?.intencao==='repasses'&&parceria.test(t)&&!gasto)return 'repasses';
 if(/\b(fix[ao]s?|recorrentes?|contas mensais)\b/.test(t))return 'fixos';
 if(/\b(invest\w*|investi)\b/.test(t)&&(categoria.test(t)||/\bmeta\b/.test(t))&&!/\b(caixinha|rdb)\b/.test(t))return 'gastos';
 const vendaNoBanco=banco&&!gasto&&(/\b(comiss\w*|repasse\w*|venda|cliente|unidade)\b/.test(t)&&!!entidade||/\bcomiss\w* (?:de|do|da) [a-z]/.test(t));
 const fechamentoReceber=/\bfechamento\b/.test(t)&&/\b(a receber|falta receber)\b/.test(t);
 if(/\b(concili\w*|duplic\w*|batem|bateu|diverg\w*|confer\w*|fechamento)\b/.test(t)&&!vendaNoBanco&&(banco||gasto||!vendas&&!entidade&&!fechamentoReceber))return 'conciliacao';
 if(/\b(caixinha|aportes?|invest\w+|resgat\w+|rdb|aplicacoes|aplicacao|aplicamos)\b/.test(t)&&!/\b(aportes? dos socios)\b/.test(t))return 'investimentos';
 if(!/\b(lucro|resultado operacional|ll)\b/.test(t)&&/\b(socios?|retirad\w+|retiramos|pro labore|distribuicao de lucro\w*)\b/.test(t))return 'retiradas';
 if(/\b(ll|lucro\w*|lucr\w+|resultado operacional|resultado (?:do|de|da)|margem|resultado liquido|sobrou|sobra|faturamento|faturamos|receita bruta|receita liquida|dre|rentabilidade)\b/.test(t))return 'lucro';
 if(gasto||categoria.test(t)||/\b(?:invest\w*|pagamos) (?:com |em |na |a )*(?:meta|anuncios|ads)\b/.test(t))return 'gastos';
 if(!vendas&&/\b(?:pagamos|pagamentos?) (?:para|a|ao|com|pro|pra)\b/.test(t))return 'caixa';
 if(banco&&!vendaNoBanco||!entidade&&!vendas&&/\b(?:quanto entrou|quanto saiu)\b/.test(t))return 'caixa';
 if(/\b(atras\w*|vencid\w*|devedor\w*|devendo|inadimpl\w*|cobrar|venceu|estourou o prazo)\b/.test(t))return 'atrasos';
 if(/\b(falta receber|nao recebemos|nao repassou|entradas? (?:paga|confirmada).*repasse|cliente (?:ja )?pagou.*(?:falta|aguard|nao repass|nao receb))/.test(t))return 'pendentes';
 if(/\b(falta\w*|pendente\w*|abert\w*|a receber|aguard\w+|ainda (?:nao|deve)|nao (?:recebemos|recebid\w*|repassou|caiu)|sem baixa|cliente pagou|pagaram e)\b/.test(t)&&!/\b(entradas?|sinal)\b/.test(t))return 'pendentes';
 if(/\b(previs\w*|previst\w*|futur\w*|projec\w*|proxim\w* repass\w*|a vencer|vamos receber|[v]ai (?:entrar|cair|receber)|quando (?:entra|cai|receb\w*)|cronograma)\b/.test(t))return 'previsao';
 if(/\b(entradas?|sinal)\b/.test(t)&&!/\b(comiss\w+|repasse\w*|falta receber)\b/.test(t))return 'entrada';
 if(/\b(recebeu|recebemos|recebi|recebid\w*|caiu|cairam|entrou|ja repassou|baix\w*|pagaram|recebimento\w*)\b/.test(t))return 'recebidas';
 if(/\b(ranking|lider\w*|vendeu mais|por corretor|melhores corretor\w*|desempenho|producao dos corretor\w*)\b/.test(t)&&!/\bcomiss\w+/.test(t))return 'corretores';
 if(/\b(vgv|vendemos|vendeu|venderam|vendid\w*|vendas|contratos fechados)\b/.test(t)&&!/\bcomiss\w+/.test(t))return 'vendas';
 if(vendas||entidade||/\b(nossa parte|parte da fortal|historico completo|quanto resta|o que falta)\b/.test(t))return 'comissoes';
 const contexto=ant&&/\b(?:detalh\w*|categorias?|favorecid\w*|fornecedor\w*|lancamentos?|diferenca|dele|dela|disso|desses|dessas|maiores|menores|acumulado|ano|mes|que periodo|anterior|seguinte|todos|total|quanto foi)\b/.test(t);
 return classificar(t)||(contexto?ant.intencao:'');
}

const area=a=>a?.area||a?.dominio;
const erro=(resumo,titulo='Pode detalhar um pouco?')=>({titulo,resumo,perguntas:['Comissões a receber','Conciliar gastos do mês']});
const hojeSP=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
function planejar(texto,ant=null,hoje=hojeSP()){
 const t=norm(texto);
 if(!t||t.length>500)return {erro:'Digite uma pergunta curta, com até 500 caracteres.'};
 if(/\b(?:do|cliente|corretor) marco\b/.test(t))return {erro:'Para distinguir o nome Marco do mês de março, pesquise pelo empreendimento e unidade, ou informe o período como 03/2026.',titulo:'Qual venda ou período?'};
 if(/\b(pague|pagar via pix|transfira|envie|mande|cancele|altere|registre|marque|cadastre|salve|corrija|apague|exclua|remova|de baixa|dar baixa|baixar a comissao|lance|confirme o pagamento|faca um pix)\b/.test(t))return {erro:'Eu só consulto o Radar. As alterações devem ser conferidas na tela da venda ou do Caixa.',titulo:'Nenhum registro alterado'};
 if(/\b(futebol|receita de bolo|tempo em|clima|previsao do tempo|temperatura|placar|campeonato|noticias|poema|piada|filme|pizza|cotacao do dolar|horoscopo|politica|capital do|capital da|musica|viagem)\b/.test(t)&&!(/\b(gast\w+|despesas?|custos?|comiss\w+|venda|cliente)\b/.test(t)))return {erro:'Consigo consultar as vendas, comissões e o Caixa da Fortal.'};
 if(/\b(hoje|ontem|amanha|semanas?|diario|diariamente|dias|dia [0-9]+|trimestres?|semestres?|bimestres?|quinzenas?|depois de amanha)\b/.test(t)&&!/\b(ate hoje|de hoje em diante)\b/.test(t)||/\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b|\b20\d\d-\d\d-\d\d\b/.test(texto))return {erro:'Consigo conferir por mês, ano ou todo o período. Escreva o mês e o ano que quer consultar.',titulo:'Qual período?'};
 if(/\b(oi|ola|bom dia|boa tarde|boa noite|ajuda|menu|obrigad[ao])$/.test(t)&&t.split(' ').length<4)return {erro:'Pergunte por cliente, obra, unidade ou período. Também posso conferir saldos do Caixa e separar os gastos por categoria.',titulo:'Como posso ajudar?'};
 const entidade=raiz.FortalComissoesIA?.identificar(texto)||'';
 const p=periodo(texto,hoje,ant);
 if(p?.erro)return p;
 const segue=!!ant&&(/^(?:e |dele |dela |tambem |agora |nesse |eis |desse |dessa |deste |desse |mais |no |em |por |qual a previsao |quanto falta|o que falta|quanto ainda|quanto ja|quais foram|mostre os |detalh|quando |a mesma |do mesmo |so )/.test(t)||/\b(dele|dela|desse cliente|dessa venda|na mesma obra|nessa unidade|dessa comissao|disso|dessas)\b/.test(t)||!!p&&t.split(' ').length<=3);
 let k=intencao(t,entidade,segue?ant:null);
 if(segue&&p&&!entidade&&!/\b(gast\w+|lucro|custos?|comiss\w*|caixa|fixos?|retirad\w*|recebi\w*|recebemos|corretor\w*|repasse\w*|vendas?|previsao|falta|atras\w*)\b/.test(t)&&!categoria.test(t)&&!k)k=ant.intencao;
 if(!k)return {erro:'Consigo analisar comissões, vendas e o Caixa. Tente o nome do cliente com o empreendimento, ou pergunte quanto gastamos no mês.'};
 const a=eCaixa(k)?'caixa':'comissoes';
 if(a==='caixa'&&/\b(?:previs\w*|projec\w*|projet\w*|futur\w*) (?:de |do |no |para o )?(?:caixa|saldo)\b/.test(t))return {erro:'Para consultar a projeção, abra Previsão de caixa na aba Caixa. Aqui consulto a movimentação registrada.',titulo:'Previsão de caixa'};
 if(a==='comissoes'&&/\b(?:no banco|na conta|no extrato|na conta corrente)\b/.test(t))texto=texto.replace(/\b(?:no banco|na conta corrente|na conta|no extrato)\b/gi,' ');
 const mesmo=segue&&area(ant)===a;
 if(mesmo&&entidade&&/^(e |agora )/.test(t)&&k==='comissoes'&&!/\b(comiss\w+|parcelas?|vendas?|entradas?)\b/.test(t))k=ant.intencao;
 let anterior=mesmo?ant:null;
 if(/\b(sem filtro|geral|de todos|de todas|todos os clientes|empresa toda|toda a empresa|toda a carteira)\b/.test(t))anterior=null;
 const padrao=a==='caixa'?{mes:hoje.slice(0,7),escopo:'mes'}:{mes:'',escopo:'todos'};
 const data=p||((mesmo||segue&&ant?.mes)&&ant?.escopo?{mes:ant.mes?.length===4?ant.mes+'-01':ant.mes,escopo:ant.escopo}:padrao);
 if(data.escopo==='mes'&&k==='previsao'&&data.mes<hoje.slice(0,7)&&p&&!/\b(\d\d|20\d\d|passado|anterior)\b/.test(t))data.mes=mesAno(+hoje.slice(0,4)+1,+data.mes.slice(5));
 let termo='';
 if(a==='caixa'){
  const filtro=t.replace(/\bpor (?:fornecedor|favorecid[ao]|contraparte)\b/g,' ').match(/\b(?:fornecedor|favorecid[ao]|contraparte|para a|para o|com a|com o|gastos com|gastei com|gastamos com|despesas com|pagamos para|pagamos a|pagamos ao|pagamos com|pagamento para|repasses para|repassamos para)\s+(.+?)(?= (?:em|de|no|na|neste|nesse|este|esse|do mes|desse|deste|durante|ano|mes|20\d\d)\b|$)/);
  const alvo=(filtro?.[1]||'').replace(/^(?:a|o|as|os) /,'').trim();
  if(alvo&&!/^(?:em|no|na|nesse|neste|do|deste|desse|do mes|este|esse|banco|caixa|empresa|fortal|mes|conta|equipe toda|corretores|socios|parceiros|caixinha|esses|todos|gastos|periodo|imobiliaria|por categoria|por fornecedor|mes todo|mes atual|equipe|time)$/.test(alvo))termo=alvo;
  if(k==='repasses'){
   const nome=t.match(/\b(?:corretor|corretora|parceiro|parceira) ([a-z]+(?: [a-z]+)*?)(?= (?:em|no|na|este|esse|desse|deste|durante|do mes|de comiss\w*|20\d\d)\b|$)/);
   if(nome&&!/^(?:em|no|na|de|do|da|por|este|esse|e|ou|nesse|neste|durante|que|da equipe)\b/.test(nome[1]))termo=nome[1];
   const tipos=[[/\bcorretor(?:a|es|as)?\b/,'corretor'],[/\bparceir[oa]s?\b/,'parceir'],[/\bpagadorias?\b/,'pagadoria']].filter(([re])=>re.test(t));
   if(tipos.length>1)return {erro:'Pergunte por um grupo de cada vez ou peça os repasses totais.'};
   if(tipos.length&&(!termo||/^(?:corretor(?:a|es|as)?|(?:imobiliarias? )?parceir[oa]s?|pagadorias?)$/.test(termo)))termo=tipos[0][1];
   else termo=termo.replace(/^(?:corretor(?:a|es|as)?|parceir[oa]s?) /,'');
  }
  if(String(texto).split(/\b(?:e|ou)\b|[,;]+/i).filter(x=>categoria.test(norm(x))).length>1)
    return {erro:'Consulte uma categoria por vez ou peça os gastos do mês por categoria.'};
  if(anterior&&!termo&&ant.termo&&ant.intencao===k&&!categoria.test(t)&&!/\b(tudo|todos|todas|geral|sem filtro)\b/.test(t))termo=ant.termo;
 }
 return {area:a,hoje,texto,intencao:k,termo,estado:anterior,...data};
}
function autorizado(){
 const s=raiz.RadarApp?.estadoAssistente?.();
 return s?.pronto&&['admin','time'].includes(s.nivel)&&s.nivel===raiz.RadarApp.nivel()&&!raiz.document?.body?.classList.contains('broker');
}
function carimbo(){
 const s=raiz.RadarApp?.estadoAssistente?.();
 if(!s?.atualizadoEm)return '';
 return (s.online?'Radar consultado em ':'Sem conexão. Última leitura em ')+new Date(s.atualizadoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+'.';
}
async function responder(texto,ant=null){
 if(!autorizado())return erro('Entre como gestor e aguarde a sincronização do Radar.','Consulta indisponível');
 const nivel=raiz.RadarApp.nivel(),hoje=raiz.RadarTelas?.hoje?.()||hojeSP();
 const plano=planejar(texto,ant,hoje);
 if(plano.erro)return erro(plano.erro,plano.titulo);
 const cx=plano.area==='caixa';
 const motor=cx?raiz.FortalCaixaIA:raiz.FortalComissoesIA;
 const r=await motor.responder(plano);
 if(!autorizado()||nivel!==raiz.RadarApp.nivel())return null;
 if(!cx)r.nota=[r.nota,carimbo()].filter(Boolean).join(' ');
 r.origem=plano.area;
 return r;
}
// O mesmo PDF em dois extratos pode trazer linhas idênticas. Cada identificador
// do Caixa é consumido uma única vez. Nenhuma aproximação por valor gera baixa.
function comparar(r,d){
 const valores=xs=>xs.reduce((a,x)=>a+(x.direcao==='entrada'?1:-1)*Math.round(x.valor*100),0)/100;
 const real=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const dia=v=>v.split('-').reverse().join('/');
 const datas=r.lancamentos.map(l=>l.data).sort();
 const de=r.cabecalho.periodo?.de||datas[0],ate=r.cabecalho.periodo?.ate||datas.at(-1);
 if(!de||!ate||de>ate||!r.conferencia.ok||datas.some(k=>k<de||k>ate))return erro('A leitura não fechou com os totais do PDF. Confira o extrato original antes de importar.','Conferência incompleta');
 const banco=d.lancamentos.filter(x=>x.data>=de&&x.data<=ate);
 const mapa=new Map(banco.map(x=>[x.id,x]));
 const novos=[],batidos=[];
 for(const x of r.lancamentos){
  const ex=mapa.get(x.id);
  if(ex&&ex.data===x.data&&ex.direcao===x.direcao&&Math.round(ex.valor*100)===Math.round(x.valor*100)){
    batidos.push(x);mapa.delete(x.id);
  }else novos.push(x);
 }
 const sobra=[...mapa.values()];
 const linhas=xs=>xs.map(x=>({nome:String(x.nome||x.tipo||'Movimento').slice(0,100),valor:real(valores([x])),detalhe:dia(x.data)+' · '+x.tipo}));
 const entradas=r.conferencia.entradas,saidas=r.conferencia.saidas;
 const sec=[['Somente no PDF',novos],['Somente no Caixa importado',sobra],['Correspondências exatas',batidos]];
 return {titulo:'Extrato de '+dia(de)+' a '+dia(ate),origem:'caixa',
  resumo:batidos.length+' de '+r.lancamentos.length+' movimentos do PDF encontrados nos extratos já importados. '+(novos.length||sobra.length?'Confira os itens sem correspondência abaixo.':'Todos os lançamentos do período coincidem.'),
  indicadores:[{nome:'Entradas do PDF',valor:real(entradas)},{nome:'Saídas do PDF',valor:real(saidas)},{nome:'Só no PDF',valor:String(novos.length)},{nome:'Só no Caixa',valor:String(sobra.length)}],
  secoes:sec.filter(([,xs])=>xs.length).map(([titulo,xs])=>({titulo,linhas:linhas(xs)})),
  nota:'Comparação local com extratos do Caixa, sem os movimentos provisórios do Open Finance. Confira se é a mesma conta. Nenhum lançamento foi salvo ou baixado.',
  perguntas:['Conciliação de gastos em '+ate.slice(0,7)]};
}
async function extrato(file){
 if(!autorizado())return null;
 const nivel=raiz.RadarApp.nivel();
 try{
  const r=await raiz.RadarCaixa.extratoAssistente(file);
  if(!autorizado()||nivel!==raiz.RadarApp.nivel())return null;
  if(!r.conferencia.ok)return erro('O PDF não fechou com os totais impressos. Confira se o arquivo está completo.','Conferência incompleta');
  const fonte=await raiz.claude.use('caixa');
  if(!fonte||fonte.demo||!autorizado()||nivel!==raiz.RadarApp.nivel())return null;
  const d=await fonte.carregar();
  if(!autorizado()||nivel!==raiz.RadarApp.nivel())return null;
  if(!d||d.ok===false||!Array.isArray(d.lancamentos))throw Error();
  return comparar(r,d);
 }catch(e){return erro('Use o PDF original do extrato Nubank PJ, com texto, sem senha e até 40 MB. Confira também o acesso ao Caixa.','Não consegui comparar o extrato');}
}
const api={responder,planejar,periodo,classificar,autorizado,extrato,comparar};
if(typeof module==='object'&&module.exports)module.exports=api;
else raiz.FortalConsulta=api;
})(typeof window!=='undefined'?window:globalThis);

/* Leitura local do quadro de pagamentos. São sugestões para revisão, sem baixar títulos. */
(function(root){
'use strict';
const simples=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const meses='janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const pad=n=>String(n).padStart(2,'0');
const reData=/\b(?:(20\d{2})-(\d{1,2})-(\d{1,2})|(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(20\d\d|\d\d)|(\d{1,2})[º°o]?\s+de\s+([a-z]+)\s+de\s+(20\d\d))\b/g;
function datas(s){
  const ds=[];
  for(const d of s.matchAll(reData)){
    const y=Number(d[1]||d[6]||d[9]),a=y<100?y+2000:y,m=Number(d[2]||d[5]||(meses.indexOf(d[8])+1)),j=Number(d[3]||d[4]||d[7]);
    if(a<2000||a>2099||m<1||m>12||j<1||j>new Date(Date.UTC(a,m,0)).getUTCDate()) continue;
    ds.push({iso:a+'-'+pad(m)+'-'+pad(j),i:d.index});
  }
  return ds;
}
const moeda=/(?:r\s*\$\s*(?:\d{1,3}(?:[. ]\d{3})+|\d+)(?:,\s*\d{2})?|\b(?:\d{1,3}(?:\.\d{3})+|\d+),\s*\d{2})(?!\d|[,.]\d|\s*%)/g;
function valores(s){
  const res=[];
  for(const v of s.matchAll(moeda)){
    if(!v[0].includes('$') && /[\d/.,-]$/.test(s.slice(0,v.index))) continue;
    const n=Number(v[0].replace(/[r$.\s]/g,'').replace(',','.'));
    if(n>0&&n<1e10)res.push({n,i:v.index});
  }
  return res;
}
const grupo=/\b(\d{1,3})\s*(?:\([a-z ]{1,58}\)\s*)?(?:(?:x|×)(?=\s|\d|r\$)|(?:parcelas?|prestac(?:ao|oes)|pagamentos?|reforcos?|baloes|vezes|mensais|mensal|semestrais|semestral|anuais|anual|intermediarias?|trimestrais|bimestrais|boletos?)\b)/i;
const tipoRE=/\b(?:entrada|sinal|ato|mensal|mensais|semestral|semestrais|anual|anuais|reforco[s]?|intermediaria[s]?|balao|baloes|unica|chaves|financiamento|trimestrais|bimestrais)\b/;
const corretagem=/\b(?:comiss(?:ao|oes)|corretagem|intermediacao imobiliaria|beneficiarios?|pagadoria|empresa de venda e corretores)\b/;
const cliCab=/\b(?:fluxo (?:do cliente|de pagamento)|condic(?:ao|oes) de pagamento|forma de pagamento|pagamentos? do (?:cliente|comprador)|quadro de pagamento|preco e (?:a )?forma|preco da unidade|saldo do preco|valor total de alienacao)\b/;
const marca=/\bfortal\b/;
const outra=/\b(?:imobiliaria|corretor|imoveis|ltda|negocios imobiliarios|creci)\b|\d{2}\.\d{3}\.\d{3}\/\d{4}/;
const cabecalho=/^(?:capitulo|clausula|secao|anexo|quadro resumo|assinaturas?|das disposicoes|do objeto|das penalidades)\b/;
const ignorar=/\b(?:multa|penalidade|honorarios|mora|inadimplemento|distrato|indenizacao|condominio|emolumentos?|taxa administrativa|iptu|sancao|mensalidade|reembolso)\b/;
const semInfo=/^(?:\d+\s*(?:de|\/)\s*\d+$|page \d+|pagina \d+|docusign envelope|<parsed text for page|\d{1,3}$)/;
const soDocumento=/\b\d{2}\s*\.?\s*\d{3}\s*\.?\s*\d{3}\s*\/\s*\d{4}\s*-\s*\d\d\b|\b\d{3}\.\d{3}\.\d{3}-\d\d\b/g;
// Cada trecho termina antes da próxima série ou do próximo beneficiário.
function linhas(paginas){
  const l=[];
  paginas.forEach((p,idx)=>{
    const original=String(p||'').normalize('NFC').replace(/[\t \u00a0\u200b]+/g,' ').replace(/\r\n?/g,'\n').replace(/(\d),\s*\n\s*(\d\d)\b/g,'$1,$2')
      .replace(/(?:;|\s+[•●▪]|\s+(?=[a-hj-z]\)\s+(?:R\s*\$|\d|a parcela|o valor))|[,，]\s+(?=\d{1,3}\s*(?:[x×]|parcelas?|mensais|anuais|semestrais)\b))/gi,'\n');
    for(let raw of original.split('\n')){
      raw=raw.trim();
      if(!raw || semInfo.test(simples(raw))) continue;
      const t=simples(raw);
      l.push({raw,t,pagina:idx+1});
    }
  });
  return l;
}
function natureza(s){
  const cada=/\b(?:a cada\s+(?:intervalo de\s+)?|intervalo de\s+)(\d{1,2})(?:\s*\([a-z ]+\))?\s*mes(?:es)?\b/.exec(s);
  const meses=cada?Number(cada[1]):0;
  if(/\b(?:sinal|entrada|ato)\b/.test(s))return ['entrada',0];
  if(meses===6||/\bsemestra(?:l|is)\b/.test(s))return ['semestral',6];
  if(meses===12||/\banua(?:l|is)\b/.test(s))return ['anual',12];
  if(meses===3||/\btrimestra(?:l|is)\b/.test(s))return ['intermediaria',3];
  if(meses===2||/\bbimestra(?:l|is)\b/.test(s))return ['intermediaria',2];
  if(meses>1)return ['intermediaria',meses];
  if(/\b(?:financiamento(?: bancario)?|financiad[oa]|financiave[l]|credito imobiliario)\b/.test(s))return ['financiamento',0];
  if(/\b(?:mensa(?:l|is)|por mes|a cada mes)\b/.test(s))return ['mensal',1];
  if(/\b(?:intermediaria[s]?|reforcos?|balao|baloes|chaves)\b/.test(s))return ['intermediaria',0];
  return ['unica',0];
}
function qtd(s){
  // Ignore valores e datas (inclusive anos) antes de procurar a quantidade.
  const limpo=s.replace(reData,' # ').replace(moeda,' $ ').replace(/\b(duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|vinte e quatro|trinta e seis|quarenta e oito|sessenta)\s+(?=(?:prestacoes|parcelas|reforcos|mensais|anuais|semestrais|intermediarias)\b)/g,(_,n)=>({
    duas:2,dois:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,
    'vinte e quatro':24,'trinta e seis':36,'quarenta e oito':48,sessenta:60
  }[n]+' '));
  const m=grupo.exec(limpo)||/^\s*(\d{1,3})\s+(?:ato|entrada|sinal|financiamento)\b/.exec(limpo)
    ||/^(?:[a-z]\)\s*)?(?:mensais|mensal|semestrais|semestral|anuais|anual|intermediarias|parcelas mensais|quantidade|qtd)\s*[:|–-]?\s*(\d{1,3})\s*(?=[$|#x×]|de\b|vezes\b)/.exec(limpo);
  return m?Number(m[1]):1;
}
function cortar(raw){
  return raw.replace(soDocumento,'…').replace(/[\w.+-]+@[\w.-]+/g,'…').replace(/\s+/g,' ').trim().slice(0,320);
}
function ler(paginas){
  if(!Array.isArray(paginas)) paginas=[String(paginas||'')];
  const cliente=[],comissao=[],avisos=new Set(),totais=new Set(),unidades=new Set(),chaves=new Set();
  const l=linhas(paginas);
  const avisar=m=>avisos.add(m);
  function incluir(a,r){
    const k=[r.tipo||'c',r.data,r.valor,r.quantidade,r.intervalo].join('|');
    if(chaves.has(k)){avisar('Linhas iguais foram consideradas uma vez. Confira se há parcelas distintas de mesmo valor e data.');return;}
    chaves.add(k);a.push(r);
  }
  function analisar(raw,pagina,com,explicito){
    const s=simples(raw).replace(soDocumento,' '),vs=valores(s),ds=datas(s);
    if(!vs.length)return;
    const n=qtd(s),[tipo,freq]=natureza(s);
    if(!(n>=1&&n<=600)){avisar('Quantidade fora do limite. Confira a série na pág. '+pagina+'.');return;}
    const primeira=ds.find(d=>/(?:primeir[ao]|1[ºoaª°])[^\d]{0,55}$/.test(s.slice(0,d.i)));
    const d=primeira||ds[0];
    let data=d?d.iso:'';
    if(!primeira&&d&&/(?:ultima|ultimo|final)\s*(?:parcela|vencimento)?\s*(?:em|ate|de|no dia)?\s*:?\s*$/.test(s.slice(0,d.i)))data='';
    const intervalo=n>1?freq:0;
    let valor=vs[0].n;
    const primeiroTotal=/\btotal\b/.test(s.slice(0,vs[0].i));
    if(n>1){
      const par=vs.find(v=>vs.some(w=>w!==v&&Math.abs(v.n*n-w.n)<0.011));
      const cada=vs.find((v,j)=>{
        const antes=s.slice(j?vs[j-1].i:0,v.i);
        return /(?:valor (?:unitario|individual|de cada)|cada (?:uma|um)|cada parcela|valor da parcela|cada no valor de)\s*(?:de|:|a)?\s*$/.test(antes)||/^.{1,132}\bcada (?:uma|um)\b/.test(s.slice(v.i,vs[j+1]?.i));
      });
      const apos=vs.find(v=>grupo.test(s.slice(0,v.i)));
      if(par)valor=par.n;
      else if(cada)valor=cada.n;
      else if(apos&&!/\b(?:total|somando|totalizando)\s*(?:de|:)?\s*$/.test(s.slice(0,apos.i))) valor=apos.n;
      else if(vs.length===1 && !primeiroTotal && !/\b(?:atraves de|pagaveis em|dividid[oa]s? em|parcelad[oa]s? em)\b/.test(s)&& !grupo.test(s.slice(vs[0].i)))valor=vs[0].n;
      else {
        if(com&&explicito&&(primeiroTotal||grupo.test(s.slice(vs[0].i))))totais.add(vs[0].n);
        avisar('Confira o valor de cada parcela na pág. '+pagina+'. A série ficou fora da leitura.');return;
      }
      if(com&&explicito&&vs[0].n!==valor&&(primeiroTotal||Math.abs(vs[0].n-valor*n)<0.011))totais.add(vs[0].n);
      if(!intervalo)avisar('A periodicidade de uma série não foi identificada na pág. '+pagina+'.');
    }else if(vs.some(v=>v.n!==valor)){
      avisar('Mais de um valor no mesmo trecho da pág. '+pagina+'. Confira os valores no contrato.');return;
    }
    if(com&&n===1&&!data){
      if(explicito&&!/\b(?:parcela|prestacao|boleto)\b/.test(s))totais.add(valor);
      else avisar('Confira uma comissão sem vencimento na pág. '+pagina+'.');
      return;
    }
    if(!data)avisar('Confira os vencimentos ausentes antes de aplicar o fluxo.');
    const reg={data,valor,quantidade:n,intervalo,pagina,trecho:cortar(raw)};
    if(com)incluir(comissao,reg);
    else incluir(cliente,{tipo,...reg});
  }
  let sec='',proprio=false,indice=-1,anterior='';
  for(let i=0;i<l.length;i++){
    const {raw,t,pagina}=l[i];
    const un=/\b(?:unidade(?: autonoma)?(?: apartamento| estudio| studio)?|apartamento|estudio (?:r|nr)|apto\.?)\s*(?:n(?:umero|[.º°o]*)\s*)?[:#-]?\s*(\d{1,6}[a-z]?)\b/.exec(t);
    if(un&&![...unidades].some(u=>u.replace(/^0+/,'')===un[1].toUpperCase().replace(/^0+/,'')))unidades.add(un[1].toUpperCase());
    const fort=marca.test(t),com=corretagem.test(t),cl=cliCab.test(t),nova=/^\s*[a-z][).:-]\s+/.test(t);
    if(cabecalho.test(t)||cl||com||i-indice>60){sec='';proprio=false;}
    if(com){sec='com';indice=i;}
    else if(cl){sec='cli';indice=i;}
    if(fort&&(com||corretagem.test(anterior)||sec==='com'||/inteligencia imobiliaria|imobiliaria|beneficiari|\d{2}\.\d{3}\.\d{3}\/|recebera|a receber/.test(t)||/^fortal\b/.test(t))){
      sec='com';indice=i;
      const inicio=t.indexOf('fortal');
      const depois=t.slice(inicio);
      const cab=/\b(?:comiss(?:ao|oes)|cronograma|pagamentos?|repasse[s]?|corretagem|fluxo)\b/.test(t.slice(0,inicio+6))||/^fortal\s*(?:[|:-]|$)/.test(t);
      proprio=cab&&!outra.test(t.slice(0,inicio).replace(/imobiliaria\s*$/,''));
      if(ignorar.test(t)||/\b(?:renuncia|desobrigad[oa]|nao sera devida)\b/.test(t))continue;
      let seg=raw;
      if(outra.test(t.slice(0,inicio))&&valores(t.slice(0,inicio)).length)seg=raw.slice(inicio);
      if(!valores(depois).length&&!valores(t.slice(0,inicio)).length){
        for(let j=i+1;j<Math.min(l.length,i+4);j++){
          const u=l[j].t;
          if(marca.test(u)||cabecalho.test(u)||corretagem.test(u)||cliCab.test(u)||outra.test(u.replace(/^inteligencia imobiliaria\b/,'').replace(soDocumento,''))||grupo.test(u)||/\bparcela\b/.test(u)) break;
          if(!/^(?:inteligencia|imobiliaria|no valor|de |r\s*\$|\d|[|:\-]|cnpj|a receber|valor)/.test(u))break;
          if(datas(u).length&&proprio)break;
          seg+=' '+l[j].raw;
          if(valores(u).length){i=j;break;}
        }
      }
      if(valores(simples(seg)).length)analisar(seg,pagina,true,true);
      anterior=t;continue;
    }
    if(/\b(?:renda|holerite|comprobatorio|dependentes|qualificacao|contratantes|domiciliad[oa]|escritura|matricula|transcricao)\b/.test(t)||ignorar.test(t)||fort){proprio=false;anterior=t;continue;}
    if(sec==='com'&&outra.test(t))proprio=false;
    const item=tipoRE.test(t)||grupo.test(t)||nova;
    const comLinha=sec==='com'&&proprio&&!com&&(!/^[a-z]{3,}\s+[a-z]{3,}/.test(t)||/^(?:parcel|vencimento|data|cronograma|valor|mensai|pagamento|series?)/.test(t));
    const explicitoCliente=/^(?:\d+\s*)?(?:sinal|entrada|ato|mensais|anuais|semestrais|intermediarias)\b/.test(t);
    if(sec==='com'&&!comLinha&&!com&&(explicitoCliente||nova)&&!outra.test(t)){sec='cli';indice=i;proprio=false;}
    if(sec==='com'){
      if(comLinha&&valores(t).length&&datas(t).length&&!/\btotal\b/.test(t))analisar(raw,pagina,true,false);
      anterior=t;continue;
    }
    const pagData=datas(t).length&&valores(t).length;
    if(!item&&!(sec==='cli'&&pagData&&/^(?:parcela|\d|r\$)/.test(t))){anterior=t;continue;}
    if(/^total\b|\b(?:valor total da (?:unidade|proposta)|valor da proposta|taxa de juros|reajuste|juros de mora|multa|correcao monetaria)\b/.test(t)){anterior=t;continue;}
    let seg=raw;
    for(let j=i+1;j<Math.min(l.length,i+9);j++){
      const u=l[j].t;
      if(cabecalho.test(u)||cliCab.test(u)||corretagem.test(u)||marca.test(u)||ignorar.test(u)||/^(?:[a-z]\)|\d+(?:\.\d+)+[.)]?\s|total\b|subtotal|\d{1,3}\s*[x×]|\d{1,3}\s+(?:ato|entrada|mensal|anual|semestral|parcela)|data de assinatura)/.test(u)) break;
      if((grupo.exec(u)?.index===0||/^(?:sinal|ato|entrada|mensa(?:l|is)|anua(?:l|is)|semestra(?:l|is)|intermediarias?|entrega das chaves|financiamento)\b/.test(u))&&!/(?:prestacoes|parcelas|pagamentos|\bde|\be|\bdo|\bem)\s*$/.test(simples(seg)))break;
      if(datas(simples(seg)).length&&valores(simples(seg)).length)break;
      if(!/r\s*\$$/.test(simples(seg))&&valores(u).length&&datas(u).length&&valores(simples(seg)).length&&!/\b(?:cada|mensais|consecutiv|prestacoes|intermediarias|de\s+r\$|parcelas)\b/.test(u)) break;
      if(seg.length>900||/\.$/.test(seg)&&valores(simples(seg)).length||l[j].pagina>pagina+1)break;
      seg+=' '+l[j].raw;
      i=j;
    }
    const completo=simples(seg);
    if((tipoRE.test(completo)||grupo.test(completo)||pagData)&&(!/\b(?:domiciliad[oa]|inscrit[ao]|cartorio|matricula|oficial de registro|outorgante|dependentes|holerite)\b/.test(completo))&&valores(completo).length){
      analisar(seg,pagina,false,false);sec='cli';indice=i;
    }
    anterior=t;
  }
  if(unidades.size>1)avisar('O texto menciona mais de uma unidade. Confira a venda antes de usar os valores.');
  if(totais.size>1)avisar('Aparecem valores diferentes para a Fortal sem data. Confira o total contratado.');
  const total=totais.size===1?[...totais][0]:null;
  if(total&&comissao.length&&Math.abs(comissao.reduce((s,x)=>s+Math.round(100*x.valor)*x.quantidade,0)-Math.round(100*total))>1)avisar('A soma das parcelas difere do valor indicado para a Fortal.');
  if(!comissao.length&&!total&&paginas.some(p=>corretagem.test(simples(String(p||'')))))avisar('O texto menciona comissão. Confira se há valores específicos da Fortal em outra página ou documento.');
  return {cliente,comissao,total,avisos:[...avisos],unidade:unidades.size===1?[...unidades][0]:''};
}
root.FortalLeitura={ler};
})(typeof window==='undefined'?globalThis:window);

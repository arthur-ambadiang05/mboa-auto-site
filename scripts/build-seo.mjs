import {existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildSearchPages,fullModel} from './build-search-pages.mjs';
export function buildSeo(output) {
 const vehicles=JSON.parse(readFileSync(resolve(output,'data/vehicules.json'),'utf8'));
 // Keep established vehicle URLs, including those already found by Google.
 // Publish this mapping with the catalogue so every browser uses the same links.
 let redirects=readFileSync(resolve(output,'_redirects'),'utf8').trimEnd()+'\n';
 for(const v of vehicles) {
  if(!/^[a-z0-9-]+$/.test(v.slug))throw new Error('Invalid slug');
  // Query-driven templates have no vehicle content in the initial HTML.
  // Publish an individual static page while keeping the old template accessible.
  if(v.detail_url?.startsWith('/vehicules/vehicle.html?'))delete v.detail_url;
  const existing='/vehicules/'+v.slug+'.html';
  if(!v.detail_url&&existsSync(resolve(output,existing.slice(1))))v.detail_url=existing;
  if(v.detail_url) {
   const alias='/vehicules/annonce-'+v.slug;
   if(v.detail_url!==alias+'.html')redirects+=`${alias}.html ${v.detail_url} 301!\n${alias} ${v.detail_url} 301!\n`;
  }
 }
 writeFileSync(resolve(output,'data/vehicules.json'),JSON.stringify(vehicles,null,2)+'\n');
 writeFileSync(resolve(output,'_redirects'),redirects);
 const esc=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
 const href=v=>(v.detail_url||'/vehicules/annonce-'+v.slug+'.html').replace(/\.html$/, '');
 const enquiry=v=>'Bonjour Mboa Auto, je souhaite avoir des informations sur '+v.name+' affiché à '+v.price_display+'. Est-il toujours disponible ?\nLien de l’annonce : https://mboaauto.com'+href(v);
 const model=fullModel;
 const km=v=>Number.isFinite(v.mileage_km)&&v.mileage_km>=0?new Intl.NumberFormat('fr-FR').format(v.mileage_km)+' km':'';
 const description=v=>`${model(v)} à vendre à ${v.location}, Cameroun. ${[v.engine||v.fuel,v.transmission,km(v)].filter(Boolean).join(' · ')}. Prix : ${v.price_display}. Photos et contact WhatsApp.`;
 const cards=vehicles.filter(v=>v.status==='disponible').map((v,i)=>`<article class="card" data-catalog-order="${i+1}" data-brand="${esc(v.brand)}" data-type="${esc(v.type)}" data-year="${esc(v.year)}" data-fuel="${esc(v.fuel)}" data-price="${esc(v.price)}" data-search="${esc([v.brand,v.name,v.specs].join(' '))}"><a class="card-photo" href="${esc(href(v))}"><img src="/assets/cars/${esc(v.slug)}/${esc(v.cover||'01.jpg')}" alt="${esc(model(v))} à vendre à ${esc(v.location)}" loading="lazy"><span class="tag">${esc(v.type)}</span></a><div class="card-body"><p class="card-brand">${esc(v.brand)} · ${esc(v.year)}</p><h3><a href="${esc(href(v))}">${esc(v.name)}</a></h3><div class="price">${esc(v.price_display)}</div><div class="specs">${esc(v.specs)}</div><div class="card-actions"><a class="details" href="${esc(href(v))}">Voir le véhicule</a><a class="wa" href="https://wa.me/237620483255?text=${encodeURIComponent(enquiry(v))}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div></div></article>`).join('');
 let index=readFileSync(resolve(output,'index.html'),'utf8');
 const marker='<div class="cards" id="vehicleGrid">', start=index.indexOf(marker)+marker.length;
 const end=index.indexOf('</div></section>',start);
 if(start<marker.length||end<0)throw new Error('Catalogue markup missing');
 index=index.slice(0,start)+cards+index.slice(end);
 // Render the first selection without waiting for a browser catalogue request.
 const latestCards=[...cards.matchAll(/<article\b[\s\S]*?<\/article>/g)].map(match=>match[0]).reverse().slice(0,3).join('');
 index=index.replace(/(<div class="cards latest-grid" id="latestGrid">)[\s\S]*?(<\/div><\/section>)/,(_,open,close)=>open+latestCards+close);
 const availableCount=vehicles.filter(v=>v.status==='disponible').length;
 index=index.replace(/(<span class="inventory-count">)[\s\S]*?(<\/span>)/,(_,open,close)=>open+availableCount+' véhicule'+(availableCount===1?'':'s')+close);
 writeFileSync(resolve(output,'index.html'),index);
 const template=readFileSync(resolve(output,'vehicules/vehicle.html'),'utf8').replace('</head>','<link rel="stylesheet" href="/booking.css"></head>').replace('</body>','<script src="/catalog-tools.js" defer></script></body>');
 writeFileSync(resolve(output,'vehicules/vehicle.html'),template);
 let sitemap=readFileSync(resolve(output,'sitemap.xml'),'utf8');
 // List each available vehicle once, at its preferred URL.
 sitemap=sitemap.replace(/<url>\s*<loc>https:\/\/mboaauto\.com\/vehicules\/[^<]+<\/loc>[\s\S]*?<\/url>/g,'');
 for(const v of vehicles.filter(v=>v.status==='disponible')) {
  sitemap=sitemap.replace('</urlset>','<url><loc>'+esc('https://mboaauto.com'+href(v))+'</loc></url>\n</urlset>');
 }
 for(const v of vehicles) {
  if(!/^[a-z0-9-]+$/.test(v.slug))throw new Error('Invalid slug');
  if(v.detail_url) {
   const path=resolve(output,v.detail_url.slice(1));
   if(existsSync(path)) {
    const html=readFileSync(path,'utf8').replace('</head>','<link rel="stylesheet" href="/booking.css"></head>').replace('</body>','<script src="/catalog-tools.js" defer></script></body>').replace(/href="https:\/\/wa\.me\/237620483255[^"]*"/g,'href="https://wa.me/237620483255?text='+encodeURIComponent(enquiry(v))+'"');
    writeFileSync(path,html);
   }
   continue;
  }
  const url='https://mboaauto.com'+href(v), title=v.seo_title || model(v)+' à vendre à '+v.location+' | Mboa Auto', desc=description(v);
  const files=Array.isArray(v.photo_files)&&v.photo_files.length?v.photo_files:Array.from({length:Number(v.photos||1)},(_,i)=>String(i+1).padStart(2,'0')+'.jpg');
  const cover=files.includes(v.cover)?v.cover:files[0], ordered=[cover,...files.filter(x=>x!==cover)];
  const photo=file=>'/assets/cars/'+esc(v.slug)+'/'+esc(file);
  const facts=[['Année',v.year],['Carburant',v.fuel],['Type',v.type],['Localisation',v.location],['Boîte',v.transmission],['Kilométrage',km(v)]].filter(([,value])=>value!==undefined&&value!==null&&value!=='');
  const body=`<div class="breadcrumbs"><a href="/">Accueil</a><span>›</span><a href="/#vehicules">Voitures au Cameroun</a><span>›</span><span>${esc(v.name)}</span></div><section class="vehicle-detail"><div class="detail-gallery"><div class="detail-main"><img id="mainVehicleImage" src="${photo(cover)}" alt="${esc(model(v))} à vendre à ${esc(v.location)}"></div><div class="detail-thumbs">${ordered.map((file,i)=>`<button class="detail-thumb" data-src="${photo(file)}"><img src="${photo(file)}" alt="${esc(v.name)} photo ${i+1}" loading="lazy"></button>`).join('')}</div></div><aside class="vehicle-info"><p class="eyebrow">${esc(v.brand)} · ${esc(v.year)}</p><h1>${esc(model(v))}</h1><div class="detail-price">${esc(v.price_display)}</div><p class="detail-desc">${esc(v.description)}</p><div class="fact-grid">${facts.map(([label,value])=>`<span><small>${label}</small><strong>${esc(value)}</strong></span>`).join('')}</div><div class="detail-spec"><strong>Caractéristiques</strong><p>${esc(v.specs)}</p></div><a class="btn wa-big" href="https://wa.me/237620483255?text=${encodeURIComponent(enquiry(v)) }" target="_blank" rel="noopener noreferrer">Demander sur WhatsApp</a><a class="back-stock" href="/#vehicules">← Retour aux véhicules</a><a class="back-stock" href="/acheter-depuis-etranger.html">Acheter depuis l’étranger →</a></aside></section>`;
  const schema={'@context':'https://schema.org','@type':['Product','Car'],name:model(v),brand:{'@type':'Brand',name:v.brand},model:v.name,vehicleModelDate:String(v.year),fuelType:v.fuel,description:v.description,image:'https://mboaauto.com'+photo(cover),url,...(v.transmission?{vehicleTransmission:v.transmission}:{}),...(km(v)?{mileageFromOdometer:{'@type':'QuantitativeValue',value:v.mileage_km,unitCode:'KMT'}}:{}),...(v.engine?{vehicleEngine:{'@type':'EngineSpecification',engineType:v.engine}}:{}),offers:{'@type':'Offer',price:v.price,priceCurrency:'XAF',...(v.condition==='used'?{itemCondition:'https://schema.org/UsedCondition'}:{}),availability:'https://schema.org/'+(v.status==='disponible'?'InStock':'OutOfStock'),url,seller:{'@type':'AutomotiveBusiness',name:'Mboa Auto',url:'https://mboaauto.com/'}}};
  let html=template.replace(/<title>.*?<\/title>/s,'<title>'+esc(title)+'</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+esc(desc)+'">').replace(/<main id="vehicleDynamic" class="vehicle-page">.*?<\/main>/s,'<main id="vehicleDynamic" class="vehicle-page">'+body+'</main>');
  html=html.replace('</head>',`<link rel="canonical" href="${url}"><meta property="og:type" content="product"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="https://mboaauto.com${photo(cover)}"><script type="application/ld+json">${json(schema)}</script></head>`);
  html=html.replace(/href="https:\/\/wa\.me\/237620483255[^"]*"/g,'href="https://wa.me/237620483255?text='+encodeURIComponent(enquiry(v))+'"');
  writeFileSync(resolve(output,'vehicules/annonce-'+v.slug+'.html'),html);
 }
 // Existing detail pages also need Product in addition to Car for Google product snippets.
 for (const entry of readdirSync(resolve(output,'vehicules'))) {
  if (!entry.endsWith('.html')) continue;
  const path=resolve(output,'vehicules',entry);
  const html=readFileSync(path,'utf8').replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(match,open,body,close)=>{
   const data=JSON.parse(body);
   const addProduct=node=>{
    if (!node || typeof node!=='object') return;
    const types=Array.isArray(node['@type'])?node['@type']:[node['@type']];
    if(types.some(type=>['Car','Vehicle'].includes(type)) && node.offers && !types.includes('Product')) node['@type']=['Product',...types];
    if(Array.isArray(node))node.forEach(addProduct);
    if(Array.isArray(node['@graph']))node['@graph'].forEach(addProduct);
   };
   addProduct(data);
   return open+json(data)+close;
  });
  writeFileSync(path,html);
 }
 for(const url of buildSearchPages(output,vehicles,href)) {
  sitemap=sitemap.replace('</urlset>','<url><loc>'+esc(url)+'</loc></url>\n</urlset>');
 }
 // Netlify Pretty URLs redirects filename.html to filename. Canonical tags,
 // Open Graph, structured-data URLs, sitemap and internal links must all agree
 // with the final 200 URL, while the generated .html files and old links remain.
 const pageNames=readdirSync(resolve(output,'vehicules'))
  .filter(name=>name.endsWith('.html') && name!=='vehicle.html')
  .map(name=>'/vehicules/'+name);
 pageNames.push('/reparations.html','/acheter-depuis-etranger.html');
 const cleanLinks=content=>{
  for (const path of pageNames) {
   const clean=path.slice(0,-5);
   content=content.replaceAll(path,clean)
    .replaceAll(encodeURIComponent(path),encodeURIComponent(clean));
  }
  return content;
 };
 for(const name of ['index.html','reparations.html','acheter-depuis-etranger.html',
   ...readdirSync(resolve(output,'vehicules')).filter(n=>n.endsWith('.html')).map(n=>'vehicules/'+n)]) {
  const file=resolve(output,name);
  if(existsSync(file))writeFileSync(file,cleanLinks(readFileSync(file,'utf8')));
 }
 // Rewrite only redirect destinations, never the old source paths.
 const redirectFile=resolve(output,'_redirects');
 const existingRedirects=readFileSync(redirectFile,'utf8');
 writeFileSync(redirectFile,existingRedirects.split('\n').map(line=>{
   const parts=line.trim().split(/\s+/);
   if(parts.length>=3 && pageNames.includes(parts[1])) {
     parts[1]=parts[1].slice(0,-5);
     return parts.join(' ');
   }
   return line;
 }).join('\n'));
 writeFileSync(resolve(output,'sitemap.xml'),cleanLinks(sitemap));
 console.log('SEO: catalogue lisible sans JavaScript et fiches véhicules avec titres, descriptions et sitemap.');
}
if(process.argv[1]===import.meta.filename)buildSeo(resolve(process.argv[2]||'public-site'));


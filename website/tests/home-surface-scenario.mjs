import {selectTheme} from './theme.mjs';
const headingPhrases = [
 ['純粋な','関数','業務','表す'], ['慣れた','JSX','業務','組み立てる'],
 ['境界','部品','まとめる'], ['保存','再送','接続する'],
 ['実行','追う'], ['使う場所','合わせて','接続する'],
 ['小さな','業務','から','始めよう'],
];
async function measureHeadingPhrases(groups) {
 await document.fonts.ready;
 return [...document.querySelectorAll('.home-section h2')].map((heading,index) => ({
  text:heading.textContent,
  phrases:groups[index].map(phrase => {
   const text=heading.firstChild,start=text.textContent.indexOf(phrase);
   if(start<0)return {phrase,lines:0};
   const range=document.createRange();range.setStart(text,start);range.setEnd(text,start+phrase.length);
   return {phrase,lines:range.getClientRects().length};
  }),
 }));
}
/** Pinned HomeContent/Tailwind values and live home-surface-comparison measurements. */
export async function homeSurfaceScenario(page,{baseURL,viewport,screenshot}) {
 const checks=[],measurements=[];
 const check=(valid,name,data)=>{if(!valid)throw Error(name+': '+JSON.stringify(data));checks.push(name);};
 // 305px also probes the content width of 320px with a 15px classic scrollbar.
 // These narrow probes do not assume Japanese CTA labels fit one line.
 for(const width of [305,320,373,374])for(const theme of ['light','dark']){
  await viewport(width,1000);await page.goto(baseURL+'/');await selectTheme(page,theme);
  await page.waitForSelector('[data-home-demo="domain"] input');
  const insets=await page.evaluate(()=>({fits:document.documentElement.scrollWidth<=innerWidth,padding:[...document.querySelectorAll('.home-demo')].map(n=>getComputedStyle(n).padding)}));
  check(insets.fits&&insets.padding.length===5&&insets.padding.every(p=>p===(width<374?'10px':'20px')),'home preview xs boundary: '+width+'/'+theme,insets);
  const headings=await page.evaluate(measureHeadingPhrases,headingPhrases);
  check(headings.length===7&&headings.every(h=>h.phrases.every(p=>p.lines===1)),'home heading phrases stay intact: '+width+'/'+theme,headings);
 }
 for(const width of [390,639,640,767,768,1023,1024,1536])for(const theme of ['light','dark']){
  await viewport(width,1000);await page.goto(baseURL+'/');await selectTheme(page,theme);
  await page.waitForSelector('[data-home-demo="domain"] input');
  const headings=await page.evaluate(measureHeadingPhrases,headingPhrases);
  check(headings.length===7&&headings.every(h=>h.phrases.every(p=>p.lines===1)),'home heading phrases stay intact: '+width+'/'+theme,headings);
  const data=await page.evaluate(async()=>{
   await document.fonts.ready;
   const measure=n=>{const s=getComputedStyle(n);return {family:s.fontFamily,surface:s.backgroundColor,scheme:s.colorScheme,shadow:s.boxShadow,radius:s.borderRadius,whiteSpace:s.whiteSpace,align:s.textAlign,font:s.fontSize,weight:s.fontWeight,line:s.lineHeight,margin:s.margin,padding:s.padding,max:s.maxWidth,color:s.color,background:s.backgroundImage,backgroundSize:s.backgroundSize,backgroundPosition:s.backgroundPosition,border:s.borderTopColor,borderWidth:s.borderTopWidth,gap:s.gap,contain:s.contain,rect:n.getBoundingClientRect().toJSON(),direction:s.flexDirection};};
   const hero=document.querySelector('.home-hero'),h=hero.querySelector('h1');
   return {reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,width:innerWidth,clientWidth:document.documentElement.clientWidth,theme:document.documentElement.dataset.theme,fits:document.documentElement.scrollWidth<=innerWidth,
    hero:measure(hero),logo:measure(hero.querySelector('.hero-symbol')),heading:measure(h),tagline:measure(hero.querySelector('.hero-tagline')),actions:measure(hero.querySelector('.hero-actions')),
    buttons:[...hero.querySelectorAll('.hero-actions a')].map(n=>({...measure(n),href:n.getAttribute('href')})),
    workbenches:[...document.querySelectorAll('.home-workbench')].map(n=>({frame:measure(n.parentElement),card:measure(n),code:measure(n.querySelector('.code')),demo:measure(n.querySelector('.home-demo')),result:measure(n.querySelector('.home-demo-card')),title:{...measure(n.querySelector('.code-title')),text:n.querySelector('.code-title').textContent},pre:measure(n.querySelector('pre'))})),
    learningActions:[...document.querySelectorAll('.home-section-action > a')].map(n=>({...measure(n),href:n.getAttribute('href'),duration:((value)=>parseFloat(value)*(value.endsWith('ms')?1:1000))(getComputedStyle(n).getPropertyValue('--cta-duration').trim()||'0s'),justify:getComputedStyle(n.parentElement).justifyContent,shadow:getComputedStyle(n).boxShadow})),
    semibold:[...document.fonts].some(f=>f.family==='Figtree'&&f.weight==='300 900'&&f.status==='loaded'),
    phraseLines:['React','業務','組み立てる'].map(phrase=>{const n=hero.querySelector('.hero-tagline').firstChild,start=n.textContent.indexOf(phrase);if(start<0)return 0;const r=document.createRange();r.setStart(n,start);r.setEnd(n,start+phrase.length);return r.getClientRects().length;}),
    sections:[...document.querySelectorAll('.home-section')].map(n=>({outer:measure(n),heading:measure(n.querySelector('h2')),paragraph:measure(n.querySelector('p'))}))};
  });
  const large=width>=1024,dark=theme==='dark';
  check(data.workbenches.every(({card})=>card.background.endsWith('/images/preview-gradient-'+theme+'.png")')&&card.backgroundSize===(large?'60% 100%':'cover')&&card.backgroundPosition===(large?'100% 50%':'50% 50%')),'home preview background follows source theme and responsive sizing: '+width+'/'+theme,data.workbenches);
  check(data.workbenches.every(({card,title,pre})=>card.radius===(large?'16px':'0px')&&title.font==='13px'&&title.family.split(',')[0].replaceAll('"','').trim()==='Figtree'&&title.line==='30px'&&title.weight==='400'&&Math.abs(title.rect.height-39)<0.03&&pre.padding.startsWith('18px'))&&data.workbenches.map(n=>n.title.text).join(',')==='react-server-domain.ts,react-server.tsx,policy.tsx,lesson.ts,inspect.ts','home labels identify the real source and retain the source responsive card corners: '+width+'/'+theme,data.workbenches);
  check(data.learningActions.length===5&&data.learningActions.every(n=>n.duration===(data.reducedMotion?0:150)&&n.font==='17px'&&n.weight==='700'&&n.line==='21.25px'&&n.padding===(width<640?'10px 16px':'10px 24px')&&n.margin==='40px 0px 0px'&&n.justify===(large?'center':'start')&&Math.abs(n.rect.height-44)<0.03&&n.shadow===(dark?'rgb(78, 87, 105)':'rgb(188, 193, 205)')+' 0px 0px 0px 1px inset'),'home learning links use the source call-to-action spacing and touch target: '+width+'/'+theme,data.learningActions);
  check(data.workbenches.every(({demo})=>demo.padding===(width<374?'10px':'20px')),'home previews use the source xs inset boundary: '+width+'/'+theme,data.workbenches);
  check(data.workbenches.every(({result,demo})=>result.surface==='rgb(255, 255, 255)'&&result.color==='rgb(64, 71, 86)'&&result.scheme==='light'&&result.radius==='16px'&&result.padding==='16px'&&result.max==='768px'&&Math.abs(result.rect.width-Math.min(768,demo.rect.width-2*parseFloat(demo.padding)))<0.03&&result.shadow.endsWith((dark?'rgba(255, 255, 255, 0.05)':'rgba(0, 0, 0, 0.1)')+' 0px 0px 0px 1px')),'home outputs sit in source-style preview panels with readable light controls: '+width+'/'+theme,data.workbenches);
  check(data.workbenches.every(({code,demo,result})=>demo.margin===(large?'-80px 0px':'0px')&&demo.borderWidth==='0px'&&code.shadow===result.shadow),'home code and output retain the source shadow and vertical frame contract: '+width+'/'+theme,data.workbenches);
  const frameWidth=Math.min(data.clientWidth,1280),frameX=(data.clientWidth-frameWidth)/2;
  const cardWidth=large?frameWidth-60:frameWidth,cardX=large?frameX+40:frameX;
  const near=(a,b)=>Math.abs(a-b)<0.03;
  check(data.workbenches.every(({frame,card,code,demo})=>near(frame.rect.width,frameWidth)&&near(card.rect.width,cardWidth)&&near(card.rect.x,cardX)&&near(code.rect.width,large?cardWidth/2:cardWidth)&&near(code.rect.x,large?cardX-20:cardX)&&near(demo.rect.width,large?cardWidth/2+20:cardWidth)), 'home workbench horizontal geometry follows the measured source frame: '+width+'/'+theme,data.workbenches);
  check(data.workbenches.length===5&&data.workbenches.every(({code,demo})=>large?Math.abs((code.rect.top+code.rect.bottom)-(demo.rect.top+demo.rect.bottom))<2&&demo.rect.left>=code.rect.right-1:Math.abs(code.rect.left-demo.rect.left)<1&&demo.rect.top>=code.rect.bottom-1),'home workbenches stack until the source 1024px breakpoint: '+width+'/'+theme,data.workbenches);
  check(data.semibold&&data.hero.margin===(large?'96px 20px 128px':'48px 20px 80px')&&data.heading.font===(large?'52px':'40px')&&data.heading.line===(large?'71.5px':'55px')&&data.heading.weight==='600'&&Math.abs(data.logo.rect.width-(large?112:96))<0.02&&Math.abs(data.logo.rect.height-data.logo.rect.width*.9)<0.02&&Math.abs(data.heading.rect.y-(large?288.796875:226.390625))<0.02,'home hero uses responsive source spacing and the actual semibold face: '+width+'/'+theme,data);
  check(data.tagline.font==='32px'&&data.tagline.line==='44px'&&data.tagline.weight==='400'&&data.tagline.padding==='4px 0px'&&data.tagline.color===(dark?'rgb(246, 247, 249)':'rgb(64, 71, 86)')&&data.phraseLines.every(n=>n===1)&&data.actions.direction===(width<640?'column':'row')&&data.buttons.length===2&&data.buttons[0].color===(dark?'rgb(35, 39, 47)':'rgb(255, 255, 255)')&&data.buttons[1].color===(dark?'rgb(246, 247, 249)':'rgb(35, 39, 47)')&&data.buttons[0].href==='/learn'&&data.buttons[1].href==='/reference'&&data.buttons.every(n=>n.font==='17px'&&n.line==='23.375px'&&n.padding===(width<640?'12px 16px':'12px 24px')),'home tagline and actions retain responsive typography and real destinations: '+width+'/'+theme,data);
  check(data.sections.every(n=>n.paragraph.whiteSpace==='normal'),'home narrative keeps native paragraph whitespace: '+width+'/'+theme,data.sections);
  check(data.sections.every((n,i)=>n.heading.align===(large||i===6?'center':'start')&&n.paragraph.align===(large||i===6?'center':'start')),'home narrative aligns to start below 1024px while the closing invitation stays centered: '+width+'/'+theme,data.sections);
  const left=dark?'conic-gradient(from 90deg at -10% 100%, rgb(43, 48, 59) 0deg, rgb(43, 48, 59) 90deg, rgb(22, 24, 29) 360deg)':'conic-gradient(from 90deg at -10% 100%, rgb(188, 193, 205) 0deg, rgb(188, 193, 205) 90deg, rgb(255, 255, 255) 360deg)';
  const right=dark?'conic-gradient(from -90deg at 110% 100%, rgb(43, 48, 59) 0deg, rgb(22, 24, 29) 90deg, rgb(22, 24, 29) 360deg)':'conic-gradient(from -90deg at 110% 100%, rgb(255, 255, 255) 0deg, rgb(235, 236, 240) 90deg, rgb(235, 236, 240) 360deg)';
  check(data.sections.length===7&&data.sections.every((n,i)=>n.outer.background===(i%2?right:left)&&n.outer.borderWidth==='1px'&&n.outer.border===`rgba(${dark?'246, 247, 249':'35, 39, 47'}, ${i%2?'0.05':'0.1'})`&&n.outer.contain==='content'),'all home sections retain the alternating source surfaces: '+width+'/'+theme,data.sections);
  check(data.fits&&data.sections.every(n=>n.outer.gap==='8px'&&n.outer.padding===(large?'112px 20px 128px':'64px 20px 80px')&&n.heading.font===(large?'52px':'40px')&&n.heading.weight==='600'&&n.heading.line===(large?'59.8px':'46px')&&n.heading.max===(large?'576px':'768px')&&n.paragraph.font===(large?'20px':'17px')&&n.paragraph.line===(large?'30px':'25.5px')&&n.paragraph.color===(dark?'rgb(235, 236, 240)':'rgb(64, 71, 86)')&&Math.abs(n.paragraph.rect.y-n.heading.rect.bottom-28)<0.03),'home narrative spacing stays responsive without horizontal overflow: '+width+'/'+theme,data.sections);
  measurements.push(data);
  if(width===390||width===1536){await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await screenshot('home-surface-'+width+'-'+theme);}
 }
 return {checks,measurements};
}

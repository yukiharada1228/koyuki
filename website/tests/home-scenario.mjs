import {visibleClick} from './visible-click.mjs';
export async function homeScenario(page, { baseURL, viewport, screenshot }) {
  const checks=[];
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  await viewport(1536,1000);await page.goto(baseURL+'/');
  await page.waitForSelector('[data-home-demo="domain"] input');
  check(await page.evaluate(()=>!document.querySelector('.page-top, .breadcrumb, [data-copy-page]')), 'home does not mount document-only heading or copy controls');
  check(await page.evaluate(()=>document.querySelectorAll('.home-section').length===7&&document.querySelectorAll('.home-workbench > .code').length===5),'home pairs its narrative with five executable source examples');
  const input='[data-home-demo="domain"] input',submit='[data-home-demo="domain"] button';
  await page.fill(input,'1200');await page.click(submit);
  check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[aria-label="業務関数の結果"]').textContent);return value.ok&&value.value.kind==='submitted'&&value.value.amount===1200&&value.value.actor==='employee-1'&&document.querySelectorAll('.home-trace li').length===2;}),'home runs the real domain function and shows both successful trace steps');
  for(const amount of ['-1','1.5']){
    await page.fill(input,amount);await page.click(submit);
    check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[aria-label="業務関数の結果"]').textContent);return !value.ok&&value.error==='InvalidAmount'&&document.querySelectorAll('.home-trace li').length===1&&document.querySelector('.home-trace li').textContent.includes('validate-amount error');}),'home invalid amount stops before transition: '+amount);
  }
  await page.fill(input,'3000');await page.click(submit);await page.click('.theme');
  check(await page.evaluate(()=>JSON.parse(document.querySelector('[aria-label="業務関数の結果"]').textContent).value.amount===3000),'home result survives a theme change');
  await visibleClick(page,'[data-home-demo="react"] button');
  await page.waitForSelector('[data-home-demo="react"] pre');
  check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[data-home-demo="react"] pre').textContent);return value.ok&&value.value.actor==='employee-1'&&value.value.amount===1200;}),'home constructs a real non-DOM React root and executes its typed operation in the browser');
  await visibleClick(page,'[data-home-demo="react"] button');
  await page.waitForFunction(()=>!document.querySelector('[data-home-demo="react"] button').disabled);
  check(await page.evaluate(()=>!!document.querySelector('[data-home-demo="react"] pre')),'home React example can run again after its root is released');
  await visibleClick(page,'[data-home-demo="policy"] input');
  await page.fill('[data-home-demo="policy"] input','2000');
  await page.click('[data-home-demo="policy"] button');await page.waitForSelector('[data-home-demo="policy"] pre');
  check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[data-home-demo="policy"] pre').textContent);return value.approvalLimit===2000&&value.outcome==='ApprovalLimit'&&value.saves===0&&value.notifications===0;}),'home policy props reject approval without saving or notifying');
  for(const invalid of ['', '0', '1.5', '9007199254740992']) {
    await page.fill('[data-home-demo="policy"] input',invalid);
    await page.click('[data-home-demo="policy"] button');
    check(await page.evaluate(()=>{const input=document.querySelector('[data-home-demo="policy"] input');const value=JSON.parse(document.querySelector('[data-home-demo="policy"] pre').textContent);return !input.validity.valid&&!!input.validationMessage&&document.activeElement===input&&value.approvalLimit===2000&&value.outcome==='ApprovalLimit';}),'home invalid policy input is stopped by native form validation: '+JSON.stringify(invalid));
  }
  await page.fill('[data-home-demo="policy"] input','5000');await page.press('[data-home-demo="policy"] input','Enter');
  await page.waitForFunction(()=>!document.querySelector('[data-home-demo="policy"] button').disabled);
  check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[data-home-demo="policy"] pre').textContent);return value.approvalLimit===5000&&value.outcome==='approved'&&value.saves===1&&value.notifications===1;}),'home policy props approve with one save and notification');
  await page.click('[data-home-demo="replay"] button');await page.waitForSelector('[data-home-demo="replay"] pre');
  check(await page.evaluate(()=>{const value=JSON.parse(document.querySelector('[data-home-demo="replay"] pre').textContent);return value.saves===4&&value.notifications===4&&value.approved==='approved'&&value.withdrawn==='withdrawn';}),'home memory lesson runs approval, withdrawal and original-response replay without an extra save');
  await visibleClick(page,'[data-home-demo="inspection"] button:nth-of-type(1)');
  check(await page.evaluate(()=>{const host=document.querySelector('[data-home-demo="inspection"]'),value=JSON.parse(host.querySelector('[aria-label="承認の観測結果"]').textContent);return value.outcome==='approved'&&value.captures===2&&[...host.querySelectorAll('.home-trace li span')].map(n=>n.textContent).join(',')==='authorize-approval,approve'&&[...host.querySelectorAll('.home-trace strong')].every(n=>n.textContent==='ok');}),'home inspection runs both approval rules for the manager');
  await page.click('[data-home-demo="inspection"] button:nth-of-type(2)');
  check(await page.evaluate(()=>{const host=document.querySelector('[data-home-demo="inspection"]'),value=JSON.parse(host.querySelector('[aria-label="承認の観測結果"]').textContent);return value.outcome==='Forbidden'&&value.captures===1&&host.querySelectorAll('.home-trace li').length===1&&host.querySelector('.home-trace').textContent.includes('authorize-approval')&&host.querySelector('.home-trace strong').textContent==='error';}),'home inspection stops before transition for the owner');
  await page.focus('[data-home-demo="inspection"] summary');await page.press('[data-home-demo="inspection"] summary','Enter');
  check(await page.evaluate(()=>{const values=JSON.parse(document.querySelector('[aria-label="承認の選択値capture"]').textContent);return values.length===1&&values[0].result==='rejected'&&!JSON.stringify(values).includes('Customer visit');}),'home capture reveals selected values without the full expense input');
  for(const width of [1536,390]){
    await viewport(width,1000);
    if(width===390)check(await page.evaluate(()=>{
      const heading=document.querySelector('.home-start h2'),text=heading.firstChild;
      return ['から','始めよう'].every(phrase=>{
        const start=text.textContent.indexOf(phrase);
        if(start<0)return false;
        const range=document.createRange();range.setStart(text,start);range.setEnd(text,start+phrase.length);
        return range.getClientRects().length===1;
      });
    }),'home Japanese call to action keeps words on one line at 390px');
    await page.evaluate(()=>document.querySelector('[data-home-demo="domain"]').scrollIntoView({block:'center',behavior:'instant'}));
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'home interactive examples fit '+width+'px');
    check(await page.evaluate(()=>[...document.querySelectorAll('.home-workbench-frame')].every(frame=>{
      const before=frame.previousElementSibling.getBoundingClientRect(),after=frame.nextElementSibling.getBoundingClientRect();
      const code=frame.querySelector('.code').getBoundingClientRect(),result=frame.querySelector('.home-demo-card').getBoundingClientRect();
      return before.bottom<=Math.min(code.top,result.top)+0.03&&after.top>=Math.max(code.bottom,result.bottom)-0.03;
    })),'expanded home results keep both surrounding explanations unobscured: '+width);
    await screenshot('home-domain-result-'+width);
  }
  await page.click('.home-hero a[href="/learn"]');await page.waitForSelector('main h1');
  await page.goto(baseURL+'/');await page.waitForSelector('[data-home-demo="domain"] input');
  check(await page.evaluate(()=>!document.querySelector('[data-home-demo="domain"] pre')),'leaving home unmounts its demonstration state');
  return checks;
}

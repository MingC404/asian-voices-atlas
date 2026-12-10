import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import translations from '../../src/i18n/record-translations.js';
const read=p=>JSON.parse(readFileSync(new URL('../../'+p,import.meta.url),'utf8'));
const baseline=read('data/staging/phase5_public_snapshot.json');
const updates=read('data/curated/phase6_memory_updates.json');
const incidents=baseline.incidents.map(r=>({...r,...updates.find(u=>u.payload.id===r.id)?.payload}));
const events=[...baseline.events,...read('data/curated/phase6_actions_publish.json')];
const chin=incidents.find(r=>r.title.includes('Vincent Chin'));
const action=events.find(r=>r.official_url==='https://luma.com/vosfhzft');
async function open(page){
 await page.route('https://ava-test.invalid/rest/v1/**',route=>route.fulfill({json:new URL(route.request().url()).pathname.endsWith('/events')?events:incidents}));
 await page.goto('http://127.0.0.1:5205/asian-voices-atlas/');
 await expect(page.locator('#counter-memory')).toHaveText('16');
 await expect(page.locator('#counter-action')).toHaveText(String(events.length));
 await page.locator('#record-list').evaluate(e=>e.open=true);
}
test('centered bilingual desktop details for Chin, recent Action and list-only activities',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await open(page);
 expect((await page.locator('#sidebar').boundingBox()).width).toBe(388);
 for(const language of ['en','zh']){
  if(language==='zh')await page.locator('#language').click();
  for(const record of [chin,action]){
   await page.locator(`[data-id="${record.id}"]`).click();
   const details=page.locator('#details');await expect(details).toBeVisible();
   expect(await details.evaluate(e=>e.matches(':modal'))).toBe(true);
   const b=await details.boundingBox();expect(b.width).toBe(760);
   expect(Math.abs(b.x+b.width/2-720)).toBeLessThan(2);
   expect(Math.abs(b.y+b.height/2-450)).toBeLessThan(2);
   expect(b.height).toBeLessThanOrEqual(792);
   const zhTitle=record.title_zh||translations[record.id]?.title?.find(pair=>pair.source===record.title)?.target||record.title;
   await expect(details.locator('h2')).toHaveText(language==='zh'?zhTitle:record.title);
   await expect(details.locator('.detail-summary')).toBeVisible();
   await expect(details.locator('.detail-sources a').first()).toBeVisible();
   await expect(details.getByRole('button',{name:/Copy Link|复制链接/})).toHaveCount(0);
   await expect(page.locator('.ava-hover')).toHaveCount(0);
   expect(await details.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1);
   await page.screenshot({path:`test-results/phase6-final-${record===chin?'chin':'action'}-${language}.png`});
   await page.keyboard.press('Escape');await expect(details).toBeHidden();
   await expect(page).not.toHaveURL(/incident=|event=/);
  }
 }
 const online=events.find(r=>r.format==='Online');
 await page.locator(`[data-id="${online.id}"]`).click();
 await expect(page.locator('#details .detail-place')).toContainText('线上');
 await page.locator('#details .close-details').click();
 await page.setViewportSize({width:1024,height:768});
 expect((await page.locator('#sidebar').boundingBox()).width).toBeLessThan(388);
});
test('mobile bottom sheet keeps bilingual content, sources and more reading height',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);
 for(const record of [chin,action]){
  await page.locator('#mobile-toggle').click();
  if(record===action)await page.locator('#language').click();
  await page.locator(`[data-id="${record.id}"]`).click();
  await expect(page.locator('#sidebar')).toBeHidden();
  const details=page.locator('#details'),b=await details.boundingBox();
  expect(b.width).toBe(390);expect(Math.abs(b.y+b.height-844)).toBeLessThan(2);
  expect(b.height).toBeLessThanOrEqual(844*.84+1);
  expect(await details.evaluate(e=>parseFloat(getComputedStyle(e).maxHeight))).toBeGreaterThan(844*.8);
  await expect(details.getByRole('button',{name:/Copy Link|复制链接/})).toHaveCount(0);
  await expect(details.locator('.detail-sources a').first()).toHaveAttribute('target','_blank');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/phase6-final-mobile-${record===chin?'chin':'action'}.png`});
  await details.locator('.close-details').click();
 }
});

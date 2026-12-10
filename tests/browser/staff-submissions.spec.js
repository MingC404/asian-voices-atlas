import {test,expect} from '@playwright/test';
const uid='11111111-1111-4111-8111-111111111111', actor='33333333-3333-4333-8333-333333333333';
const event='44444444-4444-4444-8444-444444444444';
const id=n=>'22222222-2222-4222-8222-'+String(n).padStart(12,'0');
const row=(n,status)=>({submission_id:id(n),title:`Submission ${n}`,description:'Browser fixture only',organizer:'TEST',organizer_contact:'private-fixture@example.org',official_url:'https://example.org/fixture',moderation_status:status,submitted_at:'2026-12-09T10:00:00Z',updated_at:'2026-12-09T10:00:00Z',start_datetime:'2027-02-15T23:00:00Z',end_datetime:'2027-02-16T00:00:00Z',timezone:'America/New_York',action_type:'Community Forum',format:'Online',...(['approved','rejected'].includes(status)?{reviewed_at:'2026-12-10T10:00:00Z'}:{}),...(status==='approved'?{published_event_id:event}:{})});
async function setup(page,rows,{audit=true}={}){
 const logs=rows.filter(r=>r.moderation_status==='approved').map(r=>({target_id:r.submission_id,action:'approve',actor_id:actor,after_record:{reviewed_at:r.reviewed_at}}));
 const reads=[],reviews=[];
 await page.route('https://ava-test.invalid/auth/v1/token**',route=>route.fulfill({json:{access_token:'TEST_ACCESS_TOKEN',token_type:'bearer',expires_in:3600,refresh_token:'TEST_REFRESH_TOKEN',user:{id:uid,email:'moderator@example.org',aud:'authenticated',role:'authenticated'}}}));
 await page.route('https://ava-test.invalid/rest/v1/rpc/**',route=>{
  const name=new URL(route.request().url()).pathname.split('/').pop(),body=route.request().postDataJSON();
  if(name==='admin_identity')return route.fulfill({json:{user_id:uid,role:'moderator'}});
  if(name==='admin_list'){
   reads.push(body);
   if(body.p_kind==='audit'&&!audit)return route.fulfill({status:503,json:{message:'Audit unavailable'}});
   return route.fulfill({json:body.p_kind==='submissions'?rows.slice(body.p_offset,body.p_offset+100):body.p_kind==='audit'?logs:[]});
  }
  if(name==='admin_review'){
   const r=rows.find(x=>x.submission_id===body.p_id);expect(body.p_expected).toBe(r.updated_at);
   reviews.push(body);r.moderation_status=body.p_decision==='hold'?'held':body.p_decision==='reject'?'rejected':'approved';
   r.updated_at=`2026-12-10T11:00:0${reviews.length}Z`;r.reviewed_at=r.updated_at;
   logs.unshift({target_id:r.submission_id,action:body.p_decision,actor_id:actor,after_record:{reviewed_at:r.reviewed_at}});
   return route.fulfill({json:body.p_decision==='approve'?event:null});
  }
  return route.fulfill({status:403,json:{message:'Unexpected operation'}});
 });
 await page.goto('http://127.0.0.1:5205/asian-voices-atlas/admin.html');
 await page.locator('[name=email]').fill('moderator@example.org');await page.locator('[name=password]').fill('TEST only');await page.locator('#login button').click();
 await expect(page.locator('#workspace')).toBeVisible();
 return {reads,reviews};
}
test('default review queue counts across RPC pages; hold/reject refresh counts without publishing',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const rows=[...Array.from({length:100},(_,i)=>row(i,'rejected')),row(100,'pending'),row(101,'held'),row(102,'approved'),row(103,'approved'),row(104,'pending')];
 const {reads,reviews}=await setup(page,rows);
 await expect(page.locator('[data-submission-view=pending]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-submission-view=pending] strong')).toHaveText('2');await expect(page.locator('[data-submission-view=held] strong')).toHaveText('1');
 await expect(page.locator('#admin-list article')).toHaveCount(2);expect(reads.some(r=>r.p_kind==='submissions'&&r.p_offset===100)).toBe(true);
 await expect(page.locator('#admin-list')).not.toContainText('private-fixture@example.org');
  await expect(page.locator('#admin-list .submission-duplicate').first()).toContainText('Compare sources');
 await expect(page.getByRole('button',{name:/Approve selected|^Approve$|^Reject$|^Hold$/})).toHaveCount(0);
 await expect(page.locator('#admin-list .submission-event-time').first()).toContainText('2027');
 await expect(page.locator('#admin-list .submission-submitted-time').first()).toContainText('2026');
 await page.locator(`[data-submission-id="${id(100)}"] button`).click();await page.locator('#review-notes').fill('Hold fixture');await page.locator('#editor [data-decision=hold]').click();
 await expect(page.locator('[data-submission-view=pending] strong')).toHaveText('1');await expect(page.locator('[data-submission-view=held] strong')).toHaveText('2');
 await page.locator('[data-submission-view=held]').click();await page.locator(`[data-submission-id="${id(100)}"] button`).click();
 await page.locator('#review-notes').fill('Reject fixture');await page.locator('#editor [data-decision=reject]').click();
 await expect(page.locator('[data-submission-view=held] strong')).toHaveText('1');await expect(page.locator('[data-submission-view=reviewed] strong')).toHaveText('103');
 await page.locator('[data-submission-view=reviewed]').click();await page.locator('#admin-filter').selectOption('rejected');
 await page.locator('#admin-search').fill(id(100));await expect(page.locator('#admin-list article')).toHaveCount(1);
 await expect(page.locator('#admin-list .status-rejected')).toHaveText('Rejected');await expect(page.locator('.submission-reviewer')).toContainText('33333333');
 expect(reviews.map(r=>r.p_decision)).toEqual(['hold','reject']);expect(errors).toEqual([]);
});
test('reviewed result filters, shared Action links, optional audit and bilingual mobile presentation',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const rows=[row(1,'pending'),row(2,'held'),row(3,'approved'),row(4,'approved'),row(5,'rejected')];
 await setup(page,rows,{audit:false});
 await page.locator('[data-submission-view=reviewed]').click();await page.locator('#admin-filter').selectOption('approved');
 await expect(page.locator('#admin-list article')).toHaveCount(2);await expect(page.locator('.submission-link a')).toHaveCount(2);
 await expect(page.locator('.submission-link a').first()).toHaveAttribute('href',new RegExp('event='+event));
 await expect(page.locator('.submission-link').first()).toContainText('2 approved submissions');await expect(page.locator('.submission-reviewer')).toHaveCount(0);
 await page.locator('#admin-list article button').first().click();await expect(page.locator('#editor [data-decision]')).toHaveCount(0);await expect(page.locator('#editor [data-field]')).toHaveCount(0);
 await page.locator('#admin-language').click();await expect(page.locator('#admin-filter')).toHaveValue('approved');
 await expect(page.locator('.status-approved').first()).toHaveText('已通过');await expect(page.locator('.submission-link').first()).toContainText('2 条已通过提交关联同一条 Action');
 await page.locator('[data-submission-view=held]').click();await expect(page.locator('.status-held')).toHaveText('暂缓');
 await expect(page.locator('#admin-list')).toContainText('查看并审核');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/staff-submissions-mobile-zh.png'});
});

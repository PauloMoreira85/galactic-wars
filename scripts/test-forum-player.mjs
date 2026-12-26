// Conta comum da instalação descartável descrita em forum/README.md.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';

const env = process.env;
const origin = 'http://127.0.0.1:18937';
assert.equal(env.GW_FORUM_FIXTURE, '1');
assert.ok(env.GW_FORUM_TEST_PASSWORD);
const browser = await chromium.launch({ channel: env.GW_CHROME || undefined });
const errors = [];
let page;
async function open(js = true, user = 'Piloto') {
  const p = await browser.newPage({baseURL:origin, javaScriptEnabled:js, serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await p.goto('/ucp.php?mode=login');
  await p.fill('#username',user);
  await p.fill('#password',env.GW_FORUM_TEST_PASSWORD);
  await p.waitForTimeout(1200);
  await p.click('input[name=login]');
  return p;
}
const find = selector => page.locator(selector).first();
async function visible(selector, expected = true) {
  await page.waitForLoadState('load');
  await find(selector).waitFor({state: expected?'visible':'attached'});
  assert.equal(await find(selector).isVisible(),expected,selector);
}
async function sizes(label) {
  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:900});
    await page.waitForTimeout(100);
    const actual = await page.evaluate(()=>document.documentElement.scrollWidth);
    assert.ok(actual<=width,label+' '+width+' ocupa '+actual);
    assert.ok(await find('#page-header #search-box').isVisible() ||
      await find('.gw-links a[href*="search.php"]:not([href*="search_id"])').isVisible(),label+' sem pesquisa em '+width);
    if(env.GW_CAPTURE && width!==320) await page.screenshot({path:join(env.GW_CAPTURE,label+'-'+width+'.png')});
  }
}
try {
  page = await open();
  await page.goto('/');
  await visible('.gw-secondary summary');
  await visible('.stat-block.statistics',false);
  await page.click('.gw-secondary summary');
  await visible('.stat-block.statistics');
  await page.click('#username_logged_in .dropdown-trigger');
  await page.getByText('Minha conta',{exact:true}).click();
  await visible('#gw-account');
  await visible('#tabs',false);
  await visible('#cp-menu',false);
  await sizes('painel');
  await page.click('#gw-account button');
  await visible('#tabs');
  await visible('#cp-menu');
  await visible('#navigation a[href*="mode=drafts"]');
  await sizes('completo');
  await page.click('#gw-account button');
  for (const [mode,control] of [['profile_info','#bday_day'],['avatar','#avatar_upload_file'],
    ['reg_details','#cur_password'],['notification_options','#ucp table'],['personal','#user_style']]) {
    await page.click('#gw-account a[data-mode="'+mode+'"]');
    await visible(control);
    await visible('#gw-account [aria-current="page"][data-mode="'+mode+'"]');
    await sizes(mode);
    if (mode==='profile_info') {
      await visible('[name=pf_phpbb_facebook]', false);
      await page.click('#ucp .gw-secondary summary');
      await visible('[name=pf_phpbb_facebook]');
    }
  }
  await visible('#dateoptions', false);
  await visible('#timezone');
  await visible('#viewemail0');
  await page.click('#ucp .gw-secondary summary');
  await visible('#dateoptions');
  const original = await find('#user_style option:checked').innerText();
  console.log('Painel, atalhos e opções expandidas OK');
  for (const theme of ['Galactic','prosilver']) {
    await page.goto('/ucp.php?i=ucp_prefs&mode=personal');
    await find('#user_style').selectOption({label:theme});
    await page.waitForTimeout(1200);
    await page.click('#ucp [name=submit]');
    await page.goto('/ucp.php');
    assert.equal(await page.locator('link[href*="/'+theme.toLowerCase()+'/theme/stylesheet.css"]').count(),1);
    await sizes('conta-'+theme);
    await page.goto('/viewtopic.php?t=1');
    await visible('#p1 .post-buttons a[href*="mode=quote"]');
    await sizes('leitura-'+theme);
    await page.goto('/posting.php?mode=reply&t=1');
    await visible('#subject',false);
    await visible('#message');
    await visible('input[name="post"]');
    await visible('#topicreview',false);
    await sizes('responder-'+theme);
    const subject = await page.inputValue('#subject');
    await page.fill('#message','Teste de prévia sem envio.');
    await page.click('.gw-compose-toggle');
    await visible('#subject');
    await visible('input[name=save]');
    await visible('#disable_bbcode');
    await page.click('#attach-panel-tab a');
    await visible('#attach-panel');
    await sizes('anexos-'+theme);
    await page.click('.gw-compose-toggle');
    assert.equal(await page.inputValue('#subject'),subject);
    assert.equal(await page.inputValue('#message'),'Teste de prévia sem envio.');
    await page.click('input[name=preview]');
    await visible('#preview');
    assert.ok((await page.innerText('#preview')).includes('Teste de prévia sem envio.'));
    await page.goto('/posting.php?mode=post&f=2');
    await visible('#subject');
    await visible('#message');
    await visible('#options-panel',false);
    await sizes('escrever-'+theme);
    // Somente um tópico novo da conta de teste tem exclusão garantida.
    const title = 'Teste de publicação '+Date.now();
    await page.fill('#subject',title);
    await page.fill('#message','Mensagem de teste do laboratório local.');
    await page.waitForTimeout(1300);
    await page.click('input[name=post]');
    await page.waitForURL('**/viewtopic.php*',{timeout:10000});
    assert.ok((await page.innerText('.topic-title')).includes(title));
    await visible('.post-buttons a[href*="delete"]',false);
    await page.click('.post-buttons button');
    await visible('.post-buttons a[href*="delete"]');
    await visible('.post-buttons a[href*="/report"]');
    console.log(theme,'leitura, resposta, prévia, anexos e criação de tópico OK');
  }
  await page.goto('/posting.php?mode=quote&p=1');
  await visible('#subject',false);
  assert.match(await page.inputValue('#message'), /\[quote/i);
  await page.goto('/posting.php?mode=post&f=2');
  await page.fill('#message','Um tópico sem título precisa de correção.');
  await page.waitForTimeout(1200);
  await page.click('input[name=post]');
  await visible('#postform .error');
  await visible('#subject');
  await visible('#options-panel');
  assert.ok((await page.inputValue('#message')).includes('sem título'));
  console.log('Citação e correção de título sem perder o texto OK');
  if (original!=='prosilver') {
    await page.goto('/ucp.php?i=ucp_prefs&mode=personal');
    await find('#user_style').selectOption({label:original});
    await page.waitForTimeout(1200);
    await page.click('#ucp [name=submit]');
  }
  await page.goto('/ucp.php?i=ucp_pm&mode=view&folder=inbox');
  await visible('#cp-menu');
  await page.close();
  page = await open(false);
  await page.goto('/ucp.php');
  await visible('#cp-menu');
  await visible('#tabs');
  await visible('#gw-account',false);
  await page.goto('/posting.php?mode=reply&t=1');
  await visible('#subject');
  await visible('input[name=post]');
  console.log('Mensagens privadas e navegação nativa sem JavaScript OK');
  if (env.GW_FORUM_TEST_MODERATOR) {
    await page.close();
    page = await open(true, env.GW_FORUM_TEST_MODERATOR);
    await page.goto('/viewtopic.php?t=1');
    await visible('#quickmod');
    assert.equal(await page.locator('#nav-main a[href*="adm/"]').count(),0);
    await page.goto('/ucp.php');
    await visible('#cp-menu');
    await visible('#tabs');
    assert.equal(await page.locator('#gw-account, script[src*="/player.js"]').count(),0);
    console.log('Moderação e painel completo sem privilégio administrativo OK');
  }
  assert.deepEqual(errors,[]);
} catch (e) {
  if(page && !page.isClosed()) console.error(await page.title(),(await page.innerText('body')).slice(0,320));
  throw e;
} finally { await browser.close(); }

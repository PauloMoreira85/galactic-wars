// Integração com phpBB descartável, isolado do jogo. Veja forum/README.md.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const env = process.env;
const base = new URL(env.GW_FORUM_TEST_URL || 'http://127.0.0.1:18937/');
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.protocol, 'http:');
assert.ok(env.GW_FORUM_TEST_USER && env.GW_FORUM_TEST_PASSWORD, 'Informe uma conta descartável de teste.');
assert.equal(env.GW_FORUM_FIXTURE, '1', 'Use apenas com o phpBB descartável. O teste substitui o avatar da conta de teste.');
const browser = await chromium.launch({ channel: env.GW_CHROME || undefined });
const errors = [];
try {
  const context = await browser.newContext({ baseURL: base.href, serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === base.origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', r => {
    if (r.status() >= 400) errors.push([r.status(), new URL(r.url()).pathname]);
  });
  const el = sel => page.locator(sel).first();
  const visible = async sel => assert.ok(await el(sel).isVisible(), sel);
  const sizes = [1366, 1024, 768, 390, 320];
  async function checkWidths(name, widths = sizes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const actual = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(actual <= width, name + ' ocupa ' + actual + ' px na tela de ' + width + ' px');
      if (env.GW_CAPTURE && [1366, 390].includes(width)) {
        await mkdir(env.GW_CAPTURE, { recursive: true });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: join(env.GW_CAPTURE, name + '-' + width + '.png') });
      }
    }
    await page.setViewportSize({ width: 1366, height: 900 });
  }
  async function go(path) {
    const response = await page.goto(path);
    assert.equal(response.status(), 200, path);
    await visible('.gw-back');
  }
  const theme = async style => assert.equal(
    await page.locator('link[href*="/' + style + '/theme/stylesheet.css"]').count(), 1, style
  );
  async function editor() {
    await visible('#format-buttons > .bbcode-b');
    await visible('#format-buttons > .bbcode-i');
    await visible('#format-buttons > .bbcode-quote');
    assert.ok(await el('#gw-format').isHidden());
    await el('#message').fill('Olá');
    await el('#message').selectText();
    await el('.bbcode-b').click();
    assert.equal(await el('#message').inputValue(), '[b]Olá[/b]');
    await el('.gw-toggle').click();
    await visible('#gw-format .bbcode-u');
    assert.equal(await el('.gw-toggle').getAttribute('aria-expanded'), 'true');
    await el('#postingbox .gw-fold summary').click();
    await visible('#smiley-box');
    await el('#options-panel .gw-fold summary').click();
    await visible('#options-panel .inner');
    await checkWidths('opcoes', [320]);
    await el('.gw-toggle').click();
    await el('#postingbox .gw-fold summary').click();
    await el('#options-panel .gw-fold summary').click();
    await visible('input[name=post]');
  }

  await go('index.php');
  await theme('galactic');
  await visible('.gw-links a[href*="active_topics"]');
  await visible('.gw-links a[href*="search.php"]:not([href*="search_id"])');
  assert.equal(await page.locator('.gw-links a[href*="unreadposts"]').count(), 0);
  assert.equal(await page.locator('#nav-main a[href*="adm/"]').count(), 0);
  assert.equal(await el('.gw-back').getAttribute('href'), 'https://galacticwar.com.br/jogar');
  await el('#quick-links > a').click();
  await visible('#quick-links a[rel=help]');
  await el('#quick-links > a').click();
  await checkWidths('inicio');
  console.log('Visitante, navegação e pesquisa OK');

  await go('ucp.php?mode=login');
  await el('#username').fill(env.GW_FORUM_TEST_USER);
  await el('#password').fill(env.GW_FORUM_TEST_PASSWORD);
  // O phpBB rejeita o token de formulário no mesmo segundo de sua emissão.
  await page.waitForTimeout(1300);
  await el('input[name=login]').click();
  await go('index.php');
  await theme('prosilver');
  assert.equal(await page.locator('script[src*="/player.js"]').count(), 0);
  await visible('.gw-links a[href*="unreadposts"]');
  await visible('#nav-main a[href*="adm/"]');
  await el('#username_logged_in .dropdown-trigger').click();
  await visible('#username_logged_in a[href*="mode=avatar"]');
  await el('#username_logged_in a[href*="#user_style"]').click();
  await visible('#user_style');
  await visible('#cp-menu');
  await visible('#tabs');
  assert.equal(await page.locator('#gw-account').count(), 0);
  assert.equal(await el('#user_style option:checked').innerText(), 'prosilver');
  const style = await page.locator('#user_style option').filter({ hasText: /^Galactic$/ }).getAttribute('value');
  assert.match(style, /^\d+$/);
  console.log('Tema salvo, alternativa Galactic e controles de administração OK');

  await go('ucp.php?i=ucp_profile&mode=avatar');
  assert.equal(await el('[name=MAX_FILE_SIZE]').inputValue(), '524288');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 512, 384);
    gradient.addColorStop(0, '#185c72');
    gradient.addColorStop(1, '#0b2336');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 384);
    ctx.fillStyle = '#71ede2';
    ctx.font = '160px Arial';
    ctx.fillText('GW', 116, 241);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await el('#avatar_upload_file').setInputFiles({
    name: 'teste.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')
  });
  await page.waitForTimeout(1300);
  await el('#ucp [name=submit]').click();
  assert.equal(await page.locator('#ucp .error').count(), 0);
  // O administrador pode pré-visualizar outro estilo sem salvar uma preferência.
  for (const [name, extra] of [['claro', ''], ['galactic', '&style=' + style]]) {
    await go('viewforum.php?f=2' + extra);
    await visible('.action-bar a[href*="mode=post"]');
    await checkWidths('forum-' + name);
    await go('viewtopic.php?t=1' + extra);
    await theme(extra ? 'galactic' : 'prosilver');
    await visible('.action-bar a[href*="mode=reply"]');
    const avatar = el('.postprofile img.avatar');
    await avatar.evaluate(img => img.decode());
    assert.equal(await avatar.evaluate(img => img.naturalWidth), 512);
    for (const [width, max] of [[1366, 150], [390, 48]]) {
      await page.setViewportSize({ width, height: 844 });
      const box = await avatar.boundingBox();
      assert.ok(box && Math.abs(box.width - max) <= 1 && Math.abs(box.height - max * 0.75) <= 1, 'Proporção do avatar em ' + width);
    }
    if (extra) assert.equal(await el('.post').evaluate(post => getComputedStyle(post).backgroundImage), 'none');
    await checkWidths('topico-' + name);
    await go('posting.php?mode=reply&t=1' + extra);
    await editor();
    await checkWidths('editor-' + name);
    console.log(name + ' · tópicos, avatar proporcional, edição e opções avançadas OK');
  }
  await go('ucp.php?i=ucp_profile&mode=avatar&style=' + style);
  await checkWidths('avatar');
  await go('ucp.php?i=ucp_prefs&mode=personal');
  await theme('prosilver');
  await checkWidths('perfil');
  for (const [label, path] of [['Galactic', 'galactic'], ['prosilver', 'prosilver']]) {
    await el('#user_style').selectOption({ label });
    // O instalador via CLI pode deixar em branco o fuso obrigatório do fundador.
    if (!await el('#timezone').inputValue()) {
      await el('#tz_date').selectOption({ value: '' });
      await el('#timezone').selectOption('America/Sao_Paulo');
    }
    await page.waitForTimeout(1300);
    await el('#ucp [name=submit]').click();
    assert.deepEqual(await page.locator('#ucp .error').allTextContents(), []);
    await go('ucp.php?i=ucp_prefs&mode=personal');
    await theme(path);
    assert.equal(await el('#user_style option:checked').innerText(), label);
  }
  console.log('Troca de tema pelo perfil, gravação e retorno ao claro OK');
  assert.deepEqual(errors, []);
  console.log('Sem erros de JavaScript, de recursos HTTP ou de largura.');
} finally {
  await browser.close();
}

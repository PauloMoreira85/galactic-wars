// Teste offline, com o CSS original do phpBB. Não é necessário configurar um banco.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = process.env.GW_PHPBB_ROOT;
assert.ok(root, 'Informe a pasta phpBB3 em GW_PHPBB_ROOT.');
const dir = resolve(root, 'styles/prosilver/theme');
const main = await readFile(resolve(dir, 'stylesheet.css'), 'utf8');
const imports = [...main.matchAll(/@import url\("([\w-]+\.css)(?:\?[^"]*)?"\);/g)];
const base = (await Promise.all(imports.map(([, file]) => readFile(resolve(dir, file), 'utf8')))).join('\n');
assert.ok(base.includes('.post:target .content') && base.includes('a.first-unread'), 'Verifique o tema prosilver.');
const dark = await readFile(new URL('../forum/styles/galactic/theme/stylesheet.css', import.meta.url), 'utf8');
const extra = await readFile(new URL('../forum/ext/galactic/universo/styles/all/theme/forum.css', import.meta.url), 'utf8');
const browser = await chromium.launch({channel:process.env.GW_CHROME || undefined});
try {
  const page = await browser.newPage();
  await page.route('**/*', r => r.abort());
  await page.setContent('<!doctype html><html><body id="phpbb" class="section-viewtopic">' +
    '<div id="p1" class="post has-profile bg1"><div class="postbody">' +
    '<h3><a href="#p1">Assunto</a></h3><div class="content">Texto do tópico</div></div></div></body></html>');
  await page.addStyleTag({content:base});
  await page.addStyleTag({content:dark.replace(/^@import[^;]*;/, '')});
  await page.addStyleTag({content:extra});
  for (const width of [1366,390,320]) {
    await page.setViewportSize({width,height:800});
    for (const style of ['bg1','bg2 unreadpost']) {
      const cases = await page.evaluate(style => {
        const post = document.querySelector('#p1');
        const heading = post.querySelector('h3 a');
        const text = post.querySelector('.content');
        post.className = 'post has-profile ' + style;
        function colors(linked, unread) {
          location.hash = linked ? 'p1' : '';
          heading.classList.toggle('first-unread',unread);
          return [getComputedStyle(heading).color,getComputedStyle(text).color];
        }
        return [colors(false,false),colors(true,false),colors(false,true),colors(true,true)];
      },style);
      assert.deepEqual(cases[0], ['rgb(238, 245, 253)','rgb(238, 245, 253)']);
      for (const colors of cases.slice(1)) assert.deepEqual(colors,cases[0],style+' em '+width+' px');
    }
    console.log(width+' px · tópico, link direto, primeira não lida e combinação OK');
  }
} finally { await browser.close(); }

// 用 node --test tests/layout.test.cjs 运行。只加载本地脚本，不访问 B 站。
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');

let browser;
before(async () => {
  const channel = process.env.BROWSER_CHANNEL;
  if (channel !== undefined) {
    browser = await chromium.launch(channel ? { channel } : {});
    return;
  }
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch {
    browser = await chromium.launch();
  }
});
after(async () => browser?.close());

const pod = `
  <div class="video-pod">
    <div class="video-pod__header"><div class="header-top"><a href="/collection?sid=1">合集</a></div></div>
    <div class="video-pod__body">
      <div style="height:1200px"></div>
      <div class="video-pod__item"><div class="single-p"><div class="active">当前集</div></div></div>
    </div>
  </div>`;
const queue = `
  <div class="action-list-container">
    <div class="action-list-header">播放列表</div>
    <div class="action-list-body"><div class="action-list">
      <div class="action-list-item-wrap"><div class="multip-list-item-inner">
        <div class="main">当前视频</div>
        <div class="multip-list">
          <div class="multip-list-item multip-list-item-active">第一集</div>
          <div class="multip-list-item">第二集</div>
        </div>
      </div></div>
      <div class="action-list-item-wrap"><div class="main"><span class="title">下一个视频</span></div></div>
    </div></div>
  </div>`;

async function fixture(t, sidebar = pod, path = sidebar === queue ? 'list/1?bvid=BV1' : 'video/BV1/') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  page.setDefaultTimeout(2500);
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: `
    <!doctype html><meta charset="utf-8">
    <div id="app"><div id="mirror-vdcon">
      <div class="left-container">
        <div id="playerWrap"><div class="bpx-player-container" data-screen="normal">
          <div class="bpx-player-sending-area">发送</div>
        </div></div>
        <div class="video-info-container"><div class="video-info-meta">
          <div class="video-info-detail-list"><span class="view">旧播放量</span></div>
        </div></div>
        <div class="video-desc-container"><span class="basic-desc-info">正文</span></div>
        <div id="commentapp"><bili-comments></bili-comments></div>
      </div>
      <div class="right-container-inner">${sidebar}
        <div id="danmukuBox"><div style="height:300px">弹幕列表</div></div>
      </div>
    </div></div>` }));
  await page.goto('https://layout.test/' + path);
  await page.evaluate(() => {
    window.GM_getValue = (_, value) => value;
    window.GM_setValue = () => {};
    window.GM_registerMenuCommand = (_, fn) => { window.toggleDefault = fn; return 1; };
  });
  return page;
}

function loadScript(page) {
  return page.addScriptTag({ path: join(__dirname, '..', 'BiliBili-Layout.user.js') });
}

async function setup(t, sidebar, path) {
  const page = await fixture(t, sidebar, path);
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  return page;
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function screen(page, mode) {
  await page.locator('.bpx-player-container').evaluate((el, mode) => { el.dataset.screen = mode; }, mode);
  await settle(page);
}

test('长合集展开时定位嵌套的当前集，手动滚动后不抢回位置', async t => {
  const page = await setup(t);
  await page.click('.bl-fold');
  const body = page.locator('.video-pod__body');
  assert.ok(await body.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1));
  await body.evaluate(el => { el.scrollTop = 0; document.body.append(document.createElement('i')); });
  await settle(page);
  assert.equal(await body.evaluate(el => el.scrollTop), 0);
  await page.click('.bl-fold');
  await page.evaluate(() => toggleDefault());
  assert.ok(await body.evaluate(el => el.scrollTop > 0));
});

test('自动连播只切换当前项的 class 时跟随定位，换合集恢复默认', async t => {
  const page = await setup(t);
  await page.click('.bl-fold');
  await page.evaluate(() => {
    const body = document.querySelector('.video-pod__body');
    body.insertAdjacentHTML('afterbegin','<div class="video-pod__item">第一集</div>');
    body.scrollTop = body.scrollHeight;
  });
  await settle(page);
  await page.evaluate(() => {
    document.querySelector('.video-pod .active').classList.remove('active');
    document.querySelector('.video-pod__item').classList.add('active');
  });
  await settle(page);
  assert.equal(await page.locator('.video-pod__body').evaluate(el => el.scrollTop), 0);
  await page.locator('.video-pod a').evaluate(el => { el.href = '/collection?sid=2'; });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), false);
});

test('稍后再看标题栏空白处可开合队列，也可从视频选集切回队列', async t => {
  const page = await setup(t, queue, 'watchlater/?bvid=BV1');
  const header = page.locator('.action-list-header');
  const arrow = header.locator('.bl-fold');
  await header.evaluate(el => {
    el.style.display = 'flex';
    el.insertAdjacentHTML('afterbegin', '<button>排序</button>');
  });
  await header.locator('button:first-child').click();
  assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
  await header.click();
  assert.equal(await page.isVisible('.action-list-body'), false);
  await header.click();
  assert.equal(await page.isVisible('.action-list-body'), true);
  await page.click('.bl-sublist');
  assert.equal(await page.isVisible('.multip-list'), true);
  await header.click();
  assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.isVisible('.multip-list'), false);
  await arrow.click();
  assert.equal(await page.isVisible('.action-list-body'), false);
});

test('视频选集标题栏空白处可展开和收起，点击分 P 不折叠', async t => {
  const page = await setup(t, queue);
  const header = page.locator('.bl-sublist');
  const arrow = header.locator('.bl-fold');
  await header.click();
  assert.equal(await arrow.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.isVisible('.action-list-item-wrap + .action-list-item-wrap'), false);
  await page.click('.multip-list-item:last-child');
  assert.equal(await page.isVisible('.multip-list'), true);
  await header.click();
  assert.equal(await arrow.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.isVisible('.multip-list'), false);
});

test('跨行拖选分 P 触发原生折叠后，视频选集仍可见且能重新展开', async t => {
  const page = await setup(t, queue, 'list/watchlater/?bvid=BV1');
  const header = page.locator('.bl-sublist');
  const list = page.locator('.multip-list');
  const items = list.locator('.multip-list-item');
  // B 站单行点击会阻止冒泡，跨行松手则由外层卡片切换列表的 v-show。
  await list.evaluate(el => {
    for (const row of el.children) row.onclick = e => e.stopPropagation();
    el.parentElement.onclick = () => { el.style.display = el.style.display ? '' : 'none'; };
  });
  await header.click();
  await items.first().dragTo(items.last(), {
    sourcePosition: { x: 2, y: 8 }, targetPosition: { x: 32, y: 8 },
  });
  assert.equal(await list.evaluate(el => el.style.display), 'none');
  assert.equal(await items.first().isVisible(), true);
  await header.click();
  assert.equal(await list.isVisible(), false);
  await header.click();
  assert.equal(await items.last().isVisible(), true);
  await page.click('.action-list-header .bl-fold');
  assert.equal(await list.isVisible(), false);
  assert.equal(await list.evaluate(el => el.style.display), 'none');
});

test('播单切分 P 保留选集，换视频才重新展开队列', async t => {
  const page = await setup(t, queue);
  await page.click('.bl-sublist .bl-fold');
  await page.evaluate(() => {
    history.pushState(null, '', '?bvid=BV1&p=2');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  await page.evaluate(() => {
    const items = document.querySelectorAll('.multip-list-item');
    items[0].classList.remove('multip-list-item-active');
    items[1].classList.add('multip-list-item-active');
  });
  await settle(page);
  assert.equal(await page.innerText('.bl-subtitle'), '视频选集（2/2）');
  assert.equal(await page.isVisible('.multip-list'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '?bvid=BV2');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  assert.equal(await page.isVisible('.bl-panel:not([hidden])'), false);
  assert.equal(await page.isVisible('.action-list-body'), true);
});

test('播单切换播放模式后保留手动标签和队列开合', async t => {
  const page = await setup(t, queue);
  await page.click('#bl-tab-comments');
  for (const mode of ['wide','web','full']) {
    await screen(page, mode);
    assert.equal(await page.locator('.bl-tabs,.bl-fold').count(), 0);
    assert.equal(await page.locator('.video-info-container .view').count(), 1);
    await screen(page, 'normal');
    assert.equal(await page.isVisible('#commentapp'), true);
    assert.equal(await page.isVisible('.action-list-body'), false);
    assert.equal(await page.locator('.bl-tabs').count(), 1);
  }
});

test('标签方向键、折叠按钮空格不触发播放器快捷键，其他按键继续传递', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    window.keys = [];
    for (const type of ['keydown','keyup']) document.addEventListener(type, e => keys.push(e.key));
  });
  await page.press('#bl-tab-info','ArrowLeft');
  assert.equal(await page.isVisible('#bl-panel-dm'), true);
  await page.press('.bl-fold','Space');
  assert.equal(await page.isVisible('.video-pod__body'), true);
  await page.press('#bl-tab-dm','m');
  assert.deepEqual(await page.evaluate(() => keys), ['m','m']);
});

test('隐藏的弹幕面板不可交互，窗口变化时原生虚拟列表仍能测高', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  await page.click('#bl-tab-info');
  await page.setViewportSize({ width: 960, height: 720 });
  await settle(page);
  assert.equal(await page.isVisible('#danmukuBox'), false);
  assert.equal(await page.locator('#bl-panel-dm').evaluate(el => el.inert), true);
  assert.ok(await page.locator('#danmukuBox').evaluate(el => el.clientHeight > 0));
  await page.click('#bl-tab-dm');
  assert.equal(await page.isVisible('#danmukuBox'), true);
});

test('整块视频信息重建时只显示新数据，退出后归还新节点', async t => {
  const page = await setup(t);
  await page.locator('.video-info-container').evaluate(el => {
    el.outerHTML = '<div class="video-info-container"><div class="video-info-meta">' +
      '<div class="video-info-detail-list"><span class="view">新播放量</span></div></div></div>';
  });
  await settle(page);
  assert.deepEqual(await page.locator('.bl-meta .view').allTextContents(), ['新播放量']);
  assert.equal(await page.locator('.video-info-meta').count(), 1);
  await screen(page, 'wide');
  assert.equal(await page.innerText('.video-info-container .view'), '新播放量');
});

test('右栏重建后保留从左栏移入的简介和灰条', async t => {
  const page = await setup(t);
  await page.locator('.right-container-inner').evaluate(el => {
    el.outerHTML = '<div class="right-container-inner"></div>';
  });
  await settle(page);
  assert.deepEqual(await page.locator('#bl-panel-info .basic-desc-info').allTextContents(), ['正文']);
  assert.deepEqual(await page.locator('.bl-meta .view').allTextContents(), ['旧播放量']);
});

test('站点重建信息栏并复用原节点时，不删除已经归位的内容', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const info = document.createElement('div');
    info.className = 'video-info-container';
    info.append(document.querySelector('.video-info-meta'));
    document.querySelector('.video-info-container').replaceWith(info);
  });
  await settle(page);
  assert.equal(await page.locator('.bl-extras .video-info-meta').count(), 1);
  assert.equal(await page.locator('.bl-meta .view').count(), 1);
  await screen(page, 'wide');
  assert.equal(await page.locator('.video-info-container .view').count(), 1);
});

test('窄窗下滚进入小窗时保留详情，回到顶部仍是同一个面板', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 960, height: 820 });
  await page.click('#bl-tab-dm');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await settle(page);
  const panel = await page.locator('#bl-panel-dm').elementHandle();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const mode of ['mini','normal']) {
    if (mode === 'normal') await page.evaluate(() => scrollTo(0, 0));
    await screen(page, mode);
    assert.equal(await panel.isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height);
    const delta = await page.evaluate(() => {
      const slot = document.querySelector('.bl-send-slot').getBoundingClientRect();
      return Math.abs(slot.top - document.querySelector('.bpx-player-sending-area').getBoundingClientRect().top);
    });
    assert.ok(delta < 1);
  }
});

test('简介晚到时手动选择优先，切分 P 保留选择，换视频重新判断', async t => {
  const page = await setup(t);
  const desc = page.locator('.basic-desc-info');
  await desc.evaluate(el => { el.firstChild.data = '-'; });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), true);
  await page.click('#bl-tab-videos');
  await desc.evaluate(el => { el.firstChild.data = '正文'; });
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-videos'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '?p=2');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-videos'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-info'), true);
});

test('切分 P 时简介临时清空仍保留默认简介，换到无正文的视频显示评论', async t => {
  const page = await setup(t);
  assert.equal(await page.isVisible('#bl-panel-info'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '?p=2');
    document.querySelector('.basic-desc-info').textContent = '-';
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-info'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), true);
});

test('切到弹幕标签时自动展开折叠的弹幕列表，且不重复触发点击', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    window.__dmClicks = 0;
    const box = document.querySelector('#danmukuBox');
    box.innerHTML = '<div class="bui-collapse-wrap bui-collapse-wrap-folded"><div class="bui-collapse-header">弹幕列表</div></div>';
    const header = box.querySelector('.bui-collapse-header');
    header.addEventListener('click', () => {
      window.__dmClicks++;
      header.closest('.bui-collapse-wrap').classList.remove('bui-collapse-wrap-folded');
    });
  });
  await page.click('#bl-tab-dm');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__dmClicks), 1);
  await page.click('#bl-tab-info');
  await page.click('#bl-tab-dm');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__dmClicks), 1);
});

test('窗口缩放时遵守最小右栏宽度并在不超过 1040px 时切换单栏堆叠', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 1440, height: 520 });
  await settle(page);
  const shortLayout = await page.evaluate(() => {
    const left = document.querySelector('[data-bl-left]').getBoundingClientRect();
    const side = document.querySelector('[data-bl-side]').getBoundingClientRect();
    return { sideWidth: Math.round(side.width), sideRightOfLeft: side.left >= left.right - 1 };
  });
  assert.ok(shortLayout.sideWidth >= 320);
  assert.equal(shortLayout.sideRightOfLeft, true);

  for (const width of [1040, 1041]) {
    await page.setViewportSize({ width, height: 800 });
    await settle(page);
    const stacked = await page.evaluate(() => {
      const left = document.querySelector('[data-bl-left]').getBoundingClientRect();
      const side = document.querySelector('[data-bl-side]').getBoundingClientRect();
      return side.top >= left.bottom - 1;
    });
    assert.equal(stacked, width === 1040);
  }
});

test('SSR 标记或空关注按钮存在时暂缓挂载，水合完成后正常启用', async t => {
  const page = await fixture(t);
  await page.locator('#app').evaluate(app => app.setAttribute('data-server-rendered', 'true'));
  await loadScript(page);
  await settle(page);
  assert.equal(await page.locator('.bl-tabs').count(), 0);

  await page.evaluate(() => {
    const root = document.getElementById('mirror-vdcon');
    document.getElementById('app').removeAttribute('data-server-rendered');
    root.insertAdjacentHTML('beforeend', '<div class="upinfo-btn-panel"><div class="follow-btn"></div></div>');
  });
  await settle(page);
  assert.equal(await page.locator('.bl-tabs').count(), 0);

  await page.evaluate(() => {
    document.querySelector('.follow-btn').innerHTML = '<span class="follow-btn-inner">关注</span>';
  });
  await page.waitForSelector('.bl-tabs');
  assert.equal(await page.locator('.bl-tabs').count(), 1);
});

test('工具栏辅助入口移入更多菜单，退出普通模式后全部还原', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const left = document.querySelector('.left-container');
    left.insertAdjacentHTML('beforeend', `
      <div class="up-panel-container"><div class="old-charge-btn">充电</div></div>
      <div class="video-toolbar-container">
        <div class="video-toolbar-right">
          <div class="video-note">笔记</div>
          <div class="video-complaint">举报</div>
          <div class="video-watchlater">稍后再看</div>
          <div class="video-tool-more"><span class="video-tool-more-icon" aria-describedby="more-pop"></span></div>
        </div>
      </div>`);
    document.body.insertAdjacentHTML('beforeend', '<div id="more-pop"><div class="video-tool-more-dropdown"></div></div>');
  });
  await settle(page);
  const movedClasses = await page.evaluate(() =>
    [...document.querySelectorAll('#more-pop .video-tool-more-dropdown > *')].map(el => el.className));
  assert.deepEqual(movedClasses, ['video-note', 'video-complaint', 'old-charge-btn', 'video-watchlater']);

  await screen(page, 'wide');
  assert.equal(await page.locator('.video-toolbar-right > .video-note').count(), 1);
  assert.equal(await page.locator('.video-toolbar-right > .video-complaint').count(), 1);
  assert.equal(await page.locator('.video-toolbar-right > .video-watchlater').count(), 1);
  assert.equal(await page.locator('.up-panel-container > .old-charge-btn').count(), 1);
});

test('更多菜单弹窗重建时保留移入的工具栏按钮，退出普通模式可还原', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const left = document.querySelector('.left-container');
    left.insertAdjacentHTML('beforeend', `
      <div class="video-toolbar-container">
        <div class="video-toolbar-right">
          <div class="video-watchlater">稍后再看</div>
          <div class="video-tool-more"><span class="video-tool-more-icon" aria-describedby="pop-1"></span></div>
        </div>
      </div>`);
    document.body.insertAdjacentHTML('beforeend', '<div id="pop-1"><div class="video-tool-more-dropdown"></div></div>');
  });
  await settle(page);
  assert.equal(await page.locator('#pop-1 .video-watchlater').count(), 1);
  const watch = await page.locator('#pop-1 .video-watchlater').elementHandle();
  await page.evaluate(() => {
    // 旧弹窗在退出动画结束前仍然连接在文档中。
    document.getElementById('pop-1').hidden = true;
    document.body.insertAdjacentHTML('beforeend', '<div id="pop-2"><div class="video-tool-more-dropdown"></div></div>');
    document.querySelector('.video-tool-more-icon').setAttribute('aria-describedby', 'pop-2');
  });
  await settle(page);
  assert.equal(await watch.evaluate(el => !!el.closest('#pop-2')), true);
  await page.evaluate(() => {
    document.getElementById('pop-2').remove();
    document.body.insertAdjacentHTML('beforeend', '<div id="pop-2"><div class="video-tool-more-dropdown"></div></div>');
  });
  await settle(page);
  assert.equal(await watch.evaluate(el => el === document.querySelector('#pop-2 .video-watchlater')), true);
  await screen(page, 'wide');
  assert.equal(await page.locator('.video-toolbar-right > .video-watchlater').count(), 1);
});

test('弹幕标签下合集分组弹窗撑高右栏上方时，发送栏保持对齐', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  await page.evaluate(() => {
    const header = document.querySelector('.video-pod__header');
    header.insertAdjacentHTML('beforeend',
      '<div class="video-pod__slide"><div class="pod-slide-more-panel" style="display:none;height:120px">分组</div></div>');
  });
  await settle(page);
  await page.evaluate(() => {
    const slide = document.querySelector('.video-pod__slide');
    slide.classList.add('popup-visible');
    slide.querySelector('.pod-slide-more-panel').style.display = 'block';
  });
  await settle(page);
  const delta = await page.evaluate(() => {
    const slot = document.querySelector('.bl-send-slot').getBoundingClientRect();
    return Math.abs(slot.top - document.querySelector('.bpx-player-sending-area').getBoundingClientRect().top);
  });
  assert.ok(delta < 1);
});

test('粉丝数仅从 UP 主信息栏未关注按钮提取，不误匹配其他区域且已关注时移除', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const side = document.querySelector('.right-container-inner');
    side.insertAdjacentHTML('beforeend',
      '<div class="recommend-list-container"><span class="follow-btn-inner">关注 999万</span></div>');
    const left = document.querySelector('.left-container');
    left.insertAdjacentHTML('beforeend', `
      <div class="up-panel-container"><div class="up-info-container">
        <div class="up-info--right">
          <div class="up-info__detail"><div class="up-name">测试UP</div></div>
          <div class="upinfo-btn-panel"><div class="follow-btn not-follow"><span class="follow-btn-inner">关注 12.3万</span></div></div>
        </div>
      </div></div>`);
  });
  await settle(page);
  assert.equal(await page.innerText('.up-info__detail .bl-fans'), '12.3万 粉丝');
  await page.locator('.up-info-container .follow-btn').evaluate(btn => btn.classList.remove('not-follow'));
  await settle(page);
  assert.equal(await page.locator('.up-info__detail .bl-fans').count(), 0);
});

test('UP 主关注按钮只更新文本时同步粉丝数', async t => {
  const page = await setup(t);
  await page.locator('.left-container').evaluate(left => left.insertAdjacentHTML('beforeend', `
    <div class="up-panel-container"><div class="up-info-container">
      <div class="up-info__detail"></div>
      <div class="follow-btn not-follow"><span class="follow-btn-inner">关注 123</span></div>
    </div></div>`));
  await settle(page);
  const label = page.locator('.follow-btn-inner');
  await label.evaluate(el => { el.firstChild.data = '关注 235'; });
  await settle(page);
  assert.equal(await page.innerText('.bl-fans'), '235 粉丝');
});

test('moveBefore 不可用时仍能迁移和还原原生节点', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    Element.prototype.moveBefore = () => { throw new DOMException('unsupported', 'HierarchyRequestError'); };
    document.querySelector('.left-container').insertAdjacentHTML('beforeend', '<div class="video-tag-container">视频标签</div>');
  });
  await settle(page);
  assert.equal(await page.locator('.bl-extras .video-tag-container').count(), 1);
  await screen(page, 'wide');
  assert.equal(await page.locator('.left-container > .video-tag-container').count(), 1);
});

test('挂载和退出时同步切换 body[data-bl-active] 并应用更多菜单样式', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend',
      '<div class="video-tool-more-dropdown"><div class="video-watchlater">稍后再看</div></div>');
  });
  assert.equal(await page.evaluate(() => document.body.hasAttribute('data-bl-active')), true);
  assert.equal(await page.locator('.video-tool-more-dropdown').evaluate(el => getComputedStyle(el).display), 'flex');
  await screen(page, 'wide');
  assert.equal(await page.evaluate(() => document.body.hasAttribute('data-bl-active')), false);
  assert.notEqual(await page.locator('.video-tool-more-dropdown').evaluate(el => getComputedStyle(el).display), 'flex');
});

test('SPA pushState 切换视频时无需等待轮询或 popstate 即可更新状态', async t => {
  const page = await setup(t, queue);
  await page.click('#bl-tab-comments');
  assert.equal(await page.isVisible('.action-list-body'), false);
  await page.evaluate(() => history.pushState(null, '', '?bvid=BV2'));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
  assert.equal(await page.isVisible('.bl-panel:not([hidden])'), false);
});

test('自动展开弹幕时保留站点同步发出的播放模式变化', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  await page.evaluate(() => {
    const box = document.querySelector('#danmukuBox');
    box.innerHTML = '<div class="bui-collapse-wrap-folded"><div class="bui-collapse-header">弹幕列表</div></div>';
    box.querySelector('.bui-collapse-header').onclick = () => {
      document.querySelector('.bpx-player-container').dataset.screen = 'wide';
    };
  });
  await settle(page);
  await settle(page);
  assert.equal(await page.locator('.bl-tabs').count(), 0);
  assert.equal(await page.locator('.right-container-inner > #danmukuBox').count(), 1);
});

test('移动原生节点时保留其同步触发的简介和页面结构变化', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    customElements.define('test-tag', class extends HTMLElement {
      connectedCallback() {
        if (!this.closest('.bl-extras')) return;
        document.querySelector('.basic-desc-info').firstChild.data = '-';
        document.querySelector('.video-info-detail-list:not(.bl-meta)').insertAdjacentHTML('beforeend', '<span class="dm">新弹幕数</span>');
      }
      connectedMoveCallback() { this.connectedCallback(); }
    });
    document.querySelector('.left-container').insertAdjacentHTML('beforeend', '<test-tag class="video-tag-container"></test-tag>');
  });
  await settle(page);
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), true);
  assert.deepEqual(await page.locator('.bl-meta .dm').allTextContents(), ['新弹幕数']);
});

test('站点重写行内样式后，即使窗口尺寸未变也能恢复布局变量', async t => {
  const page = await setup(t);
  const width = await page.evaluate(() => {
    const root = document.querySelector('[data-bl-layout]');
    const width = root.style.getPropertyValue('--bl-width');
    root.style.cssText = 'color: red';
    dispatchEvent(new Event('resize'));
    return width;
  });
  assert.ok(width);
  assert.equal(await page.locator('[data-bl-layout]').evaluate(el => el.style.getPropertyValue('--bl-width')), width);
  await screen(page, 'wide');
  assert.equal(await page.locator('#mirror-vdcon').evaluate(el => el.style.color), 'red');
});

test('站点复用已卸载的合集时不遗留失效的折叠按钮', async t => {
  const page = await setup(t);
  const original = await page.locator('.video-pod').elementHandle();
  await original.evaluate(el => el.remove());
  await settle(page);
  await screen(page, 'wide');
  await original.evaluate(el => document.querySelector('.right-container-inner').append(el));
  assert.equal(await page.locator('.bl-fold').count(), 0);
  await screen(page, 'normal');
  await page.click('.bl-fold');
  assert.equal(await page.isVisible('.video-pod__body'), true);
});

test('站点保留右栏容器但重建内容时恢复唯一的详情面板', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-comments');
  await page.locator('.right-container-inner').evaluate(side => side.replaceChildren());
  await settle(page);
  assert.equal(await page.locator('.bl-tabs').count(), 1);
  assert.equal(await page.isVisible('#commentapp'), true);
  assert.deepEqual(await page.locator('#bl-panel-info .basic-desc-info').allTextContents(), ['正文']);
  assert.deepEqual(await page.locator('.bl-meta .view').allTextContents(), ['旧播放量']);
});

test('脚本移动节点不触发第二次同步，同一帧中的滚动只对齐一次', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  await settle(page);
  await page.evaluate(() => {
    window.renders = 0;
    new MutationObserver(() => window.renders++).observe(document.getElementById('bl-tab-info'), {attributeFilter:['aria-selected']});
    document.querySelector('.left-container').insertAdjacentHTML('beforeend', '<div class="video-tag-container">新标签</div>');
  });
  await settle(page);
  await settle(page);
  assert.equal(await page.locator('.bl-extras .video-tag-container').count(), 1);
  assert.ok(await page.evaluate(() => window.renders <= 1));
  await page.evaluate(() => {
    const slot = document.querySelector('.bl-send-slot');
    const measure = slot.getBoundingClientRect.bind(slot);
    window.reads = 0;
    slot.getBoundingClientRect = () => { window.reads++; return measure(); };
    for (let i = 0; i < 5; i++) dispatchEvent(new Event('scroll'));
  });
  await settle(page);
  assert.equal(await page.evaluate(() => window.reads), 1);
});

async function setupComments(t) {
  const page = await fixture(t);
  await page.evaluate(() => {
    function component(name, ...children) {
      const el = document.createElement(name);
      el.attachShadow({mode:'open'}).append(...children);
      return el;
    }
    function makeActions() {
      const el = component('bili-comment-action-buttons-renderer');
      el.shadowRoot.innerHTML = '<div id="pubdate">1小时前</div><button id="like">赞</button>';
      return el;
    }
    const makeReply = () => component('bili-comment-reply-renderer', makeActions());
    const makeThread = () => component('bili-comment-thread-renderer',
      component('bili-comment-renderer', makeActions()),
      component('bili-comment-replies-renderer', makeReply()));
    const header = component('bili-comments-header-renderer');
    header.shadowRoot.innerHTML = '<span id="count">88</span>';
    const feed = document.createElement('div');
    feed.append(makeThread());
    const host = document.querySelector('#commentapp bili-comments');
    host.attachShadow({mode:'open'}).append(header, feed);
    const main = feed.firstChild.shadowRoot.firstChild.shadowRoot;
    const replies = feed.firstChild.shadowRoot.lastChild.shadowRoot;
    const reply = replies.firstChild.shadowRoot;
    Object.assign(window, {makeActions, makeThread, makeReply, feed, header, main, replies, reply});
  });
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  return page;
}

test('评论计数与动态加载的楼层、回复无需等待轮询即可更新', async t => {
  const page = await setupComments(t);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 88');
  await page.evaluate(() => { header.shadowRoot.querySelector('#count').textContent = '12345'; });
  await settle(page);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 1.2万');
  assert.equal(await page.evaluate(() => main.firstChild.shadowRoot.adoptedStyleSheets.length), 0);

  await page.click('#bl-tab-comments');
  assert.deepEqual(await page.evaluate(() => [header, main.firstChild, reply.firstChild]
    .map(el => el.shadowRoot.adoptedStyleSheets.length)), [1, 1, 1]);
  assert.equal(await page.evaluate(() =>
    getComputedStyle(main.firstChild.shadowRoot.querySelector('#pubdate')).flexBasis), '100%');

  await page.evaluate(() => {
    feed.append(makeThread());
    replies.append(makeReply());
  });
  await settle(page);
  assert.deepEqual(await page.evaluate(() =>
    [feed.lastChild.shadowRoot.firstChild, replies.lastChild]
      .map(el => el.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length)), [1, 1]);
});

test('评论数支持文本节点更新，移除计数头后立即清空旧数字', async t => {
  const page = await setupComments(t);
  await page.evaluate(() => { header.shadowRoot.querySelector('#count').firstChild.data = '99'; });
  await settle(page);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 99');
  await page.evaluate(() => header.remove());
  await settle(page);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论');
});

test('已有楼层和回复单独重建操作栏时重新注入样式且不重复', async t => {
  const page = await setupComments(t);
  await page.click('#bl-tab-comments');
  await page.evaluate(() => {
    main.replaceChildren(makeActions());
    const wrapper = document.createElement('div');
    wrapper.append(makeActions());
    reply.replaceChildren(wrapper);
  });
  await settle(page);
  const styles = () => page.evaluate(() => [main, reply].map(sr =>
    sr.querySelector('bili-comment-action-buttons-renderer').shadowRoot.adoptedStyleSheets.length));
  assert.deepEqual(await styles(), [1, 1]);
  await page.click('#bl-tab-info');
  await page.evaluate(() => { main.replaceChildren(makeActions()); });
  await settle(page);
  await page.click('#bl-tab-comments');
  await settle(page);
  assert.deepEqual(await styles(), [1, 1]);
});

test('组件复用后仍监听新增的回复，退出布局即停止处理', async t => {
  const page = await setupComments(t);
  await page.click('#bl-tab-comments');
  await page.evaluate(() => {
    const old = document.querySelector('bili-comments');
    const next = document.createElement('bili-comments');
    next.attachShadow({mode:'open'}).append(header, feed);
    old.replaceWith(next);
  });
  await settle(page);
  await page.evaluate(() => {
    main.replaceChildren(makeActions());
    replies.append(makeReply());
  });
  await settle(page);
  assert.deepEqual(await page.evaluate(() => [main, replies.lastChild.shadowRoot]
    .map(sr => sr.firstChild.shadowRoot.adoptedStyleSheets.length)), [1, 1]);
  await screen(page, 'wide');
  await page.evaluate(() => { replies.append(makeReply()); });
  await settle(page);
  assert.equal(await page.evaluate(() =>
    replies.lastChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 0);
  await screen(page, 'normal');
  assert.equal(await page.evaluate(() =>
    replies.lastChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 1);
});

test('长评论列表只在首次打开时全量扫描，新增回复和普通页面变化不重扫', async t => {
  const page = await setupComments(t);
  await page.evaluate(() => {
    for (let i = 0; i < 100; i++) feed.append(makeThread());
    const root = feed.getRootNode();
    const query = root.querySelectorAll.bind(root);
    window.scans = 0;
    root.querySelectorAll = selector => {
      if (selector.includes('bili-comment-thread-renderer')) window.scans++;
      return query(selector);
    };
  });
  await settle(page);
  assert.equal(await page.evaluate(() => scans), 0);
  await page.click('#bl-tab-comments');
  assert.equal(await page.evaluate(() => scans), 1);
  await page.evaluate(() => {
    replies.append(makeReply());
    document.body.append(document.createElement('i'));
  });
  await settle(page);
  await page.click('#bl-tab-info');
  await page.click('#bl-tab-comments');
  assert.equal(await page.evaluate(() => scans), 1);
  assert.equal(await page.evaluate(() =>
    replies.lastChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 1);
});

// 保持站点的 Shadow DOM 边界。回复是平铺的，末尾还有一个非回复的分页节点。
async function setupThread(t) {
  const page = await setupComments(t);
  await page.setViewportSize({width:1920,height:1080});
  await page.evaluate(() => {
    const wrap = document.createElement('div');
    wrap.id = 'replies';
    replies.host.replaceWith(wrap);
    wrap.append(replies.host);
    main.host.id = 'comment';
    main.innerHTML = `<style>
      #body { position:relative; padding:22px 0 0 80px }
      #user-avatar { position:absolute; left:20px; top:22px; width:48px; height:48px }
      #content { font-size:var(--bili-comments-font-size-content,16px); line-height:var(--bili-comments-line-height-content,26px) }
    </style><div id="body"><a id="user-avatar" href="#avatar"></a>
      <div id="header">主评论</div><div id="content">第一行<br>第二行</div></div>`;
    replies.innerHTML = `<div id="expander"><div id="expander-contents"><div id="expander-footer">展开</div></div></div>`;
    const list = replies.querySelector('#expander-contents');
    function row(id, parent) {
      const el = makeReply();
      el.data = {rpid_str:id,parent_str:parent,root_str:'1'};
      const shadow = el.shadowRoot;
      shadow.innerHTML = `<style>
        #body { position:relative; padding:8px 0 8px 34px }
        #user-avatar { position:absolute; width:24px; height:24px }
      </style><div id="body"><div id="main">
        <bili-comment-user-info><a id="user-avatar" href="#reply-avatar"></a></bili-comment-user-info>
        <bili-rich-text>回复 @测试用户：正文</bili-rich-text>
      </div><div id="footer"></div></div>`;
      shadow.querySelector('bili-comment-user-info').attachShadow({mode:'open'}).innerHTML =
        '<div id="info"><slot></slot><span id="user-name">测试用户</span></div>';
      const actions = makeActions();
      actions.shadowRoot.innerHTML = `<style>:host { display:flex; align-items:center }</style>
        <div id="pubdate">2026-12-26 15:23　IP属地：内蒙古</div>
        <button id="like">赞 45160</button><button id="dislike">踩</button>
        <button id="reply">回复</button><button id="more">⋮</button>`;
      shadow.querySelector('#footer').append(actions);
      return el;
    }
    const a = row('9007199254740992','1'), b = row('9007199254740993',a.data.rpid_str);
    list.prepend(a,b);
    Object.assign(window,{list,row,a,b});
  });
  await page.click('#bl-tab-comments');
  await settle(page);
  return page;
}

test('头像与引导线对齐，宽栏追回复缩进，窄栏还原单级，退出双栏恢复原生样式', async t => {
  const page = await setupThread(t);
  const geometry = () => page.evaluate(() => {
    const avatar = main.querySelector('#user-avatar').getBoundingClientRect();
    const face = node => node.shadowRoot.querySelector('#user-avatar').getBoundingClientRect();
    const author = a.shadowRoot.querySelector('bili-comment-user-info');
    const text = a.shadowRoot.querySelector('bili-rich-text');
    const actions = b.shadowRoot.querySelector('bili-comment-action-buttons-renderer').shadowRoot;
    const y = id => actions.querySelector(id).getBoundingClientRect().top;
    const trunk = getComputedStyle(main.host,'::after');
    const arm = getComputedStyle(a,'::before');
    return {
      sizes:[avatar.width,face(a).width], offset:face(b).left-face(a).left,
      bodyLeft:main.querySelector('#content').getBoundingClientRect().left-main.querySelector('#body').getBoundingClientRect().left,
      split:text.getBoundingClientRect().top >= author.getBoundingClientRect().bottom,
      fonts:[getComputedStyle(main.querySelector('#content')).fontSize,getComputedStyle(text).fontSize],
      center:parseFloat(trunk.left) === avatar.width / 2 &&
        parseFloat(arm.height) === face(a).top + face(a).height / 2 - a.getBoundingClientRect().top,
      pointer:arm.pointerEvents, end:getComputedStyle(b,'::after').display,
      trunk:trunk.content, actionsTogether:y('#like') === y('#reply'), stacked:y('#like') > y('#pubdate') + 12
    };
  });
  assert.deepEqual(await geometry(), { sizes:[36,24], offset:36, bodyLeft:48, split:true,
    fonts:['15px','14px'],center:true,pointer:'none',end:'none',trunk:'""',actionsTogether:true,stacked:false });
  await page.setViewportSize({width:1140,height:760});
  await settle(page);
  const narrow = await geometry();
  assert.equal(narrow.offset,0);
  assert.equal(narrow.stacked,true);
  assert.equal(narrow.actionsTogether,true);
  assert.equal(narrow.center,true);
  assert.equal(await page.evaluate(() => list.children[1] === b && b.data.parent_str === a.data.rpid_str),true);
  await screen(page,'wide');
  const native = await geometry();
  assert.equal(native.trunk,'none');
  assert.equal(native.sizes[0],48);
  assert.equal(native.bodyLeft,80);
});

test('楼中楼增删、翻页和乱序时只连接相邻父项，不移动节点或接管按钮', async t => {
  const page = await setupThread(t);
  const children = () => page.evaluate(() => [...list.querySelectorAll('bili-comment-reply-renderer')]
    .map(n => n.hasAttribute('data-bl-child')));
  assert.deepEqual(await children(),[false,true]);
  await page.evaluate(() => {
    window.replied = 0;
    b.shadowRoot.querySelector('bili-comment-action-buttons-renderer').shadowRoot
      .querySelector('#reply').onclick = () => replied++;
    list.lastElementChild.before(row('4',a.data.rpid_str),row('5','1'),row('6',a.data.rpid_str));
  });
  await settle(page);
  assert.deepEqual(await children(),[false,true,true,false,false]);
  await page.locator('bili-comment-reply-renderer').nth(1).locator('#reply').click();
  assert.equal(await page.evaluate(() => replied),1);
  await page.evaluate(() => { a.remove(); });
  await settle(page);
  assert.deepEqual(await children(),[false,false,false,false]);
  await page.evaluate(() => { list.replaceChildren(list.lastElementChild); });
  await settle(page);
  assert.equal(await page.evaluate(() => getComputedStyle(main.host,'::after').content),'none');
  await page.evaluate(() => { list.prepend(a,b); });
  await settle(page);
  assert.deepEqual(await children(),[false,true]);
  await page.evaluate(() => { b.data = undefined; list.append(list.lastElementChild); });
  await settle(page);
  assert.deepEqual(await children(),[false,false]);
});

test('延迟挂载的操作栏补上样式，移出评论区的组件不再处理', async t => {
  const page = await setupComments(t);
  await page.click('#bl-tab-comments');
  await page.evaluate(() => {
    window.late = document.createElement('bili-comment-action-buttons-renderer');
    window.removed = document.createElement('bili-comment-action-buttons-renderer');
    main.replaceChildren(late);
    reply.replaceChildren(removed);
  });
  await settle(page);
  await page.evaluate(() => {
    document.body.append(removed);
    removed.attachShadow({mode:'open'});
    late.attachShadow({mode:'open'});
  });
  await page.waitForFunction(() => late.shadowRoot.adoptedStyleSheets.length === 1, null, {timeout:4500});
  assert.equal(await page.evaluate(() => removed.shadowRoot.adoptedStyleSheets.length), 0);
});

test('新版空间合集链接与异步补全 href 时跨集保留手动展开状态，换合集恢复默认', async t => {
  const latePod = `
    <div class="video-pod">
      <div class="video-pod__header"><div class="header-top"><a class="title">合集</a></div></div>
      <div class="video-pod__body"><div class="video-pod__item"><div class="active">当前集</div></div></div>
    </div>`;
  const page = await setup(t, latePod, 'video/BV1/');
  await page.click('.bl-fold');
  assert.equal(await page.isVisible('.video-pod__body'), true);

  // 首屏手动展开后才异步补齐新版 /lists/<id>?type=season 合集链接，不应抹掉手动展开状态。
  await page.locator('.video-pod__header a').evaluate(el => {
    el.href = 'https://space.bilibili.com/503687047/lists/9523454?type=season';
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);

  // 切换到同合集的另一 BV 号，且标题链接短暂置空后再补回同一合集链接，保持展开。
  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    document.querySelector('.video-pod__header a').removeAttribute('href');
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);
  await page.locator('.video-pod__header a').evaluate(el => {
    el.href = 'https://space.bilibili.com/503687047/lists/9523454?type=season';
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);

  // 换到另一个新版合集链接时恢复默认收起。
  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV3/');
    document.querySelector('.video-pod__header a').href = 'https://space.bilibili.com/503687047/lists/9999999?type=season';
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), false);

  // 展开后再切换到无合集链接的多 P 视频选集，同样恢复默认收起。
  await page.click('.bl-fold');
  assert.equal(await page.isVisible('.video-pod__body'), true);
  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV4/');
    document.querySelector('.video-pod__header a').replaceWith(Object.assign(document.createElement('div'), { textContent: '视频选集' }));
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), false);
});

test('高亮条目外层存在 overflow:hidden 时仍能定位列表且不带动整页滚动', async t => {
  const clippedPod = `
    <div class="video-pod">
      <div class="video-pod__header"><div class="header-top"><a href="/collection?sid=1">合集</a></div></div>
      <div class="video-pod__body">
        <div style="height:1200px"></div>
        <div class="video-pod__item" style="overflow:hidden">
          <div class="single-p" style="overflow:hidden"><div class="active">当前集</div></div>
        </div>
        <div style="height:1200px"></div>
      </div>
    </div>`;
  const page = await setup(t, clippedPod);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<div style="height:240px"></div>');
    document.body.insertAdjacentHTML('beforeend', '<div style="height:1200px"></div>');
    dispatchEvent(new Event('resize'));
    scrollTo(0, 120);
  });
  await settle(page);
  await page.click('.bl-fold');
  const state = await page.evaluate(() => {
    const body = document.querySelector('.video-pod__body');
    const box = body.getBoundingClientRect();
    const item = body.querySelector('.active').getBoundingClientRect();
    return {
      scrollTop: body.scrollTop,
      centerDelta: Math.abs((item.top + item.height / 2) - (box.top + box.height / 2)),
      winY: Math.round(scrollY)
    };
  });
  assert.ok(state.scrollTop > 0);
  assert.ok(state.centerDelta < 2);
  assert.equal(state.winY, 120);
});

test('同一合集新旧链接共用开合状态，其他标题链接不能掩盖合集切换', async t => {
  const page = await setup(t);
  await page.click('.bl-fold');
  await page.locator('.header-top a').evaluate(el => {
    el.href = '//space.bilibili.com/42/lists/1/?type=season&from=video';
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);
  await page.locator('.header-top').evaluate(el => {
    el.insertAdjacentHTML('afterbegin','<a href="https://space.bilibili.com/42">作者</a>');
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);
  await page.locator('.header-top a:last-of-type').evaluate(el => {
    el.href = 'https://space.bilibili.com/42/channel/collectiondetail?sid=2';
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), false);
});

test('多 P 标题中的无关链接不让不同视频共享手动开合状态', async t => {
  const page = await setup(t, pod.replace('/collection?sid=1', 'https://space.bilibili.com/42'));
  await page.click('.bl-fold');
  await page.evaluate(() => history.pushState(null, '', '/video/BV2/'));
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), false);
});

test('长播单与分 P 分别在自己的滚动区域内定位，移除高亮后不保留旧选集', async t => {
  const row = '<div class="action-list-item-wrap" style="height:1000px"></div>';
  const part = '<div class="multip-list-item" style="height:800px"></div>';
  const longQueue = queue.replace('<div class="action-list">', '$&' + row)
    .replace('class="action-list-item-wrap"><div class="main"', 'class="action-list-item-wrap" style="height:1000px"><div class="main"')
    .replace('<div class="multip-list">', '<div class="multip-list" style="overflow:hidden">' + part)
    .replace('<div class="multip-list-item">第二集</div>', part);
  const page = await setup(t, longQueue, 'list/1?bvid=BV1');
  const centered = el => {
    const target = el.querySelector('.multip-list-item-active');
    const item = el.matches('.action-list') ? target.closest('.action-list-item-wrap') : target;
    const box = el.getBoundingClientRect(), rect = item.getBoundingClientRect();
    return el.scrollTop > 0 && Math.abs(rect.top + rect.height / 2 - box.top - box.height / 2) < 2;
  };
  assert.ok(await page.locator('.action-list').evaluate(centered));
  await page.click('.bl-sublist');
  assert.ok(await page.locator('.action-list-body').evaluate(centered));
  await page.locator('.multip-list-item-active').evaluate(el => el.classList.remove('multip-list-item-active'));
  await settle(page);
  assert.equal(await page.isVisible('.bl-sublist'), false);
  assert.equal(await page.isVisible('.action-list-body'), false);
});

test('同一视频切换宽屏或全屏后保留评论和弹幕滚动位置，换视频才归零', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.querySelector('#commentapp').insertAdjacentHTML('beforeend', '<div style="height:2000px">评论长列表</div>');
    document.querySelector('#danmukuBox').innerHTML = '<div style="height:2000px">弹幕长列表</div>';
  });
  await page.click('#bl-tab-comments');
  await page.locator('#commentapp').evaluate(el => { el.scrollTop = 360; });
  await page.click('#bl-tab-dm');
  await page.locator('#danmukuBox').evaluate(el => { el.scrollTop = 280; });

  for (const mode of ['wide','web','full']) {
    await screen(page, mode);
    await screen(page, 'normal');
    assert.equal(await page.locator('#danmukuBox').evaluate(el => el.scrollTop), 280);
  }
  await page.click('#bl-tab-comments');
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 360);

  await page.evaluate(() => history.pushState(null, '', '/video/BV2/'));
  await settle(page);
  await page.click('#bl-tab-comments');
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 0);
  await page.click('#bl-tab-dm');
  assert.equal(await page.locator('#danmukuBox').evaluate(el => el.scrollTop), 0);
});

test('携带 #reply 锚点或 seek_rpid 进入有简介的视频时默认显示评论且不重置定位', async t => {
  const page = await fixture(t, pod, 'video/BV1/#reply123456');
  await page.evaluate(() => {
    const app = document.querySelector('#commentapp');
    app.insertAdjacentHTML('beforeend', '<div style="height:2000px">目标回复</div>');
  });
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  assert.equal(await page.isVisible('#commentapp'), true);
  await page.locator('#commentapp').evaluate(el => { el.scrollTop = 420; });
  await screen(page, 'wide');
  await screen(page, 'normal');
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 420);

  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/?seek_rpid=999');
    // 模拟站点已在这一帧完成新回复的定位。
    document.querySelector('#commentapp').scrollTop = 615;
  });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), true);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 615);

  await page.evaluate(() => history.pushState(null, '', '/video/BV3/'));
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-info'), true);
});

test('无参播单入口后续补齐首条 bvid 时保留已选标签与收起的队列，切到下一条才重开', async t => {
  const page = await setup(t, queue, 'list/watchlater');
  await page.click('#bl-tab-comments');
  assert.equal(await page.isVisible('.action-list-body'), false);
  assert.equal(await page.isVisible('#commentapp'), true);

  await page.evaluate(() => history.replaceState(null, '', '/list/watchlater?bvid=BV1&oid=101'));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), false);
  assert.equal(await page.isVisible('#commentapp'), true);

  await page.evaluate(() => history.pushState(null, '', '/list/watchlater?bvid=BV2&oid=102'));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
  assert.equal(await page.isVisible('.bl-panel:not([hidden])'), false);
});

test('评论入口只接受有效数字 ID，手动切换后不被仍在地址栏的锚点抢回', async t => {
  const page = await setup(t, pod, 'video/BV1/#reply123abc');
  assert.equal(await page.isVisible('#bl-panel-info'), true);
  for (const url of ['?seek_rpid=', '?seek_rpid=bad', '?seek_rpid=0', '#reply0']) {
    await page.evaluate(url => history.replaceState(null, '', '/video/BV1/' + url), url);
    await settle(page);
    assert.equal(await page.isVisible('#bl-panel-info'), true);
  }
  await page.evaluate(() => { location.hash = 'reply123'; });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), true);
  await page.click('#bl-tab-videos');
  await page.evaluate(() => document.body.append(document.createElement('i')));
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-videos'), true);
});

test('评论链接进入播单时先显示评论，用户仍能展开队列，普通下一项按默认显示', async t => {
  const page = await setup(t, queue, 'list/1?bvid=BV1&seek_rpid=123');
  assert.equal(await page.isVisible('#commentapp'), true);
  await page.click('.action-list-header .bl-fold');
  await page.evaluate(() => document.body.append(document.createElement('i')));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
  await page.click('#bl-tab-videos');
  await page.evaluate(() => history.pushState(null, '', '/list/1?bvid=BV2'));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
});

test('无参播单分两步补齐同一条 oid、bvid 后保留手动选择，不套用到其他项', async t => {
  const page = await setup(t, queue, 'list/1');
  await page.click('#bl-tab-videos');
  for (const query of ['?oid=101', '?oid=101&bvid=BV1', '?bvid=BV1']) {
    await page.evaluate(q => history.replaceState(null, '', q), query);
    await settle(page);
    assert.equal(await page.isVisible('#bl-panel-videos'), true);
  }
  await page.evaluate(() => history.pushState(null, '', '?oid=102&bvid=BV2'));
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
});

test('右栏外壳被替换时保留当前简介滚动位置，换视频后清除', async t => {
  const page = await setup(t);
  await page.locator('.basic-desc-info').evaluate(el => {
    el.insertAdjacentHTML('beforeend', '<div style="height:2400px">长简介</div>');
  });
  await settle(page);
  await page.locator('#bl-panel-info').evaluate(el => { el.scrollTop = 375; });
  await settle(page);
  await page.locator('.right-container-inner').evaluate(el => el.replaceWith(el.cloneNode(false)));
  await settle(page);
  assert.equal(await page.locator('#bl-panel-info').evaluate(el => el.scrollTop), 375);
  await page.evaluate(() => history.pushState(null, '', '/video/BV2/'));
  await settle(page);
  assert.equal(await page.locator('#bl-panel-info').evaluate(el => el.scrollTop), 0);
});

test('停留在弹幕标签时辅助区异步挂载折叠头或换视频复用折叠头均自动展开，且忽略逐帧弹幕行', async t => {
  const page = await setup(t);
  await page.locator('#danmukuBox').evaluate(box => {
    box.innerHTML = '<div class="danmaku-wrap"><div class="bpx-player-auxiliary"></div></div>';
  });
  await page.click('#bl-tab-dm');
  await settle(page);

  await page.evaluate(() => {
    window.__dmClicks = 0;
    const aux = document.querySelector('.bpx-player-auxiliary');
    aux.innerHTML = '<div class="bui-collapse-wrap bui-collapse-wrap-folded">' +
      '<div class="bui-collapse-header">弹幕列表</div><div class="bui-collapse-body"></div></div>';
    const header = aux.querySelector('.bui-collapse-header');
    header.addEventListener('click', () => {
      window.__dmClicks++;
      header.closest('.bui-collapse-wrap').classList.remove('bui-collapse-wrap-folded');
    });
  });
  await settle(page);
  assert.equal(await page.evaluate(() => window.__dmClicks), 1);

  // 同视频内用户手动折叠且辅助区不断追加弹幕行时，不触发重排或强行重开。
  await page.evaluate(() => {
    document.querySelector('.bui-collapse-wrap').classList.add('bui-collapse-wrap-folded');
    window.__renders = 0;
    new MutationObserver(() => window.__renders++).observe(
      document.getElementById('bl-tab-dm'), { attributeFilter: ['aria-selected'] });
    document.querySelector('.bui-collapse-body').insertAdjacentHTML('beforeend', '<div class="dm-row">弹幕</div>');
  });
  await settle(page);
  assert.equal(await page.evaluate(() => window.__dmClicks), 1);
  assert.equal(await page.evaluate(() => window.__renders), 0);

  // 切换到新视频并打开弹幕标签时，即使复用同一折叠头节点也会重新自动展开一次。
  await page.evaluate(() => history.pushState(null, '', '/video/BV2/'));
  await settle(page);
  await page.click('#bl-tab-dm');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__dmClicks), 2);
});

test('新版充电按钮仅异步切换类名时移入更多菜单，失活或退出普通模式后还原', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const left = document.querySelector('.left-container');
    left.insertAdjacentHTML('beforeend', `
      <div class="up-panel-container"><div class="new-charge-btn">充电</div></div>
      <div class="video-toolbar-container">
        <div class="video-toolbar-right">
          <div class="video-watchlater">稍后再看</div>
          <div class="video-tool-more"><span class="video-tool-more-icon" aria-describedby="more-pop"></span></div>
        </div>
      </div>`);
    document.body.insertAdjacentHTML('beforeend', '<div id="more-pop"><div class="video-tool-more-dropdown"></div></div>');
  });
  await settle(page);
  assert.equal(await page.locator('#more-pop .new-charge-btn').count(), 0);
  assert.equal(await page.locator('.up-panel-container > .new-charge-btn').count(), 1);

  await page.locator('.new-charge-btn').evaluate(el => el.classList.add('charge-btn-loaded'));
  await settle(page);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('#more-pop .video-tool-more-dropdown > *')].map(el => el.textContent));
  assert.deepEqual(order, ['充电', '稍后再看']);

  await page.locator('.new-charge-btn').evaluate(el => el.classList.remove('charge-btn-loaded'));
  await settle(page);
  assert.equal(await page.locator('#more-pop .new-charge-btn').count(), 0);
  assert.equal(await page.locator('.up-panel-container > .new-charge-btn').count(), 1);

  await page.locator('.new-charge-btn').evaluate(el => el.classList.add('charge-btn-loaded'));
  await settle(page);
  assert.equal(await page.locator('#more-pop .new-charge-btn').count(), 1);
  await screen(page, 'wide');
  assert.equal(await page.locator('.up-panel-container > .new-charge-btn').count(), 1);
});

test('无关辅助区或隐藏的弹幕列表插入折叠头时不重排，打开弹幕后才展开', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div class="bpx-player-auxiliary"></div>');
    document.querySelector('#danmukuBox').innerHTML = '<div class="bpx-player-auxiliary"></div>';
  });
  await settle(page);
  await page.evaluate(() => {
    window.renders = 0;
    new MutationObserver(() => renders++).observe(
      document.getElementById('bl-tab-dm'), { attributeFilter:['aria-selected'] });
    for (const aux of document.querySelectorAll('.bpx-player-auxiliary')) {
      aux.innerHTML = '<div class="bui-collapse-wrap-folded"><div class="bui-collapse-header"></div></div>';
      aux.addEventListener('click', () => aux.classList.add('clicked'));
    }
  });
  await settle(page);
  assert.equal(await page.evaluate(() => renders), 0);
  assert.equal(await page.locator('.clicked').count(), 0);
  await page.click('#bl-tab-dm');
  assert.equal(await page.locator('#danmukuBox .clicked').count(), 1);
  assert.equal(await page.locator('.clicked').count(), 1);
});

test('手动收起弹幕后同视频往返宽屏不重开，替换折叠头时自动展开新列表', async t => {
  const page = await setup(t);
  await page.locator('#danmukuBox').evaluate(box => {
    window.clicks = 0;
    box.innerHTML = '<div class="bpx-player-auxiliary"><div class="bui-collapse-wrap-folded">' +
      '<div class="bui-collapse-header"></div></div></div>';
    box.addEventListener('click', e => {
      clicks++;
      e.target.parentNode.classList.toggle('bui-collapse-wrap-folded');
    });
  });
  await page.click('#bl-tab-dm');
  await page.locator('.bui-collapse-header').evaluate(el => el.click());
  assert.equal(await page.evaluate(() => clicks), 2);
  await screen(page, 'wide');
  await screen(page, 'normal');
  assert.equal(await page.evaluate(() => clicks), 2);
  await page.locator('.bui-collapse-header').evaluate(el => el.replaceWith(el.cloneNode()));
  await settle(page);
  assert.equal(await page.evaluate(() => clicks), 3);
});

test('更多菜单已有同名原生节点时只监听并归还从 UP 栏移入的充电按钮', async t => {
  const page = await setup(t);
  await page.locator('.left-container').evaluate(left => {
    left.insertAdjacentHTML('beforeend', `
      <div class="up-panel-container"><div id="up-charge" class="new-charge-btn">UP 充电</div></div>
      <div class="video-toolbar-container"><div class="video-toolbar-right">
        <div class="video-tool-more-icon" aria-describedby="more"></div>
      </div></div>`);
    document.body.insertAdjacentHTML('beforeend', `
      <div id="more"><div class="video-tool-more-dropdown">
        <div id="native-charge" class="new-charge-btn"></div>
      </div></div>`);
  });
  await settle(page);
  await page.locator('#up-charge').evaluate(el => el.classList.add('charge-btn-loaded'));
  await settle(page);
  assert.equal(await page.locator('#more #up-charge').count(), 1);
  await page.locator('#up-charge').evaluate(el => { el.className = 'default-btn'; });
  await settle(page);
  assert.equal(await page.locator('.up-panel-container #up-charge').count(), 1);
  await screen(page, 'wide');
  assert.equal(await page.locator('#more #native-charge').count(), 1);
});

test('站点启用平滑滚动时，展开长合集仍立即显示当前集且不干扰随后手动滚动', async t => {
  const page = await setup(t);
  const result = await page.evaluate(() => {
    const body = document.querySelector('.video-pod__body');
    body.style.scrollBehavior = 'smooth';
    document.querySelector('.video-pod .bl-fold').click();
    const visible = body.querySelector('.active').getBoundingClientRect().bottom <=
      body.getBoundingClientRect().bottom + 1;
    body.scrollTo({top:100, behavior:'instant'});
    document.body.append(document.createElement('i'));
    return visible;
  });
  assert.ok(result);
  await settle(page);
  assert.equal(await page.locator('.video-pod__body').evaluate(el => el.scrollTop), 100);
});

async function installLazyComments(page, initialCount) {
  await page.evaluate(initial => {
    window.pageLoads = 0;
    const host = document.querySelector('#commentapp bili-comments');
    const root = host.attachShadow({ mode: 'open' });
    let lazyIO, pagerIO;
    window.loadLazyComments = count => {
      lazyIO?.disconnect();
      pagerIO?.disconnect();
      root.innerHTML = '<div style="height:160px">加载中</div><div class="trigger" style="height:40px"></div>';
      lazyIO = new IntersectionObserver(entries => {
        if (!entries[0].isIntersecting) return;
        lazyIO.disconnect();
        const header = document.createElement('bili-comments-header-renderer');
        header.attachShadow({ mode: 'open' }).innerHTML = `<span id="count">${count}</span>`;
        const feed = document.createElement('div');
        feed.style.height = '1200px';
        feed.textContent = '评论列表';
        const trigger = document.createElement('div');
        trigger.className = 'trigger';
        trigger.style.height = '40px';
        root.replaceChildren(header, feed, trigger);
        pagerIO = new IntersectionObserver(items => {
          if (items[0].isIntersecting) window.pageLoads++;
        });
        pagerIO.observe(trigger);
      });
      lazyIO.observe(host);
    };
    window.loadLazyComments(initial);
  }, initialCount);
}

test('默认简介标签下首屏和 SPA 切换视频均自动显示评论数，不误触发翻页且退出后恢复交互', async t => {
  const page = await fixture(t);
  await installLazyComments(page, '12345');
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  await page.waitForFunction(() => document.getElementById('bl-tab-comments').textContent === '评论 1.2万', null, { timeout: 1000 });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), false);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.inert), true);
  assert.equal(await page.locator('#commentapp').evaluate(el => getComputedStyle(el).overflowY), 'auto');
  assert.equal(await page.evaluate(() => window.pageLoads), 0);

  await page.click('#bl-tab-comments');
  assert.equal(await page.isVisible('#commentapp'), true);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.inert), false);
  await page.locator('#commentapp').evaluate(el => { el.scrollTop = 300; });

  await page.click('#bl-tab-info');
  await page.setViewportSize({ width: 960, height: 720 });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div style="height:1200px"></div>');
    scrollTo(0, 600);
  });
  await settle(page);
  assert.ok(await page.evaluate(() => scrollY > 0));

  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    window.loadLazyComments('567');
  });
  await page.waitForFunction(() => document.getElementById('bl-tab-comments').textContent === '评论 567', null, { timeout: 1000 });
  await settle(page);
  assert.equal(await page.isVisible('#commentapp'), false);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.inert), true);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 0);
  assert.equal(await page.evaluate(() => window.pageLoads), 0);

  await screen(page, 'wide');
  assert.equal(await page.locator('#commentapp').evaluate(el => el.inert), false);
});

test('播单默认展开队列时仍自动显示评论数，切到下一项后自动更新', async t => {
  const page = await fixture(t, queue);
  await installLazyComments(page, '88');
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  await page.waitForFunction(() => document.getElementById('bl-tab-comments').textContent === '评论 88', null, { timeout: 1000 });
  await settle(page);
  assert.equal(await page.isVisible('.action-list-body'), true);
  assert.equal(await page.isVisible('#commentapp'), false);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.inert), true);
  assert.equal(await page.evaluate(() => window.pageLoads), 0);

  await page.evaluate(() => {
    history.pushState(null, '', '?bvid=BV2');
    window.loadLazyComments('321');
  });
  await page.waitForFunction(() => document.getElementById('bl-tab-comments').textContent === '评论 321', null, { timeout: 1000 });
  await settle(page);
  assert.equal(await page.evaluate(() => window.pageLoads), 0);
});

test('复用 video-info-meta 后再次整体重建信息栏时不遗留重复旧数据', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    const info = document.createElement('div');
    info.className = 'video-info-container';
    info.append(document.querySelector('.video-info-meta'));
    document.querySelector('.video-info-container').replaceWith(info);
  });
  await settle(page);
  await page.locator('.video-info-container').evaluate(el => {
    el.outerHTML = '<div class="video-info-container"><div class="video-info-meta">' +
      '<div class="video-info-detail-list"><span class="view">最新播放量</span></div></div></div>';
  });
  await settle(page);
  assert.deepEqual(await page.locator('.bl-meta .view').allTextContents(), ['最新播放量']);
  await screen(page, 'wide');
  assert.deepEqual(await page.locator('.video-info-container .view').allTextContents(), ['最新播放量']);
});

test('缺少 rcmd-tab 时迁移 recommend-list-v1，且右栏未迁移节点不插在标签栏上方', async t => {
  const page = await setup(t);
  await page.locator('.right-container-inner').evaluate(side => {
    side.insertAdjacentHTML('afterbegin',
      '<div class="unmoved-card" style="height:60px">其他卡片</div><div class="recommend-list-v1">推荐内容</div>');
  });
  await settle(page);
  assert.equal(await page.locator('#bl-panel-videos .recommend-list-v1').count(), 1);
  const positions = await page.evaluate(() => ({
    tabsTop: document.querySelector('.bl-tabs').getBoundingClientRect().top,
    cardTop: document.querySelector('.unmoved-card').getBoundingClientRect().top
  }));
  assert.ok(positions.cardTop >= positions.tabsTop);
});

test('复用 bili-comments 切换视频后重置线程监听，隐藏时仅更新计数并注入评论头样式', async t => {
  const page = await setupComments(t);
  await page.click('#bl-tab-comments');
  assert.equal(await page.evaluate(() => main.firstChild.shadowRoot.adoptedStyleSheets.length), 1);

  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    const newHeader = document.createElement('bili-comments-header-renderer');
    newHeader.attachShadow({ mode: 'open' }).innerHTML = '<span id="count">200</span>';
    const newThread = makeThread();
    const commentsRoot = document.querySelector('#commentapp bili-comments').shadowRoot;
    commentsRoot.replaceChildren(newHeader, newThread);
    window.newHeader = newHeader;
    window.newThread = newThread;
  });
  await settle(page);
  assert.equal(await page.isVisible('#bl-panel-info'), true);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 200');
  assert.equal(await page.evaluate(() => newHeader.shadowRoot.adoptedStyleSheets.length), 1);
  assert.equal(await page.evaluate(() =>
    newThread.shadowRoot.firstChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 0);

  await page.click('#bl-tab-comments');
  assert.equal(await page.evaluate(() =>
    newThread.shadowRoot.firstChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 1);
});

test('root 行内样式被重写时无需 resize 事件即自愈，顶部新增横幅后同步更新高度与发送栏对齐', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  const before = await page.evaluate(() => {
    const root = document.querySelector('[data-bl-layout]');
    return {
      width: root.style.getPropertyValue('--bl-width'),
      height: parseFloat(root.style.getPropertyValue('--bl-height'))
    };
  });
  await page.evaluate(() => {
    document.querySelector('[data-bl-layout]').style.cssText = 'color: red';
  });
  await settle(page);
  assert.equal(await page.locator('[data-bl-layout]').evaluate(el => el.style.getPropertyValue('--bl-width')), before.width);

  await page.evaluate(() => {
    const app = document.getElementById('app');
    app.insertAdjacentHTML('afterbegin', '<div class="top-banner" style="height:100px"></div>');
  });
  await settle(page);
  const after = await page.evaluate(() => {
    const root = document.querySelector('[data-bl-layout]');
    const slot = document.querySelector('.bl-send-slot').getBoundingClientRect();
    const send = document.querySelector('.bpx-player-sending-area').getBoundingClientRect();
    return {
      height: parseFloat(root.style.getPropertyValue('--bl-height')),
      delta: Math.abs(slot.top - send.top)
    };
  });
  assert.ok(after.height < before.height);
  assert.ok(after.delta < 1);

  await screen(page, 'wide');
  assert.equal(await page.locator('#mirror-vdcon').evaluate(el => el.style.color), 'red');
});

test('评论和弹幕模式下不把左栏锁进低 z-index 层叠上下文，评论浮层单独抬高', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-comments');
  assert.equal(await page.locator('[data-bl-left]').evaluate(el => getComputedStyle(el).zIndex), 'auto');
  assert.equal(await page.locator('#commentapp').evaluate(el => getComputedStyle(el).zIndex), '3');
  await page.click('#bl-tab-dm');
  await screen(page, 'mini');
  assert.equal(await page.locator('[data-bl-left]').evaluate(el => getComputedStyle(el).zIndex), 'auto');
  assert.equal(await page.locator('#playerWrap').evaluate(el => getComputedStyle(el).zIndex), 'auto');
});

test('弹幕发送栏同步实际高度到占位槽，窄右栏下设置弹窗不溢出视口右边界', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 1080, height: 800 });
  await page.evaluate(() => {
    const send = document.querySelector('.bpx-player-sending-area');
    send.innerHTML = '<div style="height:104px">发送栏内容</div>' +
      '<div class="bpx-player-dm-setting" style="position:relative;margin-left:36px">' +
      '<div class="bpx-player-dm-setting-wrap" style="position:absolute;width:400px;height:120px">弹幕设置</div></div>';
  });
  await page.click('#bl-tab-dm');
  await settle(page);
  const state = await page.evaluate(() => {
    const slot = document.querySelector('.bl-send-slot').getBoundingClientRect();
    const wrap = document.querySelector('.bpx-player-dm-setting-wrap').getBoundingClientRect();
    return { slotHeight: Math.round(slot.height), wrapRight: wrap.right, viewportWidth: innerWidth };
  });
  assert.equal(state.slotHeight, 104);
  assert.ok(state.wrapRight <= state.viewportWidth + 1);
});

test('弹幕发送栏打开后内容自行变高，列表随之下移', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-dm');
  await settle(page);
  await page.locator('.bpx-player-sending-area').evaluate(el => { el.style.minHeight = '126px'; });
  await settle(page);
  const gap = await page.evaluate(() => document.querySelector('#danmukuBox').getBoundingClientRect().top -
    document.querySelector('.bpx-player-sending-area').getBoundingClientRect().bottom);
  assert.equal(gap, 8);
});

test('展开时列表尚不可见，显示后自动定位一次，之后不抢回滚动位置', async t => {
  const page = await setup(t, pod, 'video/BV1/');
  await page.locator('.video-pod__body').evaluate(el => { el.style.display = 'none'; });
  await page.click('.bl-fold');
  await settle(page);
  await page.locator('.video-pod__body').evaluate(el => { el.style.display = ''; });
  await settle(page);
  const podBody = page.locator('.video-pod__body');
  assert.ok(await podBody.evaluate(el => el.scrollTop > 0));
  await podBody.evaluate(el => { el.scrollTop = 100; el.style.setProperty('max-height','180px','important'); });
  await settle(page);
  assert.equal(await podBody.evaluate(el => el.scrollTop), 100);
});

test('原生播单带伸展动画时，首屏按最终高度定位，退出后恢复动画', async t => {
  const rows = '<div class="action-list-item-wrap" style="height:800px"></div>';
  const page = await fixture(t, queue.replace('<div class="action-list">', '$&' + rows)
    .replace('<div class="action-list-item-wrap"><div class="main">', rows + '$&'), 'list/1?bvid=BV1');
  await page.addStyleTag({ content: '.action-list-body { flex:0 1 0; transition:all 0.3s }' });
  await settle(page);
  await loadScript(page);
  await page.waitForSelector('.bl-tabs');
  await settle(page);
  const list = page.locator('.action-list');
  assert.ok(await list.evaluate(el => {
    const box = el.getBoundingClientRect();
    const row = el.querySelector('.multip-list-item-active').closest('.action-list-item-wrap').getBoundingClientRect();
    return box.height > 400 && row.top >= box.top && row.bottom <= box.bottom;
  }));
  await screen(page, 'wide');
  assert.equal(await page.locator('.action-list-body').evaluate(el => getComputedStyle(el).transitionDuration), '0.3s');
});

test('当前行有宽度但高度暂为零时等待一次，不循环触发布局', async t => {
  const page = await setup(t);
  const item = page.locator('.video-pod__body .active');
  await item.evaluate(el => {
    el.style.height = '0';
    window.resizeErrors = [];
    window.addEventListener('error', e => {
      if (e.message.includes('ResizeObserver')) window.resizeErrors.push(e.message);
    });
  });
  await page.click('.bl-fold');
  await settle(page);
  await item.evaluate(el => { el.style.height = ''; });
  await settle(page);
  assert.deepEqual(await page.evaluate(() => window.resizeErrors), []);
  assert.ok(await page.locator('.video-pod__body').evaluate(el => el.scrollTop > 0));
});

test('零高度滚动容器不覆盖位置，导航未同步前折叠按钮仍生效', async t => {
  const page = await setup(t);
  await page.locator('.basic-desc-info').evaluate(el => {
    el.insertAdjacentHTML('beforeend', '<div style="height:2400px">长简介</div>');
  });
  await settle(page);
  await page.locator('#bl-panel-info').evaluate(el => { el.scrollTop = 320; });
  await settle(page);
  await page.locator('#bl-panel-info').evaluate(el => { el.style.display = 'none'; });
  await screen(page, 'wide');
  await screen(page, 'normal');
  assert.equal(await page.locator('#bl-panel-info').evaluate(el => el.scrollTop), 320);

  await page.evaluate(() => {
    history.pushState(null, '', '/video/BV2/');
    document.querySelector('.video-pod__header a').href = '/collection?sid=2';
    document.querySelector('.bl-fold').click();
  });
  await settle(page);
  assert.equal(await page.isVisible('.video-pod__body'), true);
});

test('站点开启平滑滚动时，恢复评论位置立即完成，不干扰紧接着的滚动', async t => {
  const page = await setup(t);
  await page.click('#bl-tab-comments');
  await page.locator('#commentapp').evaluate(el => {
    el.insertAdjacentHTML('beforeend', '<div style="height:2600px"></div>');
    el.style.scrollBehavior = 'smooth';
    el.scrollTo({top:600, behavior:'instant'});
  });
  await screen(page, 'wide');
  await screen(page, 'normal');
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 600);
  await page.locator('#commentapp').evaluate(el => el.scrollTo({top:200, behavior:'instant'}));
  await settle(page);
  assert.equal(await page.locator('#commentapp').evaluate(el => el.scrollTop), 200);
});

// 用 node --test tests/layout.test.cjs 运行。只加载本地脚本，不访问 B 站。
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require('playwright');

let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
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

async function setup(t, sidebar = pod, path = sidebar === queue ? 'list/1?bvid=BV1' : 'video/BV1/') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  page.setDefaultTimeout(2500);
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: `
    <!doctype html><meta charset="utf-8">
    <div id="mirror-vdcon">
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
    </div>` }));
  await page.goto('https://layout.test/' + path);
  await page.evaluate(() => {
    window.GM_getValue = (_, value) => value;
    window.GM_setValue = () => {};
    window.GM_registerMenuCommand = (_, fn) => { window.toggleDefault = fn; return 1; };
  });
  await page.addScriptTag({ path: join(__dirname, '..', 'BiliBili-Layout.user.js') });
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

async function setupComments(t) {
  const page = await setup(t);
  await page.evaluate(() => {
    function makeActions() {
      const el = document.createElement('bili-comment-action-buttons-renderer');
      el.attachShadow({ mode: 'open' }).innerHTML = '<div id="pubdate">1小时前</div><button id="like">赞</button>';
      return el;
    }
    function makeReply() {
      const el = document.createElement('bili-comment-reply-renderer');
      el.attachShadow({ mode: 'open' }).append(makeActions());
      return el;
    }
    function makeThread() {
      const thread = document.createElement('bili-comment-thread-renderer');
      const sr = thread.attachShadow({ mode: 'open' });
      const main = document.createElement('bili-comment-renderer');
      main.attachShadow({ mode: 'open' }).append(makeActions());
      const replies = document.createElement('bili-comment-replies-renderer');
      replies.attachShadow({ mode: 'open' }).append(makeReply());
      sr.append(main, replies);
      return thread;
    }
    window.__makeActions = makeActions;
    window.__makeThread = makeThread;
    window.__makeReply = makeReply;
    const host = document.querySelector('#commentapp bili-comments');
    const sr = host.attachShadow({ mode: 'open' });
    const header = document.createElement('bili-comments-header-renderer');
    header.attachShadow({ mode: 'open' }).innerHTML = '<span id="count">88</span>';
    const feed = document.createElement('div');
    feed.id = 'feed';
    feed.append(makeThread());
    sr.append(header, feed);
    window.feed = feed;
    window.header = header;
    window.main = feed.firstChild.shadowRoot.querySelector('bili-comment-renderer').shadowRoot;
    window.replies = feed.firstChild.shadowRoot.querySelector('bili-comment-replies-renderer').shadowRoot;
    window.reply = window.replies.firstChild.shadowRoot;
    // 触发一次普通 DOM 变化让初次挂载的 ShadowRoot 进入观察。
    document.body.append(document.createElement('i'));
  });
  await settle(page);
  return page;
}

test('评论计数与动态加载的评论/回复无需等待轮询即刻注入样式', async t => {
  const page = await setupComments(t);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 88');

  // 即使评论标签隐藏，#count 文本更新也应立刻反映在标签上。
  await page.evaluate(() => {
    const header = document.querySelector('#commentapp bili-comments').shadowRoot
      .querySelector('bili-comments-header-renderer');
    header.shadowRoot.querySelector('#count').textContent = '12345';
  });
  await settle(page);
  assert.equal(await page.innerText('#bl-tab-comments'), '评论 1.2万');

  // 切到评论标签后，头部、主评与已有回复均应注入样式表。
  await page.click('#bl-tab-comments');
  await settle(page);
  const initialStyled = await page.evaluate(() => {
    const sr = document.querySelector('#commentapp bili-comments').shadowRoot;
    const header = sr.querySelector('bili-comments-header-renderer');
    const thread = sr.querySelector('bili-comment-thread-renderer').shadowRoot;
    const mainAct = thread.querySelector('bili-comment-renderer').shadowRoot.querySelector('bili-comment-action-buttons-renderer');
    const replyAct = thread.querySelector('bili-comment-replies-renderer').shadowRoot
      .querySelector('bili-comment-reply-renderer').shadowRoot.querySelector('bili-comment-action-buttons-renderer');
    return [header, mainAct, replyAct].every(el => el.shadowRoot.adoptedStyleSheets.length === 1);
  });
  assert.equal(initialStyled, true);

  // 动态追加新楼层与新楼中楼回复时，不等待 1.5s 定时器即刻生效。
  await page.evaluate(() => {
    const sr = document.querySelector('#commentapp bili-comments').shadowRoot;
    sr.querySelector('#feed').append(window.__makeThread());
    sr.querySelector('bili-comment-thread-renderer').shadowRoot
      .querySelector('bili-comment-replies-renderer').shadowRoot.append(window.__makeReply());
  });
  await settle(page);
  const dynamicStyled = await page.evaluate(() => {
    const sr = document.querySelector('#commentapp bili-comments').shadowRoot;
    const threads = [...sr.querySelectorAll('bili-comment-thread-renderer')];
    const newMainAct = threads[1].shadowRoot.querySelector('bili-comment-renderer').shadowRoot
      .querySelector('bili-comment-action-buttons-renderer');
    const replies = [...threads[0].shadowRoot.querySelector('bili-comment-replies-renderer').shadowRoot
      .querySelectorAll('bili-comment-reply-renderer')];
    const newReplyAct = replies[1].shadowRoot.querySelector('bili-comment-action-buttons-renderer');
    return newMainAct.shadowRoot.adoptedStyleSheets.length === 1 &&
      newReplyAct.shadowRoot.adoptedStyleSheets.length === 1;
  });
  assert.equal(dynamicStyled, true);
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
    main.replaceChildren(__makeActions());
    const wrapper = document.createElement('div');
    wrapper.append(__makeActions());
    reply.replaceChildren(wrapper);
  });
  await settle(page);
  const styles = () => page.evaluate(() => [main, reply].map(sr =>
    sr.querySelector('bili-comment-action-buttons-renderer').shadowRoot.adoptedStyleSheets.length));
  assert.deepEqual(await styles(), [1, 1]);
  await page.click('#bl-tab-info');
  await page.evaluate(() => { main.replaceChildren(__makeActions()); });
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
    main.replaceChildren(__makeActions());
    replies.append(__makeReply());
  });
  await settle(page);
  assert.deepEqual(await page.evaluate(() => [main, replies.lastChild.shadowRoot]
    .map(sr => sr.firstChild.shadowRoot.adoptedStyleSheets.length)), [1, 1]);
  await screen(page, 'wide');
  await page.evaluate(() => { replies.append(__makeReply()); });
  await settle(page);
  assert.equal(await page.evaluate(() =>
    replies.lastChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 0);
  await screen(page, 'normal');
  assert.equal(await page.evaluate(() =>
    replies.lastChild.shadowRoot.firstChild.shadowRoot.adoptedStyleSheets.length), 1);
});

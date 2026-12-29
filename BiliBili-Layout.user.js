// ==UserScript==
// @name         BiliBili Layout · 双栏播放页
// @namespace    local.bilibili.layout
// @version      1.0.13
// @author       baozi-jpg
// @license      MIT
// @homepageURL  https://github.com/baozi-jpg/bilibili-layout
// @supportURL   https://github.com/baozi-jpg/bilibili-layout/issues
// @updateURL    https://github.com/baozi-jpg/bilibili-layout/releases/latest/download/BiliBili-Layout.user.js
// @downloadURL  https://github.com/baozi-jpg/bilibili-layout/releases/latest/download/BiliBili-Layout.user.js
// @description  放大原生播放器，右栏切换简介、评论、推荐、弹幕和播放队列
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/list/*
// @match        https://www.bilibili.com/medialist/play/*
// @match        https://www.bilibili.com/watchlater/*
// @run-at       document-idle
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

/*
MIT License

Copyright (c) 2026 baozi-jpg

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(() => {
  'use strict';
  if (document.getElementById('bl-style')) return;
  const style = document.createElement('style');
  style.id = 'bl-style';
  style.textContent = `
body[data-bl-active] #app { min-width:0 !important }
#mirror-vdcon[data-bl-layout] {
  --ink:var(--text1,#18191c); --muted:var(--text2,#61666d);
  --paper:var(--bg1,#fff); --soft:var(--graph_bg_regular,#f5f5f5);
  --line:var(--line_regular,#ddd); --accent:var(--brand_blue,#00aeec);
  display:grid !important; grid-template-columns:minmax(0,1fr) var(--bl-side);
  gap:var(--bl-gap); align-items:start; box-sizing:border-box;
  width:var(--bl-width) !important; max-width:100% !important; min-width:0 !important;
  padding:12px 0 !important; margin:0 auto !important;

  & :is(.left-container,.playlist-container--left,.right-container,.right-container-inner,.playlist-container--right) {
    position:relative !important; inset:auto !important; transform:none !important;
    min-width:0 !important; width:100% !important; margin:0 !important; padding:0 !important;
    max-width:none !important; box-sizing:border-box;
  }
  & [data-bl-left] {
    display:grid; grid-template-columns:minmax(0,1fr) max-content;
    align-items:center; align-content:start; height:auto !important;
    container-type:inline-size;
  }
  & [data-bl-left] > * { grid-column:1/-1; min-width:0 }
  & #playerWrap {
    order:-5; position:relative; margin:0 !important;
    width:100% !important; aspect-ratio:16/9; height:auto !important;
    border-radius:14px; overflow:clip;
  }
  & #bilibili-player-placeholder { display:none !important }
  & #bilibili-player {
    position:absolute !important; inset:0 !important; width:100% !important;
    height:100% !important; min-width:0 !important; margin:0 !important;
  }
  & .bpx-player-container[data-screen="normal"] .bpx-player-video-area {
    /* 先合成画面和黑底，再由外层裁圆角，避免边缘透出黑线。 */
    height:100% !important; mask-image:linear-gradient(black,black);
  }
  & .video-info-container {
    order:-4; height:auto !important; padding:0 !important; margin:7px 0 4px !important;
  }
  & :is(.video-info-title,.video-info-title-inner) { height:auto !important; margin:0 !important }
  & .video-title {
    font-size:clamp(17px,1.25vw,22px) !important; font-weight:700 !important;
    line-height:1.4 !important; color:var(--ink); margin:0 !important;
    overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-indent:0 !important;
  }
  & [data-bl-left] > .up-panel-container { grid-column:1; order:-3; height:auto !important; margin:0 }
  & .up-info-container {
    height:auto !important; padding:0 !important; margin:0 !important;
    display:flex; align-items:center; gap:10px;
  }
  & .up-info--left { margin:0 !important; flex-shrink:0 }
  /* 原生挂件外框为 80px，连同头像一起缩至普通头像的 48px。 */
  & .up-info--left .up-avatar-wrap.has-pendant { zoom:.6 }
  & .up-info--right {
    display:flex !important; align-items:center; flex:1; min-width:0;
    gap:14px; overflow:visible; height:auto; margin:0 !important;
  }
  & .up-info__detail { min-width:0; height:auto !important; flex:0 1 auto }
  & .up-detail, & .up-detail-top { width:auto !important; min-width:0; margin:0 !important }
  & .up-name { color:var(--ink) !important; font-weight:600; max-width:100% !important; white-space:nowrap; text-overflow:ellipsis; overflow:hidden }
  & .up-description, & .send-msg { display:none !important }
  & .bl-fans { color:var(--muted); font-size:12px; line-height:18px }
  & .up-info__btn-panel, & .upinfo-btn-panel { margin:0 !important; width:auto !important; flex:none }
  & .follow-btn {
    width:auto !important; min-width:68px; padding:0 12px; border-radius:20px !important;
    height:34px !important; margin:0 !important;
  }
  & .follow-btn.not-follow { color:var(--paper) !important; background:var(--ink) !important }
  & .up-info--right:has(.bl-fans) .not-follow .follow-btn-inner { font-size:0 !important }
  & .up-info--right:has(.bl-fans) .not-follow .follow-btn-inner::after { content:'关注'; font-size:14px }

  & .members-info-container:has(> .membersinfo-normal) { padding:0 }
  & .membersinfo-normal {
    display:flex; align-items:flex-start; gap:10px;
    & > .header {
      flex:none; height:36px; line-height:36px; margin-top:6px;
      padding:0 10px; font-size:14px; white-space:nowrap;
    }
    & .fold-btn { margin-left:6px }
    & > .container {
      flex:1; min-width:0; flex-wrap:nowrap; padding:0; overflow-x:auto;
      max-height:none !important; scrollbar-width:thin;
    }
    /* 原生折叠高度按竖排卡片计算。沿用站点的展开按钮和状态。 */
    & > .header.can-pointer + .container { flex-wrap:wrap; overflow:hidden }
    & > .header:has(.fold-btn.unfold) + .container { max-height:48px !important }
    & .membersinfo-upcard-wrap { flex:0 1 148px; min-width:110px; padding:0 }
    & .membersinfo-upcard { flex-direction:row; gap:8px; height:48px }
    & .avatar { flex:none }
    & .avatar .add-follow-btn { inset:auto -3px -3px auto }
    & .staff-info { min-width:0; margin:0; padding:0 6px 0 0; text-align:left }
  }

  & [data-bl-left] > .video-toolbar-container {
    order:-2; grid-column:2; display:flex; align-items:center; width:auto !important;
    height:auto !important; margin:0 !important; padding:0 !important; border:0 !important;
  }
  @container (width > 740px) {
    & [data-bl-left]:has(.membersinfo-normal) > .video-toolbar-container {
      align-self:start; margin-top:6px !important;
    }
  }
  & :is(.video-toolbar-container,.video-toolbar-left-main,.video-toolbar-right) { gap:7px }
  & :is(.video-toolbar-left,.video-toolbar-right,.video-toolbar-left-main,.toolbar-left-item-wrap) {
    width:auto !important; margin:0 !important; height:auto !important; padding:0 !important;
  }
  & .video-toolbar-container {
    --bl-pad:12px; --bl-icon:23px; --bl-icon-x:calc(var(--bl-pad) + var(--bl-icon) / 2);
  }
  & .video-toolbar-left-item, & .video-toolbar-right > .video-tool-more {
    display:flex; align-items:center; justify-content:center;
    width:auto !important; height:36px !important; min-width:36px; box-sizing:border-box;
    margin:0 !important; padding:0 var(--bl-pad) !important; background:var(--soft); border-radius:20px;
    font-size:13px; cursor:pointer; white-space:nowrap;
  }
  & :is(.video-toolbar-left-item,.video-toolbar-right > .video-tool-more):hover {
    background:color-mix(in srgb,var(--ink) 10%,var(--paper));
  }
  & .video-tool-more.video-toolbar-right-item { padding:0 !important }
  & .video-toolbar-left-item > .video-toolbar-item-icon, & .video-share > svg {
    width:var(--bl-icon) !important; height:var(--bl-icon) !important; flex:none;
  }
  /* 三连完成动画会先读取坐标再移到 body，和长按进度圈共用图标中心。 */
  & .toolbar-left-item-wrap :is(.ring-progress,.svga-center) {
    left:var(--bl-icon-x) !important; top:50% !important; translate:-50% -50%;
  }
  & .video-toolbar-left .selfdef-triple-anime { left:calc(var(--bl-icon-x) - 48px) }
  /* 计数悬停时切换为“点击复制”，留出四个字的空间，图标与文字一起居中。 */
  & .video-share { width:auto !important; min-width:83px; height:36px !important; justify-content:center }
  & .video-share-info { display:grid; place-items:center; width:auto !important; height:20px !important }
  & .video-share-info-text { position:static !important; grid-area:1/1; white-space:nowrap }
  & .video-toolbar-item-text { font-size:13px; line-height:20px }
  & .bl-meta {
    order:-1; display:flex; align-items:center; flex-wrap:wrap; padding:0 12px;
    border-radius:12px; margin:5px 0 0; background:var(--soft); min-height:35px;
    font-size:13px; color:var(--text3,#9499a0);
  }
  & .bl-extras :is(.video-info-meta,.video-info-detail-list,.video-tag-container,.tag-panel) {
    margin:0; padding:0; border:0; height:auto; max-height:none; overflow:visible;
    flex-wrap:wrap; row-gap:8px;
  }
  & .bl-extras .video-info-meta:has(.video-info-detail-list > *) { margin-top:12px }
  & .bl-extras .tag-panel { display:flex; gap:8px; margin-top:12px }
  & .bl-extras .tag { margin:0; height:auto; max-width:100% }
  & .bl-extras .not-btn-tag { display:block !important }
  & .bl-extras .tag:has(.show-more-btn), & .bl-extras .video-info-meta > .show-more { display:none !important }
  & .bl-extras :is(.tag-link,.tag-txt) {
    max-width:100%; box-sizing:border-box; white-space:normal; height:auto; overflow-wrap:anywhere;
  }
  & .bl-extras .activity-m-v1 .left { min-height:100px; height:auto }
  & .bl-extras .activity-m-v1 :is(.l-inside,.hinter-msg,.onlytip) { white-space:normal; height:auto }
  & [data-bl-side] {
    height:var(--bl-height) !important; min-height:0 !important; display:flex !important;
    flex-direction:column; align-items:stretch; color:var(--ink); pointer-events:auto !important;
  }
  & [data-bl-side] > :is(.video-pod,.action-list-container) {
    order:-4; margin:0 0 10px !important; border-radius:13px; flex:none;
    display:flex; flex-direction:column; min-height:0; box-sizing:border-box; height:auto !important;
  }
  & [data-bl-side] > .action-list-container { order:-6 }
  /* 原生播单会从零高度过渡，避免在动画第一帧按几像素的列表高度定位。 */
  & [data-bl-side] > .action-list-container .action-list-body { transition:none !important }
  & [data-bl-side] > .action-list-container[data-bl-open] { flex:1 1 0 !important; overflow:hidden }
  & [data-bl-side] > .video-pod:is([data-bl-open],:has(.video-pod__slide.popup-visible)) { max-height:50% !important; overflow:hidden }
  & [data-bl-open] :is(.action-list-body,.action-list-body-bottom,.action-list) {
    min-height:0; flex:1 1 0; height:auto !important; max-height:none !important;
  }
  & [data-bl-open] :is(.action-list-body,.action-list-body-bottom) { display:flex !important; flex-direction:column }
  & [data-bl-open] .action-list { overflow-y:auto; overscroll-behavior:contain }
  & [data-bl-open] .video-pod__body {
    flex:0 1 auto; min-height:0; height:auto !important; max-height:none !important;
    overflow-y:auto; overscroll-behavior:contain;
  }
  /* 分组菜单在合集内占位，避免浮到评论区。展开时优先给分组列表留空间。 */
  & .video-pod__slide.popup-visible {
    display:flex; flex-direction:column; height:auto; min-height:0;
  }
  & .video-pod__slide .slide-viewport { flex:none }
  & .video-pod__slide .pod-slide-more-panel {
    position:static; width:auto !important; padding:8px 10px 0 0; box-shadow:none;
    display:flex; flex-direction:column; overflow:hidden;
  }
  & .video-pod__slide .pod-slide-more-dropdown { overscroll-behavior:contain }
  & .video-pod:has(.video-pod__slide.popup-visible) .video-pod__body { flex-basis:0 }
  & [data-bl-side] > .video-pod:not([data-bl-open]) :is(.video-pod__body,.header-bottom),
  & [data-bl-side]:not([data-bl-parts]) > .action-list-container:not([data-bl-open]) .action-list-body,
  & [data-bl-side]:not([data-bl-parts]) .multip-list-item-inner:has(.multip-list-item-active) :is(.multip-list,.expand-btn),
  & [data-bl-side] .pod-expand-btn, & [data-bl-side] .list-expand-btn { display:none !important }
  & :is(.video-pod,.action-list-container):not([data-bl-open]),
  & :is(.video-pod__header,.action-list-header,.bl-sublist) { cursor:pointer }
  & .video-pod__header .header-bottom { cursor:auto }
  & .video-pod:not([data-bl-open]) .video-pod__header { height:auto !important; padding-block:14px }
  & :is(.video-pod__header .header-top,.action-list-header) { flex:none; align-items:center; gap:5px }
  & .bl-fold {
    border:none; color:var(--muted); cursor:pointer; background:transparent;
    width:30px; height:28px; flex:none; margin-left:auto; border-radius:12px;
  }
  & .bl-fold::after {
    content:''; display:inline-block; width:8px; height:8px; transform:translateY(-2px) rotate(45deg);
    border:solid currentColor; border-width:0 2px 2px 0;
  }
  & .bl-fold[aria-expanded=true]::after { transform:translateY(2px) rotate(225deg) }
  & .bl-fold:hover { background:var(--line) }
  & .bl-next {
    margin:-6px 0 10px; color:var(--muted); font-size:13px; line-height:24px;
    text-overflow:ellipsis; overflow:hidden; white-space:nowrap; padding-inline:12px; order:-5; flex:none;
  }
  & .bl-sublist {
    display:flex; order:-3; flex:none; margin-bottom:10px; padding:9px 16px;
    border-radius:12px; font-size:15px; font-weight:600; align-items:center; background:var(--soft);
  }
  & [data-bl-side][data-bl-parts] > .action-list-container { display:contents; }
  & [data-bl-parts] .action-list-header { order:-6; flex:none; background:var(--soft); padding-inline:16px; border-radius:12px; margin-bottom:8px }
  & [data-bl-parts] .action-list-body {
    /* 播单内的分 P 标题单独占 46px，另留 10px 间距。 */
    order:-2; display:block !important; height:auto !important; max-height:calc(50% - 56px) !important;
    box-sizing:border-box; min-height:0; flex:none; overflow:auto; overscroll-behavior:contain;
    margin:0 0 10px !important; padding:0 10px; background:var(--soft); border-radius:12px;
  }
  & [data-bl-parts] .action-list-body :is(.action-list-body-top,.split-line,.loading,.action-list-item-wrap:not(:has(.multip-list-item-active)),.multip-list-item-inner > .main) { display:none !important }
  /* 跨行拖选可能触发原生卡片折叠。仅在独立选集展开时覆盖其内联隐藏样式。 */
  & [data-bl-parts] .action-list-body .multip-list:has(.multip-list-item-active) { display:block !important }
  & [data-bl-parts] .action-list-body :is(.action-list-body-bottom,.action-list,.action-list-inner,.multip-list) {
    height:auto !important; max-height:none !important; overflow:visible; width:100%; margin:0;
  }
  & .bl-tabs {
    order:-1; display:flex; flex:none; background:var(--soft); border:1px solid var(--line);
    border-radius:13px 13px 0 0; overflow:hidden;
  }
  & [data-bl-side]:has(> .action-list-container[data-bl-open]) .bl-tabs { border-radius:13px }
  & .bl-tab {
    font-family:inherit; font-size:14px; font-weight:500; height:46px; color:var(--muted);
    cursor:pointer; flex:1; background:none; border:0; border-bottom:2px solid transparent;
    white-space:nowrap; padding:0 3px;
  }
  & .bl-tab:hover { background:color-mix(in srgb,var(--ink) 5%,transparent) }
  & .bl-tab[aria-selected=true] { color:var(--ink); font-weight:600; border-color:var(--accent); background:var(--paper) }
  & .bl-tab:focus-visible { outline:2px solid var(--accent); outline-offset:-3px }
  & .bl-panel {
    order:-1; overflow:auto; overscroll-behavior:contain; flex:1; min-height:0; padding:14px;
    background:var(--paper); border:1px solid var(--line); border-top:none; border-radius:0 0 13px 13px;
    scrollbar-width:thin; overflow-wrap:anywhere;
  }
  & .bl-panel[hidden], & .bl-next[hidden], & .bl-sublist[hidden] { display:none !important }
  & .bl-panel :is(.video-desc-container,.basic-desc-info,#danmukuBox,.rcmd-tab,.recommend-list-container,.recommend-list-v1) {
    width:100% !important; min-width:0 !important; margin:0 !important; padding:0 !important; box-sizing:border-box;
  }
  & .bl-panel .basic-desc-info { height:auto !important; max-height:none !important; overflow:visible; line-height:1.65; display:block; white-space:pre-wrap }
  & .video-desc-container > .toggle-btn { display:none }
  & .bl-panel .desc-info-text { font-size:15px; overflow-wrap:anywhere; word-break:break-word }
  & [data-bl-left] > #commentapp {
    /* 原生滚动判断会减去 commentapp.offsetTop，保持它为 0，避免滚回顶部仍判定输入框不可见。 */
    position:absolute !important; inset:0 auto auto var(--bl-comments-left);
    translate:0 var(--bl-comments-top);
    width:var(--bl-comments-width) !important; height:var(--bl-comments-height) !important;
    min-height:0; margin:0 !important; padding:14px; box-sizing:border-box;
    overflow:auto; overscroll-behavior:contain; scrollbar-width:thin;
    container:bl-comments / inline-size;
    --bl-indent:48px; --bl-branch:color-mix(in srgb,var(--ink) 15%,transparent);
    --bl-guide:1px solid var(--bl-branch);
  }
  /* 隐藏时保留布局以触发原生 <bili-comments> 懒加载，避免打开或切换视频后不显示评论数。 */
  &:not([data-bl-comments]) [data-bl-left] > #commentapp {
    position:fixed !important; inset:0 auto auto 0; translate:none;
    width:min(var(--bl-side,320px),100vw) !important; height:1px !important; padding:0;
    overflow-x:hidden; scrollbar-width:none; visibility:hidden; opacity:0; pointer-events:none;
  }
  & [data-bl-left] > .bili-comments-bottom-fixed-wrapper { display:none !important }
  & .fixed-sidenav-storage { right:0 !important; bottom:4px !important; top:auto !important }
  & #bl-panel-dm { display:flex; flex-direction:column; overflow:hidden }
  /* 播放器在窗口变化时按可用高度重建弹幕虚拟列表。零高度会让它只渲染两行。 */
  & #bl-panel-dm[hidden] {
    display:flex !important; position:absolute; inset:0; visibility:hidden; pointer-events:none;
  }
  & #bl-panel-dm #danmukuBox { overflow:auto; overscroll-behavior:contain; flex:1; z-index:0 !important }
  & .bl-send-slot { flex:none; height:var(--bl-send-height,72px); margin-bottom:8px }
  & .bpx-player-sending-area {
    display:none !important; position:fixed !important; z-index:10; height:auto !important;
    inset:var(--bl-y) auto auto var(--bl-x) !important; width:var(--bl-send-width) !important;
  }
  & [data-bl-left] { z-index:auto !important }
  &[data-bl-comments] [data-bl-left] > #commentapp { z-index:3 !important }
  &[data-bl-show-send] #playerWrap:has([data-screen="normal"]) { z-index:3 !important }
  &[data-bl-show-send] .bpx-player-sending-area { display:block !important }
  & .bpx-player-sending-area .bpx-player-dm-setting-wrap {
    inset:90% auto auto -41px !important;
    translate:clamp(12px - var(--bl-x), 0px, 100vw - var(--bl-x) - 100% - 12px);
    margin:0 !important; transform:none !important; max-width:calc(100vw - 24px);
  }
  & .bpx-player-sending-area .bpx-player-dm-setting-box { top:0 !important; bottom:auto !important }
  & .bpx-player-sending-bar { padding:0; width:100%; height:auto; flex-direction:column; align-items:start; gap:8px }
  & .bpx-player-dm-root { width:100%; min-width:0; flex:none; margin:0 }
  & .bpx-player-sending-area :is(.bpx-player-video-inputbar,.bpx-player-video-inputbar-wrap,.bpx-player-dm-wrap) { min-width:0; flex:1 }
  & .bpx-player-sending-area .bpx-player-dm-hint { display:none }
  & .bpx-player-sending-area .bpx-player-dm-btn-send { width:46px; flex:none }
}
body[data-bl-active] .video-tool-more-dropdown > :is(.video-note,.video-complaint,.old-charge-btn,.new-charge-btn) {
  display:flex; align-items:center; justify-content:flex-start; gap:6px;
  width:100% !important; height:40px !important; margin:0 !important; padding:0 14px;
  box-sizing:border-box; color:var(--text1,#18191c); border:none; background:none; cursor:pointer;
}
body[data-bl-active] .video-tool-more-dropdown {
  display:flex; flex-direction:column;
  & > .video-watchlater { order:99; width:100%; box-sizing:border-box; border-top:1px solid var(--line_regular,#ddd) }
  & > :hover { background:var(--graph_bg_regular,#eee) }
  & > .dropdown-item { justify-content:flex-start; padding-inline:14px !important }
  & :is(.charge-btn-icon,.charge-btn-icon img) { width:20px !important; height:20px !important }
  &:has(.video-note-fake) .video-note .video-note-inner { display:none }
  &:has(.video-note-fake) .video-note { display:contents }
}
@container (max-width: 900px) {
  #mirror-vdcon[data-bl-layout] .video-toolbar-container { --bl-pad:7px }
  #mirror-vdcon[data-bl-layout] .up-info--right { gap:5px }
}
@container (max-width: 740px) {
  #mirror-vdcon[data-bl-layout] [data-bl-left] > :is(.up-panel-container,.video-toolbar-container) { grid-column:1/-1; margin-block:3px !important }
  #mirror-vdcon[data-bl-layout] .video-toolbar-container { justify-content:flex-start; flex-wrap:wrap }
}
@container (max-width: 510px) {
  #mirror-vdcon[data-bl-layout] .video-toolbar-left-item .video-toolbar-item-text { display:none }
  #mirror-vdcon[data-bl-layout] .video-share { min-width:0 }
}
@media (max-width: 1040px) {
  #mirror-vdcon[data-bl-layout] { grid-template-columns:minmax(0,1fr) }
  #mirror-vdcon[data-bl-layout] [data-bl-side] { height:max(480px,75dvh) !important }
}
`;
  document.head.append(style);

  // 播单的浮框留在评论头部的 Shadow DOM 中，覆盖原占位区，随列表一起滚动。
  const commentStyle = new CSSStyleSheet();
  commentStyle.replaceSync(`
:host-context(.playlist-container--left[data-bl-left]):host(bili-comments-header-renderer) {
  display:block; position:relative;
  & .bili-comments-bottom-fixed-wrapper {
    position:absolute !important; left:0 !important; width:100% !important;
    & > div { padding:0 !important; border:none !important }
  }
}
/* 头像 36 / 24，主干在大头像中心。线段随原生楼层增高，不读取节点坐标。 */
:host-context([data-bl-layout]):host(bili-comment-thread-renderer) {
  & #div { margin-left:var(--bl-indent) }
  & #comment:has(+ #replies > [data-bl-replies]) {
    display:block; position:relative;
    &::after {
      content:''; position:absolute; pointer-events:none;
      left:18px; top:56px; bottom:0; border-left:var(--bl-guide);
    }
  }
}
:host-context([data-bl-layout]):host(bili-comment-renderer) {
  & #body {
    padding:16px 0 0 var(--bl-indent);
    --bili-comments-font-size-content:15px; --bili-comments-line-height-content:23px;
  }
  & #user-avatar { left:0; top:16px; transform-origin:left top; transform:scale(.75) }
  & #header { margin-bottom:1px }
  & #ornament { top:9px; transform:scale(.8); transform-origin:right top }
  & #header:has(#ornament) { padding-right:70px }
  & #header > bili-comment-user-info { position:relative; z-index:1 }
}
:host-context([data-bl-layout]):host(bili-comment-replies-renderer) {
  & #expander { margin-top:0; padding-left:var(--bl-indent) }
  & #expander-footer { padding-top:4px }
  & #pagination, & #pagination-body { flex-wrap:wrap; row-gap:4px }
  & #pagination-foot { margin-left:auto }
  @container bl-comments (max-width:444px) {
    & #pagination-body { order:1; flex-basis:100%; column-gap:5px }
    & #pagination-body bili-text-button { margin-left:0; white-space:nowrap }
  }
  @container bl-comments (max-width:310px) {
    & #pagination { margin-left:calc(18px - var(--bl-indent)) }
  }
  & #expander-contents > bili-comment-reply-renderer {
    display:block; position:relative;
    &::before, &::after {
      content:''; position:absolute; left:calc(18px - var(--bl-indent)); top:0;
      border-left:var(--bl-guide); pointer-events:none;
    }
    &::before { width:23px; height:20px; border-bottom:var(--bl-guide); border-bottom-left-radius:12px }
    &::after { bottom:0 }
    &:last-of-type::after { display:none }
    /* 扣除面板内边距及滚动条，约 420px 宽的侧栏才显示第二级。 */
    @container bl-comments (min-width:390px) {
      &:not(:has(~ bili-comment-reply-renderer:not([data-bl-child])))::after { display:none }
      &:has(+ [data-bl-child]) {
        background:linear-gradient(var(--bl-branch),var(--bl-branch)) 12px var(--bl-start,36px) /
          1px calc(100% - var(--bl-start,36px)) no-repeat;
      }
      &[data-bl-child] {
        --bl-start:0px; padding-left:36px;
        &::before { left:12px; width:17px }
      }
    }
  }
}
:host-context([data-bl-layout]):host(bili-comment-reply-renderer) {
  & #body { padding:8px 0 6px 34px }
  & #user-avatar { top:8px; left:0 }
  & #main > bili-comment-user-info { display:block }
  & #main > bili-rich-text { font-size:14px; line-height:22px }
  & #footer { padding-right:0 }
}
:host-context([data-bl-layout]):host(bili-comment-user-info) {
  --bili-comment-user-info-name-color:color-mix(in srgb,var(--ink) 70%,var(--muted));
  & #info { max-width:100%; flex-wrap:wrap; min-height:24px }
  & #user-name { font-size:13px; font-weight:600; overflow-wrap:anywhere }
  & #user-level { height:24px; display:flex; align-items:center }
}
:host-context([data-bl-layout]):host(bili-comment-action-buttons-renderer) {
  flex-wrap:wrap; column-gap:10px; font-size:12px;
  & #pubdate { flex-basis:100%; word-break:keep-all; overflow-wrap:anywhere; text-wrap:balance }
  & :is(#like,#dislike,#reply) { margin-left:0; white-space:nowrap }
  & #more { margin-right:0 }
  @container bl-comments (min-width:390px) {
    flex-wrap:nowrap;
    & #pubdate { flex-basis:auto; margin-right:auto }
    & #more { margin-left:0; flex-shrink:0 }
  }
}
`);
  function styleComment(el) {
    const sheets = el?.shadowRoot?.adoptedStyleSheets;
    if (sheets && !sheets.includes(commentStyle)) sheets.push(commentStyle);
  }

  const labels = { info: '简介', comments: '评论', videos: '推荐视频', dm: '弹幕' };
  // 手选或切分 P 后固定当前标签，换视频时重新判断。
  let currentPart, tab, pinnedTab;
  // 合集跨 BV、分 P 跨页码。只记录当前选集的手动选择，允许原生节点临时卸载。
  let currentPod, manualPod;
  // 播单中的分 P 属于同一项。换项才重新展开队列。
  let currentItem, manualQueue;
  const savedScroll = new Map();
  let expandedHeaders = new WeakSet();
  function itemKey(params = new URLSearchParams(location.search)) {
    const path = location.pathname.replace(/\/$/, '');
    return path.startsWith('/video/') ? path : path + ':' + (params.get('bvid') || params.get('oid') || '');
  }
  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }
  function place(parent, node, before = null) {
    // 支持 moveBefore 的浏览器可以保留评论等自定义元素的连接状态。
    if (parent.moveBefore && node.isConnected && parent.isConnected) {
      try {
        parent.moveBefore(node, before);
        return;
      } catch {}
    }
    parent.insertBefore(node, before);
  }

  function mount(root, left, side, player) {
    const find = selector => root.querySelector(selector);
    const moves = new Map();
    const owned = new Set();
    const props = new Set();
    const events = new AbortController();
    const on = (el, type, callback, options) => el.addEventListener(type, callback, {signal:events.signal, ...options});
    function setProp(name, value) {
      // 站点可能覆盖整个 style，直接比较当前行内值，不另存一份可能过期的副本。
      if (root.style.getPropertyValue(name) === value) return;
      props.add(name);
      root.style.setProperty(name, value);
    }
    function add(parent, className, text = '', tag = 'div') {
      const el = document.createElement(tag);
      el.className = className;
      el.textContent = text;
      if (tag === 'button') el.type = 'button';
      parent.append(el);
      owned.add(el);
      return el;
    }
    // 保留原位置，离开普通模式时按相反顺序还原。播放器本身始终留在原处。
    function move(el, parent, before = null) {
      if (!el || !parent || el.parentNode === parent) return;
      const entry = moves.get(el);
      const anchor = entry?.anchor || document.createComment('bl');
      if (!entry) el.before(anchor);
      place(parent, el, before);
      moves.set(el, {anchor, parent});
    }
    // 目标容器被替换时归还原节点，站点主动移除或取回的节点不复活。
    function restore(el, {anchor, parent}) {
      if (anchor.parentNode && el.parentNode === parent) place(anchor.parentNode,el,anchor);
      anchor.remove();
      moves.delete(el);
    }
    function pruneMoves() {
      let pruned;
      do {
        pruned = false;
        for (const [el, entry] of moves) {
          if (el.parentNode === entry.parent) {
            if (entry.anchor.isConnected && el.isConnected) continue;
            if (!entry.anchor.isConnected) el.remove();
          }
          restore(el, entry);
          pruned = true;
        }
      } while (pruned);
    }
    function intact() {
      for (const el of owned) {
        if (el.isConnected) continue;
        // 原生组件可能复用，移除其旧按钮和计数。固定面板被清空时则整组重建。
        if (!el.matches('.bl-fold,.bl-fans')) return false;
        el.remove();
        owned.delete(el);
      }
      return true;
    }
    document.body.setAttribute('data-bl-active','');
    root.setAttribute('data-bl-layout','');
    left.setAttribute('data-bl-left','');
    side.setAttribute('data-bl-side','');
    const meta = add(left, 'bl-meta video-info-detail-list');
    const next = add(side, 'bl-next');
    const sub = add(side, 'bl-sublist');
    const subTitle = add(sub, 'bl-subtitle');
    const tabs = add(side, 'bl-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '视频详情');
    const panels = {}, buttons = {};
    const scrollerOf = key => key === 'comments' ? find('#commentapp') : key === 'dm' ? find('#danmukuBox') : panels[key];
    let open = '', visibleTab = '', queue, pod, parts, activeRow, lastVisible;
    let visibleScroller, replyTarget, commentApp;
    // 右栏可能先被站点移除，等到 destroy 时再读取已断开的面板只能得到 0。
    function saveVisibleScroll() {
      if (visibleScroller?.isConnected && visibleScroller.clientHeight) savedScroll.set(visibleTab, visibleScroller.scrollTop);
    }
    function stopTrackingScroll() {
      visibleScroller?.removeEventListener('scroll', saveVisibleScroll);
      visibleScroller = null;
    }
    // 只在列表或当前行还没有高度时等待，定位后不再跟随尺寸变化。
    const pendingReveal = new ResizeObserver(([entry]) => {
      if (entry.target.getBoundingClientRect().height) revealActive();
    });
    function revealActive() {
      pendingReveal.disconnect();
      let scroller, active;
      if (open === 'pod') {
        scroller = pod?.querySelector('.video-pod__body');
        active = scroller?.querySelector('.active');
      } else if (open === 'parts') {
        scroller = queue?.querySelector('.action-list-body');
        active = parts?.querySelector('.multip-list-item-active');
      } else if (open === 'queue') {
        scroller = queue?.querySelector('.action-list');
        active = activeRow;
      }
      if (scroller && active && active !== lastVisible) {
        const box = scroller.getBoundingClientRect();
        const item = active.getBoundingClientRect();
        if (!box.height || !item.height) {
          pendingReveal.observe(!box.height ? scroller : active);
          lastVisible = null;
          return;
        }
        const delta = item.top + item.height / 2 - (box.top + box.height / 2);
        // B 站的长合集默认平滑滚动，展开时直接定位，不让动画追赶当前集。
        scroller.scrollBy({top:delta, behavior:'instant'});
      }
      lastVisible = active;
    }
    function render() {
      const nextVisible = open === 'queue' ? '' : tab;
      const scroller = nextVisible ? scrollerOf(nextVisible) : null;
      if (visibleScroller !== scroller) {
        saveVisibleScroll();
        stopTrackingScroll();
      }
      for (const key of Object.keys(labels)) {
        const active = key === nextVisible;
        panels[key].hidden = !active;
        buttons[key].setAttribute('aria-selected', String(active));
        buttons[key].tabIndex = key === tab ? 0 : -1;
      }
      for (const [key, el] of [['queue',queue],['pod',pod],['parts',sub]]) {
        if (!el) continue;
        if (el !== sub) el.toggleAttribute('data-bl-open', open === key);
        el.querySelector('.bl-fold')?.setAttribute('aria-expanded', String(open === key));
      }
      side.toggleAttribute('data-bl-parts', open === 'parts');
      panels.dm.inert = panels.dm.hidden;
      const nextCommentApp = find('#commentapp');
      if (commentApp && commentApp !== nextCommentApp) commentApp.inert = false;
      commentApp = nextCommentApp;
      if (commentApp) {
        commentApp.inert = panels.comments.hidden;
        // 换视频后隐藏评论区时清零旧滚动位置，避免沿用上一条视频的偏移。
        if (panels.comments.hidden && !replyTarget && !savedScroll.has('comments') && commentApp.scrollTop) {
          commentApp.scrollTo({top:0, behavior:'instant'});
        }
      }
      sub.hidden = !parts;
      next.hidden = !queue || !!open || !next.textContent;
      updateSize();
      revealActive();
      alignWidgets();
      // 隐藏或退出双栏会丢失容器滚动位置，同一视频按标签恢复，换视频后首次显示再归零。
      if (scroller && scroller !== visibleScroller) {
        // 首次进入指定回复时让站点负责定位。
        if (nextVisible !== 'comments' || !replyTarget || savedScroll.has(nextVisible)) {
          scroller.scrollTo({top:savedScroll.get(nextVisible) ?? 0, behavior:'instant'});
        }
        scroller.addEventListener('scroll', saveVisibleScroll);
      }
      visibleTab = nextVisible;
      visibleScroller = scroller;
      syncComments();
      syncDanmaku();
    }
    function select(key) {
      // 站内导航可能先改地址，下一帧才触发布局同步。
      if (currentItem !== itemKey()) sync();
      pinnedTab = tab = key;
      if (open === 'queue') open = '';
      if (queue) manualQueue = open;
      render();
    }
    // 标签和折叠按钮的操作键不能同时触发播放器的快进、暂停或全屏。
    for (const type of ['keydown','keyup']) {
      on(side, type, e => {
        if (!e.target.matches('.bl-tab,.bl-fold')) return;
        if (e.key === ' ' || e.key === 'Enter' ||
          (e.target.matches('.bl-tab') && ['ArrowLeft','ArrowRight'].includes(e.key))) e.stopPropagation();
      });
    }
    for (const [key,label] of Object.entries(labels)) {
      const btn = buttons[key] = add(tabs, 'bl-tab', label, 'button');
      const panel = panels[key] = add(side, 'bl-panel');
      btn.id = 'bl-tab-' + key;
      panel.id = 'bl-panel-' + key;
      btn.setAttribute('role','tab');
      panel.setAttribute('role','tabpanel');
      panel.setAttribute('aria-labelledby',btn.id);
      btn.setAttribute('aria-controls',panel.id);
      on(btn,'click', () => select(key));
      on(btn,'keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const keys = Object.keys(labels);
        const dest = keys.at((keys.indexOf(key) + (e.key === 'ArrowLeft' ? -1 : 1)) % keys.length);
        select(dest);
        buttons[dest].focus();
      });
    }
    const extras = add(panels.info,'bl-extras');
    // 正文可能只更新文本节点，页面级观察器会忽略这类变化。
    let description;
    const infoObserver = new MutationObserver(schedule);
    // 评论组件断开连接会清除内部观察器，播放器也要异步查找发送栏。
    // 这两个组件只调整显示位置，始终保留原始父节点。
    const slot = add(panels.dm,'bl-send-slot');
    panels.comments.setAttribute('aria-owns','commentapp');
    function alignWidgets() {
      const opening = !root.hasAttribute('data-bl-comments');
      root.toggleAttribute('data-bl-comments', !panels.comments.hidden);
      if (!panels.comments.hidden) {
        const area = panels.comments.getBoundingClientRect();
        const origin = left.getBoundingClientRect();
        setProp('--bl-comments-left',area.left - origin.left + 1 + 'px');
        setProp('--bl-comments-top',area.top - origin.top + 'px');
        setProp('--bl-comments-width',area.width - 2 + 'px');
        setProp('--bl-comments-height',area.height - 1 + 'px');
        // 模式切换可能归零滚动位置却不触发 scroll，让原生监听器重新判断是否收回浮框。
        if (opening && left.querySelector(':scope > .bili-comments-bottom-fixed-wrapper')) {
          find('#commentapp')?.dispatchEvent(new Event('scroll'));
        }
      }
      alignSendingBar();
    }
    let sendingArea;
    function alignSendingBar() {
      root.toggleAttribute('data-bl-show-send', !panels.dm.hidden);
      if (panels.dm.hidden) return;
      if (!sendingArea?.isConnected) {
        if (sendingArea) geometry.unobserve(sendingArea);
        sendingArea = player.querySelector('.bpx-player-sending-area');
        if (sendingArea) geometry.observe(sendingArea);
      }
      const {left,top,width} = slot.getBoundingClientRect();
      setProp('--bl-x',left + 'px');
      setProp('--bl-y',top + 'px');
      setProp('--bl-send-width',width + 'px');
      const sendHeight = Math.ceil(sendingArea?.getBoundingClientRect().height || 0);
      if (sendHeight) setProp('--bl-send-height', sendHeight + 'px');
    }
    let scrollFrame = 0;
    function scheduleSendingBar() {
      if (panels.dm.hidden || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        alignSendingBar();
      });
    }
    const geometry = new ResizeObserver(alignWidgets);
    geometry.observe(left);
    geometry.observe(panels.comments);
    geometry.observe(panels.dm);
    on(window,'scroll',scheduleSendingBar,{passive:true});

    function foldButton(header, key, label) {
      if (!header || header.querySelector('.bl-fold')) return;
      const btn = add(header,'bl-fold','','button');
      btn.setAttribute('aria-label','展开或收起' + label);
      on(btn,'click', e => {
        e.stopPropagation();
        if (currentItem !== itemKey()) sync();
        open = open === key ? '' : key;
        if (key === 'pod' && !queue) manualPod = open === 'pod';
        if (queue) manualQueue = open;
        render();
      });
    }
    // 自建选集标题整行可点，原生标题栏只响应空白处，保留链接、视图切换和分组菜单。
    on(side,'click', e => {
      if (queue?.contains(e.target) && e.target.matches('.action-list-header,.action-list-container:not([data-bl-open])')) {
        queue.querySelector('.action-list-header .bl-fold')?.click();
        return;
      }
      if (e.target === sub || e.target === subTitle) {
        sub.querySelector('.bl-fold')?.click();
        return;
      }
      if (!pod?.contains(e.target)) return;
      if (e.target.matches('.video-pod:not([data-bl-open]), .video-pod__header, .video-pod__header .header-top, .video-pod__header .header-top > :is(.left,.right)')) {
        pod.querySelector('.bl-fold')?.click();
      }
    });
    // 新旧空间合集使用相同的数字 ID。标题栏还可能有作者、活动等无关链接。
    function podKey(path) {
      let pending = false;
      for (const link of pod.querySelectorAll('.video-pod__header a')) {
        const raw = link.getAttribute('href')?.trim();
        if (!raw || /^(?:#|javascript:)/i.test(raw)) {
          pending = true;
          continue;
        }
        if (link.origin !== location.origin && link.hostname !== 'space.bilibili.com') continue;
        const params = new URLSearchParams(link.search);
        const sid = params.get('sid');
        if (/^\d+$/.test(sid)) return 'season:' + sid;
        const list = link.pathname.match(/^\/\d+\/lists\/(\d+)\/?$/);
        if (list && params.get('type') === 'season') return 'season:' + list[1];
      }
      return pending && currentPod?.startsWith('season:') ? currentPod : path;
    }
    // 连播可能只更新当前行的 class，或稍后才给合集标题补上链接。
    let activeItem;
    const listObserver = new MutationObserver(records => {
      if (records.some(r => r.attributeName === 'href' ? r.target.closest('.video-pod__header') :
        r.target === activeItem || r.target === lastVisible ||
        r.target.matches('.active,.siglep-active,.singlep-active,.multip-list-item-active'))) schedule();
    });
    function syncQueues() {
      const oldQueue = queue, oldPod = pod;
      queue = find('.action-list-container');
      pod = find('.video-pod');
      move(pod, side);
      if (queue !== oldQueue || pod !== oldPod) {
        listObserver.disconnect();
        if (queue) listObserver.observe(queue, {subtree:true,attributeFilter:['class']});
        if (pod) listObserver.observe(pod, {subtree:true,attributeFilter:['class','href']});
      }
      activeItem = queue?.querySelector('.siglep-active,.singlep-active,.multip-list-item-active');
      parts = activeItem?.closest('.multip-list');
      if (parts) {
        const items = [...parts.querySelectorAll('.multip-list-item')];
        setText(subTitle, '视频选集（' + (items.indexOf(activeItem) + 1) + '/' + items.length + '）');
        foldButton(sub, 'parts', '视频选集');
      }
      activeRow = activeItem?.closest('.action-list-item-wrap');
      const nextTitle = activeRow?.nextElementSibling?.querySelector('.main .title');
      setText(next, nextTitle ? '列表下一项 · ' + nextTitle.textContent.trim() : '');
      foldButton(queue?.querySelector('.action-list-header'), 'queue', '播放队列');
      foldButton(pod?.querySelector('.video-pod__header .header-top'), 'pod', '选集');
      if (pod && !queue) {
        const path = location.pathname.replace(/\/$/, '');
        const key = podKey(path);
        // 当前视频首次补全合集链接时，保留已做出的选择。
        if (currentPod !== key && currentPod !== path) manualPod = undefined;
        currentPod = key;
        open = (manualPod ?? expandPod) ? 'pod' : '';
      } else {
        open = queue ? (manualQueue ?? (replyTarget ? '' : 'queue')) : '';
      }
      if ((open === 'pod' && !pod) || (open === 'parts' && !parts)) open = '';
      render();
    }

    let toolbarMenu, followButton, chargeButton;
    const followObserver = new MutationObserver(syncFans);
    const chargeObserver = new MutationObserver(() => {
      if (toolbarMenu && chargeButton.matches('.new-charge-btn.charge-btn-loaded') !== moves.has(chargeButton)) schedule();
    });
    function syncFans() {
      const up = find('.up-panel-container .up-info-container');
      const button = up?.querySelector('.follow-btn');
      if (button !== followButton) {
        followObserver.disconnect();
        followButton = button;
        // 关注状态和粉丝数可能只修改 class 或已有文本节点。
        if (button) followObserver.observe(button, {
          subtree:true, attributeFilter:['class'], childList:true, characterData:true
        });
      }
      const detail = up?.querySelector('.up-info__detail');
      if (!detail) return;
      const count = button?.matches('.not-follow') &&
        button.querySelector('.follow-btn-inner')?.textContent.match(/[\d.]+[万亿]?/u)?.[0];
      const fans = detail.querySelector('.bl-fans');
      if (!count) {
        fans?.remove();
        if (fans) owned.delete(fans);
      } else setText(fans || add(detail,'bl-fans'),count + ' 粉丝');
    }
    function syncToolbar() {
      const toolbar = find('.video-toolbar-container');
      const right = toolbar?.querySelector('.video-toolbar-right');
      const icon = right?.querySelector('.video-tool-more-icon');
      const menuId = icon?.getAttribute('aria-describedby');
      const menu = (menuId && document.getElementById(menuId) ||
        right?.querySelector('.video-tool-more-popover'))?.querySelector('.video-tool-more-dropdown');
      // 弹窗切换时旧菜单可能还在执行退出动画，仅归还脚本移入的按钮。
      if (toolbarMenu && toolbarMenu !== menu) {
        for (const [el, entry] of moves) {
          if (entry.parent === toolbarMenu) restore(el, entry);
        }
      }
      toolbarMenu = menu;
      // 只跟踪从 UP 栏取出的按钮，不接管弹窗自带的同名节点。
      const entry = moves.get(chargeButton);
      if (entry && !chargeButton.matches('.new-charge-btn.charge-btn-loaded')) {
        restore(chargeButton, entry);
      }
      const charge = moves.has(chargeButton) ? chargeButton : find('.up-panel-container .new-charge-btn');
      if (charge !== chargeButton) {
        chargeObserver.disconnect();
        chargeButton = charge;
        if (charge) chargeObserver.observe(charge, {attributeFilter:['class']});
      }
      if (menu) {
        move(right.querySelector(':scope > .video-watchlater'), menu);
        const watch = menu.querySelector(':scope > .video-watchlater');
        for (const selector of ['.video-toolbar-right > .video-note','.video-toolbar-right > .video-complaint']) {
          move(find(selector), menu, watch);
        }
        move(charge?.matches('.charge-btn-loaded') ? charge : find('.up-panel-container .old-charge-btn'), menu, watch);
      }
      syncFans();
    }
    // 辅助区的虚拟列表不断换行。已有折叠头仍在时不扫描新增行，也不触发布局更新。
    let dmHeader;
    const dmObserver = new MutationObserver(() => {
      if (panels.dm.hidden || panels.dm.contains(dmHeader)) return;
      if (panels.dm.querySelector('.bui-collapse-header')) schedule();
    });
    dmObserver.observe(panels.dm, {subtree:true, childList:true});
    function syncDanmaku() {
      if (panels.dm.hidden) return;
      dmHeader = panels.dm.querySelector('.bui-collapse-header');
      if (!dmHeader || expandedHeaders.has(dmHeader)) return;
      expandedHeaders.add(dmHeader);
      if (dmHeader.closest('.bui-collapse-wrap-folded')) dmHeader.click();
    }
    function updateSize() {
      const w = document.documentElement.clientWidth;
      const h = innerHeight - Math.max(0,root.getBoundingClientRect().top + scrollY) - 24;
      const gap = Math.round(Math.min(22, w * .011));
      const available = w - Math.max(20, Math.round(w * .022));
      // 参考截图的画面与右栏宽度为 1761 : 676。窗口偏矮时同步缩小两栏。
      const reserve = 99 + Math.min(31, Math.max(24, w * .0175));
      const video = Math.floor(Math.min(w * .695, available - gap - 320, Math.max(740,(h - reserve) * 16 / 9)));
      const sidebar = Math.max(320, Math.round(video * 676 / 1761));
      const narrow = matchMedia('(max-width: 1040px)').matches;
      setProp('--bl-width', (narrow ? available : video + gap + sidebar) + 'px');
      setProp('--bl-gap', gap + 'px');
      setProp('--bl-side', sidebar + 'px');
      setProp('--bl-height',Math.max(430,h) + 'px');
    }
    function resize() {
      updateSize();
      alignWidgets();
    }
    // 评论区的每层 Shadow DOM 都有独立的变更边界。首次展开时扫描已有楼层，
    // 此后只处理新增子树，保留对主评和回复的监听以覆盖操作栏单独重建的情况。
    const actionsTag = 'bili-comment-action-buttons-renderer';
    const repliesTag = 'bili-comment-replies-renderer';
    const replyTag = 'bili-comment-reply-renderer';
    const userTag = 'bili-comment-user-info';
    const commentSelector = ['bili-comment-thread-renderer','bili-comment-renderer',
      repliesTag,replyTag,userTag,actionsTag].join(',');
    const dirtyComments = new Set();
    const dirtyReplies = new Set();
    const pendingComments = new Set();
    let activeComments, activeHeader, watchingThreads = false, commentFrame = 0;
    const commentObserver = new MutationObserver(records => {
      let changed = false;
      for (const record of records) {
        if (!record.target.isConnected) continue;
        const scope = record.target.getRootNode();
        // 计数头可以被整个移除，也可能只改动文本节点。
        if (scope === activeComments || scope === activeHeader) changed = true;
        if (!watchingThreads || scope === activeHeader) continue;
        if (scope.host?.localName === repliesTag) dirtyReplies.add(scope.host);
        if (scope.host?.localName === replyTag) dirtyReplies.add(scope.host.getRootNode().host);
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) dirtyComments.add(node);
        }
      }
      if ((changed || dirtyComments.size || dirtyReplies.size) && !commentFrame) {
        commentFrame = requestAnimationFrame(() => {
          commentFrame = 0;
          syncComments();
        });
      }
    });
    function inComments(node) {
      for (let scope = node.getRootNode(); scope; scope = scope.host?.getRootNode()) {
        if (scope === activeComments) return true;
      }
      return false;
    }
    function visitComment(host) {
      const shadow = host.shadowRoot;
      if (!shadow) {
        // attachShadow 本身不会产生子节点变更，只重试尚未挂载的组件。
        pendingComments.add(host);
      } else {
        styleComment(host);
        if (host.localName === actionsTag || host.localName === userTag) return;
        if (host.localName === repliesTag) dirtyReplies.add(host);
        commentObserver.observe(shadow,{subtree:true,childList:true});
        scanComments(shadow);
      }
    }
    function scanComments(node) {
      if (node.matches?.(commentSelector)) visitComment(node);
      for (const host of node.querySelectorAll(commentSelector)) visitComment(host);
    }
    // 楼中楼是平铺的。仅缩进紧跟父项的一组回复，跨页、乱序或拿不到 ID 时保留原顺序和 @。
    function linkReplies(host) {
      const rows = host.shadowRoot.querySelectorAll(replyTag);
      host.toggleAttribute('data-bl-replies', rows.length > 0);
      let parent;
      for (const row of rows) {
        const data = row.data;
        const child = !!parent && parent === data?.parent_str && parent !== data.root_str;
        row.toggleAttribute('data-bl-child', child);
        if (!child) parent = data?.rpid_str;
      }
    }
    function resetComments() {
      if (commentFrame) {
        cancelAnimationFrame(commentFrame);
        commentFrame = 0;
      }
      commentObserver.disconnect();
      dirtyComments.clear();
      dirtyReplies.clear();
      pendingComments.clear();
      activeComments = undefined;
      activeHeader = undefined;
      watchingThreads = false;
    }
    function syncComments(retry = false) {
      const comments = find('#commentapp bili-comments')?.shadowRoot;
      if (comments !== activeComments) {
        resetComments();
        activeComments = comments;
        if (comments) commentObserver.observe(comments,{subtree:true,childList:true});
      }
      const header = comments?.querySelector('bili-comments-header-renderer');
      if (header?.shadowRoot !== activeHeader) {
        activeHeader = header?.shadowRoot;
        if (activeHeader) {
          styleComment(header);
          commentObserver.observe(activeHeader,{subtree:true,childList:true,characterData:true});
        }
      }
      const count = activeHeader?.querySelector('#count')?.textContent.trim();
      const n = Number(count);
      setText(buttons.comments, count ? '评论 ' + (n >= 10000 ? (n / 10000).toFixed(1) + '万' : count) : '评论');
      if (!comments) return;
      if (!panels.comments.hidden) {
        styleComment(header);
        if (!watchingThreads) {
          watchingThreads = true;
          scanComments(comments);
        }
      }
      for (const node of dirtyComments) {
        if (inComments(node)) scanComments(node);
      }
      dirtyComments.clear();
      if (retry) {
        for (const host of pendingComments) {
          if (!inComments(host)) pendingComments.delete(host);
          else if (host.shadowRoot) {
            pendingComments.delete(host);
            visitComment(host);
          }
        }
      }
      for (const host of dirtyReplies) {
        if (host?.localName === repliesTag && inComments(host)) linkReplies(host);
      }
      dirtyReplies.clear();
    }
    function sync() {
      pruneMoves();
      const params = new URLSearchParams(location.search);
      const item = itemKey(params);
      const part = params.get('p') || '1';
      replyTarget = /^#reply[1-9]\d*$/i.test(location.hash) || /^[1-9]\d*$/.test(params.get('seek_rpid'));
      if (currentItem !== item) {
        // 播单首项可能先没有参数，再依次补上 oid、bvid。
        const prefix = location.pathname.replace(/\/$/, '') + ':';
        const upgrading = currentItem === prefix ||
          (params.has('oid') && currentItem === prefix + params.get('oid'));
        currentItem = item;
        if (!upgrading) {
          manualQueue = undefined;
          pinnedTab = null;
          stopTrackingScroll();
          savedScroll.clear();
          expandedHeaders = new WeakSet();
          resetComments();
        }
      } else if (currentPart !== part) {
        pinnedTab = tab;
      }
      currentPart = part;
      move(find('.up-panel-container'),left);
      const desc = find('.video-desc-container');
      if (desc !== description) {
        infoObserver.disconnect();
        description = desc;
        if (desc) infoObserver.observe(desc,{subtree:true,childList:true,characterData:true});
      }
      move(desc,panels.info,panels.info.firstChild);
      const body = desc?.querySelector('.basic-desc-info')?.textContent.trim();
      tab = pinnedTab || (!replyTarget && body && body !== '-' ? 'info' : 'comments');
      // 只取出灰条三项，榜单、版权等可变内容留在原生组件内，独立于简介正文。
      move(find('.video-info-meta'),extras);
      for (const item of extras.querySelectorAll('.video-info-detail-list > :is(.view,.dm,.pubdate-ip)')) {
        move(item,meta);
      }
      move(find('.video-tag-container'),extras);
      move(find('#bgm-entry'),extras);
      move(find('.video-resource-list'),extras);
      move(find('#danmukuBox'),panels.dm);
      move(find('.rcmd-tab') || find('.recommend-list-container,.recommend-list-v1'),panels.videos);
      move(find('.video-pod-above-modules'),panels.videos);
      syncToolbar();
      syncQueues();
    }
    const styleObserver = new MutationObserver(() => {
      if (!root.style.getPropertyValue('--bl-width')) resize();
    });
    on(window,'resize',resize);
    styleObserver.observe(root, {attributeFilter:['style']});
    return {
      root, player, left, side, sync, syncComments, intact,
      // 仅跳过仍在预期位置的节点。原生回调同步产生的其他变化仍需处理。
      placed(node) {
        return node.isConnected && (owned.has(node) || moves.get(node)?.parent === node.parentNode);
      },
      applyPodDefault() {
        manualPod = undefined;
        if (!pod || queue) return;
        open = expandPod ? 'pod' : '';
        render();
      },
      destroy() {
        saveVisibleScroll();
        stopTrackingScroll();
        if (scrollFrame) cancelAnimationFrame(scrollFrame);
        events.abort();
        styleObserver.disconnect();
        geometry.disconnect();
        pendingReveal.disconnect();
        infoObserver.disconnect();
        listObserver.disconnect();
        resetComments();
        followObserver.disconnect();
        chargeObserver.disconnect();
        dmObserver.disconnect();
        for (const [el, entry] of [...moves].reverse()) restore(el, entry);
        for (const el of [...owned].reverse()) el.remove();
        owned.clear();
        if (commentApp) commentApp.inert = false;
        queue?.removeAttribute('data-bl-open');
        pod?.removeAttribute('data-bl-open');
        side.removeAttribute('data-bl-side');
        side.removeAttribute('data-bl-parts');
        left.removeAttribute('data-bl-left');
        root.removeAttribute('data-bl-layout');
        root.removeAttribute('data-bl-show-send');
        root.removeAttribute('data-bl-comments');
        document.body.removeAttribute('data-bl-active');
        for (const key of props) root.style.removeProperty(key);
        props.clear();
      }
    };
  }

  let layout, frame;
  let expandPod = GM_getValue('expandPod', false);
  function registerPodMenu(id) {
    const menuId = GM_registerMenuCommand(
      (expandPod ? '☑' : '☐') + ' 默认展开分 P 和合集',
      () => {
        expandPod = !expandPod;
        GM_setValue('expandPod', expandPod);
        registerPodMenu(menuId);
        layout?.applyPodDefault();
      },
      {id}
    );
  }
  registerPodMenu();

  let lastURL = location.href;
  function update() {
    frame = 0;
    lastURL = location.href;
    const root = document.querySelector('#mirror-vdcon');
    const player = root?.querySelector('#playerWrap .bpx-player-container');
    const left = root?.querySelector('.left-container,.playlist-container--left');
    const side = root?.querySelector('.right-container-inner,.playlist-container--right');
    // 窄窗滚到详情区时，站点会将播放器浮成小窗。保留面板，避免整页高度突变。
    const supported = /^\/(?:video\/(?:BV|av)|list\/|watchlater\/|medialist\/play\/)/i.test(location.pathname)
      && left && side && ['normal','mini'].includes(player?.dataset.screen) && !document.fullscreenElement
      && root.querySelector('.video-info-container');
    if (layout && (!supported || layout.root !== root || layout.player !== player ||
      layout.side !== side || layout.left !== left || !layout.intact())) {
      layout.destroy();
      layout = null;
    }
    if (!supported) return;
    // SSR 首屏也有播放器。等站点完成组件挂载，再重排节点，避免破坏 Vue 水合。
    if (!layout && (root.closest('[data-server-rendered]') ||
      !root.querySelector('.video-tool-more-icon[aria-describedby],bili-comments') ||
      root.querySelector('.upinfo-btn-panel > .follow-btn:empty'))) return;
    layout ??= mount(root,left,side,player);
    layout.sync();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function hasElement(nodes) {
    for (const n of nodes) if (n.nodeType === 1 && !layout?.placed(n)) return true;
    return false;
  }
  // 只监听结构和播放模式变化，忽略逐帧弹幕、进度与倒计时。
  const observer = new MutationObserver(records => {
    if (records.some(r => r.type === 'attributes' ||
      (r.target.nodeType === 1 && !r.target.closest('.bpx-player-video-area,.bpx-player-auxiliary,.bpx-player-tooltip-area') &&
        (hasElement(r.addedNodes) || hasElement(r.removedNodes))))) schedule();
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,
    attributeFilter:['data-screen','aria-describedby','data-server-rendered']});
  document.addEventListener('fullscreenchange',schedule);
  window.addEventListener('popstate',schedule);
  window.addEventListener('hashchange',schedule);
  window.navigation?.addEventListener('currententrychange',schedule);
  // 兼容缺少 Navigation API 的浏览器，并为延迟挂载的 Shadow DOM 兜底。
  setInterval(() => {
    if (document.hidden) return;
    if (lastURL !== location.href) {
      lastURL = location.href;
      schedule();
    } else layout?.syncComments(true);
  }, 1500);
  schedule();
})();

/* ============================================================
 * TOY·LINK 装置模拟器 v2.2.1 · 酒馆助手脚本
 *
 * 由 index.html 自动构建，请勿直接手改本文件；改 index.html 后重跑：
 *   node 工具-构建脚本版.js
 *
 * 安装：酒馆助手 → 脚本库（全局 / 预设 / 角色卡任选）→ 新建脚本 → 全文粘贴
 * 使用：右下角悬浮球开合，或点脚本按钮「TOY·LINK 控制器」
 * ============================================================ */
function TOYLINK_BOOT() {
  "use strict";

  /* 自更新放在最前面。
   * 它原来在函数末尾，结果是：中间任何一处抛错（一个拼错的函数名就够了）
   * 都会让更新检查永远跑不到 —— 脚本库停在坏版本上，用户刷新多少次都好不了，
   * 而且自更新本来存在的意义就是"修好下一版"，它自己却先被卡死了。
   * 放到最前之后，只要脚本还能执行到第一行，就能把新版写回脚本库。 */
  (function () {
    var VERSION = "2.2.1";
/* =========================================================
     * 自更新
     *
     * 脚本库里存的本来就是「本体自己」。启动时问一次版本指针，发现比手上这个
     * 新，就把新本体写回脚本库 —— 下次启动直接跑新版，不再需要网络。
     *
     * 为什么是这个方案，而不是一行 `import '网址'`：
     *   · jsDelivr 给固定网址的响应头是 max-age=604800，浏览器缓存 7 天，
     *     purge 只清 CDN 那一层，够不着浏览器 → 热更新失效。
     *   · GitHub raw 缓存只有 5 分钟，但给的是 text/plain 加 nosniff，
     *     而 import 按规范要求 JavaScript 的 MIME，浏览器直接拒绝执行。
     * 两头都堵，所以只能自己拿 fetch 拉（fetch 不看 MIME），再写回脚本库。
     * 好处是更新过的本体落在本地，之后断网也照常跑。
     *
     * 只在酒馆助手脚本环境里生效；当前端卡加载时这些接口不存在，直接跳过。
     * ======================================================= */
    /* 指针也要多源：jsDelivr 会长时间缓存 version.txt 本身，只问它一家会把
       "缓存没翻页"误判成"没有新版"。顺序按"翻页最快"排，raw 放最后（可能被墙）。 */
    var UPD_POINTERS = [
      'https://fastly.jsdelivr.net/gh/fJForever/toy-link@main/version.txt',
      'https://cdn.jsdelivr.net/gh/fJForever/toy-link@main/version.txt',
      'https://raw.githubusercontent.com/fJForever/toy-link/main/version.txt'
    ];
    var UPD_BASES = [
      'https://cdn.jsdelivr.net/gh/fJForever/toy-link@main/dist/',
      'https://fastly.jsdelivr.net/gh/fJForever/toy-link@main/dist/',
      'https://raw.githubusercontent.com/fJForever/toy-link/main/dist/'
    ];

    // 脚本里这些是全局函数；导出到 TavernHelper 的也试一下，两边都探
    function thai(name) {
      try { if (typeof window[name] === 'function') return window[name]; } catch (e) { /* noop */ }
      try {
        if (typeof TavernHelper !== 'undefined' && TavernHelper && typeof TavernHelper[name] === 'function') {
          return TavernHelper[name].bind(TavernHelper);
        }
      } catch (e) { /* noop */ }
      return null;
    }

    function newerThan(mine, theirs) {
      var a = String(mine).split('.').map(Number);
      var b = String(theirs).split('.').map(Number);
      for (var i = 0; i < 3; i++) {
        var x = a[i] || 0, y = b[i] || 0;
        if (y > x) return true;
        if (y < x) return false;
      }
      return false;
    }

    function fetchText(url, ms) {
      var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
      return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }, function (e) {
        if (timer) clearTimeout(timer);
        throw e;
      });
    }

    /* 认出"脚本库里哪一条是自己"。
       ① getScriptId() —— 接口是真的，但它只在脚本内可用，**不在脚本里调用会抛错**，
          所以必须包 try，不能拿"函数存不存在"当判断依据。
       ② 退一步用 getScriptName() 拿自己的名字去脚本树里对。名字可能被用户改过，
          所以再加一道"内容是本体那种长度"的确认；脚本库里本体只有一条，够用。 */
    function myHandles() {
      var ids = {}, names = {};
      var idFn = thai('getScriptId');
      if (idFn) { try { var s = idFn(); if (s) ids[s] = 1; } catch (e) { /* 不在脚本内，正常 */ } }
      var nmFn = thai('getScriptName');
      if (nmFn) { try { var n = nmFn(); if (n) names[n] = 1; } catch (e) { /* noop */ } }
      return { ids: ids, names: names, ok: Object.keys(ids).length > 0 || Object.keys(names).length > 0 };
    }

    function isMe(it, h) {
      if (!it) return false;
      if (h.ids[it.id]) return true;
      return !!(h.names[it.name] && String(it.content || '').length > 5000);
    }

    /* 把自己这个脚本的 content 换成新版本。
       逐个 scope 试，只在真的找到自己那条时才改，其余原样返回。 */
    function writeBackSelf(code, done) {
      var upd = thai('updateScriptTreesWith');
      var trees = thai('getScriptTrees');
      if (!upd || !trees) { done(false, '这个环境没有脚本管理接口'); return; }
      var h = myHandles();
      if (!h.ok) { done(false, '拿不到自己的脚本 id / 名称'); return; }

      /* 走一遍所有作用域，逐个问"我这条在不在里面"。
         用 getScriptTrees 判断、再整树写回，避免改到别的脚本。 */
      var scopes = ['global', 'preset', 'character'];
      var i = 0;
      (function nextScope() {
        if (i >= scopes.length) { done(false, '三个作用域里都没找到自己'); return; }
        var scope = scopes[i++];
        var hit = false;
        try {
          var list = trees({ type: scope }) || [];
          (function walk(a) {
            for (var k = 0; k < a.length; k++) {
              var it = a[k];
              if (!it) continue;
              if (it.type === 'folder' && it.scripts) walk(it.scripts);
              else if (isMe(it, h)) hit = true;
            }
          })(list);
        } catch (e) { /* 这个作用域不存在或没权限，换下一个 */ }
        if (!hit) { nextScope(); return; }

        try {
          upd(function (script_trees) {
            (function walk(a) {
              if (!a || !a.length) return;
              for (var k = 0; k < a.length; k++) {
                var it = a[k];
                if (!it) continue;
                if (it.type === 'folder' && it.scripts) walk(it.scripts);
                else if (isMe(it, h)) it.content = code;
              }
            })(script_trees);
            return script_trees;
          }, { type: scope });
          done(true, scope);
        } catch (e) { done(false, '写回 ' + scope + ' 失败'); }
      })();
    }

    function selfUpdate() {
      // 每次启动都自报一次版本，方便确认"我到底在跑哪一版"
      console.log('[TOY·LINK] v' + VERSION + ' 启动，检查更新…');
      // 不在脚本里（前端卡 / 演示模式）就没必要跑
      if (!thai('updateScriptTreesWith') || !thai('getScriptTrees')) {
        console.log('[TOY·LINK] 这个环境没有脚本库接口，跳过自更新（前端卡属正常）');
        return;
      }

      /* 指针文件也要逐个源试。
         踩过的坑：jsDelivr 对 version.txt 的响应头 max-age=604800，改完之后
         它还照旧发上一个版本号长达十几分钟。早先只在第一个源上取一次指针，
         于是"指针没翻页"被当成"没有新版"，后面两个已经翻页的源根本没机会问。
         现在谁先给出更新的版本号就用谁。 */
      var best = '';
      var pi = 0;
      (function nextPointer() {
        if (pi >= UPD_POINTERS.length) { afterPointer(); return; }
        var u = UPD_POINTERS[pi++];
        fetchText(u, 6000).then(function (txt) {
          var v = String(txt || '').trim();
          if (/^[0-9]+\.[0-9]+\.[0-9]+$/.test(v) && newerThan(best || '0.0.0', v)) best = v;
          // 已经拿到比手头这个新的了，不用再问别的源
          if (best && newerThan(VERSION, best)) { afterPointer(); return; }
          nextPointer();
        }, function (e) {
          console.log('[TOY·LINK] 指针源失败 ' + u + '：' + ((e && e.message) || e));
          nextPointer();
        });
      })();

      function afterPointer() {
        var remote = best;
        if (!remote) { console.log('[TOY·LINK] 拿不到版本指针，保持当前版本'); return; }
        if (!newerThan(VERSION, remote)) { console.log('[TOY·LINK] 已是最新（线上 ' + remote + '）'); return; }

        console.log('[TOY·LINK] 发现新版 ' + remote + '（当前 ' + VERSION + '），准备更新');
        var file = 'TOY-LINK-' + remote + '.js';
        var j = 0;
        (function tryNext() {
          if (j >= UPD_BASES.length) { console.log('[TOY·LINK] 所有源都不通，保持当前版本'); return; }
          var url = UPD_BASES[j++] + file;
          fetchText(url, 15000).then(function (code) {
            // 宁可停在当前版本，也不把半截内容写进用户的脚本库
            if (!code || code.length < 50000) throw new Error('内容异常 ' + (code ? code.length : 0) + ' 字符');
            /* 只看长度不够：运营商劫持页、门户登录页也能有 50KB，写进去脚本就永久变砖（连自更新都跑不了）。
               必须认得出是本体、版本号对得上，并且能编译。 */
            if (code.indexOf('function TOYLINK_BOOT') === -1 || code.indexOf("var VERSION = '" + remote + "'") === -1) {
              throw new Error('取到的不是 v' + remote + ' 本体');
            }
            try { new Function(code); } catch (e) {
              // 酒馆开了禁止 eval 的 CSP 时 new Function 本身就会被拦（EvalError），那不代表代码坏了：跳过这一步，靠上面两道认人
              var csp = (typeof EvalError !== 'undefined' && e instanceof EvalError) || /Content Security Policy|unsafe-eval/i.test(String((e && e.message) || e));
              if (!csp) throw new Error('v' + remote + ' 编译不过：' + ((e && e.message) || e));
            }
            writeBackSelf(code, function (ok, where) {
              if (ok) {
                console.log('[TOY·LINK] 已写入脚本库（' + where + '），刷新页面生效');
                try { toastr.info('TOY·LINK 已更新到 v' + remote + '，刷新页面生效', 'TOY·LINK'); } catch (e) { /* noop */ }
              } else {
                console.log('[TOY·LINK] 写回失败：' + where);
              }
            });
          }).catch(function (e) {   // 用 catch 而不是 then 的第二个参数：上面成功回调里抛的错也要接住、换下一个源
            console.log('[TOY·LINK] 源失败 ' + url + '：' + ((e && e.message) || e));
            tryNext();
          });
        })();
      }
    }


    try { selfUpdate(); } catch (e) { /* 更新失败不能拖累启动 */ }
  })();

  /* 说明：面板的"开合 / 收起"绑定不在这里，而在 host 建好并挂载之后那一小段
     （搜「最先绑定的两件事」）。这里只放自更新 —— 它不需要 DOM，
     所以可以排在最前；而查询按钮必须等 DOM 真的存在，否则拿到的是 null。 */

  /* ==================== 定位酒馆页面 ====================
   * 本脚本运行在酒馆助手的 iframe 里，document/window 是该 iframe 自己的。
   * 界面与单例状态都必须挂到真正的酒馆宿主页 DOC / WIN 上，
   * 否则换 iframe 重载、热更新或跨作用域重复加载时，旧实例检测失效就会叠出两个面板和两个悬浮球。
   * 顺序：酒馆页面 jQuery 的 $("body") → 同源的 window.parent → 自身（退化）。
   */
  function resolvePage() {
    try {
      if (typeof $ === "function") {
        var b = $("body");
        if (b && b.length && b[0] && b[0].ownerDocument && b[0].ownerDocument !== document) {
          return { doc: b[0].ownerDocument, win: b[0].ownerDocument.defaultView || window, via: "jquery" };
        }
      }
    } catch (e) { /* noop */ }
    try {
      var p = window.parent;
      if (p && p !== window && p.document && p.document.body) {
        return { doc: p.document, win: p, via: "parent" };
      }
    } catch (e) { /* 跨域则放弃 */ }
    return { doc: document, win: window, via: "self" };
  }

  var PAGE = resolvePage();
  var DOC = PAGE.doc, WIN = PAGE.win;

  function sweepOrphans(keepHost, keepBall, keepCss) {
    var sel = "#__toylink_host__, #__toylink_ball__, #__toylink_ball___css";
    var roots = [DOC];
    if (document && document !== DOC) roots.push(document);
    for (var ri = 0; ri < roots.length; ri++) {
      try {
        var nodes = roots[ri].querySelectorAll(sel);
        for (var ni = 0; ni < nodes.length; ni++) {
          var el = nodes[ni];
          if (el === keepHost || el === keepBall || el === keepCss) continue;
          if (el.parentNode) el.parentNode.removeChild(el);
        }
      } catch (e) { /* noop */ }
    }
  }

  /* 宿主页跨 iframe 强单例检查：
   * - 同一个未重载的 iframe + 同版本 + 宿主页节点仍在：重复触发时直接切换面板开合。
   * - 跨 iframe 重载 / 热更新换版 / 多作用域重复加载：先完整拆掉旧实例，再清扫全部残留 host/ball/css 节点。 */
  var prevInst = null;
  try { prevInst = WIN.__TOYLINK__ || window.__TOYLINK__ || null; } catch (e) { prevInst = window.__TOYLINK__ || null; }
  if (prevInst) {
    var sameFrame = (prevInst.frameWin === window);
    var hostAlive = !!(prevInst.host && prevInst.host.isConnected);
    if (sameFrame && prevInst.version === "2.2.1" && hostAlive) {
      prevInst.toggle();
      return;
    }
    try { console.log("[TOY·LINK] 清理旧实例（" + (prevInst.version || "?") + "）后重新挂载 2.2.1"); } catch (e) {}
    try { if (prevInst.stop) prevInst.stop(); } catch (e) { /* 旧版可能没有 stop */ }
  }
  sweepOrphans(null, null, null);
  try { WIN.__TOYLINK__ = null; } catch (e) { /* noop */ }
  window.__TOYLINK__ = null;
  try { WIN.__toylink_ready = false; } catch (e) { /* noop */ }   // 本实例还没启动完；上一个实例留下的 true 不算数

  // 事件双绑：无论界面挂在哪一层，都能收到 resize / 触控
  var WINS = [window], DOCS = [document];
  if (WIN !== window && WINS.indexOf(WIN) < 0) WINS.push(WIN);
  if (DOC !== document && DOCS.indexOf(DOC) < 0) DOCS.push(DOC);
  function eachWin(fn) { for (var i = 0; i < WINS.length; i++) { try { fn(WINS[i]); } catch (e) { /* noop */ } } }
  function eachDoc(fn) { for (var i = 0; i < DOCS.length; i++) { try { fn(DOCS[i]); } catch (e) { /* noop */ } } }
  var FOREIGN = [];   // 挂在酒馆页面（不是本 iframe）上的监听：本 iframe 重载时它们不会自己消失，stop() 里逐个摘掉
  function track(tg, t, f, o) { if (tg !== window && tg !== document) FOREIGN.push([tg, t, f, o]); }
  function ONWIN(t, f, o) { eachWin(function (w) { w.addEventListener(t, f, o); track(w, t, f, o); }); }
  function OFFWIN(t, f, o) { eachWin(function (w) { w.removeEventListener(t, f, o); }); }
  function ONDOC(t, f, o) { eachDoc(function (d) { d.addEventListener(t, f, o); track(d, t, f, o); }); }
  function OFFALL() {
    for (var i = 0; i < FOREIGN.length; i++) { try { FOREIGN[i][0].removeEventListener(FOREIGN[i][1], FOREIGN[i][2], FOREIGN[i][3]); } catch (e) { /* noop */ } }
    FOREIGN = [];
  }
  function MOUNT(el) {
    try { DOC.body.appendChild(el); } catch (e) { document.body.appendChild(el); }
  }
  function BYID(id) {
    try { return DOC.getElementById(id) || document.getElementById(id); } catch (e) { return document.getElementById(id); }
  }
  var NAV = (WIN.navigator) || navigator;

  var CSS = "/* ==== 注入宿主样式（脚本版专有） ====\n   变量在这里重新声明一遍，不依赖从酒馆页面继承，\n   免得宿主环境的样式差异把面板配色带偏。 */\n:host{\n  position:fixed;inset:0;z-index:2147483000;display:block;\n  --bg:#120a13;--bg-glow-1:rgba(150,62,156,.22);--bg-glow-2:rgba(214,189,150,.06);\n  --card:rgba(238,222,242,.045);--card-2:rgba(238,222,242,.07);\n  --line:rgba(232,214,236,.10);--line-2:rgba(232,214,236,.18);\n  --hot:#c06cc2;--hot-2:#e2b6df;--hot-deep:#76207a;--cyan:#d6bd96;--amber:#eba866;\n  --cyan-a08:rgba(214,189,150,.08);--cyan-a40:rgba(214,189,150,.40);--cyan-a75:rgba(214,189,150,.75);\n  --hot-a12:rgba(192,108,194,.12);--hot-a20:rgba(192,108,194,.20);--hot-a28:rgba(192,108,194,.28);\n  --hot-a35:rgba(192,108,194,.35);--hot-a45:rgba(192,108,194,.45);--hot-a55:rgba(192,108,194,.55);\n  --hot-a75:rgba(192,108,194,.75);\n  --text:#f4ece3;--dim:#b9a5ad;--dim-2:#958290;\n  --r:16px;--safe-t:env(safe-area-inset-top,0px);--safe-b:env(safe-area-inset-bottom,0px);\n  --font:\"PingFang SC\",\"HarmonyOS Sans SC\",\"Hiragino Sans GB\",\"Source Han Sans SC\",\"Microsoft YaHei\",system-ui,-apple-system,sans-serif;\n}\n#btn-close{display:none}\n\n/* ============================================================\n   TOY·LINK 手机端遥控器\n   单文件前端卡，零构建。运行环境：酒馆助手（Tavern Helper）iframe\n\n   两套主题靠变量切换（和悬浮球一套：梅紫硅胶 · 奶白底盘 · 香槟金环，哑光不反光）：\n     · 遥控器在你手里（默认）→ 梅紫 + 香槟金，底色梅黑\n     · 遥控器在 TA 手里     → 酒红 / 石榴红 + 香槟金，主导权不在你手上\n     · 自己玩（装置和遥控器都在你这）→ 遥控器在你手里，同默认梅紫\n   --cyan 沿用旧名，现在是香槟金（第二强调色：累积环、选中芯片、余像线）。\n   除背景渐变外不写第二套规则，全部靠变量自动跟随。\n   ============================================================ */\n:root{\n  --bg:#120a13;\n  --bg-glow-1:rgba(150,62,156,.22);\n  --bg-glow-2:rgba(214,189,150,.06);\n  --card:rgba(238,222,242,.045);\n  --card-2:rgba(238,222,242,.07);\n  --line:rgba(232,214,236,.10);\n  --line-2:rgba(232,214,236,.18);\n  --hot:#c06cc2;\n  --hot-2:#e2b6df;\n  --hot-deep:#76207a;\n  --hot-a12:rgba(192,108,194,.12);\n  --hot-a20:rgba(192,108,194,.20);\n  --hot-a28:rgba(192,108,194,.28);\n  --hot-a35:rgba(192,108,194,.35);\n  --hot-a45:rgba(192,108,194,.45);\n  --hot-a55:rgba(192,108,194,.55);\n  --hot-a75:rgba(192,108,194,.75);\n  --cyan:#d6bd96;\n  --cyan-a08:rgba(214,189,150,.08);\n  --cyan-a40:rgba(214,189,150,.40);\n  --cyan-a75:rgba(214,189,150,.75);\n  --amber:#eba866;\n  --text:#f4ece3;\n  --dim:#b9a5ad;\n  --dim-2:#958290;\n  --r:16px;\n  --safe-t:env(safe-area-inset-top,0px);\n  --safe-b:env(safe-area-inset-bottom,0px);\n  --font:\"PingFang SC\",\"HarmonyOS Sans SC\",\"Hiragino Sans GB\",\"Source Han Sans SC\",\"Microsoft YaHei\",system-ui,-apple-system,sans-serif;\n}\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nhtml,body{height:100%;margin:0}\nbody{\n  font-family:var(--font);\n  color:var(--text);\n  background:var(--bg);\n  overflow:hidden;\n  overscroll-behavior:none;\n  -webkit-font-smoothing:antialiased;\n}\nbutton,input{font-family:inherit;color:inherit}\nbutton{border:0;background:none;cursor:pointer}\n\n/* ---------- 舞台与手机外壳 ---------- */\n#shell{\n  position:relative;\n  width:100%;height:100vh;height:100dvh;min-height:0;\n  display:flex;flex-direction:column;\n  overflow:hidden;\n  font-family:var(--font);\n  color:var(--text);\n  /* 底色用常量，不依赖 CSS 变量；渐变叠在上面，即使变量失效也不会透出底下的内容 */\n  background-color:#120a13;\n  background-image:\n    radial-gradient(120% 70% at 12% -8%, var(--bg-glow-1), transparent 62%),\n    radial-gradient(110% 60% at 92% 6%, var(--bg-glow-2), transparent 58%),\n    linear-gradient(180deg,#1b0e1d 0%, #120a13 55%, #09050a 100%);\n}\n#shell::after{\n  content:\"\";position:absolute;inset:0;pointer-events:none;opacity:.5;\n  background-image:linear-gradient(rgba(232,214,236,.018) 1px,transparent 1px),\n                   linear-gradient(90deg,rgba(232,214,236,.018) 1px,transparent 1px);\n  background-size:26px 26px;\n  mask-image:radial-gradient(120% 80% at 50% 0%,#000 30%,transparent 100%);\n}\n@media (min-width:860px){\n  body{display:grid;place-items:center;background:#060307}\n  #shell{\n    width:404px;height:min(800px,92vh);max-height:92vh;min-height:0;\n    border-radius:34px;\n    border:1px solid rgba(232,214,236,.09);\n    box-shadow:0 40px 120px rgba(0,0,0,.75),0 0 0 10px rgba(232,214,236,.02);\n  }\n}\n/* 全屏模式：窄屏默认就是全屏；宽屏可以手动切换 */\n#shell.fit{\n  width:100%;height:100vh;height:100dvh;max-height:none;min-height:0;\n  border-radius:0;border:0;box-shadow:none;\n}\n\n/* ---------- 顶栏 ---------- */\n.bar{\n  position:relative;z-index:8;flex:none;\n  display:flex;align-items:center;gap:6px;\n  padding:calc(var(--safe-t) + 12px) 14px 10px;\n}\n.brand{display:flex;align-items:center;gap:7px;min-width:0}\n.logo{\n  /* 装置本体（和悬浮球同一只 C 形）：梅紫哑光硅胶 + 香槟金环，不垫底盘、不画高光 */\n  width:28px;height:28px;flex:none;display:grid;place-items:center;\n  filter:drop-shadow(0 1.5px 2px rgba(0,0,0,.5));\n}\n.logo svg{width:28px;height:28px;display:block;overflow:visible}\n.brand b{\n  font-size:12px;letter-spacing:.18em;font-weight:700;text-transform:uppercase;\n  white-space:nowrap;color:var(--text);\n}\n.brand b i{font-style:normal;color:var(--cyan)}\n.brand .ver{\n  font-size:9.5px;letter-spacing:.05em;color:var(--dim-2);\n  white-space:nowrap;margin-left:-2px;\n}\n.conn{\n  margin-left:auto;display:flex;align-items:center;gap:5px;\n  font-size:10.5px;color:var(--dim);\n  padding:4px 8px;border:1px solid var(--line);border-radius:999px;\n  background:var(--card);white-space:nowrap;\n}\n.dot{width:7px;height:7px;border-radius:50%;background:var(--dim-2);flex:none}\n/* 已连接：固定绿灯闪烁，不跟主题走 —— 它是状态指示，不是装饰。\n   跟着主题变会让「连上了」这件事在两档下颜色不同，反而不好认。 */\n.dot.live{background:#5fd08e;box-shadow:0 0 6px rgba(95,208,142,.55);animation:pulse 1.6s ease-in-out infinite}\n.dot.demo{background:var(--amber);box-shadow:0 0 5px var(--amber)}\n@keyframes pulse{0%,100%{opacity:1}50%{opacity:.25}}\n\n/* 顶栏小按钮 */\n.bar-btn{\n  flex:none;width:28px;height:28px;margin-left:0;border-radius:9px;\n  border:1px solid var(--line);background:var(--card);color:var(--dim);\n  font-size:12px;line-height:1;display:grid;place-items:center;\n  transition:transform .12s,border-color .16s,background .16s,color .16s;\n}\n.bar-btn:active{transform:scale(.94)}\n.bar-btn.bar-th{color:var(--hot-2);border-color:var(--hot-a35)}\n.bar-btn.bar-th svg{width:15px;height:15px;display:block}\n.bar-btn.bar-th.on{background:var(--hot-a20);border-color:var(--hot-a75);color:var(--text)}\n@media (max-width:859px){ .bar-btn.narrow-hide{display:none} }\n@media (max-width:380px){\n  .bar{gap:5px;padding-left:12px;padding-right:12px}\n  .brand b{letter-spacing:.12em}\n  .brand .ver{font-size:9px}\n  .conn{padding:4px 7px;font-size:10px}\n}\n\n/* ---------- 作用对象切换（常驻，面板最上方） ----------\n   这一档换的不是参数，是整台机器谁说了算：\n   你操控 = 遥控台（梅紫、可点）；TA 操控 = 只读仪表（酒红、锁住档位）。\n   第三档「自己玩」（1.12.0）：装置和遥控器都在你身上，遥控器在你手里，所以还是梅紫、可点。\n   三列：padding 4 + gap 4×2 = 16px，滑块宽 (100% - 16px) / 3，每挪一格 = 自身宽 + 一个 gap。 */\n.tgtbar{\n  position:relative;z-index:6;flex:none;\n  display:grid;grid-template-columns:repeat(3,1fr);gap:4px;\n  margin:0 16px 12px;padding:4px;border-radius:15px;\n  border:1px solid var(--line);background:rgba(238,222,242,.035);\n}\n.tgt-ind{\n  position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 16px) / 3);\n  border-radius:11px;pointer-events:none;\n  background:linear-gradient(180deg,var(--hot-a28),var(--hot-a12));\n  border:1px solid var(--hot-a45);\n  box-shadow:0 2px 10px rgba(0,0,0,.25);\n  transition:transform .3s cubic-bezier(.4,0,.2,1),background .3s,border-color .3s,box-shadow .3s;\n}\n.tgt{\n  position:relative;z-index:1;min-width:0;padding:9px 4px;border-radius:11px;\n  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;\n  color:var(--dim);transition:color .22s;\n}\n.tgt b{font-size:12px;font-weight:700;letter-spacing:.02em;white-space:nowrap}\n/* 三格挤在 ~340px 的面板里：副标题极窄时允许折成两行，不许溢出 */\n.tgt i{font-style:normal;font-size:9px;letter-spacing:.03em;opacity:.7;white-space:normal;text-align:center;line-height:1.3}\n.tgt.on{color:var(--text)}\n.tgt.on i{opacity:.85}\n\n/* 装置运行中：作用对象切换锁住。\n   这不是防误触，是防矛盾 —— 运行中换对象会整本重写世界书，\n   而装置还带着上一个对象的运行状态，AI 会同时收到两套说法。\n   要换就先停。 */\n.tgtbar.locked{opacity:.45}\n.tgtbar.locked .tgt{cursor:not-allowed}\n.tgtbar.locked .tgt-ind{filter:grayscale(.55)}\n.tgtbar.locked .tgt:active{transform:none}\n\n/* 切到 TA 拿着遥控器：主导权不在你手上，整机从梅紫换成酒红 / 石榴红（悬浮球晕光同步变红）。\n   香槟金不变，还是同一个牌子；这里只换变量和背景，其余规则全部靠 var() 自动跟随。 */\n#shell.tgt-user{\n  --hot:#e0566f;\n  --hot-2:#f2b0ba;\n  --hot-deep:#8a1a33;\n  --hot-a12:rgba(224,86,111,.12);\n  --hot-a20:rgba(224,86,111,.20);\n  --hot-a28:rgba(224,86,111,.28);\n  --hot-a35:rgba(224,86,111,.35);\n  --hot-a45:rgba(224,86,111,.45);\n  --hot-a55:rgba(224,86,111,.55);\n  --hot-a75:rgba(224,86,111,.75);\n  --bg-glow-1:rgba(176,34,68,.26);\n  --bg-glow-2:rgba(214,189,150,.06);\n  --card:rgba(250,226,230,.045);\n  --card-2:rgba(250,226,230,.07);\n  --line:rgba(244,214,220,.10);\n  --line-2:rgba(244,214,220,.18);\n  --text:#f6ebe5;\n  --dim:#bfa2a5;\n  --dim-2:#9a7f83;\n  background-color:#13070a;\n  background-image:\n    radial-gradient(120% 70% at 12% -8%, var(--bg-glow-1), transparent 62%),\n    radial-gradient(110% 60% at 92% 6%, var(--bg-glow-2), transparent 58%),\n    linear-gradient(180deg,#1e0a10 0%, #13070a 55%, #0a0305 100%);\n}\n#shell.tgt-user .tgt-ind{transform:translateX(calc(100% + 4px))}\n#shell.tgt-self .tgt-ind{transform:translateX(calc(200% + 8px))}\n/* 圆环渐变：两个停靠点跟着主色走 */\n.ring .s1{stop-color:var(--cyan)}\n.ring .s2{stop-color:var(--hot)}\n.ring .s3{stop-color:var(--hot-2)}\n#v-device.locked .ring .s3{stop-color:var(--hot-2)}\n\n/* 遥控器在 TA 手里时，档位控件整体降级为只读仪表 */\n.lockbar{\n  margin:0 0 12px;padding:10px 13px;border-radius:13px;\n  border:1px dashed var(--hot-a45);background:var(--hot-a12);\n  display:flex;flex-direction:column;gap:3px;\n}\n.lockbar b{font-size:12px;color:var(--hot-2);letter-spacing:.04em}\n.lockbar span{font-size:11px;color:var(--dim);line-height:1.55}\n.lockbar[hidden]{display:none}\n.lockbar.pending{border-style:solid;animation:lockpulse 1.5s ease-in-out infinite}\n@keyframes lockpulse{0%,100%{opacity:1}50%{opacity:.5}}\n\n/* 请求停止：遥控器在 TA 手里时，这是玩家唯一还能做的事。\n   放在电源区上方常驻，不跟着内容滚 —— 做成呼吸的样子，因为它得一直勾着人去按。\n   配色走琥珀而不是主色：主色是\"谁在掌控\"，求饶是另一回事，混在一起两个按钮会糊成一团。 */\n.begbar{position:relative;z-index:5;flex:none;padding:0 16px 10px}\n.begbar[hidden]{display:none}\n.beg{\n  display:flex;flex-direction:column;align-items:center;gap:3px;\n  width:100%;padding:12px 14px;border-radius:14px;\n  border:1px solid rgba(235,168,102,.48);\n  background:linear-gradient(180deg,rgba(235,168,102,.16),rgba(235,168,102,.06));\n  animation:begbreath 3.2s ease-in-out infinite;\n}\n.beg b{font-size:13.5px;font-weight:700;letter-spacing:.06em;color:#f6d3a8}\n.beg i{font-style:normal;font-size:10.5px;color:var(--dim);letter-spacing:.04em;text-align:center}\n.beg:active{transform:scale(.985)}\n.beg:disabled{animation:none;opacity:.6}\n@keyframes begbreath{\n  0%,100%{box-shadow:0 0 0 0 rgba(235,168,102,.20)}\n  50%{box-shadow:0 0 18px 1px rgba(235,168,102,.20)}\n}\n\n/* 只读态：能看不能碰。当前档位仍然高亮，因为它就是\"TA 现在用的是哪一档\" */\n#v-device.locked .modes{opacity:.5}\n#v-device.locked .mode{cursor:default;transition:none}\n/* 真 disabled 的按钮会被浏览器套上灰字色，会把 currentColor 的图标一起带灰，改回来 */\n#v-device.locked .mode:disabled{color:inherit}\n#v-device.locked .mode:active{transform:none}\n#v-device.locked .mode.on{\n  opacity:1;\n  border-color:var(--hot-a75);\n  background:linear-gradient(180deg,var(--hot-a20),var(--hot-a12));\n  box-shadow:none;\n}\n#v-device.locked .ctl input[type=range]{opacity:.55;pointer-events:none}\n#v-device.locked .ctl input[type=range]::-webkit-slider-thumb{box-shadow:none}\n#v-device.locked #dur-chips{opacity:.5;pointer-events:none}\n#v-device.locked .chip{cursor:default}\n#v-device.locked .chip:active{transform:none}\n\n/* ---------- 主舞台 ---------- */\n.stage{\n  position:relative;z-index:2;flex:1 1 auto;min-height:0;\n  overflow-y:auto;overscroll-behavior:contain;\n  -webkit-overflow-scrolling:touch;\n  padding:2px 16px 20px;\n  scrollbar-width:none;\n}\n.stage::-webkit-scrollbar{display:none}\n.stage[hidden]{display:none}\n\n/* ---------- 圆环仪表 ---------- */\n.hero{\n  position:relative;\n  display:grid;place-items:center;\n  padding:6px 0 4px;\n}\n.ring{position:relative;width:min(232px,56vw,30vh);height:min(232px,56vw,30vh)}\n@media (max-height:700px){\n  .wave-wrap{height:52px}\n  .readout .big{font-size:clamp(30px,10vw,42px)}\n}\n.ring svg{width:100%;height:100%;transform:rotate(-90deg)}\n.ring .trk{fill:none;stroke:rgba(232,214,236,.07);stroke-width:7}\n.ring .val{fill:none;stroke:url(#gr);stroke-width:7;stroke-linecap:round;\n  transition:stroke-dasharray .12s linear}\n.ring .val2{fill:none;stroke:var(--cyan-a75);stroke-width:3;stroke-linecap:round}\n.readout{\n  position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:2px;\n}\n.readout .big{\n  font-size:clamp(38px,13vw,54px);font-weight:800;line-height:1;letter-spacing:-.02em;\n  font-variant-numeric:tabular-nums;color:var(--text);\n}\n.readout .big small{font-size:.38em;font-weight:600;letter-spacing:.06em;color:var(--dim);margin-left:4px}\n.readout .sub{font-size:11.5px;color:var(--dim);letter-spacing:.14em;font-variant-numeric:tabular-nums}\n.readout .mode-tag{\n  margin-top:6px;font-size:11px;color:var(--hot-2);letter-spacing:.2em;\n  text-transform:uppercase;\n}\n.ring.off .val{stroke:rgba(232,214,236,.10)}\n.ring.off .big{color:var(--dim);text-shadow:none}\n\n/* ---------- 波形 ---------- */\n.wave-wrap{\n  position:relative;margin:10px 0 2px;height:66px;border-radius:14px;\n  border:1px solid var(--line);background:linear-gradient(180deg,rgba(238,222,242,.035),rgba(238,222,242,.01));\n  overflow:hidden;\n}\n.wave-wrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block}\n.wave-tag{\n  position:absolute;left:10px;top:7px;font-size:9.5px;letter-spacing:.2em;\n  color:var(--dim-2);text-transform:uppercase;\n}\n\n/* ---------- 阶段进度 ---------- */\n.phases{display:flex;gap:6px;margin:12px 0 4px}\n.phase{flex:1;height:4px;border-radius:4px;background:rgba(232,214,236,.09);overflow:hidden}\n.phase i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--cyan),var(--hot));transition:width .3s}\n.phase.done i{width:100%}\n.freeze{\n  margin:9px 0 0;padding:7px 12px;border-radius:10px;text-align:center;\n  font-size:11.5px;letter-spacing:.05em;color:var(--cyan);cursor:pointer;\n  border:1px dashed var(--cyan-a40);background:var(--cyan-a08);\n}\n.freeze:active{transform:scale(.99)}\n.freeze[hidden]{display:none}\n.phase-head{display:flex;justify-content:space-between;font-size:11px;color:var(--dim);letter-spacing:.1em}\n.phase-head b{color:var(--text);font-weight:600}\n.phase-head .full-mark{color:var(--amber);font-weight:700;letter-spacing:.14em}\n.phase-head .full-mark[hidden]{display:none}\n\n/* ---------- 「贴上 / 拿起」----------\n   并排两颗、等宽平分。选中的那颗用琥珀色框出来（和主题里的警示色一套），\n   一眼能看出装置现在是在身上还是已经被拿走了。 */\n.gate{display:flex;gap:8px;margin:10px 0 2px}\n.gate button{\n  flex:1 1 0;min-width:0;padding:9px 6px;border-radius:11px;cursor:pointer;\n  font-size:12.5px;letter-spacing:.08em;font-family:inherit;\n  border:1px solid var(--line);background:rgba(238,222,242,.03);color:var(--dim);\n  transition:border-color .18s,background .18s,color .18s,opacity .18s,box-shadow .18s;\n}\n.gate button:active{transform:scale(.98)}\n/* 选中态：琥珀色描边 + 淡底 + 字色跟上 + 一点点外发光，够醒目但不刺眼 */\n.gate button.on{\n  border-color:var(--amber);\n  background:rgba(235,168,102,.14);\n  color:#f6dfc2;\n  box-shadow:0 0 0 1px rgba(235,168,102,.35), 0 4px 14px rgba(235,168,102,.12);\n  font-weight:700;\n}\n\n/* ---------- 模式锁定：临界 / 冲刺 还没到阶段 ----------\n   虚化 + 斜线，一眼看出\"这个档还不能用\"。刻意不用 disabled：\n   那样点击会被整个吞掉，连\"为什么不能点\"都没法提示。 */\n.mode.lk{opacity:.34;pointer-events:auto;border-style:dashed}\n.mode.lk::after{\n  content:\"锁\";position:absolute;right:5px;top:4px;font-size:9px;letter-spacing:.05em;\n  color:var(--amber);opacity:.9;\n}\n\n/* ---------- 通用面板 ---------- */\n.panel{\n  margin-top:14px;padding:14px;border-radius:var(--r);\n  border:1px solid var(--line);background:var(--card);\n  backdrop-filter:blur(6px);\n}\n.panel h3{\n  margin:0 0 11px;font-size:10.5px;letter-spacing:.2em;color:var(--dim-2);\n  text-transform:uppercase;font-weight:700;\n}\n.panel h3 .tag{\n  margin-left:8px;padding:2px 8px;border-radius:999px;\n  font-family:var(--font);font-size:9.5px;letter-spacing:.06em;text-transform:none;font-weight:600;\n  color:var(--amber);background:rgba(235,168,102,.10);\n  border:1px solid rgba(235,168,102,.32);cursor:default;\n}\n.panel h3 .tag.ok{color:#8fd6a6;background:rgba(95,208,142,.12);border-color:rgba(95,208,142,.36)}\n.panel h3 .tag.off{color:var(--dim);background:rgba(232,214,236,.06);border-color:var(--line-2)}\n.panel h3 .tag:empty{display:none}\n\n/* ---------- 可折叠次级面板（语音调试 / 缓存 / 状态快照） ---------- */\ndetails.panel.fold{padding:0;overflow:hidden}\ndetails.panel.fold>summary{\n  display:flex;align-items:center;gap:6px;\n  padding:13px 14px;cursor:pointer;list-style:none;user-select:none;\n  font-size:10.5px;letter-spacing:.2em;color:var(--dim-2);\n  text-transform:uppercase;font-weight:700;\n  transition:color .15s,background .15s;\n}\ndetails.panel.fold>summary::-webkit-details-marker{display:none}\ndetails.panel.fold>summary::before{\n  content:\"▸\";color:var(--cyan);font-size:11px;letter-spacing:0;\n  transition:transform .18s;display:inline-block;width:12px;text-align:center;flex:none;\n}\ndetails.panel.fold[open]>summary::before{transform:rotate(90deg)}\ndetails.panel.fold[open]>summary{color:var(--text);border-bottom:1px solid var(--line)}\ndetails.panel.fold>summary .tag{\n  margin-left:auto;padding:2px 8px;border-radius:999px;\n  font-family:var(--font);font-size:9.5px;letter-spacing:.06em;text-transform:none;font-weight:600;\n  color:var(--amber);background:rgba(235,168,102,.10);\n  border:1px solid rgba(235,168,102,.32);cursor:inherit;\n}\ndetails.panel.fold>summary .tag.ok{color:#8fd6a6;background:rgba(95,208,142,.12);border-color:rgba(95,208,142,.36)}\ndetails.panel.fold>summary .tag.off{color:var(--dim);background:rgba(232,214,236,.06);border-color:var(--line-2)}\ndetails.panel.fold>summary .tag:empty{display:none}\ndetails.panel.fold>.fold-body{padding:12px 14px 14px}\n\n/* ---------- 模式网格 ---------- */\n.modes{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}\n@media (max-width:360px){.modes{grid-template-columns:repeat(3,1fr)}}\n.mode{\n  position:relative;padding:11px 4px 9px;border-radius:13px;\n  border:1px solid var(--line);background:rgba(238,222,242,.025);\n  display:flex;flex-direction:column;align-items:center;gap:5px;\n  transition:transform .12s,border-color .18s,background .18s;\n}\n.mode:active{transform:scale(.94)}\n.mode svg{width:26px;height:26px;opacity:.8;color:var(--cyan)}\n.mode span{font-size:10.5px;letter-spacing:.04em;color:var(--dim)}\n.mode.on{\n  border-color:var(--hot-a75);\n  background:linear-gradient(180deg,var(--hot-a20),var(--hot-a12));\n  box-shadow:0 4px 14px rgba(0,0,0,.22);\n}\n.mode.on svg{opacity:1;color:var(--hot-2)}\n.mode.on span{color:var(--text);font-weight:600}\n\n/* ---------- 滑块 ---------- */\n.ctl{display:block;margin-top:14px}\n.ctl:first-of-type{margin-top:0}\n.ctl .row{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}\n.ctl .row span{font-size:12px;color:var(--dim);letter-spacing:.08em}\n.ctl .row b{\n  font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;\n  color:var(--text);letter-spacing:.02em;\n}\n.ctl .row b em{font-style:normal;font-size:10.5px;color:var(--dim);margin-left:2px;letter-spacing:.06em}\ninput[type=range]{\n  -webkit-appearance:none;appearance:none;width:100%;height:30px;background:transparent;\n}\ninput[type=range]::-webkit-slider-runnable-track{\n  height:6px;border-radius:6px;\n  background:linear-gradient(90deg,var(--hot) var(--p,50%),rgba(232,214,236,.10) var(--p,50%));\n}\ninput[type=range]::-webkit-slider-thumb{\n  -webkit-appearance:none;width:22px;height:22px;margin-top:-8px;border-radius:50%;\n  background:#f6efe7;border:3px solid var(--hot);\n  box-shadow:0 2px 6px rgba(0,0,0,.4);\n}\ninput[type=range]::-moz-range-track{height:6px;border-radius:6px;background:rgba(232,214,236,.10)}\ninput[type=range]::-moz-range-progress{height:6px;border-radius:6px;background:var(--hot)}\ninput[type=range]::-moz-range-thumb{\n  width:22px;height:22px;border-radius:50%;background:#f6efe7;border:3px solid var(--hot);\n}\n\n/* ---------- 快捷芯片 ---------- */\n.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}\n.chip{\n  padding:7px 12px;border-radius:999px;font-size:11.5px;color:var(--dim);\n  border:1px solid var(--line);background:rgba(238,222,242,.025);\n}\n.chip.on{border-color:var(--cyan-a75);color:#efe0c6;background:var(--cyan-a08)}\n.chip:active{transform:scale(.96)}\n/* 保存类按钮：和普通 chip 拉开一点，让人一眼找到\"确认\"在哪 */\n.chip.save{\n  border-color:var(--hot-a45);color:var(--hot-2);\n  background:linear-gradient(180deg,var(--hot-a20),var(--hot-a12));\n  font-weight:700;\n}\n.chip.danger-btn{\n  border-color:rgba(255,120,90,.48);color:#ffb9a3;\n  background:linear-gradient(180deg,rgba(255,120,90,.16),rgba(255,120,90,.07));\n  font-weight:700;\n}\n.chip.danger-btn.armed{\n  border-color:rgba(255,120,90,.88);color:#fff2ec;\n  background:linear-gradient(180deg,rgba(235,76,56,.42),rgba(194,58,42,.28));\n}\n\n/* ---------- 电源键 ---------- */\n/* 「先说一句再催」：底栏上方整行输入。留空就是纯粹的催一下，行为和以前一模一样。 */\n.nowline{position:relative;z-index:5;flex:none;padding:0 16px 10px}\n.nowline input{\n  width:100%;box-sizing:border-box;padding:9px 11px;border-radius:11px;\n  font-size:13px;border:1px solid var(--line);background:rgba(0,0,0,.35);outline:none;\n  -webkit-appearance:none;appearance:none;\n}\n.nowline input::placeholder{color:var(--dim-2);opacity:1}\n.nowline input:focus{border-color:var(--hot-a55)}\n.powerbar{\n  position:relative;z-index:5;flex:none;display:flex;gap:10px;\n  padding:12px 16px calc(var(--safe-b) + 12px);\n  border-top:1px solid var(--line);\n  background:linear-gradient(180deg,rgba(10,5,10,.35),rgba(10,5,10,.92));\n  backdrop-filter:blur(12px);\n}\n/* 两颗各占一半（flex:1 1 0），宽度随面板走，不需要写死 */\n.power{\n  flex:1 1 0;min-width:0;padding:15px 10px;border-radius:15px;\n  font-size:14.5px;font-weight:700;letter-spacing:.1em;\n  background:linear-gradient(160deg,var(--hot) -35%,var(--hot-deep,#76207a) 90%);\n  color:#fbf6f0;box-shadow:0 6px 18px rgba(0,0,0,.35);\n  transition:transform .12s,filter .2s;\n}\n.power:active{transform:scale(.975)}\n.power.stop{background:linear-gradient(160deg,#352a36,#1f1720);color:var(--text);box-shadow:none;border:1px solid var(--line-2)}\n/* 「立即反应一次」：和启停键平分底栏，字要看得清 */\n.ghost{\n  flex:1 1 0;min-width:0;padding:15px 12px;border-radius:15px;\n  border:1px solid var(--line);background:var(--card);\n  font-size:14px;font-weight:600;letter-spacing:.06em;color:var(--cyan);\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\n}\n.ghost:active{transform:scale(.97);background:var(--card-2)}\n.ghost:disabled{opacity:.45}\n\n/* ---------- 视图切换 ---------- */\n.dock{\n  position:relative;z-index:5;flex:none;display:flex;\n  border-top:1px solid var(--line);\n  padding-bottom:var(--safe-b);background:rgba(10,5,10,.92);\n}\n.tab{\n  flex:1;padding:10px 4px calc(10px + var(--safe-b)/2);font-size:11px;color:var(--dim-2);\n  letter-spacing:.1em;position:relative;\n}\n.tab.on{color:var(--text)}\n.tab.on::after{\n  content:\"\";position:absolute;left:50%;top:0;transform:translateX(-50%);\n  width:26px;height:2px;border-radius:2px;background:var(--cyan);\n}\n.tab b{display:block;font-size:16px;font-weight:400;margin-bottom:3px}\n.tab.on b{color:var(--cyan)}\n\n/* ---------- 反应流 ----------\n   顶部那条是「语音重写栏」：不对 TA 说话，只指挥这一句台词怎么念。 */\n.relay{\n  position:sticky;top:0;z-index:4;\n  margin:0 0 12px;padding:9px 10px;border-radius:14px;\n  border:1px solid var(--line);background:var(--card-2);\n  backdrop-filter:blur(10px);\n}\n.relay .rtarget{\n  font-size:10.5px;color:var(--dim-2);letter-spacing:.03em;\n  margin:0 2px 7px;line-height:1.5;\n}\n.relay .rtarget b{color:var(--cyan);font-weight:600}\n.relay .rtarget.on{color:var(--dim)}\n.relay .rrow{display:flex;gap:8px}\n.relay input{\n  flex:1;min-width:0;padding:10px 13px;border-radius:11px;font-size:15px;\n  border:1px solid var(--line);background:rgba(0,0,0,.42);color:var(--text);outline:none;\n}\n.relay input:focus{border-color:var(--hot-a55)}\n.relay input:disabled{opacity:.5}\n.relay button{\n  flex:none;padding:0 15px;border-radius:11px;font-size:12.5px;font-weight:700;\n  color:#fbf6f0;background:linear-gradient(160deg,var(--hot) -35%,var(--hot-deep) 90%);\n}\n.relay button:active{transform:scale(.96)}\n.relay button:disabled{\n  background:var(--card);color:var(--dim-2);border:1px solid var(--line);font-weight:600;\n}\n.relay .rmini{\n  flex:none;padding:6px 11px;border-radius:999px;font-size:11px;font-weight:600;\n  background:transparent;color:var(--dim);border:1px solid var(--line);\n}\n.relay .rmini:active{transform:scale(.96)}\n\n/* ---------- 语音页：合成记录 ----------\n   条目多，所以做成一页六条 + 翻页；每条只留「播 / 存」两个动作，不堆控件。 */\n.recbar{\n  display:flex;align-items:center;gap:8px;margin-bottom:9px;\n  font-size:10.5px;color:var(--dim-2);\n}\n.recbar span{flex:1;min-width:0}\n.recbar .rmini{\n  flex:none;padding:5px 10px;border-radius:999px;font-size:10.5px;font-weight:600;\n  background:transparent;color:var(--dim);border:1px solid var(--line);\n}\n.recbar .rmini:active{transform:scale(.96)}\n.recbar .rmini:disabled{opacity:.4}\n.reclist{display:flex;flex-direction:column;gap:7px}\n.recl{\n  display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:11px;\n  border:1px solid var(--line);background:rgba(0,0,0,.22);\n}\n.recl .m{flex:1;min-width:0}\n.recl .t{\n  font-size:12.5px;color:var(--text);line-height:1.5;\n  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\n}\n.recl .s{\n  font-size:10px;color:var(--dim-2);margin-top:3px;\n  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;\n  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\n}\n.recl .b{\n  flex:none;padding:6px 10px;border-radius:9px;font-size:11px;font-weight:600;\n  border:1px solid var(--line);background:rgba(238,222,242,.05);color:var(--dim);\n}\n.recl .b:active{transform:scale(.95)}\n.recl .b.on{border-color:var(--hot);color:var(--hot-2);background:var(--hot-a12)}\n\n/* ---------- 语音页：高级项折叠 ----------\n   请求头名、音色字段名这些平时不该出现在主流程里，折叠起来，\n   但遇到\"说不清原因的 400\"要有个明确的地方去对。 */\n.adv{margin:12px 0 4px;border-top:1px solid var(--line);padding-top:11px}\n.adv>summary{\n  font-size:12px;color:var(--dim);letter-spacing:.03em;cursor:pointer;\n  list-style:none;padding:3px 0;\n}\n.adv>summary::-webkit-details-marker{display:none}\n.adv>summary::before{content:\"▸ \";color:var(--cyan)}\n.adv[open]>summary::before{content:\"▾ \"}\n.adv>.inner{padding-top:11px}\n\n/* ---------- 语音页：语气符号模板 ----------\n   标签按类分组，点一下复制到剪贴板。做成小方块而不是长条，\n   因为要一眼扫完十几个符号；中文标签比英文宽，用 auto 宽度让它自己撑。 */\n.tagsec{margin-top:13px}\n.taghead{\n  display:flex;align-items:baseline;gap:8px;\n  font-size:10.5px;color:var(--dim);letter-spacing:.08em;margin:11px 0 6px;\n}\n.taghead span{font-size:10px;color:var(--dim-2);letter-spacing:0}\n.tagrow{display:flex;flex-wrap:wrap;gap:6px}\n.tag{\n  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  font-size:10.5px;padding:5px 9px;border-radius:8px;\n  border:1px solid var(--line-2);background:rgba(238,222,242,.045);\n  color:var(--cyan);cursor:pointer;white-space:nowrap;\n  transition:border-color .15s,background .15s,transform .12s;\n}\n.tag:hover{border-color:var(--hot);color:var(--hot-2)}\n.tag:active{transform:scale(.94)}\n.tag b{\n  font-family:var(--font);font-weight:500;font-size:10px;\n  color:var(--dim-2);margin-left:6px;\n}\n.tag.ok{border-color:#5fd08e;color:#a8e8c2;background:rgba(95,208,142,.12)}\n\n/* ---------- 自动播放的\"社死\"警示 ----------\n   自动播放是唯一会\"在没人点的情况下出声\"的开关，\n   所以它开着的时候必须有存在感：开关脉冲发光 + 一条常驻警示条 + 入口处的红字。 */\n.sw.danger.on{\n  background:linear-gradient(160deg,#ff8a5c,#c23a2a);\n  animation:swglow 2.2s ease-in-out infinite;\n}\n.sw.danger.on i{background:#fff8f0}\n@keyframes swglow{\n  0%,100%{box-shadow:0 0 0 0 rgba(255,120,90,.45)}\n  50%{box-shadow:0 0 0 7px rgba(255,120,90,0)}\n}\n.danger-chip{\n  border-color:rgba(255,120,90,.55)!important;\n  color:#ffb9a3!important;\n  background:linear-gradient(180deg,rgba(255,120,90,.20),rgba(255,120,90,.10))!important;\n  font-weight:700;\n  animation:weakpulse 2.6s ease-in-out infinite;\n}\n@keyframes weakpulse{0%,100%{opacity:1}50%{opacity:.6}}\n.danger-note{\n  margin:9px 0 0;padding:10px 12px;border-radius:11px;\n  border:1px solid rgba(255,120,90,.5);\n  background:linear-gradient(180deg,rgba(255,120,90,.16),rgba(255,120,90,.07));\n  font-size:11.5px;line-height:1.75;color:#ffcbb8;\n}\n.danger-note b{color:#ff9d80}\n.danger-note[hidden]{display:none}\n\n/* ---------- 语音页的运行日志 ----------\n   等宽小字、能滚、滚到底自动跟着走。四种颜色对应 正常/提示/警告/失败。 */\n.vlog{\n  height:150px;overflow:auto;padding:8px 9px;border-radius:11px;\n  border:1px solid var(--line);background:rgba(0,0,0,.45);\n  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  font-size:10.5px;line-height:1.65;color:var(--dim);\n}\n.vlog .lg{display:flex;gap:7px;align-items:baseline}\n.vlog .lg i{flex:none;color:var(--dim-2);font-style:normal;letter-spacing:-.02em}\n.vlog .lg.ok{color:#8fd6a6}\n.vlog .lg.err{color:#f0908a}\n.vlog .lg.warn{color:var(--amber)}\n.vlog .lg.hi{color:var(--cyan)}\n.vlog .lg.step{color:var(--dim-2)}\n.vlog .lgdim{color:var(--dim-2)}\n.vlog::-webkit-scrollbar{width:5px}\n.vlog::-webkit-scrollbar-thumb{background:rgba(232,214,236,.18);border-radius:3px}\n\n.feed{display:flex;flex-direction:column;gap:12px;padding:4px 0 8px}\n.feed-empty{\n  text-align:center;color:var(--dim-2);font-size:12px;line-height:2;\n  padding:56px 20px;letter-spacing:.08em;\n}\n.msg{max-width:100%;animation:rise .45s cubic-bezier(.2,.7,.3,1)}\n@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}\n.msg .who{\n  display:flex;align-items:center;gap:7px;font-size:10.5px;color:var(--dim-2);\n  letter-spacing:.16em;text-transform:uppercase;margin-bottom:6px;\n}\n.msg .who i{width:16px;height:16px;border-radius:5px;background:linear-gradient(160deg,var(--hot),var(--hot-deep));display:block}\n.msg .bubble{\n  padding:12px 14px;border-radius:14px;font-size:13.5px;line-height:1.75;\n  background:var(--card-2);border:1px solid var(--line);white-space:pre-wrap;word-break:break-word;\n}\n.msg.me .bubble{background:var(--hot-a12);border-color:var(--hot-a28)}\n.msg.sys .bubble{\n  background:transparent;border-style:dashed;color:var(--dim);font-size:11.5px;padding:8px 12px;\n}\n.msg.now .bubble{box-shadow:0 0 0 1px var(--cyan-a40)}\n.blink::after{content:\"▍\";color:var(--cyan);animation:pulse 1s infinite}\n/* 被选中准备重写的那一条：主色描边，一眼看出改的是谁 */\n.msg.relay-on .bubble{box-shadow:0 0 0 2px var(--hot-a55)}\n.msg.relay-on .who{color:var(--hot-2)}\n\n/* ---------- 心声里的语音条 ----------\n   气泡里分两层：.vline 是要念出来的台词（带情绪标记），\n   .sub 是下面那行给眼睛看的说明文字 —— 一眼能分清哪句会出声。 */\n.bubble .vline{\n  font-size:14.5px;line-height:1.7;color:var(--text);\n  letter-spacing:.01em;word-break:break-word;\n}\n.bubble .sub{\n  display:block;margin-top:6px;padding-top:5px;\n  border-top:1px dashed var(--line);font-size:11px;color:var(--dim-2);line-height:1.5;\n}\n.vbar{display:flex;gap:8px;margin-top:7px}\n.ebar{display:flex;gap:8px;margin-top:6px}\n.vplay{\n  padding:6px 12px;border-radius:999px;font-size:11.5px;letter-spacing:.04em;\n  border:1px solid var(--line);background:rgba(238,222,242,.05);color:var(--dim);\n  display:flex;align-items:center;gap:6px;\n}\n.vplay .ico{color:var(--cyan);font-size:10px}\n.vplay:active{transform:scale(.97)}\n.vplay.on{border-color:var(--hot);color:var(--hot-2);background:var(--hot-a12)}\n.vplay.on .ico{color:var(--hot-2)}\n/* 标记本身是给机器读的，界面上压暗一点，别抢台词的视线 */\n.bubble .vline::first-line{}\n\n/* ---------- 设置页 ---------- */\n.field{\n  display:flex;align-items:center;justify-content:space-between;gap:12px;\n  padding:12px 0;border-bottom:1px solid var(--line);\n}\n.field:last-child{border-bottom:0}\n.field .lb{min-width:0}\n.field .lb b{display:block;font-size:13px;font-weight:600;margin-bottom:3px}\n.field .lb small{display:block;font-size:11px;color:var(--dim-2);line-height:1.5}\n.sw{\n  position:relative;width:46px;height:27px;border-radius:999px;flex:none;\n  background:rgba(232,214,236,.10);border:1px solid var(--line);transition:background .2s;\n}\n.sw i{\n  position:absolute;top:2.5px;left:2.5px;width:20px;height:20px;border-radius:50%;\n  background:#f6efe7;transition:transform .2s;\n}\n.sw.on{background:linear-gradient(160deg,var(--hot) -20%,var(--hot-deep) 100%);border-color:transparent}\n.sw.on i{transform:translateX(19px)}\n.mini{\n  flex:none;padding:8px 13px;border-radius:10px;font-size:12px;\n  border:1px solid var(--line);background:var(--card);color:var(--dim);\n}\n.mini:active{transform:scale(.96)}\n\n/* ---------- 音色簿（常驻）----------\n   两行：上面是下拉框（占满宽度，手机上也不用挤），\n   下面是三个操作按钮，等宽平分。\n   以前这块是\"保存过才出现\"，功能藏在保存按钮后面，找不到入口的人不知道有它。 */\n.voicebook{display:flex;flex-direction:column;gap:7px;margin-top:9px}\n.vbrow{display:flex;gap:7px;align-items:center}\n.voicebook select{\n  flex:1;min-width:0;padding:8px 10px;border-radius:10px;font-size:12.5px;\n  color:var(--text);background-color:rgba(0,0,0,.55);color-scheme:dark;\n  border:1px solid var(--line);-webkit-appearance:none;appearance:none;\n}\n.voicebook select option{color:var(--text);background-color:#241a26}\n.voicebook .mini{\n  flex:1 1 0;min-width:0;padding:8px 6px;font-size:11.5px;\n  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\n}\n.voicebook .mini.danger{color:var(--hot-2);border-color:var(--hot-a35)}\n.voicebook .mini:disabled{opacity:.4}\n.num{\n  width:64px;padding:8px 10px;border-radius:10px;text-align:center;font-size:13px;\n  border:1px solid var(--line);background:rgba(0,0,0,.35);\n}\n/* 短文本输入（「对方是谁」）：和 .num 同一套外观，宽一点 */\n.txt{\n  flex:none;width:9em;padding:8px 10px;border-radius:10px;font-size:13px;\n  border:1px solid var(--line);background:rgba(0,0,0,.35);outline:none;\n  -webkit-appearance:none;appearance:none;\n}\n.txt::placeholder{color:var(--dim-2);opacity:1}\n.txt:focus{border-color:var(--hot-a55)}\n/* 下拉框：不写这一组的话，浏览器会用系统默认（黑字）铺在深色面板上，直接看不见。\n   option 也要显式给色 —— 部分安卓浏览器的下拉列表不继承 select 的样式。 */\nselect.txt,select{\n  color:var(--text);\n  background-color:rgba(0,0,0,.55);\n  color-scheme:dark;\n}\nselect option{\n  color:var(--text);\n  background-color:#241a26;\n}\nselect option:disabled{color:var(--dim-2)}\nselect:disabled{opacity:.55}\n/* 令牌框：按密码输入，右侧一个「显示」可以临时看明文（粘贴时确认有没有截断） */\n.txt-wrap{position:relative;width:100%}\n.txt-wrap .txt{padding-right:52px}\n.eye{\n  position:absolute;right:6px;top:50%;transform:translateY(-50%);\n  padding:5px 9px;border-radius:8px;font-size:11px;font-weight:600;\n  color:var(--dim);border:1px solid var(--line);background:rgba(0,0,0,.35);\n  letter-spacing:.04em;\n}\n.eye:active{transform:translateY(-50%) scale(.95)}\n.eye.on{color:var(--hot-2);border-color:var(--hot-a45)}\n/* 标签在上、选项一排在下的设置项（装置形态） */\n.field.col{flex-direction:column;align-items:stretch;gap:0}\n.field.col .chips{margin-top:10px}\ntextarea{\n  width:100%;min-height:96px;margin-top:10px;padding:11px 12px;border-radius:12px;\n  border:1px solid var(--line);background:rgba(0,0,0,.35);color:var(--text);\n  font-size:12.5px;line-height:1.6;font-family:var(--font);resize:vertical;\n}\n.hint{font-size:11px;color:var(--dim-2);line-height:1.7;margin-top:8px}\n\n/* ---------- 吐司 ---------- */\n#toast{position:absolute;left:50%;bottom:12%;transform:translateX(-50%);z-index:99;\n  display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none}\n.tst{\n  padding:9px 16px;border-radius:999px;font-size:12px;\n  background:rgba(24,14,25,.95);border:1px solid var(--line-2);\n  box-shadow:0 8px 30px rgba(0,0,0,.6);animation:tin .25s;max-width:82vw;text-align:center;\n}\n@keyframes tin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}\n\n/* ---------- 首页快捷对象条 & 启动选人弹窗（剧情/多人/系统卡用） ---------- */\n.wearer-bar{\n  display:flex;align-items:center;justify-content:space-between;gap:8px;\n  padding:7px 11px;border-radius:12px;margin:0 0 8px;\n  border:1px solid var(--line);background:var(--card);font-size:12px;\n}\n.wearer-bar[hidden]{display:none}\n.wearer-bar.warn{border-color:rgba(235,168,102,.42);background:rgba(235,168,102,.08)}\n.wearer-bar .wb-txt{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dim)}\n.wearer-bar .wb-txt b{color:var(--text);font-weight:600}\n.wearer-bar.warn .wb-txt b{color:var(--amber)}\n.wearer-bar .wb-act{\n  flex:0 0 auto;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;\n  color:var(--cyan);border:1px solid var(--cyan-a40);background:var(--cyan-a08);\n  transition:transform .12s,opacity .15s;\n}\n.wearer-bar .wb-act:active{transform:scale(.95)}\n.wearer-bar .wb-act.locked{opacity:.42}\n\n#holder-modal{\n  position:absolute;inset:0;z-index:95;\n  display:flex;align-items:center;justify-content:center;padding:16px;\n  background:rgba(10,5,12,.76);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);\n}\n#holder-modal[hidden]{display:none}\n.hm-card{\n  width:100%;max-width:336px;padding:16px 15px 14px;border-radius:16px;\n  background:linear-gradient(180deg,#231426 0%,#160c18 100%);\n  border:1px solid var(--line-2);box-shadow:0 18px 48px rgba(0,0,0,.68);\n  display:flex;flex-direction:column;gap:10px;\n}\n.hm-title{font-size:15px;font-weight:700;color:var(--text);letter-spacing:.02em}\n.hm-sub{font-size:11.5px;color:var(--dim);line-height:1.55}\n.hm-sub b{color:var(--cyan)}\n.hm-lbl{font-size:11px;color:var(--dim-2);margin-top:2px}\n#hm-picker{display:flex;flex-direction:column;gap:8px}\n#hm-picker[hidden]{display:none}\n.hm-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:112px;overflow-y:auto}\n.hm-chip{\n  padding:6px 11px;border-radius:999px;font-size:12px;font-weight:500;\n  color:var(--text);background:var(--card-2);border:1px solid var(--line-2);\n  transition:background .15s,border-color .15s,transform .1s;\n}\n.hm-chip:active{transform:scale(.96)}\n.hm-chip.on{color:var(--cyan);background:var(--hot-a20);border-color:var(--cyan-a75)}\n.hm-empty{font-size:11.5px;color:var(--dim-2);padding:4px 0}\n.hm-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}\n.hm-primary{\n  flex:1 1 100%;padding:10px 14px;border-radius:12px;font-size:13px;font-weight:700;\n  color:#fbf6f0;background:linear-gradient(135deg,var(--hot) 0%,var(--hot-deep) 100%);\n  border:1px solid var(--hot-a55);letter-spacing:.04em;\n}\n.hm-primary:active{transform:scale(.98)}\n.hm-sec{\n  flex:1 1 0;padding:8px 10px;border-radius:10px;font-size:11.5px;font-weight:600;\n  color:var(--dim);background:var(--card);border:1px solid var(--line);\n}\n.hm-sec:active{transform:scale(.97)}\n\n/* ---------- 表单并行行 / 实时反馈条 / 音色簿内联命名 ---------- */\n.row2{display:flex;align-items:center;gap:8px;margin-top:8px;width:100%;flex-wrap:wrap}\n.row2>.txt{flex:1 1 0;min-width:0;width:auto}\n.row2>.mini{flex:0 0 auto;white-space:nowrap}\n.row2>.chip{flex:0 0 auto}\n.hint.act{\n  margin:0 0 10px;padding:8px 11px;border-radius:10px;\n  border:1px solid var(--cyan-a40);background:var(--cyan-a08);\n  color:var(--text);line-height:1.55;\n}\n.vb-edit[hidden]{display:none}\n.vb-edit .txt{flex:1 1 0;min-width:0;width:auto;padding:7px 9px;font-size:12px}\n.vb-edit .mini{flex:0 0 auto;padding:7px 11px}\n.vb-edit .mini.save{border-color:var(--hot-a45);color:var(--hot-2);background:var(--hot-a12);font-weight:700}\n.voicebook .mini.danger.armed{\n  border-color:rgba(255,120,90,.85);color:#fff2ec;\n  background:rgba(235,76,56,.36);font-weight:700;\n}\n\n/* ---------- 语音 / 设置页让出底部电源区（释放 ~108px 视口） ---------- */\n#shell[data-view=\"voice\"] .nowline,\n#shell[data-view=\"voice\"] .powerbar,\n#shell[data-view=\"config\"] .nowline,\n#shell[data-view=\"config\"] .powerbar{display:none}\n\n/* ---------- 酒红主题（TA 拿着遥控器）弹窗/吐司/下拉一致 ---------- */\n#shell.tgt-user .hm-card{background:linear-gradient(180deg,#291017 0%,#17080c 100%)}\n#shell.tgt-user .tst{background:rgba(28,10,15,.95)}\n#shell.tgt-user select option{background-color:#261217}\n\n/* ---------- 哑光香槟金键盘焦点 ---------- */\n#shell button:focus-visible,\n#shell input:focus-visible,\n#shell select:focus-visible,\n#shell textarea:focus-visible,\n#shell summary:focus-visible{outline:2px solid var(--cyan-a75);outline-offset:1px}\n\n/* ---------- 悬浮小窗 / 矮视口（如 368×582）紧凑留白 ---------- */\n@media (max-height:640px){\n  .bar{padding:calc(var(--safe-t) + 8px) 14px 8px}\n  .tgtbar{margin:0 14px 8px}\n  .tgt{padding:6px 4px}\n  .stage{padding:2px 14px 16px}\n  .hero{padding:2px 0}\n  .ring{width:min(184px,50vw,28vh);height:min(184px,50vw,28vh)}\n  .wave-wrap{height:46px;margin:6px 0 2px}\n  .nowline{padding:0 14px 7px}\n  .nowline input{padding:7px 10px;font-size:12.5px}\n  .powerbar{padding:8px 14px calc(var(--safe-b) + 8px)}\n  .power,.ghost{padding:11px 10px;font-size:13.5px;border-radius:13px}\n  .tab{padding:7px 4px calc(7px + var(--safe-b)/2)}\n  .tab b{font-size:15px;margin-bottom:2px}\n}\n@media (max-width:380px){\n  .panel{padding:12px}\n  details.panel.fold>summary{padding:12px}\n  details.panel.fold>.fold-body{padding:11px 12px 12px}\n  .field{gap:8px}\n  .txt{width:8em}\n}\n\n/* ---------- 窄屏弹窗按钮防折行 & 语音模型框放宽 ---------- */\n.hm-sec{flex:1 1 auto;white-space:nowrap;padding:8px 7px;font-size:11px}\n\n/* ---------- 顶栏弹出式五主题菜单（零纵向占位，全页签可切） ---------- */\n.theme-pop{\n  position:absolute;top:calc(var(--safe-t) + 46px);right:12px;z-index:96;\n  width:218px;padding:6px;border-radius:15px;\n  border:1px solid var(--line-2);background:rgba(24,12,26,.96);\n  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);\n  box-shadow:0 16px 40px rgba(0,0,0,.62);\n  display:flex;flex-direction:column;gap:3px;\n  animation:tpIn .16s cubic-bezier(.2,.8,.3,1);\n}\n.theme-pop[hidden]{display:none}\n@keyframes tpIn{from{opacity:0;transform:translateY(-6px) scale(.97)}to{opacity:1;transform:none}}\n.tp-hd{\n  padding:4px 8px 5px;font-size:10px;font-weight:700;letter-spacing:.14em;\n  color:var(--dim-2);text-transform:uppercase;border-bottom:1px solid var(--line);margin-bottom:2px;\n}\n.tp-item{\n  width:100%;padding:7px 9px;border-radius:10px;border:1px solid transparent;\n  display:flex;align-items:center;gap:9px;text-align:left;\n  color:var(--text);transition:background .14s,border-color .14s,transform .1s;\n}\n.tp-item:hover{background:var(--card-2)}\n.tp-item:active{transform:scale(.98)}\n.tp-item.on{\n  background:linear-gradient(180deg,var(--hot-a20),var(--hot-a12));\n  border-color:var(--hot-a55);\n}\n.tp-dot{\n  width:14px;height:14px;border-radius:50%;flex:none;\n  border:1.5px solid rgba(255,255,255,.35);box-shadow:0 1px 4px rgba(0,0,0,.3);\n}\n.tp-dot.d-min{background:linear-gradient(135deg,#c06cc2,#76207a)}\n.tp-dot.d-sfx{background:linear-gradient(135deg,#ff90cb,#ff3e90)}\n.tp-dot.d-dev{background:linear-gradient(135deg,#d6bd96,#8b3891)}\n.tp-dot.d-pink{\n  background:linear-gradient(135deg,#ffffff 0 46%,#ff83bc 54% 100%);\n  border-color:#e5488f;\n}\n.tp-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}\n.tp-txt b{font-size:12px;font-weight:700;color:var(--text);line-height:1.2}\n.tp-txt small{font-size:9.5px;color:var(--dim);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.tp-chk{font-size:12px;font-weight:800;color:var(--cyan);opacity:0;flex:none}\n.tp-item.on .tp-chk{opacity:1}\n/* 奶白微震主卡片 + 内嵌日/夜模式切换条 */\n.tp-group{\n  border-radius:11px;border:1px solid transparent;padding:2px;\n  transition:background .14s,border-color .14s;\n}\n.tp-group.on{\n  background:linear-gradient(180deg,var(--hot-a20),var(--hot-a12));\n  border-color:var(--hot-a55);\n}\n.tp-group .tp-item{padding:6px 7px;border:0;background:transparent}\n.tp-group .tp-item:hover{background:transparent}\n.tp-group .tp-item.on{background:transparent;border-color:transparent}\n.tp-mode-row{\n  display:grid;grid-template-columns:1fr 1fr;gap:4px;\n  margin:2px 6px 5px;padding:3px;border-radius:9px;\n  background:rgba(0,0,0,.26);border:1px solid var(--line);\n}\n.tp-seg{\n  padding:4px 6px;border-radius:7px;font-size:10.5px;font-weight:700;\n  color:var(--dim);text-align:center;white-space:nowrap;\n  transition:background .14s,color .14s,box-shadow .14s;\n}\n.tp-seg:active{transform:scale(.96)}\n.tp-seg.on{\n  color:#fff6f9;background:linear-gradient(180deg,var(--hot-a45),var(--hot-a28));\n  box-shadow:0 2px 6px rgba(0,0,0,.28);\n}\n\n/* ---------- 主题全局氛围覆盖层 ---------- */\n#shell[data-theme=\"pink\"]::after{display:none}\n.th-manga-lines,.th-sfx-layer{\n  position:absolute;inset:0;pointer-events:none;\n}\n.th-manga-lines{\n  inset:-42%;z-index:1;opacity:0;\n  background:repeating-conic-gradient(from 0deg at 50% 38%, rgba(255,168,212,.22) 0deg 1.4deg, transparent 1.4deg 8.5deg);\n  -webkit-mask-image:radial-gradient(circle at 50% 38%, transparent 20%, #000 58%);\n  mask-image:radial-gradient(circle at 50% 38%, transparent 20%, #000 58%);\n  transition:opacity .25s;\n}\n#shell[data-theme=\"sfx\"] .th-manga-lines{animation:thSpin 20s linear infinite}\n@keyframes thSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}\n.th-sfx-layer{z-index:6;overflow:hidden}\n.th-sfx-pop{\n  --dur:1.7s;--rot:0deg;\n  position:absolute;transform-origin:center center;will-change:transform,opacity;\n  filter:drop-shadow(0 0 9px rgba(255,86,158,.72)) drop-shadow(0 2px 0 rgba(40,6,26,.65));\n  animation:thSfxLife var(--dur,1.7s) cubic-bezier(.18,.88,.32,1) forwards;\n}\n@keyframes thSfxLife{\n  0%{opacity:0;transform:translate(-50%,-50%) scale(.4) rotate(var(--rot,0deg))}\n  15%{opacity:1;transform:translate(-50%,-50%) scale(1.1) rotate(calc(var(--rot,0deg) + 4deg))}\n  48%{opacity:.94;transform:translate(-50%,-54%) scale(1.01) rotate(calc(var(--rot,0deg) - 2deg))}\n  100%{opacity:0;transform:translate(-50%,-74%) scale(.9) rotate(var(--rot,0deg))}\n}\n#shell.th-peak-flash::before{\n  content:\"\";position:absolute;inset:0;pointer-events:none;z-index:90;\n  background:radial-gradient(circle at 50% 36%, rgba(255,236,226,.52), rgba(255,78,148,.30) 48%, transparent 80%);\n  animation:thFlash 1.05s ease-out forwards;\n}\n@keyframes thFlash{0%{opacity:1}32%{opacity:.84}100%{opacity:0}}\n\n/* ② 拟声词（日系搏动水晶心）主题样式 */\n#shell[data-theme=\"sfx\"]{\n  background-color:#1c0718;\n  background-image:\n    radial-gradient(rgba(255,148,198,.15) 1.1px, transparent 1.1px),\n    radial-gradient(110% 65% at 50% 24%, rgba(255,86,158,.34), transparent 65%),\n    linear-gradient(180deg,#2d0d24 0%, #1d0819 52%, #120511 100%);\n  background-size:10px 10px, 100% 100%, 100% 100%;\n}\n#shell[data-theme=\"sfx\"] .ring{display:none}\n.th-heart-box{\n  display:none;position:relative;width:min(234px,58vw,30vh);height:min(224px,56vw,29vh);\n  place-items:center;cursor:pointer;touch-action:none;user-select:none;\n}\n#shell[data-theme=\"sfx\"] .th-heart-box{display:grid}\n.th-heart-box canvas{position:absolute;inset:0;width:100%;height:100%}\n.th-heart-ro{position:relative;z-index:3;text-align:center;margin-top:-8px;pointer-events:none}\n.th-heart-ro .hbig{\n  font-family:\"Hiragino Maru Gothic ProN\",\"Yuanti SC\",\"PingFang SC\",sans-serif;\n  font-size:clamp(36px,12vw,50px);font-weight:900;color:#fff7fb;line-height:1;\n  -webkit-text-stroke:1.6px #ff4f98;text-shadow:0 3px 0 #8c144e,0 0 22px rgba(255,86,158,.82);\n  font-variant-numeric:tabular-nums;\n}\n.th-heart-ro .hbig small{font-size:.38em;-webkit-text-stroke:0;color:#ffc4e2;text-shadow:none;margin-left:2px}\n.th-heart-ro .htag{\n  display:inline-block;margin-top:5px;padding:2px 10px;border-radius:999px;font-size:10.5px;font-weight:700;\n  color:#fff5fa;background:rgba(255,76,152,.38);border:1px solid rgba(255,176,216,.65);\n}\n.th-sfx-strip{\n  display:none;flex-direction:column;gap:5px;margin:2px 0 4px;padding:8px 10px;border-radius:13px;\n  border:1.5px solid rgba(255,152,202,.44);\n  background:linear-gradient(180deg,rgba(255,88,158,.15),rgba(92,16,56,.24));\n}\n#shell[data-theme=\"sfx\"] .th-sfx-strip{display:flex}\n.th-erow{display:flex;align-items:center;gap:7px;font-size:10.5px;font-weight:700;color:#ffe2f0}\n.th-erow .el{width:62px;flex:none}\n.th-erow .et{flex:1;height:7px;border-radius:999px;background:rgba(255,210,232,.14);overflow:hidden}\n.th-erow .ef{height:100%;border-radius:999px;transition:width .2s}\n.th-erow .ef.san{background:linear-gradient(90deg,#9ee7ff,#c7a8ff)}\n.th-erow .ef.ple{background:linear-gradient(90deg,#ff8ac2,#ff3f8e,#ffe3f1)}\n.th-erow .ev{width:38px;text-align:right;font-variant-numeric:tabular-nums;color:#ffc4e0}\n\n/* ④ 暗夜微震台 / ⑤ 粉白微震共享真机舞台样式 */\n#shell[data-theme=\"device\"] .ring,\n#shell[data-theme=\"pink\"] .ring{display:none}\n.th-dev-box{\n  display:none;position:relative;width:100%;max-width:300px;min-height:min(232px,31vh);\n  flex-direction:column;align-items:center;justify-content:center;gap:4px;\n  cursor:pointer;touch-action:none;user-select:none;\n}\n#shell[data-theme=\"device\"] .th-dev-box,\n#shell[data-theme=\"pink\"] .th-dev-box{display:flex}\n.th-dev-stage{position:relative;width:196px;height:170px;display:grid;place-items:center}\n.th-dev-stage canvas{position:absolute;inset:-14px;width:calc(100% + 28px);height:calc(100% + 28px);pointer-events:none}\n.th-dev-svg{position:relative;z-index:2;width:154px;height:154px;display:grid;place-items:center;will-change:transform}\n.th-dev-svg svg{width:148px;height:148px;overflow:visible;filter:drop-shadow(0 8px 22px rgba(0,0,0,.62))}\n.th-dev-ro{display:flex;align-items:baseline;gap:9px;pointer-events:none;font-variant-numeric:tabular-nums}\n.th-dev-ro .dbig{\n  font-family:\"Playfair Display\",\"Didot\",\"Georgia\",serif;font-style:italic;\n  font-size:34px;font-weight:700;color:#fff3f7;line-height:1;\n  text-shadow:0 0 18px rgba(244,72,132,.62);\n}\n.th-dev-ro .dbig small{font-size:14px;font-style:normal;color:var(--cyan);margin-left:2px}\n.th-dev-ro .dmeta{font-size:11px;color:var(--hot-2);letter-spacing:.06em}\n@media (max-height:640px){\n  .th-dev-box{min-height:158px;gap:2px}\n  .th-dev-stage{width:154px;height:128px}\n  .th-dev-svg{width:120px;height:120px}\n  .th-dev-svg svg{width:116px;height:116px}\n  .th-dev-ro .dbig{font-size:27px}\n}\n\n/* 波形区随主题差异化 */\n#shell[data-theme=\"device\"] .wave-wrap{\n  border-color:transparent;background:transparent;height:74px;\n  -webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 10%,#000 90%,transparent 100%);\n  mask-image:linear-gradient(90deg,transparent 0%,#000 10%,#000 90%,transparent 100%);\n}\n#shell[data-theme=\"sfx\"] .wave-wrap{\n  border:1.5px dashed rgba(255,148,200,.42);background:rgba(255,72,148,.08);height:72px;\n}\n#shell[data-theme=\"sfx\"] .wave-tag{color:#ffc4e0;font-weight:700}\n\n/* ⑤ 粉白微震主题（纯粹糖果粉白浅色风格 × 樱粉硅胶装置微震台） */\n#shell[data-theme=\"pink\"]{\n  --bg:#fff6fa;\n  --h-soft:#ffe6f2;\n  --bg-glow-1:rgba(255,131,188,.24);\n  --bg-glow-2:rgba(229,72,143,.10);\n  --card:rgba(255,255,255,.90);\n  --card-2:rgba(255,244,250,.95);\n  --line:rgba(229,72,143,.20);\n  --line-2:rgba(229,72,143,.38);\n  --hot:#ff83bc;\n  --hot-2:#e5488f;\n  --hot-deep:#d4327c;\n  --hot-a12:rgba(255,131,188,.14);\n  --hot-a20:rgba(255,131,188,.24);\n  --hot-a28:rgba(255,131,188,.34);\n  --hot-a35:rgba(255,131,188,.42);\n  --hot-a45:rgba(229,72,143,.48);\n  --hot-a55:rgba(229,72,143,.58);\n  --hot-a75:rgba(229,72,143,.78);\n  --cyan:#e5488f;\n  --cyan-a08:rgba(229,72,143,.10);\n  --cyan-a40:rgba(229,72,143,.40);\n  --cyan-a75:rgba(229,72,143,.78);\n  --amber:#d46b1a;\n  --text:#341526;\n  --dim:#7c4a64;\n  --dim-2:#9e6b86;\n  color-scheme:light;\n  background-color:#fff6fa;\n  background-image:\n    radial-gradient(120% 62% at 50% 10%, rgba(255,131,188,.26) 0%, rgba(255,198,224,.14) 44%, transparent 72%),\n    radial-gradient(90% 50% at 88% 86%, rgba(255,152,202,.16) 0%, transparent 65%),\n    linear-gradient(180deg,#ffedf5 0%,#fff9fc 48%,#ffedf5 100%);\n}\n#shell[data-theme=\"pink\"].tgt-user{\n  --bg:#fff2f5;\n  --h-soft:#ffdde7;\n  --card:rgba(255,255,255,.91);\n  --card-2:rgba(255,240,245,.96);\n  --line:rgba(184,31,77,.22);\n  --line-2:rgba(184,31,77,.42);\n  --hot:#e64676;\n  --hot-2:#b81f4d;\n  --hot-deep:#9e1640;\n  --hot-a12:rgba(230,70,118,.14);\n  --hot-a20:rgba(230,70,118,.24);\n  --hot-a28:rgba(230,70,118,.34);\n  --hot-a35:rgba(230,70,118,.42);\n  --hot-a45:rgba(184,31,77,.48);\n  --hot-a55:rgba(184,31,77,.58);\n  --hot-a75:rgba(184,31,77,.78);\n  --cyan:#b81f4d;\n  --cyan-a08:rgba(184,31,77,.10);\n  --cyan-a40:rgba(184,31,77,.40);\n  --cyan-a75:rgba(184,31,77,.78);\n  --text:#36101c;\n  --dim:#853b52;\n  --dim-2:#a66075;\n  background-color:#fff2f5;\n  background-image:\n    radial-gradient(120% 62% at 50% 10%, rgba(230,70,118,.22) 0%, rgba(255,180,202,.14) 44%, transparent 72%),\n    radial-gradient(90% 50% at 88% 86%, rgba(230,70,118,.14) 0%, transparent 65%),\n    linear-gradient(180deg,#ffe6ee 0%,#fff6f9 48%,#ffe4ec 100%);\n}\n/* 粉白主题下的微震台：柔白瓷光托盘 + 樱粉柔影 + 清晰梅黑读数 */\n#shell[data-theme=\"pink\"] .th-dev-stage::before{\n  content:\"\";position:absolute;width:154px;height:154px;border-radius:50%;pointer-events:none;\n  background:radial-gradient(circle,rgba(255,255,255,.96) 0%,rgba(255,235,245,.72) 62%,transparent 76%);\n  border:1.5px solid var(--line);\n  box-shadow:0 10px 28px rgba(229,72,143,.16),inset 0 0 0 6px rgba(255,255,255,.65);\n}\n#shell[data-theme=\"pink\"] .th-dev-svg svg{\n  filter:drop-shadow(0 10px 20px rgba(229,72,143,.30));\n}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-svg svg{\n  filter:drop-shadow(0 10px 20px rgba(184,31,77,.30));\n}\n#shell[data-theme=\"pink\"] .th-dev-ro{align-items:center;gap:8px;margin-top:2px}\n#shell[data-theme=\"pink\"] .th-dev-ro .dbig{\n  color:var(--text);text-shadow:0 2px 12px rgba(229,72,143,.18);\n}\n#shell[data-theme=\"pink\"] .th-dev-ro .dbig small{color:var(--hot-2);font-weight:700}\n#shell[data-theme=\"pink\"] .th-dev-ro .dmeta{\n  padding:3px 10px;border-radius:999px;font-size:10.5px;font-weight:700;letter-spacing:.03em;\n  background:rgba(255,255,255,.94);border:1.5px solid var(--line-2);color:var(--hot-2);\n  box-shadow:0 2px 8px rgba(229,72,143,.12);white-space:nowrap;\n}\n@media (max-height:640px){\n  #shell[data-theme=\"pink\"] .th-dev-stage::before{width:120px;height:120px}\n}\n\n/* 粉白主题全组件浅色高可读适配 */\n#shell[data-theme=\"pink\"] .bar{\n  background:linear-gradient(180deg,rgba(255,255,255,.84) 0%,rgba(255,255,255,.32) 82%,transparent 100%);\n  backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);\n}\n#shell[data-theme=\"pink\"] .logo{\n  border-radius:50%;background:#fff;border:2px solid var(--hot-2);\n  padding:3px;filter:none;box-shadow:0 2px 6px rgba(229,72,143,.26);\n}\n#shell[data-theme=\"pink\"] .logo svg{width:20px;height:20px}\n#shell[data-theme=\"pink\"] .brand .ver{color:var(--dim);font-weight:600}\n#shell[data-theme=\"pink\"] .conn{\n  background:rgba(255,255,255,.92);border:1.5px solid var(--line-2);\n  box-shadow:0 2px 8px rgba(229,72,143,.14);font-weight:600;\n}\n#shell[data-theme=\"pink\"] .bar-btn{\n  background:rgba(255,255,255,.90);border:1.5px solid var(--line-2);color:var(--text);\n  box-shadow:0 2px 6px rgba(229,72,143,.14);\n}\n#shell[data-theme=\"pink\"] .bar-btn.bar-th{color:var(--hot-2)}\n#shell[data-theme=\"pink\"] .bar-btn.bar-th.on{background:var(--hot-2);border-color:var(--hot-2);color:#fff}\n#shell[data-theme=\"pink\"] .tgtbar{\n  background:rgba(255,255,255,.94);border:1.5px solid var(--line-2);\n  backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);\n  box-shadow:0 3px 12px rgba(229,72,143,.12);\n}\n#shell[data-theme=\"pink\"] .tgtbar.locked{opacity:1;background:rgba(255,255,255,.94)}\n#shell[data-theme=\"pink\"] .tgtbar.locked .tgt-ind{filter:saturate(.82)}\n#shell[data-theme=\"pink\"] .tgtbar.locked .tgt:not(.on){opacity:.72}\n#shell[data-theme=\"pink\"] .tgt-ind{\n  background:linear-gradient(135deg,var(--hot),var(--hot-2));\n  border-color:transparent;box-shadow:0 2px 8px var(--hot-a35);\n}\n#shell[data-theme=\"pink\"] .tgt.on{color:#fff}\n#shell[data-theme=\"pink\"] #v-chat,\n#shell[data-theme=\"pink\"] #v-voice,\n#shell[data-theme=\"pink\"] #v-config{\n  padding-top:8px;\n}\n#shell[data-theme=\"pink\"] .wave-wrap{\n  background:rgba(255,255,255,.90);border:1.5px solid var(--line-2);\n  box-shadow:0 3px 12px rgba(229,72,143,.10);\n}\n#shell[data-theme=\"pink\"] .wave-tag{color:var(--hot-2);font-weight:700}\n#shell[data-theme=\"pink\"] .phase-head{\n  padding:4px 10px;border-radius:10px;background:rgba(255,255,255,.92);\n  border:1px solid var(--line);box-shadow:0 2px 8px rgba(229,72,143,.08);\n}\n#shell[data-theme=\"pink\"] .phases{\n  margin:6px 0 4px;padding:5px 8px;border-radius:10px;\n  background:rgba(255,255,255,.92);border:1px solid var(--line);\n  box-shadow:0 2px 8px rgba(229,72,143,.08);\n}\n#shell[data-theme=\"pink\"] .phase{height:5px;background:rgba(229,72,143,.18);border:0}\n#shell[data-theme=\"pink\"] .phase i{background:linear-gradient(90deg,var(--hot),var(--hot-2))}\n#shell[data-theme=\"pink\"] .freeze{background:rgba(255,255,255,.92);border-color:var(--hot-2);color:var(--hot-2)}\n#shell[data-theme=\"pink\"] .gate button{\n  background:rgba(255,255,255,.92);border:1.5px solid var(--line);color:var(--dim);font-weight:600;\n}\n#shell[data-theme=\"pink\"] .gate button.on{\n  background:linear-gradient(135deg,#fff0f7,#ffe0ef);border-color:var(--hot-2);color:var(--hot-deep);\n  box-shadow:0 3px 10px var(--hot-a20);\n}\n#shell[data-theme=\"pink\"] .panel{\n  border:1.5px solid var(--line);box-shadow:0 4px 14px rgba(229,72,143,.09);\n  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);\n}\n#shell[data-theme=\"pink\"] .panel h3 .tag.ok,\n#shell[data-theme=\"pink\"] details.panel.fold>summary .tag.ok{\n  color:#147a4f;background:rgba(31,166,111,.14);border-color:rgba(31,166,111,.38);\n}\n#shell[data-theme=\"pink\"] .mode{background:#fff8fc;border:1.5px solid var(--line)}\n#shell[data-theme=\"pink\"] .mode svg{color:var(--hot-2);opacity:.85}\n#shell[data-theme=\"pink\"] .mode.lk{opacity:.68;background:rgba(255,255,255,.90)}\n#shell[data-theme=\"pink\"] .mode.lk::after{color:#c85210;font-weight:800;opacity:1}\n#shell[data-theme=\"pink\"] .mode.on{\n  background:linear-gradient(135deg,var(--hot),var(--hot-2));\n  border-color:transparent;box-shadow:0 4px 12px var(--hot-a35);\n}\n#shell[data-theme=\"pink\"] .mode.on svg,\n#shell[data-theme=\"pink\"] .mode.on span{color:#fff}\n#shell[data-theme=\"pink\"] #v-device.locked .mode.on{\n  background:linear-gradient(135deg,var(--hot),var(--hot-2));border-color:transparent;\n}\n#shell[data-theme=\"pink\"] input[type=range]::-webkit-slider-runnable-track{\n  background:linear-gradient(90deg,var(--hot-2) var(--p,50%),rgba(229,72,143,.18) var(--p,50%));\n}\n#shell[data-theme=\"pink\"] input[type=range]::-webkit-slider-thumb{\n  background:#fff;border:3px solid var(--hot-2);box-shadow:0 2px 8px rgba(229,72,143,.34);\n}\n#shell[data-theme=\"pink\"] input[type=range]::-moz-range-track{background:rgba(229,72,143,.18)}\n#shell[data-theme=\"pink\"] input[type=range]::-moz-range-progress{background:var(--hot-2)}\n#shell[data-theme=\"pink\"] input[type=range]::-moz-range-thumb{background:#fff;border:3px solid var(--hot-2)}\n#shell[data-theme=\"pink\"] .chip{background:#fff;border-color:var(--line);color:var(--dim)}\n#shell[data-theme=\"pink\"] .chip.on{background:var(--hot-2);border-color:var(--hot-2);color:#fff}\n#shell[data-theme=\"pink\"] .chip.save{background:linear-gradient(135deg,var(--hot),var(--hot-2));border-color:transparent;color:#fff}\n#shell[data-theme=\"pink\"] .chip.danger-btn{color:#bf2640;background:#fff0f3;border-color:rgba(217,56,90,.42)}\n#shell[data-theme=\"pink\"] .chip.danger-btn.armed{color:#fff;background:#d9385a;border-color:#b81f4d}\n#shell[data-theme=\"pink\"] .nowline input,\n#shell[data-theme=\"pink\"] .txt,\n#shell[data-theme=\"pink\"] .num,\n#shell[data-theme=\"pink\"] textarea,\n#shell[data-theme=\"pink\"] select,\n#shell[data-theme=\"pink\"] select.txt,\n#shell[data-theme=\"pink\"] .voicebook select,\n#shell[data-theme=\"pink\"] .relay input{\n  background:#fff;color:var(--text);border:1.5px solid var(--line-2);color-scheme:light;\n}\n#shell[data-theme=\"pink\"] select option,\n#shell[data-theme=\"pink\"] .voicebook select option{background-color:#fff;color:#341526}\n#shell[data-theme=\"pink\"] .eye{background:#fff5fa;border-color:var(--line-2);color:var(--dim)}\n#shell[data-theme=\"pink\"] .nowline{\n  padding:6px 16px 8px;\n  background:linear-gradient(180deg,rgba(255,245,250,0) 0%,rgba(255,245,250,.90) 32%);\n}\n#shell[data-theme=\"pink\"] .begbar{\n  padding:8px 16px 6px;\n  background:linear-gradient(180deg,rgba(255,245,250,0) 0%,rgba(255,245,250,.90) 28%);\n}\n#shell[data-theme=\"pink\"] .powerbar{\n  background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(255,245,250,.97));\n  border-top:1.5px solid var(--line);\n}\n#shell[data-theme=\"pink\"] .power{\n  background:linear-gradient(135deg,var(--hot),var(--hot-2));color:#fff;\n  box-shadow:0 6px 16px var(--hot-a35);\n}\n#shell[data-theme=\"pink\"] .power.stop{\n  background:linear-gradient(135deg,#6b3654,#3c182c);color:#fff;border:0;\n}\n#shell[data-theme=\"pink\"] .ghost{background:#fff;border-color:var(--line-2);border-width:1.5px;color:var(--hot-2)}\n#shell[data-theme=\"pink\"] .dock{\n  background:rgba(255,255,255,.94);border-top:1.5px solid var(--line);\n  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);\n}\n#shell[data-theme=\"pink\"] .tab.on{color:var(--hot-2);font-weight:700}\n#shell[data-theme=\"pink\"] .beg{\n  background:linear-gradient(180deg,#fff7ec,#ffedd6);border:1.5px solid #e08d38;\n}\n#shell[data-theme=\"pink\"] .beg b{color:#a04808}\n#shell[data-theme=\"pink\"] .beg i{color:#7f5232}\n#shell[data-theme=\"pink\"] .beg:disabled{\n  opacity:1;background:#fff8f2;border-color:rgba(217,123,34,.42);\n}\n#shell[data-theme=\"pink\"] .beg:disabled b{color:#b0682c}\n#shell[data-theme=\"pink\"] .beg:disabled i{color:#947059}\n#shell[data-theme=\"pink\"] .lockbar{background:rgba(255,244,248,.94);border-color:var(--hot-2)}\n#shell[data-theme=\"pink\"].tgt-user .lockbar{margin:0 0 6px;padding:7px 11px;gap:2px}\n#shell[data-theme=\"pink\"].tgt-user .hero{padding:2px 0 0}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-box{min-height:170px}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-stage{width:162px;height:136px}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-stage::before{width:128px;height:128px}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-svg{width:128px;height:128px}\n#shell[data-theme=\"pink\"].tgt-user .th-dev-svg svg{width:122px;height:122px}\n#shell[data-theme=\"pink\"].tgt-user .wave-wrap{margin:6px 0 2px;height:54px}\n#shell[data-theme=\"pink\"].tgt-user .gate{margin:6px 0 2px}\n#shell[data-theme=\"pink\"] .wearer-bar{background:rgba(255,255,255,.92);border:1.5px solid var(--line)}\n#shell[data-theme=\"pink\"] .wearer-bar.warn{background:#fff8ed;border-color:rgba(217,123,34,.48)}\n#shell[data-theme=\"pink\"] .recl{background:#fff;border-color:var(--line)}\n#shell[data-theme=\"pink\"] .recl .b{background:#fff5fa}\n#shell[data-theme=\"pink\"] .vlog{background:rgba(255,250,253,.96);color:var(--text);border-color:var(--line)}\n#shell[data-theme=\"pink\"] .vlog .lg.ok{color:#147a4f}\n#shell[data-theme=\"pink\"] .vlog .lg.err{color:#c92a49}\n#shell[data-theme=\"pink\"] .danger-note{background:#fff1f3;border-color:rgba(217,56,90,.42);color:#7d1c30}\n#shell[data-theme=\"pink\"] .danger-note b{color:#b81f4d}\n#shell[data-theme=\"pink\"] .msg .bubble{background:rgba(255,255,255,.94);border-color:var(--line);color:var(--text)}\n#shell[data-theme=\"pink\"] .msg.me .bubble{background:rgba(255,230,242,.92);border-color:var(--line-2)}\n#shell[data-theme=\"pink\"] .msg.sys .bubble{background:rgba(255,255,255,.80);color:var(--dim)}\n#shell[data-theme=\"pink\"] .vplay{background:#fff;border-color:var(--line-2);color:var(--dim)}\n#shell[data-theme=\"pink\"] .vplay.on{background:var(--hot-2);border-color:var(--hot-2);color:#fff}\n#shell[data-theme=\"pink\"] .vplay.on .ico{color:#fff}\n#shell[data-theme=\"pink\"] .tag{background:#fff;border-color:var(--line-2);color:var(--hot-2)}\n#shell[data-theme=\"pink\"] .tag.ok{background:#eafaf3;border-color:#1fa66f;color:#147a4f}\n#shell[data-theme=\"pink\"] .sw{background:rgba(229,72,143,.18);border-color:var(--line-2)}\n#shell[data-theme=\"pink\"] .sw i{background:#fff;box-shadow:0 1px 4px rgba(52,21,38,.24)}\n#shell[data-theme=\"pink\"] .mini{background:#fff;border-color:var(--line-2);color:var(--dim)}\n#shell[data-theme=\"pink\"] .relay button{background:linear-gradient(135deg,var(--hot),var(--hot-2));color:#fff}\n#shell[data-theme=\"pink\"] #holder-modal{background:rgba(52,21,38,.45)}\n#shell[data-theme=\"pink\"] .hm-card{background:#fff;border:2px solid var(--line-2);box-shadow:0 18px 48px rgba(176,34,102,.28)}\n#shell[data-theme=\"pink\"] .hm-chip{background:#fff5fa;color:var(--text);border-color:var(--line-2)}\n#shell[data-theme=\"pink\"] .hm-chip.on{background:var(--hot-2);color:#fff;border-color:var(--hot-2)}\n#shell[data-theme=\"pink\"] .hm-primary{background:linear-gradient(135deg,var(--hot),var(--hot-2));color:#fff;border:0}\n#shell[data-theme=\"pink\"] .hm-sec{background:#fff5fa;color:var(--dim);border-color:var(--line)}\n#shell[data-theme=\"pink\"] .tst{background:rgba(52,21,38,.94);color:#fff;border-color:rgba(255,156,204,.55);box-shadow:0 8px 24px rgba(176,34,102,.32)}\n#shell[data-theme=\"pink\"] .theme-pop{\n  background:rgba(255,255,255,.97);border:1.5px solid var(--line-2);\n  box-shadow:0 12px 32px rgba(176,34,102,.24);\n}\n#shell[data-theme=\"pink\"] .tp-item:hover{background:#fff3f9}\n#shell[data-theme=\"pink\"] .tp-item.on{background:var(--h-soft,#ffe6f2);border-color:var(--line-2)}\n#shell[data-theme=\"pink\"] .tp-group.on{background:var(--h-soft,#ffe6f2);border-color:var(--line-2)}\n#shell[data-theme=\"pink\"] .tp-group .tp-item:hover,\n#shell[data-theme=\"pink\"] .tp-group .tp-item.on{background:transparent;border-color:transparent}\n#shell[data-theme=\"pink\"] .tp-mode-row{background:rgba(229,72,143,.10);border-color:var(--line)}\n#shell[data-theme=\"pink\"] .tp-seg{color:var(--dim)}\n#shell[data-theme=\"pink\"] .tp-seg.on{\n  background:#fff;color:var(--hot-2);\n  box-shadow:0 2px 8px rgba(229,72,143,.18);\n}\n";
  var HTML = "<div id=\"shell\">\n  <div class=\"th-manga-lines\" id=\"th-manga-lines\" aria-hidden=\"true\"></div>\n  <div class=\"th-sfx-layer\" id=\"th-sfx-layer\" aria-hidden=\"true\"></div>\n\n  <header class=\"bar\">\n    <div class=\"brand\">\n      <span class=\"logo\" aria-hidden=\"true\"><svg viewBox=\"7 6 50 50\" xmlns=\"http://www.w3.org/2000/svg\"><defs><linearGradient id=\"lgPod\" x1=\"0\" y1=\"0\" x2=\".35\" y2=\"1\"><stop offset=\"0\" stop-color=\"#b25cb4\"/><stop offset=\".5\" stop-color=\"#8c3291\"/><stop offset=\"1\" stop-color=\"#5e1868\"/></linearGradient><linearGradient id=\"lgArm\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#9c43a1\"/><stop offset=\".6\" stop-color=\"#78247e\"/><stop offset=\"1\" stop-color=\"#561462\"/></linearGradient><linearGradient id=\"lgShade\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\".55\" stop-color=\"#2a0630\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#2a0630\" stop-opacity=\".45\"/></linearGradient><linearGradient id=\"lgGold\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ead9be\"/><stop offset=\".5\" stop-color=\"#cdb391\"/><stop offset=\"1\" stop-color=\"#9f8262\"/></linearGradient></defs><path d=\"M19.4 33 C13.6 35.6 9.6 41.6 12.6 47.4 C15.8 53.6 28 53.4 36.4 47.2 C40.4 44.2 43.2 40.8 44.6 37.6\" fill=\"none\" stroke=\"url(#lgArm)\" stroke-width=\"8.8\" stroke-linecap=\"round\"/><g transform=\"translate(24 31) rotate(-24)\"><path d=\"M0 -5 C6 -6.4 12 -8.6 19.5 -8.5 C27.5 -8.4 32 -4.6 32 0 C32 4.6 27.5 8.4 19.5 8.5 C12 8.6 6 6.4 0 5 Z\" fill=\"url(#lgPod)\"/><path d=\"M0 -5 C6 -6.4 12 -8.6 19.5 -8.5 C27.5 -8.4 32 -4.6 32 0 C32 4.6 27.5 8.4 19.5 8.5 C12 8.6 6 6.4 0 5 Z\" fill=\"url(#lgShade)\"/><path d=\"M-5.6 -4.9 Q-6.5 0 -5.6 4.9 L0.7 5.3 Q1.7 0 0.7 -5.3 Z\" fill=\"url(#lgGold)\"/><path d=\"M0.7 -5.3 Q1.7 0 0.7 5.3\" fill=\"none\" stroke=\"#6b5238\" stroke-opacity=\".45\" stroke-width=\".6\"/></g></svg></span>\n      <b>TOY<i>·</i>LINK</b>\n      <span class=\"ver\" id=\"brand-ver\"></span>\n    </div>\n    <div class=\"conn\" id=\"conn\"><span class=\"dot\" id=\"dot\"></span><span id=\"conn-txt\">待机</span></div>\n    <button class=\"bar-btn bar-th\" id=\"btn-theme\" type=\"button\" title=\"切换界面主题\" aria-label=\"切换界面主题\" aria-haspopup=\"true\" aria-expanded=\"false\"><svg viewBox=\"0 0 20 20\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\"><circle cx=\"10\" cy=\"10\" r=\"7.5\" stroke=\"currentColor\" stroke-width=\"1.6\"/><circle cx=\"7.4\" cy=\"8.2\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"12.6\" cy=\"8.2\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"10\" cy=\"12.5\" r=\"1.5\" fill=\"currentColor\"/></svg></button>\n    <button class=\"bar-btn\" id=\"btn-size\" type=\"button\" aria-label=\"切换全屏/悬浮\">⤢</button>\n    <button class=\"bar-btn\" id=\"btn-close\" type=\"button\" aria-label=\"收起\">✕</button>\n  </header>\n\n  <!-- ============ 作用对象（常驻在面板最上方） ============\n       这一档决定的不是\"参数\"，而是整台机器谁说了算：\n       你操控 → 它是一台遥控台；TA 操控 → 它是一块只读仪表。 -->\n  <div class=\"tgtbar\" id=\"tgtbar\" data-t=\"char\">\n    <span class=\"tgt-ind\" aria-hidden=\"true\"></span>\n    <button class=\"tgt on\" id=\"tgt-char\" data-t=\"char\" type=\"button\">\n      <b>你拿着遥控器</b><i>装置在 TA 身上</i>\n    </button>\n    <button class=\"tgt\" id=\"tgt-user\" data-t=\"user\" type=\"button\">\n      <b>TA 拿着遥控器</b><i>装置在你身上</i>\n    </button>\n    <button class=\"tgt\" id=\"tgt-self\" data-t=\"self\" type=\"button\" title=\"遥控器和装置都在你这\">\n      <b>自己玩</b><i>装置遥控都在你</i>\n    </button>\n  </div>\n\n  <!-- ============ 设备页 ============ -->\n  <main class=\"stage\" id=\"v-device\">\n    <div class=\"wearer-bar\" id=\"wearer-bar\" hidden>\n      <span class=\"wb-txt\" id=\"wearer-txt\"></span>\n      <button class=\"wb-act\" id=\"btn-wearer\" type=\"button\">换人</button>\n    </div>\n    <div class=\"lockbar\" id=\"lockbar\" hidden>\n      <b>遥控器在 TA 手里</b>\n      <span>档位由 TA 决定。下面的按钮只是\"催一下\"，TA 回复到了这里才会更新成现在的档位。</span>\n    </div>\n\n    <section class=\"hero\" id=\"hero-box\">\n      <div class=\"ring off\" id=\"ring\">\n        <svg viewBox=\"0 0 120 120\" aria-hidden=\"true\">\n          <defs>\n            <linearGradient id=\"gr\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n              <stop class=\"s1\" offset=\"0%\" stop-color=\"#d6bd96\"/>\n              <stop class=\"s2\" offset=\"55%\" stop-color=\"#c06cc2\"/>\n              <stop class=\"s3\" offset=\"100%\" stop-color=\"#e2b6df\"/>\n            </linearGradient>\n          </defs>\n          <circle class=\"trk\" cx=\"60\" cy=\"60\" r=\"52\"/>\n          <circle class=\"val2\" id=\"ring2\" cx=\"60\" cy=\"60\" r=\"43\"\n                  stroke-dasharray=\"0 999\"/>\n          <circle class=\"val\" id=\"ring1\" cx=\"60\" cy=\"60\" r=\"52\"\n                  stroke-dasharray=\"0 999\"/>\n        </svg>\n        <div class=\"readout\">\n          <div class=\"big\" id=\"big\">0<small>%</small></div>\n          <div class=\"sub\" id=\"sub\">8.4 Hz</div>\n          <div class=\"mode-tag\" id=\"mtag\">待机</div>\n        </div>\n      </div>\n\n      <div class=\"th-heart-box\" id=\"th-heart-box\">\n        <canvas id=\"th-heart-cv\" aria-hidden=\"true\"></canvas>\n        <div class=\"th-heart-ro\">\n          <div class=\"hbig\" id=\"th-heart-pct\">0<small>%</small></div>\n          <div class=\"htag\" id=\"th-heart-tag\">待机 ♥</div>\n        </div>\n      </div>\n\n      <div class=\"th-dev-box\" id=\"th-dev-box\">\n        <div class=\"th-dev-stage\">\n          <canvas id=\"th-dev-cv\" aria-hidden=\"true\"></canvas>\n          <div class=\"th-dev-svg\" id=\"th-dev-svg\"></div>\n        </div>\n        <div class=\"th-dev-ro\">\n          <div class=\"dbig\" id=\"th-dev-pct\">0<small>%</small></div>\n          <div class=\"dmeta\" id=\"th-dev-meta\">贴式 · 待机</div>\n        </div>\n      </div>\n    </section>\n\n    <div class=\"th-sfx-strip\" id=\"th-sfx-strip\">\n      <div class=\"th-erow\"><span class=\"el\">理智残量</span><div class=\"et\"><div class=\"ef san\" id=\"th-san\" style=\"width:100%\"></div></div><span class=\"ev\" id=\"th-san-v\">100%</span></div>\n      <div class=\"th-erow\"><span class=\"el\">快感蓄积 ♥</span><div class=\"et\"><div class=\"ef ple\" id=\"th-ple\" style=\"width:0%\"></div></div><span class=\"ev\" id=\"th-ple-v\">0%</span></div>\n    </div>\n\n    <div class=\"wave-wrap\">\n      <span class=\"wave-tag\" id=\"wave-tag\">waveform</span>\n      <canvas id=\"wave\"></canvas>\n    </div>\n\n    <div class=\"phase-head\">\n      <span>累积 <b id=\"aro\">0</b>/100</span>\n      <span id=\"stage-name\">第 1 阶段 · 适应</span>\n      <span class=\"full-mark\" id=\"full-mark\" hidden>已满</span>\n    </div>\n    <div class=\"freeze\" id=\"freeze-tip\" hidden>AI 正在生成，剧情时间暂停 · 点这里立即继续</div>\n    <div class=\"phases\" id=\"phases\">\n      <div class=\"phase\"><i></i></div><div class=\"phase\"><i></i></div>\n      <div class=\"phase\"><i></i></div><div class=\"phase\"><i></i></div>\n      <div class=\"phase\"><i></i></div>\n    </div>\n\n    <!-- 装置在不在身上：左「贴上」、右「拿起」，并排两颗，选中的用琥珀色框出来。\n         贴上 = 刺激在走、阶段值累积；拿起 = 刺激停下、阶段值冻结。\n         （「临界」「冲刺」不在这儿 —— 它们是震动模式里的两个档，按阶段解锁。） -->\n    <div class=\"gate\">\n      <button type=\"button\" id=\"btn-put\">贴上</button>\n      <button type=\"button\" id=\"btn-take\">拿起</button>\n    </div>\n\n    <section class=\"panel\">\n      <h3>震动模式<span class=\"tag\" id=\"modes-tag\"></span></h3>\n      <div class=\"modes\" id=\"modes\"></div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>参数<span class=\"tag\" id=\"param-state\"></span></h3>\n      <label class=\"ctl\">\n        <div class=\"row\"><span>频率 FREQ</span><b id=\"fv\">8.4<em>Hz</em></b></div>\n        <input type=\"range\" id=\"freq\" min=\"1\" max=\"100\" value=\"42\">\n      </label>\n      <label class=\"ctl\">\n        <div class=\"row\"><span>强度 POWER</span><b id=\"pv\">62<em>%</em></b></div>\n        <input type=\"range\" id=\"pow\" min=\"1\" max=\"100\" value=\"62\">\n      </label>\n      <label class=\"ctl\">\n        <div class=\"row\"><span>限时 DURATION</span><b id=\"dv\">30<em>分</em></b></div>\n        <input type=\"range\" id=\"dur\" min=\"0\" max=\"90\" value=\"30\">\n      </label>\n      <div class=\"chips\" id=\"dur-chips\">\n        <button class=\"chip\" data-d=\"5\">5 分</button>\n        <button class=\"chip\" data-d=\"15\">15 分</button>\n        <button class=\"chip on\" data-d=\"30\">30 分</button>\n        <button class=\"chip\" data-d=\"60\">60 分</button>\n        <button class=\"chip\" data-d=\"0\">不限制</button>\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>联动</h3>\n      <div class=\"chips\">\n        <button class=\"chip on\" id=\"c-auto\">自动反应</button>\n        <button class=\"chip on\" id=\"c-freeze\" title=\"打开后，AI 出字期间累积值暂停推进，等它写完再接着走\">等回复再走</button>\n        <button class=\"chip on\" id=\"c-haptap\" title=\"切模式、启停、切换作用对象时震一下\">按键震动</button>\n        <button class=\"chip\" id=\"c-hapfol\" title=\"装置运行时按实时频率一直震。手机马达分辨不出频率，实际是断续的哒哒声，且费电发热\">跟随震动</button>\n        <button class=\"chip\" id=\"c-audio\">声波模拟</button>\n      </div>\n      <div class=\"hint\" id=\"auto-hint\"></div>\n      <div class=\"hint\" id=\"hap-hint\"></div>\n    </section>\n  </main>\n\n  <!-- ============ 反应页 ============\n       这一页是纯展示：文字 + 语音播放。不对 TA 说话（要说就在酒馆的输入框里说），\n       所以没有输入栏 —— 少了输入栏，整页的高度都留给反应本身。 -->\n  <main class=\"stage\" id=\"v-chat\" hidden>\n    <!-- 语音重写栏：不对 TA 说话，只用来指挥\"这一句台词该怎么念\"。\n         每一条反应下面都有「✎ 重写这句」，点它会把目标挂到这里。 -->\n    <form class=\"relay\" id=\"relay-form\" autocomplete=\"off\">\n      <div class=\"rtarget\" id=\"relay-target\">没选目标 · 点下面任意一条的「✎ 重写这句」</div>\n      <div class=\"rrow\">\n        <input id=\"relay-input\" type=\"text\" placeholder=\"你想要 TA 怎么喘…（例如：语速更慢一点、话再多一点）\" enterkeyhint=\"send\" disabled>\n        <button type=\"submit\" id=\"relay-go\" disabled>重新生成</button>\n      </div>\n      <div class=\"rrow\" style=\"margin-top:6px\">\n        <button type=\"button\" class=\"rmini\" id=\"relay-revert\" hidden>还原这句话</button>\n        <button type=\"button\" class=\"rmini\" id=\"relay-cancel\" hidden>取消选中</button>\n      </div>\n    </form>\n    <div class=\"feed\" id=\"feed\">\n      <div class=\"feed-empty\">\n        还没有声音<br>装置跑起来之后，TA 会发出什么声音会显示在这里</div>\n    </div>\n  </main>\n\n  <!-- ============ 语音设置页 ============\n       参考本地那个独立试音台（工具-TTS试音台.html）重做进面板：\n       连接、音色、合成参数、试听、缓存，都收在这一页。\n       设置页只留开关（是否出声），调试性质的东西不放那儿。 -->\n  <main class=\"stage\" id=\"v-voice\" hidden>\n    <section class=\"panel\">\n      <h3>语音状态<span class=\"tag\" id=\"vs-tag\"></span></h3>\n      <div class=\"hint\" id=\"vs-hint\">—</div>\n      <div class=\"chips\">\n        <button class=\"chip\" id=\"s-voice\">关</button>\n        <button class=\"chip\" id=\"c-voice-test\">试听一句</button>\n      </div>\n      <div class=\"field\" style=\"border-top:1px solid var(--line);margin-top:12px\">\n        <div class=\"lb\"><b>自动播放</b><small>面板拿到新反应时直接念出来。关掉则每条下面仍可手动点播放。</small></div>\n        <div class=\"sw on danger\" id=\"s-voiceauto\"><i></i></div>\n      </div>\n      <div class=\"danger-note\" id=\"vs-auto-warn\" hidden>\n        <b>自动播放开着</b> —— 面板每出一条新反应都会直接出声，不管你点没点。\n        在外面、戴耳机时忘了它，就是社死现场。不想冒这个险就关掉，需要时手动点「语音播放」。\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>语音音量</b><small>相对装置音的响度。</small></div>\n        <input class=\"num\" id=\"s-voicevol\" type=\"number\" min=\"0\" max=\"100\" step=\"5\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>启动时预热</b><small>装置启动后把每档固定的几句先合成好，用起来不卡。<br>注意：这会真的发 5 次合成请求，按你所用平台正常计费 —— 想省额度就别开。</small></div>\n        <div class=\"sw\" id=\"s-voicewarm\"><i></i></div>\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>连接</h3>\n      <div class=\"field col\">\n        <div class=\"lb\"><b>连到哪儿</b><small id=\"s-transport-note\"></small></div>\n        <!-- 两个互不相干的模式，各自记着自己的地址：\n             官网直连 = 打 Fish 官方端点；中转 = 打你自己填的中转地址。\n             切换时另一边的地址会被留着，来回切不用重填。 -->\n        <div class=\"gate\" id=\"s-transport\" style=\"margin-top:8px\">\n          <button type=\"button\" id=\"s-tp-official\">官网 api</button>\n          <button type=\"button\" id=\"s-tp-relay\">中转 api</button>\n        </div>\n      </div>\n      <!-- 平台与地址是一回事的两面：平台决定官方地址、音色字段名与请求协议，\n           所以放在同一处双向联动 —— 选平台自动填它的官方地址，手改地址则认回平台。 -->\n      <div class=\"field col\">\n        <div class=\"lb\"><b>合成平台</b><small id=\"s-plat-note\"></small></div>\n        <div class=\"row2\">\n          <select class=\"txt\" id=\"s-platform\" style=\"flex:1;min-width:0\">\n            <option value=\"fish\">Fish Audio（主推）</option>\n            <option value=\"minimax\">MiniMax 语音</option>\n            <option value=\"openai\">OpenAI 兼容</option>\n            <option value=\"custom\">其他 / 自定义协议</option>\n          </select>\n          <button class=\"mini\" id=\"c-open-lib\">音色库</button>\n        </div>\n      </div>\n      <div class=\"field col\">\n        <div class=\"lb\"><b id=\"s-target-lb\">官方地址</b><small id=\"s-target-note\"></small></div>\n        <!-- 地址做成可编辑下拉：三个官方端点填在 datalist 里直接选，也能手打\n             （MiniMax 国内站那种没进列表的只能手填）。选项由脚本按平台生成，见 fillTargetOptions。 -->\n        <input class=\"txt\" id=\"s-tts-target\" type=\"text\" list=\"s-target-list\"\n               placeholder=\"https://api.fish.audio/v1/tts\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\" style=\"width:100%\">\n        <datalist id=\"s-target-list\"></datalist>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b id=\"s-forward-lb\">请求怎么发</b><small id=\"s-forward-note\"></small></div>\n        <button class=\"mini\" id=\"s-tp-forward\">浏览器直打</button>\n      </div>\n      <div id=\"s-direct-box\">\n        <div class=\"field col\">\n          <div class=\"lb\"><b id=\"s-key-lb\">令牌</b><small id=\"s-key-note\"></small></div>\n          <div class=\"txt-wrap\">\n            <input class=\"txt\" id=\"s-tts-key\" type=\"password\" placeholder=\"API Key\" autocomplete=\"new-password\" spellcheck=\"false\" enterkeyhint=\"done\" style=\"width:100%\">\n            <button type=\"button\" class=\"eye\" id=\"c-eye-key\" aria-label=\"显示或隐藏令牌\">显示</button>\n          </div>\n        </div>\n        <div class=\"field\">\n          <div class=\"lb\"><b>鉴权方式</b><small id=\"s-auth-note\">官方与多数中转都走标准 Bearer，不用改。</small></div>\n          <button class=\"mini\" id=\"s-tts-authstyle\">Bearer</button>\n        </div>\n      </div>\n\n      <details class=\"adv\">\n        <summary>高级：请求头与字段名（中转不按标准协议时改这里）</summary>\n        <div class=\"inner\">\n          <div class=\"hint\" style=\"margin-top:0;margin-bottom:10px\">\n            不同中转对\"模型放哪个头、音色字段叫什么\"的要求不一样。遇到说不清原因的\n            400 / 422，先来这里对一遍 —— 这几项保持默认就是标准协议。\n          </div>\n          <div id=\"s-adv-fish\">\n            <div class=\"field col\">\n              <div class=\"lb\"><b>额外请求头</b><small>JSON，例如 <code>{\"X-Token\":\"xxx\"}</code>。中转要求带自定义头时填这儿。</small></div>\n              <input class=\"txt\" id=\"s-tts-extra\" type=\"text\" placeholder='留空即可' autocomplete=\"off\" spellcheck=\"false\" style=\"width:100%\">\n            </div>\n            <div class=\"field\">\n              <div class=\"lb\"><b>模型头名</b><small>标准是 <code>model</code>。</small></div>\n              <input class=\"txt\" id=\"s-tts-modelhdr\" type=\"text\" autocomplete=\"off\" spellcheck=\"false\">\n            </div>\n            <div class=\"field\">\n              <div class=\"lb\"><b>音色字段名</b><small>标准是 <code>reference_id</code>。</small></div>\n              <input class=\"txt\" id=\"s-tts-reffield\" type=\"text\" autocomplete=\"off\" spellcheck=\"false\">\n            </div>\n            <div class=\"field\">\n              <div class=\"lb\"><b>延迟档（latency）</b><small>low 最快、normal 质量最好但慢。</small></div>\n              <button class=\"mini\" id=\"s-tts-latency\">low</button>\n            </div>\n            <div class=\"field\">\n              <div class=\"lb\"><b>不发 model 头</b><small>中转不认这个头时打开。</small></div>\n              <div class=\"sw\" id=\"s-tts-nomodel\"><i></i></div>\n            </div>\n          </div>\n\n          <div id=\"s-adv-openai\" style=\"display:none\">\n            <div class=\"field col\">\n              <div class=\"lb\"><b>额外请求头</b><small>JSON。中转要求带自定义头时填这儿。</small></div>\n              <input class=\"txt\" id=\"s-tts-extra-oai\" type=\"text\" placeholder='留空即可' autocomplete=\"off\" spellcheck=\"false\" style=\"width:100%\">\n            </div>\n            <div class=\"field\">\n              <div class=\"lb\"><b>加语气指令（instructions）</b><small>只有较新的 OpenAI 语音模型吃这个字段。打开后会让它按\"气声、喘息\"来念 —— 成本相同，但对这种台词更贴。</small></div>\n              <div class=\"sw\" id=\"s-tts-langboost\"><i></i></div>\n            </div>\n            <div class=\"hint\">\n              模型名与语速在上面「音色与合成参数」那一栏里。这套协议没有 latency / reference_id 这些字段，\n              所以切到 OpenAI 时那几项会自动收起来。\n            </div>\n          </div>\n        </div>\n      </details>\n\n      <div class=\"chips\">\n        <button class=\"chip\" id=\"c-voice-ping\">检查通道</button>\n        <button class=\"chip save\" id=\"c-save-conn\">保存</button>\n      </div>\n      <div class=\"hint\" id=\"vs-ping-hint\">\n        <b>检查通道</b>：只发空文本 / 健康接口，零成本 —— 答的是\"网通不通\"。\n        它<b>答不了\"能不能出声\"</b>（账号额度、模型、音色是否可用）：那要真合成一次才知道，点试听即可。\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>音色与合成参数</h3>\n      <div class=\"field col\">\n        <div class=\"lb\"><b>你拿着遥控器时的音色</b><small id=\"s-voice1-note\">被作用的是 TA，出的是呻吟。</small></div>\n        <div class=\"row2\">\n          <input class=\"txt\" id=\"s-voice-1-input\" type=\"text\" placeholder=\"音色 ID\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\">\n          <button class=\"mini\" id=\"c-lib-1\" type=\"button\">从这里找</button>\n        </div>\n        <!-- 音色簿：常驻显示。存过就列在下拉框里，没存过也能拿当前这套存一条。 -->\n        <div class=\"voicebook\" id=\"vb-1\">\n          <div class=\"vbrow\"><select class=\"txt\" id=\"vb-1-sel\"></select></div>\n          <div class=\"vbrow\">\n            <button class=\"mini\" id=\"vb-1-new\" type=\"button\">存为新的</button>\n            <button class=\"mini\" id=\"vb-1-ren\" type=\"button\">改名</button>\n            <button class=\"mini danger\" id=\"vb-1-del\" type=\"button\">删除</button>\n          </div>\n          <div class=\"vbrow vb-edit\" id=\"vb-1-edit\" hidden>\n            <input class=\"txt\" id=\"vb-1-name\" type=\"text\" maxlength=\"16\" placeholder=\"起个名字（最多 16 字）\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\">\n            <button class=\"mini save\" id=\"vb-1-ok\" type=\"button\">确定</button>\n            <button class=\"mini\" id=\"vb-1-no\" type=\"button\">取消</button>\n          </div>\n        </div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>TA 拿着遥控器时用另一个音色</b><small>开着才能填下面那个。同一个角色一般不需要，除非你想让\"操控的语气\"听起来是另一个人。</small></div>\n        <div class=\"sw\" id=\"s-voice-two\"><i></i></div>\n      </div>\n      <div class=\"field col\" id=\"s-voice-2-box\" style=\"display:none\">\n        <div class=\"lb\"><b>TA 拿着遥控器时的音色</b><small>被作用的是你，TA 出的是调教对白。</small></div>\n        <div class=\"row2\">\n          <input class=\"txt\" id=\"s-voice-2-input\" type=\"text\" placeholder=\"音色 ID\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\">\n          <button class=\"mini\" id=\"c-lib-2\" type=\"button\">从这里找</button>\n        </div>\n        <div class=\"voicebook\" id=\"vb-2\">\n          <div class=\"vbrow\"><select class=\"txt\" id=\"vb-2-sel\"></select></div>\n          <div class=\"vbrow\">\n            <button class=\"mini\" id=\"vb-2-new\" type=\"button\">存为新的</button>\n            <button class=\"mini\" id=\"vb-2-ren\" type=\"button\">改名</button>\n            <button class=\"mini danger\" id=\"vb-2-del\" type=\"button\">删除</button>\n          </div>\n          <div class=\"vbrow vb-edit\" id=\"vb-2-edit\" hidden>\n            <input class=\"txt\" id=\"vb-2-name\" type=\"text\" maxlength=\"16\" placeholder=\"起个名字（最多 16 字）\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\">\n            <button class=\"mini save\" id=\"vb-2-ok\" type=\"button\">确定</button>\n            <button class=\"mini\" id=\"vb-2-no\" type=\"button\">取消</button>\n          </div>\n        </div>\n      </div>\n      <div class=\"field col\">\n        <div class=\"lb\"><b>模型</b><small id=\"s-model-hint\">按中转支持的模型名填。</small></div>\n        <!-- 可编辑下拉：候选由脚本按当前平台填（见 fillModelOptions），\n             也能直接手打 —— 官方没有\"列出 TTS 型号\"的接口，那份清单是照文档写死的。 -->\n        <div class=\"txt-wrap\" style=\"margin-top:8px\">\n          <input class=\"txt\" id=\"s-tts-model\" type=\"text\" list=\"s-model-list\"\n                 autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\" style=\"width:100%\">\n          <button type=\"button\" class=\"eye\" id=\"c-model-refresh\" aria-label=\"用当前平台的推荐型号\">推荐</button>\n        </div>\n        <datalist id=\"s-model-list\"></datalist>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>格式</b><small>mp3 最通用；wav 音质好、体积大；opus 体积最小。</small></div>\n        <button class=\"mini\" id=\"s-tts-format\">mp3</button>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>语速</b><small>0.7-1.2 比较自然。太快会把气声吞掉。</small></div>\n        <input class=\"num\" id=\"s-tts-speed\" type=\"number\" min=\"0.5\" max=\"1.5\" step=\"0.05\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>台词来源</b><small id=\"s-voiceai-note\"></small></div>\n        <button class=\"mini\" id=\"s-voiceai\">正文对白</button>\n      </div>\n      <div class=\"chips\">\n        <button class=\"chip\" id=\"c-save-voice\">保存音色与参数</button>\n      </div>\n      <div class=\"hint\">\n        改动本来就是即时存下的，这个按钮是让你确认一次：万一手机上输入法开着、\n        字还没落进输入框，点它会把当前界面上的值再读一遍并写入。\n      </div>\n    </section>\n\n    <details class=\"panel fold\" id=\"p-voice-try\">\n      <summary>试听（台词库）<span class=\"tag\" id=\"vs-text-tag\"></span></summary>\n      <div class=\"fold-body\">\n        <div class=\"hint\" style=\"margin-top:0;margin-bottom:10px\">\n          从<b>台词库</b>里挑一句来试音色 —— 换音色、改语速之后用它对比最省事，\n          不用等装置跑起来。库里的句子都自动带情绪标记，念出来就是它本来的样子。\n        </div>\n        <div class=\"hint act\" id=\"vs-try-hint\">试听与预热的反馈显示在这里。</div>\n        <div class=\"field col\">\n          <div class=\"lb\"><b>台词分类</b></div>\n          <select class=\"txt\" id=\"s-voice-kind\" style=\"width:100%\"></select>\n        </div>\n        <div class=\"field col\">\n          <div class=\"lb\"><b>档位</b><small id=\"s-voice-stage-note\"></small></div>\n          <select class=\"txt\" id=\"s-voice-stage\" style=\"width:100%\"></select>\n        </div>\n        <div class=\"field col\">\n          <div class=\"lb\"><b>句子</b></div>\n          <select class=\"txt\" id=\"s-voice-line\" style=\"width:100%\"></select>\n        </div>\n        <div class=\"chips\">\n          <button class=\"chip\" id=\"c-preview-line\">试听这一句</button>\n          <button class=\"chip\" id=\"c-preview-next\">换一句</button>\n        </div>\n        <div class=\"hint\" id=\"vs-preview-note\">—</div>\n      </div>\n    </details>\n\n    <details class=\"panel fold\" id=\"p-voice-custom\">\n      <summary>自定义试听与语气符号<span class=\"tag\" id=\"vs-custom-tag\"></span></summary>\n      <div class=\"fold-body\">\n        <div class=\"hint\" style=\"margin-top:0;margin-bottom:10px\">\n          自己写一段送去合成，用来试音色、试语速最直接。<b>可以写多行</b>，每行开头放一个\n          <b>语气符号</b>（方括号），那一行才会按那个语气念出来；哪行忘写会自动补一个。\n        </div>\n        <textarea id=\"s-custom-text\" spellcheck=\"false\" style=\"min-height:86px;margin-top:0\"\n          placeholder=\"[soft tone][whispering] 你怎么还没睡呀？\n[inhale] 我只是……有点想你了。\n[short pause][chuckling] 好啦，别笑我。\">[soft tone][whispering] 你怎么还没睡呀？\n[inhale] 我只是……有点想你了。\n[short pause][chuckling] 好啦，别笑我。</textarea>\n        <div class=\"row2\" style=\"margin-top:9px\">\n          <button class=\"chip\" id=\"c-custom-say\">试听这段</button>\n          <button class=\"chip\" id=\"c-custom-clear\">清空</button>\n          <button class=\"chip\" id=\"c-custom-len\">0 字 · 0 行</button>\n        </div>\n\n        <div class=\"tagsec\">\n          <div class=\"taghead\">音效<span>喘 / 哭 / 笑 / 叹，直接放句首</span></div>\n          <div class=\"tagrow\" id=\"tag-fx\"></div>\n          <div class=\"taghead\">情绪</div>\n          <div class=\"tagrow\" id=\"tag-emo\"></div>\n          <div class=\"taghead\">语调</div>\n          <div class=\"tagrow\" id=\"tag-tone\"></div>\n          <div class=\"taghead\">中文描述<span>官方允许括号里写自然语言，不限于固定表</span></div>\n          <div class=\"tagrow\" id=\"tag-cn\"></div>\n          <div class=\"taghead\">停顿</div>\n          <div class=\"tagrow\" id=\"tag-pause\"></div>\n        </div>\n        <div class=\"hint\">点一下<b>复制</b>该符号（会弹提示，粘到文本框里用）。一句最多叠 3 个，放在句子最前面最有效。</div>\n      </div>\n    </details>\n\n    <details class=\"panel fold\" id=\"p-voice-rec\">\n      <summary>合成记录<span class=\"tag\" id=\"vs-list-count\"></span></summary>\n      <div class=\"fold-body\">\n        <div class=\"hint\" style=\"margin-top:0;margin-bottom:8px\">\n          每合成一句都会留在这里（含装置自动说话的），可以单条播放、单条下载，也能打包带走。\n          分页显示，一页 6 条。\n        </div>\n        <div class=\"recbar\">\n          <span id=\"vs-page-info\">共 0 条</span>\n          <button class=\"rmini\" id=\"c-page-prev\">上一页</button>\n          <button class=\"rmini\" id=\"c-page-next\">下一页</button>\n        </div>\n        <div class=\"reclist\" id=\"vs-list\"><div class=\"lgdim\" style=\"padding:10px 0\">（还没有合成记录）</div></div>\n        <div class=\"chips\">\n          <button class=\"chip\" id=\"c-audio-zip\">打包下载</button>\n          <button class=\"chip\" id=\"c-audio-clear\">清空记录</button>\n        </div>\n      </div>\n    </details>\n\n    <details class=\"panel fold\" id=\"p-voice-cache\">\n      <summary>缓存管理</summary>\n      <div class=\"fold-body\">\n        <div class=\"chips\" style=\"margin-top:0\">\n          <button class=\"chip\" id=\"c-voice-warm\">预热音集</button>\n          <button class=\"chip\" id=\"c-voice-clear\">清空语音缓存</button>\n        </div>\n        <div class=\"hint\">\n          <b>预热音集</b>：按当前作用对象抓 5 句现成台词先合成好，之后播这些不再联网、不会卡。\n          代价是 5 次真实合成请求，按你所用平台正常计费 —— 不是必须做的事。\n          <b>清空语音缓存</b>：删掉本地全部音频 —— 等同于「合成记录」那栏的清空，两者是同一份数据。\n        </div>\n      </div>\n    </details>\n\n    <details class=\"panel fold\" id=\"p-voice-log\">\n      <summary>运行日志<span class=\"tag\" id=\"vs-log-tag\"></span></summary>\n      <div class=\"fold-body\">\n        <div class=\"hint\" style=\"margin-top:0;margin-bottom:8px\">\n          面板里看不到 console，这一栏就是排错入口：哪一句发出去了、打到哪、几毫秒、多大、缓存中没中。\n        </div>\n        <div id=\"vs-log\" class=\"vlog\"><div class=\"lgdim\">（还没有记录）</div></div>\n        <div class=\"chips\">\n          <button class=\"chip\" id=\"c-log-copy\">复制日志</button>\n          <button class=\"chip\" id=\"c-log-clear\">清空日志</button>\n        </div>\n      </div>\n    </details>\n\n    <details class=\"panel fold\" id=\"p-voice-buzz\">\n      <summary>振动音<span class=\"tag\">未测试 · 慎用</span></summary>\n      <div class=\"fold-body\">\n        <div class=\"hint\" style=\"margin-top:0\">\n          <b>这一档还没在真机上听过</b>，参数只验证到「代码能跑、数值合法」。它是纯 Web Audio\n          实时合成，不联网、不花钱，频率与强度直接跟着装置走。\n          <br><br>\n          做法是真实低频垫底（听不出来，但会让机身轻震）+ 谐波放在手机能出声的频段，\n          靠听觉补出低沉嗡鸣；吸吮式会自动压低低通，听感更闷更贴。\n          在语音开关里选中它才生效。\n        </div>\n      </div>\n    </details>\n  </main>\n\n  <!-- ============ 设置页 ============ -->\n  <main class=\"stage\" id=\"v-config\" hidden>\n    <section class=\"panel\" id=\"p-mount\">\n      <h3>当前角色卡 · 装置装配<span class=\"tag off\" id=\"wb-status-tag\">检测中</span></h3>\n      <div class=\"hint\" id=\"wb-status-note\" style=\"margin-top:0\">正在检查当前角色卡的世界书与注入状态…</div>\n      <div class=\"chips\" style=\"margin-top:10px\">\n        <button class=\"chip save\" id=\"s-wear\" type=\"button\">装配到当前卡</button>\n        <button class=\"chip danger-btn\" id=\"s-uninstall\" type=\"button\">拔出并彻底清理</button>\n      </div>\n      <details class=\"adv\" id=\"s-mount-adv\" style=\"margin-top:11px;padding-top:9px\">\n        <summary>高级：单独控制世界书与单次注入</summary>\n        <div class=\"inner\">\n          <div class=\"field\">\n            <div class=\"lb\"><b>每次生成注入实时状态</b><small>开：脚本发起生成时，先把当前状态放在提示词最前。<br>关：脚本发起生成也不再塞入装置状态。</small></div>\n            <div class=\"sw on\" id=\"s-inject\"><i></i></div>\n          </div>\n          <div class=\"field\">\n            <div class=\"lb\"><b>自动维护角色卡世界书</b><small>开：这张卡首次按「启动」或「装配」时把「TOY·LINK 装置设定」挂上并随设置更新。<br>关：脚本不再自动读写世界书。要彻底卸除请点上方「拔出并彻底清理」。</small></div>\n            <div class=\"sw on\" id=\"s-wb\"><i></i></div>\n          </div>\n        </div>\n      </details>\n    </section>\n\n    <section class=\"panel\">\n      <h3>与角色的联动</h3>\n      <div class=\"field\">\n        <div class=\"lb\"><b>回复出现在哪里</b><small>酒馆聊天：状态以系统提示注入，然后触发发言，回复照常进聊天记录。<br>面板内生成：回复流式显示在面板里，同时落库。</small></div>\n        <button class=\"mini\" id=\"s-drive\">酒馆聊天</button>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>对方是谁</b><small>卡里没有固定角色、或者有好几个人时填名字：装置戴在谁身上、遥控器在谁手里都认这个名字。留空＝用角色卡名。</small></div>\n        <input class=\"txt\" id=\"s-holder\" type=\"text\" maxlength=\"24\" autocomplete=\"off\" spellcheck=\"false\" enterkeyhint=\"done\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>身体反应</b><small id=\"s-body-note\">女性：没有不应期，一波刚落下一波能接上，顶点之后更敏感。<br>男性：顶点是一次性释放，之后有不应期，继续刺激只会变成酸胀难受。</small></div>\n        <button class=\"mini\" id=\"s-body\">女性</button>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>露骨描写</b><small id=\"s-scale-note\"></small></div>\n        <div class=\"sw on\" id=\"s-explicit\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>TA 会乖乖停手</b><small id=\"s-beg-note\">开：遥控器在 TA 手里时，你开口请求停下，TA 这一轮就答应。<br>关：TA 按自己的性格决定听不听，往往要请求两三次才松口——但求够了一定会松口。</small></div>\n        <div class=\"sw on\" id=\"s-beg\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>发送方式</b><small id=\"s-send-note\">generate：走插件自己的请求，不会撞上酒馆「生成中无法运行 /trigger」的限制。<br>slash：走酒馆原生流程。</small></div>\n        <button class=\"mini\" id=\"s-send\">generate</button>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>自动反应</b><small id=\"s-auto-note\">当前：开。装置状态变化会自动触发 AI 生成。</small></div>\n        <div class=\"sw on\" id=\"s-auto\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>生成期间冻结剧情时间</b><small>默认打开。AI 出字期间累积值暂停推进，生成一结束立刻接着走，免得「换阶段」和「回复」撞在同一刻。波形照常跳动。</small></div>\n        <div class=\"sw on\" id=\"s-freeze\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>反应冷却</b><small>两次生成之间的最小间隔秒数。冷却期间的操作不会被丢掉，会攒起来在冷却结束时用最新状态触发一次。</small></div>\n        <input class=\"num\" id=\"s-cd\" type=\"number\" min=\"5\" max=\"600\" value=\"12\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>阶段跃迁必触发</b><small>进入新阶段与临界爆发不受冷却限制。</small></div>\n        <div class=\"sw on\" id=\"s-stage\"><i></i></div>\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>装置</h3>\n      <div class=\"field col\">\n        <div class=\"lb\"><b>装置形态</b><small id=\"s-dev-note\"></small></div>\n        <div class=\"chips\" id=\"s-dev\">\n          <button class=\"chip on\" data-dev=\"patch\" type=\"button\">贴式</button>\n          <button class=\"chip\" data-dev=\"insert\" type=\"button\">内置</button>\n          <button class=\"chip\" data-dev=\"suck\" type=\"button\">吸吮</button>\n          <button class=\"chip\" data-dev=\"plug\" type=\"button\">后庭</button>\n          <button class=\"chip\" data-dev=\"clamp\" type=\"button\">乳夹</button>\n          <button class=\"chip\" data-dev=\"ring\" type=\"button\">震动环</button>\n        </div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>强度手感倍率</b><small>影响累积速度与临界到来的快慢。</small></div>\n        <input class=\"num\" id=\"s-gain\" type=\"number\" min=\"10\" max=\"400\" value=\"100\" step=\"10\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>到达临界后归零</b><small>阶段值满了之后玩家按「临界」时的落点。<br>打开：回到起点重新爬；关闭：停在高原上继续输出。<br>无论哪种，满了都不会自己轮回 —— 往哪走由玩家按。</small></div>\n        <div class=\"sw on\" id=\"s-reset\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>冲刺后累积减速</b><small>冲刺做完了，阶段值从头来，而且之后要更久才爬得回来。这里是那次减速的倍数。<br><code>0.35</code> = 约三倍时间；填 <code>1</code> 就等于不减速。装置重开或换目标时恢复成 1。</small></div>\n        <input class=\"num\" id=\"s-dashrate\" type=\"number\" min=\"0.1\" max=\"1\" step=\"0.05\" value=\"0.35\">\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>切换模式自动推荐频率</b><small>每种模式有自己合适的工作频段。</small></div>\n        <div class=\"sw on\" id=\"s-recfreq\"><i></i></div>\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>面板</h3>\n      <div class=\"field\">\n        <div class=\"lb\"><b>全屏</b><small>手机上默认铺满屏幕；关掉就缩成一个小窗，顶栏可以拖着走。顶栏右上角的 ⤢ 是同一个开关——手机状态栏挡住它时就在这里切。</small></div>\n        <div class=\"sw\" id=\"s-fit\"><i></i></div>\n      </div>\n    </section>\n\n    <section class=\"panel\" id=\"s-ball-sec\" hidden>\n      <h3>悬浮球</h3>\n      <div class=\"field\">\n        <div class=\"lb\"><b>大小</b><small>只存在这台设备上，换聊天不变。</small></div>\n        <div class=\"chips\" id=\"s-ball-size\" style=\"margin-top:0\">\n          <button class=\"chip\" data-s=\"44\">小</button>\n          <button class=\"chip on\" data-s=\"58\">中</button>\n          <button class=\"chip\" data-s=\"72\">大</button>\n        </div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>底盘透明度</b><small>只调装置后面那块奶白圆盘，装置本体永远实心。盘透了就不挡字。</small></div>\n        <div class=\"chips\" id=\"s-ball-fade\" style=\"margin-top:0\">\n          <button class=\"chip\" data-f=\"1\">实心</button>\n          <button class=\"chip on\" data-f=\"0.45\">半透</button>\n          <button class=\"chip\" data-f=\"0\">透明</button>\n        </div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>隐藏悬浮球</b><small id=\"s-ball-hide-note\">只用脚本按钮「TOY·LINK 控制器」开面板。按钮在酒馆的快速回复栏里（需开着 QR 栏）；装了 QR 整合插件的，在它的火箭菜单里。</small></div>\n        <div class=\"sw\" id=\"s-ball-hide\"><i></i></div>\n      </div>\n      <div class=\"field\">\n        <div class=\"lb\"><b>贴边半藏（手机）</b><small>球靠着屏幕边几秒没人碰，就半藏进边里变半透明，不挡字。点它、或装置跑起来会出来。电脑上不贴。</small></div>\n        <div class=\"sw on\" id=\"s-ball-tuck\"><i></i></div>\n      </div>\n    </section>\n\n    <section class=\"panel\">\n      <h3>语音<span class=\"tag\" id=\"voice-tag\"></span></h3>\n      <div class=\"hint\" id=\"voice-hint\" style=\"margin-top:0\">语音目前是关的。</div>\n      <div class=\"danger-note\" id=\"c-voice-auto-warn\" hidden></div>\n      <div class=\"chips\">\n        <button class=\"chip\" id=\"c-goto-voice\">打开语音设置 →</button>\n        <button class=\"chip\" id=\"c-voiceauto-quick\">自动播放 · 开</button>\n      </div>\n      <div class=\"hint\">\n        右边那个按钮就是自动播放开关 —— 点亮（脉冲）时说明它开着，新反应会直接出声。\n        <br>开关、音色、合成地址、试听、缓存全在<b>语音设置</b>页里。要出声只需两样：<b>合成地址</b>与<b>令牌</b>。不需要命令行。\n      </div>\n    </section>\n\n    <details class=\"panel fold\" id=\"p-state-snap\">\n      <summary>状态快照（角色能看到的内容）<span class=\"tag off\">调试</span></summary>\n      <div class=\"fold-body\">\n        <textarea id=\"state-box\" readonly style=\"margin-top:0\"></textarea>\n        <div class=\"hint\">\n          这份文本写入聊天变量 <code>toy_state</code>，世界书条目用 <code>{{getvar::toy_state}}</code> 读取。\n        </div>\n        <div class=\"chips\">\n          <button class=\"chip\" id=\"c-sync\">立即同步变量</button>\n          <button class=\"chip\" id=\"c-copy\">复制快照</button>\n        </div>\n      </div>\n    </details>\n\n    <section class=\"panel\">\n      <h3>维护</h3>\n      <div class=\"chips\">\n        <button class=\"chip\" id=\"c-wipe\">清空反应记录</button>\n        <button class=\"chip\" id=\"c-reset\">复位装置</button>\n      </div>\n      <div class=\"hint\" id=\"env-hint\"></div>\n      <div class=\"hint\" id=\"ver-hint\"></div>\n    </section>\n  </main>\n\n  <!-- ============ 请求停止（常驻，遥控器在 TA 手里时才出现） ============\n       它是这一档里玩家唯一还能做的事，所以不能放在会滚动的区域里 ——\n       一滚到参数区就够不着了，「求 TA 放人」也就成了摆设。 -->\n  <div class=\"begbar\" id=\"begbar\" hidden>\n    <button class=\"beg\" id=\"beg-stop\" type=\"button\">\n      <b>请求 TA 停下</b>\n      <i>TA 会松口的</i>\n    </button>\n  </div>\n\n  <!-- ============ 电源区 ============ -->\n  <!-- 两颗各占一半。右边那颗只催一条回复，不动装置状态 ——\n       以前这里是「冲击一次」，同样是生成，却顺手把阶段值 +26，\n       想让 TA 说句话都得先付出状态代价，用起来别扭。 -->\n  <!-- 先打一句话再催反应：文字会作为你说的话进聊天，跟装置状态一起交给 AI。\n       留空点「立即反应一次」就还是老行为 —— 纯粹催一下，不多发任何消息。 -->\n  <div class=\"nowline\">\n    <input id=\"now-text\" type=\"text\" maxlength=\"120\" autocomplete=\"off\"\n           placeholder=\"（可选）先说一句，再催 TA 反应\">\n  </div>\n\n  <div class=\"powerbar\">\n    <button class=\"power\" id=\"power\">启 动</button>\n    <button class=\"ghost act\" id=\"btn-now\" title=\"立刻让 TA 反应一次（不改变装置状态）\">立即反应一次</button>\n  </div>\n\n  <nav class=\"dock\">\n    <button class=\"tab on\" data-go=\"device\"><b>◈</b>装置</button>\n    <button class=\"tab\" data-go=\"chat\"><b>❖</b>TA 的声音</button>\n    <button class=\"tab\" data-go=\"voice\"><b>♪</b>语音</button>\n    <button class=\"tab\" data-go=\"config\"><b>⚙</b>设置</button>\n    <button class=\"tab\" id=\"tab-hide\" type=\"button\" aria-label=\"收起面板\"><b>⌄</b>收起</button>\n  </nav>\n\n  <div class=\"theme-pop\" id=\"theme-pop\" hidden role=\"menu\" aria-label=\"选择界面主题\">\n    <div class=\"tp-hd\">界面主题</div>\n    <div class=\"tp-group on\" id=\"tp-vib-group\">\n      <button type=\"button\" class=\"tp-item on\" role=\"menuitemradio\" aria-checked=\"true\" data-th=\"pink\"><i class=\"tp-dot d-pink\" id=\"tp-vib-dot\"></i><span class=\"tp-txt\"><b>奶白微震</b><small>默认 · 6 种真机发烫微颤</small></span><span class=\"tp-chk\">✓</span></button>\n      <div class=\"tp-mode-row\" role=\"group\" aria-label=\"奶白微震日夜模式\">\n        <button type=\"button\" class=\"tp-seg on\" data-th=\"pink\">☀ 奶白</button>\n        <button type=\"button\" class=\"tp-seg\" data-th=\"device\">☾ 黑夜</button>\n      </div>\n    </div>\n    <button type=\"button\" class=\"tp-item\" role=\"menuitemradio\" aria-checked=\"false\" data-th=\"sfx\"><i class=\"tp-dot d-sfx\"></i><span class=\"tp-txt\"><b>拟声词</b><small>搏动水晶心 · 日系贴图</small></span><span class=\"tp-chk\">✓</span></button>\n    <button type=\"button\" class=\"tp-item\" role=\"menuitemradio\" aria-checked=\"false\" data-th=\"minimal\"><i class=\"tp-dot d-min\"></i><span class=\"tp-txt\"><b>简约</b><small>梅紫哑光经典仪表</small></span><span class=\"tp-chk\">✓</span></button>\n  </div>\n\n  <div id=\"holder-modal\" hidden role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"hm-title\">\n    <div class=\"hm-card\">\n      <div class=\"hm-title\" id=\"hm-title\">这台装置戴在谁身上？</div>\n      <div class=\"hm-sub\" id=\"hm-sub\"></div>\n      <div id=\"hm-picker\">\n        <div class=\"hm-lbl\" id=\"hm-lbl\">从当前对话 / 历史中识别到的角色（点选填入，再点或回车确认）</div>\n        <div class=\"hm-chips\" id=\"hm-chips\"></div>\n        <div class=\"hm-empty\" id=\"hm-empty\" hidden>暂未识别到具体角色名，直接在下方输入即可。</div>\n        <input class=\"txt\" id=\"hm-input\" type=\"text\" maxlength=\"24\" autocomplete=\"off\" placeholder=\"输入具体角色名（例如：沈清岚）\">\n      </div>\n      <div class=\"hm-btns\">\n        <button class=\"hm-primary\" id=\"hm-ok\" type=\"button\">装配并启动</button>\n        <button class=\"hm-sec\" id=\"hm-skip\" type=\"button\" hidden>直接用卡名启动</button>\n        <button class=\"hm-sec\" id=\"hm-local\" type=\"button\" hidden>仅本地试玩</button>\n        <button class=\"hm-sec\" id=\"hm-cancel\" type=\"button\">取消</button>\n      </div>\n    </div>\n  </div>\n\n  <div id=\"toast\"></div>\n</div>";

  /* ==================== 建面板 ==================== */
  var host = DOC.createElement("div");
  host.id = "__toylink_host__";
  // 关键样式走内联，确保不受酒馆页面样式表与容器布局的影响。
  // pointer-events:none 让整层不吞事件，只有面板本体（shell）自己接收操作，
  // 这样酒馆的聊天、输入框、侧边栏全都照常可用。
  host.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:block;pointer-events:none;";
  var root = host.attachShadow({ mode: "open" });
  var styleEl = DOC.createElement("style");
  styleEl.textContent = CSS;
  root.appendChild(styleEl);
  var holder = DOC.createElement("div");
  holder.innerHTML = HTML;
  while (holder.firstChild) root.appendChild(holder.firstChild);
  MOUNT(host);

  var shellEl = root.querySelector("#shell");
  if (shellEl) {
    shellEl.style.position = "fixed";
    shellEl.style.pointerEvents = "auto";
  }

  /* ---------- 最先绑定的两件事：开合 / 收起 ----------
   * 位置很讲究：必须在 host 挂载之后（DOM 真的存在了，查得到按钮），
   * 又必须在后面所有"可能出错"的初始化之前。
   * 起因：曾有一个函数名写错，让 boot 在半途抛错 —— 面板已经画出来了，
   * 但收起按钮、悬浮球、脚本按钮的事件全没绑上，用户被一个关不掉的死面板
   * 挡住整个酒馆界面，手机上连控制台都不好开。
   * 所以把"能把它收起来"做成最先稳定下来的能力：后面不管哪步出错，
   * 用户至少点得到顶栏 ✕、底栏「收起」，或者在面板上往下甩一下。 */
  /* 启动后不自动展开：面板收起，只留悬浮球。
   * 这是"面板挡住酒馆界面"那类事故的根治办法 —— 用户不点球就不会有任何东西
   * 挡在屏幕上，酒馆的菜单、侧边栏、输入框始终可用。
   * 所以这里不恢复上次的开合状态：每次启动都从收起开始。 */
  var opened = false, stopped = false;
  function apply() {
    if (stopped) return;
    sweepOrphans(host, typeof ball !== "undefined" ? ball : null, typeof tkStyle !== "undefined" ? tkStyle : null);
    host.style.display = opened ? "block" : "none";
    tkVisible(!opened);   // 面板展开时收起悬浮球，别挡视线；收起时弹出来
  }
  function open() { if (stopped) return; opened = true; apply(); setTimeout(layout, 0); }
  function collapse() { if (stopped) return; opened = false; apply(); }
  function toggle() { if (stopped) return; opened = !opened; apply(); if (opened) setTimeout(layout, 0); }
  host.style.display = "none";   // 先藏起来：完整的 apply() 要到启动最后才跑，坏版本会先满屏亮 2.5 秒
  var closeBtn = root.querySelector("#btn-close");   // 注意用 root：ROOT 这个名字要到下面才赋值
  if (closeBtn) {
    closeBtn.style.display = "grid";
    closeBtn.addEventListener("click", collapse);
  }
  var hideTab = root.querySelector("#tab-hide");   // 底栏「收起」：顶栏被手机状态栏盖住时唯一点得到的出口
  if (hideTab) hideTab.addEventListener("click", function (e) { e.stopPropagation(); collapse(); });
  /* 全屏时从顶栏往下甩就关：同样绑在这里，所以它永远有效。
   * 只认顶栏起手（顶栏 touch-action:none，不和滚动抢手势）：内容区往回翻、拖滑杆、
   * 窗口模式拖顶栏挪位置都不算 —— 1.13.29 起整块面板都认，玩家一往回翻面板就收起了。 */
  try {
    var swipeY = NaN;
    root.addEventListener("touchstart", function (e) {
      swipeY = NaN;
      var t = e.touches && e.touches[0];
      if (!t || e.touches.length !== 1) return;
      var sh = root.querySelector("#shell");
      if (!sh || !sh.classList.contains("fit")) return;
      var p = e.composedPath ? e.composedPath() : [];
      for (var i = 0; i < p.length; i++) { if (p[i] && p[i].classList && p[i].classList.contains("bar")) { swipeY = t.clientY; return; } }
    }, { passive: true });
    root.addEventListener("touchend", function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t && isFinite(swipeY) && t.clientY - swipeY > 120) collapse();   // 从顶栏往下甩一大截 = 收起
      swipeY = NaN;
    }, { passive: true });
    root.addEventListener("touchcancel", function () { swipeY = NaN; }, { passive: true });
  } catch (e) { /* noop */ }
  /* ---------- 生存模式：注册必须在风险代码之前 ----------
   * 事故复盘：一个函数名拼错让 boot 半途抛错，而面板已经铺满整个视口。
   * 手机上用户被一块关不掉、也点不到酒馆菜单的面板锁住，连脚本库都进不去 ——
   * 恢复的门被自己堵死了。
   * 注册位置很关键：以前这个定时器写在 apply() 后面，而抛错就在 apply() 之前，
   * 所以它同样没注册上，等于没做。现在放在挂载段末尾（早于所有可能出错的地方）。
   * 判据是 __toylink_ready —— 它只在真的跑到启动最后一行时才被打上。
   * 2.5 秒后若没这个标记，说明启动没跑完：自动收起面板、把悬浮球留下，
   * 用户至少还有一条路 —— 点球重开看看，或者去酒馆菜单里处理脚本。 */
  setTimeout(function () {
    var ok = false;
    try { ok = !!WIN.__toylink_ready; } catch (e) { ok = false; }
    if (ok) return;   // 启动正常，什么都不做
    try {
      console.error("[TOY·LINK] 启动没有完成，面板已自动收起、悬浮球已放出，免得挡住界面。"
        + "请把控制台里 TOY·LINK 相关的报错发出来。");
      collapse();          // host 不接收事件之后，酒馆界面立刻可以操作
      tkPref.hidden = false;
      tkVisible(true);     // 球留着：用户可以点它重开面板，自己看看到底怎么了
    } catch (e) { /* noop */ }
  }, 2500);

  /* ==================== 悬浮球：紫色小 lelo（源码见构建脚本里的 TOY_BALL_RUNTIME） ==================== */
  var BALL_ID = "__toylink_ball__", TK_VERSION = "2.2.1";
  var TK_S = null;   // 主脚本跑起来后指向它的装置状态 S
  var TK_SPRING_LIN = "linear(0, 0.0235, 0.084, 0.1688, 0.2674, 0.3716, 0.4753, 0.574, 0.6646, 0.7453, 0.8153, 0.8743, 0.9228, 0.9614, 0.9911, 1.0131, 1.0285, 1.0384, 1.0439, 1.0459, 1.0453, 1.0429, 1.0392, 1.0348, 1.03, 1.0252, 1.0206, 1.0164, 1.0125, 1.0092, 1.0064, 1.004, 1.0022, 1.0007, 0.9996, 0.9988, 0.9983, 0.998, 0.9979, 0.9979, 1)", TK_SPRING_MS = 728;
  function TOY_BALL_SVG(u) {
  // TIANI 那种 C 形：上面一只大豆荚、香槟金环、下面一条细臂弯回来。哑光，不画高光
  var POD = 'M0 -5 C6 -6.4 12 -8.6 19.5 -8.5 C27.5 -8.4 32 -4.6 32 0 C32 4.6 27.5 8.4 19.5 8.5 C12 8.6 6 6.4 0 5 Z';
  var ARM = 'M19.4 33 C13.6 35.6 9.6 41.6 12.6 47.4 C15.8 53.6 28 53.4 36.4 47.2 C40.4 44.2 43.2 40.8 44.6 37.6';
  return '' +
  '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<defs>' +
    '<radialGradient id="' + u + 'Disc" cx="40%" cy="30%" r="78%"><stop offset="0" stop-color="#fbf6f0"/><stop offset=".7" stop-color="#f1e7dc"/><stop offset="1" stop-color="#e4d6c8"/></radialGradient>' +
    '<linearGradient id="' + u + 'Plum" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e2f8f"/><stop offset=".55" stop-color="#76207a"/><stop offset="1" stop-color="#561462"/></linearGradient>' +
    '<linearGradient id="' + u + 'PlumArm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7f2682"/><stop offset=".6" stop-color="#6a1b70"/><stop offset="1" stop-color="#4f1159"/></linearGradient>' +
    '<linearGradient id="' + u + 'Warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c25bbf"/><stop offset="1" stop-color="#9a3a9c"/></linearGradient>' +
    '<linearGradient id="' + u + 'Gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6d3b8"/><stop offset=".5" stop-color="#cdb391"/><stop offset="1" stop-color="#a98d6b"/></linearGradient>' +
    '<clipPath id="' + u + 'DiscClip"><circle cx="32" cy="32" r="29.4"/></clipPath>' +
    '<filter id="' + u + 'Sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.8" flood-color="#3a0d40" flood-opacity=".28"/></filter>' +
  '</defs>' +
  '<g class="tk-disc"><circle cx="32" cy="32" r="30" fill="url(#' + u + 'Disc)"/>' +
  '<circle cx="32" cy="32" r="29.5" fill="none" stroke="#6b1f6f" stroke-opacity=".14" stroke-width="1"/></g>' +
  // 声波层：圆心在大豆荚的头（缩放后落在 50.66, 20.72）
  '<g class="tk-waves" clip-path="url(#' + u + 'DiscClip)"></g>' +
  '<g transform="translate(32 32.5) scale(.86) translate(-32 -31.5)">' +
  '<g class="tk-toy" filter="url(#' + u + 'Sh)">' +
    '<path d="' + ARM + '" fill="none" stroke="url(#' + u + 'PlumArm)" stroke-width="8.8" stroke-linecap="round"/>' +
    '<g transform="translate(24 31) rotate(-24)">' +
      '<path d="' + POD + '" fill="url(#' + u + 'Plum)"/>' +
      // 运行时豆荚「温起来」：叠一层亮一点的梅红，透明度跟强度走（不是反光，是颜色变暖）
      '<path class="tk-glow" d="' + POD + '" fill="url(#' + u + 'Warm)" opacity="0"/>' +
      // 香槟金环：哑光拉丝，只有一道很淡的分界
      '<path d="M-5.6 -4.9 Q-6.5 0 -5.6 4.9 L0.7 5.3 Q1.7 0 0.7 -5.3 Z" fill="url(#' + u + 'Gold)"/>' +
      '<path d="M0.7 -5.3 Q1.7 0 0.7 5.3" fill="none" stroke="#8a6f50" stroke-opacity=".35" stroke-width=".5"/>' +
      '<circle class="tk-led" cx="-2.4" cy="0" r=".85" fill="#6e2470" opacity=".25"/>' +
    '</g>' +
  '</g>' +
  '</g>' +
  '</svg>';
}

  var TK_EDGE = 8, TK_POS_KEY = 'toylink_ball_pos', TK_PREF_KEY = 'toylink_ball_pref';
  /* 球的偏好（1.11.1）：大小 / 隐藏只用脚本按钮 / 贴边半藏。
   * 存 localStorage 而不是聊天变量：这是「这台设备怎么看」，换聊天不该变。 */
  var tkPref = { size: 58, hidden: false, tuck: true, fade: 0.45 };   // fade：奶白底盘的透明度（1 实心 / .45 半透 / 0 透明），中间的装置本体永远原色
  try {
    var tkPj = JSON.parse(localStorage.getItem(TK_PREF_KEY) || '{}');
    if (tkPj.size === 44 || tkPj.size === 58 || tkPj.size === 72) tkPref.size = tkPj.size;
    if (typeof tkPj.hidden === 'boolean') tkPref.hidden = tkPj.hidden;
    if (typeof tkPj.tuck === 'boolean') tkPref.tuck = tkPj.tuck;
    if (tkPj.fade === 1 || tkPj.fade === 0.45 || tkPj.fade === 0) tkPref.fade = tkPj.fade;
  } catch (e) { /* noop */ }
  var TK_SIZE = tkPref.size;
  function tkSavePref() { try { localStorage.setItem(TK_PREF_KEY, JSON.stringify(tkPref)); } catch (e) { /* noop */ } }
  function tkNarrow() { var w = WIN.innerWidth || DOC.documentElement.clientWidth || 360; return w > 0 && w < 500; }
  var TK_HEAD_X = 50.66, TK_HEAD_Y = 20.72;   // 头部在底盘坐标系里的位置（SVG 里那串变换算出来的）
  var TK = { pos: null, raf: 0, timer: 0, v: 0, prevEnv: 0, rising: false, lastWave: -1e9, waves: [], peak: -1, burst: 0, lastTs: 0, rgb: '', drag: null };
  TK.rm = false;
  try { TK.rm = !!(WIN.matchMedia && WIN.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* noop */ }
  var tkLin = false;
  try { tkLin = !!(WIN.CSS && WIN.CSS.supports('transition-timing-function', 'linear(0, 1)')); } catch (e) { /* noop */ }
  TK.ease = tkLin ? TK_SPRING_LIN : 'cubic-bezier(.34,1.5,.64,1)';
  TK.ms = tkLin ? TK_SPRING_MS : 500;
  var tkSPR = TK.ms + 'ms ' + TK.ease;

  var tkStyle = DOC.createElement('style');
  tkStyle.id = BALL_ID + '_css';
  var tkB = '#' + BALL_ID;
  tkStyle.textContent = [
    tkB + '{position:fixed;left:-200px;top:-200px;width:var(--tk-size,58px);height:var(--tk-size,58px);z-index:2147483000;display:none;cursor:pointer;',
    '  user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent;border-radius:50%;',
    '  filter:drop-shadow(0 6px 14px rgba(20,4,28,.5));transition:transform ' + tkSPR + ',filter .3s;--lv:0;--tk-rgb:196,110,214}',
    // 透明度只作用在底盘上；装置本体（lelo）永远实心（Fan 10-11）
    tkB + ' .tk-disc{opacity:var(--tk-disc,1);transition:opacity .3s}',
    tkB + '.tk-nodisc{filter:drop-shadow(0 4px 8px rgba(20,4,28,.45))}',
    tkB + ' svg{display:block;width:100%;height:100%;overflow:visible;position:relative}',
    // 球外一圈晕光，亮度 = 当前强度
    tkB + '::before{content:"";position:absolute;inset:-13px;border-radius:50%;pointer-events:none;',
    '  background:radial-gradient(circle,rgba(var(--tk-rgb),.8) 0%,rgba(var(--tk-rgb),.34) 46%,rgba(var(--tk-rgb),0) 70%);',
    '  opacity:var(--lv);transform:scale(calc(.78 + var(--lv) * .32))}',
    tkB + ' .tk-toy{transform-box:fill-box;transform-origin:50% 80%}',
    '@media (hover:hover){' + tkB + ':hover{transform:scale(1.06)}}',
    // 按下一缩、拖起一浮（iOS 拎图标那样），松手弹回；放手后弹簧吸到最近的左右边
    tkB + '.tk-press{transform:scale(.88);transition:transform .12s ease-out}',
    tkB + '.tk-lift{transform:scale(1.12);filter:drop-shadow(0 16px 26px rgba(18,4,36,.65));cursor:grabbing}',
    tkB + '.tk-snap{transition:left ' + tkSPR + ',top ' + tkSPR + ',transform ' + tkSPR + ',filter .3s}',
    // 贴边半藏（手机）：靠边几秒没人碰 → 半个身子藏进边里 + 半透明；点它 / 装置运行会出来
    tkB + '.tk-tuck-r{transform:translateX(52%);transition:transform .45s ease}',
    tkB + '.tk-tuck-l{transform:translateX(-52%);transition:transform .45s ease}',
    tkB + '.tk-tuck-r .tk-disc,' + tkB + '.tk-tuck-l .tk-disc{opacity:calc(var(--tk-disc,1) * .5)}',   // 贴边时只再压底盘，本体不变
    '@media (prefers-reduced-motion:reduce){' + tkB + ',' + tkB + '.tk-snap{transition:none}}'
  ].join('\n');
  try { (DOC.head || DOC.body).appendChild(tkStyle); } catch (e) { /* noop */ }

  var ball = DOC.createElement('div');
  ball.id = BALL_ID;
  ball.style.setProperty('--tk-size', TK_SIZE + 'px');
  function tkApplyDisc() {
    ball.style.setProperty('--tk-disc', String(tkPref.fade));
    ball.classList.toggle('tk-nodisc', tkPref.fade === 0);
  }
  tkApplyDisc();
  ball.setAttribute('role', 'button');
  ball.setAttribute('aria-label', 'TOY·LINK 控制器');
  ball.title = 'TOY·LINK 控制器 v' + TK_VERSION + '（可拖动）';
  ball.innerHTML = TOY_BALL_SVG('tkb');
  MOUNT(ball);
  var tkGlow = ball.querySelector('.tk-glow'), tkLed = ball.querySelector('.tk-led'), tkToy = ball.querySelector('.tk-toy'), tkWaveG = ball.querySelector('.tk-waves');
  var tkRings = [];
  for (var tkI = 0; tkI < 6; tkI++) {
    var tkC = DOC.createElementNS('http://www.w3.org/2000/svg', 'circle');
    tkC.setAttribute('cx', TK_HEAD_X); tkC.setAttribute('cy', TK_HEAD_Y); tkC.setAttribute('fill', 'none'); tkC.setAttribute('opacity', '0');
    tkWaveG.appendChild(tkC); tkRings.push(tkC);
  }

  /* ---------- 位置：记左右哪边 + 高度，换屏宽也贴着同一边 ---------- */
  try {
    var tkSp = (localStorage.getItem(TK_POS_KEY) || '').split(',');
    if ((tkSp[0] === 'l' || tkSp[0] === 'r') && isFinite(parseFloat(tkSp[1]))) TK.pos = { side: tkSp[0], y: parseFloat(tkSp[1]) };
  } catch (e) { /* noop */ }
  function tkVp() {
    return { w: WIN.innerWidth || DOC.documentElement.clientWidth || 360, h: WIN.innerHeight || DOC.documentElement.clientHeight || 640 };
  }
  function tkClampY(y, vp) { return Math.min(Math.max(TK_EDGE, y), Math.max(TK_EDGE, vp.h - TK_SIZE - TK_EDGE)); }
  function tkPlace() {
    if (TK.drag) return;
    var vp = tkVp();
    var side = TK.pos ? TK.pos.side : 'r';
    var y = TK.pos ? TK.pos.y : vp.h - TK_SIZE - 104;
    ball.style.left = (side === 'l' ? TK_EDGE : vp.w - TK_SIZE - TK_EDGE) + 'px';
    ball.style.top = tkClampY(y, vp) + 'px';   // 只夹显示位置，不改存档：键盘弹起再收回，球会回到原处
  }

  /* ---------- 拖动 / 点按 ---------- */
  var tkSnapTimer = 0;
  function tkBind(onTap) {
    ball.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var r = ball.getBoundingClientRect();
      TK.drag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
      clearTimeout(tkSnapTimer);
      tkUntuck();
      ball.classList.remove('tk-snap');
      ball.classList.add('tk-press');
      try { ball.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      e.preventDefault();
    });
    ball.addEventListener('pointermove', function (e) {
      var d = TK.drag; if (!d) return;
      var dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (!d.moved && dx * dx + dy * dy > 36) { d.moved = true; ball.classList.remove('tk-press'); ball.classList.add('tk-lift'); }
      if (!d.moved) return;
      var vp = tkVp();
      ball.style.left = Math.min(Math.max(2, d.ox + dx), vp.w - TK_SIZE - 2) + 'px';
      ball.style.top = Math.min(Math.max(2, d.oy + dy), vp.h - TK_SIZE - 2) + 'px';
    });
    function end(e, cancelled) {
      var d = TK.drag; if (!d) return;
      TK.drag = null;
      ball.classList.remove('tk-press', 'tk-lift');
      try { ball.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (!d.moved) { if (!cancelled) onTap(); return; }
      // 吸边：像 iPhone 的小白点，弹簧落到离得近的那一边
      var r = ball.getBoundingClientRect(), vp = tkVp();
      TK.pos = { side: (r.left + TK_SIZE / 2 < vp.w / 2) ? 'l' : 'r', y: tkClampY(r.top, vp) };
      try { localStorage.setItem(TK_POS_KEY, TK.pos.side + ',' + Math.round(TK.pos.y)); } catch (err) { /* noop */ }
      ball.classList.add('tk-snap');
      void ball.offsetWidth;
      tkPlace();
      tkSnapTimer = setTimeout(function () { ball.classList.remove('tk-snap'); }, TK.ms + 60);
      tkTuckSoon(3000);
    }
    ball.addEventListener('pointerup', function (e) { end(e, false); });
    ball.addEventListener('pointercancel', function (e) { end(e, true); });
    ball.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });   // 点按交给 pointerup
    ONWIN('resize', tkPlace);
  }

  /* ---------- 显示 / 收起 ---------- */
  /* ---------- 贴边半藏 ---------- */
  var tkTuckTimer = 0;
  function tkTuckNow() {
    if (!tkPref.tuck || !tkNarrow() || TK.drag || ball.style.display === 'none') return;
    if (TK_S && TK_S.on) return;   // 装置在跑，球要让人看见
    var side = TK.pos ? TK.pos.side : 'r';
    ball.classList.remove('tk-tuck-l', 'tk-tuck-r');
    ball.classList.add('tk-tuck-' + side);
  }
  function tkUntuck() {
    if (tkTuckTimer) { clearTimeout(tkTuckTimer); tkTuckTimer = 0; }
    ball.classList.remove('tk-tuck-l', 'tk-tuck-r');
  }
  function tkTuckSoon(ms) {
    if (tkTuckTimer) clearTimeout(tkTuckTimer);
    if (!tkPref.tuck) return;
    tkTuckTimer = setTimeout(function () { tkTuckTimer = 0; tkTuckNow(); }, ms || 3000);
  }

  /* ---------- 显示 / 收起 ---------- */
  function tkVisible(show) {
    if (show && tkPref.hidden && TK_API.btnOk) show = false;   // 玩家选了「只用脚本按钮」
    ball.style.display = show ? 'grid' : 'none';
    if (!show) { tkStop(); tkUntuck(); return; }
    tkUntuck();
    tkPlace();
    tkTuckSoon(3000);
    if (!TK.rm && ball.animate) {
      try { ball.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: TK.ms, easing: TK.ease }); } catch (e) { /* noop */ }
    }
    tkKick();
  }

  /* ---------- 运行中的动态 ---------- */
  function tkBusy() { return !!(TK_S && TK_S.on) || TK.v > 0.004 || TK.waves.length > 0 || TK.burst > 0.01; }
  function tkKick() {
    if (TK.raf || ball.style.display === 'none') return;
    if (!tkBusy()) return;
    tkUntuck();
    ball.classList.add('tk-live');
    TK.lastTs = 0;
    TK.raf = WIN.requestAnimationFrame(tkFrame);   // 走酒馆页面的 rAF：脚本 iframe 是隐藏的，它的 rAF 可能被浏览器停掉
  }
  function tkWave(strength, at) {
    TK.waves.push({ t: at, s: strength });
    if (TK.waves.length > tkRings.length) TK.waves.shift();
    TK.lastWave = Math.max(TK.lastWave, at);
  }
  function tkFrame(ts) {
    TK.raf = 0;
    if (!TK_S) { tkRest(); return; }
    var dt = TK.lastTs ? Math.min(0.1, (ts - TK.lastTs) / 1000) : 0.016;
    TK.lastTs = ts;
    var env = TK_S.on ? Math.min(1, Math.max(0, +TK_S.env || 0)) : 0;
    TK.v += (env - TK.v) * (1 - Math.exp(-dt / (env > TK.v ? 0.06 : 0.16)));

    if (TK_S.on && !TK.rm) {
      // 波峰：刚才在涨、现在开始落 → 放一圈；平台期（临界那种顶着不动）每 0.75 秒补一圈
      if (env > TK.prevEnv + 0.002) TK.rising = true;
      else if (env < TK.prevEnv - 0.002 && TK.rising) {
        TK.rising = false;
        if (TK.prevEnv > 0.15 && ts - TK.lastWave > 260) tkWave(TK.prevEnv, ts);
      }
      if (env > 0.5 && ts - TK.lastWave > 750) tkWave(env, ts);
    }
    TK.prevEnv = env;
    // 临界爆发：TK_S.peak 涨了 → 连放三圈 + 晕光冲一下
    if (TK.peak < 0 || TK_S.peak < TK.peak) TK.peak = TK_S.peak;
    else if (TK_S.peak > TK.peak) {
      TK.peak = TK_S.peak; TK.burst = 1;
      if (!TK.rm) { tkWave(1, ts); tkWave(1, ts + 150); tkWave(1, ts + 300); }
    }
    TK.burst *= Math.exp(-dt / 0.5);

    var userT = (TK_S.target === 'user');
    var rgb = userT ? '200,40,80' : '122,32,128';   // 声波：画在奶白盘上，要深
    if (tkPref.fade < 1) rgb = userT ? '255,120,150' : '220,150,235';   // 底盘透了，底下是深色酒馆，声波要亮
    var halo = userT ? '255,96,128' : '196,110,214';   // 晕光：在深色酒馆上，要亮
    if (halo !== TK.rgb) { TK.rgb = halo; ball.style.setProperty('--tk-rgb', halo); }
    var lv = Math.min(1.2, TK.v * 0.85 + TK.burst * 0.6);
    ball.style.setProperty('--lv', lv.toFixed(3));
    tkGlow.setAttribute('opacity', Math.min(.85, TK.v * 0.8 + TK.burst * 0.4).toFixed(3));
    tkLed.setAttribute('opacity', (0.25 + Math.min(1, TK.v + TK.burst) * 0.75).toFixed(3));
    tkLed.setAttribute('fill', (TK.v + TK.burst) > 0.05 ? '#fff4e6' : '#6e2470');
    if (!TK.rm) tkToy.style.transform = 'scale(' + (1 + TK.v * 0.03).toFixed(4) + ')';

    var keep = [];
    for (var i = 0; i < tkRings.length; i++) {
      var w = TK.waves[i], ring = tkRings[i];
      if (!w) { ring.setAttribute('opacity', '0'); continue; }
      var age = (ts - w.t) / 1100;
      if (age >= 1) { ring.setAttribute('opacity', '0'); continue; }
      keep.push(w);
      if (age < 0) { ring.setAttribute('opacity', '0'); continue; }
      ring.setAttribute('r', (4 + age * 32).toFixed(2));
      ring.setAttribute('stroke', 'rgb(' + rgb + ')');
      ring.setAttribute('stroke-width', (1.8 - age * 1.1).toFixed(2));
      ring.setAttribute('opacity', (w.s * 0.6 * Math.pow(1 - age, 1.6)).toFixed(3));
    }
    TK.waves = keep;

    if (tkBusy()) TK.raf = WIN.requestAnimationFrame(tkFrame);
    else tkRest();
  }
  function tkRest() {
    ball.classList.remove('tk-live');
    tkTuckSoon(3000);
    TK.v = 0; TK.burst = 0; TK.waves = []; TK.rising = false;
    ball.style.setProperty('--lv', '0');
    tkGlow.setAttribute('opacity', '0');
    tkLed.setAttribute('opacity', '.25'); tkLed.setAttribute('fill', '#6e2470');
    tkToy.style.transform = '';
    for (var i = 0; i < tkRings.length; i++) tkRings[i].setAttribute('opacity', '0');
  }
  function tkStop() {
    if (TK.raf) { try { WIN.cancelAnimationFrame(TK.raf); } catch (e) { /* noop */ } TK.raf = 0; }
  }
  TK.timer = setInterval(tkKick, 400);   // 装置在面板里被启动后，球这边 0.4 秒内跟上
  /* 面板设置页通过它读写球的偏好（index.html 里 typeof TK_API 判断有没有球） */
  var TK_API = {
    btnOk: false,   // 脚本按钮注册成功后由 BOOT 置 true；没按钮就不许隐藏球
    get: function () { return { size: tkPref.size, hidden: tkPref.hidden, tuck: tkPref.tuck, fade: tkPref.fade, btnOk: TK_API.btnOk }; },
    set: function (k, v) {
      if (k === 'size' && (v === 44 || v === 58 || v === 72)) {
        tkPref.size = TK_SIZE = v; ball.style.setProperty('--tk-size', v + 'px'); tkPlace();
      } else if (k === 'hidden') {
        tkPref.hidden = !!v;
        // 面板开着时球本来就收着；关面板时 tkVisible 会按新偏好决定出不出来
      } else if (k === 'fade' && (v === 1 || v === 0.45 || v === 0)) {
        tkPref.fade = v; tkApplyDisc();
      } else if (k === 'tuck') {
        tkPref.tuck = !!v; if (v) tkTuckSoon(600); else tkUntuck();
      } else return;
      tkSavePref();
    }
  };
  function tkDispose() {
    tkStop();
    clearInterval(TK.timer);
    clearTimeout(tkSnapTimer);
    clearTimeout(tkTuckTimer);
    try { tkStyle.remove(); } catch (e) { /* noop */ }
  }


  var ROOT = root;

  /* ==================== 以下逻辑与 index.html 同源 ==================== */
(function () {
  'use strict';

  /* 版本号：改动时改这里，构建脚本会把它写进脚本版与角色卡，并做版本备份 */
  var VERSION = '2.2.1';
  var BUILD_DATE = '2026-12-04';

  /* ── 作用对象切到「自己」（装置戴在玩家身上）时替换的三条 ──
     其余条目统一用 {{char}} 宏，不需要为方向重写一遍。
     身体版本（男/女）走 WB_BODY_MALE，只替换 ④ 一条。 */
  var WB_ENTRIES_ALT = {
    '① 既成事实（常驻）': {
      content: [
        '【既成事实】',
        '__DEV__',
        '它在此之前就已经戴上了，来源是两人默认的背景，不必展开回忆；若被问起按 {{char}} 性格一句带过。',
        '遥控器在 {{char}} 手上，可随时启停与调档，{{user}} 无法自己关掉。当前是否开启及档位，一律以实时状态为准。'
      ].join('\n')
    },
    '③ 装置设定（关键词触发）': {
      content: [
        '【装置设定】',
        '{{char}} 手上有一只遥控器，能远程操控 {{user}} 身上的装置。__DEV__',
        '九种模式：脉冲（短促点动）、潮汐（绵长起伏）、心跳（两下连震后拍更重）、渐强（缓升骤落）、乱流（毫无规律）、撩拨（长空隙轻点）、暴雨（密集无隙）、临界（顶高骤撤）、冲刺（直冲顶点爆发后切回常规模式并大幅减速）。',
        '频率决定快慢，强度决定力度；低频高强是拖着磨，高频低强是细密的痒。{{user}} 无法自己关掉装置。'
      ].join('\n')
    },
    '⑨ 输出禁令（常驻）': {
      content: [
        '【输出禁令（优先级最高）】',
        '· 禁止出现“系统、数据、变量、面板、界面、参数、状态同步”等出戏词，禁止复述数字，用身体表现。',
        '· 被作用的是 {{user}}，不是 {{char}}。写 {{char}} 的操控、神情与台词，写 {{user}} 看得见的外在反应，不替 {{user}} 写内心独白。',
        '· 节奏每次只推进一小步，保持 {{char}} 原本性格；这一局里硬撑的是 {{user}}，{{char}} 不必嘴硬。',
        '',
        '__VIBE__'
      ].join('\n')
    }
  };

  var WB_EXTRA_USER = {
    name: '⑩ 视角转换（常驻）',
    strategy: 'constant',
    keys: [],
    position: 'at_depth',
    depth: 2,
    role: 'system',
    order: 102,
    content: [
      '【视角锁定（优先级最高）】',
      '本局装置戴在 {{user}} 身上，遥控器在 {{char}} 手里。所有涉及本装置的条目均按此归属执行：',
      '被刺激、出现身体反应的是 {{user}}；操控、观察与决定档位的是 {{char}}。'
    ].join('\n')
  };

  var WB_ANCHOR = {
    name: '⓪ 装置归属（常驻，紧贴最新）',
    strategy: 'constant',
    keys: [],
    position: 'at_depth',
    depth: 0,
    role: 'system',
    order: 110,
    content: [
      '【装置归属 · 最高优先级】',
      '装置戴在 {{char}} 身上，{{user}} 身上没有装置，{{user}} 只握着遥控器。',
      '被刺激并出现身体反应的是 {{char}}，不是 {{user}}；不要写 {{user}} 身上有任何装置在动。',
      '若前文曾写反，从本轮起直接改为写 {{char}} 的身体，无需在正文解释。'
    ].join('\n')
  };

  var WB_ANCHOR_USER = {
    content: [
      '【装置归属 · 最高优先级】',
      '装置戴在 {{user}} 身上，{{char}} 身上没有装置，遥控器在 {{char}} 手里。',
      '被刺激的是 {{user}}，操控方是 {{char}}；写 {{char}} 的动作神情台词与 {{user}} 外在反应。',
      '若前文曾写反，从本轮起直接纠正，无需在正文解释。'
    ].join('\n')
  };

  var WB_ENTRIES_ALT_SELF = {
    '① 既成事实（常驻）': {
      content: [
        '【既成事实】',
        '__DEV__',
        '装置是 {{user}} 自己戴上的，遥控器也在 {{user}} 自己手里，无人操控也无人知晓。',
        '不要凭空安排人物来拿、抢或接管遥控器；{{char}} 若为旁白/世界/系统，保持旁白视角。',
        '当前是否开启及档位，一律以实时状态为准。'
      ].join('\n')
    },
    '③ 装置设定（关键词触发）': {
      content: [
        '【装置设定】',
        '__DEV__',
        '遥控器在 {{user}} 自己手里，外人碰不到也不知情。',
        '九种模式：脉冲（短促点动）、潮汐（绵长起伏）、心跳（两下连震后拍更重）、渐强（缓升骤落）、乱流（毫无规律）、撩拨（长空隙轻点）、暴雨（密集无隙）、临界（顶高骤撤）、冲刺（直冲顶点爆发后切回常规模式并大幅减速）。',
        '启停与档位全由 {{user}} 自己按，不要替 {{user}} 改档或关掉。'
      ].join('\n')
    },
    '⑨ 输出禁令（常驻）': {
      content: [
        '【输出禁令（优先级最高）】',
        '· 禁止出现“系统、数据、变量、面板、界面、参数、状态同步”等出戏词，禁止复述数字，用身体表现。',
        '· 本局没有操控者：不要安排任何人来拿遥控器或发现装置；在场旁人只能注意到 {{user}} 外在异样。',
        '· 允许写 {{user}} 的身体感受、不自主气音与环境互动，但不要替 {{user}} 改档、关机或说完整台词。',
        '· 节奏每次只推进一小步，不要一口气写到底。',
        '',
        '__VIBE__'
      ].join('\n')
    }
  };

  var WB_EXTRA_SELF = {
    name: '⑩ 视角转换（常驻）',
    strategy: 'constant',
    keys: [],
    position: 'at_depth',
    depth: 2,
    role: 'system',
    order: 102,
    content: [
      '【视角锁定（优先级最高）】',
      '本局装置与遥控器都在 {{user}} 自己身上，无任何操控者。所有涉及本装置的条目均以 {{user}} 为受作用主体，不安排他人接管遥控器。'
    ].join('\n')
  };

  var WB_ANCHOR_SELF = {
    content: [
      '【装置归属 · 最高优先级】',
      '装置和遥控器都在 {{user}} 自己手里，无人操控、无人知情。',
      '被刺激的是 {{user}}，档位全由 {{user}} 自己按；不要安排 {{char}} 或旁人拿遥控器或发现装置。',
      '若前文写成有人操控，从本轮起直接改回，无需在正文解释。'
    ].join('\n')
  };

  /* ── 装置形态（1.12.0）──
     起因是玩家问「可以自己选跳蛋类型吗」：他要的是形态 / 戴在哪，不是牌子。
     desc 替换 ①③ 里的装置描述句（占位符 __DEV__），__WEARER__ 按作用对象换成 {{char}} 或 {{user}}；
     feel 追加到 ⑪ 感受链末尾；keys 并进 ③ 的触发词；tip 是给状态注入用的一句话压缩版。 */
  var DEV = {
    patch: {
      name: '贴式',
      note: '贴着皮肤，几乎无声，外人看不出来。默认这一种。',
      desc: '__WEARER__ 身上戴着一枚小巧的遥控震动装置，贴着皮肤、几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 装置贴在皮肤外面，震感从贴着的那一小块往外漫：强度低时只有表面发麻，强度上去才一路酸到小腹深处、腿根。',
        '· 它不在体内，没有"顶到"这回事；身体的反应是想躲又躲不开——并腿、挪重心，反而把它压得更实。',
        '· 隔着衣料，坐下、并腿、外衣被人碰到的那一下，压力一变手感就跟着变。',
        '· 外人看不出来，所以"藏"的难处全落在表情和声音上。'
      ],
      tip: '贴在皮肤外面，震感从那一小块往外漫，强度上去才酸到深处；不在体内，没有"顶到"。',
      keys: ['跳蛋', '贴片']
    },
    insert: {
      name: '内置',
      note: '含在体内，走路、坐下、换姿势都在动。',
      desc: '__WEARER__ 体内含着一枚小巧的遥控跳蛋，整个埋在里面、几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 装置含在体内，震感的重心在小腹深处，不在皮肤表面；④ 里写"小腹深处泛酸""腿根发软"的地方再往里挪一层：是从里面一下下往外顶。',
        '· 它会跟着身体动：走路、坐下、起身、弯腰、夹紧腿，每换一个姿势它就换一个位置，压到的地方也跟着变。坐下去和站起来的那一下最难藏。',
        '· 越想夹紧不让它动，它贴得越紧、震感越实——"忍"本身会把感觉放大。',
        '· 不要写它掉出来，也不要写外面露着什么；外人看不出来。'
      ],
      tip: '含在体内，重心在小腹深处；走路、坐下、换姿势它都跟着动，越夹紧越明显。',
      keys: ['跳蛋', '内置', '体内', '塞着']
    },
    suck: {
      name: '吸吮',
      note: '不是震，是一下下地吸，像被含着吮。模式名照吸的节奏理解。',
      desc: '__WEARER__ 身上戴着一枚小巧的遥控吸吮装置，罩在最敏感的那一点上，靠一下下的抽吸工作，几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 它不震，是吸：一下下抽吸、松开、再含住。感受的重心是最敏感的那一点被拉扯、被含着吮，不是表面发麻。',
        '· ④ 里"表面发麻""电流在爬"这类写震动的句子，这一档换成被吸住、被扯着、一阵阵发紧。',
        '· 九种模式照"吸的节奏"理解：脉冲是一口一口地吸，潮汐是慢慢吸紧又慢慢松开，心跳是连着两口、后一口更深，暴雨是密到数不清口数，临界是吸到最紧再突然松掉。',
        '· 写"吮""拉""吸紧""含住又松开""被扯着"，不要写"震""嗡""麻""颤"——那是另一种装置。',
        '· 松开的那一瞬比吸住更难熬：刚被放开，下一口又来了。'
      ],
      tip: '不是震，是一下下抽吸、含住又松开，重心在最敏感的那一点；模式名照吸的节奏理解。',
      keys: ['吸', '吮', '含住', '吸吮']
    },
    plug: {
      name: '后庭',
      note: '震动后庭塞，重心在后腰和会阴，坐下会顶到。男女都能用。',
      desc: '__WEARER__ 后面塞着一枚小巧的遥控震动塞，整个埋在里面、几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 装置在后面，震感的重心在后腰、会阴、尾椎，再往前漫到小腹；④ 里写"小腹""大腿内侧"的地方，起点改成从后面往前传。',
        '· 坐下去会顶到：坐实、靠椅背、往后一仰，压力一变它就往里顶一下。坐着比站着难熬，所以会想站，站起来又不知道该往哪站。',
        '· 走路时步子变小、变僵，腰不敢扭；弯腰、蹲下是最危险的动作。',
        '· 男女都适用：男性身体时它正好压在前列腺附近，酸胀往根部和会阴沉。',
        '· 外人看不出来，只看得见坐立不安。'
      ],
      tip: '在后面，重心在后腰、会阴、尾椎，再往前传；坐下、往后靠会顶到，坐着比站着难熬。',
      keys: ['后庭', '后面', '肛塞', '尾椎']
    },
    clamp: {
      name: '乳夹',
      note: '一对震动乳夹，重心在胸口，衣料一蹭就更明显。',
      desc: '__WEARER__ 胸口夹着一对小巧的遥控震动乳夹，藏在衣服底下、几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 一对，两边同时震。重心在胸口：夹住的两点先是胀、发烫，震起来以后一阵阵往胸口里钻，再往下连到小腹；④ 里"小腹""大腿"的起点改成从胸口往下传。',
        '· 衣料是最大的麻烦：抬手、转身、深呼吸、被人拍一下肩，布料一蹭，那两点就更明显。',
        '· 下意识的动作是含胸、抱臂、把手挡在胸前、不敢挺直背——这些动作本身就是破绽。',
        '· 呼吸会被它带着走：吸气时胸口一撑，夹着的地方就被扯一下。'
      ],
      tip: '一对，重心在胸口；抬手、转身、深呼吸时衣料一蹭就更明显，会下意识含胸、挡着。',
      keys: ['乳夹', '夹子', '胸口', '乳尖']
    },
    ring: {
      name: '震动环',
      note: '男性向，套在根部。一般配合「男性身体」。',
      desc: '__WEARER__ 根部套着一枚小巧的遥控震动环，藏在衣服底下、几乎无声，只有 __WEARER__ 自己感觉得到，外人看不出来。',
      feel: [
        '· 男性向。环套在根部，震感的重心在根部和会阴：往上沿着整根传，往后沉到尾椎。',
        '· 它同时箍着：充血之后环勒得更紧，紧和震叠在一起，越有反应越难受，也越明显。',
        '· 坐姿、并腿、裤子绷紧都会压到它；想调整又不能当着人伸手，只能换坐姿、往前倾、拿东西挡在腿上。',
        '· 顶点之后照「男性身体」那条写不应期：环还在震，写的就是过载、想让它停。'
      ],
      tip: '套在根部，重心在根部和会阴，充血后勒得更紧；顶点之后照男性身体写不应期。',
      keys: ['震动环', '套环', '根部']
    }
  };
  function devOf() { return Object.prototype.hasOwnProperty.call(DEV, S.dev) ? DEV[S.dev] : DEV.patch; }
  function hasDev(k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(DEV, k); }

  /* ⑨ 末尾那段「震还是吸」：默认版、user 版与 self 版的 ⑨ 均通过 __VIBE__ 引用 */
  var WB_VIBE_NOTE = [
    '【它是震，不是敲】',
    '· 装置高频震颤，感受是麻、酥、酸、发胀、一阵阵收不住，不是被敲打或撞击。',
    '· 禁止写“砰、咚、啪、哐”等撞击声，也不要写“砸、捶、碾、钉、撞开”等打击动作。',
    '· 声音极轻几乎听不见，多数时候不必写声音；要写只写贴身低频嗡鸣，不要写有节拍的闷响。'
  ].join('\n');
  var WB_SUCK_NOTE = [
    '【它是吸，不是震，也不是敲】',
    '· 装置靠抽吸工作：吸紧、拉扯、含住又松开，感受是被吮住与一阵阵发紧，不是发麻也不是敲击。',
    '· 禁止写“震、颤、嗡、麻”和“砰、咚、啪、砸、捶、碾”等字眼；几乎无声，要写只写极轻的贴身抽吸声。'
  ].join('\n');

  /* 单模式手感速查：装置运行时只把当前激活模式的 1 句手感写进 toy_state，不再每轮常驻白喂 9 种模式 */
  var MODE_FEEL = {
    pulse: '一下一下短促点动，每拍之间留有空档，刚松口气就被点名。',
    wave: '像潮水一层层漫上来，退下去时会不自觉去追，追不到比推上来更磨人。',
    heart: '两下连着的震颤，后一下更重，节奏带跑呼吸（是震不是敲）。',
    ramp: '缓慢爬到顶再骤然落下，每次落下都知道下一次会爬更高。',
    chaos: '毫无规律猜不到下一拍，等待未知的紧绷比震动本身更折磨。',
    tease: '长时间空着偶尔轻触一下就走，把人吊得发慌、忍不住主动去要。',
    storm: '密集连击几乎不留空隙，密到没法完整思考和说话。',
    edge: '一直顶在高位再整块撤走，瞬间的落空感最难熬。',
    rush: '无铺垫直冲顶点的爆发式拉满，到顶后切回温和模式并大幅放慢后续累积。'
  };

  /* 语音开启且念正文对白时，才给 ⑤ 追加的对白格式约束；关语音时不绑架预设与角色卡文风 */
  var WB_VOICE_DIALOGUE_ADDON = [
    '',
    '【语音对白约定（当前开启了正文语音朗读）】',
    '· 嘴上说出口的话用「」包住、尽量独立成行；引号里只放台词，不放动作神态、模式名或装置声。',
    '· 本轮安排 4 到 6 句短对白（每句 10-25 字），散落在各段动作之间，用标点和断字表现喘息停顿。'
  ].join('\n');

  /* =========================================================
   * 通用世界书设定
   *
   * 精简常驻体积、消除与剧情大卡的冲突：
   *   · 使用 __WEARER__ / __HOLDER__ 占位，生成世界书时按档位直接替成 {{char}}/{{user}}，免得模型脑内硬转；
   *   · ⑥ 九种模式改为关键词触发，运行时仅在 toy_state 动态带当前模式那 1 句手感；
   *   · ⑤ 改为「剧情并行 · 持续贯穿」，尊重角色卡原本的剧情推进与格式，严禁运行中提两句就失忆。
   * ======================================================= */
  var WB_NAME = 'TOY·LINK 装置设定';

  var WB_ENTRIES = [
    {
      name: '① 既成事实（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'before_character_definition',
      depth: 4,
      role: 'system',
      order: 101,
      content: [
        '【既成事实】',
        '__DEV__',
        '它在此之前就已经戴上了，来源是两人默认的背景，不必展开回忆；若被问起按 {{char}} 性格一句带过。',
        '{{user}} 手上有遥控器，可随时启停与调档，{{char}} 无法自己关掉。当前是否开启及档位，一律以实时状态为准。'
      ].join('\n')
    },
    {
      name: '② 实时状态（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 0,
      role: 'system',
      order: 112,
      content: [
        '【装置实时状态（紧贴本轮最高优先级）】',
        '{{getvar::toy_state}}'
      ].join('\n')
    },
    {
      name: '③ 装置设定（关键词触发）',
      strategy: 'selective',
      keys: ['遥控器', '装置', '跳蛋', '震动', '档位', '开大', '关掉它', '调高', '频率', '模式'],
      position: 'before_character_definition',
      depth: 4,
      role: 'system',
      order: 90,
      content: [
        '【装置设定】',
        '{{user}} 手上有一只遥控器，能远程操控 {{char}} 身上的装置。__DEV__',
        '九种模式：脉冲（短促点动）、潮汐（绵长起伏）、心跳（两下连震后拍更重）、渐强（缓升骤落）、乱流（毫无规律）、撩拨（长空隙轻点）、暴雨（密集无隙）、临界（顶高骤撤）、冲刺（直冲顶点爆发后切回常规模式并大幅减速）。',
        '频率决定快慢，强度决定力度；低频高强是拖着磨，高频低强是细密的痒。{{char}} 无法自己关掉，只能求 {{user}}。'
      ].join('\n')
    },
    {
      name: '④ 强度档位 × 身体反应（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 2,
      role: 'system',
      order: 96,
      content: [
        '【强度档位 × 身体反应（仅装置运行或刚停机余韵时参照）】',
        '综合强度与阶段，取更高一档；同档也要有起伏，写到最狠处留一口喘息：',
        '· 轻（1-35）：表层发麻微酸、腿内侧暗自收紧；说话尾音略飘、慢半拍；悄悄换重心、轻吸气与吞咽。',
        '· 中（36-65）：热从小腹上漫到耳根、腰软腿酸；句子分两三截才说完、用短句敷衍；找支撑物扶着、蜷脚趾、漏出压低的鼻音与气音。',
        '· 重（66-85）：整条腿发抖、小腹阵阵抽紧、皮肤浮薄汗；话语碎成单字与讨饶；弓背蜷缩、眼角发潮、连续呜咽抽气。',
        '· 极限（86-100）：意识泛白、肌肉不受控痉挛；只剩气音与断续单字；脚背绷直、四肢挣动、破碎哭腔。',
        '【女性身体】无不应期，一波刚落下一波即可接上；顶点回落后反而更敏感，不是结束而是下一轮起点。'
      ].join('\n')
    },
    {
      name: '⑤ 正文写什么（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 1,
      role: 'system',
      order: 98,
      content: [
        '【装置与剧情融合铁律（防割裂 · 防半途失忆）】',
        '· 【运行中 = 锁定当下实时场景，禁止大跨度跳时间】：只要实时状态为「运行中」，本轮必须停留在**当前实时场景与连续时段（几分钟至半小时内）**把过程写实——**严禁写到一半突然跳过数小时或切去第二天**，避免正文已进下一天而面板装置仍在运转的割裂！（若预设含“跳过无聊时间/直接切镜”规则，装置运行期间须暂时压后。）',
        '· 保留角色卡原有文风、性格与排版标签（<content>、状态栏、折叠块等），把要推进的对话、冲突或心理博弈留在**当前这一场景内**展开；若含同一时段的附带视角或隐藏剧情，也须同步保持 __WEARER__ 身上装置仍在持续工作。',
        '· 【从头贯穿到尾】：当前模式与阶段的体感必须覆盖**正文开头、中段直至结尾最后一段**的呼吸停顿、步态重心、抓握支撑与语气破绽，严禁只写前半段后半段就当装置不存在。',
        '· 【已停止 / 待机 = 彻底放行】：一旦实时状态变为「已停止」或「待机」，立刻解除时段锁定，完全按角色卡原节奏自由推进与跨天跳跃（刚停机那一轮可留一笔余韵）。',
        '· 落笔到具体部位、程度、忍耐应对与环境细节，不写“受不了了”“彻底沦陷了”等空洞结论句。'
      ].join('\n')
    },
    {
      name: '⑥ 九种模式各自是什么感觉（关键词触发）',
      strategy: 'selective',
      keys: ['脉冲', '潮汐', '心跳', '渐强', '乱流', '撩拨', '暴雨', '临界', '冲刺', '模式'],
      position: 'at_depth',
      depth: 7,
      role: 'system',
      order: 94,
      content: [
        '【九种模式手感参考（当前激活模式已在实时状态中给出）】',
        '· 脉冲：' + MODE_FEEL.pulse,
        '· 潮汐：' + MODE_FEEL.wave,
        '· 心跳：' + MODE_FEEL.heart,
        '· 渐强：' + MODE_FEEL.ramp,
        '· 乱流：' + MODE_FEEL.chaos,
        '· 撩拨：' + MODE_FEEL.tease,
        '· 暴雨：' + MODE_FEEL.storm,
        '· 临界：' + MODE_FEEL.edge,
        '· 冲刺：' + MODE_FEEL.rush,
        '模式定“怎么给”、强度定“多重”、阶段定“已累积到哪一步”，三者配合写。'
      ].join('\n')
    },
    {
      name: '⑦ 累积阶段（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 2,
      role: 'system',
      order: 95,
      content: [
        '【累积阶段（装置运行时参照，看阶段与累积值）】',
        '1·适应(0-21)：呼吸略乱、走神并腿，话还能说完。',
        '2·升温(22-47)：耳根发烫、语速失稳、尾音发颤、手抓身边物体。',
        '3·攀升(48-73)：句子变碎、腰塌下去需扶物、漏出压不住的轻哼。',
        '4·濒临(74-92)：意识被节奏牵走、眼角发潮、口齿不清、开始服软。',
        '5·临界(93+)：理智断线，只剩本能反应。',
        '强度高而阶段低时，写 __WEARER__ 硬撑的勉强与细节破绽。'
      ].join('\n')
    },
    {
      name: '⑧ 临界与停机（关键词触发）',
      strategy: 'selective',
      keys: ['临界', '高潮', '去了', '停手', '停', '冲刺'],
      position: 'at_depth',
      depth: 2,
      role: 'system',
      order: 93,
      content: [
        '【临界爆发】',
        '出现「临界爆发」或「冲刺完成」时，写 __WEARER__ 被推到顶点的几秒空白、脱力抽搐、眼泪与破碎气音。女性爆发回落后若装置仍在运转，余韵未散便更敏感；男性见身体特性中的不应期。',
        '【停机】',
        '装置刚停止时，写悬空的失落感、残留余颤与缓过神后的反应（撒娇、埋怨或沉默）。'
      ].join('\n')
    },
    {
      name: '⑨ 输出禁令（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 1,
      role: 'system',
      order: 99,
      content: [
        '【输出禁令（优先级最高）】',
        '· 禁止出现“系统、数据、变量、面板、界面、参数、状态同步”等出戏词，禁止复述数字，用身体表现。',
        '· 不要替 {{user}} 行动、说话或决定剧情走向。',
        '· 节奏每次只往前推一小步：强撑时写破绽，失守时写如何被推着走。',
        '',
        '__VIBE__'
      ].join('\n')
    },
    {
      name: '⑪ 感受链怎么写（常驻）',
      strategy: 'constant',
      keys: [],
      position: 'at_depth',
      depth: 2,
      role: 'system',
      order: 92,
      content: [
        '【感受链（装置运行时展开层次）】',
        '1. 起点：落点部位与参数手感（低频拖磨、高频细痒、高强深入酸胀）。',
        '2. 传导：从落点漫向小腹、腰窝、尾椎、耳根或腿根脚趾。',
        '3. 对抗：并腿、绷紧、挪重心、强装无事，越克制破绽越抓人。',
        '4. 失守与外显：按阶段递进，把重心落在呼吸、语速、手势、眼神、汗意与衣料痕迹上；液体等表现按场景自然取舍，不硬加。',
        '· 模式名只写手感不当实体动作（如“心跳”是双拍节奏，不是敲打）。'
      ].join('\n')
    }
  ];

  /* ── ④ 的男性身体版 ── */
  var WB_BODY_MALE = [
    '【强度档位 × 男性身体反应（仅装置运行或刚停机余韵时参照）】',
    '综合强度与阶段，取更高一档；同档也要有起伏：',
    '· 轻（1-35）：表层发麻、小腹深处酸胀、下体起反应但还压得住；说话尾音略飘、试图转移话题；换坐姿、轻吸气吞咽。',
    '· 中（36-65）：热往下沉、会阴发紧、后腰绷起、额角出汗；句子分几截、短句敷衍；找支撑物、反复调整坐姿、压低鼻音与闷哼。',
    '· 重（66-85）：整条腿发抖、会阴与后腰缩紧、呼吸彻底乱掉、指尖发凉；话语破碎或沉默讨饶；弓背蜷缩、腰微顶又收回、连续闷哼抽气。',
    '· 极限（86-100）：意识泛白、全身绷紧又松开、顶点来得骤然；只剩气音单字；身体弓起、死攥支撑物、低哑急喘。',
    '【男性身体】有明确不应期：顶点是一次性释放，不要写成连续高潮；之后若继续刺激只剩酸胀过载与想让它停下，恢复期写疲惫与过度敏感。'
  ].join('\n');

  /* ── 「忍耐 · 假装镇定」：关掉「露骨描写」之后的另一套 ── */
  var WB_BODY_PLAIN_F = [
    '【强度档位 × 外部表现（忍耐 · 假装镇定）】',
    '只写看得见听得见的外部失控，不写体内感觉、生理机制与液体；全篇重心是“还在硬装”：',
    '· 轻（1-35）：悄悄换重心、并拢又松开膝盖；答话慢半拍、尾音发飘；端杯子手顿住、吞咽变明显。',
    '· 中（36-65）：耳根泛红、脊背挺得过直；一句话分几截说完并硬撑敷衍；伸手拿东西半路改成扶桌边、漏出极轻气音。',
    '· 重（66-85）：腿抖并拢不住、低头藏脸、额角薄汗；句子彻底碎掉或失语；弓背抓紧支撑物、呼吸变成短促抽气。',
    '· 极限（86-100）：整个人挂在支撑物上、碰倒身边物件；只剩单字气音或强行说无关话找台阶；破碎呜咽。',
    '【顶点之后】只写“装不住了”的那一下与收拾场面；落空后很快再被推上去，越撑越勉强。'
  ].join('\n');

  var WB_BODY_PLAIN_M = [
    '【强度档位 × 外部表现（男性 · 忍耐 · 假装镇定）】',
    '只写看得见听得见的外部失控，不写体内感觉与生理机制；全篇重心是“演成什么都没发生”：',
    '· 轻（1-35）：换重心、手放腿边又收回；答话慢半拍、刻意岔开话题；呼吸变深、吞咽明显。',
    '· 中（36-65）：额角出汗、后背绷直、反复调整坐姿；句子断续用短句敷衍；找桌沿支撑、压住闷哼。',
    '· 重（66-85）：整条腿发抖、肩背绷紧、指尖发凉；句子碎掉或紧闭嘴不说话；弓背死抵桌沿、连续低哼抽气。',
    '· 极限（86-100）：撑不住压低身子、肌肉骤然绷紧；只剩气音单字或彻底闭嘴；压在喉咙里的低喘。',
    '【顶点之后】顶点是一次性释放，不要写连续高潮；只写“装不住了”的僵住、脱力与急着找借口走开、想让它停下来。'
  ].join('\n');

  /* ⑧ 的忍耐版（区分女性可接续 vs 男性不应期，消除内部矛盾） */
  var WB_PEAK_PLAIN = [
    '【临界爆发（忍耐档）】',
    '不写体内过程，只写“装不住了”的那一下：话断在半句、手从支撑物滑落、几秒失声，随后脱力发愣、手抖与狼狈收拾。若装置仍在运转，很快再度撑不住。',
    '【停机】写悬空的落空感、残留余颤与缓神后的反应。'
  ].join('\n');

  var WB_PEAK_PLAIN_M = [
    '【临界爆发（男性 · 忍耐档）】',
    '不写体内过程，只写一次性释放时“装不住了”的骤然僵住、话断在半句与脱力；之后进入疲惫与过度敏感的恢复期，不再写连续高潮，若装置仍在转则满心只想找借口走开或让它停下。',
    '【停机】写终于松下来的那口气、残留余颤与狼狈收拾。'
  ].join('\n');

  /* ⑪ 的忍耐版：失控链架在外部 */
  var WB_CHAIN_PLAIN = [
    '【外部失控链（忍耐档 · 装置运行时参照）】',
    '1. 落点接法：动作停半拍、话音落空、挪重心、呼吸乱拍。',
    '2. 遮掩破绽：低头藏脸、压嘴、拽衣摆——越想遮哪儿越显眼。',
    '3. 硬装对抗：接回话头、假装在忙、说“我没事”，手比嘴诚实、声音比表情诚实。',
    '4. 递进外显：按阶段逐步失守，借呼吸、碎句、汗意与弄乱的物件表现，不写体内感觉与结论句。'
  ].join('\n');

  /* ⑤⑦⑨ 忍耐档追加段 */
  var WB_PLAIN_ADDON = {
    '⑤ 正文写什么（常驻）': '\n· 【忍耐档】全篇只写外部可观察的表现（动作、语速、声音、表情与失手痕迹），不写体内感觉。',
    '⑦ 累积阶段（常驻）': '\n· 【忍耐档】每阶段都要写出“还在装”：1-2 阶段尚能掩饰，3 阶段开始遮不住，4-5 阶段连掩饰动作都做不完整。',
    '⑨ 输出禁令（常驻）': '\n【忍耐 · 假装镇定（优先级最高）】\n· 不写体内感觉、生理机制、液体或内部收缩；不写“高潮”“受不了了”等结论句；顶点只写“装不住了”与收拾。'
  };

  /* =========================================================
   * 0. 基础工具
   * ======================================================= */
  var $ = function (s) { return ROOT.querySelector(s); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var round = function (v, n) { var p = Math.pow(10, n || 0); return Math.round(v * p) / p; };
  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  /* 脚本版里有外层宿主 DOC / WIN（酒馆页面本体）；单文件预览时两者不存在，统一经这两个入口安全回退 */
  function hostDoc() { return (typeof DOC !== 'undefined' && DOC) ? DOC : document; }
  function hostWin() { return (typeof WIN !== 'undefined' && WIN) ? WIN : window; }
  function toast(msg, ms) {
    var box = $('#toast');
    var el = document.createElement('div');
    el.className = 'tst';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s';
      el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 320);
    }, ms || 1900);
  }

  /* =========================================================
   * 1. 酒馆助手桥接层
   *    优先当前 window，其次全局 TavernHelper，最后父窗口
   * ======================================================= */
  function th(name) {
    try {
      if (typeof window[name] === 'function') return window[name].bind(window);
    } catch (e) { /* noop */ }
    try {
      if (typeof TavernHelper !== 'undefined' && TavernHelper && typeof TavernHelper[name] === 'function') {
        return TavernHelper[name].bind(TavernHelper);
      }
    } catch (e) { /* noop */ }
    try {
      var p = window.parent;
      if (p && p !== window && p.TavernHelper && typeof p.TavernHelper[name] === 'function') {
        return p.TavernHelper[name].bind(p.TavernHelper);
      }
    } catch (e) { /* 跨域时静默 */ }
    return null;
  }
  function hasTH(name) { return !!th(name); }

  var BRIDGE = {
    ready: false,
    probe: function () {
      var ok = hasTH('getVariables') || hasTH('generate') || hasTH('triggerSlash');
      this.ready = ok;
      return ok;
    },
    getVars: function (type) {
      var f = th('getVariables'); if (!f) return null;
      try { return f({ type: type || 'chat' }) || {}; } catch (e) { return null; }
    },
    setVars: function (obj, type) {
      var f = th('insertOrAssignVariables');
      if (f) { try { f(obj, { type: type || 'chat' }); return true; } catch (e) { /* fallthrough */ } }
      var g = th('replaceVariables');
      if (g) {
        try {
          var cur = this.getVars(type) || {};
          Object.keys(obj).forEach(function (k) { cur[k] = obj[k]; });
          g(cur, { type: type || 'chat' });
          return true;
        } catch (e) { /* noop */ }
      }
      return false;
    },
    lastMsgId: function () {
      var f = th('getLastMessageId'); if (!f) return -1;
      try { return f(); } catch (e) { return -1; }
    },
    getMsg: function (id) {
      var f = th('getChatMessages'); if (!f) return null;
      try { var r = f(id); return (r && r[0]) || null; } catch (e) { return null; }
    },
    addMsg: function (msg, opts) {
      var f = th('createChatMessages'); if (!f) return null;
      try { return f([msg], opts || { refresh: 'affected' }); } catch (e) { return null; }
    },
    slash: function (cmd) {
      var f = th('triggerSlash'); if (!f) return null;
      try { return f(cmd); } catch (e) { return null; }
    },
    gen: function (cfg) {
      var f = th('generate'); if (!f) return null;
      try { return f(cfg); } catch (e) { return null; }
    },
    /* 不注入角色卡与世界书的裸生成。
       用途是"只问一句话"的场景（比如重写语音台词）—— 不用为一句台词把整张卡和整本世界书塞进去。
       没有 generateRaw 的环境退回 generate：照样能出结果，只是多花点 token。 */
    genRaw: function (cfg) {
      var f = th('generateRaw') || th('generate');
      if (!f) return null;
      try { return f(cfg); } catch (e) { return null; }
    },
    /* 离线演示模式下重写功能本来会因为拿不到生成接口而彻底不可用。
       这里按修改方向里的关键词造一句，让演示也能看出重写是什么效果。
       只有真接口缺失时才接上；接进酒馆后走的永远是上面那条真路径。 */
    mockRaw: function (cfg) {
      var dir = String((cfg && cfg.user_input) || '');
      return new Promise(function (resolve) {
        setTimeout(function () { resolve(mockRewriteLine(dir)); }, 620);
      });
    },
    on: function (evt, fn) {
      var f = th('eventOn'); if (!f) return false;
      try { f(evt, fn); return true; } catch (e) { return false; }
    },
    off: function (evt, fn) {
      var f = th('eventRemoveListener'); if (!f) return false;
      try { f(evt, fn); return true; } catch (e) { return false; }
    },
    inject: function (prompts, opts) {
      var f = th('injectPrompts'); if (!f) return null;
      try { return f(prompts, opts); } catch (e) { return null; }
    },
    uninject: function (ids) {
      var f = th('uninjectPrompts'); if (!f) return false;
      try { f(ids); return true; } catch (e) { return false; }
    }
  };

  var EVT = {
    MSG_RECEIVED: 'message_received',
    GEN_STARTED: 'generation_started',
    GEN_ENDED: 'generation_ended',
    GEN_STOPPED: 'generation_stopped',
    JS_GEN_STARTED: 'js_generation_started',
    JS_GEN_ENDED: 'js_generation_ended',
    STREAM_FULL: 'js_stream_token_received_fully',
    CHAT_CHANGED: 'chat_id_changed'
  };

  /* =========================================================
   * 2. 震动模式库
   *    每个模式给出 0..1 的包络函数 env(t, p)
   *    t: 秒（装置运行时间）  p: {pow,hz,phase}
   * ======================================================= */
  function noise(t) {
    var x = Math.sin(t * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  var MODES = [
    {
      id: 'pulse', name: '脉冲', rec: 26, gain: 1.0,
      icon: '<path d="M4 20h3v-9H4zM10.5 20h3V5h-3zM17 20h3v-6h-3z"/>',
      desc: '短促点动，一下一下地推',
      env: function (t, p) {
        var T = 1 / p.hz;
        var x = (t % T) / T;
        return clamp(p.pow * (x < 0.22 ? 1 : 0.10), 0, 1);
      }
    },
    {
      id: 'wave', name: '潮汐', rec: 22, gain: 1.05,
      icon: '<path d="M2 15c3-6 6 6 9 0s6 6 9 0v4c-3 6-6-6-9 0s-6-6-9 0z"/>',
      desc: '正弦起伏，一层层漫上来',
      env: function (t, p) {
        var T = 1 / Math.max(p.hz, 0.4);
        var s = 0.5 + 0.5 * Math.sin((t / T) * Math.PI * 2);
        return clamp(p.pow * (0.25 + 0.75 * Math.pow(s, 1.4)), 0, 1);
      }
    },
    {
      id: 'heart', name: '心跳', rec: 30, gain: 1.15,
      icon: '<path d="M12 21s-8-5.2-8-10.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 3.6C20 15.8 12 21 12 21z"/>',
      desc: '两下连震，跟着脉搏走',
      env: function (t, p) {
        var T = 1 / p.hz;
        var x = (t % T) / T;
        var a = x < 0.10 ? 1 : 0;
        var b = (x > 0.20 && x < 0.29) ? 0.72 : 0;
        return clamp(p.pow * Math.max(a, b, 0.06), 0, 1);
      }
    },
    {
      id: 'ramp', name: '渐强', rec: 12, gain: 1.35,
      icon: '<path d="M3 18 10 6l3 7 3-4 5 9z"/>',
      desc: '缓慢爬升，到底再落下来',
      env: function (t, p) {
        var T = 1 / Math.max(p.hz * 0.35, 0.25);
        var x = (t % T) / T;
        var up = Math.min(1, x / 0.78);
        var v = x < 0.78 ? up : Math.max(0, 1 - (x - 0.78) / 0.22);
        return clamp(p.pow * (0.08 + 0.92 * v), 0, 1);
      }
    },
    {
      id: 'chaos', name: '乱流', rec: 34, gain: 1.2,
      icon: '<path d="M3 8h6l3 8h3l3-8h3v3h-2l-3 8h-5l-3-8H3z"/>',
      desc: '没有规律，猜不到下一下',
      env: function (t, p) {
        var seg = Math.floor(t * p.hz);
        var r = noise(seg + p.phase);
        var micro = 0.5 + 0.5 * Math.sin(t * p.hz * Math.PI * 2);
        return clamp(p.pow * (0.25 + 0.75 * r) * (0.55 + 0.45 * micro), 0, 1);
      }
    },
    {
      id: 'tease', name: '撩拨', rec: 16, gain: 0.88,
      icon: '<path d="M12 3c2 5 6 6 6 10a6 6 0 0 1-12 0c0-4 4-5 6-10z"/>',
      desc: '长间歇的轻触，点到就走',
      env: function (t, p) {
        var T = 1 / Math.max(p.hz * 0.30, 0.22);
        var x = (t % T) / T;
        return clamp(p.pow * (x < 0.14 ? 0.62 : 0.03), 0, 1);
      }
    },
    {
      id: 'storm', name: '暴雨', rec: 46, gain: 1.45,
      icon: '<path d="M6 14h12l-2 7h-8zM9 3h6l-1 9H10z"/>',
      desc: '密集连击，几乎不留空隙',
      env: function (t, p) {
        var T = 1 / p.hz;
        var x = (t % T) / T;
        var base = 0.62 + 0.30 * Math.sin((t / T) * Math.PI * 2);
        var spike = noise(Math.floor(t * p.hz * 1.7)) > 0.86 ? 0.38 : 0;
        return clamp(p.pow * (x < 0.62 ? base + spike : 0.30), 0, 1);
      }
    },
    {
      id: 'edge', name: '临界', rec: 8, gain: 1.6,
      icon: '<path d="M12 2 4 14h7l-1 8 9-13h-7z"/>',
      desc: '顶在高位，然后突然撤走',
      env: function (t, p) {
        var T = 1 / Math.max(p.hz * 0.18, 0.16);
        var x = (t % T) / T;
        if (x < 0.70) return clamp(p.pow * (0.80 + 0.20 * Math.sin(t * 5)), 0, 1);
        if (x < 0.76) return clamp(p.pow * 0.04, 0, 1);
        return clamp(p.pow * 0.25, 0, 1);
      }
    },
    {
      id: 'rush', name: '冲刺', rec: 72, gain: 30.0, oneShot: true,
      icon: '<path d="M13 2 4 14h6l-1 8 11-15h-7zM11 4l-5 8h4l-1 6"/>',
      desc: '短时间直冲顶点，到顶后切回常规模式并大幅减速',
      env: function (t, p) {
        // 一路压在高位，只留很浅的起伏，不给她喘息的台阶
        var wob = 0.86 + 0.14 * Math.sin(t * 7.3);
        return clamp(p.pow * wob, 0, 1);
      }
    }
  ];
  function modeById(id) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i];
    return MODES[1];
  }
  function modeExists(id) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return true;
    return false;
  }

  var STAGES = [
    { name: '适应', at: 0 },
    { name: '升温', at: 22 },
    { name: '攀升', at: 48 },
    { name: '濒临', at: 74 },
    { name: '临界', at: 93 }
  ];
  function stageOf(aro) {
    var s = 1;
    for (var i = 0; i < STAGES.length; i++) if (aro >= STAGES[i].at) s = i + 1;
    return s;
  }

  /* =========================================================
   * 3. 装置状态
   * ======================================================= */
  var S = TK_S = {
    on: false,
    mode: 'wave',
    prevMode: 'wave',  // 进入「冲刺」前的常规模式，冲刺完成后切回，避免卡在锁定的冲刺档循环
    freq: 42,          // 1..100 滑杆值
    pow: 62,           // 1..100 滑杆值
    limit: 30,         // 分钟，0 为不限
    t: 0,              // 剧情时间（秒），AI 生成期间会冻结
    clock: 0,          // 视觉与包络用的时间（秒），一直在走
    aro: 0,            // 0..100 累积
    env: 0,            // 当前包络
    stage: 1,
    peak: 0,           // 临界次数
    hi: false,         // 阶段值是否已满。满了不再自动轮回，等玩家按「临界」或「冲刺」
    dashRate: 0.35,    // 冲刺完成后的阶段值减速倍数（0.35 = 约三倍时间才重新爬满）
    lastEvent: '装置就绪',
    stopReason: '',    // 停止原因，写进状态快照，免得 AI 自己编成"玩家关掉了"
    lastActionNote: '', // 遥控器在角色手里时，角色自己决定的档位意图
    pending: false,    // 遥控器在角色手里、已经催过一次、还在等 TA 决定（瞬时状态，不写进变量）
    beg: 0,            // 本轮已经请求停止的次数（瞬时状态）
    begNeed: 2,        // 顽固模式下需要请求几次才松口（每次启动重掷）
    actions: [],       // 玩家刚在面板上做的动作，让 AI 在正文开头先描述它们
    freezeOnGen: true, // AI 生成期间冻结剧情时间，生成一结束就接着走
    // 设置
    /* 默认关：它是唯一会"自己叫 AI 生成"的开关 —— 开着时装置状态一变就往酒馆里
       发一次生成请求，等于替你花额度，还可能在你没准备的时候打断正文。
       要它自动跑的人自己开一次（开了会记住）。 */
    auto: false,
    autoTouched: false,  // 用户是否亲手改过自动反应。没碰过的人升级后走新默认（关）
    hapticTap: true,     // 按键反馈：切模式、启停、切作用对象时的短震
    hapticFollow: false, // 跟随震动：装置运行时按频率一直震。默认关，理由见 HAP.fire 注释
    audio: false,
    inject: true,
    /* 装配控制：
         manageWb   —— 脚本要不要自动维护当前卡的世界书。
         wbOptCards —— 按角色卡名记录"这张卡已拔出清理、不要自动再装"（只存全局+本机，绝不被旧聊天覆盖）。
         wbOpt      —— 当前卡是否已拔出的运行时镜像（兼容旧逻辑）。 */
    manageWb: true,
    wbOpt: false,
    wbOptCards: {},
    holderHist: {},    // 按角色卡名记录玩家选过/填过的角色名，方便多人卡一键换人
    target: 'char',    // char：装置在对方（角色）身上、遥控器在玩家手里；user：装置在玩家身上、遥控器在角色手里；self：装置和遥控器都在玩家这
    holder: '',        // 「对方是谁」：非空时代替角色卡名（世界卡 / 多人卡用）
    dev: 'patch',      // 装置形态：DEV 表里的键
    body: 'female',    // 被作用者的身体：female | male，决定反应条目用哪一版
    explicit: true,    // 描写尺度：true 直写体内；false 切「忍耐 · 假装镇定」，只写外部可观察的表现
    begDocile: true,   // 遥控器在角色手里时，角色是否一求就停；关掉则要请求两三次
    sendMode: 'generate', // generate：绕开酒馆的 /trigger 限制；slash：走酒馆原生流程
    drive: 'floor',    // floor | inner
    cd: 12,
    stageForce: true,
    gain: 100,
    resetOnPeak: true,
    hold: true,        // 「贴上 / 拿起」总闸：贴上＝阶段值继续累积，拿起＝停在当前值
    slow: 1,           // 累积减速倍数（冲刺完成后设成 dashRate，重开装置时回到 1）
    recFreq: true,
    // 语音（VOC）：off / buzz（振动音）/ tts（TTS 语音）/ both（两者都开）
    // 默认 off —— TTS 要联网、要中转、要花钱，不替用户默认打开
    voice: 'off',
    voiceVol: 80,        // 语音音量 %
    voiceAuto: true,     // 面板拿到新心声时自动播放
    voiceLog: true,      // 控制台打印语音失败原因，排错用
    /* 台词从哪来。三档互斥，各走各的路，不再互相兜底 ——
       body：只念正文里引号包住的对白，正文没有就不出声（听到的 = 读到的）
       ai  ：只念读数里的「语音」字段（AI 随正文一起写，不多花一次额度）
       lib ：只用本地台词库（零费用零延迟，按阶段与对象取） */
    voiceSrc: 'body',
    voiceWarm: false,    // 启动装置时预热固定音集 —— 会真的发 5 次合成请求（花额度），所以默认关
    warmTouched: false,  // 用户是否亲手改过"启动时预热"。没碰过的人升级后走新默认（关）
    ttsProxy: '',                                // 已废弃：本机转发拆掉后不再使用（留着这个键免得老存档读取报错）
    /* af：经作者的中转服务器（默认）—— 官方不给跨域头，浏览器直打必然被拦；
       所以默认就该是"打得通的那条"，直连留给第三方中转那种自己不拦的场景。
       通道是显式保存的，升级上来的老配置不会被改道（见 restoreGlobal 的折算规则）。 */
    ttsTransport: 'af',
    ttsKey: '',          // 面板里填的 Key：直连或经作者中转都用它
    ttsTarget: '',       // 当前要打的完整地址（官网端点或你自己的中转地址）
    relaySavedTarget: '', // 切到「官网 api」之前那个中转地址，切回「中转 api」时还回去
    ttsVoice: '',        // 你拿着遥控器时的音色（被作用的是 TA，出呻吟）
    ttsVoiceTease: '',   // TA 拿着遥控器时的音色（出调教对白）。留空 = 与上面共用同一个
    ttsModel: 's2.1-pro-free',
    ttsFormat: 'mp3',
    ttsSpeed: 1,
    ttsAuth: 'bearer',
    ttsTimeout: 25000,
    /* 合成平台：决定请求长什么样（字段名、鉴权、响应形态）。
       只收"返回音频二进制"的平台 —— 返回 JSON 包 base64 的（如 MiniMax、Gemini）需要额外的解码层，
       没有实测环境就不假装支持，见「合成平台」那一栏的说明。 */
    ttsPlatform: 'fish',   // fish | openai | custom
    ttsLangBoost: false,   // OpenAI：加 instruction 参数（要求它"喘、气声"）—— 成本相同但更贴

    /* 音色簿：保存过的音色 + 当时那套合成参数，可以随时挑回来。
       每条 {name, id, model, format, speed}。不含令牌，所以能跟着全局变量走。 */
    voiceBook: [],
    voiceSel1: '',         // 你拿着遥控器时选中的那一条（名字）
    voiceSel2: '',         // TA 拿着遥控器时选中的那一条

    /* 高级：请求头与字段名
       不同中转对"模型放哪个头、音色字段叫什么"的要求不一样，缺一项就整条打不通。
       默认值与标准 Fish 协议一致，装了不改也能用。 */
    ttsModelHdr: 'model',        // 模型放在哪个请求头名里
    ttsRefField: 'reference_id', // 音色放在 body 的哪个字段名里
    ttsNoModelHdr: false,        // 中转不吃 model 头时打开
    ttsExtraHdrs: '',            // 额外请求头（JSON 字符串）
    ttsLatency: 'low',           // low / balanced / normal
    uiTheme: 'pink',             // 主题：pink（奶白微震·默认）/ device（奶白微震·黑夜模式）/ sfx（拟声词）/ minimal（简约）
    uiThemeV: 0                  // 主题迁移标记：2 表示用户在 v2.2.1+ 亲手选过主题；旧存档无此标记时一律落回新默认「奶白微震」
  };
  var LAST_REACT = 0;
  var PEND_KIND = null, PEND_TIMER = 0;
  var LAST_FREQ_PUSH = -999;
  var LAST_POW_PUSH = -999;

  // 玩家动作序列：连续调几个参数时会攒在一起，一次性交给 AI 描述
  function pushAction(text) {
    if (!text) return;
    S.actions.push(text);
    if (S.actions.length > 3) S.actions.shift();
  }

  // 动作的主语随作用对象变：遥控器在谁手里谁来拨。只有 user 档是角色在按；char / self 都是玩家自己按
  function act(asPlayer, asNpc) {
    return S.target === 'user' ? asNpc : asPlayer;
  }

  /* 画布和 canvas 里用不了 CSS 变量，这里跟着主题存一份 rgb，
     由 paintTarget() 在切换时同步。数值必须和 :root / #shell.tgt-user 对得上。 */
  var THEME_RGB = {
    char: { hot: '192,108,194', hot2: '226,182,223', cyan: '214,189,150' },
    user: { hot: '224,86,111', hot2: '242,176,186', cyan: '214,189,150' },
    self: { hot: '192,108,194', hot2: '226,182,223', cyan: '214,189,150' }   // 遥控器在你手里，和 char 同色
  };
  var HOT_RGB = THEME_RGB.char.hot;
  var HOT_RGB_2 = THEME_RGB.char.hot2;
  var CYAN_RGB = THEME_RGB.char.cyan;

  /* 取当前扮演的角色名。
     注入里直接点名（而不是写"角色"）——"角色"这种词 AI 会自己找参照，
     在多 NPC 的卡上很容易指错人，写成具体名字就没有歧义。
     设置页填了「对方是谁」（S.holder）就用它：世界卡 / 沙盒卡的卡名是世界名、旁白、系统，不是一个人。 */
  function rawCharName() {
    var n = '';
    try {
      var f = th('getCurrentCharacterName');
      if (f) n = f() || '';
    } catch (e) { /* noop */ }
    if (!n) {
      try { n = (typeof SillyTavern !== 'undefined' && SillyTavern.name2) || ''; } catch (e) { /* noop */ }
    }
    return n || '角色';
  }
  function charName() {
    var h = (typeof S.holder === 'string') ? S.holder.trim() : '';
    return h || rawCharName();
  }
  /* 当前角色卡标识（用于按卡隔离"拔出不装"状态，不跨卡互相覆盖） */
  function cardKey() {
    return rawCharName();
  }
  function isCardOptOut() {
    var k = cardKey();
    return !!(S.wbOptCards && S.wbOptCards[k]);
  }
  function setCardOptOut(flag) {
    if (!S.wbOptCards || typeof S.wbOptCards !== 'object') S.wbOptCards = {};
    var k = cardKey();
    if (flag) S.wbOptCards[k] = true;
    else delete S.wbOptCards[k];
    S.wbOpt = !!flag;
  }
  /* 判断当前角色卡名是不是"剧情大卡 / 系统卡 / 多人卡"（往往不是某个具体人名）。
     若未填「对方是谁」，装置会把卡名当成佩戴人，需在启动时弹窗选人/填名。 */
  function looksLikeSystemCard(name) {
    var s = String(name || '').trim();
    if (!s || s === '角色') return false;
    return s.length >= 10 || /计划|模拟|世界|系统|精修|版本|多人|合集|剧场|学园|学院|校园|事务所|片场|往事|物语|纪事|定制|改造|攻略|沙盒|剧本|场景|群像|后宫|养成|江湖|七日|之路|simulator|world|rpg|\d+\.\d+/i.test(s);
  }
  function rawUserName() {
    var n = '';
    try { var f = th('getUserName'); if (f) n = String(f() || '').trim(); } catch (e) { /* noop */ }
    if (!n) {
      try { n = String((typeof SillyTavern !== 'undefined' && SillyTavern && SillyTavern.name1) || '').trim(); } catch (e) { /* noop */ }
    }
    if (!n) {
      try {
        var ctx = typeof SillyTavern !== 'undefined' && SillyTavern && typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : null;
        if (ctx && ctx.name1) n = String(ctx.name1).trim();
      } catch (e) { /* noop */ }
    }
    return n;
  }
  function rememberHolder(name) {
    var v = String(name || '').trim();
    if (!v) return;
    if (!S.holderHist || typeof S.holderHist !== 'object') S.holderHist = {};
    var k = cardKey();
    var arr = Array.isArray(S.holderHist[k]) ? S.holderHist[k].slice() : [];
    var idx = arr.indexOf(v);
    if (idx >= 0) arr.splice(idx, 1);
    arr.unshift(v);
    if (arr.length > 8) arr.length = 8;
    S.holderHist[k] = arr;
  }
  var CAND_SURNAMES = '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻水窦章云苏潘葛范彭郎鲁韦马苗凤花方俞任袁柳史唐费薛雷贺倪汤殷罗毕安常乐于时傅齐康伍余元卜顾孟平黄和穆萧尹姚邵汪祁毛禹狄米贝明戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季强贾路江童颜郭梅盛林钟徐邱骆高夏蔡田樊胡凌霍万柯卢莫房干解应宗丁宣邓郁单洪包左石崔吉龚程邢滑裴陆荣翁荀羊惠甄曲封芮储靳松井段富巫乌焦巴弓谷车侯全班仰秋仲伊宫宁仇暴甘厉武符刘景詹束龙叶司黎印宿白怀蒲从索赖卓蒙池乔能闻党翟谭贡劳姬申扶堵冉宰桑桂濮牛寿通边燕尚农温别庄晏柴阎慕连习艾鱼容向古易慎廖庾居步都耿满弘匡国文寇广东欧利蔚越隆师巩聂晁勾融冷辛阚简饶空曾沙养鞠丰巢关查荆红游竺权盖益桓';
  var CAND_STOP = {
    '第一':1,'第二':1,'第三':1,'第四':1,'第五':1,'第六':1,'第七':1,'第八':1,'第九':1,'第十':1,
    '自己':1,'我们':1,'你们':1,'他们':1,'她们':1,'大家':1,'别人':1,'对方':1,'玩家':1,'角色':1,
    '主角':1,'女主':1,'男主':1,'苦主':1,'黄毛':1,'闺蜜':1,'妻子':1,'女友':1,'丈夫':1,'男友':1,
    '系统':1,'旁白':1,'世界':1,'制作':1,'今天':1,'明天':1,'昨天':1,'上午':1,'下午':1,'晚上':1,
    '傍晚':1,'清晨':1,'深夜':1,'周末':1,'周一':1,'周二':1,'周三':1,'周四':1,'周五':1,'周六':1,'周日':1,
    '时候':1,'地方':1,'东西':1,'刚才':1,'现在':1,'突然':1,'已经':1,'还是':1,'应该':1,'可以':1,
    '不是':1,'没有':1,'一起':1,'一下':1,'一边':1,'一些':1,'一样':1,'一个':1,'不过':1,'而且':1,
    '然后':1,'最后':1,'开始':1,'之后':1,'之前':1,'里面':1,'外面':1,'旁边':1,'对面':1,'客厅':1,
    '厨房':1,'卧室':1,'主卧':1,'餐厅':1,'玄关':1,'沙发':1,'餐桌':1,'手机':1,'微信':1,'展厅':1,
    '商场':1,'公寓':1,'工作室':1,'休息室':1,'事务所':1,'男厕':1,'园区':1,'教堂':1,'计划':1,'阶段':1,
    '剧情':1,'主线':1,'支线':1,'状态':1,'档案':1,'日志':1,'装置':1,'遥控':1,'模式':1,'频率':1,
    '强度':1,'累计':1,'日常':1,'推进':1,'抵抗':1,'高潮':1,'包皮':1,'精液':1,'白浆':1,'温柔':1,
    '清冷':1,'端庄':1,'成熟':1,'老实':1,'深情':1,'猥琐':1,'粗壮':1,'呼吸':1,'声音':1,'心跳':1,
    '身体':1,'大腿':1,'小腿':1,'脚趾':1,'脚掌':1,'裸足':1,'臭脚':1,'底裤':1,'裙摆':1,'衬衫':1,
    '皮鞋':1,'尾戒':1,'空调':1,'番茄':1,'牛排':1,'咖啡':1,'图纸':1,'水压':1,'管道':1,'隐藏':1,
    '实时':1,'当前':1,'核心':1,'人物':1,'关系':1,'姓名':1,'名字':1,'老师':1,'师傅':1,'老板':1
  };
  var CAND_BAD_END = /[的了着过吗呢吧啊哦嘛么区楼室间厅门口边处上下里外前后中内感度率值力气味声光线面点段章节回次日天年月时分秒版卡书表单图照片件物品具器衣裙裤鞋袜脚手腿腰胸嘴眼脸头发心情意态状况景场局路街园院馆店车床椅桌柜灯窗墙地男女人者员生师姐哥妹弟叔姨爷奶总长]/;
  /* 从当前卡的历史选择、最近对话楼层和卡绑定世界书里自动提取候选角色名（最多 8 个），供启动弹窗一键点选 */
  function guessCharCandidates() {
    var skip = {};
    var rawC = rawCharName(); if (rawC) skip[rawC] = true;
    var rawU = rawUserName(); if (rawU) skip[rawU] = true;
    var scores = {};
    function okName(s) {
      var t = String(s || '').trim();
      if (!t || skip[t] || CAND_STOP[t]) return false;
      if (/[0-9#§【】\[\]<>《》()（）:：,，。!！?？\/\\|·*_\s]/.test(t)) return false;
      if (/^[\u4e00-\u9fa5]+$/.test(t)) {
        if (t.length < 2 || t.length > 4) return false;
        if (CAND_BAD_END.test(t.charAt(t.length - 1))) return false;
        if (/^(老|小|大|阿|第|一|二|三|四|五|六|七|八|九|十|每|某|这|那|该|本|原|新|旧)/.test(t)) return false;
        return true;
      }
      return /^[A-Za-z][A-Za-z '\-]{1,15}$/.test(t);
    }
    function bump(name, pts) {
      var t = String(name || '').trim();
      if (!okName(t)) return;
      scores[t] = (scores[t] || 0) + pts;
    }
    function scanText(txt, weight) {
      if (!txt) return;
      var s = String(txt)
        .replace(/<TOY>[\s\S]*?<\/TOY>/gi, '')
        .replace(/<danmu>[\s\S]*?<\/danmu>/gi, '');
      var m;
      // 1) 显式标签：女主：沈清岚 / [苏蔓·闺蜜 / 沈清岚（28岁）
      var r1 = /(?:女主|女主角|主要角色|出场人物|角色名|姓名|名字|妻子|女友|恋人|闺蜜|女配|目标|连带女性)[^\n：:【\[]{0,8}[：:【\[]\s*([\u4e00-\u9fa5]{2,4})/g;
      while ((m = r1.exec(s)) !== null) bump(m[1], 8 * weight);
      var r2 = /([\u4e00-\u9fa5]{2,3})\s*[（(]\s*\d{2}\s*岁/g;
      while ((m = r2.exec(s)) !== null) bump(m[1], 8 * weight);
      var r3 = /\[([\u4e00-\u9fa5]{2,3})\s*[·•｜|]/g;
      while ((m = r3.exec(s)) !== null) bump(m[1], 7 * weight);
      // 2) 高频中文姓名主语（常见姓氏 + 1-2 字，紧跟动作/助词）
      var r4 = /([\u4e00-\u9fa5]{2,3})(?=的|正|在|是|把|将|从|已|没|却|被|也|又|还|只|就|微|轻|缓|低|抬|转|站|坐|走|说|笑|问|看|听|咬|皱|伸|靠|停|喘|抓|按|贴|眼|脸|嘴|手|脚|腿|身|心|头|耳|双|小|（|\()/g;
      while ((m = r4.exec(s)) !== null) {
        if (CAND_SURNAMES.indexOf(m[1].charAt(0)) >= 0) bump(m[1], 1 * weight);
      }
    }
    // 1) 最近 12 条聊天记录（同时也从用户消息里兜底捕获玩家名，避免把玩家自己列进候选）
    try {
      var lastId = BRIDGE.lastMsgId();
      var getM = th('getChatMessages');
      if (getM && lastId >= 0) {
        var lo = Math.max(0, lastId - 11);
        var arr = getM(lo + '-' + lastId) || [];
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] && (arr[i].role === 'user' || arr[i].is_user) && arr[i].name) {
            skip[String(arr[i].name).trim()] = true;
          }
        }
        for (var j = 0; j < arr.length; j++) {
          if (arr[j] && arr[j].message) scanText(arr[j].message, 1);
        }
      }
    } catch (e) { /* noop */ }
    // 2) 当前角色卡的描述与开场白（第 0 轮也能识别固定多角色卡里的人物）
    try {
      var ctx = typeof SillyTavern !== 'undefined' && SillyTavern && typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : null;
      var ch = ctx && ctx.characters && ctx.characters[ctx.characterId];
      if (ch) {
        if (ch.description) scanText(String(ch.description).slice(0, 3000), 1.5);
        if (ch.first_mes) scanText(String(ch.first_mes).slice(0, 2000), 1);
      }
    } catch (e) { /* noop */ }
    // 3) 当前角色卡绑定的世界书（跳过 TOY·LINK 自身世界书）
    try {
      var cwb = th('getCharWorldbookNames');
      var gwb = th('getWorldbook');
      if (cwb && gwb) {
        var cur = cwb('current') || {};
        var bks = (cur.primary ? [cur.primary] : []).concat(Array.isArray(cur.additional) ? cur.additional : []);
        for (var b = 0; b < bks.length; b++) {
          var bn = String(bks[b] || '');
          if (!bn || bn === WB_NAME || /TOY[·\-]LINK/i.test(bn)) continue;
          var ents = gwb(bn);
          if (!Array.isArray(ents)) continue;
          for (var e = 0; e < ents.length && e < 60; e++) {
            var ks = (ents[e].strategy && ents[e].strategy.keys) || ents[e].key || [];
            for (var kk = 0; kk < ks.length; kk++) {
              var kw = String(ks[kk] || '').trim();
              if (okName(kw) && (/^[A-Za-z]/.test(kw) || CAND_SURNAMES.indexOf(kw.charAt(0)) >= 0)) bump(kw, 3);
            }
          }
        }
      }
    } catch (e) { /* noop */ }

    var out = [];
    function pushUniq(nm) {
      var t = String(nm || '').trim();
      if (!t || skip[t] || out.indexOf(t) >= 0) return;
      out.push(t);
    }
    if (S.holder) pushUniq(S.holder);
    var hist = (S.holderHist && S.holderHist[cardKey()]) || [];
    for (var h = 0; h < hist.length; h++) pushUniq(hist[h]);
    Object.keys(scores)
      .filter(function (k) { return !skip[k] && scores[k] >= 3; })
      .sort(function (a, b) { return scores[b] - scores[a]; })
      .forEach(function (k) { pushUniq(k); });
    return out.slice(0, 8);
  }
  /* 装置戴在谁身上 / 遥控器在谁手里。三档各不相同，凡是要写主语的地方走这两个，别直接用 charName()。
     forUi=true 给面板上的字用（玩家看，叫「你」）；默认给 AI 看的提示词用（叫「玩家」——
     提示词里的「你」是 AI 扮演的那一方，写「你」会被读成角色自己）。 */
  function wearerName(forUi) { return S.target === 'char' ? charName() : (forUi ? '你' : '玩家'); }
  function holderName(forUi) { return S.target === 'user' ? charName() : (forUi ? '你' : '玩家'); }

  // 频率换算：滑杆 1..100 → 0.6 .. 20 Hz（对数手感）
  function hzOf(v) { return round(0.6 * Math.pow(33.3, (v - 1) / 99), 1); }
  function hz() { return hzOf(S.freq); }
  function pow01() { return S.pow / 100; }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + '分' + pad2(s) + '秒';
  }

  /* =========================================================
   * 4. 触觉输出（手机马达 + 声波兜底）
   * ======================================================= */
  /* 这里一律写 navigator：源码是"单文件前端卡"用的，直接拿本窗口的。
     打包成脚本版时，工具-构建脚本版.js 会把这两处改写成 NAV（酒馆页面那一侧），
     绕开脚本 iframe 的权限策略 —— 所以两边都写 navigator 才是对的，
     在源码里手写 NAV 只会让前端卡模式下取不到对象（异常被 try 吞掉，表现为按键完全不震）。 */
  var HAP = {
    last: 0,
    /* 能不能震。iOS / Safari 全平台没有 Vibration API，那边靠声波与界面反馈兜底。 */
    ok: function () {
      try { return ('vibrate' in NAV); } catch (e) { return false; }
    },
    /* 跟随震动：装置运行时按实时频率驱动马达。
       默认关闭 —— 手机马达分辨不出频率，Web API 也只能一段一段地给，
       连续重发的结果是哒哒声而不是平滑震动，而且持续运转费电发热。 */
    fire: function (env, freq) {
      if (!S.hapticFollow || !this.ok() || env < 0.05) return;
      var period = 1000 / clamp(freq, 0.5, 25);
      var now = performance.now();
      if (now - this.last < period * 0.85) return;
      this.last = now;
      var on = clamp(Math.round(period * env * 0.92), 6, 380);
      try { NAV.vibrate(on); } catch (e) { /* noop */ }
      pulseRing();
    },
    burst: function () {
      if (!S.hapticFollow || !this.ok()) return;
      try {
        NAV.vibrate([0, 90, 40, 140, 50, 220, 60, 340]);
      } catch (e) { /* noop */ }
    },
    /* 操作反馈：按下去的"手感"。跟装置是否运行无关，所以走另一个开关。
       只在真按了按钮时调用，滑杆拖动不走这里，否则会一路震。 */
    tap: function (pattern) {
      if (!S.hapticTap || !this.ok()) return;
      try { NAV.vibrate(pattern || 24); } catch (e) { /* noop */ }
    },
    /* 立刻掐断当前震动：关开关、停止装置、页面切到后台时用 */
    kill: function () {
      try { if ('vibrate' in NAV) NAV.vibrate(0); } catch (e) { /* noop */ }
    }
  };

  var AUD = {
    ctx: null, osc: null, gain: null, lfo: null,
    start: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
      var AC = WIN.AudioContext || WIN.webkitAudioContext;
      if (!AC) return false;
      try {
        var ctx = new AC();
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var lfo = ctx.createOscillator();
        var lfoGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 80;
        lfo.type = 'sine';
        lfo.frequency.value = 8;
        lfoGain.gain.value = 14;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(); lfo.start();
        this.ctx = ctx; this.osc = osc; this.gain = gain; this.lfo = lfo;
        return true;
      } catch (e) { return false; }
    },
    update: function (env, freq) {
      if (!this.ctx || !S.audio) return;
      var t = this.ctx.currentTime;
      this.osc.frequency.setTargetAtTime(52 + clamp(freq, 0.5, 25) * 6.5, t, 0.08);
      this.lfo.frequency.setTargetAtTime(clamp(freq, 1, 18), t, 0.15);
      this.gain.gain.setTargetAtTime(S.on ? env * 0.11 * S.pow / 100 : 0, t, 0.05);
    },
    stop: function () {
      if (!this.ctx) return;
      try { this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); } catch (e) { /* noop */ }
    }
  };

  /* =========================================================
   * 4b. 语音与振动音（VOC）
   *
   * 一条音频总线管三件事：TTS 语音、振动音、上面那个正弦声波模拟（AUD 原样保留）。
   *
   * 三条链路：
   *   ① TTS 语音  —— 心声/台词的实音。走本机转发拿音频（浏览器直连中转会被跨域拦，实测确认）
   *   ② 振动音    —— 纯 Web Audio 实时合成，频率与强度直接由装置参数驱动，零网络零费用
   *
   * 振动音为什么不用 TTS：频率一变声音必须立刻跟着变，TTS 是固定片段，来不及。
   * 手机小扬声器放不出 100Hz 以下的低频，所以基频×3 取谐波、再垫一层真实低频，
   * 靠大脑的音高知觉补出"低沉嗡鸣"。参数依据见 工具-TTS试音台.html。
   * 吸吮式不是震（上游 S.dev='suck'）：那档声音更闷、更贴，所以低通压低、谐波减弱。
   * ======================================================= */
  var VOC = (function () {
    var ctx = null, bus = null, ana = null, anaBuf = null;
    var bzOn = false, bzLast = 0, bzNodes = null;
    var cache = {}, cacheDb = null, dbTried = false;
    var seq = 0, cur = null, curUrl = '', curSrc = null;

    function AC() { return WIN.AudioContext || WIN.webkitAudioContext; }
    function isSuck() { return String(S.dev || '').indexOf('suck') === 0; }

    function ensure() {
      if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* noop */ } } return true; }
      var C = AC();
      if (!C) return false;
      try {
        ctx = new C();
        bus = ctx.createGain();
        bus.gain.value = 0.9;
        ana = ctx.createAnalyser();
        ana.fftSize = 1024;
        ana.smoothingTimeConstant = 0.78;
        anaBuf = new Uint8Array(ana.fftSize);
        bus.connect(ana); ana.connect(ctx.destination);
        return true;
      } catch (e) { ctx = null; return false; }
    }

    /* ---- 振动音 ---- */
    function makeNoise() {
      var len = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var s = ctx.createBufferSource();
      s.buffer = buf; s.loop = true;
      return s;
    }
    function bzBuild() {
      if (bzNodes) return;
      var oscA = ctx.createOscillator(), oscB = ctx.createOscillator(), oscS = ctx.createOscillator();
      oscA.type = 'sawtooth'; oscB.type = 'sawtooth'; oscS.type = 'sine';
      var gD = ctx.createGain(), gS = ctx.createGain(), gT = ctx.createGain();
      var lp = ctx.createBiquadFilter(), nz = makeNoise(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      oscA.connect(gD); oscB.connect(gD); oscS.connect(gS);
      gD.connect(lp); gS.connect(lp);
      nz.connect(bp); bp.connect(ng); ng.connect(lp);
      lp.connect(gT); gT.connect(bus);
      gT.gain.value = 0.0001;
      oscA.start(); oscB.start(); oscS.start(); nz.start();
      bzNodes = { oscA: oscA, oscB: oscB, oscS: oscS, gD: gD, gS: gS, gT: gT, lp: lp, ng: ng, bp: bp };
    }
    function bzHz() {
      var v = clamp(S.freq, 1, 100) / 100;
      return 30 * Math.pow(220 / 30, v);
    }
    function bzApply() {
      if (!bzNodes || !ctx) return;
      var t = ctx.currentTime, f = bzHz(), u = clamp(S.pow, 0, 100) / 100, suck = isSuck();
      bzNodes.oscA.frequency.setTargetAtTime(f * 3, t, 0.04);
      bzNodes.oscB.frequency.setTargetAtTime(f * 3.02, t, 0.04);   // 2% 失谐，出"活电机"的拍频
      bzNodes.oscS.frequency.setTargetAtTime(f, t, 0.05);
      // 吸吮式：低通压低、噪声更湿，听感从"嗡"变成"含住又松开"
      bzNodes.lp.frequency.setTargetAtTime(suck ? 1500 : 4200, t, 0.08);
      bzNodes.ng.gain.setTargetAtTime(suck ? (0.08 + u * 0.34) : (0.04 + u * 0.26), t, 0.12);
      bzNodes.bp.frequency.setTargetAtTime((suck ? 420 : 1100) + u * (suck ? 900 : 1900), t, 0.12);
      bzNodes.bp.Q.setTargetAtTime(1.0 + u * 1.4, t, 0.12);
      bzNodes.gD.gain.setTargetAtTime(suck ? (0.22 + u * 0.20) : (0.44 + u * 0.30), t, 0.12);
      bzNodes.gS.gain.setTargetAtTime(suck ? (1.0 - u * 0.15) : (0.90 - u * 0.20), t, 0.12);
    }
    function bzStart() {
      if (bzOn || !ensure()) return;
      bzBuild(); bzApply();
      bzOn = true;
      bzNodes.gT.gain.setTargetAtTime(bzLevel(), ctx.currentTime, 0.08);   // 电机起转
    }
    function bzStop() {
      bzOn = false;
      if (bzNodes && ctx) bzNodes.gT.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.09);
    }
    function bzLevel() { return (0.03 + clamp(S.pow, 0, 100) / 100 * 0.27) * (S.voice ? 0.5 : 1); }

    /* 装置每次推动都调一次：频率、强度、开关在这里统一同步 */
    function tick(env) {
      if (!S.voice || S.voice === 'off') { if (bzOn) bzStop(); return; }
      if (!ensure()) return;
      if (bzMode() && S.on) {
        if (!bzOn) bzStart();
        if (Date.now() - bzLast > 120) {     // 参数不必每帧写，AudioParam 本身就是平滑的
          bzLast = Date.now();
          bzApply();
          if (bzNodes) bzNodes.gT.gain.setTargetAtTime(bzLevel(), ctx.currentTime, 0.1);
        }
      } else if (bzOn) {
        bzStop();
      }
    }

    function bzMode() { return S.voice === 'buzz' || S.voice === 'both'; }
    function voiceOn() { return S.voice === 'tts' || S.voice === 'both'; }

    /* ---- 音频缓存（同一句不重复花钱） ---- */
    function openDb() {
      if (dbTried) return Promise.resolve(cacheDb);
      dbTried = true;
      return new Promise(function (resolve) {
        if (typeof indexedDB === 'undefined') return resolve(null);
        var settled = false;
        function done(v) { if (!settled) { settled = true; resolve(v); } }
        var req;
        try { req = indexedDB.open('toylink_voice', 1); } catch (e) { return done(null); }
        req.onupgradeneeded = function () {
          var d = req.result;
          if (!d.objectStoreNames.contains('v')) d.createObjectStore('v', { keyPath: 'id' });
        };
        req.onsuccess = function () { cacheDb = req.result; done(req.result); };
        req.onerror = function () { done(null); };
        req.onblocked = function () { done(null); };
        setTimeout(function () { done(null); }, 3500);
      });
    }
    function hashStr(s) {
      var h = 5381;
      for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36);
    }
    function vkey(text, voice) {
      return hashStr([S.ttsPlatform, S.ttsModel, voice || S.ttsVoice, S.ttsFormat, S.ttsSpeed, S.target, text].join('|'));
    }
    function cached(k) {
      if (cache[k]) return Promise.resolve(cache[k]);
      return openDb().then(function (d) {
        if (!d) return null;
        return new Promise(function (resolve) {
          try {
            var r = d.transaction('v', 'readonly').objectStore('v').get(k);
            r.onsuccess = function () { if (r.result) cache[k] = r.result; resolve(r.result || null); };
            r.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        });
      });
    }
    function store(k, blob, meta) {
      var rec = { id: k, blob: blob, meta: meta, at: Date.now() };
      cache[k] = rec;
      // 新合成的进账就刷新"合成记录"那栏 —— 要等落库之后再读，否则读到旧的
      setTimeout(function () { paintAudioList(); }, 160);
      return openDb().then(function (d) {
        if (!d) return;
        try { d.transaction('v', 'readwrite').objectStore('v').put(rec); } catch (e) { /* noop */ }
      });
    }

    /* ---- 运行日志 ----
       面板里看不到 console，排错全靠这一栏。记的是"这一句有没有真的发出去、
       打到哪、几毫秒、多大、缓存中没中"，以及失败的分岔在哪一层。 */
    var LOG = [];
    var LOG_MAX = 60;
    function vlog(msg, cls) {
      var d = new Date();
      var t = pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
      LOG.push({ t: t, m: String(msg), c: cls || '' });
      if (LOG.length > LOG_MAX) LOG.shift();
      if (S.voiceLog) { try { console.log('[TOY·LINK 语音] ' + msg); } catch (e) { /* noop */ } }
      renderLog();
    }
    function renderLog() {
      var box = $('#vs-log');
      var tag = $('#vs-log-tag');
      if (tag) tag.textContent = LOG.length ? (LOG.length + ' 条') : '';
      if (!box) return;
      if (!LOG.length) { box.innerHTML = '<div class="lgdim">（还没有记录）</div>'; return; }
      var atBottom = (box.scrollTop + box.clientHeight >= box.scrollHeight - 20);
      box.innerHTML = LOG.map(function (x) {
        return '<div class="lg' + (x.c ? ' ' + x.c : '') + '"><i>' + x.t + '</i>' + esc4(x.m) + '</div>';
      }).join('');
      if (atBottom) box.scrollTop = box.scrollHeight;
    }
    function ts() {
      var d = new Date();      return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }
    function fmtKB(n) { return n < 1024 ? (n + ' B') : ((n / 1024).toFixed(1) + ' KB'); }
    /* UTF-8 字节数 —— 中转按字节计费的场合，这个数就是钱 */
    function nBytes(s) {
      try { return new TextEncoder().encode(String(s)).length; } catch (e) { return String(s).length * 3; }
    }

    /* ---- 合成：两种传输方式
     *
     * 经作者中转：面板带自己的官方 Key，由中转转发到官方端点（它不持有任何 Key）。
     * direct 直连中转（默认）：URL + 令牌都填在面板里，令牌跟着聊天变量走。
     *   —— 少了本机脚本这一步，但令牌会随变量进聊天文件，也会明文落在页面上。
     *   中转自己开了跨域（Access-Control-Allow-Origin）时，直连才跑得通。
     *
     * 两条路的请求体完全一样，差别只在打到哪、谁来带鉴权头。 ---- */
    function buildHeaders(c) {
      var h = { 'Content-Type': 'application/json' };
      /* 经作者的中转服务器转发的是"一份正常的官方请求"，
         所以走官方的鉴权头与请求体，不带 x-toylink-* 那套旧的本机脚本协议头
         （服务器根本不认那些头，带上等于多送一份没人看的元数据）。 */
      if (c.authstyle === 'x-api-key' && c.key) h['x-api-key'] = c.key;
      else if (c.authstyle === 'raw' && c.key) h['Authorization'] = c.key;
      else if (c.authstyle !== 'none' && c.key) h['Authorization'] = 'Bearer ' + c.key;
      if (c.model && !c.noModelHdr) h[c.modelHdr] = c.model;
      // 额外请求头直接合并（作者中转那边会转发白名单内的头）
      if (c.extraRaw) {
        try {
          var ex = JSON.parse(c.extraRaw) || {};
          Object.keys(ex).forEach(function (k) { h[k] = String(ex[k]); });
        } catch (e) { /* 非法 JSON 由界面提示，这里忽略 */ }
      }
      return h;
    }

    function cfgNow() {
      var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
      var direct = !forwarding();
      /* endpoint 是"这一发到底打到哪个地址"，一次算清楚，后面 buildHeaders、
         日志、报错文案全用它，免得各处各判一次判出不一致。
           浏览器直打 → 用户填的地址（官方或第三方中转）
           经作者中转 → 作者的中转服务器（由官方地址固定映射出来） */
      var af = (!direct && usingAF()) ? afURL(S.ttsTarget) : '';
      return {
        transport: S.ttsTransport || 'direct',
        target: S.ttsTarget || '',
        /* via 标出这一发实际走哪条通道，用于日志与请求头构造：
           'direct'＝浏览器直打 ｜ 'af'＝经作者中转 */
        via: direct ? 'direct' : 'af',
        /* afUrl 留一份原始映射：映射不出来说明这条路走不通，要单独报错 */
        afUrl: af,
        afHealth: afHealth(),
        endpoint: direct ? (S.ttsTarget || '') : af,
        key: S.ttsKey || '',
        authstyle: S.ttsAuth || 'bearer',
        model: S.ttsModel || '',
        modelHdr: S.ttsModelHdr || 'model',
        /* 音色字段名与音色字段是否发 model，都随平台走：
           Fish 用 reference_id + model 头；OpenAI 用 voice 字段、不要 model 头。 */
        voiceField: (S.ttsPlatform === 'custom') ? (S.ttsRefField || 'reference_id') : p.voiceField,
        /* 平台级别"不发 model 头"：OpenAI 协议里模型在 body 里；MiniMax 也是 ——
           官方只要 Authorization + Content-Type，多一个 model 头只会给网关添判断余地。
           作者中转那条路也一样不带（它转发的是同一份官方请求）。 */
        noModelHdr: (S.ttsPlatform === 'openai' || S.ttsPlatform === 'minimax') ? true : !!S.ttsNoModelHdr,
        extraRaw: S.ttsExtraHdrs || '',
        latency: S.ttsLatency || 'low',
        format: S.ttsFormat || 'mp3',
        speed: S.ttsSpeed || 1,
        langBoost: !!S.ttsLangBoost,
        plat: S.ttsPlatform || 'fish'
      };
    }
    function buildReqBody(c, text, vv) {
      var p = PLATFORMS[c.plat] || PLATFORMS.fish;
      return p.req(c, text, vv);
    }

    /* ---------- MiniMax 的 hex 音频解包 ----------
       MiniMax T2A 返回 JSON：{ data: { audio: "<hex>", status: 2 },
                                base_resp: { status_code: 0, status_msg: "success" } }
       音频是十六进制字符串，得转回字节数组才喂得进播放器。
       三个容易踩的点：
         ① base_resp.status_code 才是成败判据 —— HTTP 200 也可能失败；
         ② data 可能是 null（官方文档明说要判空）；
         ③ 音频很长时 hex 串能到几十万字符，必须用 typed array 逐字节填，
            别用 push/concat（那样会慢到卡住界面）。 */
    function hexToBytes(hex) {
      var s = String(hex || '').replace(/[\s\r\n]+/g, '');
      if (s.length < 2) return null;
      if (s.length % 2 !== 0) s = s.slice(0, -1);        // 奇数个字符：丢掉最后一个
      var n = s.length >> 1;
      var out = new Uint8Array(n);
      for (var i = 0; i < n; i++) {
        var b = parseInt(s.substr(i * 2, 2), 16);
        if (isNaN(b)) { vlog('hex 音频里有非十六进制字符（第 ' + (i * 2) + ' 个字符），已中断', 'err'); return null; }
        out[i] = b;
      }
      return out;
    }

    function parseMinimaxJSON(tx, ms) {
      var j;
      try { j = JSON.parse(String(tx || '')); }
      catch (e) {
        vlog('MiniMax 回的 JSON 解析不了：' + esc4(String(tx || '').slice(0, 160)), 'err');
        throw new Error('MiniMax 回的 JSON 解析不了');
      }
      var br = j.base_resp || {};
      if (br.status_code !== 0) {
        var how = br.status_code === 1004 ? ' ← 鉴权失败，检查 API key'
          : br.status_code === 1002 ? ' ← 触发限流（并发/配额）'
            : br.status_code === 1039 ? ' ← TPM 限流：一分钟内字符数超了'
              : br.status_code === 1001 ? ' ← 上游超时'
                : br.status_code === 1042 ? ' ← 无效字符超过 10%，被拒'
                  : br.status_code === 2013 ? ' ← 入参不合法（模型名/音色 ID 对不上？）' : '';
        vlog('MiniMax 返回失败 ' + br.status_code + '：' + esc4(String(br.status_msg || '')) + how, 'err');
        throw new Error('MiniMax ' + br.status_code + '：' + String(br.status_msg || ''));
      }
      var d = j.data;
      if (!d) { vlog('MiniMax 回了 status_code=0 但没有 data（官方文档说这种情况要判空）', 'err'); throw new Error('MiniMax 没有返回音频数据'); }
      var bytes = hexToBytes(d.audio);
      if (!bytes || !bytes.length) { vlog('MiniMax 的 data.audio 是空的或不是合法 hex', 'err'); throw new Error('MiniMax 没有返回可用音频'); }
      var ei = j.extra_info || {};
      vlog('MiniMax 解包完成 ' + Math.round(bytes.length / 1024 * 10) / 10 + ' KB · ' + (ms || '?') + 'ms'
        + (ei.audio_length ? ' · 音频 ' + (Math.round(ei.audio_length / 100) / 10) + ' 秒' : '')
        + (ei.usage_characters ? ' · 计费 ' + ei.usage_characters + ' 字符' : ''), 'ok');
      return bytes.buffer;
    }

    /* ---------- 送去合成前，标记怎么处理 ----------
       按平台与模型分流，避免有效情绪标签被误删、也避免不支持的平台把标记当正文念出噪音：
         · Fish Audio S2 / S2.1（主推）：原生支持 [方括号] 情绪/呼吸控制，完整保留，多行保留换行；
         · Fish Audio s1（旧代）：官方用 (圆括号) 情绪标记，自动把 [...] 转为 (...)；
         · MiniMax speech-2.8：仅支持官方白名单里的全角括号插词（（breath）等），其余删掉；
         · MiniMax 旧版 / OpenAI / 其他平台：不认方括号标记，一律剥离。 */
    var MM_FX = {
      '气声': 'breath', '喘息': 'pant', '抽气': 'gasps', '吸气': 'inhale', '呼气': 'exhale',
      '笑': 'laughs', '轻笑': 'chuckle', '咳嗽': 'coughs', '清嗓': 'clear-throat',
      '闷哼': 'groans', '抽鼻子': 'sniffs', '叹气': 'sighs', '鼻音': 'snorts',
      '打嗝': 'burps', '咂嘴': 'lip-smacking', '哼': 'humming', '嘶声': 'hissing',
      '沉吟': 'emm', '喷嚏': 'sneezes'
    };
    /* 官方支持的英文标记原样可用，一并放进白名单 */
    ['laughs', 'chuckle', 'coughs', 'clear-throat', 'groans', 'breath', 'pant',
      'inhale', 'exhale', 'gasps', 'sniffs', 'sighs', 'snorts', 'burps',
      'lip-smacking', 'humming', 'hissing', 'emm', 'sneezes'].forEach(function (k) {
      MM_FX[k] = k;
    });

    function stripMarks(s) { return String(s == null ? '' : s).replace(/\[[^\]]*\]\s*/g, ''); }

    function fishMarks(s) {
      var mdl = String(S.ttsModel || '').trim().toLowerCase();
      var raw = String(s == null ? '' : s).replace(/[ \t\u3000]{2,}/g, ' ').trim();
      if (mdl === 's1') {
        return raw.replace(/\[([^\]]+)\]/g, '($1)');
      }
      return raw;
    }

    function miniMarks(s) {
      var mdl = String(S.ttsModel || '');
      if (mdl.indexOf('2.8') < 0) return stripMarks(s);   // 老模型不认插词，全删
      var out = String(s == null ? '' : s).replace(/\[([^\]]+)\]/g, function (_, inner) {
        var key = String(inner).trim();
        var hit = MM_FX[key] || MM_FX[key.toLowerCase()];
        return hit ? '（' + hit + '）' : ' ';
      });
      /* 标记原来占着位置，替换掉之后会留下空档 —— 行首最明显。
         还有一处：台词库里标记与正文之间本来有一个空格（"[breath] 不行……"），
         换成全角插词后那个空格吊在「）」后面，念出来是多一次停顿。 */
      return out
        .replace(/）[ \t\u3000]+/g, '）')
        .replace(/^[ \t\u3000]+/, '').replace(/[ \t\u3000]{2,}/g, ' ').trim();
    }

    /* 一份台词送去合成前的清洗：Fish 保留（s1 转圆括号）、MiniMax 2.8 转全角插词、其余剥离 */
    function speakText(plat, text) {
      var isFish = (plat === 'fish');
      var one = isFish ? fishMarks : ((plat === 'minimax') ? miniMarks : stripMarks);
      var sep = isFish ? '\n' : '，';
      var s = String(text || '').split(/[\r\n]+/).map(function (l) { return one(l).trim(); })
        .filter(Boolean).join(sep);
      if (!s) s = one(text).trim();
      return s;
    }

    function synth(text, voice) {
      var c = cfgNow();
      if (!c.target) { vlog('没填合成地址', 'err'); return Promise.reject(new Error('没填合成地址')); }
      if (!c.endpoint) { vlog('缺合成地址', 'err'); return Promise.reject(new Error('先填「合成地址」')); }
      /* 经作者中转时，实际地址不是"用户填的"而是从官方地址映射出来的 ——
         映射不出来说明这条路走不通，要说清是地址不认。 */
      if (c.via === 'af' && !c.afUrl) {
        vlog('作者中转不认这个官方地址：' + c.target, 'err');
        return Promise.reject(new Error('作者中转只转发 Fish 与 MiniMax 国际站的官方端点，当前地址不在其中'));
      }
      if (c.authstyle !== 'none' && !c.key) {
        vlog(c.via === 'af' ? '经作者中转需要填官方 API Key' : '这一档要填令牌', 'err');
        return Promise.reject(new Error(c.via === 'af'
          ? '经作者中转要用你自己的官方 API Key，先填「官方 API Key」'
          : '先填令牌（或把鉴权改成「不带」）'));
      }
      var url = c.endpoint;
      var vv = voice || S.ttsVoice;
      /* 送去合成前按平台适配情绪标记（Fish S2 保留 [...]、s1 转 (...)、MiniMax 2.8 转全角插词、其余剥离）。 */
      var speak = speakText(c.plat, text);
      var k = vkey(text, vv);
      var t0 = Date.now();
      vlog('请求 ' + String(text).slice(0, 34) + ' · ' + nBytes(speak) + ' 字节 · '
        + (c.via === 'af' ? '经作者中转' : '直连')
        + (vv ? ' · 音色 ' + vv : ' · 默认音色'), 'hi');
      return cached(k).then(function (hit) {
        if (hit && hit.blob) {
          vlog('缓存命中 ' + k + '（' + fmtKB(hit.blob.size) + '），未联网', 'ok');
          return { cached: true, id: k, blob: hit.blob };
        }
        vlog('缓存未命中，开始联网合成…', 'step');
        // 请求体按平台生成：Fish 用 reference_id + 一堆调参，OpenAI 用 input + voice，两者字段名都不一样
        var body = buildReqBody(c, speak, vv);

        var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var timer = ctl ? setTimeout(function () { ctl.abort(); }, S.ttsTimeout) : null;
        var h = buildHeaders(c);

        /* 把"实际发出去的东西"记进日志。
           排错时缺的往往就是这个：光看"请求失败"没用，得看到打到哪个 URL、
           带了哪些头、有没有带鉴权。令牌只记"有没有带"，不记值。 */
        var authHdr = h['Authorization'] ? 'Authorization（' + (h['Authorization'].indexOf('Bearer ') === 0 ? 'Bearer' : '裸值') + '）'
          : (h['x-api-key'] ? 'x-api-key' : '无');
        var hdrNames = Object.keys(h).filter(function (k) {
          return k !== 'Authorization' && k !== 'x-api-key';
        }).join(', ');
        vlog('  → ' + (c.via === 'af' ? 'AF' : c.transport.toUpperCase()) + ' ' + url, 'step');
        vlog('  → 鉴权头：' + authHdr + ' ｜ 其余头：' + (hdrNames || '无'), 'step');
        vlog('  → 请求体字段：' + Object.keys(body).join(', ') + '（' + nBytes(JSON.stringify(body)) + ' 字节）', 'step');
        var lines = String(text || '').split(/[\r\n]+/).filter(function (x) { return x.trim(); });
        if (lines.length > 1) {
          vlog('  → 多行台词 ' + lines.length + ' 行（'
            + (c.plat === 'fish' ? '保留情绪标记' : (c.plat === 'minimax' ? '按 MiniMax 规则转换标记' : '已剥离标记')) + '）', 'step');
        }

        return fetch(url, {
          method: 'POST', headers: h, body: JSON.stringify(body),
          signal: ctl ? ctl.signal : undefined,
          /* 不带酒馆的 Cookie，也不带网页地址：中转与官方都不需要这两样，
             送过去只是白送一份身份线索。作者中转那边同样不需要凭据型请求。 */
          credentials: 'omit', referrerPolicy: 'no-referrer'
        }).then(function (r) {
          if (timer) clearTimeout(timer);
          var ms = Date.now() - t0;
          /* 报错时把"这一发是谁回的"说准：直连是官方或第三方中转直接回的，
             经作者中转是中转回的（真正的上游错误它也会透传下来）。 */
          var who = (c.via === 'af') ? '作者中转' : '上游';
          if (!r.ok) {
            return r.text().then(function (tx) {
              var detail = String(tx || '').slice(0, 200);
              /* 402 是"官方那边的 API 余额/额度不够"。
                 Fish 特别注明：API credit 与平台 credit 是分开的两套 ——
                 网页版有额度，不代表 API 端口能用，这一点最容易误解。
                 而 s2.1-pro-free 是官方标称 $0 的同一个模型，所以先劝他换过去试。 */
              var isCredit = (r.status === 402) || /credit|balance|quota|insufficient/i.test(detail);
              var freeNow = String(S.ttsModel || '').indexOf('-free') >= 0;
              var how = (r.status === 401 || r.status === 403) ? ' ← 鉴权失败，检查令牌与鉴权方式'
                : r.status === 404 ? ' ← 路径不对，检查合成地址'
                  : r.status === 413 ? ' ← 请求体太大'
                    : r.status === 429 ? ' ← 触发限流（并发/配额），等几秒再试，不要连着重发'
                      : isCredit ? ' ← 官方说 API credit 不足'
                        : '';
              vlog(who + ' 回 ' + r.status + '（' + ms + 'ms）' + how + (detail ? ' · ' + detail : ''), 'err');
              if (isCredit) {
                vlog('  官方说明：API credit 与平台 credit 是分开的两套，'
                  + '网页版有额度不等于 API 端口能用；充值/查余额：'
                  + 'https://fish.audio/app/developers', 'err');
                if (c.plat === 'fish' && !freeNow) {
                  vlog('  现在用的是付费型号 ' + (S.ttsModel || '(空)') + '，'
                    + '把它改成 s2.1-pro-free 就是同一个模型的免费档，先拿它试通路。', 'hi');
                  toast('Fish 的 API 余额不足。模型先换成 s2.1-pro-free（同一个模型的免费档）再试', 7000);
                } else if (c.plat === 'fish' && freeNow) {
                  toast('官方回了余额不足 —— 免费档也被限了，得去官网看 API credit', 7000);
                }
              }
              throw new Error(who + '返回 ' + r.status + '：' + detail);
            }, function () {
              vlog(who + ' 回 ' + r.status + '（' + ms + 'ms）', 'err');
              throw new Error(who + '返回 ' + r.status);
            });
          }
          var ct = r.headers.get('content-type') || '';
          if (ct.indexOf('json') >= 0) {
            /* 有的平台就是回 JSON —— MiniMax 把音频塞在 data.audio 里、还是 hex 字符串。
               这类走各自的解析函数；其余情况照旧按"不是音频"报错。 */
            if (c.plat === 'minimax' || PLATFORMS[c.plat] && PLATFORMS[c.plat].resp === 'minimax') {
              return r.text().then(function (tx) { return parseMinimaxJSON(tx, ms); });
            }
            return r.text().then(function (tx) {
              vlog('上游回的是 JSON 不是音频：' + String(tx || '').slice(0, 160), 'err');
              throw new Error('上游不是音频：' + String(tx || '').slice(0, 200));
            });
          }
          return r.arrayBuffer().then(function (buf) {
            if (timer) clearTimeout(timer);
            /* 少数中转不带 content-type，直接把 JSON 当纯文本发回来。
               这里认一下：开头是 { 就先按 JSON 试，失败再当音频。 */
            if (c.plat === 'minimax' && buf && buf.byteLength > 2) {
              var head = new Uint8Array(buf, 0, 1);
              if (head[0] === 0x7B) {   // '{'
                try {
                  var txt = new TextDecoder('utf-8').decode(buf);
                  return parseMinimaxJSON(txt, ms);
                } catch (e) { /* 认错了，继续当音频处理 */ }
              }
            }
            var total = Date.now() - t0;
            var kb = buf ? Math.round(buf.byteLength / 1024 * 10) / 10 : 0;
            vlog('收到音频 ' + kb + ' KB · ' + total + 'ms · ' + (ct || '无类型'), 'ok');
            return buf;
          });
        }).then(function (buf) {
          if (!buf || !buf.byteLength) { vlog('拿到空音频', 'err'); throw new Error('拿到空音频'); }
          var blob = new Blob([buf], { type: guessMime(S.ttsFormat) });
          return store(k, blob, { text: text, model: S.ttsModel, voice: vv, format: S.ttsFormat }).then(function () {
            return { cached: false, id: k, blob: blob };
          });
        }, function (e) {
          if (timer) clearTimeout(timer);
          var msg = (e && e.name === 'AbortError') ? '请求超时（' + S.ttsTimeout + 'ms）'
            : String((e && e.message) || e);
          if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
            vlog(c.via === 'af'
              ? '连不上作者中转：检查网络，或换成「浏览器直打」再试。'
              : (isOfficial()
                ? '直连被拦：官方端点不给跨域头（CORS），浏览器一定拦下。'
                  + '把走法切到「作者的中转服务器」就能跑通。'
                : '直连被拦：这个地址没开跨域（CORS），或地址写错了。'), 'err');
          } else if (e && e.name !== 'AbortError') {
            vlog('请求失败：' + msg, 'err');
          }
          throw e;
        });
      });
    }

    /* ---- 播放 ---- */
    function play(blob, opts) {
      if (!blob) return;
      if (!ensure()) { toast('这个环境没有 Web Audio，放不了声音'); return; }
      try {
        if (cur) { try { cur.pause(); } catch (e) { /* noop */ } }
        // 上一条的音源节点断开：每播一句都新建一个接到总线上，不断开会越积越多
        if (curSrc) { try { curSrc.disconnect(); } catch (e) { /* noop */ } curSrc = null; }
        if (curUrl) { try { URL.revokeObjectURL(curUrl); } catch (e) { /* noop */ } }
        curUrl = URL.createObjectURL(blob);
        var el = new Audio(curUrl);
        cur = el;
        el.volume = clamp((opts && opts.vol != null ? opts.vol : S.voiceVol / 100), 0, 1);
        try {
          var src = ctx.createMediaElementSource(el);
          src.connect(bus);
          curSrc = src;
        } catch (e) { /* 某些环境接不了总线就退回原生播放 */ }
        var p = el.play();
        if (p && p.catch) p.catch(function () { /* 自动播放被挡，用户手动点 */ });
      } catch (e) { /* noop */ }
    }

    /* 说一句：先查缓存，没有就合成，然后播。voice 可指定音色 */
    function say(text, opts) {
      text = String(text || '').trim();
      if (!text || !voiceOn()) return Promise.resolve(null);
      var voice = (opts && opts.voice) || S.ttsVoice;
      var my = ++seq;
      if (my > 1) vlog('新的播放打断上一条（第 ' + my + ' 次）', 'warn');
      return synth(text, voice).then(function (r) {
        if (my !== seq) return null;      // 期间又来了新的一句，这条丢掉
        play(r.blob, opts);
        return r;
      }).catch(function (e) {
        var msg = (e && e.message) || String(e);
        if (my === seq) {
          // synth 里已经把细节记进日志了，这里只补一句"这一条最终没播出来"
          vlog('这一条没播出来：' + msg, 'err');
          toast('语音没出来：' + msg, 3200);
        }
        return null;
      });
    }
    /* 预热：把固定音集先合成好，之后就不占实时通道 */
    function warm(list) {
      if (!voiceOn() || !list || !list.length) return Promise.resolve(0);
      var n = 0, i = 0;
      vlog('开始预热 ' + list.length + ' 条（串行，间隔 260ms）', 'hi');
      return new Promise(function (resolve) {
        (function step() {
          if (i >= list.length) {
            vlog('预热结束：成功 ' + n + ' / ' + list.length + ' 条', n ? 'ok' : 'warn');
            return resolve(n);
          }
          synth(list[i++]).then(function () { n++; }, function () { /* noop */ }).then(function () {
            setTimeout(step, 260);        // 串行，避开中转的并发上限
          });
        })();
      });
    }
    function clearCache() {
      cache = {};
      return openDb().then(function (d) {
        if (!d) return;
        try { d.transaction('v', 'readwrite').objectStore('v').clear(); } catch (e) { /* noop */ }
      });
    }
    /* 缓存里所有的音频（合成记录就是它）。
       按时间倒序，新的在前 —— 试听时最关心的就是刚合成的那几条。 */
    function listAll() {
      return openDb().then(function (d) {
        if (!d) return [];
        return new Promise(function (resolve) {
          try {
            var r = d.transaction('v', 'readonly').objectStore('v').getAll();
            r.onsuccess = function () {
              var list = r.result || [];
              list.sort(function (a, b) { return b.at - a.at; });
              resolve(list);
            };
            r.onerror = function () { resolve([]); };
          } catch (e) { resolve([]); }
        });
      });
    }
    function getRec(id) {
      return openDb().then(function (d) {
        if (!d) return null;
        return new Promise(function (resolve) {
          try {
            var r = d.transaction('v', 'readonly').objectStore('v').get(id);
            r.onsuccess = function () { resolve(r.result || null); };
            r.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        });
      });
    }
    function cacheCount() {
      return openDb().then(function (d) {
        if (!d) return Object.keys(cache).length;
        return new Promise(function (resolve) {
          try {
            var r = d.transaction('v', 'readonly').objectStore('v').count();
            r.onsuccess = function () { resolve(r.result || 0); };
            r.onerror = function () { resolve(Object.keys(cache).length); };
          } catch (e) { resolve(Object.keys(cache).length); }
        });
      });
    }
    function level() {
      if (!ana) return 0;
      try {
        ana.getByteTimeDomainData(anaBuf);
        var sum = 0;
        for (var i = 0; i < anaBuf.length; i += 4) {
          var v = (anaBuf[i] - 128) / 128;
          sum += v * v;
        }
        return Math.sqrt(sum / (anaBuf.length / 4));
      } catch (e) { return 0; }
    }
    function resume() { if (ensure()) { try { ctx.resume(); } catch (e) { /* noop */ } } }

    return {
      ensure: ensure, resume: resume, tick: tick, say: say, play: play, warm: warm,
      clearCache: clearCache, cacheCount: cacheCount, level: level,
      listAll: listAll, getRec: getRec,
      bzOn: function () { return bzOn; },
      voiceOn: voiceOn, buzzMode: bzMode,
      stopAll: function () { bzStop(); if (cur) { try { cur.pause(); } catch (e) { /* noop */ } } },
      // 实例卸载时关掉音频上下文：它是用酒馆页面的构造器建的，iframe 重载后不会自己消失
      close: function () {
        try { bzStop(); } catch (e) { /* noop */ }
        if (cur) { try { cur.pause(); } catch (e) { /* noop */ } }
        if (ctx) { try { ctx.close(); } catch (e) { /* noop */ } ctx = null; }
      },
      // 日志：面板内部记一份，外面的连通性检查等也往里写
      addLog: vlog,
      repaintLog: renderLog,
      clearLog: function () { LOG.length = 0; renderLog(); },
      logText: function () { return LOG.map(function (x) { return '[' + x.t + '] ' + x.m; }).join('\n'); },
      logCount: function () { return LOG.length; },
    };
  })();

  /* 面板里的运行日志挂一份到 window：手机上没有控制台，排语音问题时
     在酒馆的控制台里敲 __TOYLINK__.logText() 就能把现场整份捞出来。 */
  try {
    hostWin().__toylink_log = {
      logText: function () { return VOC.logText(); },
      logCount: function () { return VOC.logCount(); }
    };
  } catch (e) { /* noop */ }

  function guessMime(f) {
    if (f === 'wav') return 'audio/wav';
    if (f === 'opus') return 'audio/ogg';
    return 'audio/mpeg';
  }

  /* =========================================================
   * ZIP 打包（stored 模式，不压缩）
   *
   * 面板是单文件、零依赖，所以自己写一个最小 ZIP。
   * 音频本身已经是压缩格式（mp3/opus），再压一遍收益接近零、还费 CPU，
   * 所以用 stored —— 实现简单，任何解压软件都认。
   * ======================================================= */
  var CRC_TBL = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) c = CRC_TBL[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function u16(a, o, v) { a[o] = v & 255; a[o + 1] = (v >>> 8) & 255; }
  function u32(a, o, v) { a[o] = v & 255; a[o + 1] = (v >>> 8) & 255; a[o + 2] = (v >>> 16) & 255; a[o + 3] = (v >>> 24) & 255; }

  function zipBuild(entries) {
    var enc = new TextEncoder();
    var parts = [], central = [], offset = 0;
    function cat(u8) { parts.push(u8); offset += u8.length; }

    entries.forEach(function (e) {
      var nameB = enc.encode(e.name);
      var data = e.data;
      var crc = crc32(data);
      var lh = new Uint8Array(30 + nameB.length);
      u32(lh, 0, 0x04034b50);          // 局部文件头签名
      u16(lh, 4, 20);                  // 需要的版本
      u16(lh, 6, 0x0800);              // 文件名走 UTF-8
      u16(lh, 8, 0);                   // 压缩方式 0 = stored
      u16(lh, 10, 0);                  // 修改时间
      u16(lh, 12, 0);                  // 修改日期
      u32(lh, 14, crc);
      u32(lh, 18, data.length);        // 压缩后大小
      u32(lh, 22, data.length);        // 原始大小
      u16(lh, 26, nameB.length);
      u16(lh, 28, 0);
      lh.set(nameB, 30);
      cat(lh); cat(data);

      var cd = new Uint8Array(46 + nameB.length);
      u32(cd, 0, 0x02014b50);          // 中央目录签名
      u16(cd, 4, 20);
      u16(cd, 6, 20);
      u16(cd, 8, 0x0800);
      u16(cd, 10, 0);
      u32(cd, 16, crc);
      u32(cd, 20, data.length);
      u32(cd, 24, data.length);
      u16(cd, 28, nameB.length);
      u32(cd, 42, 0);
      cd.set(nameB, 46);
      central.push(cd);
    });

    var cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    var eocd = new Uint8Array(22);
    u32(eocd, 0, 0x06054b50);          // 目录结束记录
    u16(eocd, 8, entries.length);
    u16(eocd, 10, entries.length);
    u32(eocd, 12, cdSize);
    u32(eocd, 16, offset);
    central.forEach(function (c) { parts.push(c); });
    parts.push(eocd);

    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 24) || 'audio';
  }

  /* =========================================================
   * 4b. 阶段值的两个闸门：贴上 / 拿起 / 已满
   *
   * 「贴上 / 拿起」是一道总闸，描述的是"装置还在不在身上"：
   *   贴上 → 装置在，刺激在走，阶段值照常累积
   *   拿起 → 装置被拿走，刺激停下，阶段值停在当前值不动
   *   按钮上写当前状态，点一下就切换。
   *   注意它只拦累积，不拦玩家主动按的「冲击」「临界」「冲刺」——
   *   "拿起"是"不再自己往上涨"，不是"把面板锁死"。
   *
   * 阶段值满了（hi）不再像以前那样自动轮回重头：满值本身是一道锁，
   *   锁住累积，同时解锁「冲刺」。要离开满值只有两条路，都得玩家按：
   *     · 临界 → 回到临界区间或从头开始（按「到达临界后归零」那一档）
   *     · 冲刺 → 装置直冲顶点，完事后阶段值重来，而且之后要花更久才爬得回来
   * ======================================================= */
  function pushAro(d) {
    if (!S.hold || d <= 0) return;              // 装置被拿起了：不涨
    if (S.hi || S.aro >= 100) { S.aro = 100; return; }
    S.aro = clamp(S.aro + d, 0, 100);
  }

  /* 冲刺完成：计入临界次数，切回冲刺前的常规模式（避免继续留在 gain=30 的冲刺档无限循环），阶段值重来并放慢 */
  function applyDashSlow() {
    S.peak++;
    HAP.burst();
    var back = (S.prevMode && S.prevMode !== 'rush' && modeExists(S.prevMode)) ? S.prevMode : 'wave';
    S.mode = back;
    var nodes = $('#modes') ? $('#modes').children : [];
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('on', nodes[i].dataset.id === S.mode);
    S.aro = 0;
    S.stage = 1;
    S.hi = false;
    S.slow = S.dashRate;
    S.lastEvent = '冲刺完成，' + wearerName() + '被一路推到顶点，之后切回「' + modeById(back).name + '」且累积放慢';
    toast('冲刺完成：已切回「' + modeById(back).name + '」，阶段值归零且累积放慢至 ' + Math.round(S.dashRate * 100) + '%', 3600);
    react('peak');
    render();
    syncVars(true);
  }

  /* 满值锁：不自动轮回，同时解锁「冲刺」。pending 要清掉 ——
     满值那一瞬间如果还挂着"等 AI 生成"，会跟玩家的手动选择打架。 */
  function enterHi() {
    if (S.hi) return;
    S.hi = true;
    S.pending = false;
    S.lastEvent = '阶段值已满，' + wearerName()
      + '到了极限 —— 临界与冲刺都已解锁，之后怎么走由玩家按';
    toast('阶段值已满', 2600);
  }

  /* 「贴上 / 拿起」——并排两颗，选中的那颗框出来。
     它们描述的是同一个物理事实：装置还在不在身上。
       贴上 —— 装置在，刺激在走，阶段值照常累积
       拿起 —— 装置被拿走，刺激停下，阶段值不再增加
     点已经选中的那颗不做任何事（不来回切），避免"连点两下就回去了"的意外。 */
  function setHold(on) {
    if (on === S.hold) return;
    S.hold = on;
    S.lastEvent = on ? '重新贴上，阶段值继续累积' : '把装置拿起来，刺激停下，阶段值不再增加';
    toast(on ? '贴上：装置还贴着，阶段值继续上涨' : '拿起：装置已离开，阶段值不再增加');
    render();          // 里面会调 paintHold()，两颗的选中态一起刷新
    pushAction(act(
      on ? '把装置重新贴回去，继续刺激' : '把装置拿起来，先停一会儿',
      on ? '重新贴上装置，继续刺激' : '把装置拿起来'));
    persist();
    if (S.auto) react('mode');
  }
  $('#btn-put').addEventListener('click', function () { setHold(true); });
  $('#btn-take').addEventListener('click', function () { setHold(false); });

  /* 「临界」和「冲刺」的解锁在「震动模式」那一栏里处理（见 paintModeLocks）。
     它们本来就是九种模式中的两个档，不该另做一颗按钮 —— 那样同一件事有两个入口，
     玩家还得猜两处有什么区别。这里只管「贴上 / 拿起」。 */

  /* 这两个函数每帧都会被 render 调到，按钮只查一次就缓存住。
     还没插进 DOM 时（真的在 DOM 之前被调到）不缓存，下次再取，避免缓存住 null。 */
  var GATE_EL = {};
  function gateEl(id) {
    return (id in GATE_EL) ? GATE_EL[id] : (function () {
      var el = $('#' + id);
      if (el) GATE_EL[id] = el;
      return el;
    })();
  }

  /* 两颗一起刷新：贴着时「贴上」亮，拿起来了时「拿起」亮 */
  function paintHold() {
    var put = gateEl('btn-put'), take = gateEl('btn-take');
    if (put) {
      put.classList.toggle('on', !!S.hold);
      put.title = S.hold ? '装置现在还贴着（阶段值在涨）' : '点它把装置贴回去，阶段值继续累积';
    }
    if (take) {
      take.classList.toggle('on', !S.hold);
      take.title = S.hold ? '点它把装置拿起来，阶段值不再增加' : '装置已经拿起来了（阶段值冻结）';
    }
  }

  /* 「临界」「冲刺」的解锁由阶段值直接决定：
     临界 = 进入第 5 阶段即可用；冲刺 = 阶段值满了才可用。
     每帧都会被 render 调到，所以只碰 class/disabled 这类便宜操作。 */
  /* 「临界」和「冲刺」是九种模式里的两个档，按阶段解锁 —— 锁的是模式网格里
     那两颗按钮（见 buildModes 与 setMode），不是另加的一排闸门按钮。
     解锁条件是同一个阶段值：
       临界 → 进入第 5 阶段即可用（阶段值 93 以上）
       冲刺 → 阶段值满了（hi）才可用
     target='user'（遥控器在 TA 手里）时不看解锁条件，整个网格都是只读仪表。 */

  /* 每帧由 render / physics 调用，只碰 class 与 aria 这类便宜操作。 */
  var LAST_MODE_LOCK = '';
  function paintModeLocks() {
    var box = $('#modes');
    if (!box) return;
    var readOnly = (S.target === 'user');
    var sig = readOnly + '|' + S.stage + '|' + (S.hi ? 1 : 0);
    if (sig === LAST_MODE_LOCK) return;   // 状态没变就不动 DOM
    LAST_MODE_LOCK = sig;
    var kids = box.children;
    for (var i = 0; i < kids.length; i++) {
      var b = kids[i];
      var id = b.dataset ? b.dataset.id : '';
      if (id !== 'edge' && id !== 'rush') continue;
      var unlocked = readOnly ? true
        : (id === 'edge' ? S.stage >= 5 : !!S.hi);
      b.classList.toggle('lk', !unlocked);
      // 用 aria 而不是 disabled：disabled 会把点击整个吞掉，连"为什么不能点"都没法提示
      if (unlocked) b.removeAttribute('aria-disabled');
      else b.setAttribute('aria-disabled', 'true');
      var m = modeById(id);
      b.title = !unlocked
        ? (id === 'edge' ? '还没解锁：进入第 5 阶段才可用' : '还没解锁：阶段值满了才可用')
        : m.desc;
    }
  }

  /* 某颗模式按钮现在能不能按 */
  function modeUnlocked(id) {
    if (S.target === 'user') return true;   // 只读仪表，本来就不响应点击
    return modeOpen(id);
  }
  /* 只看阶段、不看档位：AI 在 user 档报的模式也要过这道闸（modeUnlocked 在 user 档恒为 true，挡不住它） */
  function modeOpen(id) {
    if (id === 'edge') return S.stage >= 5;
    if (id === 'rush') return !!S.hi;
    return true;
  }

  /* =========================================================
   * 4c. 语音台词库
   *
   * 三档对应三种口气（1.12.0 的第三档也照顾到了）：
   *   char 档（遥控器在玩家手里）→ 被作用的是角色 → 呻吟
   *   user 档（遥控器在角色手里）→ 角色是操控方   → 调教对白
   *   self 档（都在玩家自己身上）→ 没有别人        → 玩家自己的气音
   *
   * __W__ = 被作用者的名字，__H__ = 拿遥控器的人的名字。
   * 名字由 wearerName() / holderName() 在运行时填，所以「对方是谁」填了新名字也能对上。
   *
   * 情绪标记用 Fish S2 的 `[方括号]` 语法（官方 Emotion Control 文档）：
   *   · 音效标记：[panting] 喘、[gasping] 抽气、[sobbing] 哭腔、[groaning] 闷哼、
   *     [sighing] 叹息、[crying loudly] 大哭、[chuckling] 轻笑、[whispering] 耳语
   *   · 情绪标记：[nervous] [scared] [embarrassed] [pleased] [confident] [sad]
   *   · 语调标记：[soft tone] [shouting] [screaming]
   *   · 括号里**可以写自然语言**（"规则：Bracket cues can use natural language"，不限于固定表），
   *     所以中文描述如 [气声] [压低的声音] 也成立 —— 这里按这个能力用。
   *
   * 标记放在句子开头最有效（官方 Placement Rules），一条最多叠 3 个。
   * 每条台词都短、碎、带气声：短文本进 TTS 很容易出朗读腔，
   * 破法一是把标点和碎片写足，二是给足情绪标记 —— 两者都用在下面。
   * ======================================================= */
  /* 四档顺序：关 → TTS 语音 → 两个都要 → 振动音。
     振动音排最后是因为它**还没在真机上听过**（纯 Web Audio 合成，参数只验证到数值合法），
     界面上带「未测试 · 慎用」标记，别让它在最顺手的位置被当成现成功能。 */
  var VOICE_IDS = ['off', 'tts', 'both', 'buzz'];
  var VOICE_LABEL = { off: '关', tts: 'TTS 语音', both: '两个都要', buzz: '振动音（未测试）' };
  /* 台词库的三个分类在界面上的名字（beg 是「请求停止」时的应答，不属于语音档位） */
  var VOICE_KIND_LABEL = { moan: '呻吟（被作用）', tease: '调教对白（TA 操控）', self: '自己玩 · 气音', beg: '请求停止时的应答' };
  /* 「两个都要」= TTS 念台词 + 振动音垫底，两者是叠加关系；
     「振动音」= 只出声效、不念台词，且属于未测试项 */
  var VOICE_NOTE = {
    off: '只有文字反应，不出声。',
    tts: '每轮把台词念出来（要走中转，见「语音设置」页）。',
    both: 'TTS 念台词，同时振动音垫底 —— 说话时有底噪，更像装置在响。',
    buzz: '只出声效、不念台词。这一档还没在真机上听过，慎用。'
  };

  /* 分档情绪标记：同一个人在不同阶段，标记要跟着走，否则五档听起来会像一个样。
     lead = 句首的情绪标记，tail = 句尾的呼吸收口（可能取到空串 = 不补）。

     这套结构照着《参考-Fish语音提示词技巧.md》改过：
       · 一条只表达**一种主要情绪**，所以 lead 一律只给一个 —— 以前有
         [whispering][confident]、[sobbing][gasping] 这种英文叠英文的写法，
         那是材料里明说会"像机械拼接"的堆法。
       · 末尾补一个**呼吸动作**收口（[inhale] 吸气 / [exhale] 呼气 / [sigh] 叹息），
         对应材料里 "…[呼吸或声音标签]" 那一段。以前整条只在句首挂一个前缀，
         后半句（往往是情绪最高的一段）完全没有控制。
       · tail 的候选里每档都留了空串：不是每条都补呼吸，连着两三句都喘会听不出层次，
         而且万一某个呼吸标记不被这家模型支持、会被念出英文单词，也只影响到一部分条目。 */
  var VOICE_MARK = {
    /* 被作用（呻吟）：从"还能说话"一路走到"只剩气音" */
    moan: [
      { lead: ['[气声]'], tail: ['', '', '[inhale]'] },
      { lead: ['[panting]'], tail: ['', '[inhale]', '[exhale]'] },
      { lead: ['[panting]', '[气声]'], tail: ['', '[inhale]', '[exhale]'] },
      { lead: ['[gasping]'], tail: ['', '[inhale]', '[exhale]'] },
      { lead: ['[sobbing]'], tail: ['', '[exhale]', '[sigh]'] }
    ],
    /* 遥控器在对方手里：这个是操控方，情绪往上走而不是散掉 */
    tease: [
      { lead: ['[soft tone]'], tail: ['', '', '[sigh]'] },
      { lead: ['[calm]'], tail: ['', '[exhale]'] },
      { lead: ['[chuckling]'], tail: ['', '[sigh]'] },
      { lead: ['[confident][低沉]'], tail: ['', '[exhale]'] },
      { lead: ['[whispering]'], tail: ['', '[sigh]'] }
    ],
    /* 自己玩：核心是"不能出声"，所以标记偏向压住气音 */
    self: [
      { lead: ['[气声]'], tail: ['', '', '[inhale]'] },
      { lead: ['[whispering]'], tail: ['', '[inhale]'] },
      { lead: ['[panting]'], tail: ['', '[inhale]', '[exhale]'] },
      { lead: ['[gasping]'], tail: ['', '[inhale]', '[exhale]'] },
      { lead: ['[sobbing]'], tail: ['', '[exhale]', '[sigh]'] }
    ],
    beg: [
      { lead: ['[sighing]'], tail: ['', '', '[exhale]'] },
      { lead: ['[soft tone]'], tail: ['', ''] },
      { lead: ['[calm]'], tail: ['', '[exhale]'] },
      { lead: ['[soft tone]'], tail: ['', '[sigh]'] }
    ]
  };

  /* 台词库。每条按"念出来约十到十五秒"写：拟声起头、碎句延展、省略号和破折号撑开停顿，
     整条 35-48 字。太短会变成"啊……"一下就没了，太长又会像朗读。
     五个档位递进：从还能说话，到只剩气音和乞求。
     __W__ = 被作用者，__H__ = 拿遥控器的人。 */
  var VOICE_LIB = {
    /* 被作用的是角色（遥控器在玩家手里）—— 呻吟 */
    moan: [
      [
        { t: '嗯……唔——哈啊……怎么、怎么这样……你等一下……我还没准备好……' },
        { t: '唔……嗯——别、别碰那里……哈啊……不是、我不是这个意思……' },
        { t: '哈啊……不、不是……你等一下……嗯……我话、我话还没说完……' }
      ],
      [
        { t: '哈啊……嗯——不、不行……慢一点……哈……等一下，让我先喘口气……' },
        { t: '唔……别、别这样……哈啊……我说不出话来了……你、你听见没有……' },
        { t: '啊……等一下……那里、那里不行……唔嗯……别、别连着来……我受不了……' },
        { t: '哈……哈啊——不、不要连着……让我歇一下……嗯……就一下……' }
      ],
      [
        { t: '不行……不行了……哈啊……你、你别再……唔——嗯……我真的……' },
        { t: '别、别调了……哈啊——我真的……说不出完整的话了……你、你慢点……' },
        { t: '啊——嗯……不要……那里太……唔……慢、慢一点……我、我求你了……' },
        { t: '不要了……哈啊……求你、求你等一下……我还没、还没……嗯——' }
      ],
      [
        { t: '不要了……求你……哈啊——真的不行、不行了……唔……我撑不住了……' },
        { t: '啊……啊、啊——停、停一下……我快要……唔嗯……不行……真的不行……' },
        { t: '不行……我真的不行……哈啊……你说什么我都……唔——我都答应……' }
      ],
      [
        { t: '——啊啊！嗯……不要、不要了……哈啊——求你停下来……我不行了、真的不行了……' },
        { t: '不要、不要了……嗯——我、我认输……哈啊……你赢了……真的不行了……' },
        { t: '求你……停下……啊——唔……我什么都答应你……只要你停、只要你停下来……' }
      ]
    ],
    /* 遥控器在角色手里 —— 调教对白，短命令要念得慢才够味 */
    tease: [
      [
        { t: '乖，坐好。手放在膝盖上……对，就这样别动。我说话的时候你看着我就行。' },
        { t: '手放开……嗯，看着我。别躲……就看着，我又不会把你怎么样。' },
        { t: '看着前面。别回头……我知道你在忍，忍着也没用，我又不是看不出来。' }
      ],
      [
        { t: '再撑一会儿……嗯，就是这样。你还能说完整一句话吗？我听着呢，慢慢说。' },
        { t: '别出声……会被人听见的。你也不想那样吧……那就咬住，把声音咽回去。' },
        { t: '还能说得完整？我听着呢……你继续。刚才那句话说到一半就断了，重说。' }
      ],
      [
        { t: '你现在这个样子，很好看……再忍一会儿，我想多看一会儿，别急着求我。' },
        { t: '想让我停？先说清楚……说清楚你要什么。含糊过去我可听不明白。' },
        { t: '手别抖……嗯，抖成这样，还说自己没事。你看，连杯子都端不稳了。' }
      ],
      [
        { t: '求我……用你的声音求我。说不出来就点头……对，点头也行，我数着。' },
        { t: '说话……说不出来就点头。我看得见你在抖，别装，装也装不像。' },
        { t: '这就不行了？……我还没怎么动呢。你抬头，看着我，把刚才那句说完。' }
      ],
      [
        { t: '记住了，今天是谁让你这样的……说一遍，说给我听。说完了我就考虑放过你。' },
        { t: '抬头，看着我……对。剩下的交给我，你只管出声，别憋着，憋着更难受。' }
      ]
    ],
    /* 装置和遥控器都在玩家自己手里 —— 压着嗓子，不能出声 */
    self: [
      [
        { t: '嗯……唔——哈啊……自己弄的，怎么、怎么这么……我这是在干什么啊……' },
        { t: '唔……轻一点……哈啊……我这是、这是在干嘛……明明没人看着……' }
      ],
      [
        { t: '哈啊……不行，声音会漏出去……唔嗯——忍、忍住，就一下，忍过这阵就好……' },
        { t: '嗯……再一下就好……哈啊——不行，隔壁会听见的，我得把嘴捂住……' }
      ],
      [
        { t: '不、不行……咬住……不能出声……哈啊——唔嗯……可是、可是这样更难受了……' },
        { t: '慢、慢一点……啊……我捂住嘴了，可是、可是……嗯——手都在抖……' }
      ],
      [
        { t: '——嗯！唔……差一点就叫出来了……哈啊……不能出声、不能……会被人发现的……' },
        { t: '慢、慢一点……啊——我把脸埋进枕头里了……唔嗯……这样应该听不见了吧……' }
      ],
      [
        { t: '啊……啊——不能出声……唔！可是真的、真的忍不住了……就、就再一下……' },
        { t: '不行……我咬着被子了……嗯——哈啊……别、别再快了，我真的要出声了……' }
      ]
    ],
    /* 「请求 TA 停下」之后 TA 的应答 —— 精简，一句就够 */
    beg: [
      { t: '……好。这就停。手给我，喘匀了再说话。' },
      { t: '……松手了。过来，让我看看你现在这个样子。' },
      { t: '这次就放你。下次可没这么容易，记住了。' },
      { t: '……过来。我不碰你了，先把这个摘下来。' }
    ]
  };

  /* 按阶段与作用对象挑一条。stage 是 1-5。 */
  function voiceKind() {
    if (S.target === 'user') return 'tease';   // 遥控器在角色手里 → 调教对白
    if (S.target === 'self') return 'self';    // 都在玩家自己身上 → 没有别人，只有自己的气音
    return 'moan';                             // char 档 → 被作用的是角色
  }
  /* 这一档的首尾标记。kind='beg' 走扁平表；其余按 stage 取第 i 档。 */
  function voiceAffix(kind, stage) {
    var arr = VOICE_MARK[kind] || VOICE_MARK.moan;
    if (kind === 'beg') arr = VOICE_MARK.beg;
    var i = clamp((stage || 1) - 1, 0, arr.length - 1);
    var pool = arr[i] || arr[0];
    var lead = (pool && pool.lead) ? pool.lead : ['[气声]'];
    var tail = (pool && pool.tail) ? pool.tail : [''];
    return {
      lead: lead[Math.floor(Math.random() * lead.length)],
      tail: tail[Math.floor(Math.random() * tail.length)]
    };
  }
  /* 只要句首那一段的旧接口（正文抽出来的对白与 AI 写的语音字段都用它）——
     那两条路的文本不是我们写的，末尾硬塞呼吸标记会显得突兀。 */
  function voiceMark(kind, stage) { return voiceAffix(kind, stage).lead; }

  /* 给一条库里的台词配好首尾标记。句首是情绪，句尾是呼吸收口。
     已经带标记的不再叠（AI 给的台词通常自带）；末尾已经有标记的也不补。 */
  function voiceTailored(kind, stage, line) {
    var a = voiceAffix(kind, stage);
    var s = String(line || '').trim();
    if (!s) return s;
    if (!hasMark(s)) s = a.lead + ' ' + s;
    if (a.tail && !/\[[^\]]*\]\s*$/.test(s)) s = s + ' ' + a.tail;
    return s;
  }
  /* 名字填充：台词库里的占位符换成实际的人名 */
  function fillName(s) {
    return String(s || '')
      .split('__W__').join(wearerName(true))
      .split('__H__').join(holderName(true));
  }
  /* 取一条现成台词，配好首尾标记（情绪在句首，呼吸收口在句尾） */
  function libPick(kind, stage) {
    var arr = VOICE_LIB[kind] || VOICE_LIB.moan;
    var i = clamp((stage || 1) - 1, 0, arr.length - 1);
    var pool = arr[i];
    if (!pool || !pool.length) { pool = VOICE_LIB.moan[0]; }
    var line = pool[Math.floor(Math.random() * pool.length)].t;
    return fillName(voiceTailored(kind, stage, line));
  }
  /* 已经带标记就别再叠一层（AI 给的台词通常自带） */
  function hasMark(s) { return /^\s*\[[^\]]+\]/.test(String(s || '')); }

  /* ---------- 拦住读数串场进来的"不是台词的东西" ----------
     AI 偶尔会把读数里的枚举值当成台词塞进「语音」字段 —— 实测见过 [气声] 暴雨。
     它一旦进来就会被念出来，而玩家在面板上看到的是一句莫名其妙的模式名。
     三道拦：① 剥掉混进来的字段名；② 逐行剔掉"本身就等于某个枚举值"的裸行；
     ③ 剔掉没有标点的孤立词（台词可以是"嗯……"，但不会是光秃秃两个字）。 */
  var FIELD_NAMES = ['开关', '模式', '频率', '强度', '说明', '心声', '语音'];
  var READOUT_VALUES = ['开', '关', '脉冲', '潮汐', '心跳', '渐强', '乱流', '撩拨', '暴雨', '临界', '冲刺'];
  /* 剥掉尾巴上混进来的「模式=暴雨|」这类残片 */
  function stripFieldTail(s) {
    var out = String(s || '').replace(new RegExp('(?:' + FIELD_NAMES.join('|') + ')\\s*[=:：]\\s*[^|｜\\r\\n]*', 'g'), ' ');
    return out.replace(/[|｜]\s*$/g, '').replace(/\s{2,}/g, ' ').trim();
  }

  /* 摘片段只针对"确定不可能是台词"的词：
     模式名（九个档）、读数里的字段名、界面上的功能词、以及环境音与装置声。
     「开」「关」「震动」这类**不进这张表** —— 它们太常用，
     按片段摘会把"张不开口""关不掉""震得说不出话"砍坏；它们只参与整值判断。 */
  var READOUT_WORDS = [
    '脉冲', '潮汐', '心跳', '渐强', '乱流', '撩拨', '暴雨', '临界', '冲刺',
    '开关', '模式', '频率', '强度', '时长', '限时', '累积', '阶段',
    '声波模拟', '振动音', '嗡嗡声', '嗡鸣', '电流声', '马达', '底噪', '环境音'
  ];

  /* AI 把整个读数当台词的兜底：内容本身就只是个枚举值 → 判定为串场，丢掉。
     判据分两种：
       ① 剥掉标记和标点之后，整个就是某个枚举值（"暴雨"、"开"、"模式=暴雨"）
       ② 拿模式名当分隔符切一刀，每一段都只是标记或标点 ——
          说明整行都是模式名拼的（"暴雨 临界"），这时整行作废 */
  function looksLikeReadout(s) {
    var bare = String(s || '')
      .replace(/\[[^\]]*\]\s*/g, '')
      .replace(/[\s，。、,.;:：；！？!?…—\-~～"'「」『』]/g, '');
    if (bare && READOUT_VALUES.indexOf(bare) >= 0) return true;

    var re = new RegExp('(' + READOUT_WORDS.join('|') + ')', 'g');
    if (!re.test(String(s || ''))) return false;
    re.lastIndex = 0;
    var segs = String(s || '').split(re).filter(function (x) { return x != null && x !== ''; });
    for (var i = 0; i < segs.length; i++) {
      // 只允许「空白/标记/标点」存在；出现任何实义字就说明这行有真正的台词，留着
      if (segs[i].replace(/\[[^\]]*\]/g, '').replace(/[\s，。、,.;:：；！？!?…—\-~～"'「」『』]/g, '')) return false;
    }
    return true;
  }

  /* 这一串里有没有实义字（剥掉标记、空白和标点之后还剩东西） */
  function realWords(s) {
    return !!String(s || '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/[\s，。、,.;:：；！？!?…—\-~～"'「」『』]/g, '');
  }
  /* 只有标记和标点、没有任何实义字 —— 合成出来会是一段没有内容的气声 */
  function noRealWord(s) { return !realWords(s); }

  /* ---------- 拦住"叙述"冒充台词 ----------
     除了读数串场，还有一类更常见的污染：AI 把**旁白或环境描写**当成台词塞进语音字段。
     实测见过「[喘息] 嗡嗡声还在继续」「[气声] 她咬着牙想维持住」。它们被念出来就是
     一段莫名其妙的朗读。这里给一条便宜的叙述判据：
       出现第三人称代词（她/他/它/她们…）或"自己"，并且带着描写性动词 —— 多半是叙述。
     真正的台词是"我/你"或直接的话，不会叙述第三个人在干什么。 */
  var NARRATIVE_VERB = /(咬着|撑着|忍着|扶着|靠着|闭着|睁着|抬|低|垂|抓|攥|扯|蜷|缩|颤|抖|呼吸|喘着|看着|听着|感到|觉得|试图|努力|勉强|不由|慢慢|渐渐|已经|正在|还在|似乎|仿佛|好像|终于|依旧|仍然)/;
  function looksLikeNarration(s) {
    var t = String(s || '').replace(/\[[^\]]*\]\s*/g, '').trim();
    if (!t) return false;
    var third = /(她们|他们|它们|她|他|它|自己)/.test(t);
    if (!third) return false;
    // 「你」「我」在场时更像对话，放宽一点：只有同时带描写动词才判为叙述
    return NARRATIVE_VERB.test(t);
  }

  /* ---------- 环境音：装置声不是台词 ----------
     「嗡嗡声还在继续」这种整行都会被念出来。只摘掉"嗡嗡声"不够，
     上半句「还在继续」照样是噪音，所以还要判"整行是不是环境描写"。
     只列**以「声」结尾的词**和明确的装置声名词：这样"震动声""电流声"能摘，
     而"震得我说不出话""声音都变了"这类真台词不会被砍坏。 */
  var AMBIENT_RE = /(嗡嗡声|嗡鸣声?|电流声|马达声|振动声|震动声|底噪声?|环境音|轰鸣声?|噪[声音]|机械声|音效)/g;

  /* 这一行是不是主要在讲装置/环境在响 */
  function looksLikeAmbient(s) {
    var raw = String(s || '');
    if (!AMBIENT_RE.test(raw)) return false;
    AMBIENT_RE.lastIndex = 0;
    // 摘掉所有环境音词，剩下的若只是零碎连接词和标点（没有引号、没有语气词），
    // 就说明这一行本来就是在描述"什么东西在响"，不是人在说话
    var rest = raw.replace(AMBIENT_RE, '').replace(/\[[^\]]*\]/g, '')
      .replace(/[\s，。、,.;:：；！？!?…—\-~～"'「」『』]/g, '');
    if (rest.length >= 6) return false;                       // 还有实打实的内容，留着
    if (/[「」『』"']/.test(raw)) return false;                 // 带引号的是对白
    return true;
  }

  /* 摘掉行里混进来的模式名/环境音，并把整行是环境描写的作废 */
  function dropReadoutSeg(s) {
    var raw = String(s || '');
    if (looksLikeAmbient(raw)) return '';
    var re = new RegExp('(' + READOUT_WORDS.join('|') + ')', 'g');
    return raw
      .split(re)
      .map(function (x) { return (x != null && READOUT_WORDS.indexOf(x) >= 0) ? ' ' : x; })
      .join('')
      .replace(AMBIENT_RE, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* 清一行：剥字段名 → 摘掉混进来的模式名 → 该作废的作废。
     作废的条件是**"摘之前有实义字、摘完只剩标记和标点"** —— 那说明这一句的内容
     本来就是读数里的档位名（"[气声] 暴雨" → 空话），留着只会合成出一句莫名的气声。
     本来就只有标记的「[气声]」（AI 自己排的独立标记行）不算，原样留着。
     首尾只削分隔符和空白；句末的「。」「……」「？」留着 —— 它们本来就在念的节奏里。 */
  function cleanVoiceLine(line) {
    var raw = String(line || '');
    var s = dropReadoutSeg(stripFieldTail(raw));
    if (realWords(raw) && noRealWord(s)) return '';
    if (looksLikeReadout(s)) return '';
    if (looksLikeNarration(s)) return '';   // 旁白/环境描写：不是台词，别念
    return s.replace(/^[\s，、,；;：:|｜]+|[\s，、,；;：:|｜]+$/g, '').trim();
  }

  /* 整段清洗：逐行过 cleanVoiceLine，最多留 3 行。
     行内该丢的（档位名串场）由 cleanVoiceLine 负责；这里只做行数的收口。 */
  function cleanVoiceText(t) {
    var lines = String(t || '').split(/[\r\n]+/);
    var out = [];
    for (var i = 0; i < lines.length && out.length < 3; i++) {
      var c = cleanVoiceLine(lines[i]);
      if (c) out.push(c);
    }
    return out.join('\n');   // 全被丢掉时返回空串，上层回退到台词库
  }

  /* ---- 台词库的取用接口（试听选择器与正式播放共用同一套） ---- */
  /* 某一类某一档的库本体。
     三级结构（moan/tease/self）是 [5 档][每条]；beg 是不分档的扁平 [每条]。
     判据要落在"第一层元素还是不是数组"上 —— 早先写成看 arr[0].t 是否存在，
     而 arr[0] 本身是数组、数组上没有 t，于是整类都被误判成扁平的了。 */
  function libStagePool(kind, stage) {
    var arr = VOICE_LIB[kind] || VOICE_LIB.moan;
    if (!arr.length || !Array.isArray(arr[0])) return [];   // beg：扁平数组，没有档位
    return arr[clamp((stage || 1) - 1, 0, arr.length - 1)] || [];
  }
  /* 取第 i 条原样（试听要的是"这一条"，不要随机，所以不走 libPick）。
     kind='beg' 时走那一支扁平的应答句。 */
  function libLineAt(kind, stage, i) {
    if (kind === 'beg') {
      var b = VOICE_LIB.beg;
      i = clamp(i | 0, 0, b.length - 1);
      return fillName(voiceTailored('beg', stage, b[i].t));
    }
    var pool = libStagePool(kind, stage);
    if (!pool.length) pool = VOICE_LIB.moan[0];
    i = clamp(i | 0, 0, pool.length - 1);
    return fillName(voiceTailored(kind, stage, pool[i].t));
  }

  /* ---------- 台词从哪来 ----------
  
     两条内容严格分开，别互相污染：
       · 界面上的文字说明（心声）—— 给眼睛看的，"低下头，呼吸乱了一拍。"这种
       · 要念出来的台词（语音）—— 给耳朵听的，带情绪标记，能直接进 TTS
  
     三档互斥，**不再互相兜底**：选哪一档就只认那一档，取不到就这一轮不出声。
     以前是无条件"正文对白 > 读数字段 > 台词库"三级回落，于是选了「AI 生成」
     却因为 AI 没写语音字段而念出台词库、选了「正文对白」却因为正文没引号
     而念出台词库 —— 玩家听到的每一条都找不到出处，也就是"和正文对不上"。
     取不到就不发声，比凭空冒一句别人的话诚实。 */
  /* 台词来源三档。顺序就是按钮点一下的切换顺序：正文 → AI → 台词库。 */
  var VOICE_SRC_LABEL = { body: '正文对白', ai: 'AI 生成', lib: '台词库' };
  var VOICE_SRC_ORDER = ['body', 'ai', 'lib'];
  function voiceSrcOf() { return VOICE_SRC_ORDER.indexOf(S.voiceSrc) >= 0 ? S.voiceSrc : 'body'; }

  /* 这一条用哪个音色：只看此刻"谁在说话"，与台词内容无关。
     两套音色都可选：默认共用一个；填了「TA 拿着遥控器时的音色」就分开用 ——
     那时 ta 是操控方，口气与呻吟本来就不同。 */
  function voicePick() {
    var kind = voiceKind();
    return (kind === 'tease' && S.ttsVoiceTease) ? S.ttsVoiceTease : S.ttsVoice;
  }

  function voiceFor(voiceLine, stage, force, body) {
    var kind = (force === 'beg') ? 'beg' : voiceKind();
    var voice = voicePick();
    var out = { text: '', kind: kind, voice: voice };
    var src = voiceSrcOf();

    // 档三：只用本地台词库
    if (src === 'lib') {
      out.text = libPick(kind, stage);
      return out;
    }
    // 档二：只用读数里 AI 明写的「语音」字段。
    //      先清洗：读数里的枚举值（"暴雨"这种模式名）偶尔会被 AI 顺手塞进来，
    //      不清的话它会被原样念出来，而正文里根本没有这句话。
    if (src === 'ai') {
      var given = cleanVoiceText(fillName(String(voiceLine || '').trim()));
      if (given && voiceish(given)) {
        out.text = hasMark(given) ? given : (voiceMark(kind, stage) + ' ' + given);
      } else if (voiceLine) {
        try { console.log('[TOY·LINK 语音] 读数里的「语音」字段被判定为噪音，已丢弃：「' + String(voiceLine).trim().slice(0, 40) + '」'); } catch (e) { /* noop */ }
      }
      return out;
    }
    // 档一：只念正文里引号包住的对白。正文没有对白 → 空手而归，这一轮不出声。
    out.text = extractSpeech(String(body || ''), kind, stage);
    if (out.text) out.fromBody = true;
    return out;
  }

  /* 正文对白的取用上限。以前写死"最多 3 句"，正文里有四五句对白时后面的全丢了 ——
     现在按句数收口：最多 6 句，每句由下面的切句逻辑压到 32 字以内，
     合计不会超过 192 字。字数预算 200 是保险丝：正常情况下碰不到它，
     它的作用是万一将来放宽句数，也不至于一次念出好几百字。 */
  var BODY_SPEECH_MAX_LINES = 6;
  var BODY_SPEECH_BUDGET = 200;

  /* 正文里的一段引号内容能不能念。
     只拦"确定不可能是台词"的：读数枚举值（暴雨、脉冲…）、读数里的字段名、
     环境音与装置声、以第三人称描写动作的旁白。真正的对白一律放行 ——
     这一档的承诺就是"正文里读得到的对白都听得到"，宁可多念一句也不能漏掉角色的话。
     没有这道过滤时，正文里一句「他把档位拨到「暴雨」」就会让装置念出「暴雨」——
     面板上那句 [气声] 暴雨 就是从这来的。 */
  function bodySpeechKeep(seg) {
    var s = String(seg || '').trim();
    if (!s) return false;
    if (looksLikeReadout(s)) return false;                     // 整段就是个档位名/枚举值
    var stripped = dropReadoutSeg(stripFieldTail(s));
    if (realWords(s) && noRealWord(stripped)) return false;    // 剥掉档位名后什么都不剩
    if (looksLikeAmbient(s)) return false;                     // "嗡嗡声还在继续"
    if (looksLikeNarration(s)) return false;                   // "她咬着牙想维持住"
    return true;
  }

  /* 从正文里抽对白：只取引号包住的内容（「」『』“”""），
     按句号/问号/感叹号切句，每句截到 32 字，最多 6 句、总长 150 字。
     正文没有对白时返回 '' —— 上层不会兜底，这一轮就不出声。 */
  function extractSpeech(body, kind, stage) {
    // 先在副本里剔除思考过程、弹幕注释、折叠块与 HTML 标签，避免误念属性引号或元数据（不改动聊天正文）
    var src = String(body || '')
      .replace(/<TOY>[\s\S]*?<\/TOY>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(think|thinking|reasoning|analysis|scratchpad|chain_of_thought|details|danmu|ts)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, '');
    if (!src) return '';
    var out = [], re = /[「『“"]([^」』”"]{1,100})[」』”"]/g, m;
    var budget = BODY_SPEECH_BUDGET;
    while ((m = re.exec(src)) !== null && out.length < BODY_SPEECH_MAX_LINES && budget > 0) {
      var seg = m[1].replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
      // 首尾的逗号、句号、省略号、破折号都削掉：它们本来就不是要念的字。
      // 「……你到底……想要什么……」念出来是一串空拍，削掉两头才干净。
      seg = seg.replace(/^[，、,。.；;：:\s…—～~]+|[，、,。.；;：:\s…—～~]+$/g, '');
      if (!seg) continue;
      if (!bodySpeechKeep(seg)) continue;   // 引号里未必是对白：模式名、环境音、旁白都在这儿拦掉
      // 一句太长就按句末切，取头一两句
      if (seg.replace(/\[[^\]]*\]\s*/g, '').length > 24) {
        // 不用后行断言 (?<=…)：iOS Safari 16.4 以前不认，整个脚本会在解析阶段报错、一行都不跑
        var parts = seg.match(/[^。！？!?]+[。！？!?]*|[。！？!?]+/g) || [seg];
        var acc = '';
        for (var i = 0; i < parts.length; i++) {
          if ((acc + parts[i]).replace(/\[[^\]]*\]\s*/g, '').length > 32) break;
          acc += parts[i];
        }
        seg = acc || seg.slice(0, 24);
      }
      if (!bodySpeechKeep(seg)) continue;   // 截断后可能只剩个档位名
      // 原文一般不带标记，补一个，语气才跟着当前处境走
      if (!hasMark(seg)) seg = voiceMark(kind, stage) + ' ' + seg;
      budget -= seg.replace(/\[[^\]]*\]\s*/g, '').length;
      out.push(seg);
    }
    return out.join('\n');
  }

  /* 判断一段文本"是不是台词"：带情绪标记、引号，或者以拟声词起头的短句。
     目的是拦住"低下头，呼吸乱了一拍。"这类叙述 —— 它们不该被念出来。
     多行台词（要求 2-3 行、每行各带标记）逐行判定：至少半数行像台词就算。 */
  function voiceish(s) {
    var str = String(s || '').trim();
    if (!str) return false;
    if (str.indexOf('\n') >= 0) {
      var ls = str.split(/[\r\n]+/).filter(function (x) { return x.trim(); });
      if (!ls.length) return false;
      var good = ls.filter(function (x) { return lineIsVoice(x); }).length;
      return good >= Math.ceil(ls.length / 2);
    }
    return lineIsVoice(str);
  }
  /* 单行判定。长度上限放宽到 80：多行台词的每一行可能较长，
     真正的护栏是"必须带标记或引号"。 */
  function lineIsVoice(s) {
    s = String(s || '').trim();
    if (!s) return false;
    /* 先排除叙述，再谈"像不像台词"。
       带标记的行以前一律放行 —— 于是「[喘息] 嗡嗡声还在继续」这种
       被标了记的旁白照样会通过，然后被念出来。这里把它拦在前面。 */
    if (looksLikeNarration(s)) return false;
    if (hasMark(s)) return true;                                  // [panting] 哈啊……
    if (/^[「『"'“]/.test(s) || /[」』"'”]$/.test(s)) return true;  // 带引号的对白
    if (s.replace(/\[[^\]]*\]\s*/g, '').length > 80) return false; // 太长且没标记，一律不是台词
    return /^[啊嗯唔哈呀哦诶咿嘻哼乖手别求慢不要]/.test(s)
      || /[……——]{1,}/.test(s) && !/[，。]{1}[^…—]/.test(s);
  }
  /* 标记数量（多行时逐行统计），用于"标记太密"的提醒 */
  function markCount(s) { return (String(s || '').match(/\[[^\]]+\]/g) || []).length; }

  /* =========================================================
   * 5. 渲染
   * ======================================================= */
  var ring1 = $('#ring1'), ring2 = $('#ring2'), ringEl = $('#ring');
  var big = $('#big'), sub = $('#sub'), mtag = $('#mtag');
  var aroEl = $('#aro'), stageName = $('#stage-name');
  var phaseEls = $('#phases').children;
  var waveCv = $('#wave'), wctx = waveCv.getContext('2d');
  var hist = [];
  var HIST_MAX = 180;
  var ringPulse = 0;
  var lastStatePaint = 0;
  var LAST_RENDER_BIG = '', LAST_RENDER_FV = '', LAST_RENDER_PV = '', LAST_RENDER_DV = '';

  function pulseRing() { ringPulse = 1; }

  /* =========================================================
   * 5b. 四主题视觉引擎（简约 / 失控HUD / 拟声词 / 装置微震台）
   * ======================================================= */
  var TH_SFX_IMG = {"E56":"data:image/webp;base64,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","E57":"data:image/webp;base64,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","E21":"data:image/webp;base64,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","E23":"data:image/webp;base64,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","E80":"data:image/webp;base64,UklGRvAKAABXRUJQVlA4WAoAAAAwAAAAkwAAmwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBI2QMAAAGgRWvbob150vY3YmN6ZExTt7Gd2oiNL7UbG7UR23ZqY2q3sTHJsu/i+2fe53nneY9yEBETQKctftZ3EO/TVx2kDuAgAELnuB7Agequgf+PdYypafbf7BQFn6ZBG6dIIf3kAoc4+/si4DmEj6L3OUSHCLjcHRA1cIaFkfb3cIUwEp51hLGIvqCCE1z5Uwxc7wRtEPfvfAfwEP9iB3jQABwAJh91knetmJsogZEvy1uQ+v7SBKm9yQj6WgCkEuRZmF3ri3sXgJ8Y18N0HWleAKBDYjxpDNL64v+JAfOPyjpna5rFCREwhLJqIu36nETIA+PeXFEocmwivMuBuZJeTpTrt7KsbyQoLGr/zQnQF7wpOXMR8cFi1mU8ywRPyvnfR0Fx63xw95fSBpEXWbeGDVbAOiSEh5iBZaGAtTKejbO1iVW3HxYQXi8CsZ+1ai4kjpWwNh7qWNQGMq/nu2h7kuQ8L2TIWWzPwuBMezxILc5Vd4cJ2JPxtJA+ZzAV6wSz1tDNB0Xsb0TMxWG4iTXU66iA/R2Ie7Kpd+2hOwWsJXaYPt7VHhJQwPauMYzItuecrVwe2QPfHmqykee9kmxtwkSid1k+rEzsfcFpE7HMJfY6YK1hEzEsJP6xPKFVU82RQPCe6G9T4SRTHQSETJicYRFRYKYv8V91gAttrBpjZOftAuaC/cPSNlEbk02Iv91BPnhW2ZnRHwJrqONDpDprZIzRBjIDZdYKwbNO8um5mjx6WAqu12Qs5BbXow0E36VG9nJJUKM4XASy31WilbBffB0CYeirwpAT0g7XUCBvEsR3UKAOLFTgQxsmJR9sDJOvjg2U/N6n8sYqQJV+lfZqngZEwt4lJRfJGqhFxpuSupGaeTPldCqmB408LmVfI9L0aSE7biBd+8ioS8r6Mkjdu/byra+oD91+mCvwSeOQaywJzxuYDMQUkvTicxPiwl841pB4IJUM1JfDF9cDeK9kMpT/0tyIbHHvAvCSIUn74v+OUX5umpvdog7SrnWL/elOvuwSF6HI+YUOERaF691h4PEIP+Q5w1xELe4KKURu4Qjll0aDI/iIOc0NEPf7LBdoFAt9XWBtvOBc/UYej4c66uXNhEn12sBoSrncr81AueIwPEk3mJ6rWhdjv1ytWWAMKcWeBaOvVukFHH3UqgNWtf7gWayUB96NpXUC91iVHmX7o4ZG77KhjUIpCCyuT+2NfMuz9aF3+dqQxmxjSWemtaT0WJ6UVnmTOG4jvQNzKVJ8jLEtLTWjbqbqkerFTZHyN+83sZXUH2uijn7Vt8ebWlo/KigeO4tO0wgAVlA4ICAFAABwIwCdASqUAJwAPm0ylUekIyIhKLE6aIANiU3bq9eU9Gs+48mDvrH0fq+JfmP5M6lHmAc4jzAeb36APQA/nHUAegB0lv9p/9O+Af//iWP71+C36AUxpdB7T5dYQBkuLAZ6Lv6/y29dMD5W1sgPALbYpcrzvpyh1vO6qAJ4Ajab1RtFcdmF6+lv8H5omvKzjDBxldmvh6Y50mze4uQizCJ8U/jorTpCccyuiQ/Aa50uT75ZwVLQK/4SeeXk8OW1ioIAT1IkUeFx9oFJaNK4of0k2FULnr0MGqaT/scJXb3NjP2koYX08xC+F0HE+WZBxJCcaYyxouqGp7UORT7CfTpzdGxvmMCnr7eq2P2ckKFzZXNHV6fP+S3Ou+QLrCJHsnb3FLwQAP78+EBg+yLP/9Ph5wqJ9/iIipn/w1SnZnvTS3iIczJTQW0rhZ2j/ORmJvB16sucP78RzLkh8StXAI+WYeUVgLVN4s/RJXAUy6mALydHLW4+gpdbzrecYQIt8xZHafwtOBayJxLsmZge/7vW5j8I9EsMH++v/+O8qBuGTzSu7e7Yti5GVAyVN2D7zQyZFML6gTGHuon+qIVebUit8hZROH5kV98WtEbXh8flnM+sckPInrFVr24xyDsatSBbbaFWV1MkUvC/inMmd84PTjMrO30/b3Hn/X/dy/ul5uwwZE/zw5TLm1ku5TwivxfpuKkmtZs429o5HD/7aeqnynF+z/KJAUivqCEYBBElfMBoRmvwdinQGajHGpcCFfGTnjyuAFwLhsRjnSGTnCz5ini5NP5s1FikmxppxIHFbm7psN8ur5tScbnwm8ekbwLrYf1kO32GfTmFuZBf2ICPMJpEZrrtqqWMct7VWmoMC4Zi6tvwOwLRVCDIQwu0n2snCLWK4BUHaNFOUezHyKK8oTidcgc0VKRtVCBTp/TrFn4owwfJ/AmZwuglViBgbANwutR5WBH5hkQdKnP2EbS583u+MWgA411IEubUnJaPVJDTlMXovt/+hg4FtTM2HqeVuF26InB1OenGBkr8XaEldF4SS8K/KbPi3pFtMe7fcfwsI6cWwftjkIdvgbopeN4LPTQ/kPus+PTr/s80mGchwVOFeg2796NpcH/xRAu005/fToaPT2L8xibFFbika28gHKYVRLppmMB/KZ1D2gXDDsBM24sxEfThi/6PjF70bVcODwOnwOZcxZzNXOZRwFlp4I0PonkeaKMaPXDkH1i0jhmTUHxR7+6hcvdmWET2L1KbSrLNiOPyWzI7/0Zaw6+CgNxT4LMF7T9z31CztAV/aJyIndjdRs23DGIAWcD4QKxOnhErSaea+WfaWcTzonFluDUGYpEylFY//f9PdAO+DusRzNRHEJjZ9WfNpjl1wLHPeQRUOryjYIL0kKY9gynqMq/K6hewoQPqQWQ4ZpBkkes2o8k3hM83W6ySHnu5p/EXz6QvU6r8HbwQVAvOjNBm71QqQ3NyOq4Mr57uclA6z+KQu9OPOBNQMyiUXCvak84Hi2/6kG/NuGMaobaXhPiJ4EOF55o+oazCiOpPFgBtXEwFhWRKr8rga3CV5XbsMJfvtnONvFhIfDamB+ZpQqaUcBUk0JyE+3ydeKoaDSRc/yUAbeGADfOvyTVcBvpl7JPt+Afgg9ciNZZXz76P//6akTzX4VZgO6TQtZn+buXpRwYgUG/Jy0aLICMinyT6MwiXNjiC/JrKFnovwq3LvDV5KZzD4xQB33BaF39phAAA","E78":"data:image/webp;base64,UklGRuwIAABXRUJQVlA4WAoAAAAwAAAAlQAAiAAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBIjAEAAAEPMP8REZIEJCmyIiK049q2lSaeISVQCqVBaZSSdOAu98u9/734NKL/jNy2jcSeds/4Ga4iyXYVctaAFfy7wcK9Z88Mmd+I/htt26bjAd4XEdH/GPyDgSFZNAUPVOSGWnQAsh5oI/5OIE41gJ0AzDVAdxA3aAdxQ24DaDRAT6Y0DdCT6SLd1IMrMtYAuZkjCwH8g/miBshbOVUDXLgOKkIDuA4qIgVwIbkGHhrgkksTy4hre9K2IFZawuX6pJYLg/v+NDdT9Y1c3X6BlWnstDANX6c3DZw6S+s1sDTZw1C73QyV0/yK/2S+wB8wcY32sRWu0pakOpakOD64kDTHYDO0YDO0YDO0ABGOBBGOTEmrpbjVUtxqKWvFW/glLYWtnsJWT2ELUtSCFLUgRS1IUQtS0KIUtCgFLUz1FqayxbvH1mOY6i1MtRanWotTrSWpbEmqt/AH6S8gySEgySEgwWEgwWEgk+PBqVEJqVEJqVEJqdEQenDKVmjKNtGcbaA9cLcX7fqiXT5qh8WfOFZQOCBqBQAAcCYAnQEqlgCJAD5tNJRHJCMiISiUqyCADYljbuDAAEex/ZtMz6f+OXPT6m9gPxRy/7hn/N/dVwAH6G/6/dAftH+1XYA9AD+Wf43rFvQR8sH9gPgT/bj9r/ag6gDhMv6l+LX6X/o76s/5z6gLcL9X9LvZbKa4JcVf+e8Ab5XzeOZF8n/0fsCfyP+r9R79r/YY/V7//mzKp+8ffKmpCn+7Q2FbdQFt/J6Yhfk3toBH0fXh5gIIoZlg/l5JPNzH+jFKXk2PG2dlltQvI71ZkGKwuQOIVLVfb+kuLnysTa63oZsXWyJHeePEATc5E0bgZUgzS2fUgcKXryK0rNndnT5t1vCo7V8I38+W+yAonk29tZrBxNOEZHBUZDJd4gQSJRbQvVY7l7CLrVEB7l9JUXDEMHkvSl9+k3Gqu4VjAAD+1crLUFQFe9pRugh035qHcAB7b7kF/B+DReDzGRKVGfs3svhx4ZbxxxFtvorQIYUN0bmHvslrtSy3Ip2yDAmAmPz7UhcBNG54O6X6IZtJTtmgN2Dxca2iJBga6QoBFzM+2iiLERNPp4MkvzQIwVSZEq3Hz/fD6Jnln6/bhtANdd6vdhTf63HMOD/dFfVbwB/ftp0/hwnO/j4cz67dFUBl+d2kRSgJ5gP1n7Musq/8qJcvkHACZ6ETljCzwv1jQj9/47zGfvziaCbg285JcGuxlh3dtsvWjZTzfktJumVAQYE2aHFNc8GPVfWDXjVp3CEjjDcpWExF+eHjcWe66k3GB2LqhxKHWBIHwf/0HK9EAunBLRhOBwgttyZmbh0CtJHDV4YpfFLZT9AIwUVJrqs4QIo/8TW4wt3NZU8tpp+ArzvIpfEdXcBKyJ1r0URIKIh+00X1zM0KUHaZWRDdgp4tUHyRa/zZXsdOrkk1o7YpKcKoOXgfcbj0mHzdqQZfqD/qnEExiD1+r0u/wdaRqdK2KikhDsyfz/7aQfT78Rrlp/g39uJkrcd259K6RRc4p0k7fdcQvaCsY4XaX2/t03XxXZfCjY0QDqQvGqZwnftf+aFn7fQehD3Cjdzm1UtTAaKZ9z+4KsSPDnerkZfYaVQ7xWsMlyRhuYfieAedjpZGJGdcuAz7W4/oZIbKYBOG+pWfQ7N0qpauqL90P2t5bdMoroVWB7k/jWijgGrqJejG7OvpnDVkPZIyu8tLLjH4elbQw+lT6rqAozan/wIow6QGfjBAqjT/jlSOX/1t2tlwDCtrueOXyoyoH/MTqWqRVj144qJyzGfaD6FGvD2WF1u5CYQp5rIPKxSvx/YnKkS4D8AWo3r5LlxzeZe3zVDbNr35VpzscaO4nlrJmNmnb8mg9QH9eHj0FfxzXq5Wwm0BKfl3E1SnpP4Zm0+rlirJsqQMAXINV9bVlcATCZXTQULUpk1p3xzeeDaNqH3CyugwEeEI4dS1czP7idTR+uByjbetakG4L1O4/jOFJJUUSxTmk3+2bP2XuNvU/f/fvxaQmDF+A1slvxj9SmADYY630c8L5zBC/5JE8wlqwyHYpi8YK9LH39gIFYBV/1GWi+ZAJ3ghrP8Y8H34FaE2YNgaqNsQsb/AIZN2cdKJ6P2iS7iTnaXQDbERdEROSu4wjO1afSQAYRx1jVYMekfb1tlCJc5KfMEHF4wE088aPBe8DJFcT7e6UBsjykpYtqhZkj8qZWgg+wzgXkr+S8v4fcJBle+H4UlvAbjSeM/+9ZASnrFbEkJ/2u+MRkOVmBfexqqkPR1CSrbTq/b4P//aEf/7Ph//9nA1jDRmTWVCkmpdemwbSaSS+8FjdSOq5oqyhKFUhFtyscLRRo8hXtI7Pet///aEf/7Ph//9nAAAAAAA","E05":"data:image/webp;base64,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","E07":"data:image/webp;base64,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","E131":"data:image/webp;base64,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","E38":"data:image/webp;base64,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","E44":"data:image/webp;base64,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","E01":"data:image/webp;base64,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","E106":"data:image/webp;base64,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","E111":"data:image/webp;base64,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","E214":"data:image/webp;base64,UklGRtAXAABXRUJQVlA4WAoAAAAwAAAAdwAAmwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBIZAkAAAWwhv+f4sbNd2ZBOp3sUzinMDvMcEm5tcttmJmZmZkTXzhl5t5DZaZAKRyXuVeFE5lkaWHmhVa7s7NbfhMRE8D/6Hvz+M1bf53fcNL33spsXA7z7ltnD+LuN4/N6+oT5yeA+tGrHGtL6xjgWybezjWbUHEBpl684Fu5HHbbvMoAYBZ1codHpi1YAFNt+ORNqX4N64MgWavpe27K4bTL6i7pNUyOTljQILEH8YeCvn3XxXXIGIQz7/yNoQ2POWFehextmwbO1DE8HY/+Wplo/lIOY1C9MPZH63KMwyfuXWpgYvW6MDH32Bj5H/iBiiXA3F8e+DBwfJpr3TpGLVncsAemlCDjAv5JEDtZTJeRrTP3X/1Pqt3kPyzCF1FUiM43jiiY70BPFWHusbGCVSREYRG6T4+GxaoK0JEGpS2jPTqR367LhxxD0pGSZI2OYqvmHhvDwlbNN+I6kvQ6UDa1mxRF+EKQNQot6nzhtML4Dpl1bJGaOuFrhalIA4GyJ5xtUiY9bU97ZMqSatWAdKVIpSGKsLaz4ljsXLSkYQCklBKRoJVSCosn3/RbS2iZ6ZeVvjAGtEXBD/fG1vHD6qZEtQ/QiDhStrTP/mLxZGVAYhzHVgSdJoVzPJEO4lBb0G5i7yoTw9KI5wgyq0DnNrv0RItomfEdTOpA5aSnj/qWTU9u7GYTvsSs6uWkpr567UqLFi1pZBK+EIZQvXyIw+7R3y6S75BSxRIpBukoygfmeld+MrBl16WriAy+Q9o4ko4kbVfnBO2pEVv42WbVdJ5Lao0gfRzkNzJlyyo/Wt9PJX2RpJCkVcgE3dM5dVYci62LljRIXZEkR7jpehXZRxjl1N5kzprWsEzleGJA6MhUUSh82ad6+cx9/jRsHT+sTuqqIFkjSKu7ICoC0N1c1NTR37ZmYn0nlethOIyAah9zuQSdJta2GqT2HUM6UIN0N5f2lR8uiKhiqgtIvy+Mcgk6l3yiGK5nKgpB+BLQPZ0L4WyzGI4n0uhYyiQVaKhIgDgg58nH9o6KgO+k0GHs+Am6p8F1RV9P5aUnp0YKISsDdBxp8FzQKtRAVQBEIbnH04/uZ8f4YfVUOJ7o03FIv+voOKY/Qfd0ftB+/R+LgOeCUrEis+uBDhQ2zk6N/dGGvR8cEukQUsQak56jQ4Wds2HTBlrDMkOOQmNr9PzmVpx1gzUWt0cnrFi0pPFvFj/brFoyc4+N8a/NwscX/JM6/tpGybSb2Fl5eONqqaip17a25NvbDMsy6XaPnHjOhNDZdl0+LCnRoHP5R8k8su7aCz/c1pnGD6tTom3O/iKpN1vjEbndZ7ZCvzjSzjJ+UIMSnXlkb9KOfGO1oe5fv306CPT7vpphjadqfql85pxU334bAiVJvPGyDM+uukAYkGh0IdTU1q+l+tWIYLD6/Ui69z/QILPrCARoHUdFaJL6u28lzZ4/S3frMfMzOT6DVa9oHz7aGRS/sNs/0tFqZBIVMUiHsW3Tl3043doPbSREQvyNC36rMxy4uJEFxxMDiAPb2vs9mo43nbXrQiFARbs+q8gN4cskHUVFg1X+UnPRYoenyN6q+ZlAOK5Aax3qVEIqnVf49ze/lIl5l1wOnz1SGfjo+2oGEBURB2QUvtRxpPPp/n53DIqxe9iui8lWw4T0RRhl8RwBqpdTZ59fGICjztwZo+OH1Q14juipDMKXAHGQC3O9U5eZWLjXl820/JqBiqSrM/gO/TpQudAJRicMmP72Ng2yiyq6S3pfigTCKB+63aYtBy6uuwZkJZPrMTAOcqK99DQ75v2xgUnXQ/VS+Q6DVS8v2t890oZ5j6xTN+K5xEEazxEpdE/nFc1890gL9rmv7hrxnXSuR38sJEAQ50U0c+WH81vnFzSMVCRROMiXok/1XK8vCnNDP79JfnD8ta5XMRJGSY4rBEAc4Ph9cZAf7aYNcP4+Gw3LLFVBECeIigDQOtBQFYDqWTD32JgV1B5a6NRNOZ6gPwoBXA+IAwvUI5bAeRcMpxMVQU+BcB0BoOOQRF9IHcYW0B6dsKTVIL30E1yPRB1F2B5Pr+dIurDtGzbY84DnzN16zHwTwhUCLYAgpgAPbTp/7skLTz15DameO+5bplb50fq+gWQl0WFMAaUnUSLwEaAXn2tq0ZIGGUVlENBTFLEiAS1IXLqvqQ/uNy8LvjNIhYriDNS/38LQJg8NyUzCF6JPq4Bixr4nUqi1XjY0flid7MKXgI4iijJbr4kkzY/fogy1Ghh1pNCRpjDTH95nKyEAHZ62/CXMrvuLBWYKHv5xZ/mpAxyB1l/ZR2O4VfNLqD06IdxzbkLwtf0CDB+4uEH5RjOjE8CxN6/+u7GVylSrQQm3nx2jf+TnW7yg+OcRzSw9jUR/epOVGD9wcaNs4umf742NtT/U/JJp/+hQbQXnXTy/VOLpbx6Lrb9fKMtET27asWb8sHqZqKmzv2jNsjdUy4ROcMDDtrQalGtnxbGWjB9RK5loZulpdrRqfskQzVz5YRve/aEFomyYfHVrGw5c3KB8p58as6A1LEuo2x2dyO+cC+Z7JfTsWDc/rjmh5mfyZJJGo7RGWzd99QPYeOPRQ04G1yNrHGrL2k3sPOuimp9OVEQWtAq1TbOfPM8Sbj28kQ5cKUAAIgl0oOxRU0d9xxZamZKFEEIKmYDuaWvC2SYFSxZCegBRaM3MtfeWA1CRgO7aolbuPGvPy7WcpC9AB8qSzopjsfZnm1VzEhUBhJElwWPvDEpD+n1RaAntkamykJ4ECOJ/Nq4rAFQPW8PZZikITwoA1aN8Fi1pYN5zBP1RiMWTV3y4eKJKvw5j/sngO0AcaiyeJn5uZ0uuP7mWA1KgNFa3PwRXWdIalnkUsN3E2n9a44fV+feq1aBcp9eyZdHS4ZLprDjWklbNT9CR989myOnrdqn5tkx7VEvgwMUNQM1MbnHr4UOOFXry1W2+O+Rt4sgyCDrnPfoXzrqo5tswpbZ/CWrbv/tE6oVqNVDRz39yHcCNe+7gidzCZ/di4LHbcoTriQGRgpe+CjzzUWvaNBnYomFqckGSmvrCOYP6Fy2pVkFPAk2s/uj7CM7+amdQ46E1hoBeHPhQS+jA89cC254saoSz995I1gOvvBYeamG5s2S3R+79Ial/tv788AfsD/Bl2PQPTFzFwGPezZ7LTqUch3/z1RPJOPybUx5byeBVXiPjuiv5v0NWUDggdgwAAJA8AJ0BKngAnAA+bS6TRyQiIaEm0e4QgA2JQBqYGZp0+k3vjwjzhxlevL8n90nzu/QD2Nf5X1AP1A/UfrReYD9e/2A94D0P+gB/Pv7T1kvoAeWp+1Xwh/3L/lfsX7Smqk+Iv7b+KPfp/Yfyc/bTtxvVPs3y2noPtt+b/t/7ges3+S8D+AF+LfzD/Rf1r9wOCD03/EegF7PfU/9j9wHpO/sfoR9aPYA/lv9H/3n5j/Bve0eJewB/Mf7n/vPu3+lL+X/8n+c/Lz2ifnH98/7f+R+AT+Wf1X/mf3/2xPXb+3HsZfrv/7z35lrceMkMuf53qq/Q0GAWde6gMHaZ0brtxeRrQTDU/KO5qYdGv5Jn0+J5g15g4uJ3R8nuO1UkpMyaoNL0ypoByBOXmbybzoW4wZ8S5iF+6BY4+i3/eEay4vfvO/B3lA5LA+l1RlM6wM51NZjVgZLSQ4U5QyVwV1mO3tv9adtgdfmzRh/yq79AaO9w+Ba21OrFvJV70B42m2GkoKQLyzevK4TJmWn5o3T5FtNBoqpEceOEgrzhSJY9Mq7NZKsJu56kkoL5Idfpln9QvFYIorptU+P96Deti2P0Z/XpL0m+6zr+FTGUIwhimPE22XEgFaB//VN1qn/9Z67SLenrvL0J++DG/bXIiQAA/rs6324uEzt2GkEpRse9uLzUvNhP5Y1Q0D0TAiwbIiyP7L/ghx6+IdpTL6oqHxayfHj4aEN/PcW4g31J9KMNf1Dt585ie0PE2fN9Mg6k8AH8ychXSBmQjrqdGy0C35kEi/lBEXHq2SB1FSgBl4WfQHNgM5svFzxCXW372HXmfdF6tPvrNbsrGwyaPS4AclJHH2k0gK9z0VzewGJRVNXsg/G3ERajgZIJB4qhTlHBoMeRL0EJlw0cQzUbPYrbRwUFgAvGtuu9vHc3/0it6UMQ1DWiQgq34TfkapaGXbeFyXF48Q62CZCXKyWlf0j0yOFwNfoCta3rTbh+y1mGunG1CEWd1tRrAKjqEP/BpqoU0ZNVQNof6uu3SfKSJp3HGBnyyR5gN19zoFjKSFc9Hd90bruspS90JqaO6WycV+XQkX1QGj8HPv6HjYyzxS56vtcbtIezf8MMiL22pdWLmiMeq6wnqXVhRGrPf2yXzQ1jhEIP+z9q6lS1EdhJgq0oBuOKcBvhfYfXXoqIkvf/8wHMufdPJqqv4M4bgF0tgGBpz65wofDt7vtp1ghXwUKPyptPloDFFfP9X32NMVvkV3a3m5ZSDS4uoYiY5uX7O17Fk0/ErBchZuLmcuprkw4Zxrmt4XYnQq6m+VE+mbNd10K6Wm+T2iosOWYalmJp/y445bYIg8SF1lKiONfj15qYuzlHppTszWYYx5yvqgph82XJMEBuFleEvVA2DkNsRk92HeteS4XCBzpvO00O2wsuk5PsjulNB1IzsOpGJiEiXLd+OOnSlivi0ZOIr6La+TxvwFS7CPxNYvU3kj5Z+QDrSPeerxfxkZRKheA3Pq0qO9ezMZ9y+Tp/ZRwGZ6op6qCSGnAt+ufPIF0odSAebOx05BxhsEbD4dcuqZlgeicEYTzKinBJy8uCsOO3E+TYplwOzCYGBlMp76n8tgxHtFHUWqKHlSPejW41dTcoDYm3V6TktvOFykOitHQ3dp2AZEgwly/gDFR7e9qSCukj5Y1Bi8KjIMN2GDJIcVPq9HUasRnJbrng1r9guSTCwzPGKUIJ2P/2Hzo7bdUChxDGihkZfafx0uGVMC/B4S+lMiKUZdfxVmckA8GZpLiLreWnNPF9jTll3gtzUKAy5+lWuQuK8kY2ZV/yVBws6B3uWkTTjMpbp8YZXs2azmdR4RROlLNu439CTMxrU89CvM0iRPmyvTtQoYOHx2e/Gi1G/He2bq0XzkgYmt5LYpH5IdpQ1hpLg3tEN1XsBCQUWy6A8lcapa4MuYiv9vxFdcYOUwFpBEbgjMCYqjh1DtEA7B0Lm+pfcRnc107NXc1k+7pjs/pHDhnGz4ddlyVh0kOIdosDcpED9+dPwJP/YGKyI6/QbFQAJMqTIRgfRpKvkjwfhxajUt39U6u2jgN7w3b2KLmRwazdOcobwHVR/Nuig+P/nsbH+3zRFavdpHlFxp+T+5L8/y/vEL6xyO9p6rvftTD6hPhWYDqtuseARK6PeNmj6MUR3rLP/1XuCmOBdfFazCAkbQRwHtpe061z+8ZzTZJs6kpvtSR8K59idxTRab0KfJtQzFr8ECCdpPuhkI9kGFf0EHJfP0ULyHoAgJgbWQ0UTk7FmMlFd+rhTi4uQAhLiJWs7Nlp1Fv8Vvl3+7B2E8PyuafIh9u8n22pJJEbAgx3PvSar5nomizqWFVtm8R1KkZgHczuUCJEOPvkXWdJV6VEjScyfeeCFxASYWhsi7g37LJXMbayxCiU10jU7h5Qb/5RfV1NJn9s4V0DfZOjZ7ILI+dO/AOrsf1U2pgbRotpASLpfl+z9bwOExkpTgF18tOEjtqZhGhOSayNNGLw4VqEud+5Z38tzlOo1KA+EGF4bhrQQZgH2BNNoG+k6ErCwCoe+rqSQ45kjn4EWvkV1YG6FBOizZJR5voMv6YQMaw42BzOpawKS4oLnnFLpYNh3R3Y/vtGGpV455Vv0cD/LvuwpojBazOrXdGSP9zXQV6T5uYPYQ3bktBX9YHon2UTYxQBuVCdfqHHA+/y5BDBoZsOaxSS4GMtCkOeys59uiEYq8zl+bO1tssQX+0whH+aQoQDDE278mKIjgu+BEoKNrp9WRpAl0WXqlRDHDT5tKgmqLm2vwtxlIeyV3XJE0tA9eqrMfkVqmqR3mBGpymsihH3aGjHza49d+Ym6nx3JMgJroneZByjFOkFFyQjq1ZNwk/rcQmbVIg6j3a+kvYPj+baHTi6AgHcFfiw+cLlOR8xnwCbQvJypbh/coUeS4/EP7Ko5H41oLzgSvgXFrnUuZ93C6ey7/LqSDWib/jqsoGColDmlcX90dunRHxk5HtESc41j/o0KBqDJNzVQXPyd470l8Tlh0c5RqSGAcw+xCWhsL74vJrSZXLOHvH4Tn1znacnpVZXZrNxjyjSol2+vpA82dvmCLsOGceEWVlJcNrQc1WKkUwGicxqUePw8PFSvWkqEOq+bzwdQqpIQP3tt2iWeTrP/XP0tE/3XSH3jisWkyY6tHzirBiY3FZuKAoP0/QurWjdZpGA3T6FjWokWj76GDmZp+moVXrrLgpZBxw+zLsSqICaXtB6yb6mKjnwEEEpnql/fAhRKNy+SQJ4oMnFkjs6pH+OqRap3zHKYpuwq/SioCBU4WuDy87lTWv0YZ1+7hIj9RsqTuQ9LJDuxZogkFy+VnmbSpmWBefr5LOBn8N37bZ3/wMO9P0opTstuGcNuhBY+6f+Kv2/UuczH/OjcT7eZpBUKWoHahabMN///AQSQWcl9/k/Sn9Kl+9yXfOM1IDMrQNi9HbDRaIwCyLA1j28zUBgsnueA7d9hVOxV/75bvDqMk1fTG+Q/gLuafECfXZF5l0GM8Yw80Wa0vhnhDtlUFto0c02XCCX674O5lYl0CpnE7PlDNustqTQmHF4rKSXOE6vG0xiDF1T2BbR2cSy7/wsYDwEtzbJp7DHBzfvIB9NOOODYhnAaoTXLcJbhQOkjM7Yks6EooTFrKmB+Y1703MSTTfJ3JNPH9yLYDsnJk2l7/09P/GFy1rXcMQ5wN3LgJJQj0PLmzzhgUWlqNY5WVeI2uBxwmSmOsPYaL0EHfDTKitwfmnbus4/JauLN8eG/HjYhE618nVQfLjYJa3oGL/b2/uoXb+UkQjaYaQ345+Ingz/Px9KAA1SWIPEx4GcOj4gqt24u1lmthXnan/uR5+il1yNYjmwnuZbWT22MImfXHwbI5YsBxIh2BIr0YZTtz7u6qu1X1C6Eh5ImGQzlnp5L3FIpoAwk8fR4LqK4BidF2RJ4P3nBM+2gBen4HO9jO7ZEfJRE9xUr1CMLkMCw7wVBa+BSDiHHS1vqROl7wqB//+hNNSOsZ1mn3sQa4WrvMacqfG1+5yMpyDdrFY68QBeZjEWPzwsWCkNxw/aXl+DKgRb6eeVAeA9l1JQ0e/y1ec7PFWyjNvGfHDIM2o2WlBQ9h1SBGkjf/FPr0z7zR7TV89nwYuxyqOf0V/O8+5VtasB3XS+yBn7pcSCjuAqfg5a8/gHj7+yuW/qvNdxGsI0e9cs3FxhFlhBy5Ufjih/I7Uuhj2veAblJr95CNSrMyw85gwAAAA="};
  var TH_SFX_POOL = {
    low: ['E56', 'E57', 'E21', 'E23', 'E80'],
    mid: ['E05', 'E07', 'E131', 'E38', 'E44', 'E78'],
    high: ['E01', 'E106', 'E111', 'E214', 'E131', 'E78'],
    rub: ['E21', 'E131', 'E07', 'E78', 'E38'],
    peak: ['E106', 'E01', 'E111', 'E214', 'E78']
  };
  var TH_DEV_SVGS = {
    patch: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#53135e"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><path d="M35 64 C24 69,17 81,23 92 C29 104,54 103,70 91 C78 85,83 78,86 72" fill="none" stroke="url(#tdB)" stroke-width="15" stroke-linecap="round"/><g transform="translate(46 58) rotate(-24)"><path d="M0 -10 C12 -13,24 -17,39 -17 C55 -17,64 -9,64 0 C64 9,55 17,39 17 C24 17,12 13,0 10 Z" fill="url(#tdB)"/><path class="hot-coat" d="M0 -10 C12 -13,24 -17,39 -17 C55 -17,64 -9,64 0 C64 9,55 17,39 17 C24 17,12 13,0 10 Z" fill="url(#tdH)" opacity="0"/><path d="M-11 -9.5 Q-13 0 -11 9.5 L2 10.5 Q4 0 2 -10.5 Z" fill="url(#tdG)"/><circle class="led" cx="-4.5" cy="0" r="2.2" fill="#ffe4ef"/></g></svg>',
    insert: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#4e1258"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><path d="M60 16 C76 16,84 36,82 58 C80 76,70 86,60 86 C50 86,40 76,38 58 C36 36,44 16,60 16 Z" fill="url(#tdB)"/><path class="hot-coat" d="M60 16 C76 16,84 36,82 58 C80 76,70 86,60 86 C50 86,40 76,38 58 C36 36,44 16,60 16 Z" fill="url(#tdH)" opacity="0"/><rect x="52" y="83" width="16" height="8" rx="4" fill="url(#tdG)"/><path d="M60 91 C60 104,46 108,42 104 C38 100,48 92,60 94" fill="none" stroke="url(#tdB)" stroke-width="5" stroke-linecap="round"/><circle class="led" cx="60" cy="87" r="2.2" fill="#ffe4ef"/></svg>',
    suck: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#4e1258"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><path d="M46 26 C64 20,86 30,90 52 C94 74,82 96,60 100 C40 103,28 88,30 70 C32 56,32 32,46 26 Z" fill="url(#tdB)"/><path class="hot-coat" d="M46 26 C64 20,86 30,90 52 C94 74,82 96,60 100 C40 103,28 88,30 70 C32 56,32 32,46 26 Z" fill="url(#tdH)" opacity="0"/><ellipse cx="44" cy="40" rx="13" ry="10" transform="rotate(-24 44 40)" fill="#240728" stroke="url(#tdG)" stroke-width="3"/><circle class="led" cx="68" cy="72" r="3" fill="#ffe4ef"/></svg>',
    plug: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#4e1258"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><path d="M60 14 C72 28,86 48,82 68 C78 82,68 86,66 94 L76 102 C78 106,74 110,60 110 C46 110,42 106,44 102 L54 94 C52 86,42 82,38 68 C34 48,48 28,60 14 Z" fill="url(#tdB)"/><path class="hot-coat" d="M60 14 C72 28,86 48,82 68 C78 82,68 86,66 94 L76 102 C78 106,74 110,60 110 C46 110,42 106,44 102 L54 94 C52 86,42 82,38 68 C34 48,48 28,60 14 Z" fill="url(#tdH)" opacity="0"/><polygon points="60,96 68,103 60,109 52,103" fill="url(#tdG)"/></svg>',
    clamp: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#4e1258"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><path d="M30 42 C30 86,90 86,90 42" fill="none" stroke="url(#tdG)" stroke-width="2.6" stroke-dasharray="4 3"/><rect x="20" y="24" width="20" height="32" rx="9" fill="url(#tdB)"/><rect class="hot-coat" x="20" y="24" width="20" height="32" rx="9" fill="url(#tdH)" opacity="0"/><rect x="80" y="24" width="20" height="32" rx="9" fill="url(#tdB)"/><rect class="hot-coat" x="80" y="24" width="20" height="32" rx="9" fill="url(#tdH)" opacity="0"/><circle cx="30" cy="40" r="4" fill="url(#tdG)"/><circle cx="90" cy="40" r="4" fill="url(#tdG)"/></svg>',
    ring: '<svg viewBox="0 0 120 120"><defs><linearGradient id="tdB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9b3d9d"/><stop offset="1" stop-color="#4e1258"/></linearGradient><linearGradient id="tdH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6ca8"/><stop offset="1" stop-color="#c41e66"/></linearGradient><linearGradient id="tdG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2e0c4"/><stop offset="1" stop-color="#a88a66"/></linearGradient></defs><circle cx="60" cy="68" r="34" fill="none" stroke="url(#tdB)" stroke-width="14"/><circle class="hot-coat" cx="60" cy="68" r="34" fill="none" stroke="url(#tdH)" stroke-width="14" opacity="0"/><rect x="44" y="18" width="32" height="22" rx="11" fill="url(#tdB)" stroke="url(#tdG)" stroke-width="2"/><rect class="hot-coat" x="44" y="18" width="32" height="22" rx="11" fill="url(#tdH)" opacity="0"/><circle class="led" cx="60" cy="29" r="3" fill="#ffe4ef"/></svg>'
  };
  var TH_FX = {
    rubHeat: 0, pressed: false, peakFx: 0, lastSfx: 0, lastDevWave: 0, lastRubSfx: 0, lastFxTs: 0,
    devDrawn: '', floatHearts: [], devWaves: [],
    cvs: {}
  };
  var TH_NAMES = { pink: '奶白微震', device: '奶白微震 · 黑夜', sfx: '拟声词', minimal: '简约' };
  function thFxActive() {
    return TH_FX.devWaves.length > 0 || TH_FX.peakFx > 0.01 || TH_FX.rubHeat > 0.015 || TH_FX.floatHearts.length > 0 || ringPulse > 0.01;
  }

  function thSizeCv(id) {
    var cv = $(id);
    if (!cv) return null;
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(10, Math.round(r.width * dpr));
    cv.height = Math.max(10, Math.round(r.height * dpr));
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }
  function thSyncDevSvg() {
    var box = $('#th-dev-svg');
    if (!box) return;
    var k = TH_DEV_SVGS[S.dev] ? S.dev : 'patch';
    var isPink = (S.uiTheme === 'pink');
    var isUser = (S.target === 'user');
    var sig = k + '|' + (isPink ? (isUser ? 'pu' : 'pc') : 'd');
    if (TH_FX.devDrawn !== sig) {
      TH_FX.devDrawn = sig;
      var svg = TH_DEV_SVGS[k];
      if (isPink) {
        // 粉白主题：切换为樱粉/魅红哑光硅胶 + 珍珠玫瑰金装饰环
        svg = svg
          .replace(/#9b3d9d/gi, isUser ? '#f4729a' : '#ffa0cc')
          .replace(/#(53135e|4e1258)/gi, isUser ? '#b81f4d' : '#e5488f')
          .replace(/#ff6ca8/gi, isUser ? '#e82a60' : '#ff3d8d')
          .replace(/#c41e66/gi, isUser ? '#8f0d36' : '#c01862')
          .replace(/#f2e0c4/gi, '#fff2eb')
          .replace(/#a88a66/gi, '#e0a298')
          .replace(/#240728/gi, isUser ? '#6a122e' : '#8e1f56');
      }
      box.innerHTML = svg;
    }
  }
  function thSpawnSfx(poolKey, xp, yp, sz) {
    if (S.uiTheme !== 'sfx') return;
    var layer = $('#th-sfx-layer');
    if (!layer) return;
    if (layer.children.length > 8 && layer.firstElementChild) layer.firstElementChild.remove();
    var arr = TH_SFX_POOL[poolKey] || TH_SFX_POOL.mid;
    var code = arr[Math.floor(Math.random() * arr.length)];
    var uri = TH_SFX_IMG[code];
    if (!uri) return;
    var img = document.createElement('img');
    img.src = uri;
    img.className = 'th-sfx-pop';
    img.alt = '';
    img.style.left = (xp != null ? xp : (Math.random() < 0.5 ? (12 + Math.random() * 18) : (70 + Math.random() * 18))) + '%';
    img.style.top = (yp != null ? yp : (18 + Math.random() * 34)) + '%';
    var px = sz || (52 + Math.random() * 28);
    img.style.maxWidth = px + 'px';
    img.style.maxHeight = Math.round(px * 1.25) + 'px';
    img.style.setProperty('--rot', Math.round(-16 + Math.random() * 32) + 'deg');
    img.style.setProperty('--dur', (1.45 + Math.random() * 0.65).toFixed(2) + 's');
    layer.appendChild(img);
    img.addEventListener('animationend', function () { if (img.parentNode) img.parentNode.removeChild(img); });
  }
  function thTriggerPeakFx() {
    if (S.uiTheme === 'minimal') return;
    TH_FX.peakFx = 1;
    var sh = $('#shell');
    if (sh) {
      sh.classList.remove('th-peak-flash');
      void sh.offsetWidth;
      sh.classList.add('th-peak-flash');
    }
    TH_FX.devWaves.push({ r: 22, a: 0.95 }, { r: 50, a: 0.78 });
    wakeLoop();
    if (S.uiTheme === 'sfx') {
      thSpawnSfx('peak', 20, 22, 86);
      setTimeout(function () { thSpawnSfx('peak', 80, 28, 92); }, 160);
      setTimeout(function () { thSpawnSfx('peak', 50, 44, 98); }, 320);
    }
  }
  function closeThemePop() {
    var pop = $('#theme-pop'), btn = $('#btn-theme');
    if (pop) pop.hidden = true;
    if (btn) { btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); }
  }
  function applyUiTheme(th, saveIt) {
    if (th === 'hypno' || th === 'hud') th = 'pink';
    if (['pink', 'device', 'sfx', 'minimal'].indexOf(th) < 0) th = 'pink';
    S.uiTheme = th;
    var sh = $('#shell');
    if (sh) sh.dataset.theme = th;
    var isVib = (th === 'pink' || th === 'device');
    var grp = $('#tp-vib-group');
    if (grp) grp.classList.toggle('on', isVib);
    var vdot = $('#tp-vib-dot');
    if (vdot) {
      vdot.classList.toggle('d-pink', th !== 'device');
      vdot.classList.toggle('d-dev', th === 'device');
    }
    var pop = $('#theme-pop');
    if (pop) {
      var bs = pop.querySelectorAll('.tp-item');
      for (var i = 0; i < bs.length; i++) {
        var isCur = bs[i].dataset.th === 'pink' ? isVib : (bs[i].dataset.th === th);
        bs[i].classList.toggle('on', isCur);
        bs[i].setAttribute('aria-checked', isCur ? 'true' : 'false');
      }
      var segs = pop.querySelectorAll('.tp-seg');
      for (var j = 0; j < segs.length; j++) {
        segs[j].classList.toggle('on', segs[j].dataset.th === th);
      }
    }
    var tBtn = $('#btn-theme');
    if (tBtn) tBtn.title = '切换界面主题（当前：' + (TH_NAMES[th] || th) + '）';
    var layer = $('#th-sfx-layer');
    if (layer && th !== 'sfx') layer.innerHTML = '';
    if (th !== 'sfx') {
      var ml = $('#th-manga-lines'); if (ml) ml.style.opacity = '0';
    }
    TH_FX.devWaves.length = 0;
    thSyncDevSvg();
    setTimeout(function () {
      fitCanvas();
      if (isVib) renderThemeFx();
      if (th === 'sfx' && S.on) { thSpawnSfx('mid', 18, 26, 68); thSpawnSfx('high', 82, 32, 74); }
    }, 30);
    if (saveIt) { S.uiThemeV = 2; persistGlobal(); }
  }
  function traceThHeart(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + 0.72 * s);
    ctx.bezierCurveTo(cx - 0.92 * s, cy + 0.22 * s, cx - 1.02 * s, cy - 0.56 * s, cx - 0.46 * s, cy - 0.72 * s);
    ctx.bezierCurveTo(cx - 0.18 * s, cy - 0.80 * s, cx - 0.03 * s, cy - 0.58 * s, cx, cy - 0.40 * s);
    ctx.bezierCurveTo(cx + 0.03 * s, cy - 0.58 * s, cx + 0.18 * s, cy - 0.80 * s, cx + 0.46 * s, cy - 0.72 * s);
    ctx.bezierCurveTo(cx + 1.02 * s, cy - 0.56 * s, cx + 0.92 * s, cy + 0.22 * s, cx, cy + 0.72 * s);
    ctx.closePath();
  }
  function renderThemeFx() {
    var th = S.uiTheme || 'pink';
    var ts = performance.now(), t = ts / 1000;
    var fxDt = TH_FX.lastFxTs ? clamp((ts - TH_FX.lastFxTs) / 1000, 0.004, 0.06) : 0.016;
    TH_FX.lastFxTs = ts;
    var aro01 = clamp(S.aro / 100, 0, 1);
    var env = S.on ? clamp(S.env + TH_FX.rubHeat * 0.24 + TH_FX.peakFx * 0.30, 0.05, 1) : (TH_FX.rubHeat * 0.25);
    var f = hz();
    TH_FX.rubHeat *= Math.pow(0.92, fxDt * 60);
    if (TH_FX.rubHeat < 0.008) TH_FX.rubHeat = 0;
    if (TH_FX.peakFx > 0) TH_FX.peakFx = Math.max(0, TH_FX.peakFx - fxDt * 1.15);

    var wt = $('#wave-tag');
    if (wt) {
      if (th === 'minimal') wt.textContent = 'waveform';
      else if (th === 'sfx') wt.textContent = S.on ? ('♥ ' + modeById(S.mode).name + '糖浆波') : '♥ 待机';
      else if (th === 'pink') wt.textContent = S.on ? (modeById(S.mode).name + '微颤波') : '待机静息';
      else wt.textContent = S.on ? (modeById(S.mode).name + '律动') : '待机静息';
    }
    if (th === 'minimal') {
      big.style.transform = '';
      return;
    }

    var userT = (S.target === 'user');
    if (th === 'sfx') {
      var ml = $('#th-manga-lines');
      if (ml) ml.style.opacity = S.on ? clamp((aro01 - 0.18) * 0.92 + TH_FX.peakFx * 0.55, 0.1, 0.9).toFixed(3) : '0.06';
      var hc = TH_FX.cvs.heart;
      if (hc && hc.w) {
        hc.ctx.clearRect(0, 0, hc.w, hc.h);
        var beat = S.on ? Math.pow(Math.max(0, Math.sin(t * (3.2 + f * 0.28))), 6) : Math.pow(Math.max(0, Math.sin(t * 2.2)), 6) * 0.35;
        var sc = 1 + beat * 0.11 + env * 0.07 + TH_FX.peakFx * 0.1;
        var hcx = hc.w / 2, hcy = hc.h / 2 + 8, hS = Math.min(hc.w, hc.h) * 0.40 * sc;
        hc.ctx.save();
        traceThHeart(hc.ctx, hcx, hcy, hS);
        var hg = hc.ctx.createRadialGradient(hcx - 14, hcy - 18, 6, hcx, hcy, hS * 1.15);
        hg.addColorStop(0, S.on ? 'rgba(255,204,230,.92)' : 'rgba(224,162,196,.48)');
        hg.addColorStop(0.45, S.on ? 'rgba(255,76,154,.84)' : 'rgba(156,64,112,.40)');
        hg.addColorStop(1, 'rgba(138,14,76,.88)');
        hc.ctx.shadowColor = 'rgba(255,72,152,' + (S.on ? '0.85' : '0.32') + ')';
        hc.ctx.shadowBlur = 18 + env * 14;
        hc.ctx.fillStyle = hg; hc.ctx.fill();
        hc.ctx.strokeStyle = 'rgba(255,222,240,.82)'; hc.ctx.lineWidth = 2.2; hc.ctx.stroke();
        hc.ctx.restore();
      }
      var hp = $('#th-heart-pct'), ht = $('#th-heart-tag');
      if (hp) hp.innerHTML = (S.on ? Math.round(env * 100) : 0) + '<small>%</small>';
      if (ht) ht.textContent = S.on ? (TH_FX.peakFx > 0.2 ? '限界突破 ♥♥♥' : (modeById(S.mode).name + ' ♥ ' + STAGES[S.stage - 1].name)) : '待机 ♥';
      var san = Math.max(0, Math.round(100 - S.aro - TH_FX.rubHeat * 10));
      var ple = Math.min(100, Math.round(S.aro + TH_FX.rubHeat * 8));
      var sBar = $('#th-san'), sVal = $('#th-san-v'), pBar = $('#th-ple'), pVal = $('#th-ple-v');
      if (sBar) sBar.style.width = san + '%';
      if (sVal) sVal.textContent = san + '%';
      if (pBar) pBar.style.width = ple + '%';
      if (pVal) pVal.textContent = ple >= 96 ? 'MAX!' : (ple + '%');
      var nowWall = Date.now();
      if (S.on && nowWall - TH_FX.lastSfx > (1750 - aro01 * 900)) {
        TH_FX.lastSfx = nowWall;
        thSpawnSfx(aro01 < 0.35 ? 'low' : (aro01 < 0.75 ? 'mid' : 'high'));
      }
    } else if (th === 'device' || th === 'pink') {
      var isPinkDev = (th === 'pink');
      thSyncDevSvg();
      var dc = TH_FX.cvs.dev;
      if (dc && dc.w) {
        dc.ctx.clearRect(0, 0, dc.w, dc.h);
        var dcx = dc.w / 2, dcy = dc.h / 2;
        if (S.on && env > 0.32 && ts - TH_FX.lastDevWave > (440 - (f / 16) * 260)) {
          TH_FX.lastDevWave = ts;
          TH_FX.devWaves.push({ r: 24, a: 0.52 + env * 0.34 });
        }
        var wRgb = isPinkDev
          ? (userT ? '184,31,77' : '229,72,143')
          : (userT ? '240,86,120' : '255,104,168');
        var stepR = (148 + env * 82) * fxDt;
        var fadeA = Math.pow(0.02, fxDt);
        for (var di = TH_FX.devWaves.length - 1; di >= 0; di--) {
          var dw = TH_FX.devWaves[di]; dw.r += stepR; dw.a *= fadeA;
          if (dw.a < 0.02 || dw.r > dc.w * 0.48) { TH_FX.devWaves.splice(di, 1); continue; }
          dc.ctx.strokeStyle = 'rgba(' + wRgb + ',' + dw.a.toFixed(3) + ')';
          dc.ctx.lineWidth = isPinkDev ? 2.1 : 1.9;
          dc.ctx.beginPath(); dc.ctx.arc(dcx, dcy, dw.r, 0, Math.PI * 2); dc.ctx.stroke();
        }
      }
      var wrap = $('#th-dev-svg');
      if (wrap) {
        if (S.on) {
          var vib = 0.7 + env * 3.0 + (TH_FX.pressed ? 1.4 : 0) + TH_FX.peakFx * 2.2;
          var vx = Math.sin(t * (26 + f * 3.0)) * vib;
          var vy = Math.cos(t * (22 + f * 2.6)) * vib * 0.7;
          var vr = Math.sin(t * (16 + f * 1.8)) * vib * 0.5;
          wrap.style.transform = 'translate(' + vx.toFixed(2) + 'px,' + vy.toFixed(2) + 'px) rotate(' + vr.toFixed(2) + 'deg) scale(' + (1 + env * 0.05).toFixed(3) + ')';
        } else if (TH_FX.rubHeat > 0.02) {
          wrap.style.transform = 'scale(' + (1 + TH_FX.rubHeat * 0.035).toFixed(3) + ')';
        } else {
          wrap.style.transform = '';
        }
        var coats = wrap.querySelectorAll('.hot-coat');
        var hcOp = S.on ? clamp(env * 0.72 + aro01 * 0.25, 0.1, 0.96).toFixed(2) : '0';
        for (var ci = 0; ci < coats.length; ci++) coats[ci].setAttribute('opacity', hcOp);
      }
      var dp = $('#th-dev-pct'), dm = $('#th-dev-meta');
      if (dp) dp.innerHTML = (S.on ? Math.round(env * 100) : 0) + '<small>%</small>';
      if (dm) dm.textContent = devOf().name + ' · ' + (S.on ? (f.toFixed(1) + ' Hz ' + (TH_FX.pressed ? '按压加压中' : '发烫微颤')) : '待机');
    }
  }

  function fitCanvas() {
    var r = waveCv.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    waveCv.width = Math.max(10, Math.round(r.width * dpr));
    waveCv.height = Math.max(10, Math.round(r.height * dpr));
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    TH_FX.cvs.heart = thSizeCv('#th-heart-cv');
    TH_FX.cvs.dev = thSizeCv('#th-dev-cv');
  }

  function drawWave() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = waveCv.width / dpr;
    var h = waveCv.height / dpr;
    wctx.clearRect(0, 0, w, h);
    var n = hist.length;
    if (n < 2) return;
    var stepX = w / (HIST_MAX - 1);
    var x0 = w - (n - 1) * stepX;
    var th = S.uiTheme || 'minimal';

    if (th === 'minimal') {
      function pathAt(mul, offset) {
        wctx.beginPath();
        for (var i = 0; i < n; i++) {
          var v = hist[i] * mul;
          var y = h - 4 - v * (h - 10) + offset;
          var x = x0 + i * stepX;
          if (i === 0) wctx.moveTo(x, y); else wctx.lineTo(x, y);
        }
      }
      pathAt(1, 0);
      wctx.lineTo(w, h); wctx.lineTo(Math.max(x0, 0), h); wctx.closePath();
      var g = wctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(' + HOT_RGB + ',.34)');
      g.addColorStop(1, 'rgba(' + HOT_RGB + ',0)');
      wctx.fillStyle = g; wctx.fill();
      pathAt(1, 0);
      wctx.strokeStyle = S.on ? 'rgba(' + HOT_RGB_2 + ',.95)' : 'rgba(232,214,236,.20)';
      wctx.lineWidth = 1.6; wctx.lineJoin = 'round'; wctx.stroke();
      pathAt(0.62, -3);
      wctx.strokeStyle = 'rgba(' + CYAN_RGB + ',.35)';
      wctx.lineWidth = 1; wctx.stroke();
      return;
    }

    // 非简约主题：平滑贝塞尔流体丝缎液波 + 波峰光珠（拟声词附飘升爱心；粉白微震适配白底糖果粉波）
    var isSfx = (th === 'sfx'), isPink = (th === 'pink');
    var rgb = isPink
      ? (S.target === 'user' ? '184,31,77' : '229,72,143')
      : (isSfx ? '255,84,162' : (S.target === 'user' ? '236,74,108' : '236,78,136'));
    function traceSmooth(mul, yOff) {
      wctx.beginPath();
      var px0 = x0, py0 = h - 8 - hist[0] * mul * (h - 20) + yOff;
      wctx.moveTo(px0, py0);
      for (var i = 1; i < n - 1; i++) {
        var xi = x0 + i * stepX, yi = h - 8 - hist[i] * mul * (h - 20) + yOff;
        var xj = x0 + (i + 1) * stepX, yj = h - 8 - hist[i + 1] * mul * (h - 20) + yOff;
        wctx.quadraticCurveTo(xi, yi, (xi + xj) / 2, (yi + yj) / 2);
      }
      wctx.lineTo(x0 + (n - 1) * stepX, h - 8 - hist[n - 1] * mul * (h - 20) + yOff);
    }
    traceSmooth(1, 0);
    wctx.lineTo(w, h); wctx.lineTo(Math.max(x0, 0), h); wctx.closePath();
    var fg = wctx.createLinearGradient(0, 8, 0, h);
    fg.addColorStop(0, 'rgba(' + rgb + ',' + (S.on ? (isPink ? '.34' : (isSfx ? '.52' : '.42')) : '.12') + ')');
    fg.addColorStop(1, 'rgba(' + rgb + ',0)');
    wctx.fillStyle = fg; wctx.fill();
    traceSmooth(0.72, -3);
    wctx.strokeStyle = 'rgba(' + rgb + ',' + (S.on ? (isPink ? '.36' : '.48') : '.18') + ')';
    wctx.lineWidth = isSfx ? 2.6 : 2.1; wctx.stroke();
    if (!isSfx && !isPink) {
      traceSmooth(0.46, -5);
      wctx.strokeStyle = 'rgba(' + CYAN_RGB + ',.38)';
      wctx.lineWidth = 1; wctx.stroke();
    }
    traceSmooth(1, 0);
    wctx.save();
    wctx.shadowColor = 'rgba(' + rgb + ',' + (S.on ? (isPink ? '.38' : '.9') : '.15') + ')';
    wctx.shadowBlur = S.on ? (isPink ? 6 : 10) : 0;
    wctx.strokeStyle = S.on
      ? (isPink ? ('rgb(' + rgb + ')') : (isSfx ? '#fff0f8' : 'rgba(255,216,230,.96)'))
      : (isPink ? 'rgba(' + rgb + ',.28)' : 'rgba(232,214,236,.22)');
    wctx.lineWidth = isSfx ? 2.5 : (isPink ? 2.4 : 2.1); wctx.stroke();
    wctx.restore();
    if (S.on && !isSfx) {
      var lx = w - 10, ly = h - 8 - hist[n - 1] * (h - 20);
      var pg = wctx.createRadialGradient(lx, ly, 0.5, lx, ly, 10);
      pg.addColorStop(0, isPink ? ('rgb(' + rgb + ')') : '#fff7f2');
      pg.addColorStop(0.45, 'rgba(' + rgb + ',.75)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      wctx.fillStyle = pg; wctx.beginPath(); wctx.arc(lx, ly, 10, 0, Math.PI * 2); wctx.fill();
    }
    if (S.on && isSfx) {
      if (Math.random() < (0.07 + (S.aro / 100) * 0.14) && TH_FX.floatHearts.length < 10) {
        var hi = Math.floor(n * (0.2 + Math.random() * 0.72));
        TH_FX.floatHearts.push({ x: x0 + hi * stepX, y: h - 10 - hist[hi] * (h - 20), vy: 0.35 + Math.random() * 0.3, s: 8 + Math.random() * 5, a: 0.88 });
      }
      wctx.textAlign = 'center';
      for (var fi = TH_FX.floatHearts.length - 1; fi >= 0; fi--) {
        var fh = TH_FX.floatHearts[fi]; fh.y -= fh.vy; fh.a *= 0.97;
        if (fh.a < 0.04 || fh.y < 6) { TH_FX.floatHearts.splice(fi, 1); continue; }
        wctx.font = Math.round(fh.s) + 'px sans-serif';
        wctx.fillStyle = 'rgba(255,156,208,' + fh.a.toFixed(3) + ')';
        wctx.fillText('♥', fh.x, fh.y);
      }
    }
  }

  function render() {
    var f = hz(), p = pow01();
    // 圆环
    var C1 = 2 * Math.PI * 52, C2 = 2 * Math.PI * 43;
    var v1 = S.on ? (0.18 + 0.82 * S.env) : 0;
    var v2 = S.aro / 100;
    ring1.setAttribute('stroke-dasharray', (C1 * clamp(v1, 0, 1)).toFixed(1) + ' ' + C1.toFixed(1));
    ring2.setAttribute('stroke-dasharray', (C2 * clamp(v2, 0, 1)).toFixed(1) + ' ' + C2.toFixed(1));
    ringEl.classList.toggle('off', !S.on);

    var shown = S.on ? Math.round(S.env * 100) : 0;
    var bigHtml = shown + '<small>%</small>';
    if (bigHtml !== LAST_RENDER_BIG) { LAST_RENDER_BIG = bigHtml; big.innerHTML = bigHtml; }
    sub.textContent = f.toFixed(1) + ' Hz';
    mtag.textContent = S.on ? modeById(S.mode).name : '待机';

    aroEl.textContent = Math.round(S.aro);
    var frozenNow = S.on && (HOLD || BUSY) && S.freezeOnGen;
    stageName.textContent = (frozenNow ? '⏸ ' : '') + '第 ' + S.stage + ' 阶段 · ' + STAGES[S.stage - 1].name
      + (S.hi ? ' · 已满' : (S.hold ? '' : ' · 累积已停'));
    var fm = $('#full-mark');
    if (fm) fm.hidden = !S.hi;
    paintModeLocks();
    paintHold();
    var tip = $('#freeze-tip');
    if (tip) tip.hidden = !frozenNow;
    for (var i = 0; i < phaseEls.length; i++) {
      var ph = phaseEls[i];
      var lo = STAGES[i].at;
      var hi = (i + 1 < STAGES.length) ? STAGES[i + 1].at : 100;
      var v = clamp((S.aro - lo) / (hi - lo), 0, 1);
      ph.firstElementChild.style.width = (v * 100) + '%';
      ph.classList.toggle('done', v >= 1);
    }
    // 圆环呼吸
    if (ringPulse > 0) {
      ringPulse = Math.max(0, ringPulse - 0.08);
      ringEl.style.transform = 'scale(' + (1 + ringPulse * 0.014) + ')';
    }
    var fvHtml = f.toFixed(1) + '<em>Hz</em>';
    if (fvHtml !== LAST_RENDER_FV) { LAST_RENDER_FV = fvHtml; $('#fv').innerHTML = fvHtml; }
    var pvHtml = S.pow + '<em>%</em>';
    if (pvHtml !== LAST_RENDER_PV) { LAST_RENDER_PV = pvHtml; $('#pv').innerHTML = pvHtml; }
    var dvHtml = (S.limit === 0 ? '∞' : S.limit) + '<em>' + (S.limit === 0 ? '' : '分') + '</em>';
    if (dvHtml !== LAST_RENDER_DV) { LAST_RENDER_DV = dvHtml; $('#dv').innerHTML = dvHtml; }
    var ps = $('#param-state');
    if (ps) ps.textContent = S.on ? '' : '未启动 · 调整只是预置';
    var nowMs = Date.now();
    if (nowMs - lastStatePaint > 800 && !$('#v-config').hidden) {
      lastStatePaint = nowMs;
      $('#state-box').value = stateText(true);
    }
    // 遥控器在 TA 手里时，这个键不是"开关"，只是"催 TA 一次"
    var userT = (S.target === 'user');
    $('#power').textContent = userT ? (S.on ? '再催一次' : '催 TA 一次') : (S.on ? '停 止' : '启 动');
    $('#power').classList.toggle('stop', S.on && !userT);
    renderThemeFx();
  }

  function paintSlider(el) {
    var pct = ((+el.value - +el.min) / (+el.max - +el.min)) * 100;
    el.style.setProperty('--p', pct + '%');
  }

  /* =========================================================
   * 6. 主循环
   * ======================================================= */
  var raf = 0, lastTs = 0, lastSync = 0, lastDraw = 0, lastPhys = 0;

  // 物理推进与绘制分离：界面被折叠、iframe 不可见或浏览器暂停 rAF 时，
  // 定时器仍能维持装置运行，不会出现"启动了但数值不动"。
  function physics(dt) {
    if (S.on) {
      // clock 驱动波形与包络，一直在走；t 是剧情时间，AI 生成期间可以冻结。
      // LLM 出字慢，若生成期间继续累积，回复落地时状态早就变了，
      // 表现为"换阶段"和"回复"撞在同一时刻。
      S.clock += dt;
      var m = modeById(S.mode);
      S.env = m.env(S.clock, { pow: pow01(), hz: hz(), phase: S.clock * 0.37 });

      var frozen = (HOLD || BUSY) && S.freezeOnGen;
      if (!frozen) {
        S.t += dt;

        // 累积：强度与频率共同决定，模式有增益差。
        // 再乘两道系数 —— slow 是冲刺后的减速，「贴上」开关关着时 pushAro 直接不放行。
        var rate = (0.075 * pow01() + 0.055 * Math.pow(S.freq / 100, 0.8)) * m.gain * (S.gain / 100) * (S.slow || 1);
        pushAro(rate * dt * 6.2);

        var st = stageOf(S.aro);
        if (st !== S.stage) {
          var up = st > S.stage;
          S.stage = st;
          S.lastEvent = '进入第 ' + st + ' 阶段 · ' + STAGES[st - 1].name;
          // 冲刺模式是一次性直冲，阶段会被瞬间跨过好几级；
          // 逐级触发生成只会把它切成一段段冻结，所以这一档不响应阶段跃迁。
          if (up && !m.oneShot) {
            if (S.stageForce && S.auto) react('stage');
            toast('进入第 ' + st + ' 阶段 · ' + STAGES[st - 1].name);
          }
        }

        // 阶段值一变就刷模式锁定状态（内部有签名比较，同值直接返回，不做无谓的 DOM 操作）
        paintModeLocks();

        /* 阶段值满了：不再自动轮回，改成一道锁。
           以前这里是"pop 一次 → 归零 → 继续爬"，无限循环；
           现在满值停下来，由玩家按「临界」或「冲刺」决定往哪走。
           满值只触发一次（用 !S.hi 挡重复）。 */
        if (S.aro >= 99.5 && !S.hi) {
          S.aro = 100;
          S.stage = 5;
          enterHi();
          paintModeLocks();
          // 冲刺模式到顶视为"这一轮冲完了"：阶段值重来并放慢，装置交给玩家决定收不收
          if (m.oneShot) {
            HAP.fire(S.env, hz());
            applyDashSlow();
            return;
          }
          HAP.burst();
          thTriggerPeakFx();
          S.peak++;
          S.lastEvent = '第 ' + S.peak + ' 次临界爆发（阶段值已满，临界与冲刺已解锁）';
          react('peak');
        }
        // 满值期间掉下来（被玩家按了临界/冲刺之外的路径改过）就解锁，允许重新累积
        if (S.hi && S.aro < 99) { S.hi = false; paintModeLocks(); }

        // 限时到点自动停
        if (S.limit > 0 && S.t >= S.limit * 60) stop('限时结束');
      }

      HAP.fire(S.env, hz());
      AUD.update(S.env, hz());
      VOC.tick(S.env);      // 振动音与 TTS 输出在这条链上统一同步
    } else {
      S.env = 0;
      VOC.tick(0);          // 装置停了也要调一次，交给它自己收干净
    }
  }

  function paint() {
    var now = performance.now();
    if (now - lastDraw < 32) {
      if (S.on || thFxActive()) renderThemeFx();
      return;
    }
    lastDraw = now;
    hist.push(S.on ? S.env : 0);
    if (hist.length > HIST_MAX) hist.shift();
    drawWave();
    render();
  }

  function step() {
    var now = performance.now();
    var dt = lastPhys ? Math.min((now - lastPhys) / 1000, 0.5) : 0;
    lastPhys = now;
    physics(dt);
    paint();
    // 变量同步（5 秒一次，差量写入）
    if (now - lastSync > 5000) {
      lastSync = now;
      if (S.on) syncVars(true);
    }
  }

  // 省电：装置关着且无瞬态点击涟漪时，物理层只会把 env 归零，没必要 60 帧地画。
  // rAF 在装置运行或点击涟漪扩散期间保持满帧，动画播完自动回落到 ~4Hz 心跳。
  var lastIdle = 0;
  function loop(ts) {
    raf = (S.on || thFxActive()) ? requestAnimationFrame(loop) : 0;
    step();
  }
  function wakeLoop() {
    TH_FX.lastFxTs = 0;
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function heartbeat() {
    if (S.on || thFxActive()) { if (!raf) wakeLoop(); step(); return; }
    var now = performance.now();
    if (now - lastIdle < 250) return;
    lastIdle = now;
    step();
  }

  /* =========================================================
   * 7. 与角色交互
   * ======================================================= */
  /* forVar：写进聊天变量 toy_state 的那一份。它会被常驻世界书「② 实时状态」每一轮都带上，
     所以不能带「附一句心声」的输出要求 —— 否则玩家正常聊天、装置都没碰，AI 也每条回复都附一行
     <TOY>心声=…</TOY>（普通回复不经过面板，这行也没人剥，还会被后面的回复照抄）。
     心声只在面板发起的那一轮要（注入 / 面板内生成），那几处调用不传 forVar。 */
  function stateText(forVar) {
    var m = modeById(S.mode);
    var sn = STAGES[S.stage - 1].name;
    var L = [];
    var cn = charName();
    var selfT = (S.target === 'self');
    var wn = wearerName();    // 装置戴在谁身上：char 档是 cn，另两档是玩家
    var hn = holderName();    // 遥控器在谁手里：user 档是 cn，另两档是玩家
    var dv = devOf();
    var suck = (S.dev === 'suck');
    var rushJust = (S.stopReason && S.stopReason.indexOf('冲刺') === 0)
      || (S.lastEvent && S.lastEvent.indexOf('冲刺完成') === 0);

    // 1) 写入 toy_state 且装置停机待机时，输出超精简版本（~110-210 字），
    //    既避免给模型塞上千字无效规则，也大幅降低第三方快照插件的变量体积。
    if (forVar && !S.on) {
      L.push('【TOY·LINK 装置 · 实时状态】');
      if (S.target === 'user') L.push('归属：装置戴在【玩家】身上，遥控器在【' + cn + '】手里。');
      else if (selfT) L.push('归属：装置与遥控器都在【玩家】自己手里，无人操控。');
      else L.push('归属：装置戴在【' + cn + '】身上，遥控器在【玩家】手里。');
      if (!S.stopReason) {
        L.push('运行状态：已停止（待机，未运行）');
        L.push('要求：装置此刻未运行，已解除实时场景锁定，完全按角色卡原节奏自由推进与跨时段跳跃，不要无中生有写正在震动。');
        return L.join('\n');
      }
      L.push('运行状态：已停止（' + S.stopReason + '）｜最后阶段：第 ' + S.stage + ' 阶段·' + sn
        + '（累积 ' + Math.round(S.aro) + '/100，累计临界 ' + S.peak + ' 次）');
      if (S.actions.length) {
        L.push(hn + '刚刚的操作：' + S.actions.join('；'));
      }
      if (rushJust) {
        L.push(S.explicit
          ? '▲ ' + wn + ' 刚被冲刺推到顶点，本轮写到达瞬间、脱力与余韵，随后自然衔接剧情。'
          : '▲ 忍耐档：' + wn + ' 刚被冲刺逼到装不住的那一下，写失神、脱力与狼狈收拾，不写体内过程。');
      } else {
        L.push('要求：装置此刻已停机，已解除实时场景锁定，若刚停下可留一笔余韵与缓神，随后按原节奏自由推进与跨时段，不要再写新的震动。');
      }
      return L.join('\n');
    }

    // 2) 运行中（或无世界书时的完整注入）：紧凑高频信息 + 当前模式手感 + 持续贯穿锚点
    L.push('【TOY·LINK 装置 · 实时状态】');
    if (S.target === 'user') {
      L.push('归属：装置戴在【玩家】身上，遥控器在【' + cn + '】手里。被刺激的是玩家而非 ' + cn + '；写 ' + cn + ' 的操控、神情台词与玩家外在反应，不替玩家写内心和台词。');
    } else if (selfT) {
      L.push('归属：装置与遥控器都在【玩家】自己手里，无人操控、无人知晓。不要安排 ' + cn + ' 或旁人拿遥控器或发现装置；' + cn + ' 若为旁白/世界/系统则用旁白视角写。');
    } else {
      L.push('归属：装置戴在【' + cn + '】身上，【玩家】身上没有装置、只握着遥控器。被刺激并出现身体反应的是 ' + cn + ' 而非玩家；若前文曾写反直接改回，无需解释。');
    }
    L.push('装置形态：' + dv.name + '（' + dv.desc.replace(/ ?__WEARER__ ?/g, wn) + '）｜要点：' + dv.tip);
    L.push('运行状态：' + (S.on ? '运行中（装置此刻持续贴身工作）' : '已停止（' + (S.stopReason || '已关闭') + '）'));
    L.push('当前模式：' + m.name + '（' + (MODE_FEEL[S.mode] || m.desc) + '）｜频率：' + hz().toFixed(1) + ' Hz｜强度：' + S.pow + '%');
    L.push('已持续：' + fmtTime(S.t) + (S.limit > 0 ? '｜限时：' + S.limit + ' 分钟' : '')
      + '｜阶段：第 ' + S.stage + ' 阶段·' + sn + '（累积 ' + Math.round(S.aro) + '/100，累计临界 ' + S.peak + ' 次）');
    if (S.hi) {
      L.push('▲ 累积已满格：' + wn + ' 停在顶点边缘被反复磨着，不要写“数值继续攀升”；下一步只能由操作方触发「临界」或「冲刺」。');
    } else if (!S.hold) {
      L.push('▲ 装置已暂离身体：刺激停下、累积冻结，可写余韵或忽然空落的难耐，不要写装置还在身上震。');
    }
    if (rushJust) {
      L.push(S.explicit
        ? '▲ ' + wn + ' 刚被冲刺模式一路推到顶点：本轮写高潮本身、脱力痉挛、眼泪与余韵，不要写慢慢累积。'
        : '▲ 忍耐档：' + wn + ' 刚被冲刺逼到装不住的那一下，只写半句断话、滑脱、失声与收拾，不写体内过程。');
    }
    if (S.lastEvent) L.push('最近变化：' + S.lastEvent);
    if (S.lastActionNote) L.push(cn + ' 上轮意图：' + S.lastActionNote + '（继续保持方向）');
    if (S.actions.length) {
      L.push(hn + '刚刚的操作：');
      for (var k = 0; k < S.actions.length; k++) L.push('  ' + (k + 1) + '. ' + S.actions[k]);
      L.push('· 开头用一两句简短交代上述操作，再展开身体反应与剧情推进' + (selfT ? '，不要替玩家说完整台词。' : '，不要替玩家说话或做决定。'));
    }
    if (S.on) {
      L.push('▲ 锁定实时场景 × 全程贯穿（最高优先级）：');
      L.push('  1. 装置此刻正贴身运行中，本轮必须停留在【当前实时场景与连续时段（几分钟至半小时内）】，严禁中途跳过数小时或切到第二天（若预设含“跳过无聊时间/直接切镜”规则，装置运行期间须暂时压后，等状态变为「已停止」再跨时段）。');
      L.push('  2. 保留角色卡原有文风与排版标签，若预设含规划/思考步骤请先锁定「不跳时间 + 全篇贯穿」，让「' + m.name + '」体感与第 ' + S.stage + ' 阶段反应从正文开头、中段一直延续到结尾最后一段，绝不写到一半失忆或虎头蛇尾。');
    } else {
      L.push('▲ 装置已停止：已解除实时场景锁定，可写余韵与恢复，随后按正常剧情自由推进，不要写新的震动。'
        + (S.stopReason ? '停止原因：' + S.stopReason + '，按此原因写。' : ''));
    }
    if (!S.explicit) {
      L.push('· 尺度【忍耐·假装镇定】：只写外部可观察的表现（呼吸、姿态、抓握、碎句、失手），不写体内感觉、液体或“高潮/受不了”结论句。');
    } else {
      L.push('· 身体【' + (S.body === 'male'
        ? '男性：顶点是一次性释放、有不应期，不要写连续高潮'
        : '女性：无不应期，回落后更敏感可接续下一波') + '】；禁出戏词与复述数字。');
    }
    L.push(suck
      ? '· 它是吸不是震也不是敲：写抽吸/拉扯/含住又松开，禁写震/嗡/麻及砰咚啪砸捶，几乎无声。'
      : '· 它是震不是敲：写麻/酥/酸/发胀，禁写砰咚啪等撞击声与砸捶碾等动作，几乎无声。');
    if (!forVar) {
      L.push('');
      L.push('【文末另起一行附一句心声（正文严禁提及或解释）】');
      L.push(selfT
        ? '<TOY>心声=玩家此刻心里真正压不住的念头</TOY>（25字以内，无引号无句号）'
        : '<TOY>心声=' + cn + '此刻心里真正的想法</TOY>（25字以内，口是心非时写实话，无引号无句号）');
    }
    return L.join('\n');
  }

  /* 判断当前角色卡是否已装配脚本管理的装置世界书（若已装配，世界书 ② 已读取 toy_state，
     面板触发的临时注入无需重复倾倒整份完整状态，改发轻量增量提示以省 token 并防双重冲突）。 */
  function isWbBoundNow() {
    var st = inspectMountStatus();
    return !st.demo && st.bound && st.inLib;
  }

  function deltaStatePrompt() {
    var m = modeById(S.mode);
    var sn = STAGES[S.stage - 1].name;
    var cn = charName();
    var hn = holderName();
    var selfT = (S.target === 'self');
    var L = [];
    L.push('【TOY·LINK 本轮指令（完整状态见上方装置实时状态）】');
    L.push('当前：' + (S.on
      ? '运行中 · ' + m.name + ' · ' + hz().toFixed(1) + ' Hz · 强度 ' + S.pow + '% · 第 ' + S.stage + ' 阶段(' + sn + ')'
      : '已停止（' + (S.stopReason || '待机') + '）'));
    if (S.actions.length) {
      L.push(hn + '刚刚的操作：');
      for (var k = 0; k < S.actions.length; k++) L.push('  ' + (k + 1) + '. ' + S.actions[k]);
      L.push('· 回复开头用一两句简短交代上述操作，再自然衔接到反应与剧情。');
    }
    if (S.on) {
      L.push('· 提醒：装置正持续运行，本轮请锁定当前实时场景（严禁中途跳到几小时后或第二天），把「' + m.name + '」第 ' + S.stage + ' 阶段体感从开头一直贯穿到正文结尾最后一段，不要写到一半失忆。');
    }
    L.push('【文末另起一行附一句心声（正文严禁提及或解释）】');
    L.push(selfT
      ? '<TOY>心声=玩家此刻心里真正压不住的念头</TOY>（25字以内，无引号无句号）'
      : '<TOY>心声=' + cn + '此刻心里真正的想法</TOY>（25字以内，口是心非时写实话，无引号无句号）');
    return L.join('\n');
  }

  /* 「自动反应」默认关闭。老存档里的 true 是旧默认塞进去的，不算用户选择 ——
     AUTO_SET_STAMP 记下"用户开始自己管这个开关"的版本，早于 AUTO_DEFAULT_FROM 的值一律不认。 */
  var AUTO_DEFAULT_FROM = '1.13.30';
  var AUTO_SET_STAMP = '';

  var LAST_VARS_SIG = '';
  function syncVars(reactive) {
    if (!BRIDGE.ready) return false;
    // 当前卡已手动拔出清理时，后台自动同步静默跳过，避免再次污染聊天变量；手动点「立即同步」不受限
    if (reactive && isCardOptOut()) return false;
    var m = modeById(S.mode);
    var payload = {
      toy_on: S.on ? 'on' : 'off',
      toy_mode: S.mode,
      toy_mode_name: m.name,
      toy_freq: S.freq,
      toy_hz: hz().toFixed(1),
      toy_intensity: S.pow,
      toy_elapsed: fmtTime(S.t),
      toy_elapsed_sec: Math.round(S.t),
      toy_stage: S.stage,
      toy_stage_name: STAGES[S.stage - 1].name,
      toy_arousal: Math.round(S.aro),
      toy_peak: S.peak,
      toy_limit: S.limit,
      // 阶段值满不满 / 还涨不涨 —— AI 得知道现在是不是"顶到头了"，不然会继续写"一路往上"
      toy_full: S.hi ? 'on' : 'off',
      toy_hold: S.hold ? 'on' : 'off',
      toy_slow: Math.round((S.slow || 1) * 100),
      toy_last_event: S.lastEvent,
      toy_state: stateText(true)
    };
    var sig = JSON.stringify(payload);
    if (sig === LAST_VARS_SIG) return true;          // 无变化就不打扰酒馆
    LAST_VARS_SIG = sig;
    var ok = BRIDGE.setVars(payload, 'chat');
    if (ok && !reactive) toast('状态已同步到酒馆变量');
    return ok;
  }

  function injectOnce() {
    if (!S.inject || !BRIDGE.ready) return null;
    return BRIDGE.inject([{
      id: 'toy_state_sync',
      position: 'in_chat',
      depth: 0,
      role: 'system',
      content: isWbBoundNow() ? deltaStatePrompt() : stateText(false),
      should_scan: true
    }], { once: true });
  }

  function react(kind, force, said) {
    if (!S.auto && !force) return;

    // 装置没在运行时调参数只是预设置，不叫 AI 说话。
    // 预置的动作会留在动作序列里，等按下启动键时一起交代给 AI。
    var paramEvent = (kind === 'mode' || kind === 'freq' || kind === 'power');
    if (paramEvent && !S.on) return;

    if (BRIDGE.ready === false) { fakeReact(kind); return; }
    var now = Date.now();
    // 启停与手动冲击是即时动作，不受冷却约束；求人停下更不该等冷却
    var hard = (kind === 'manual' || kind === 'burst' || kind === 'start' || kind === 'stop'
      || kind === 'beg' || (kind === 'stage' && S.stageForce));
    if (!force && !hard && now - LAST_REACT < S.cd * 1000) {
      // 冷却期间的操作不丢弃：记下来，冷却一结束用最新状态补触发一次。
      // 连续调几个参数只会补一次，动作序列会把它们一起带过去。
      PEND_KIND = kind;
      clearTimeout(PEND_TIMER);
      PEND_TIMER = setTimeout(function () {
        var k = PEND_KIND;
        PEND_KIND = null;
        if (k) react(k);
      }, Math.max(600, S.cd * 1000 - (now - LAST_REACT) + 200));
      return;
    }
    LAST_REACT = now;

    syncVars(true);
    pushMsg('sys', kindLabel(kind));

    if (S.drive === 'inner') {
      innerGenerate(said);
    } else {
      floorTrigger(said);
    }
  }

  function kindLabel(kind) {
    switch (kind) {
      case 'mode': return '切换模式 → ' + modeById(S.mode).name;
      case 'freq': return '频率调整 → ' + hz().toFixed(1) + ' Hz';
      case 'power': return '强度调整 → ' + S.pow + '%';
      case 'stage': return '阶段跃迁 → 第 ' + S.stage + ' 阶段 · ' + STAGES[S.stage - 1].name;
      case 'peak': return '临界爆发';
      case 'start': return '装置启动';
      case 'stop': return '装置停止' + (S.stopReason ? '（' + S.stopReason + '）' : '');
      case 'manual': return '手动触发';
      case 'burst': return '冲击键';
      case 'beg': return '开口请求 ' + charName() + ' 停下（第 ' + S.beg + ' 次）';
      default: return '状态同步';
    }
  }

  /* =========================================================
   * 世界书自管理
   * 把上面那套通用设定写进一本世界书，并挂到当前角色卡，
   * 这样脚本装到任何角色卡上都能直接用，不必另外导世界书。
   * 两条安全线：不覆盖用户自己的同名世界书；不抢角色卡的主世界书。
   * ======================================================= */
  function wbEntriesForTavern() {
    var useUser = (S.target === 'user');
    var useSelf = (S.target === 'self');
    var useMale = (S.body === 'male');
    var usePlain = !S.explicit;   // 忍耐 · 假装镇定：只写外部可观察的表现
    var wearerMacro = (S.target === 'char') ? '{{char}}' : '{{user}}';
    var holderMacro = useUser ? '{{char}}' : '{{user}}';
    var vSrc = (S.voiceSrc === 'ai' || S.voiceSrc === 'lib') ? S.voiceSrc : 'body';
    var needBodyVoice = (S.voice === 'tts' || S.voice === 'both') && vSrc === 'body';
    var altMap = useUser ? WB_ENTRIES_ALT : (useSelf ? WB_ENTRIES_ALT_SELF : null);
    // 装置形态：描述句里的主语按作用对象换（char 档戴在 {{char}} 身上，另两档戴在 {{user}} 身上）
    var dev = devOf();
    var devDesc = dev.desc.split('__WEARER__').join(wearerMacro);
    var vibeNote = (S.dev === 'suck') ? WB_SUCK_NOTE : WB_VIBE_NOTE;
    var devFeel = ['【装置形态 · ' + dev.name + ' 怎么写】']
      .concat(usePlain ? ['（忍耐档：下面只取看得见的部分——动作、姿态、被打断的地方；体内的感觉照样不写。）'] : [])
      .concat(dev.feel).join('\n');
    var list = WB_ENTRIES.map(function (e) {
      var alt = altMap && altMap[e.name];
      var src = alt || e;
      var content = src.content;
      var keys = e.keys || [];
      // 描写尺度优先于身体版本：忍耐档下男女各有一版外部表现与临界条目（消除男性不应期矛盾）
      if (usePlain && e.name === '⑧ 临界与停机（关键词触发）') {
        content = useMale ? WB_PEAK_PLAIN_M : WB_PEAK_PLAIN;
      } else if (usePlain && e.name === '⑪ 感受链怎么写（常驻）') {
        content = WB_CHAIN_PLAIN;
      } else if (e.name === '④ 强度档位 × 身体反应（常驻）') {
        content = usePlain
          ? (useMale ? WB_BODY_PLAIN_M : WB_BODY_PLAIN_F)
          : (useMale ? WB_BODY_MALE : content);
      } else if (usePlain && WB_PLAIN_ADDON[e.name]) {
        content = content + '\n' + WB_PLAIN_ADDON[e.name];
      }
      // 仅在开启 TTS 且台词来源为正文对白时，才追加 4-6 句「」对白约定，平时不干预角色卡文风
      if (needBodyVoice && e.name === '⑤ 正文写什么（常驻）') {
        content = content + '\n' + WB_VOICE_DIALOGUE_ADDON;
      }
      // 装置形态：①③ 的描述句、⑨ 末尾的「震还是吸」、⑪ 末尾追加一段写法、③ 的触发词
      content = content.split('__DEV__').join(devDesc).split('__VIBE__').join(vibeNote);
      if (e.name === '⑪ 感受链怎么写（常驻）') content = content + '\n\n' + devFeel;
      if (e.name === '③ 装置设定（关键词触发）') {
        keys = keys.concat(dev.keys.filter(function (k) { return keys.indexOf(k) < 0; }));
      }
      return {
        name: e.name,
        enabled: true,
        strategy: {
          type: e.strategy === 'selective' ? 'selective' : 'constant',
          keys: keys,
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global'
        },
        position: {
          type: e.position,
          role: e.role || 'system',
          depth: (typeof e.depth === 'number') ? e.depth : 4,
          order: (typeof e.order === 'number') ? e.order : 100
        },
        content: content,
        probability: 100,
        recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
        extra: { toylink_managed: VERSION }   // 标记：这本世界书由本脚本管理
      };
    });
    if (useUser || useSelf) {
      var x = useSelf ? WB_EXTRA_SELF : WB_EXTRA_USER;
      list.push({
        name: x.name,
        enabled: true,
        strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
        position: { type: x.position, role: x.role, depth: x.depth, order: x.order },
        content: x.content,
        probability: 100,
        recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
        extra: { toylink_managed: VERSION }
      });
    }
    // 归属条目永远排在最后（数组末尾），确保它是注入列表里最靠后、最贴近最新消息的一条
    var anchor = WB_ANCHOR;
    list.push({
      name: anchor.name,
      enabled: true,
      strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
      position: { type: anchor.position, role: anchor.role, depth: anchor.depth, order: anchor.order },
      content: useUser ? WB_ANCHOR_USER.content : (useSelf ? WB_ANCHOR_SELF.content : anchor.content),
      probability: 100,
      recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
      effect: { sticky: null, cooldown: null, delay: null },
      extra: { toylink_managed: VERSION }
    });
    // 统一展开 __WEARER__ / __HOLDER__ 占位符（先于「对方是谁」替换 {{char}}）
    list.forEach(function (it) {
      it.content = it.content.split('__WEARER__').join(wearerMacro).split('__HOLDER__').join(holderMacro);
    });
    // 「对方是谁」：填了名字就把所有 {{char}} 换成它。用 split/join 不用正则，名字里有什么符号都原样保留
    var hold = (typeof S.holder === 'string') ? S.holder.trim() : '';
    if (hold) {
      list.forEach(function (it) { it.content = it.content.split('{{char}}').join(hold); });
    }
    return list;
  }

  /* 清空聊天变量里的全部装置实时状态：拔出清理后确保 {{getvar::toy_state}} 等全为空，不留残骸 */
  function clearToyStateVars() {
    LAST_VARS_SIG = '';
    if (!BRIDGE.ready) return false;
    return BRIDGE.setVars({
      toy_on: '',
      toy_mode: '',
      toy_mode_name: '',
      toy_freq: '',
      toy_hz: '',
      toy_intensity: '',
      toy_elapsed: '',
      toy_elapsed_sec: 0,
      toy_stage: '',
      toy_stage_name: '',
      toy_arousal: 0,
      toy_peak: 0,
      toy_limit: 0,
      toy_full: '',
      toy_hold: '',
      toy_slow: 100,
      toy_last_event: '',
      toy_state: ''
    }, 'chat');
  }

  /* 实时巡检当前角色卡的装配与潜在残留世界书，供设置页顶部总控区展示 */
  function inspectMountStatus() {
    var cname = rawCharName();
    if (!BRIDGE.ready) {
      return {
        demo: true, card: cname, bound: false, inLib: false, optOut: isCardOptOut(),
        extras: [], primaryIsWb: false
      };
    }
    var listFn = th('getWorldbookNames');
    var charFn = th('getCharWorldbookNames');
    var names = [];
    try { names = (listFn && listFn()) || []; } catch (e) { names = []; }
    var cur = {};
    try { cur = (charFn && charFn('current')) || {}; } catch (e) { cur = {}; }
    var add = Array.isArray(cur.additional) ? cur.additional : [];
    var pri = cur.primary || '';
    var primaryIsWb = (pri === WB_NAME);
    var bound = primaryIsWb || add.indexOf(WB_NAME) >= 0;
    var inLib = names.indexOf(WB_NAME) >= 0;
    var extras = [];
    var allBound = (pri ? [pri] : []).concat(add);
    for (var i = 0; i < allBound.length; i++) {
      var nm = String(allBound[i] || '');
      if (nm && nm !== WB_NAME && /TOY[·\-]LINK/i.test(nm) && extras.indexOf(nm) < 0) extras.push(nm);
    }
    return {
      demo: false, card: cname, bound: bound, inLib: inLib, optOut: isCardOptOut(),
      extras: extras, primaryIsWb: primaryIsWb
    };
  }

  function paintMountStatus() {
    var tag = $('#wb-status-tag');
    var note = $('#wb-status-note');
    if (!tag || !note) return;
    var st = inspectMountStatus();
    tag.classList.remove('ok', 'off');
    if (st.demo) {
      tag.classList.add('off');
      tag.textContent = '演示模式';
      note.innerHTML = '当前未连接酒馆（离线预览）。载入酒馆后，这里会实时显示当前角色卡有没有挂世界书，并支持一键彻底清理。';
      return;
    }
    var extraWarn = st.extras.length
      ? '<br><b style="color:var(--amber)">注意：</b>检测到这张卡自带相关世界书「' + esc4(st.extras.join('」「')) + '」（非脚本管理）。若想彻底停用，还需在酒馆世界书面板里手动关闭它。'
      : '';
    var cardNameWarn = (S.target !== 'self' && !String(S.holder || '').trim() && looksLikeSystemCard(st.card))
      ? '<br><b style="color:var(--amber)">提示：</b>当前卡名「' + esc4(st.card) + '」像剧情/多人/系统卡，建议在下方「对方是谁」填入具体角色名，避免装置把卡名当成佩戴人。'
      : '';
    if (st.bound && st.inLib) {
      tag.classList.add('ok');
      tag.textContent = '已装配';
      note.innerHTML = '角色卡 <b>' + esc4(st.card) + '</b>：已挂「' + WB_NAME + '」'
        + (st.primaryIsWb ? '（主世界书）' : '（附加世界书）')
        + ' · 实时状态注入' + (S.inject ? '<b>已开</b>' : '已关')
        + '。不玩时点下方「拔出并彻底清理」即可一键停机、清变量并解绑删除。' + extraWarn + cardNameWarn;
    } else if (st.bound && !st.inLib) {
      tag.textContent = '残留绑定';
      note.innerHTML = '角色卡 <b>' + esc4(st.card) + '</b> 上还留着指向「' + WB_NAME + '」的空绑定（书本身已被删）。点「拔出并彻底清理」可把绑定摘干净，或点「装配到当前卡」重新写回。' + extraWarn + cardNameWarn;
    } else if (st.optOut) {
      tag.classList.add('off');
      tag.textContent = '已拔出清理';
      note.innerHTML = '角色卡 <b>' + esc4(st.card) + '</b>：未挂世界书，实时注入与自动维护均已关闭，切回旧聊天也不会自动长回来。想重新玩点「装配到当前卡」。' + extraWarn;
    } else if (st.extras.length) {
      tag.textContent = '卡自带联动书';
      note.innerHTML = '角色卡 <b>' + esc4(st.card) + '</b>：脚本世界书未装配，但检测到卡自带联动书。' + extraWarn + cardNameWarn;
    } else {
      tag.classList.add('off');
      tag.textContent = '未装配';
      note.innerHTML = '角色卡 <b>' + esc4(st.card) + '</b>：目前未挂「' + WB_NAME + '」（未按启动或装配前不会给卡留任何痕迹）。按「启 动」或点「装配到当前卡」后会挂上。' + cardNameWarn;
    }
  }

  /* 把装置设定写进世界书并挂到当前角色卡。

     mode 必须显式传入，避免误在未装配的角色卡上悄悄长回世界书：
       'updateOnly' —— 仅在书已存在**且当前角色卡已经绑定它**时更新内容，绝不新建也不新绑；
       'ensure'     —— 玩家按「启动」时用：没书就新建并绑；有书但当前卡没绑就补绑（不覆盖手改内容）；
       'mount'      —— 玩家点「装配到当前卡」或重开维护开关时用：新建/更新脚本管理的书并绑到当前卡。 */
  function syncWorldbook(silent, mode, onDone) {
    var doneCb = function (ok) {
      try { paintMountStatus(); } catch (e) { /* noop */ }
      if (typeof onDone === 'function') { try { onDone(ok); } catch (e) { /* noop */ } }
    };
    if (!S.manageWb || isCardOptOut() || !BRIDGE.ready) { doneCb(false); return; }
    var listFn = th('getWorldbookNames');
    var getFn = th('getWorldbook');
    var putFn = th('createOrReplaceWorldbook');
    var charFn = th('getCharWorldbookNames');
    var bindFn = th('rebindCharWorldbooks');
    if (!listFn || !putFn) {
      console.log('[TOY·LINK] 当前酒馆助手没有世界书接口，跳过自动建库');
      doneCb(false);
      return;
    }

    var isBoundNow = function () {
      if (!charFn) return false;
      try {
        var c = charFn('current') || {};
        var a = Array.isArray(c.additional) ? c.additional : [];
        return c.primary === WB_NAME || a.indexOf(WB_NAME) >= 0;
      } catch (e) { return false; }
    };

    var bind = function () {
      if (!charFn || !bindFn) { doneCb(true); return; }
      try {
        var cur = charFn('current') || {};
        var add = Array.isArray(cur.additional) ? cur.additional : [];
        if (cur.primary === WB_NAME || add.indexOf(WB_NAME) >= 0) { doneCb(true); return; }
        var done = function () {
          if (!silent) toast('装置设定已装配到当前角色卡');
          doneCb(true);
        };
        var p = bindFn('current', { primary: cur.primary || null, additional: add.concat([WB_NAME]) });
        if (p && p.then) p.then(done, function () { doneCb(false); }); else done();
      } catch (e) { doneCb(false); }
    };

    var write = function (doBind) {
      var afterWrite = doBind ? bind : function () { doneCb(true); };
      try {
        var p = putFn(WB_NAME, wbEntriesForTavern(), { render: 'none' });
        if (p && p.then) p.then(afterWrite, function () { doneCb(false); }); else afterWrite();
      } catch (e) { afterWrite(); }
    };

    var names = [];
    try { names = listFn() || []; } catch (e) { names = []; }
    var exists = names.indexOf(WB_NAME) >= 0;

    if (mode === 'updateOnly') {
      // 关键防复活线：书不在库里、或者当前这张角色卡根本没绑它，绝不动手！
      if (!exists || !isBoundNow()) {
        doneCb(false);
        return;
      }
      if (!getFn) { doneCb(false); return; }
      var checkUpd = function (wb) {
        var mine = (wb || []).some(function (e) { return e && e.extra && e.extra.toylink_managed; });
        if (mine) { write(false); return; }
        console.log('[TOY·LINK] 同名世界书非本脚本管理，跳过自动更新');
        doneCb(false);
      };
      try {
        var ru = getFn(WB_NAME);
        if (ru && ru.then) ru.then(checkUpd, function () { doneCb(false); }); else checkUpd(ru);
      } catch (e) { doneCb(false); }
      return;
    }

    if (!exists) {
      write(true);
      return;
    }

    // 书已经在了。按「启动」（ensure）时只要保证它挂到当前卡，不把内容再覆盖一遍
    if (mode === 'ensure' || mode === 'bindOnly') { bind(); return; }

    // 'mount'：只有带本脚本标记的才更新，避免覆盖用户自己的同名世界书
    if (!getFn) { bind(); return; }
    var check = function (wb) {
      var mine = (wb || []).some(function (e) { return e && e.extra && e.extra.toylink_managed; });
      if (mine) { write(true); return; }
      console.log('[TOY·LINK] 已有同名世界书但不是本脚本建的，保持原样，只做绑定');
      bind();
    };
    try {
      var r = getFn(WB_NAME);
      if (r && r.then) r.then(check, function () { doneCb(false); }); else check(r);
    } catch (e) { bind(); }
  }

  /* ---------- 卸载：把脚本留在当前卡与库里的痕迹彻底收干净 ----------
     顺序必须是先解绑（additional + 若 primary 确为脚本管理的同类书也一并解绑）、后删书。
     安全线：只删带 toylink_managed 标记的世界书；绝不碰用户自建的主世界书；
     同时检查角色卡是否自带「TOY·LINK 装置联动」等非脚本世界书并明确提醒。 */
  function uninstallClean(done) {
    var listFn = th('getWorldbookNames');
    var getFn = th('getWorldbook');
    var delFn = th('deleteWorldbook');
    var charFn = th('getCharWorldbookNames');
    var bindFn = th('rebindCharWorldbooks');
    if (!listFn || !charFn || !bindFn) {
      done('已停机并清理本地状态（当前环境无世界书接口）');
      return;
    }
    var steps = [];
    var finish = function () {
      var st = inspectMountStatus();
      if (st.extras.length) {
        steps.push('提醒：这张卡还自带「' + st.extras.join('」「') + '」，如需彻底停用请到酒馆世界书里手动关掉');
      }
      steps.push('若当前聊天前几楼已有装置剧情，新开一条对话即可彻底无痕');
      done(steps.join('；'));
    };

    var cur = null;
    try { cur = charFn('current') || {}; } catch (e) { cur = {}; steps.push('读角色卡绑定失败'); }
    var add = Array.isArray(cur.additional) ? cur.additional : [];
    var pri = cur.primary || null;
    var hasInAdd = add.indexOf(WB_NAME) >= 0;
    var hasInPri = (pri === WB_NAME);

    var names = [];
    try { names = listFn() || []; } catch (e) { names = []; }
    var inLib = names.indexOf(WB_NAME) >= 0;

    var proceed = function (isMine) {
      var dropBook = function () {
        if (!inLib) { steps.push('世界书库中无「' + WB_NAME + '」'); return finish(); }
        if (!delFn) {
          steps.push('这个环境删不了世界书，请到世界书面板里手动删除「' + WB_NAME + '」');
          return finish();
        }
        if (!isMine) {
          steps.push('库里那本「' + WB_NAME + '」不是脚本建的，保留不动');
          return finish();
        }
        var after = function (ok) {
          steps.push(ok ? '已删除世界书「' + WB_NAME + '」' : '删世界书没成功，请到世界书面板里手动删');
          finish();
        };
        try {
          var p = delFn(WB_NAME);
          if (p && p.then) p.then(after, function (e) { steps.push('删世界书失败：' + ((e && e.message) || e)); finish(); });
          else after(true);
        } catch (e) { steps.push('删世界书失败：' + ((e && e.message) || e)); finish(); }
      };

      var needUnbindPri = hasInPri && isMine;
      if (hasInPri && !isMine) {
        steps.push('主世界书「' + WB_NAME + '」非脚本建的，未改动');
      }
      if (!hasInAdd && !needUnbindPri) {
        steps.push('角色卡已无脚本绑定');
        return dropBook();
      }
      var left = add.filter(function (n) { return n !== WB_NAME; });
      var nextPri = needUnbindPri ? null : pri;
      var afterBind = function () {
        steps.push(needUnbindPri ? '已摘掉角色卡的主/附加绑定' : '已摘掉角色卡绑定');
        dropBook();
      };
      try {
        var pb = bindFn('current', { primary: nextPri, additional: left });
        if (pb && pb.then) pb.then(afterBind, function (e) { steps.push('解绑失败：' + ((e && e.message) || e)); dropBook(); });
        else afterBind();
      } catch (e) { steps.push('解绑失败：' + ((e && e.message) || e)); dropBook(); }
    };

    if (!inLib || !getFn) {
      proceed(!inLib);   // 库里已不存在时，残余空绑定视为可安全摘除
      return;
    }
    var checkMine = function (wb) {
      var mine = (wb || []).some(function (e) { return e && e.extra && e.extra.toylink_managed; });
      proceed(mine);
    };
    try {
      var r = getFn(WB_NAME);
      if (r && r.then) r.then(checkMine, function () { steps.push('读世界书失败，按保守方式仅摘附加绑定'); proceed(false); });
      else checkMine(r);
    } catch (e) { steps.push('读世界书失败'); proceed(false); }
  }

  // ---- 路线一：写入隐藏楼层 + 触发发言（回复落在酒馆聊天里） ----
  // 酒馆在生成回复期间会拒绝 /trigger，所以生成中先把请求记下来，等结束再补。
  // 注意生成结束的信号不止一个：正常结束是 generation_ended，
  // 被停止按钮打断是 generation_stopped，面板内 generate() 走的是 js_generation_*。
  var BUSY = false, PENDING = false, PENDING_TIMER = 0, BUSY_GUARD = 0;
  var BUSY_SINCE = 0, BUSY_WATCH = 0;

  /* 我们自己掌控的"剧情时间暂停"标记。
     为什么不用 BUSY：BUSY 是靠酒馆事件推出来的，事件可能被别的东西提前打断
     （比如别的生成结束、消息事件），一旦被误清，冻结就悄悄失效了。
     HOLD 只在"我们确实发起了一次生成"时打开，在它自己的回调里关闭，
     不依赖任何外部事件，所以冻结一定站得住。 */
  var HOLD = false, HOLD_GUARD = 0;

  function holdOn() {
    HOLD = true;
    clearTimeout(HOLD_GUARD);
    HOLD_GUARD = setTimeout(function () { HOLD = false; }, 300000);
  }
  function holdOff() {
    HOLD = false;
    clearTimeout(HOLD_GUARD);
  }

  function markBusy() {
    if (!BUSY) BUSY_SINCE = Date.now();
    BUSY = true;
    // 保险丝一：无论事件有没有丢，300 秒后自动解除，兼顾长思考模型又不永久卡死
    clearTimeout(BUSY_GUARD);
    BUSY_GUARD = setTimeout(function () { markIdle(); }, 300000);
    startWatch();
  }

  function markIdle() {
    clearTimeout(BUSY_GUARD);
    if (BUSY_WATCH) { clearInterval(BUSY_WATCH); BUSY_WATCH = 0; }
    if (!BUSY && !PENDING) return;
    BUSY = false;
    if (PENDING) {
      PENDING = false;
      clearTimeout(PENDING_TIMER);
      setTimeout(function () { floorTrigger(); }, 300);
    }
  }

  /* 问一次酒馆到底在不在生成：
   * true = 明确在生成，false = 明确没在生成，null = 判断不了 */
  function externalGen() {
    try {
      if (typeof SillyTavern !== 'undefined' && SillyTavern && typeof SillyTavern.getContext === 'function') {
        var c = SillyTavern.getContext();
        if (c && typeof c.isGenerating === 'function') return !!c.isGenerating();
      }
    } catch (e) { /* noop */ }
    try {
      // 生成中时酒馆的发送按钮会变成停止图标。用原生查询，不依赖 jQuery 版本差异。
      var btn = hostDoc().querySelector('#send_but');
      if (btn) return !!btn.querySelector('.fa-stop');
    } catch (e) { /* noop */ }
    return null;
  }

  /* 保险丝二：看门狗。事件全丢的时候把冻结解开。
   * 酒馆明确说没在生成就立刻解冻；判断不了就等 90 秒。 */
  function startWatch() {
    if (BUSY_WATCH) return;
    BUSY_WATCH = setInterval(function () {
      if (!BUSY) { clearInterval(BUSY_WATCH); BUSY_WATCH = 0; return; }
      if (Date.now() - BUSY_SINCE < 4000) return;   // 刚进入生成，给它一点时间
      var g = externalGen();
      if (g === false) markIdle();
      else if (g === null && Date.now() - BUSY_SINCE > 90000) markIdle();
    }, 2000);
  }

  function stBusy() {
    if (BUSY) return true;
    return externalGen() === true;
  }

  function findStateFloor() {
    var f = th('getChatMessages');
    if (!f) return -1;
    var id = BRIDGE.lastMsgId();
    if (id < 0) return -1;
    var lo = Math.max(0, id - 15);
    try {
      var arr = f(lo + '-' + id, { hide_state: 'hidden' }) || [];
      for (var i = arr.length - 1; i >= 0; i--) {
        var t = arr[i] && arr[i].message;
        if (typeof t === 'string' && (t.indexOf('【TOY·LINK 装置 · 实时状态】') === 0 || t.indexOf('【装置状态同步】') === 0)) {
          return arr[i].message_id;
        }
      }
    } catch (e) { /* noop */ }
    return -1;
  }

  var ACTION_EXPIRE = 0;

  /* 动作序列要两条通道都走：
   * 1) 注入（injectPrompts）—— 只对这一次生成有效，干净但可能被环境吞掉；
   * 2) 聊天变量 toy_state —— 世界书条目读的就是它，实测最可靠。
   * 变量这份在触发后保留 25 秒再清掉，既够 AI 读到，又不会在后续几轮里
   * 反复描述同一个操作。 */
  function scheduleActionExpiry() {
    clearTimeout(ACTION_EXPIRE);
    ACTION_EXPIRE = setTimeout(function () { syncVars(true); }, 25000);
  }

  /* 直接用 generate 请求生成，绕开 /trigger。
   * 酒馆在生成期间会拒绝 /trigger（弹「在回复生成时无法运行 /trigger 命令」），
   * 而 generate 走的是酒馆助手自己的请求通道，不吃这个限制。
   * 回复拿到后用 createChatMessages 落进聊天记录，观感与 /trigger 一致。 */
  function generateToChat(said) {
    markBusy();
    holdOn();          // 我们发起的生成，冻结由自己开关
    markPending(true); // 遥控器在 TA 手里时，先摆出"等 TA 决定"的中间态
    /* 玩家在底栏输入的那句话先落进聊天：这样 AI 读到的是"用户刚说了这句"，
       而不是把话塞在 system 注入里 —— 注入里的话模型会当成旁白，不会当作你在跟它说话。 */
    if (said) { try { BRIDGE.addMsg({ role: 'user', message: said }); } catch (e) { /* noop */ } }
    var res = BRIDGE.gen({
      user_input: S.on
        ? '（装置持续运行中：请紧接上一楼当前实时场景继续写，不要跳时间，让装置反应贯穿本轮始末）'
        : '（装置控制台同步，接着上一楼继续）',
      should_stream: false,
      should_silence: false,
      injects: innerInjections()
    });
    S.actions.length = 0;   // 这批动作已经交给 AI 了
    scheduleActionExpiry();

    var done = function (text) {
      markIdle();
      holdOff();
      var d = applyToyDirective(typeof text === 'string' ? text : '');
      markPending(false);   // 面板此刻显示的已经是 TA 刚选定的那一档
      var body = stripToyTag(d.text);   // 聊天楼层模式只剥 <TOY>，完整保留角色卡与预设的原生排版标签
      if (!body) { toast('没有拿到回复，检查 API 与预设'); settleBeg(false); return; }
      settleBeg(true);      // 回复到了才算数：TA 答没答应，这里结账
      BRIDGE.addMsg({ role: 'assistant', message: body });
      // 面板上只放心声（文字说明），正文已经在聊天记录里了。
      // 语音是另一条内容：AI 明写的台词优先，否则按档位从台词库取 —— 每轮都会有一句。
      /* 语音：优先取正文里的对白（这样听到的就是读到的那句），正文没有对白才用读数里的语音字段 */
      var vt = voiceFor(d.voice, S.stage, null, body).text;
      pushMsg('ai', d.heart || heartFallback(), vt, body);
    };
    if (res && res.then) res.then(done, function () { markIdle(); holdOff(); markPending(false); settleBeg(false); }); else done('');
  }

  function floorTrigger(said) {
    if (!BRIDGE.ready) { fakeReact('auto'); return; }

    // 默认走 generate：不会撞上酒馆的生成锁，也就没有那条报错
    if (S.sendMode === 'generate' && th('generate')) { generateToChat(said); return; }

    if (stBusy()) {
      // AI 正在生成，插队会撞上酒馆的「无法运行 /trigger」拦截
      if (PENDING) return;
      PENDING = true;
      // 兜底：万一结束事件没来（中断、报错），12 秒后自己重试一次
      clearTimeout(PENDING_TIMER);
      PENDING_TIMER = setTimeout(function () {
        if (PENDING) { PENDING = false; BUSY = false; floorTrigger(said); }
      }, 12000);
      return;
    }
    var payload = stateText();
    var fire = function () { BRIDGE.slash('/trigger'); };

    /* 玩家那句话要在 /trigger 之前先落进聊天 —— 它是"你说的话"，不是旁白，
       所以走聊天消息而不是塞进 system 注入。 */
    if (said) { try { BRIDGE.addMsg({ role: 'user', message: said }); } catch (e) { /* noop */ } }

    // 明确关掉了实时注入时，直接触发发言，绝不穿透落回隐藏楼层写入状态
    if (!S.inject) {
      S.actions.length = 0;
      scheduleActionExpiry();
      fire();
      return;
    }

    // 首选：把状态作为 system 提示注入到最新位置，只对这一次生成有效。
    // 不写进聊天记录，AI 也不会把它当成玩家说的话来接。
    // 注意：动作序列必须在注入之后才清空，否则注入的那一份会是空的。
    if (th('injectPrompts')) {
      injectOnce();
      S.actions.length = 0;
      fire();
      scheduleActionExpiry();
      return;
    }

    S.actions.length = 0;
    scheduleActionExpiry();
    // 兜底：老版本酒馆助手没有注入接口时，退回写一条隐藏楼层
    var after = fire;
    var reuse = findStateFloor();
    if (reuse >= 0) {
      // 复用最近的状态楼层，避免隐藏楼层无限堆积
      var setF = th('setChatMessages');
      if (setF) {
        try {
          setF([{ message_id: reuse, message: payload }], { refresh: 'none' });
          after();
          return;
        } catch (e) { /* 退化到新建楼层 */ }
      }
    }
    var p = BRIDGE.addMsg({ role: 'user', message: payload, is_hidden: true }, { refresh: 'none' });
    if (p && p.then) p.then(after, after); else after();
  }

  // ---- 路线二：界面内自行生成并落库 ----
  // 预设常会带出容器标签、流程注释、草稿标记；仅在「界面内显示」（inner）模式才压制它们，
  // 聊天楼层模式（floor）不注入此段，完整保留角色卡和预设自己的状态栏、弹幕、折叠块。
  function cleanFormatPrompt() {
    var L = [
      '【输出格式】只输出角色这一轮的动作神态与对白本身。',
      '不要输出任何标签、注释、分隔线、标题、进度标记、草稿或思考过程；',
      '诸如 <!-- -->、<content>、<ts>、### 这类东西一律不要出现在输出里。',
      '不要复述状态数据，也不要写"正文""第一段""草稿"这类结构提示。'
    ];
    if ((S.voice === 'tts' || S.voice === 'both') && voiceSrcOf() === 'body') {
      L.push('角色说出口的话一律用「」包住，一句一行；引号里只放嘴上说的话，'
        + '不放动作神态、不放模式名（暴雨、脉冲这类）、不放嗡鸣与电流声。');
      L.push('这一轮正文里角色说出口的话写 4 到 6 句，每句 10-25 字 —— 引号里的每一句都会被念成声音。');
      L.push('对白里的喘息靠标点和断字表现（"不……不行……"），不要用"她上气不接下气地说"这类形容。');
    }
    return L.join('\n');
  }

  /* 聊天楼层模式（floor）专用轻度清洗：只剥离 <TOY> 读数标签，保留卡/预设的原生结构标记 */
  function stripToyTag(text) {
    if (!text) return '';
    return String(text)
      .replace(/<TOY>[\s\S]*?<\/TOY>/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function cleanReply(text) {
    if (!text) return '';
    var t = String(text);
    t = t.replace(/<TOY>[\s\S]*?<\/TOY>/gi, '');   // 装置读数由脚本消费，不给玩家看
    t = t.replace(/<!--[\s\S]*?-->/g, '');
    t = t.replace(/<(think|thinking|reasoning|analysis|scratchpad|chain_of_thought)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    t = t.replace(/<\/?(content|maintext|main_text|reply|output|正文|内容|输出)\b[^>]*>/gi, '');
    t = t.replace(/<ts\b[^>]*>[\s\S]*?<\/ts>/gi, '');   // 情绪标注整块（含角色名/情绪这类元信息）
    t = t.replace(/<\/?ts\b[^>]*>/gi, '');
    t = t.replace(/^\s*#{1,6}\s*(正文|回复|内容|输出)\s*$/gmi, '');
    t = t.replace(/^\s*```[a-zA-Z]*\s*$/gmi, '');
    t = t.replace(/\n{3,}/g, '\n\n');
    return t.trim();
  }

  /* 遥控器在角色手里时的"决策格式"。
     这一档下玩家不是操控方，面板上的按钮只是"推进一次"的信号，
     调到什么档、想达到什么效果由角色自己决定；角色把这个决定写进一行读数，
     脚本解析后把面板切到那一档——所以是"读完回复界面才变"，而不是反过来。 */
  function decidePrompt() {
    var cn = charName();
    var ttsOn = (S.voice === 'tts' || S.voice === 'both');
    /* 「语音」字段只有在开启 TTS 且「台词来源 = AI 生成」时才被念得出来。
       其他情况下整段约束不注入 —— 省下的 token 留给正文，也不逼模型写没人听的字段。 */
    var needVoice = ttsOn && (voiceSrcOf() === 'ai');
    var L = [
      '【这一轮由你决定装置怎么用】',
      '遥控器在 ' + cn + ' 手里。玩家按下的只是一个"开始"的信号，'
        + '具体调到什么档、想达到什么效果，由你按 ' + cn + ' 的性格与此刻的心情决定。',
      '',
      '正文写完之后，另起一行附上装置读数，格式必须完全照下面这样：',
      '<TOY>开关=开|模式=潮汐|频率=45|强度=70|说明=想让你在人前先开口求他|心声=嘴上说着求我，其实自己也快撑不住了'
        + (needVoice ? '|语音=乖，坐好，别出声' : '') + '</TOY>',
      '',
      '规则：',
      '· 开关填「开」或「关」。填「关」表示这一轮把装置停了。',
      '· 模式只能填这九个之一：脉冲、潮汐、心跳、渐强、乱流、撩拨、暴雨、临界、冲刺。',
      '· 频率与强度填 1-100 的整数。',
      '· 说明用一句短话写清这次想干什么、想看到什么样的反应。',
      '· 心声写 ' + cn + ' 此刻心里真正的想法，不是嘴上说的话，一句话、25 字以内。'
        + '面板上只显示这一句，所以它要能独立看懂。',
      '· 语音这一项：' + (needVoice
        ? '按下面的要求认真填。'
        : '留空就行 —— 当前只念正文里引号包住的对白，写在这里的话没人听。')
    ];
    if (needVoice) {
      L = L.concat([
        '· 语音填 ' + cn + ' 这一轮**说出口**的话。**每一轮都必须填，不能留空** —— 它会被直接念成声音。',
        '· 语音要写成 **2 到 3 行**，每行都是一句能念出来的话，**每行开头都要带情绪标记**。',
        '· 每行 **35-48 字**，长度照着下面正确例子来 —— 太短会"啊……"一下就没了，'
          + '太长会变成朗读。用省略号、破折号把句子断开，让它在气声里一段段漏出来。',
        '· 标记用方括号，放在它要管的那句话**前面**。可以写英文固定标记（[panting] [gasping] [sobbing] '
          + '[whispering] [soft tone] [nervous] [pleased] [chuckling] [sighing]）'
          + '或中文描述（[气声] [颤抖] [压低的声音] [黏腻]）。',
        '· 一句只给**一个**情绪标记，别叠。连着挂两个（[whispering][confident] 这种）念出来像机械拼接。',
        '· 想让气口更明显，就在句尾补一个呼吸标记：[inhale] 吸气、[exhale] 呼气、[sigh] 叹息。'
          + '不必每句都补，两三句里有一句就够 —— 句句都在喘反而听不出层次。',
        '· 三行之间要有推进：从**试探**到**说透**，最后一句可以是**退让、打岔或撒娇**收尾。',
        '· 语音里**只写能念出来的话**：拟声（哈啊……不、不行……）、短命令（乖，坐好。求我。）、'
          + '压在喉咙里的碎音。**不要写动作、不要写旁白、不要用括号包住叙述** ——'
          + '"低下头""呼吸乱了一拍"这类是给眼睛看的，写在正文和心声里。',
        '· 语音里**不许出现读数里的任何信息** —— 不许写模式名（脉冲／潮汐／心跳／渐强／乱流／撩拨／暴雨／临界／冲刺）、'
          + '开关状态、频率、强度、累积、阶段。那些只写在上面那几个字段里。'
          + '**「暴雨」「撩拨」这种词单独出现时会被当成噪音念出来**，玩家听到的就是一句莫名其妙的档位名。',
        '· 语音里**不许写环境音和装置声** —— 嗡嗡声、嗡鸣、电流声、马达声、震动声、底噪，'
          + '这些都不是 ' + cn + ' 说出口的话。它们只写在正文里。',
        '· 语音要写成 ' + cn + ' **直接说出口的话**，不要叙述：'
          + '不要出现"她/他/它/自己"，也不要写"咬着牙""撑着""忍不住""慢慢"这种描写的动作 ——'
          + '一句台词是关于"我"和"你"的，不是关于第三个人在做什么的。',
        '· 反例（这些都会被丢掉，别写）：[喘息] 嗡嗡声还在继续 ／ [气声] 她咬着牙想维持住 ／ [气声] 撩拨',
        '· 正确例子（照这个**长度和格式**写：情绪标记在句首，呼吸标记在句尾，不必每句都补）：',
        '　[soft tone] 你怎么还没睡呀……我都醒了有一会儿了，听着你在那边翻身……[sigh]',
        '　我只是……有点想你了。也没别的事，就是忽然想听听你的声音，没打扰你吧？[inhale]',
        '　[chuckling] 好啦，别笑我……我说完这句就不说了，你先去忙你的……'
      ]);
    }
    if (ttsOn && voiceSrcOf() === 'body') {
      L.push('· 正文里说出口的话写 4 到 6 句，每句 10-25 字，用「」包住 —— '
        + '引号里的每一句都会被念成声音，只给一两句装置就没得念。');
    }
    L.push('· 这一行是给装置读的，正文里绝对不要提到它，也不要解释这是什么。');

    // 玩家按了「请求停下」：这一轮的重点从"怎么调"变成"肯不肯放"
    if (S.beg > 0) {
      var give = S.begDocile || (S.beg >= S.begNeed);
      L.push('');
      L.push('【玩家在求你停下】');
      L.push('这是第 ' + S.beg + ' 次开口。玩家的语气一次比一次软，'
        + '这一次' + (S.beg === 1 ? '还带着点不好意思' : (S.beg === 2 ? '已经是在服软了' : '几乎是明着认输')) + '。');
      if (give) {
        L.push('这一轮应当答应：让 ' + cn + ' 松口，把装置停下。'
          + '正文写 ' + cn + ' 停手之后的样子——那口终于松下来的气、余韵、'
          + '以及 ' + cn + ' 对玩家服软的反应（得意、心疼、或者嘴上不认但手上停了，按性格来）。');
        L.push('读数里的「开关」填「关」。');
      } else {
        L.push('按 ' + cn + ' 的性格，这一次可以不听——' + cn + ' 还想再看一会儿，或者故意拖着不答应，'
          + '甚至反过来把档位往上拨一点。');
        L.push('但不许写死：如果 ' + cn + ' 的人设本来就不忍心，也可以提前答应。');
        L.push('读数里的「开关」按你的决定填：答应了填「关」，没答应填「开」。');
      }
    }
    return L.join('\n');
  }

  /* 解析回复里的装置读数，把面板切到那一档。返回剥离读数后的正文。 */
  function applyToyDirective(text) {
    var raw = String(text || '');
    var cn = charName();
    var m = /<TOY>([\s\S]*?)<\/TOY>/i.exec(raw);
    if (!m) return { text: raw, applied: false };
    var body = m[1];
    var pick = function (k) {
      var r = new RegExp(k + '\\s*[=:：]\\s*([^|｜\\r\\n]+)');
      var mm = r.exec(body);
      return mm ? mm[1].trim() : '';
    };

    var powerOn = pick('开关');
    var modeName = pick('模式');
    var freq = parseInt(pick('频率'), 10);
    var pow = parseInt(pick('强度'), 10);
    var note = pick('说明');
    var heart = pick('心声');   // 面板上显示这一句，不放正文
    var voice = pick('语音');   // 这一轮要说出口的话，交给语音念出来

    // 只有遥控器在 TA 手里时，读数里的档位才算数。另两档遥控器在玩家手里，AI 只交心声；
    // 以前这里不分档，每条回复都会把「最近变化」写成「××调到：维持原档」——
    // 自己玩那一档里 ×× 是「系统」「旁白」，AI 读到就以为有人拿着遥控器。
    if (S.target !== 'user') {
      return { text: raw.replace(/<TOY>[\s\S]*?<\/TOY>/gi, '').trim(), applied: false, heart: heart, voice: voice };
    }

    var changed = [];
    var i;
    var wanted = null;
    for (i = 0; i < MODES.length; i++) {
      if (MODES[i].name === modeName && MODES[i].id !== S.mode) { wanted = MODES[i]; break; }
    }
    /* 锁着的档不接受 —— 否则 AI 一句"模式=冲刺"就把阶段解锁绕过去了。
       只有玩家手动切才带 modeForce；机器播报里说的模式不越权。 */
    if (wanted && modeOpen(wanted.id)) {
      S.mode = wanted.id;
      var nodes = $('#modes').children;
      for (var k = 0; k < nodes.length; k++) nodes[k].classList.toggle('on', nodes[k].dataset.id === S.mode);
      changed.push('模式「' + wanted.name + '」');
    } else if (wanted) {
      VOC.addLog('AI 想切到还没解锁的「' + wanted.name + '」，已忽略', 'warn');
    }
    if (freq >= 1 && freq <= 100 && freq !== S.freq) {
      S.freq = freq;
      var fe = $('#freq'); if (fe) { fe.value = freq; paintSlider(fe); }
      changed.push('频率 ' + hz().toFixed(1) + ' Hz');
    }
    if (pow >= 1 && pow <= 100 && pow !== S.pow) {
      S.pow = pow;
      var pe = $('#pow'); if (pe) { pe.value = pow; paintSlider(pe); }
      changed.push('强度 ' + pow + '%');
    }
    if (powerOn === '开' && !S.on) {
      startSilent();
      changed.push('已启动');
    } else if (powerOn === '关' && S.on) {
      stop(cn + '关掉了装置', true);
      changed.push('已停止');
    }

    S.lastEvent = cn + '调到：' + (changed.length ? changed.join('，') : '维持原档');
    if (note) S.lastActionNote = note;
    render();
    syncVars(true);

    if (changed.length) {
      toast(cn + '调到了 ' + changed.join('，'), 2600);
    } else if (note) {
      toast(cn + '的想法：' + note, 2600);
    }
    return { text: raw.replace(/<TOY>[\s\S]*?<\/TOY>/gi, '').trim(), applied: true, note: note, heart: heart, voice: voice };
  }

  /* 用户和状态之间的翻译层：拿不到心声时不要编。
     硬凑一句"她心里想着……"是假的，不如老实报当前档位。 */
  function heartFallback() {
    if (!S.on) return wearerName(true) + '还没被碰到 · 装置待机';   // 装置戴在谁身上就说谁
    return '强度 ' + S.pow + '% · 第 ' + S.stage + ' 阶段·' + STAGES[S.stage - 1].name;
  }

  function innerInjections() {
    if (!S.inject) return [];
    var arr = [];
    arr.push({
      role: 'system',
      content: isWbBoundNow() ? deltaStatePrompt() : stateText(false),
      position: 'in_chat',
      depth: 0,
      should_scan: true
    });
    // 遥控器在她手里时，档位由她决定，得额外告诉模型怎么把决定交回来
    if (S.target === 'user') {
      arr.push({ role: 'system', content: decidePrompt(), position: 'in_chat', depth: 0, should_scan: false });
    }
    // 仅界面内显示模式（inner）压制预设标签；聊天楼层模式（floor）完整尊重角色卡与预设的原生排版
    if (S.drive === 'inner') {
      arr.push({ role: 'system', content: cleanFormatPrompt(), position: 'in_chat', depth: 1, should_scan: false });
    }
    return arr;
  }

  function innerGenerate(said) {
    if (!BRIDGE.ready) { fakeReact('auto'); return; }
    var holder = pushMsg('ai', '', null);   // 占位空壳：不出声，等回复到了再整条重建
    var bubble = holder.querySelector('.bubble');
    bubble.classList.add('blink', 'now');
    // 流式期间只往这个 span 里写字：这样结束后能整条换成"台词 + 说明 + 播放键"的结构，
    // 不会被流式文本冲掉。流式过程照旧看得见，只是不参与最终排版。
    var live = document.createElement('span');
    live.className = 'live';
    bubble.appendChild(live);
    var buf = '';
    var streamFn = function (text) {
      buf = text || '';
      live.textContent = cleanReply(buf);
      scrollFeed();
    };
    var offStream = function () {
      var f = th('eventRemoveListener');
      if (f) { try { f(EVT.STREAM_FULL, streamFn); } catch (e) { /* noop */ } }
    };
    BRIDGE.on(EVT.STREAM_FULL, streamFn);

    markBusy();
    holdOn();
    markPending(true);   // 遥控器在 TA 手里时，先摆出"等 TA 决定"的中间态
    /* 玩家那句话先落进聊天：它是"你说的话"，走聊天消息而不是 system 注入 ——
       塞进注入里模型会当成旁白，不会当作你在跟它说话。 */
    if (said) { try { BRIDGE.addMsg({ role: 'user', message: said }); } catch (e) { /* noop */ } }
    var res = BRIDGE.gen({
      user_input: S.on
        ? '（装置持续运行中：请紧接上一楼当前实时场景继续写，不要跳时间，让装置反应贯穿本轮始末）'
        : '（装置控制台同步，接着上一楼继续）',
      should_stream: true,
      should_silence: false,
      injects: innerInjections()
    });
    S.actions.length = 0;   // 这批动作已经交给 AI 了，不能留到下一轮反复复述
    scheduleActionExpiry();
    var finish = function (text) {
      offStream();
      markIdle();
      holdOff();
      var d = applyToyDirective((typeof text === 'string' && text) ? text : buf);
      markPending(false);   // 面板此刻显示的已经是 TA 刚选定的那一档
      var body = cleanReply(d.text);
      if (body) {
        // 整条重建：先取好台词（AI 明写的优先，否则按档位从台词库取），
        // 再把 holder 换成标准的「说明 + 台词 + 播放键」结构 —— 和另一条路径一致。
        var vt2 = voiceFor(d.voice, S.stage, null, body).text;
        holder.remove();
        pushMsg('ai', d.heart || heartFallback(), vt2, body);
        BRIDGE.addMsg({ role: 'assistant', message: body }, { refresh: 'none' });
        settleBeg(true);
      } else {
        holder.remove();
        toast('没有拿到回复，检查 API 与预设');
        settleBeg(false);
      }
      scrollFeed();
    };
    if (res && res.then) res.then(finish, finish); else finish('');
  }

  // ---- 离线演示 ----
  // 每组 = 正文（可能带引号对白）+ 说明文字 + 兜底台词。
  // 带对白的组演示"正文说什么就念什么"；不带的组演示"正文没对白 → 用台词库"。
  var FAKE = {
    low: [
      { b: '她抬眼看了一下，又飞快地移开。\n「嗯……你怎么突然……」\n后半句没说完，她自己先笑了。',
        n: '轻轻吸了口气，膝盖不自觉地并了并。',
        v: '[气声] 嗯……\n[soft tone] 你怎么突然……\n[chuckling] 没事，你继续。' },
      { n: '攥住手边的布料，声音里带出一点黏。',
        v: '[whispering] 唔……别、别这样……\n[soft tone] 有人会看见的……\n[sighing] 算了，当我没说。' },
      { b: '她低下头，呼吸乱了一拍。\n「不、不行……你等一下……」',
        n: '低下头，呼吸乱了一拍。',
        v: '[panting] 哈啊……等一下……\n[inhale] 我缓一缓就好。\n[soft tone] 你、你别过来。' }
    ],
    mid: [
      { b: '她整个人抖了一下，指尖掐进掌心。\n「你手别动……我真的会叫出来的。」',
        n: '整个人抖了一下，指尖掐进掌心，喉咙里漏出一声没压住的轻哼。',
        v: '[panting] 不、不行……\n[gasping] 你手别动……\n[sobbing] 我真的会叫出来的。' },
      { n: '试着稳住呼吸，可腰已经自己塌了下去。',
        v: '[gasping] 啊——嗯……不要……\n[panting][气声] 慢、慢一点……\n[whispering] 求你，别看我的脸。' },
      { b: '「我说不……说不完整了……」\n后半句被自己咽了回去，只剩一点气音。',
        n: '声音开始发飘，一句话断成三截。',
        v: '[panting][气声] 我说不……说不完整了……\n[groaning] 唔……你满意了？\n[chuckling] 别、别笑……' }
    ],
    high: [
      { b: '「不要了……求你……」\n她整个人弓起来，声音已经不成样子。\n「抱一下我……就一下。」',
        n: '再也说不出完整的句子，只剩下贴着牙齿的呜咽。',
        v: '[sobbing][gasping] 不要了……求你……\n[crying loudly] 我真的受不了了……\n[whispering] 抱一下我……就一下。' },
      { n: '弓起背，指节泛白，一声比一声更哑。',
        v: '[gasping][颤抖] 不行……我真的不行……\n[groaning] 唔……嗓子哑了……\n[sighing] 随你吧……' },
      { b: '「我什么都不知道了……」\n这一句几乎听不出字，尾音散在喘里。',
        n: '意识被搅成一团白光，只能本能地追着那点节奏。',
        v: '[sobbing] 啊……啊——\n[panting] 哈啊……哈啊……\n[whispering] 我什么都不知道了……' }
    ]
  };
  function fakeReact() {
    var bank = S.aro < 25 ? FAKE.low : (S.aro < 65 ? FAKE.mid : FAKE.high);
    var pick = bank[Math.floor(Math.random() * bank.length)];
    setTimeout(function () {
      // 有正文就一起交给 pushMsg：它会先从句子里抽对白当台词，抽不到才用兜底台词
      pushMsg('ai', pick.n, pick.v, pick.b || '');
    }, 420);
  }

  /* =========================================================
   * 8. 声音流渲染
   * ======================================================= */
  function scrollFeed() {
    var v = $('#v-chat');
    v.scrollTop = v.scrollHeight;
  }
  /* 这一页是谁的声音：自己玩那一档没有 TA，是玩家自己的呻吟 */
  function heartLabel() { return S.target === 'self' ? '你的声音' : 'TA 的声音'; }
  function feedEmptyHtml() {
    return '<div class="feed-empty">还没有声音<br>' + (S.target === 'self'
      ? '装置跑起来之后，你自己的声音会显示在这里'
      : '装置跑起来之后，TA 会发出什么声音会显示在这里') + '</div>';
  }
  /* 面板上每一条声音在这里落地。三个参数：谁、给眼睛看的说明文字、给耳朵听的台词。
     说明文字常驻显示，台词带情绪标记并配播放键 —— 两者职责不混。
     台词相关的节点挂在 rec 上，供「重写这句」取用（每次都从 DOM 现取，不用闭包里的旧引用，
     否则重写一次之后闭包指向的就是被换掉的旧节点了）。 */
  function pushMsg(kind, text, speak, body) {
    var feed = $('#feed');
    var empty = feed.querySelector('.feed-empty');
    if (empty) empty.remove();
    var el = document.createElement('div');
    el.className = 'msg ' + (kind === 'ai' ? 'ai' : (kind === 'me' ? 'me' : 'sys'));
    var who = kind === 'ai' ? heartLabel() : (kind === 'me' ? '你' : '装置');
    el.innerHTML = '<div class="who"><i></i>' + who + '</div><div class="bubble"></div>';

    /* 只有 TA 的气泡才配台词。装置播报（「手动触发」「装置启动」「切换模式 → 暴雨」）
       是界面反馈，不是谁说的话 —— 以前这里不分类型地兜底到台词库，于是玩家每按一次
       「立即反应一次」，装置气泡下面就凭空挂出一句台词，还跟着自动播放。
       speak 传 null 表示"这只是个占位空壳"（流式期间先摆出来的那个气泡），照样不配台词。 */
    var voiceText = '';
    if (kind === 'ai' && speak !== null) {
      voiceText = String(speak || '').trim();
      if (!voiceish(voiceText)) voiceText = voiceFor('', S.stage, null, body).text;
    }

    var rec = { root: el, text: String(text || ''), voice: voiceText, prev: '' };
    var bubble = el.querySelector('.bubble');
    // skipSub：重写时用 —— 旧的那种不带"说明"分支只为了兼容 pushMsg('ai','') 的占位调用
    var sub = null;
    if (rec.voice) {
      lineEl(rec);
      if (rec.text) sub = subEl(bubble, rec.text);
    } else {
      bubble.textContent = rec.text;
    }
    feed.appendChild(el);
    scrollFeed();

    // 语音与重写控件。音色与口气由**台词**决定，说明文字不参与合成。
    if (VOC.voiceOn() && rec.voice) vbarFor(rec, null, true);
    editBtnFor(rec);
    return el;
  }

  /* 台词行：整块替换（重写后用它把新台词写上） */
  function lineEl(rec) {
    var bubble = rec.root.querySelector('.bubble');
    var old = bubble.querySelector('.vline');
    if (old) old.remove();
    var d = document.createElement('div');
    d.className = 'vline';
    d.textContent = rec.voice;
    bubble.insertBefore(d, bubble.firstChild);
    return d;
  }
  /* 说明文字行 */
  function subEl(bubble, txt) {
    var old = bubble.querySelector('.sub');
    if (old) old.remove();
    var s = document.createElement('span');
    s.className = 'sub';
    s.textContent = txt;
    bubble.appendChild(s);
    return s;
  }
  /* 播放条 */
  function vbarFor(rec, oldBar, autoplay) {
    var vm = voicePick();   // 音色只由"谁在说话"决定，不必再过一遍台词来源
    if (oldBar) oldBar.remove();
    var bar = document.createElement('div');
    bar.className = 'vbar';
    var b = document.createElement('button');
    b.className = 'vplay';
    b.type = 'button';
    b.innerHTML = '<span class="ico">▶</span>语音播放';
    b.addEventListener('click', function () {
      b.classList.add('on');
      VOC.say(rec.voice, { vol: S.voiceVol / 100, voice: vm });
    });
    bar.appendChild(b);
    rec.root.appendChild(bar);
    if (autoplay && S.voiceAuto) {
      VOC.say(rec.voice, { vol: S.voiceVol / 100, voice: vm });
      b.classList.add('on');
    }
    return bar;
  }
  /* 重写按钮：把这一条挂到顶部重写栏当目标。
     用 .ebar 而不是 .vbar —— 两者样式几乎一样，但混用会让「播放条数量」这类检查失真，
     也让 CSS 里出现规则打架。 */
  function editBtnFor(rec) {
    if (!rec.voice) return;
    var wrap = document.createElement('div');
    wrap.className = 'ebar';
    var b = document.createElement('button');
    b.className = 'vplay';
    b.type = 'button';
    b.innerHTML = '<span class="ico">✎</span>重写这句';
    b.addEventListener('click', function () { selectRelay(rec); });
    wrap.appendChild(b);
    rec.root.appendChild(wrap);
  }

  /* 演示模式下的假重写：按方向里的关键词拼三行，看得出"改过"就行。
     只服务于没接酒馆时的离线演示，真环境永远走 BRIDGE.genRaw。 */
  function mockRewriteLine(dir) {
    var d = String(dir || '');
    if (/慢|拖|缓|拉长/.test(d)) {
      return '[soft tone][whispering] 慢一点……别急……\n[panting] 你、你听我说……\n[short pause] 我真的……快撑不住了。';
    }
    if (/快|急|紧凑|加快/.test(d)) {
      return '[panting] 哈啊……哈啊……太快了……\n[gasping] 不、不行，你慢一点……\n[sobbing] 我快不行了……';
    }
    if (/多|长|再说|多一点/.test(d)) {
      return '[soft tone] 你想听我说话吗？\n[panting] 那……那你先让我喘口气。\n[chuckling] 好啦，我说就是了……';
    }
    if (/少|短|简洁|安静/.test(d)) {
      return '[gasping] ……嗯。\n[soft tone] 别说话。';
    }
    if (/沙哑|哑|低/.test(d)) {
      return '[groaning] 唔……嗓子哑了……\n[whispering] 你、你听得清吗……\n[sighing] 算了，别管我。';
    }
    if (/哭|泪|委屈/.test(d)) {
      return '[sobbing] 呜……你别这样……\n[crying loudly] 我真的受不了了……\n[whispering] 抱一会儿……就一会儿。';
    }
    if (/硬|傲|嘴硬|命令|凶/.test(d)) {
      return '[confident] 别出声。撑住。\n[soft tone] 看着我。\n[chuckling] 这就不行了？';
    }
    if (/求|软|服软/.test(d)) {
      return '[nervous][气声] 求你……我真的不行了……\n[panting] 你就饶了我吧……\n[soft tone] 我什么都答应你。';
    }
    if (/喘|气/.test(d)) {
      return '[panting] 哈啊……哈……\n[gasping] 哈啊……哈啊……\n[sighing] 呼……总算缓过来了。';
    }
    return '[soft tone][whispering] 你怎么还没睡呀？\n[inhale] 我只是……有点想你了。\n[short pause][chuckling] 好啦，别笑我。';
  }

  /* =========================================================
   * 语气符号模板与自定义试听
   *
   * 符号表照着 Fish 官方 Emotion Control 文档整理：音效、情绪、语调三类是官方固定标记，
   * 中文那一组用的是"括号里可写自然语言"那条规则（Bracket cues can use natural language）。
   * 点一下复制到剪贴板 —— 不是为了偷懒，是因为方括号在各种输入法里都难打。
   * ======================================================= */
  var MARK_TPL = [
    { mark: '[panting]', cn: '喘', grp: 'fx' },
    { mark: '[gasping]', cn: '抽气', grp: 'fx' },
    { mark: '[groaning]', cn: '闷哼', grp: 'fx' },
    { mark: '[sobbing]', cn: '哽咽', grp: 'fx' },
    { mark: '[crying loudly]', cn: '大哭', grp: 'fx' },
    { mark: '[sighing]', cn: '叹息', grp: 'fx' },
    { mark: '[chuckling]', cn: '轻笑', grp: 'fx' },
    { mark: '[laughing]', cn: '笑', grp: 'fx' },
    { mark: '[clear throat]', cn: '清嗓', grp: 'fx' },

    { mark: '[nervous]', cn: '紧张', grp: 'emo' },
    { mark: '[scared]', cn: '害怕', grp: 'emo' },
    { mark: '[embarrassed]', cn: '羞', grp: 'emo' },
    { mark: '[upset]', cn: '委屈', grp: 'emo' },
    { mark: '[pleased]', cn: '愉悦', grp: 'emo' },
    { mark: '[satisfied]', cn: '满足', grp: 'emo' },
    { mark: '[confident]', cn: '笃定', grp: 'emo' },
    { mark: '[calm]', cn: '平静', grp: 'emo' },
    { mark: '[sad]', cn: '低落', grp: 'emo' },
    { mark: '[relaxed]', cn: '放松', grp: 'emo' },

    { mark: '[whispering]', cn: '耳语', grp: 'tone' },
    { mark: '[soft tone]', cn: '轻声', grp: 'tone' },
    { mark: '[shouting]', cn: '喊', grp: 'tone' },
    { mark: '[screaming]', cn: '惊叫', grp: 'tone' },
    { mark: '[in a hurry tone]', cn: '急促', grp: 'tone' },
    { mark: '[emphasis]', cn: '重读', grp: 'tone' },

    { mark: '[气声]', cn: '', grp: 'cn' },
    { mark: '[颤抖]', cn: '', grp: 'cn' },
    { mark: '[黏腻]', cn: '', grp: 'cn' },
    { mark: '[压低的声音]', cn: '', grp: 'cn' },
    { mark: '[破碎的喘息]', cn: '', grp: 'cn' },
    { mark: '[慵懒]', cn: '', grp: 'cn' },
    { mark: '[咬牙切齿]', cn: '', grp: 'cn' },
    { mark: '[带着哭腔]', cn: '', grp: 'cn' },
    { mark: '[强装镇定]', cn: '', grp: 'cn' },
    { mark: '[气息不稳]', cn: '', grp: 'cn' },

    { mark: '[break]', cn: '短停', grp: 'pause' },
    { mark: '[long-break]', cn: '长停', grp: 'pause' }
  ];

  function drawTags(id, grp) {
    var box = $('#' + id);
    if (!box) return;
    box.innerHTML = '';
    MARK_TPL.filter(function (m) { return m.grp === grp; }).forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag';
      b.textContent = m.mark;
      b.title = '点击复制' + (m.cn ? '（' + m.cn + '）' : '');
      if (m.cn) {
        var s = document.createElement('b');
        s.textContent = m.cn;
        b.appendChild(s);
      }
      b.addEventListener('click', function () {
        var self = this;
        var flash = function (msg) {
          self.classList.add('ok');
          setTimeout(function () { self.classList.remove('ok'); }, 900);
          toast(msg, 2400);
        };
        copyTextAsync(m.mark, function () {
          flash('已复制 ' + m.mark);
        }, function (txt) {
          /* 剪贴板写不进去时不能只说"失败了" —— 给一条真能用的路：
             先试着把标记直接插进「自定义试听」的文本框（同一个页面，用户本来就是要往那儿写）。 */
          var ta = $('#s-custom-text');
          if (ta) {
            var cur = String(ta.value || '');
            ta.value = (cur === '' || /\n$/.test(cur)) ? (cur + txt + ' ') : (cur.replace(/\s+$/, '') + ' ' + txt + ' ');
            /* 滚动到它：标记按钮在「自定义试听」上面一段，不滚过去用户看不到"放进去了" */
            try { ta.scrollIntoView({ block: 'center' }); } catch (e) { /* noop */ }
            try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* noop */ }
            if (typeof paintLen === 'function') paintLen();
            flash('这个环境不让写剪贴板，已把 ' + txt + ' 放进下面「自定义试听」的文本框');
            return;
          }
          if (revealForManualCopy(txt)) flash('剪贴板被禁，' + txt + ' 已选中，按 Ctrl/Cmd+C 复制');
          else flash('复制没成功，请手动输入 ' + txt);
        });
      });
      box.appendChild(b);
    });
  }

  function bindCustomSay() {
    drawTags('tag-fx', 'fx');
    drawTags('tag-emo', 'emo');
    drawTags('tag-tone', 'tone');
    drawTags('tag-cn', 'cn');
    drawTags('tag-pause', 'pause');

    var ta = $('#s-custom-text');
    function paintLen() {
      var box = $('#c-custom-len');
      if (!box || !ta) return;
      var v = String(ta.value || '');
      var n = v.replace(/\[[^\]]*\]\s*/g, '').length;      // 提示"要念几个字"，标记不算
      var lines = v.split(/[\r\n]+/).filter(function (x) { return x.trim(); }).length;
      box.textContent = n + ' 字 · ' + lines + ' 行';
      var tag = $('#vs-custom-tag');
      if (tag) tag.textContent = !lines ? '空' : (n > 200 ? '偏长' : (lines > 4 ? '行数偏多' : ''));
      box.classList.toggle('on', n > 0);
    }
    if (ta) {
      ta.addEventListener('input', paintLen);
      // 中文输入法组字过程中不算长度，不然会跳字
      ta.addEventListener('compositionend', paintLen);
    }
    paintLen();

    onEl('#c-custom-clear', 'click', function () {
      if (ta) { ta.value = ''; paintLen(); ta.focus(); }
    });

    onEl('#c-custom-say', 'click', function () {
      if (!ta) return;
      var txt = String(ta.value || '').trim();
      if (!txt) { toast('先写一段话'); return; }
      var bareLen = txt.replace(/\[[^\]]*\]\s*/g, '').length;
      if (bareLen > 200 && !confirm('这段去掉标记有 ' + bareLen + ' 字，合成会明显变慢（首字延迟长）。继续吗？')) return;
      VOC.resume();
      if (VOC.buzzMode() && S.on) VOC.tick(S.env);
      if (!VOC.voiceOn()) { toast('语音开关还没开（要在 TTS 语音或两个都要）'); return; }
      if (!S.ttsTarget) { toast('先填「合成地址」'); return; }
      // 经作者中转也要 Key（它用的是你自己的官方 Key），只有本机脚本那档才可以留空
      if (S.ttsTransport !== 'relay' && S.ttsAuth !== 'none' && !S.ttsKey) { toast('这一档要填令牌 / 官方 API Key'); return; }
      /* 多行时逐行补标记 —— 用户可能只给第一行写了标记，其余行空着；
         每行各自带标记，念出来的语气才会跟着走。 */
      var ck = voiceKind();
      var line = txt.split(/[\r\n]+/).filter(function (x) { return x.trim(); }).map(function (x) {
        return hasMark(x) ? x.trim() : (voiceMark(ck, S.stage) + ' ' + x.trim());
      }).join('\n');
      var nl = line.split('\n').length;
      VOC.say(line, { vol: S.voiceVol / 100, voice: (ck === 'tease' && S.ttsVoiceTease) ? S.ttsVoiceTease : S.ttsVoice });
      VOC.addLog('自定义试听：' + line.replace(/[\r\n]+/g, ' ／ ').slice(0, 60), 'hi');
      toast('试听：' + nl + ' 行', 2200);
    });
  }


  /* =========================================================
   * 8b. 语音重写
   *
   * 反应页顶部那条输入栏不是用来跟 TA 说话的 —— 它是"这句话该怎么念"的指挥台。
   * 点某一条的「✎ 重写这句」把它挂成目标，在输入框里写方向（语速更慢一点、
   * 话再多一点、更沙哑、别求饶），回车就让 AI 重写这一句台词。
   *
   * 走 genRaw：不注入角色卡与世界书，只为一句台词花一次短生成。
   * 代价是不带上下文，所以在提示词里补上角色名与当前阶段，两边都照顾到。
   * ======================================================= */
  var RELAY = { target: null };

  function selectRelay(rec) {
    RELAY.target = rec;
    rec.root.classList.add('relay-on');
    var inp = $('#relay-input'), goB = $('#relay-go'), tg = $('#relay-target');
    if (inp) { inp.disabled = false; inp.focus(); }
    if (goB) goB.disabled = false;
    if (tg) {
      tg.className = 'rtarget on';
      tg.innerHTML = '要重写的是：<b>' + esc4(tgText(rec)) + '</b>';
    }
    var rv = $('#relay-revert'), cc = $('#relay-cancel');
    if (rv) rv.hidden = !rec.prev;
    if (cc) cc.hidden = false;
  }

  function clearRelay() {
    if (RELAY.target) RELAY.target.root.classList.remove('relay-on');
    RELAY.target = null;
    var inp = $('#relay-input'), goB = $('#relay-go'), tg = $('#relay-target');
    if (inp) { inp.disabled = true; inp.value = ''; }
    if (goB) goB.disabled = true;
    if (tg) {
      tg.className = 'rtarget';
      tg.textContent = '没选目标 · 点下面任意一条的「✎ 重写这句」';
    }
    var rv = $('#relay-revert'), cc = $('#relay-cancel');
    if (rv) rv.hidden = true;
    if (cc) cc.hidden = true;
  }

  function tgText(rec) { return String(rec.voice || rec.text || '').replace(/\[[^\]]*\]\s*/g, '').slice(0, 28); }
  function esc4(s) {
    return String(s || '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  /* 重写用的提示词。参考信息只给必要的三样（角色名 / 阶段 / 装置状态），
     不给整张卡 —— 这是 genRaw 的前提。 */
  function rewritePrompt(cur, dir) {
    var who = wearerName(true);                 // 被作用者：char 档是角色名，另两档是"你"
    var kind = voiceKind();
    var role = (kind === 'tease') ? who + '是操控方，说话带命令与挑逗的口气'
      : (kind === 'self' ? '没有别人在场，是玩家自己压着声音' : who + '是被作用的一方');
    var L = [
      '【任务】重写下面这一句语音台词，只输出改写后的台词本身，不要解释、不要引号、不要换行。',
      '',
      '参考：' + role + '。当前第 ' + S.stage + ' 阶段（强度 ' + S.pow + '%，模式 ' + modeById(S.mode).name + '）。',
      '原句：' + cur,
      '修改要求：' + dir,
      '',
      '硬性要求：',
      '· 写成 **2 到 3 行**，每行一句台词，**每行开头都要带方括号情绪标记**。',
      '· 每行 **35-48 字**，照着下面示例的长度写 —— 太短念一下就完了，太长会变成朗读。',
      '· 标记可以写英文固定标记（[panting] [gasping] [sobbing] [whispering] [soft tone] [nervous] '
        + '[chuckling] [sighing]）或中文描述（[气声] [颤抖] [黏腻]）；一行最多叠 3 个。',
      '· 三行之间要有推进：从试探到说透，最后一句可以退让、打岔或撒娇收尾。',
      '· 只写能念出来的话（拟声、短命令、压在喉咙里的碎音），不要写动作、不要写旁白，'
        + '也不要写环境音（嗡嗡声、电流声这类既不是台词也不是人声）。',
      '',
      '格式示例（照这个长度和格式写）：',
      '　[soft tone][whispering] 你怎么还没睡呀……我都醒了有一会儿了，听着你在那边翻身……',
      '　[inhale] 我只是……有点想你了。也没别的事，就是忽然想听听你的声音，没打扰你吧？',
      '　[short pause][chuckling] 好啦，别笑我……我说完这句就不说了，你先去忙你的……'
    ];
    var warn = voiceish(cur) ? '' : '\n· 注意：原句看起来像旁白而不是台词，改写后必须变成能直接念出来的话。';
    return L.join('\n') + warn;
  }

  /* 把结果收拾成一句干净台词：剥引号、剥标签注释、压成一行、去标记后算长度 */
  function tidyLine(t) {
    t = String(t || '')
      .replace(/<[^>]{1,40}>/g, ' ')                       // 各种标签
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/^[\s"'「『]+|[\s"'」』]+$/g, '')            // 首尾引号
      // 保留换行 —— 结论是"2-3 行、每行带标记"，压成一行就把结构毁了
      .split(/[\r\n]+/)
      .map(function (l) { return l.replace(/^[\s"'「『]+|[\s"'」』]+$/g, '').replace(/\s{2,}/g, ' ').trim(); })
      .filter(function (l) { return l; })
      .join('\n');
    var bare = t.replace(/\[[^\]]*\]\s*/g, '').replace(/[\r\n]+/g, ' ').trim();
    return { line: t, bare: bare, lines: t ? t.split('\n').length : 0 };
  }

  function rewriteVoice(dir) {
    var rec = RELAY.target;
    if (!rec) return;
    var inp = $('#relay-input'), goB = $('#relay-go'), tg = $('#relay-target');
    var oldLabel = goB ? goB.textContent : '';
    if (goB) { goB.disabled = true; goB.textContent = '生成中…'; }
    if (tg) tg.innerHTML = '正在让模型重写…（只发一句短提示，不注入角色卡）';

    var res = BRIDGE.genRaw({
      user_input: rewritePrompt(rec.voice, dir),
      should_stream: false,
      should_silence: false
    });
    // 没接酒馆（离线演示）时用假的顶上，否则这一页的重写会直接报错、看不出效果
    var demo = false;
    if (!res) { res = BRIDGE.mockRaw({ user_input: dir }); demo = true; }
    if (!res) {
      if (goB) { goB.disabled = false; goB.textContent = oldLabel; }
      if (tg) tg.innerHTML = '这个环境没有生成接口，重写用不了';
      toast('没拿到生成接口');
      return;
    }

    var handle = function (text) {
      if (goB) { goB.disabled = false; goB.textContent = oldLabel; }
      var o = tidyLine(typeof text === 'string' ? text : (res && res.text) || '');
      var line = o.line;
      if (!line) {
        if (tg) tg.innerHTML = '没生成出内容，再试一次或换个说法';
        toast('重写失败：空结果');
        return;
      }
      /* 收紧尺度随多行放宽：单行上限约 40 字、整段约 120 字。
         原来的 26 字是给单行台词定的，多行台词照那个卡会把结果削掉大半。 */
      var linesArr = line.split('\n');
      if (o.bare.length > 120) {
        line = linesArr.slice(0, 3).join('\n');
        o = tidyLine(line);
      }
      if (!voiceish(line) && o.bare.length > 60) {
        if (tg) tg.innerHTML = '模型这次写成了旁白，没采用 —— 换个说法再试一次';
        toast('这次写成旁白，没采用');
        return;
      }
      // 落盘：台词换掉，音色与口气按新台词重算（原文可还原）
      if (!rec.prev) rec.prev = rec.voice;
      rec.voice = line;
      lineEl(rec);
      var bar = rec.root.querySelector('.vbar');
      if (VOC.voiceOn()) vbarFor(rec, bar, true); else if (bar) bar.remove();
      if (tg) tg.innerHTML = '已改成：<b>' + esc4(tgText(rec)) + '</b>';
      var rv = $('#relay-revert');
      if (rv) rv.hidden = false;
      if (inp) inp.value = '';
      scrollFeed();
      toast(demo ? '台词已重写（演示模式：本地假数据）' : '台词已重写', demo ? 3200 : 2000);
    };

    if (res && res.then) res.then(handle, function () { handle(''); });
    else handle('');
  }

  /* 重写栏的接线 */
  (function bindRelay() {
    var form = $('#relay-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = $('#relay-input');
        var dir = inp ? inp.value.trim() : '';
        if (!RELAY.target) { toast('先点某一条下面的「✎ 重写这句」'); return; }
        if (!dir) { toast('写一句修改方向，比如「语速更慢一点」'); return; }
        rewriteVoice(dir);
      });
    }
    onEl('#relay-cancel', 'click', clearRelay);
    onEl('#relay-revert', 'click', function () {
      var rec = RELAY.target;
      if (!rec || !rec.prev) { toast('这一条没有可还原的原文'); return; }
      rec.voice = rec.prev;
      rec.prev = '';
      lineEl(rec);
      var bar = rec.root.querySelector('.vbar');
      if (VOC.voiceOn()) vbarFor(rec, bar, false); else if (bar) bar.remove();
      this.hidden = true;
      var tg = $('#relay-target');
      if (tg) tg.innerHTML = '已还原：<b>' + esc4(tgText(rec)) + '</b>';
      toast('已还原原来的台词');
    });
  })();

  /* =========================================================
   * 9. 启停与事件绑定
   * ======================================================= */
  /* 只把装置跑起来，不触发 AI。
     给"她自己按下启动键"这条路径用——那是回复里发生的事，
     不该反过来再叫一次生成。 */
  function startSilent() {
    if (S.on) return false;
    S.on = true;
    wakeLoop();       // 装置跑起来了，把渲染循环拉起来（关着时它不跑）
    S.beg = 0;        // 新的一轮，请求次数清零
    paintTargetLock();   // 装置跑起来了，作用对象先锁住
    S.t = 0;
    S.clock = 0;
    S.aro = 0;
    S.stage = 1;
    S.hi = false;       // 新一轮：满值锁解除
    S.slow = 1;         // 新一轮：冲刺留下的减速清掉（贴上/拿起是玩家设置，保留）
    S.stopReason = '';
    lastPhys = 0;
    if (S.audio) AUD.start();
    render();
    return true;
  }

  var HOLDER_SKIP_CARDS = {};
  var LAUNCH_MODAL = { forStart: false, needMount: false, needHolder: false };

  /* 判断点击「启 动」前当前角色卡是否尚未装配装置世界书：
     - 离线演示模式无需装配；
     - 已挂脚本世界书（且书在库里）或卡片自带 TOY·LINK 联动书（且未手动拔出）视为已就绪；
     - 其余（全新未装配 / 已拔出清理 / 残留空绑定）启动前都弹窗确认，避免未装配空转或误触偷挂。 */
  function needsMountBeforeStart() {
    var st = inspectMountStatus();
    if (st.demo) return false;
    if (st.optOut) return true;
    if (st.bound && st.inLib) return false;
    if (st.extras.length > 0) return false;
    return true;
  }

  function paintWearerPill() {
    var bar = $('#wearer-bar');
    var txt = $('#wearer-txt');
    var btn = $('#btn-wearer');
    if (!bar || !txt || !btn) return;
    var raw = rawCharName();
    var h = String(S.holder || '').trim();
    var sysCard = looksLikeSystemCard(raw);
    var needM = needsMountBeforeStart();
    if (S.target === 'self') {
      if (!needM) { bar.hidden = true; return; }
      bar.hidden = false;
      bar.classList.add('warn');
      txt.innerHTML = '当前卡 <b>未装配</b>（点启动将确认装配）';
      btn.textContent = '立即装配';
      btn.dataset.act = 'mount';
      btn.classList.toggle('locked', S.on);
      btn.title = '立即将装置设定装配到当前角色卡';
      return;
    }
    if (!sysCard && !h && !needM) { bar.hidden = true; return; }
    bar.hidden = false;
    var roleLbl = (S.target === 'user') ? '操控者' : '佩戴对象';
    if (!sysCard && !h && needM) {
      bar.classList.add('warn');
      txt.innerHTML = '当前卡「' + esc4(raw) + '」<b>未装配</b>';
      btn.textContent = '立即装配';
      btn.dataset.act = 'mount';
      btn.classList.toggle('locked', S.on);
      btn.title = '立即将装置设定装配到当前角色卡';
      return;
    }
    btn.dataset.act = 'pick';
    if (h) {
      bar.classList.toggle('warn', needM);
      txt.innerHTML = roleLbl + '：<b>' + esc4(h) + '</b>' + (needM ? ' · 未装配' : '');
      btn.textContent = '换人';
    } else {
      bar.classList.add('warn');
      txt.innerHTML = roleLbl + '：<b>未指定角色' + (needM ? ' · 未装配' : '') + '</b>';
      btn.textContent = '选人';
    }
    btn.classList.toggle('locked', S.on);
    btn.title = S.on ? '装置运行中，先停止才能换人' : '选择或输入当前具体角色名';
  }

  function openLaunchModal(opts) {
    var modal = $('#holder-modal');
    if (!modal) return;
    opts = opts || {};
    var forStart = !!opts.forStart;
    var needMount = !!opts.needMount;
    var needHolder = !!opts.needHolder;
    LAUNCH_MODAL = { forStart: forStart, needMount: needMount, needHolder: needHolder };

    var title = $('#hm-title');
    var sub = $('#hm-sub');
    var picker = $('#hm-picker');
    var chips = $('#hm-chips');
    var empty = $('#hm-empty');
    var inp = $('#hm-input');
    var okBtn = $('#hm-ok');
    var skipBtn = $('#hm-skip');
    var localBtn = $('#hm-local');
    var raw = rawCharName();
    var st = inspectMountStatus();
    var displayTarget = String(S.holder || '').trim() || raw;

    if (needMount && needHolder) {
      if (title) title.textContent = '先选角色，再装配启动';
      if (sub) {
        sub.innerHTML = '角色卡 <b>' + esc4(raw) + '</b> 目前' + (st.optOut ? '已拔出清理' : '尚未装配')
          + '，且像剧情/多人卡；选好具体角色后，点下方按钮一键装配世界书并启动。';
      }
      if (okBtn) okBtn.textContent = '装配并启动';
      if (skipBtn) { skipBtn.hidden = false; skipBtn.textContent = '用卡名装配启动'; }
      if (localBtn) localBtn.hidden = false;
    } else if (needMount) {
      if (title) title.textContent = (st.optOut ? '重新装配到「' : '装配到「') + displayTarget + '」并启动？';
      if (sub) {
        sub.innerHTML = st.optOut
          ? '角色卡 <b>' + esc4(raw) + '</b> 此前已拔出清理。重新装配世界书与实时注入后，AI 才能感知装置运行；也可仅本地试玩（不给卡留任何痕迹）。'
          : '角色卡 <b>' + esc4(raw) + '</b> 尚未装配「' + WB_NAME + '」。装配后 AI 才会联动响应；不玩时可在设置页一键拔出彻底清理。';
      }
      if (okBtn) okBtn.textContent = '装配并启动';
      if (skipBtn) skipBtn.hidden = true;
      if (localBtn) localBtn.hidden = false;
    } else if (forStart) {
      if (title) title.textContent = (S.target === 'user') ? '遥控器交给谁拿？' : '这台装置戴在谁身上？';
      if (sub) {
        sub.innerHTML = '当前卡 <b>' + esc4(raw) + '</b> 像剧情/多人卡；选定或填入具体角色名后，世界书与实时状态会精准绑定到 TA。';
      }
      if (okBtn) okBtn.textContent = '确认并启动';
      if (skipBtn) { skipBtn.hidden = false; skipBtn.textContent = '直接用卡名启动'; }
      if (localBtn) localBtn.hidden = true;
    } else {
      if (title) title.textContent = (S.target === 'user') ? '切换遥控器操控者' : '切换装置佩戴对象';
      if (sub) {
        sub.innerHTML = '从下方点选或输入当前卡 <b>' + esc4(raw) + '</b> 中的具体角色名，留空则恢复使用角色卡名。';
      }
      if (okBtn) okBtn.textContent = '确认切换';
      if (skipBtn) skipBtn.hidden = true;
      if (localBtn) localBtn.hidden = true;
    }

    if (picker) picker.hidden = !needHolder;
    if (needHolder) {
      var cands = guessCharCandidates();
      if (chips) {
        chips.innerHTML = '';
        cands.forEach(function (name) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'hm-chip' + (name === S.holder ? ' on' : '');
          b.textContent = name;
          b.dataset.name = name;
          chips.appendChild(b);
        });
      }
      if (empty) empty.hidden = cands.length > 0;
      if (inp) {
        inp.value = String(S.holder || (cands.length === 1 ? cands[0] : '')).trim();
        if (chips && inp.value) {
          var cs = chips.children;
          for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', cs[i].dataset.name === inp.value);
        }
      }
    }
    modal.hidden = false;
    if (needHolder) {
      setTimeout(function () { if (inp) { try { inp.focus(); inp.select(); } catch (e) { /* noop */ } } }, 30);
    } else {
      setTimeout(function () { if (okBtn) { try { okBtn.focus(); } catch (e) { /* noop */ } } }, 30);
    }
  }

  function closeHolderModal() {
    var modal = $('#holder-modal');
    if (modal) modal.hidden = true;
    LAUNCH_MODAL = { forStart: false, needMount: false, needHolder: false };
  }

  function mountAndStart(holderName, updateHolder) {
    if (updateHolder) {
      var v = String(holderName || '').trim().slice(0, 24);
      S.holder = v;
      if (v) rememberHolder(v);
      var sh = $('#s-holder');
      if (sh) sh.value = v;
    }
    setCardOptOut(false);
    S.manageWb = true;
    S.inject = true;
    closeHolderModal();
    bindSettings();
    persist();
    syncWorldbook(true, 'mount', function () {
      paintMountStatus();
      paintWearerPill();
      start(true, false);
    });
  }

  function applyHolderChoice(name, alsoStart, needMount) {
    if (needMount) {
      mountAndStart(name, true);
      return;
    }
    var v = String(name || '').trim().slice(0, 24);
    S.holder = v;
    if (v) rememberHolder(v);
    var sh = $('#s-holder');
    if (sh) sh.value = v;
    closeHolderModal();
    persist();
    syncWorldbook(true, 'updateOnly');
    bindSettings();
    paintMountStatus();
    paintWearerPill();
    syncVars(true);
    if (!$('#v-config').hidden) { lastStatePaint = Date.now(); $('#state-box').value = stateText(true); }
    if (alsoStart) {
      start(true, false);
    } else {
      toast(v ? '当前对象已切为 ' + v : '已恢复使用角色卡名', 2400);
    }
  }

  onEl('#btn-wearer', 'click', function () {
    if (this.dataset.act === 'mount') {
      HAP.tap(18);
      setCardOptOut(false);
      S.manageWb = true;
      S.inject = true;
      bindSettings();
      persist();
      toast('正在装配到当前角色卡…');
      syncWorldbook(false, 'mount', function () {
        syncVars(true);
        bindSettings();
        paintMountStatus();
        paintWearerPill();
      });
      return;
    }
    if (S.on) {
      HAP.tap([0, 18, 22, 18]);
      toast('装置运行中，先停止才能换人', 2400);
      return;
    }
    HAP.tap(16);
    openLaunchModal({ forStart: false, needMount: false, needHolder: true });
  });
  onEl('#hm-chips', 'click', function (e) {
    var b = e.target.closest ? e.target.closest('.hm-chip') : null;
    if (!b) return;
    var inp = $('#hm-input');
    var nm = b.dataset.name || '';
    HAP.tap(16);
    // 已选中再点一次直接确认，否则填入输入框并高亮
    if (b.classList.contains('on') && inp && inp.value.trim() === nm) {
      applyHolderChoice(nm, LAUNCH_MODAL.forStart, LAUNCH_MODAL.needMount);
      return;
    }
    var cs = $('#hm-chips').children;
    for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', cs[i] === b);
    if (inp) inp.value = nm;
  });
  onEl('#hm-ok', 'click', function () {
    if (!LAUNCH_MODAL.needHolder) {
      if (LAUNCH_MODAL.needMount) mountAndStart(null, false);
      else closeHolderModal();
      return;
    }
    var inp = $('#hm-input');
    var v = inp ? String(inp.value || '').trim() : '';
    if (!v && LAUNCH_MODAL.forStart) {
      toast(LAUNCH_MODAL.needMount ? '请输入角色名，或点下方「用卡名装配启动」' : '请输入角色名，或点下方「直接用卡名启动」', 2400);
      if (inp) inp.focus();
      return;
    }
    applyHolderChoice(v, LAUNCH_MODAL.forStart, LAUNCH_MODAL.needMount);
  });
  onEl('#hm-skip', 'click', function () {
    HOLDER_SKIP_CARDS[cardKey()] = true;
    var needM = LAUNCH_MODAL.needMount;
    closeHolderModal();
    if (needM) mountAndStart(null, false);
    else start(true, false);
  });
  onEl('#hm-local', 'click', function () {
    closeHolderModal();
    start(true, true);
  });
  onEl('#hm-cancel', 'click', closeHolderModal);
  onEl('#holder-modal', 'click', function (e) {
    if (e.target && e.target.id === 'holder-modal') closeHolderModal();
  });
  onEl('#hm-input', 'keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); var ok = $('#hm-ok'); if (ok) ok.click(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeHolderModal(); }
  });

  function start(skipPrecheck, localOnly) {
    if (S.on) return;
    if (!skipPrecheck) {
      var needM = needsMountBeforeStart();
      var needH = (S.target !== 'self' && !String(S.holder || '').trim()
        && looksLikeSystemCard(rawCharName()) && !HOLDER_SKIP_CARDS[cardKey()]);
      if (needM || needH) {
        HAP.tap(18);
        openLaunchModal({ forStart: true, needMount: needM, needHolder: needH });
        return;
      }
    }
    S.lastEvent = '装置启动，' + modeById(S.mode).name + ' 模式 ' + hz().toFixed(1) + ' Hz';
    pushAction(act(
      '按下遥控器的启动键，装置开始运行：' + modeById(S.mode).name + ' 模式，频率 ' + hz().toFixed(1) + ' Hz，强度 ' + S.pow + '%',
      '把遥控器拿在手里，按下了启动键：' + modeById(S.mode).name + ' 模式，频率 ' + hz().toFixed(1) + ' Hz，强度 ' + S.pow + '%'));
    startSilent();
    HAP.tap([0, 45, 70, 45]);   // 启动：两下，给点仪式感
    if (!localOnly) {
      syncWorldbook(true, 'ensure', function () { paintMountStatus(); paintWearerPill(); });
    }
    voiceOnStart();             // 语音已开的话，这里把振动音拉起来、顺手预热音集
    // 每一轮重新掷"这次要为难你几回"，2 或 3
    S.beg = 0;
    S.begNeed = 2 + Math.round(Math.random());
    paintBeg();
    render();
    if (!localOnly) syncVars(true);   // 启动后立刻写入 toy_state，防止关自动反应时 4 秒内发消息仍读到待机态
    if (localOnly || (BRIDGE.ready && (isCardOptOut() || (!S.manageWb && !S.inject)))) {
      toast('已仅本地试玩（当前未装配，AI 不会感知装置运行）', 4000);
    } else if (BRIDGE.ready && S.target !== 'self' && !String(S.holder || '').trim() && looksLikeSystemCard(rawCharName())) {
      toast('装置已启动 · 当前卡名像剧情/多人卡，可随时点顶部「选人」指定角色', 4600);
    } else {
      toast('装置已启动');
    }
    if (S.auto && !localOnly) toast('自动反应开着：状态变化会让 AI 新生成回复', 3200);
    if (!localOnly) setTimeout(function () { react('start'); }, 260);
  }
  function stop(reason, silent) {
    if (!S.on) return;
    S.on = false;
    S.stopReason = reason || '玩家手动关闭';
    S.lastEvent = '装置停止（' + S.stopReason + '）';
    pushAction((S.stopReason === '玩家手动关闭')
      ? act('按下遥控器的关闭键，装置停下', '把遥控器关掉，装置停下')
      : '装置因「' + S.stopReason + '」自行停下，没有人碰遥控器');
    HAP.kill();   // 先把跟随震动掐掉，不然会震完剩下的一段
    AUD.stop();
    VOC.stopAll();   // 振动音和语音一起收，别让声音留在装置停之后
    S.beg = 0;    // 停了就不用再求了
    S.hi = false; // 满值锁随停机解除；下次启动是从头爬，不是从"已满"接着算
    S.slow = 1;   // 减速也一起清掉，别把上一次冲刺的惩罚带到下一轮
    paintBeg();
    paintTargetLock();   // 停了，作用对象可以换了
    render();
    syncVars(true);   // 停止要立刻反映到变量，不能等下一次定时同步
    if (silent) { HAP.tap(50); return; }   // 她自己关的，不必再叫一次生成
    HAP.tap(70);   // 停止：一下长的，手感上收得住
    toast('装置已停止');
    setTimeout(function () { react('stop'); }, 240);
  }

  function buildModes() {
    var box = $('#modes');
    box.innerHTML = '';
    MODES.forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'mode' + (m.id === S.mode ? ' on' : '');
      b.dataset.id = m.id;
      b.title = m.desc;
      b.disabled = (S.target === 'user');   // 只读仪表：真禁用，连程序化点击也拦
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor">' + m.icon + '</svg><span>' + m.name + '</span>';
      b.addEventListener('click', function () { setMode(m.id); });
      box.appendChild(b);
    });
    LAST_MODE_LOCK = '';   // 重建之后签名作废，强制重画一次
    paintModeLocks();      // 临界 / 冲刺 的初始锁定状态
  }
  function setMode(id) {
    if (S.target === 'user') return;   // 遥控器不在玩家手里，档位点了也不算
    if (!modeUnlocked(id)) {
      // 锁着就明说为什么 —— 用 aria-disabled 而不是 disabled 就是为了留这条路
      toast(id === 'edge' ? '「临界」还没解锁：进入第 5 阶段才可用'
        : '「冲刺」还没解锁：阶段值满了才可用', 2600);
      return;
    }
    if (S.mode === id) return;
    if (id !== 'rush') S.prevMode = id;
    S.mode = id;
    var m = modeById(id);
    if (S.recFreq) {
      $('#freq').value = m.rec;
      paintSlider($('#freq'));
      S.freq = m.rec;
      syncSliders();
    }
    S.lastEvent = '切换到「' + m.name + '」模式' + (S.recFreq ? '，频率适配至 ' + hz().toFixed(1) + ' Hz' : '');
    HAP.tap(22);   // 切模式：一下短促的确认
    pushAction(act('在遥控器上把模式切到「' + m.name + '」', '把遥控器上的模式拨到「' + m.name + '」')
      + (S.recFreq ? '，频率随之拨到 ' + hz().toFixed(1) + ' Hz' : ''));
    var nodes = $('#modes').children;
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('on', nodes[i].dataset.id === id);
    render();
    if (S.on) syncVars(true);   // 运行中切模式立刻同步变量，不等 4 秒心跳
    react('mode');
  }

  function syncSliders() { render(); }

  // 拖动滑杆会连续触发 input：等手停下来再叫 AI，避免一次调整说三遍
  var REACT_DEBOUNCE = 0;
  function scheduleReact(kind) {
    clearTimeout(REACT_DEBOUNCE);
    REACT_DEBOUNCE = setTimeout(function () { if (S.on) syncVars(true); react(kind); }, 750);
  }

  $('#freq').addEventListener('input', function (e) {
    var oldHzNum = hz(), oldHz = oldHzNum.toFixed(1);
    S.freq = +e.target.value;
    var newHzNum = hz(), newHz = newHzNum.toFixed(1);
    paintSlider(e.target);
    if (Math.abs(S.freq - LAST_FREQ_PUSH) >= 9) {
      LAST_FREQ_PUSH = S.freq;
      S.lastEvent = '频率' + (newHzNum >= oldHzNum ? '提升' : '降低') + '至 ' + newHz + ' Hz';
      pushAction(act('把频率从 ' + oldHz + ' Hz 拨到 ' + newHz + ' Hz', '把频率拨到 ' + newHz + ' Hz'));
      scheduleReact('freq');
    }
    render();
  });
  $('#pow').addEventListener('input', function (e) {
    var oldPow = S.pow;
    S.pow = +e.target.value;
    paintSlider(e.target);
    if (Math.abs(S.pow - LAST_POW_PUSH) >= 12) {
      LAST_POW_PUSH = S.pow;
      S.lastEvent = '强度调整至 ' + S.pow + '%';
      pushAction(act('把强度从 ' + oldPow + '% 推到 ' + S.pow + '%', '把强度推到 ' + S.pow + '%'));
      scheduleReact('power');
    }
    render();
  });
  $('#dur').addEventListener('input', function (e) {
    S.limit = +e.target.value;
    paintSlider(e.target);
    markDurChip();
    S.lastEvent = S.limit === 0 ? '取消限时' : '限时 ' + S.limit + ' 分钟';
    render();
  });
  $('#dur-chips').addEventListener('click', function (e) {
    var b = e.target.closest('.chip'); if (!b) return;
    S.limit = +b.dataset.d;
    $('#dur').value = S.limit;
    paintSlider($('#dur'));
    markDurChip();
    S.lastEvent = S.limit === 0 ? '取消限时' : '限时 ' + S.limit + ' 分钟';
    render();
  });
  function markDurChip() {
    var cs = $('#dur-chips').children;
    for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', +cs[i].dataset.d === S.limit);
  }

  $('#power').addEventListener('click', function () { S.on ? stop() : start(); });

  /* 底栏那颗「立即反应一次」：催一条新回复，装置状态一点都不动。
     不看装置开没开、不改阶段值、不动档位 —— 它就是"催一下"。
     （以前这里是「冲击一次」：同样是生成，却顺手把阶段值 +26，
       想让 TA 说句话都得先付出状态代价。） */
  $('#btn-now').addEventListener('click', function () {
    /* 输入框里有字就带上：它先作为"你说的话"落进聊天，再连同装置状态交给 AI。
       没字就还是老行为 —— 纯粹催一下。 */
    var box = $('#now-text');
    var said = box ? String(box.value || '').trim() : '';
    HAP.tap(28);
    S.lastEvent = '玩家催了一次反应';
    pushAction(act('按下了面板上的「立即反应一次」', '按下了「立即反应一次」'));
    if (said) {
      if (box) box.value = '';
      toast('已发出去，等 TA 回应…', 2200);
    } else {
      toast('已催 TA 反应一次', 2000);
    }
    react('manual', true, said);
  });

  function toggleBtn(el, key, after) {
    el.addEventListener('click', function () {
      S[key] = !S[key];
      el.classList.toggle('on', S[key]);
      // 「自动反应」碰过就盖章：记下"用户从这个版本开始自己管它"。
      // 早于 AUTO_DEFAULT_FROM 的旧值会被 restore 判成"旧默认塞进去的"而丢弃。
      if (key === 'auto') { S.autoTouched = true; if (!AUTO_SET_STAMP) AUTO_SET_STAMP = VERSION; }
      if (after) after();
      bindSettings();
      persist();
    });
  }
  toggleBtn($('#c-auto'), 'auto');
  toggleBtn($('#c-freeze'), 'freezeOnGen', function () {
    toast(S.freezeOnGen ? 'AI 出字期间累积会暂停，等它写完再走' : '累积不再暂停，AI 出字期间装置照常推进');
  });
  toggleBtn($('#c-haptap'), 'hapticTap', function () {
    if (!S.hapticTap) HAP.kill();
    else HAP.tap([0, 40, 60, 40]);   // 打开时立刻给一下，让人知道自己开对了
  });
  toggleBtn($('#c-hapfol'), 'hapticFollow', function () {
    if (!S.hapticFollow) HAP.kill();
  });
  toggleBtn($('#c-audio'), 'audio', function () {
    if (S.audio) { AUD.start(); AUD.update(S.on ? S.env : 0, hz()); }
    else AUD.stop();
  });
  // 底栏那颗「立即反应一次」就是唯一的入口，联动面板里不再重复一颗

  /* 请求 TA 停下。按下去不算数——得看 TA 这一轮肯不肯。
     默认一求就停；开了「TA 未必肯听」之后要两三回，但脚本保证求满就一定停。 */
  $('#beg-stop').addEventListener('click', function () {
    if (S.target !== 'user') return;
    if (!S.on) { toast('装置本来就停着'); return; }
    S.beg = Math.min(S.beg + 1, 3);
    HAP.tap([0, 35, 30, 35]);
    S.lastEvent = '你第 ' + S.beg + ' 次开口请求 ' + charName() + ' 把装置停下';
    pushAction('开口请求 ' + charName() + ' 把装置停下');
    paintBeg();
    react('beg', true);
  });

  // 冻结提示本身可以点：卡住时同时解掉 HOLD 与 BUSY 两条锁
  $('#freeze-tip').addEventListener('click', function () {
    holdOff();
    markIdle();
    render();
    toast('已手动继续：剧情时间恢复流动');
  });

  // 反应页不再有输入栏：要对 TA 说话就在酒馆自己的输入框里说，
  // 这里只负责把反应（文字 + 语音）摆出来。原来的 say-form 处理整段撤掉了。

  $('#c-sync').addEventListener('click', function () {
    if (syncVars(false)) toast('已写入聊天变量');
    else toast('未检测到酒馆环境');
  });
  $('#c-copy').addEventListener('click', function () {
    copyToClipboard(stateText(true), '快照已复制');
  });
  /* ---------- 复制文本 ----------
     沙箱 iframe 里写剪贴板经常是"假成功"：execCommand('copy') 失败时只返回 false、
     不抛错，而 navigator.clipboard.writeText 在部分宿主里会 resolve 但没写进去。
     老的 fallbackCopy 没看返回值，于是弹了「已复制」而剪贴板是空的 —— 用户粘不上。
     现在逐级尝试并把结果如实返回；全失败时把文本选中亮出来，让人按 Ctrl/Cmd+C 或长按复制。 */
  function revealForManualCopy(t) {
    try {
      var hd = hostDoc();
      var ta = hd.createElement('textarea');
      ta.value = t; ta.readOnly = true;
      ta.setAttribute('style', 'position:fixed; left:8px; right:8px; bottom:8px; height:46px; z-index:2147483005;'
        + 'font-size:12px; padding:6px 8px; border:1px solid var(--line); border-radius:8px;'
        + 'background:rgba(20,8,24,.96); color:var(--text,#f4ece3); box-sizing:border-box;');
      var host = hd.body || (hostWin().document && hostWin().document.body);
      if (!host) return false;
      host.appendChild(ta);
      try { ta.scrollIntoView({ block: 'center' }); } catch (e) { /* noop */ }
      try { ta.focus(); } catch (e) { /* noop */ }
      try { ta.select(); ta.setSelectionRange(0, t.length); } catch (e) { /* noop */ }
      setTimeout(function () { try { ta.remove(); } catch (e) { /* noop */ } }, 9000);
      return true;
    } catch (e) { return false; }
  }
  /* 返回 done() 表示"已经进了剪贴板"；fail(t) 表示没写成功，由调用方给退路。 */
  function copyTextAsync(t, done, fail) {
    t = String(t == null ? '' : t);
    var ok = function () { done && done(); };
    var no = function () { fail ? fail(t) : (done && done()); };
    var legacy = function () {
      var wrote = false;
      try {
        var hd = hostDoc();
        var ta = hd.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', '');
        ta.setAttribute('style', 'position:fixed; top:0; left:0; width:1px; height:1px; opacity:0;');
        (hd.body || hd.documentElement).appendChild(ta);
        ta.focus(); ta.select();
        try { ta.setSelectionRange(0, t.length); } catch (e) { /* noop */ }
        wrote = !!(hd.execCommand && hd.execCommand('copy'));   // ← 关键：以前没查这个返回值
        ta.remove();
      } catch (e) { wrote = false; }
      wrote ? ok() : no();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(ok, legacy);
    } else legacy();
  }
  // 复制 + 统一反馈：#c-copy 那类按钮用它
  function copyToClipboard(t, okMsg) {
    copyTextAsync(t, function () { toast(okMsg || '已复制', 1600); }, function (txt) {
      if (revealForManualCopy(txt)) toast('这个环境不让写剪贴板 —— 文本已选中，按 Ctrl/Cmd+C 复制', 6000);
      else toast('复制没成功，请手动记下：' + String(txt).slice(0, 40), 6000);
    });
  }
  $('#c-wipe').addEventListener('click', function () {
    $('#feed').innerHTML = feedEmptyHtml();
    toast('记录已清空');
  });
  $('#c-reset').addEventListener('click', function () {
    stop();
    S.t = 0; S.aro = 0; S.peak = 0; S.stage = 1; S.env = 0;
    S.lastEvent = '装置复位';
    hist.length = 0;
    render();
    toast('装置已复位');
  });

  // 设置页
  function bindSettings() {
    $('#s-auto').classList.toggle('on', S.auto);
    var wbSw = $('#s-wb');
    if (wbSw) wbSw.classList.toggle('on', S.manageWb);
    var sendBtn = $('#s-send');
    if (sendBtn) sendBtn.textContent = (S.sendMode === 'slash' ? 'slash /trigger' : 'generate');
    var bodyBtn = $('#s-body');
    if (bodyBtn) bodyBtn.textContent = (S.body === 'male' ? '男性' : '女性');
    var holderIn = $('#s-holder');
    if (holderIn) {
      holderIn.value = S.holder || '';
      holderIn.placeholder = rawCharName();   // 留空时用的就是它，直接摆给人看
    }
    var devBox = $('#s-dev');
    if (devBox) {
      for (var di = 0; di < devBox.children.length; di++) {
        devBox.children[di].classList.toggle('on', devBox.children[di].getAttribute('data-dev') === S.dev);
      }
    }
    var devNote = $('#s-dev-note');
    if (devNote) devNote.textContent = devOf().note;
    var expSw = $('#s-explicit');
    if (expSw) expSw.classList.toggle('on', S.explicit);
    var scaleNote = $('#s-scale-note');
    if (scaleNote) {
      scaleNote.innerHTML = S.explicit
        ? '<b>当前：直写。</b>体内的感觉、装置怎么震、顶点怎么来，照写。<br>'
          + '关掉换成「忍耐 · 假装镇定」：不写体内，只写呼吸、姿态、手在抓什么、话说得完不完整、'
          + '声音从哪里出来，以及对周围事物的失手。'
        : '<b>当前：忍耐 · 假装镇定。</b>不写体内感觉与生理机制；顶点写成「装不住了」的那一下与之后的收拾，'
          + '主体是「还在装」。<br>改的是脚本自动建的那本世界书；用角色卡自带世界书时，'
          + '靠状态注入里那条同款禁令兜底。';
    }
    $('#s-beg').classList.toggle('on', S.begDocile);
    var cFreeze = $('#c-freeze');
    if (cFreeze) cFreeze.classList.toggle('on', S.freezeOnGen);
    $('#s-freeze').classList.toggle('on', S.freezeOnGen);
    $('#s-inject').classList.toggle('on', S.inject);
    $('#s-stage').classList.toggle('on', S.stageForce);
    $('#s-reset').classList.toggle('on', S.resetOnPeak);
    $('#s-recfreq').classList.toggle('on', S.recFreq);
    $('#s-drive').textContent = (S.drive === 'inner' ? '面板内生成' : '酒馆聊天');
    $('#s-cd').value = S.cd;
    $('#s-gain').value = S.gain;
    $('#s-dashrate').value = S.dashRate;
    $('#c-auto').classList.toggle('on', S.auto);
    $('#c-haptap').classList.toggle('on', S.hapticTap);
    $('#c-hapfol').classList.toggle('on', S.hapticFollow);
    $('#c-audio').classList.toggle('on', S.audio);

    // 震动这条要说清两件事：哪个开关管什么，以及这台设备到底震不震得起来
    var hapHint = $('#hap-hint');
    if (hapHint) {
      if (!HAP.ok()) {
        hapHint.innerHTML = '<b>这台设备拿不到马达。</b>iOS / Safari 全平台都没有 Vibration 接口，'
          + '开关留着不影响使用，但按下不会有震动 —— 想要手感就打开上面的「声波模拟」，用低频声代替。';
      } else {
        hapHint.innerHTML = '<b>按键震动</b>管的是操作手感：切模式、启停、切换作用对象各给一下不同长度的短震。'
          + '<b>跟随震动</b>管的是装置运行时按实时频率一直震 —— 默认关着，因为手机马达分辨不出频率，'
          + '实际听到的是断续的哒哒声，而且持续运转费电发热，也盖不住其它通知。';
      }
    }

    // 自动反应是个会花额度的开关，界面上必须说清楚它到底做什么
    var autoBtn = $('#c-auto');
    if (autoBtn) autoBtn.textContent = '自动反应 · ' + (S.auto ? '开' : '关');
    var autoHint = $('#auto-hint');
    if (autoHint) {
      autoHint.innerHTML = S.auto
        ? '<b>自动反应：开。</b>模式切换、频率大幅调整、阶段跃迁、临界爆发，都会让 AI <b>立刻新生成一条回复</b>。'
          + '这会消耗额度，也会写进聊天记录。不需要时点上面的开关关掉，装置本身照常运行。'
        : '<b>自动反应：关。</b>装置照常运行、状态照常同步给角色，但不会主动叫 AI 说话。'
          + '想让它开口就点「立刻反应一次」。';
    }
    var setAuto = $('#s-auto-note');
    if (setAuto) {
      setAuto.textContent = S.auto
        ? '当前：开。装置状态变化会自动触发 AI 生成。'
        : '当前：关。装置运行时不产生新的 AI 回复。';
    }
    paintTarget();
  }

  /* 作用对象：首页顶部的分段开关。
     切到「自己」后整台机器换一套身份——不是换几个参数，而是从"遥控台"变成"只读仪表"：
     配色换成酒红、档位控件锁住、当前档位只等 TA 的回复来更新。
     第三档「自己玩」：遥控器在玩家自己手里，所以和 char 档一样是可操作的梅紫遥控台，只是没有 TA。 */
  function paintTarget() {
    var user = (S.target === 'user');
    var selfT = (S.target === 'self');
    // 画布上色跟着主题走
    var tc = THEME_RGB[S.target] || THEME_RGB.char;
    HOT_RGB = tc.hot; HOT_RGB_2 = tc.hot2; CYAN_RGB = tc.cyan;
    var shell = $('#shell');
    if (shell) {
      shell.classList.toggle('tgt-user', user);
      shell.classList.toggle('tgt-self', selfT);
    }
    var tb = $('#tgtbar');
    if (tb) tb.setAttribute('data-t', S.target);
    ['char', 'user', 'self'].forEach(function (k) {
      var b = $('#tgt-' + k); if (b) b.classList.toggle('on', S.target === k);
    });
    // 心声页：自己玩没有 TA
    var chatTab = $('.tab[data-go="chat"]');
    if (chatTab) chatTab.innerHTML = '<b>❖</b>' + heartLabel();
    var empty = $('#feed .feed-empty');
    if (empty) empty.outerHTML = feedEmptyHtml();

    // 档位控件降级为只读：看得见，点不动
    var dev = $('#v-device');
    if (dev) dev.classList.toggle('locked', user);
    ['#freq', '#pow', '#dur'].forEach(function (s) {
      var el = $(s); if (el) el.disabled = user;
    });
    // 模式卡用真 disabled：只靠 CSS 的 pointer-events 拦不住程序化点击
    var modesBox = $('#modes');
    if (modesBox) {
      for (var k = 0; k < modesBox.children.length; k++) modesBox.children[k].disabled = user;
    }
    var chips = $('#dur-chips');
    if (chips) {
      for (var i = 0; i < chips.children.length; i++) chips.children[i].disabled = user;
    }
    var lb = $('#lockbar');
    if (lb) lb.hidden = !user;
    var mt = $('#modes-tag');
    if (mt) mt.textContent = user ? '由 TA 决定' : '';

    // 参数面板原本用「未启动 · 调整只是预置」这个标记，两者不能打架；
    // render 会一并把启动键的文案改掉（"启动" → "催 TA 一次"）
    render();
    paintPending();
    paintBeg();
    paintTargetLock();
  }

  /* 等 TA 决定的中间态：催过一次、回复还没到。 */
  function paintPending() {
    var lb = $('#lockbar');
    if (!lb || S.target !== 'user') return;
    var b = lb.querySelector('b'), s = lb.querySelector('span');
    lb.classList.toggle('pending', !!S.pending);
    if (!b || !s) return;
    if (S.pending) {
      b.textContent = 'TA 正在决定这一轮怎么用…';
      s.textContent = '等这条回复写完，上面的档位就会跳到 TA 选的那一档。';
    } else {
      b.textContent = '遥控器在 TA 手里';
      s.textContent = '档位由 TA 决定。下面的按钮只是"催一下"，TA 回复到了这里才会更新成现在的档位。';
    }
  }

  /* 遥控器在 TA 手里时，玩家按的按钮只是"催一下"：
     从催下去到回复落地这段时间面板显示"TA 正在决定"，
     回复一到就切回当前档位——那正是 TA 刚选的那一档。
     90 秒兜底，免得请求失败时提示一直转着不走。 */
  var PD_TIMER = 0;
  function markPending(on) {
    clearTimeout(PD_TIMER);
    if (S.target !== 'user') { S.pending = false; paintPending(); return; }
    S.pending = !!on;
    paintPending();
    if (on) PD_TIMER = setTimeout(function () { markPending(false); }, 90000);
  }

  /* 请求停止：遥控器在 TA 手里时，玩家唯一还能做的事。
     文案随请求次数往上走，让人看得出已经求了几回。 */
  function paintBeg() {
    var bar = $('#begbar'), b = $('#beg-stop');
    if (!bar || !b) return;
    var user = (S.target === 'user');
    bar.hidden = !user;
    if (!user) return;
    var t = b.querySelector('b'), s = b.querySelector('i');
    if (t) {
      t.textContent = S.beg === 0 ? '请求 TA 停下' : (S.beg === 1 ? '再求一次' : '最后一次求 TA');
    }
    if (s) {
      if (!S.on) s.textContent = '装置已经停着了';
      else if (S.beg === 0) s.textContent = S.begDocile ? 'TA 会松口的' : 'TA 未必肯听';
      else if (S.begDocile || S.beg >= S.begNeed) s.textContent = '已经求了 ' + S.beg + ' 次 · TA 该松口了';
      else s.textContent = '已经求了 ' + S.beg + ' 次 · TA 还没答应（大概还要 ' + (S.begNeed - S.beg) + ' 次）';
    }
    b.disabled = !S.on;
  }

  /* 请求的落点。放在回复解析完之后判断：
     AI 自己肯停最好；没停的话看玩家求够了没有——默认模式求一次就兜底，
     顽固模式要两三回。不留兜底的话"说了会停"就落不了地。 */
  function settleBeg(hadReply) {
    if (S.target !== 'user' || S.beg <= 0) return;
    if (!hadReply) return;                          // 生成失败：留着计数，让人能再按
    if (!S.on) { S.beg = 0; paintBeg(); return; }   // TA 自己答应了
    if (S.begDocile || S.beg >= S.begNeed) {
      stop(charName() + '终于松了口', true);
      S.beg = 0;
      paintBeg();
      return;
    }
    paintBeg();
  }

  /* 装置运行中锁住作用对象切换。
     换对象要整本重写世界书，而装置还带着上一个对象的运行状态，
     两边对不上，AI 会同时收到两套设定。所以先停、后换。
     写得很轻，因为它每次启停都会被调到。 */
  function paintTargetLock() {
    var tb = $('#tgtbar');
    if (tb) {
      tb.classList.toggle('locked', S.on);
      tb.title = S.on ? '装置运行中，先停止才能换作用对象' : '';
    }
    paintWearerPill();
  }

  /* 只有这一个入口改 S.target，避免两处状态各说各话 */
  function setTarget(t, notify) {
    if (t !== 'user' && t !== 'char' && t !== 'self') return;
    if (S.on) return;            // 运行中不许换，兜底
    if (S.target === t) return;
    S.target = t;
    S.pending = false;
    S.lastActionNote = '';
    S.beg = 0;   // 换了谁拿着遥控器，请求次数重新算
    bindSettings();
    persist();
    S.lastEvent = (t === 'user')
      ? '装置改为作用在玩家身上，遥控器交到 ' + charName() + ' 手里'
      : (t === 'self'
        ? '装置改为戴在玩家自己身上，遥控器也在玩家自己手里'
        : '装置改为作用在 ' + charName() + ' 身上，遥控器在玩家手里');
    syncWorldbook(true, 'updateOnly');   // 仅在当前卡已装配时按新模式整本重写
    paintMountStatus();
    syncVars(true);
    if (!$('#v-config').hidden) { lastStatePaint = Date.now(); $('#state-box').value = stateText(true); }
    /* 「台词分类」下拉要跟着档位走。
       起因：这个下拉在初始化时设过 voiceKind() 就再没同步过 —— 档位切到「TA 拿着遥控器」
       之后它还停在「呻吟」，于是试听走的是呻吟台词 + 主音色，
       让「TA 拿着遥控器时用另一个音色」看起来完全没生效。
       注意别打断初始化：initLibPicker 比这个函数晚跑，那时元素还不存在，直接跳过即可。 */
    syncLibKind();
    HAP.tap(t === 'user' ? 30 : 22);
    if (notify) {
      toast(t === 'user'
        ? '已切换：遥控器交给' + charName() + '，档位由 TA 决定'
        : (t === 'self'
          ? '已切换：自己玩，遥控器和装置都在你这'
          : '已切换：遥控器回到你手里'), 2600);
    }
  }
  /* =========================================================
   * 语音设置页（VOC）
   *
   * 两种传输方式，令牌归属不同：
   *   直连中转（默认）  → URL + 令牌都填在面板里，令牌随聊天变量存档
   *   经作者中转        → 面板必须填官方 Key，中转只转发、不留存
   * 默认直连是因为多数中转自己开了跨域、开箱即用；代价是令牌会进聊天文件，
   * 所以界面上明确标了这一点，不想要的人可以切到转发。
   * ======================================================= */
  function paintVoice() {
    var btn = $('#s-voice');
    if (btn) btn.textContent = VOICE_LABEL[S.voice] || '关';

    // 配置齐了没有 —— 一个地方算清楚，三处文案都用它，免得各说各话。
    // 令牌按通道算：直连与经作者中转都要 Key（作者中转只用你自己那把官方 Key）。
    var needTts = (S.voice === 'tts' || S.voice === 'both');
    var isAF = usingAF();
    var missing = [];
    if (needTts) {
      if (!S.ttsTarget) missing.push('合成地址');
      if (isAF && !afURL(S.ttsTarget)) missing.push('（这个官方地址本脚本中转不认）');
      if (S.ttsAuth !== 'none' && !S.ttsKey) missing.push(isAF ? '官方 API Key' : '令牌');
    }
    var ready = missing.length === 0;
    var missText = missing.join('、');
    // 通道名：文案里要说清"还差的那几项是为哪条路要的"
    var chanName = isAF ? '经作者中转' : '浏览器直打';

    var tag = $('#voice-tag');
    if (tag) {
      tag.textContent = (S.voice === 'off') ? ''
        : (S.voice === 'buzz' ? '未测试' : (ready ? 'TTS' : '待配置'));
    }
    var vsTag = $('#vs-tag');
    if (vsTag) {
      vsTag.textContent = (S.voice === 'off') ? '未开'
        : (S.voice === 'buzz' ? '未测试' : (ready ? '已配置' : '待配置'));
    }
    /* 语音页的状态摘要与"下一步做什么"，写在该页第一块面板的提示行里。
       检查结果与试听反馈各有各的位置（#vs-ping-hint / #vs-try-hint），不再互相覆盖。 */
    var vsHint = $('#vs-hint');
    if (vsHint) {
      vsHint.innerHTML = '当前：<b style="color:var(--cyan)">' + (VOICE_LABEL[S.voice] || '关') + '</b>　'
        + (VOICE_NOTE[S.voice] || '')
        + (needTts && !ready
          ? '<br><b style="color:var(--amber)">还差：' + esc4(missText) + '（'
            + chanName + '）—— 都在下面的「连接」里填。</b>'
          : '')
        + (needTts && ready
          ? '<br><b style="color:var(--amber)">' + chanName
            + '：令牌随聊天变量存档，注意环境。</b>'
          : '');
    }
    var note = $('#s-voiceai-note');
    if (note) {
      var _vs = voiceSrcOf();
      note.innerHTML = (_vs === 'body')
        ? '<b>当前：正文对白。</b>只念正文里引号包住的台词，「读到的」和「听到的」是同一句；'
          + '正文这一轮没写对白就不出声，不会替你补一句。'
        : (_vs === 'ai'
          ? '<b>当前：AI 生成。</b>只念读数里那一行「语音」——AI 随正文一起写，不多花一次额度；'
            + '它没写就这一轮不出声。'
          : '<b>当前：台词库。</b>只念本地台词库，按阶段与作用对象取，每句自动配情绪标记；'
            + '零费用、零延迟，但和正文对不上。');
    }
    // 设置页那条只是"怎么开"的入口提示，每次刷新都按当前状态重写
    var h = $('#voice-hint');
    if (h) {
      h.textContent = (S.voice === 'off')
        ? '语音目前是关的。开关、音色、合成地址都在「语音设置」页里。'
        : (needTts && !ready
          ? '当前是「' + VOICE_LABEL[S.voice] + '」，还差：' + missText + ' —— 去「语音设置」页补上。'
          : '当前是「' + VOICE_LABEL[S.voice] + '」。要调参数或试听，去「语音设置」页。');
    }
  }

  var AUTH_LABEL = { bearer: 'Bearer', raw: '裸 Authorization', 'x-api-key': 'x-api-key', none: '不带' };
  var AUTH_ORDER = ['bearer', 'raw', 'x-api-key', 'none'];

  /* 音色槽位（1 = 你拿着遥控器，2 = TA 拿着遥控器）。
     这里不预置任何具体音色 ID —— 音色是各平台自己的，写死一个等于给别的平台埋一个必然失败的默认值。 */
  function fillVoiceSelect(n) {
    var inp = $('#s-voice-' + n + '-input');
    if (!inp) return;
    var val = (n === 1 ? S.ttsVoice : S.ttsVoiceTease) || '';
    if (inp.value !== val) inp.value = val;
  }

  /* 输入框打字时别每个字都存一遍（每次都写聊天文件 + 全局设置 + localStorage）：停手 600ms 再存；
     change / blur 立即存 */
  var persistTimer = 0;
  function persistSoon(ev) {
    clearTimeout(persistTimer);
    if (ev && ev.type === 'input') { persistTimer = setTimeout(persist, 600); return; }
    persist();
  }
  function bindVoiceSlot(n, key) {
    var inp = $('#s-voice-' + n + '-input');
    if (!inp) return;
    var apply = function (ev) {
      S[key] = String(inp.value || '').trim();
      persistSoon(ev);
      paintVoice();
    };
    inp.addEventListener('input', apply);
    inp.addEventListener('change', apply);
    inp.addEventListener('blur', apply);
  }

  /* =========================================================
   * 合成平台：决定请求长什么样
   *
   * 只列"直接返回音频二进制"的平台 —— 这一类可以走同一条链路，换个请求体与字段名即可。
   * MiniMax / Gemini 返回的是 JSON 包 base64 音频（MiniMax 在 data.audio，还带 hex 的 status），
   * 需要额外的解码层，没有实测环境就不列进来装作支持。
   * ======================================================= */
  var PLATFORMS = {
    fish: {
      name: 'Fish Audio',
      lib: 'https://fish.audio/app/',
      libHint: '进页面后打开音色库（Voice），点进某个音色复制它的 ID',
      voiceField: 'reference_id',
      voiceHint: '在 Fish 音色库页面复制 model id（32 位十六进制）',
      /* 型号清单按官方文档列（models-overview）：
         s1 用 (括号) 情绪、S2 系列用 [方括号]；s1 将于 2026-12-31 退役。
         官方没有"列出 TTS 型号"的接口（GET /model 列的是你的音色，不是引擎型号），
         所以这里是静态清单，不是拉取来的。
         顺序有讲究：第一条是「推荐」按钮填的那个，所以放免费的
         s2.1-pro-free —— 付费档要求账号里有 API credit（和平台 credit 是两套），
         新用户拿付费档开箱就吃 402。 */
      modelList: [
        { id: 's2.1-pro-free', label: 'S2.1-Pro Free · $0 档，同一个模型（公平使用限额）' },
        { id: 's2.1-pro', label: 'S2.1-Pro · 质量档，按次计费，账号里要有 API credit' },
        { id: 's2-pro', label: 'S2-Pro · 上一代' },
        { id: 's1', label: 'S1 · 已弃用，2026-12-31 退役' }
      ],
      modelHint: '官方型号只有这四个（<code>s1</code> 与 S2 系列的情绪写法不同：'
        + 'S2 用 <code>[方括号]</code>，S1 用 <code>(括号)</code>）。<br>'
        + '<b>付费档要有 API credit</b> —— 它和网页版的平台 credit 是分开的两套，'
        + '余额不足时官方直接回 402。'
        + '想先跑通路就选 <code>s2.1-pro-free</code>（同一个模型的免费档）。'
        + '官网没有"列型号"的接口，这份清单照官方文档写死，可以自己改。',
      note: '主推：情绪标记（<code>[panting]</code> <code>[气声]</code>）完整支持，'
        + '音色库与本站同一套协议。<br>音色 ID 在音色库页面点进某个音色后复制。',
      req: function (c, text, vv) {
        var b = {
          text: text, format: c.format, sample_rate: 44100, normalize: true,
          latency: c.latency, temperature: 0.7, top_p: 0.7,
          chunk_length: 300, min_chunk_length: 50,
          prosody: { speed: c.speed, volume: 0, normalize_loudness: true }
        };
        if (vv) b[c.voiceField] = vv;
        if (c.format === 'mp3') b.mp3_bitrate = 128;
        return b;
      }
    },
    openai: {
      name: 'OpenAI 兼容',
      lib: 'https://platform.openai.com/docs/guides/text-to-speech',
      libHint: '音色是固定名字，文档里列了全部；中转可能另有自己的名字',
      voiceField: 'voice',
      voiceHint: '填官方音色名（alloy / ash / coral / nova / onyx / sage / shimmer …），或中转提供的名字',
      note: '走 <code>/v1/audio/speech</code>。音色是固定名字，不是十六进制 ID。'
        + '<br><b>注意：这套协议不认识情绪标记</b> —— 念出来会有点平，适合先试通路。',
      /* OpenAI 协议这边的型号由各家实现自定（官方 tts-1 / tts-1-hd / gpt-4o-mini-tts，
         中转另有自己的名字），所以只给提示不给清单。 */
      modelList: [],
      modelHint: '这套协议没有统一型号：官方是 <code>tts-1</code> / <code>tts-1-hd</code> / '
        + '<code>gpt-4o-mini-tts</code>，中转多半另有名字，按那边的说明填。',
      req: function (c, text, vv) {
        var b = { model: c.model || 'tts-1', input: text, response_format: 'mp3', speed: c.speed };
        if (vv) b.voice = vv;
        // instructions 是较新模型才有的字段，默认不发；打开开关才带
        if (c.langBoost) b.instructions = '用气声、喘息与不稳定的语气念，像是在极力忍耐；不要平铺直叙。';
        return b;
      }
    },
    /* MiniMax（T2A v2）。和上面两家最大的不同有两点：
       ① 它返回的是 **JSON**，音频藏在 `data.audio` 里、还是 **hex 编码**的字符串，
          不是音频二进制 —— 所以要靠 resp:'minimax' 走另一条解析路径；
       ② 情绪/喘息的写法是**全角括号**（气声）（pant），不是 [方括号]。
          官方还只在 speech-2.8 系列上支持这类插词，其余模型会把它当正文念出来，
          所以标记转不转要跟着模型名走。
       国际版端点 api.minimax.io、国内版 api.minimaxi.com —— OFFICIAL_URL 里默认给的是国际版，
       国内账号把「合成地址」改成 api.minimaxi.com 那一条即可。 */
    minimax: {
      name: 'MiniMax 语音',
      lib: 'https://platform.minimax.io/',
      libHint: '开放平台的音色列表（System Voice ID List）里复制 voice_id，'
        + '形如 Chinese (Mandarin)_Lyrical_Voice、English_Graceful_Lady',
      voiceField: 'voice_id',
      voiceHint: '填 voice_id（如 Chinese (Mandarin)_Lyrical_Voice / English_Graceful_Lady），'
        + '不是十六进制',
      /* 型号清单照官方 OpenAPI 的 model enum 抄（t2a_v2）：
         speech-2.8 / 2.6 / 02 / 01 各 hd 与 turbo 两档，共八条。
         官方没有"列出 TTS 型号"的接口，所以这份是静态清单。 */
      modelList: [
        { id: 'speech-2.8-turbo', label: 'Speech 2.8 Turbo · 默认，快，支持情绪插词' },
        { id: 'speech-2.8-hd', label: 'Speech 2.8 HD · 质量更好，支持情绪插词' },
        { id: 'speech-2.6-turbo', label: 'Speech 2.6 Turbo · 不支持插词，标记会被去掉' },
        { id: 'speech-2.6-hd', label: 'Speech 2.6 HD · 不支持插词' },
        { id: 'speech-02-turbo', label: 'Speech 02 Turbo · 不支持插词' },
        { id: 'speech-02-hd', label: 'Speech 02 HD · 不支持插词' },
        { id: 'speech-01-turbo', label: 'Speech 01 Turbo · 不支持插词' },
        { id: 'speech-01-hd', label: 'Speech 01 HD · 不支持插词' }
      ],
      modelHint: '官方型号是这八个（<code>speech-2.8-hd / 2.8-turbo</code> 及各自的老版本）。'
        + '<b>只有 2.8 系列认情绪插词</b>，选老版本时面板会自动把标记去掉。'
        + '官网没有"列型号"的接口，这份清单照官方文档写死，可以自己改。',
      note: '走 <code>POST /v1/t2a_v2</code>，鉴权只要 <code>Authorization: Bearer &lt;API key&gt;</code>'
        + '（不需要 GroupId）。<br>音色填 voice_id。'
        + '<b>情绪标记只在 speech-2.8-hd / speech-2.8-turbo 上生效</b>：'
        + '换成别的模型（speech-2.6 / speech-02 / speech-01）时面板会自动把标记去掉 ——'
        + '否则它们会被当正文念出来。',
      resp: 'minimax',
      req: function (c, text, vv) {
        var b = {
          model: c.model || 'speech-2.8-turbo',
          text: text,
          stream: false,
          language_boost: 'auto',     // 中英混排都能认
          output_format: 'hex',       // 官方默认就是 hex，写明免得以后默认值变了
          voice_setting: { speed: c.speed, vol: 1, pitch: 0 },
          audio_setting: { format: c.format || 'mp3', sample_rate: 32000, bitrate: 128000, channel: 1 }
        };
        if (vv) b.voice_setting.voice_id = vv;
        return b;
      }
    },
    custom: {
      name: '其他 / 自定义协议',
      lib: 'https://fish.audio/app/',
      libHint: '没有固定入口，按你平台的文档找',
      voiceField: 'reference_id',
      voiceHint: '音色 ID',
      note: '自己填字段名与额外请求头去凑。'
        + '<b>只适用于返回音频二进制的接口</b>；返回 JSON 包 base64 的协议当前接不了。',
      modelList: [],
      modelHint: '自定义协议没有固定型号清单，按你那边中转给的型号名填。',
      req: function (c, text, vv) {
        var b = {
          text: text, format: c.format, sample_rate: 44100, normalize: true,
          latency: c.latency, temperature: 0.7, top_p: 0.7,
          chunk_length: 300, min_chunk_length: 50,
          prosody: { speed: c.speed, volume: 0, normalize_loudness: true }
        };
        if (vv) b[c.voiceField] = vv;
        if (c.format === 'mp3') b.mp3_bitrate = 128;
        return b;
      }
    }
  };

  /* 官方地址的下拉候选：只列真正有官方端点的平台。
     OpenAI 兼容与「其他/自定义」没有固定官方地址（要用户自己填），
     把它们塞进下拉只会让人以为「照官方地址打就一定通」—— 其实那两家都是中转协议。 */
  var ADDR_LABEL = { fish: 'Fish Audio', minimax: 'MiniMax' };
  var ADDR_ALT = [
    { url: 'https://api.minimax.io/v1/t2a_v2', label: 'MiniMax 语音 · 国际站' },
    { url: 'https://api.minimaxi.com/v1/t2a_v2', label: 'MiniMax 语音 · 国内站' }
  ];
  function fillTargetOptions() {
    var dl = $('#s-target-list');
    if (!dl || !OFFICIAL_URL) return;   // 这段可能早于 OFFICIAL_URL 的赋值被调到
    dl.innerHTML = '';
    var seen = {};
    function put(url, label) {
      if (!url || seen[url]) return;
      seen[url] = 1;
      var o = document.createElement('option');
      o.value = url; o.label = label;
      dl.appendChild(o);
    }
    put(OFFICIAL_URL[S.ttsPlatform], (ADDR_LABEL[S.ttsPlatform] || S.ttsPlatform) + ' 官方端点');
    ADDR_ALT.forEach(function (a) { put(a.url, a.label); });
  }
  // 手打了某个已知官方地址 → 平台自动跟过去，免得"地址是 A 家、协议按 B 家发"
  function adoptPlatformFromTarget() {
    var t = String(S.ttsTarget || '').replace(/\/+$/, '');
    var keys = Object.keys(OFFICIAL_URL);
    for (var i = 0; i < keys.length; i++) {
      if (OFFICIAL_URL[keys[i]].replace(/\/+$/, '') !== t) continue;
      // minimax 两家地址都算 MiniMax；多家共用一条地址时按平台自身顺序取第一个
      if (S.ttsPlatform === keys[i]) return;
      S.ttsPlatform = keys[i];
      var sel = $('#s-platform'); if (sel) sel.value = keys[i];
      paintPlatform(); paintTransport();
      return;
    }
  }

  /* 模型候选：按当前平台填进 datalist，并更新说明。
     说清楚一件事 —— 官方没有"列出 TTS 型号"的接口（Fish 的 GET /model 列的是
     你的音色、MiniMax 的 get_voice 列的是音色），所以这份清单是照官方文档写死的，
     可编辑；真要拿到适配你账号的型号，只有试听一次才算数。 */
  function fillModelOptions() {
    var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
    var hint = $('#s-model-hint');
    if (hint) hint.innerHTML = p.modelHint || '按中转支持的模型名填。';
    var dl = $('#s-model-list');
    if (dl) {
      dl.innerHTML = '';
      (p.modelList || []).forEach(function (m) {
        var o = document.createElement('option');
        o.value = m.id; o.label = m.label;
        dl.appendChild(o);
      });
    }
    // 「推荐」那颗按钮：这个平台没有清单时就收起来，别摆一个点了没用的东西
    var btn = $('#c-model-refresh');
    if (btn) btn.style.display = (p.modelList && p.modelList.length) ? '' : 'none';
  }
  /* 换平台时，把"上一家的型号"换成新平台的推荐型号。
     判据是显式的：当前型号为空、或者属于**别的**平台的清单 —— 那样留着它一定发不出去
     （比如 Fish 的 s2.1-pro-free 发给 MiniMax）。用户自己输的第三方型号名不动。 */
  function adoptModelForPlatform() {
    var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
    var list = p.modelList || [];
    if (!list.length) return;
    var cur = String(S.ttsModel || '').trim();
    var foreign = false;
    Object.keys(PLATFORMS).forEach(function (k) {
      if (k === S.ttsPlatform) return;
      (PLATFORMS[k].modelList || []).forEach(function (m) { if (m.id === cur) foreign = true; });
    });
    if (!cur || foreign) {
      S.ttsModel = list[0].id;
      var el = $('#s-tts-model'); if (el) el.value = S.ttsModel;
    }
  }

  function paintPlatform() {
    var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
    var sel = $('#s-platform');
    if (sel && sel.value !== S.ttsPlatform) sel.value = S.ttsPlatform;
    var note = $('#s-plat-note');
    if (note) note.innerHTML = '<b>' + esc4(p.name) + '</b>　' + p.note;
    var n1 = $('#s-voice1-note');
    if (n1) n1.textContent = '被作用的是 TA，出的是呻吟。' + p.voiceHint;
    var i1 = $('#s-voice-1-input');
    if (i1) i1.placeholder = p.voiceHint;
    var i2 = $('#s-voice-2-input');
    if (i2) i2.placeholder = p.voiceHint;
    var lb = $('#s-tts-langboost');
    if (lb) lb.classList.toggle('on', !!S.ttsLangBoost);
    // 高级区按平台显隐：Fish 那套字段对 OpenAI 不适用，混在一起会让人以为要全填
    var forOpenai = (S.ttsPlatform === 'openai');
    var gFish = $('#s-adv-fish'), gOai = $('#s-adv-openai');
    if (gFish) gFish.style.display = forOpenai ? 'none' : 'block';
    if (gOai) gOai.style.display = forOpenai ? 'block' : 'none';
    // 地址下拉候选随平台走（选 Fish 时把 Fish 端点排在第一个）
    fillTargetOptions();
    // 模型候选与说明也随平台走
    fillModelOptions();
  }

  /* 音色库链接：不同平台入口不一样，给个按钮直接过去找，省得"我去哪拿 ID"。
     三级退路 —— window.open 在沙箱 iframe 里会被静默拦下（返回 null 而不是抛错），
     所以光靠 try/catch 抓不到；退回真实 <a> 点击，再不行就把地址复制到剪贴板。 */
  function openLib(which) {
    var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
    var url = p.lib || '';
    if (!url) { toast('这个平台没有固定的音色库页面'); return; }
    var slot = (which === 2) ? 'TA 拿着遥控器时' : '你拿着遥控器时';
    VOC.addLog('打开音色库（' + p.name + '）→ ' + url, 'hi');
    toast('去音色库找 ID，找到填到「' + slot + '的音色」里', 3600);
    /* ① 常规跳转。被拦时返回 null（不抛错），所以必须查返回值 */
    try { if (window.open(url, '_blank', 'noopener')) return; } catch (e) { /* 落到下一级 */ }
    /* ② 造一个真实的 <a> 点它：这条路绕开 window.open 的弹窗判定 */
    try {
      var hd = hostDoc();
      var a = hd.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      (hd.body || document.body).appendChild(a);
      a.click();
      setTimeout(function () { try { a.remove(); } catch (e) { /* noop */ } }, 1200);
      return;
    } catch (e2) { /* 落到下一级 */ }
    /* ③ 复制地址并指路：至少让用户能自己粘到浏览器里 */
    copyTextAsync(url, function () {
      toast('跳转被拦下了。地址已复制：' + url, 5600);
    }, function (txt) {
      if (revealForManualCopy(txt)) toast('跳转被拦下了，剪贴板也不可用 —— 地址已选中，复制它：' + txt, 7000);
      else toast('跳转被拦下了，请手动打开：' + txt, 7000);
    });
  }

  (function bindPlatform() {
    var sel = $('#s-platform');
    if (sel) {
      sel.addEventListener('change', function () {
        /* 用 sel.value 而不是 this.value：这条路上不该依赖 this 的绑定，
           合成事件（程序触发 change）时 this 未必是这个 select。 */
        var before = isOfficialAddr(S.ttsTarget);   // 判断要在改平台之前做：isOfficial() 认的是"当前平台"
        S.ttsPlatform = sel.value;
        // 上一家的型号发给新平台一定失败，这里换成新平台的推荐型号
        adoptModelForPlatform();
        var next = officialKeyOf(S.ttsTarget);
        /* 只有官网 api 那一档、且确实是官方端点时才替用户换地址：
           中转 api 那一档地址是你自己的中转站，替它改掉等于把配置清了。 */
        if (before) {
          var off = OFFICIAL_URL[sel.value];
          // OpenAI 兼容 / 自定义没有固定官方地址，保持用户原样
          if (off) {
            S.ttsTarget = off;
            var tg = $('#s-tts-target'); if (tg) tg.value = off;
            next = officialKeyOf(off);
          }
        }
        /* 通道跟着地址走：走作者中转要求地址必须是它认的两个官方端点之一，
           换到它不认的地址（MiniMax 国内站之类）时必须退回直连 ——
           否则用户会看到"作者的中转服务器"亮着，实际发不出去。 */
        if (usingAF() && !afReady()) S.ttsTransport = 'direct';
        paintPlatform();
        paintTransport();
        persist();
        var p = PLATFORMS[S.ttsPlatform];
        var sameFamily = next && before && next !== before;
        toast('合成平台：' + p.name
          + (sameFamily ? '（地址已换成它的官方端点）' : ''), 2600);
      });
    }
    // 地址是选出来的、也是手打的：认得出是哪家官方地址时，平台跟着走
    onEl('#c-open-lib', 'click', function () { openLib(1); });
    // 「推荐」：一键填当前平台的首选型号（清单里第一条就是官方推荐的那个）
    onEl('#c-model-refresh', 'click', function () {
      var p = PLATFORMS[S.ttsPlatform] || PLATFORMS.fish;
      var list = p.modelList || [];
      if (!list.length) { toast('这个平台没有固定的型号清单，按中转给的说明填'); return; }
      S.ttsModel = list[0].id;
      var el = $('#s-tts-model'); if (el) el.value = S.ttsModel;
      persist();
      toast('模型：' + list[0].id + '（' + list[0].label + '）', 3200);
    });
    onEl('#c-lib-1', 'click', function () { openLib(1); });
    onEl('#c-lib-2', 'click', function () { openLib(2); });
  })();

  /* =========================================================
   * 保存按钮
   *
   * 配置本来就是"改动即存"（input/change/blur 都挂了 persist），这个按钮是**显式再存一次**：
   * 手机上输入法还开着、最后一个字没落进输入框时，点一下会把界面上的当前值重读一遍，
   * 顺带给出"确实存了"的确认。它不会做任何自动保存做不到的事，只是一个确定动作。
   * ======================================================= */
  function saveAll(pick) {
    var n = 0;
    if (pick !== 'voice') {
      // 连接：地址 / 令牌
      var tg = $('#s-tts-target'); if (tg) { S.ttsTarget = String(tg.value || '').trim(); n++; }
      var ky = $('#s-tts-key'); if (ky) { S.ttsKey = String(ky.value || '').trim(); n++; }
    }
    if (pick !== 'conn') {
      // 音色与合成参数
      var v1 = $('#s-voice-1-input'); if (v1) { S.ttsVoice = String(v1.value || '').trim(); n++; }
      var v2 = $('#s-voice-2-input'); if (v2) { S.ttsVoiceTease = String(v2.value || '').trim(); n++; }
      var md = $('#s-tts-model'); if (md) { S.ttsModel = String(md.value || '').trim(); n++; }
      var sp = $('#s-tts-speed');
      if (sp) { S.ttsSpeed = clamp(parseFloat(sp.value) || 1, 0.5, 1.5); sp.value = S.ttsSpeed; n++; }
    }
    // 高级项（两个平台分组各有一个额外请求头框，值本来共用）
    var mh = $('#s-tts-modelhdr'); if (mh) S.ttsModelHdr = String(mh.value || '').trim() || 'model';
    var rf = $('#s-tts-reffield'); if (rf) S.ttsRefField = String(rf.value || '').trim() || 'reference_id';
    var exA = $('#s-tts-extra'), exB = $('#s-tts-extra-oai');
    var ex = (exA && exA.value) || (exB && exB.value) || '';
    S.ttsExtraHdrs = String(ex).trim();

    persist();
    paintTransport();
    paintPlatform();
    paintVoice();
    VOC.addLog('手动保存：已把界面上的值写回（' + n + ' 项）', 'ok');

    // 存完了顺带说清"现在缺什么"，比只弹一句"已保存"有用
    var miss = [];
    if (!S.ttsTarget) miss.push('合成地址');
    if (S.ttsAuth !== 'none' && !S.ttsKey) miss.push(usingAF() ? '官方 API Key' : '令牌');
    if (usingAF() && !afURL(S.ttsTarget)) miss.push('这个地址作者中转不认');
    var h = $('#vs-ping-hint');
    if (miss.length) {
      if (h) h.textContent = '已保存。还差：' + miss.join('、') + ' —— 补齐后才能出声。';
      toast('已保存 · 还差 ' + miss.join('、'), 3200);
    } else {
      if (h) h.textContent = '已保存。要点「连通性检查」确认通道，然后就能试听了。';
      toast('已保存 · 可以去点「连通性检查」', 2800);
    }
  }
  /* 保存按钮的接线。
     「保存音色与参数」只负责把界面上的值写回配置；要往音色簿里存一条，
     走音色簿那一行的「存为新的」—— 两件事分开，按钮上就不用再藏第二个作用。 */
  onEl('#c-save-conn', 'click', function () { saveAll('conn'); });
  onEl('#c-save-voice', 'click', function () { saveAll('voice'); });

  /* 第二个音色是可选功能：关掉时清空它，两个档位共用第一个音色 */
  function bindVoiceTwo() {
    var sw = $('#s-voice-two');
    var box = $('#s-voice-2-box');
    // 只看 ttsVoiceTease 的话，开了开关还没填 ID 时一刷新就变回关：开关状态单独记一份
    var on = !!S.ttsVoiceTease || !!S.voiceTwo;
    if (sw) sw.classList.toggle('on', on);
    if (box) box.style.display = on ? 'block' : 'none';
    if (sw) {
      sw.addEventListener('click', function () {
        var next = !sw.classList.contains('on');
        S.voiceTwo = next;
        sw.classList.toggle('on', next);
        if (box) box.style.display = next ? 'block' : 'none';
        if (!next) {
          S.ttsVoiceTease = '';
          var inp = $('#s-voice-2-input');
          if (inp) inp.value = '';
          fillVoiceSelect(2);
        }
        persist();
        toast(next ? 'TA 拿着遥控器时用单独的音色' : '两个档位共用同一个音色');
      });
    }
  }
  bindVoiceSlot(1, 'ttsVoice');
  bindVoiceSlot(2, 'ttsVoiceTease');
  bindVoiceTwo();

  /* =========================================================
   * 音色簿
   *
   * 「保存音色与参数」按下去时，除了把界面上的值写回配置，还会把**当前这套**
   * （音色 ID + 模型 + 格式 + 语速）另存成音色簿里的一条。之后这个下拉框才出现：
   * 挑一条就把那套参数整套还原，不用再一个个格子重填。
   *
   * 命名走 window.prompt —— 手机上是一个原生输入框，比再做一个重命名面板短得多。
   * 同名再存就是覆盖，这是"改完再存一次"的自然期望，所以不拦。
   * ======================================================= */
  function slotInput(n) { return $('#' + (n === 2 ? 's-voice-2-input' : 's-voice-1-input')); }
  function slotSelKey(n) { return n === 2 ? 'voiceSel2' : 'voiceSel1'; }

  function findBook(name) {
    for (var i = 0; i < S.voiceBook.length; i++) if (S.voiceBook[i].name === name) return i;
    return -1;
  }
  /* 把当前这套存成一条。n 决定"当前音色 ID"取哪个槽位 ——
     在第二格上按保存时，取的是 TA 那一格的值，不能一律拿 ttsVoice。 */
  function addBook(name, n) {
    name = String(name || '').trim().slice(0, 16);
    if (!name) { name = '音色 ' + (S.voiceBook.length + 1); }
    var rec = {
      name: name,
      id: ((n === 2 ? S.ttsVoiceTease : S.ttsVoice) || ''),
      model: S.ttsModel || '',
      format: S.ttsFormat || 'mp3',
      speed: S.ttsSpeed || 1
    };
    var at = findBook(name);
    if (at >= 0) { S.voiceBook[at] = rec; return { rec: rec, over: true }; }
    S.voiceBook.push(rec);
    return { rec: rec, over: false };
  }
  function renameBook(oldName, newName) {
    newName = String(newName || '').trim().slice(0, 16);
    var at = findBook(oldName);
    if (at < 0) return { ok: false, why: '这一条已经不在了' };
    if (!newName) return { ok: false, why: '名字不能是空的' };
    if (newName === oldName) return { ok: true, same: true };
    if (findBook(newName) >= 0) return { ok: false, why: '已经有同名的了' };
    S.voiceBook[at].name = newName;
    for (var s = 1; s <= 2; s++) {
      var k = slotSelKey(s);
      if (S[k] === oldName) S[k] = newName;
    }
    return { ok: true, renamed: newName };
  }
  function delBook(name) {
    var at = findBook(name);
    if (at < 0) return;
    S.voiceBook.splice(at, 1);
    for (var s = 1; s <= 2; s++) { var k = slotSelKey(s); if (S[k] === name) S[k] = ''; }
  }

  /* 把某一条的整套参数还原到界面上。
     不动合成平台与高级请求头 —— 那些是"这条中转怎么打"的设置，
     换个音色不该顺手把它们也换了。 */
  function applyBook(n, name) {
    var at = findBook(name);
    if (at < 0) return false;
    var b = S.voiceBook[at];
    var inp = slotInput(n);
    if (inp) inp.value = b.id;
    if (n === 2) S.ttsVoiceTease = b.id; else S.ttsVoice = b.id;
    if (b.model) S.ttsModel = b.model;
    if (b.format) S.ttsFormat = b.format;
    if (typeof b.speed === 'number') S.ttsSpeed = clamp(b.speed, 0.5, 1.5);
    S[slotSelKey(n)] = b.name;
    paintVoice();
    paintBook();
    persist();
    VOC.addLog('音色簿：套用「' + b.name + '」' + (b.id ? '（' + b.id.slice(0, 12) + '…）' : '（没有 ID）'), 'hi');
    toast('已套用音色「' + b.name + '」', 2200);
    return true;
  }

  /* 画音色簿。常驻显示，不再按"存过没存过"整块隐藏 ——
     空的时候下拉框给一句占位说明，「改名」「删除」置灰，只剩「存为新的」可点。 */
  var BOOK_PAINTING = false;
  function paintBook() {
    BOOK_PAINTING = true;
    for (var n = 1; n <= 2; n++) {
      var sel = $('#vb-' + n + '-sel');
      if (!sel) continue;
      var cur = S[slotSelKey(n)];
      var hasCur = !!(cur && findBook(cur) >= 0);
      var h;
      if (!S.voiceBook.length) {
        h = '<option value="">（音色簿是空的 —— 点「存为新的」把当前这套存进来）</option>';
      } else {
        h = '<option value="">（选一个存过的音色）</option>';
        for (var i = 0; i < S.voiceBook.length; i++) {
          var b = S.voiceBook[i];
          h += '<option value="' + esc4(b.name) + '"' + (b.name === cur ? ' selected' : '') + '>'
            + esc4(b.name) + (b.id ? '' : '（没有 ID）') + '</option>';
        }
      }
      sel.innerHTML = h;
      sel.value = hasCur ? cur : '';
      /* 「改名」「删除」要有目标才能点：没选中任何一条就置灰。
         以前它们点了只弹一句"先在下拉框里选一个音色"，不如直接不让点。 */
      var ren = $('#vb-' + n + '-ren'), del = $('#vb-' + n + '-del');
      if (ren) ren.disabled = !hasCur;
      if (del) del.disabled = !hasCur;
    }
    BOOK_PAINTING = false;
  }

  (function bindBook() {
    for (var n = 1; n <= 2; n++) {
      (function (n) {
        onEl('#vb-' + n + '-sel', 'change', function () {
          if (BOOK_PAINTING) return;
          if (!this.value) { S[slotSelKey(n)] = ''; persist(); paintBook(); return; }
          applyBook(n, this.value);
        });
        /* 面板内联命名 / 二次确认删除：彻底摆脱手机 WebView 下 window.prompt / confirm 可能被拦截的问题 */
        var vbEdit = $('#vb-' + n + '-edit');
        var vbName = $('#vb-' + n + '-name');
        var vbDelBtn = $('#vb-' + n + '-del');
        var vbMode = '';
        var vbDelTimer = null;
        function disarmVbDel() {
          if (vbDelTimer) { clearTimeout(vbDelTimer); vbDelTimer = null; }
          if (vbDelBtn) { vbDelBtn.classList.remove('armed'); vbDelBtn.textContent = '删除'; }
        }
        function closeVbEdit() {
          vbMode = '';
          if (vbEdit) vbEdit.hidden = true;
        }
        function openVbEdit(mode, initVal, ph) {
          disarmVbDel();
          vbMode = mode;
          if (!vbEdit || !vbName) return;
          vbName.value = initVal || '';
          vbName.placeholder = ph || '起个名字（最多 16 字）';
          vbEdit.hidden = false;
          setTimeout(function () { try { vbName.focus(); vbName.select(); } catch (e) {} }, 20);
        }
        function commitVbEdit() {
          if (!vbMode || !vbName) return;
          var name = vbName.value;
          if (vbMode === 'new') {
            var r = addBook(name, n);
            S[slotSelKey(n)] = r.rec.name;
            closeVbEdit();
            paintBook();
            persist();
            toast(r.over ? '已覆盖「' + r.rec.name + '」' : '已存进音色簿：「' + r.rec.name + '」', 2600);
            VOC.addLog('音色簿：' + (r.over ? '覆盖' : '新增') + '「' + r.rec.name + '」', 'ok');
          } else if (vbMode === 'ren') {
            var cur = S[slotSelKey(n)];
            if (!cur) { closeVbEdit(); return; }
            var rr = renameBook(cur, name);
            if (!rr.ok) { toast('改名失败：' + rr.why, 2800); return; }
            closeVbEdit();
            if (rr.same) return;
            paintBook();
            paintVoice();      // 音色槽位上的名字也刷新，别让两处对不上
            persist();
            toast('已改名为「' + rr.renamed + '」');
          }
        }
        onEl('#vb-' + n + '-new', 'click', function () {
          var curId = (n === 2 ? S.ttsVoiceTease : S.ttsVoice);
          if (!curId) { toast('先在上面填一个音色 ID，再存进音色簿', 2800); return; }
          var guess = '';
          for (var i = 0; i < S.voiceBook.length; i++) {
            var b = S.voiceBook[i];
            if (b.id && b.id === curId && b.model === S.ttsModel) guess = b.name;
          }
          openVbEdit('new', guess, '起个名字（重名会覆盖）');
        });
        onEl('#vb-' + n + '-ren', 'click', function () {
          var cur = S[slotSelKey(n)];
          if (!cur) { toast('先在下拉框里选一个音色'); return; }
          openVbEdit('ren', cur, '新名字（最多 16 字）');
        });
        onEl('#vb-' + n + '-ok', 'click', commitVbEdit);
        onEl('#vb-' + n + '-no', 'click', closeVbEdit);
        if (vbName) {
          vbName.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); commitVbEdit(); }
            else if (e.key === 'Escape') { e.preventDefault(); closeVbEdit(); }
          });
        }
        onEl('#vb-' + n + '-del', 'click', function () {
          closeVbEdit();
          var cur = S[slotSelKey(n)];
          if (!cur) { toast('先在下拉框里选一个音色'); return; }
          if (!vbDelBtn || !vbDelBtn.classList.contains('armed')) {
            if (vbDelBtn) { vbDelBtn.classList.add('armed'); vbDelBtn.textContent = '再点确认'; }
            toast('再点一次删除「' + cur + '」（不影响音色 ID）', 2600);
            vbDelTimer = setTimeout(disarmVbDel, 4000);
            return;
          }
          disarmVbDel();
          delBook(cur);
          paintBook();
          persist();
          toast('已删除「' + cur + '」');
        });
      })(n);
    }
  })();

  /* 传输方式的显示与说明。以前这一段的函数头被误写成了 bindVoice，
     导致 paintTransport 根本不存在 —— 启动流程第一次调用它就抛
     "paintTransport is not defined"，整个 boot 中断，window.__TOYLINK__ 永远
     挂不上去，面板看着在、实际全是死的。函数名务必和下面那个 bindVoice 区分开。 */
  /* 连接面板的显示与说明。
     两个按钮选择"连到哪儿"（官网 / 中转），一个开关选"走哪条路"（浏览器直打 / 本机转发）。
     以前只有一个在两种传输方式之间切的按钮，名字里没提官网还是中转，
     结果让人以为"直连中转"就是官网直连 —— 其实它一直是中转站。 */
  var OFFICIAL_URL = {
    fish: 'https://api.fish.audio/v1/tts',
    minimax: 'https://api.minimax.io/v1/t2a_v2'
  };
  // 认官网不能只认 fish 那一个域名；MiniMax 国际版/国内版是两个域名，都算官网
  var OFFICIAL_HOST = {
    fish: ['api.fish.audio'],
    minimax: ['api.minimax.io', 'api.minimaxi.com']
  };
  function isOfficial() {
    var off = OFFICIAL_URL[S.ttsPlatform];
    if (!off) return false;
    var t = String(S.ttsTarget || '');
    var hosts = OFFICIAL_HOST[S.ttsPlatform] || [];
    for (var i = 0; i < hosts.length; i++) if (t.indexOf(hosts[i]) >= 0) return true;
    return false;
  }
  /* 反过来问：这个地址是"哪一家"的官方端点？返回 null 表示它不是官方端点。
     需要它是因为 isOfficial() 是拿"当前平台"的 host 去比地址的 ——
     换了平台之后再问它，旧地址当然答"不是官方"，会把换平台时的判断带偏。 */
  function officialKeyOf(url) {
    var t = String(url || '');
    if (!t) return null;
    var keys = Object.keys(OFFICIAL_URL);
    for (var i = 0; i < keys.length; i++) {
      var hosts = OFFICIAL_HOST[keys[i]] || [];
      for (var j = 0; j < hosts.length; j++) if (t.indexOf(hosts[j]) >= 0) return keys[i];
    }
    return null;
  }
  // 这个地址是不是某家平台的官方端点（与"当前选的是哪家"无关）
  function isOfficialAddr(url) { return !!officialKeyOf(url); }

  /* =========================================================
   * 经作者的中转服务器转发
   *
   * 官方端点不给跨域头，浏览器直打一定被拦。以前靠本机跑一个 node 脚本
   * （工具-转发.js）绕开，但手机用户跑不了那个脚本 —— 现在改成作者自己的中转服务器：
   * 公网 HTTPS，浏览器直接打得到，打开跨域，鉴权用的还是你自己填的官方 Key。
   *
   * 它只认两个固定的官方端点（服务器按路径白名单转发，不是任意网址代理），
   * 所以能不能走这条路，看的是"当前官方地址是不是它认识的那两个"——
   * 不是看平台名。MiniMax 国内站 api.minimaxi.com 服务器连不上，这里也不给它映射。
   * ======================================================= */
  var AF = 'https://rp-tavern-fj.koreacentral.cloudapp.azure.com/tts';
  var AF_URL = {
    'https://api.fish.audio/v1/tts': AF + '/fish/v1/tts',
    'https://api.minimax.io/v1/t2a_v2': AF + '/mm/v1/t2a_v2'
  };
  /* 官方地址 → 中转地址。认不出就返回空串（调用方据此提示走别的通道）。
     比对整条地址而不只是域名 —— 免得用户把地址改成别的路径时被误判成"还能中转"。 */
  function afURL(official) {
    var t = String(official || '').replace(/\/+$/, '');
    return (AF_URL && AF_URL[t]) || '';
  }
  // 现在这一格填的官方地址，是不是作者中转认识的那两个之一
  function afReady() { return !!afURL(S.ttsTarget); }
  /* 「经本机转发」（本机跑 node 工具-转发.js）已经拆掉：手机用户跑不了那个脚本，
     能跑的人也没因此省掉一步麻烦。现在只剩两条路：
       'direct' 浏览器直打（打用户填的地址，官方或第三方中转）
       'af'     经作者的中转服务器转发（由官方地址固定映射出来）
     老配置里是 'relay' 的，恢复时会被折算成 'direct' —— 宁可让用户重新点一次，
     也不能把他的 Key 与台词悄悄送到别人的服务器上。 */
  function usingAF() { return S.ttsTransport === 'af'; }
  // 是不是"经转发"（作者中转）。保留这个包装是为了让调用处的语义读起来完整。
  function forwarding() { return usingAF(); }
  // 健康检查地址：中转根下的 /tts/health，不带 Key、不带文本，不产生合成费用
  function afHealth() { return AF + '/health'; }

  function paintTransport() {
    var direct = !forwarding();
    var official = isOfficial();
    // 两个按钮的选中态
    var bo = $('#s-tp-official'), br = $('#s-tp-relay');
    if (bo) bo.classList.toggle('on', official);
    if (br) br.classList.toggle('on', !official);

    // 字段标题与说明随"连到哪儿"变
    var tlb = $('#s-target-lb'), tnt = $('#s-target-note');
    var klb = $('#s-key-lb'), knt = $('#s-key-note'), ant = $('#s-auth-note');
    if (official) {
      if (tlb) tlb.textContent = '官方地址';
      if (tnt) tnt.innerHTML = '官方 TTS 端点。一般不用改 —— 换平台时这里会自动跟着换。';
      if (klb) klb.textContent = '官方 API Key';
      if (ant) ant.textContent = '官方走标准 Bearer，不用改。';
    } else {
      if (tlb) tlb.textContent = '中转地址';
      if (tnt) tnt.innerHTML = '你的中转站完整地址，例如 <code>https://你的中转域名/v1/tts</code>。';
      if (klb) klb.textContent = '中转令牌';
      if (ant) ant.textContent = '中转不走标准 Bearer 时改这里。';
    }

    /* 走法只剩两条：作者的中转服务器（默认）/ 浏览器直打（备选）。
       「经本机转发」（本机跑 node 工具-转发.js）已经拆掉 —— 手机用户跑不了那个脚本，
       能跑的人也没因此少一步麻烦，留着只会让人点进死路。 */
    /* 通道标签只在"官网那一档"才有意义：
       「作者的中转服务器」是官网模式专用的转发；切到「中转 api」之后它就不成立了。
       所以这里必须同时看 official —— 只看 S.ttsTransport 的话，
       用户从官网切到中转 api 后按钮仍写着「作者的中转服务器」（实际地址已是中转地址），
       得再点一次才消失。 */
    var af = usingAF() && official;                 // 真的在走作者中转
    var afUsable = afReady() || !official;          // 作者中转这条通道能不能用

    // 令牌说明：按实际通道给对应的话
    if (knt) {
      if (af) {
        knt.innerHTML = '走这一档时<b>必须填</b>：中转只转发，不带任何 Key，'
          + '官方那边认的就是你自己的这一把。存在本机（跟着用户存档），新建对话不用重填。';
      } else if (official) {
        knt.innerHTML = '<b style="color:var(--amber)">现在的走法是「浏览器直打」，这样打不通</b>：'
          + '官方端点不给跨域头，浏览器一定拦下（报 Failed to fetch）。<br>'
          + '点上面那颗切回「作者的中转服务器」—— 那才是默认能用的一条。';
      } else {
        knt.innerHTML = '第三方中转给你的 API Key。按密码处理：输入时遮住，右边可以临时看一眼；'
          + '存在本机（跟着用户存档），新建对话不用重填。';
      }
    }
    /* 两条通道摆在一起，但官网那一档下它们并不等价：
       「作者的中转服务器」是打得通的那条，「浏览器直打」必然被官方跨域拦下。
       所以按钮文案自己带状态，说明文只讲"你现在选的这条会怎样" —— 不平均用力。 */
    var fw = $('#s-tp-forward');
    if (fw) {
      fw.classList.toggle('on', !direct);
      fw.textContent = direct ? '浏览器直打' : '作者的中转服务器';
    }
    var fn = $('#s-forward-note');
    if (fn) {
      if (af) {
        fn.innerHTML = '请求经上面的<b>「作者的中转服务器」</b>转发到官方端点，两端都是 HTTPS，'
          + '用的是你自己填的官方 API Key。<br>'
          + '换回「浏览器直打」就要那个官方端点自己开跨域 —— 官方没有，所以这条路走不通。';
      } else if (official && afUsable) {
        fn.innerHTML = '<b style="color:var(--amber)">你选的是「浏览器直打」：官方端点不给跨域头，'
          + '一定会被浏览器拦下（报 <code>Failed to fetch</code>）—— 这是备选，不是能用的那条。</b><br>'
          + '点这颗切回「作者的中转服务器」就能跑通，手机上也能用。';
      } else if (official) {
        fn.innerHTML = '<b style="color:var(--amber)">这个官方地址作者中转不认</b> —— '
          + '它只固定转发 Fish 官方 <code>api.fish.audio/v1/tts</code> 与 MiniMax 国际站 '
          + '<code>api.minimax.io/v1/t2a_v2</code> 两条（不是任意网址代理）。<br>'
          + 'MiniMax 国内站（<code>api.minimaxi.com</code>）、别的第三方或自建中转都走不了这条路。'
          + '要么把「合成地址」改回官方端点，要么切到上面的「中转 api」填你自己的中转地址。';
      } else {
        fn.innerHTML = '直连你自己填的那个中转地址。'
          + '通不通取决于<b>它有没有开跨域（CORS）</b> —— 开了就直接用，没开就得让它带上响应头。';
      }
    }

    var note = $('#s-transport-note');
    if (note) {
      if (!official) {
        note.innerHTML = '<b>中转 api：</b>打你自己填的中转地址，用那个中转给你的令牌。<br>'
          + '这条路不需要官方开放跨域，你的中转自己开了就行。';
      } else if (af) {
        note.innerHTML = '<b>官网 api：</b>地址是官方端点，Key 用你自己的官方 API Key。<br>'
          + '请求现在经<b>「作者的中转服务器」</b>发出 —— 官方不给跨域头，浏览器直打会被拦。';
      } else {
        note.innerHTML = '<b>官网 api：</b>地址是官方端点，Key 用你自己的官方 API Key。<br>'
          + '官方不给跨域头，所以浏览器直打会被拦 —— 要真正跑通，把下面的走法切到'
          + '<b>「作者的中转服务器」</b>。';
      }
    }

    var ab = $('#s-tts-authstyle');
    if (ab) ab.textContent = AUTH_LABEL[S.ttsAuth] || 'Bearer';

    var h = $('#vs-ping-hint');
    if (h) {
      var base;
      if (af) {
        base = '<b>检查通道</b>只打一次 <code>/tts/health</code>（不带 Key、不带文本），'
          + '它只答"中转在不在线"，<b>答不了"能不能出声"</b>。';
      } else if (official) {
        base = '<b style="color:var(--amber)">令牌会随聊天变量存进这个聊天文件</b>，也会明文出现在页面上。'
          + '另外官方端点一定被浏览器跨域拦下 —— 切到「作者的中转服务器」就能跑通。';
      } else {
        base = '<b style="color:var(--amber)">令牌会随聊天变量存进这个聊天文件</b>，也会明文出现在页面上。'
          + '连通不通取决于<b>你的中转有没有开跨域</b>（被拦时错误里写 Failed to fetch）。';
      }
      h.innerHTML = base
        + '<br>要确认账号额度、模型、音色都可用，点上面的「<b>能不能真的出声</b>」—— '
        + '它会真合成一条极短音频（按官方计费，通常不到一分钱）；这一颗检查不产生合成费用。';
    }
  }

  function bindVoice() {
    var v = $('#s-voice'); if (v) v.textContent = VOICE_LABEL[S.voice] || '关';
    fillModelOptions();   // 先把候选与说明铺好，再写值，免得输入框的值被后设置的列表带偏
    var m = $('#s-tts-model'); if (m) m.value = S.ttsModel || '';
    fillVoiceSelect(1);
    fillVoiceSelect(2);
    var vt2 = $('#s-voice-two');
    var two = !!S.ttsVoiceTease || !!S.voiceTwo;   // 开了开关还没填 ID 的也算开
    if (vt2) vt2.classList.toggle('on', two);
    var v2b = $('#s-voice-2-box');
    if (v2b) v2b.style.display = two ? 'block' : 'none';
    var tg = $('#s-tts-target'); if (tg) tg.value = S.ttsTarget || '';
    var ky = $('#s-tts-key'); if (ky) ky.value = S.ttsKey || '';
    var mh = $('#s-tts-modelhdr'); if (mh) mh.value = S.ttsModelHdr || 'model';
    var rf = $('#s-tts-reffield'); if (rf) rf.value = S.ttsRefField || 'reference_id';
    var ex = $('#s-tts-extra'); if (ex) ex.value = S.ttsExtraHdrs || '';
    var la = $('#s-tts-latency'); if (la) la.textContent = S.ttsLatency || 'low';
    var nm = $('#s-tts-nomodel'); if (nm) nm.classList.toggle('on', !!S.ttsNoModelHdr);
    var fm = $('#s-tts-format'); if (fm) fm.textContent = S.ttsFormat;
    var vol = $('#s-voicevol'); if (vol) vol.value = S.voiceVol;
    var spd = $('#s-tts-speed'); if (spd) spd.value = S.ttsSpeed;
    var ai = $('#s-voiceai'); if (ai) ai.textContent = VOICE_SRC_LABEL[voiceSrcOf()];
    var swa = $('#s-voiceauto'); if (swa) swa.classList.toggle('on', S.voiceAuto);
    var sww = $('#s-voicewarm'); if (sww) sww.classList.toggle('on', S.voiceWarm);
    paintAutoWarn();
    paintTransport();
    paintPlatform();
    paintVoice();
    paintBook();      // 音色簿：有存过的才显示，记得跟着读档一起刷
  }

  /* 自动播放的警示：三处一起亮 —— 两个开关的脉冲、语音页的警示条、设置页入口的红字。
     它是唯一会"在没人点的情况下出声"的开关，所以开着就得看得见。 */
  function paintAutoWarn() {
    var on = !!S.voiceAuto;
    var w1 = $('#vs-auto-warn');
    if (w1) w1.hidden = !on;
    var w2 = $('#c-voice-auto-warn');
    if (w2) {
      w2.hidden = !on;
      if (on) {
        w2.innerHTML = '<b>自动播放开着</b> —— 新反应会直接出声。'
          + '在外面先关掉它（语音设置页 →「自动播放」）。';
      }
    }
    var sws = ROOT.querySelectorAll('#s-voiceauto');
    for (var i = 0; i < sws.length; i++) {
      sws[i].classList.toggle('danger', on);
      sws[i].classList.toggle('on', on);
    }
    // 设置页的快捷开关：文字与脉冲都跟着状态走，一眼看出现在是不是"会自己出声"
    var qb = $('#c-voiceauto-quick');
    if (qb) {
      qb.textContent = on ? '自动播放 · 开' : '自动播放 · 关';
      qb.classList.toggle('danger-chip', on);
    }
  }

  /* 设置页那个快捷开关：不必进语音页就能关掉它 —— 社死只需一秒的反应时间 */
  onEl('#c-voiceauto-quick', 'click', function () {
    S.voiceAuto = !S.voiceAuto;
    persist();
    paintAutoWarn();
    toast(S.voiceAuto
      ? '自动播放已开：新反应会直接出声，注意场合'
      : '自动播放已关：只有你点「语音播放」才会出声', 3000);
  });

  function onEl(sel, evt, fn) {
    var e = $(sel);
    if (e) e.addEventListener(evt, fn);
  }

  function warmVoice() {
    if (!VOC.voiceOn()) { toast('先打开 TTS 语音'); return; }
    var kind = voiceKind();
    var list = [];
    for (var s = 1; s <= 5; s++) list.push(fillName(libPick(kind, s)));
    var h = $('#vs-try-hint');
    if (h) h.textContent = '正在预热 ' + list.length + ' 条…';
    VOC.warm(list).then(function (n) {
      if (h) h.textContent = '预热完成：' + n + ' 条已缓存，之后播这些不再联网。';
      toast('音集预热完成：' + n + ' 条');
    });
  }

  // 语音开关：四档循环（关 → TTS 语音 → 两个都要 → 振动音，见 VOICE_IDS）
  onEl('#s-voice', 'click', function () {
    var i = VOICE_IDS.indexOf(S.voice);
    S.voice = VOICE_IDS[(i + 1) % VOICE_IDS.length];
    bindVoice();
    persist();
    syncWorldbook(true, 'updateOnly');
    if (S.voice === 'off') { VOC.stopAll(); toast('语音已关闭'); return; }
    VOC.resume();
    if (VOC.buzzMode() && S.on) VOC.tick(S.env);
    if (S.voice === 'buzz') {
      toast('振动音是未测试项：只在装置运行时出声，慎用', 3000);
    } else {
      toast('语音：' + VOICE_LABEL[S.voice]);
      if (!S.ttsTarget) toast('还要填「合成地址」才能真正念出来', 3000);
      else if (S.voiceWarm) warmVoice();
    }
  });

  onEl('#c-voice-warm', 'click', warmVoice);

  /* =========================================================
   * 试听选择器：从台词库里挑一句来试音色
   *
   * 三级联动：分类 → 档位 → 句子。改音色或语速之后用它对比最省事，
   * 不必等装置跑起来。里面显示的文本就是真正会送去合成的那一串（含情绪标记）。
   * ======================================================= */
  function libSelGet() {
    var k = $('#s-voice-kind');
    var s = $('#s-voice-stage');
    var l = $('#s-voice-line');
    return {
      kind: (k && k.value) || 'moan',
      stage: parseInt((s && s.value) || '3', 10) || 3,
      idx: parseInt((l && l.value) || '0', 10) || 0
    };
  }

  function paintLibStage() {
    var sel = $('#s-voice-stage');
    if (!sel) return;
    var cur = libSelGet();
    var kind = cur.kind;
    sel.innerHTML = '';
    if (kind === 'beg') {
      var o = document.createElement('option');
      o.value = '1';
      o.textContent = '不分档（求停时的一句话）';
      sel.appendChild(o);
      sel.disabled = true;
    } else {
      sel.disabled = false;
      for (var s = 1; s <= 5; s++) {
        var op = document.createElement('option');
        op.value = String(s);
        op.textContent = '第 ' + s + ' 档 · ' + STAGES[s - 1].name;
        sel.appendChild(op);
      }
      sel.value = String(clamp(cur.stage, 1, 5));
    }
    var note = $('#s-voice-stage-note');
    if (note) {
      note.textContent = (kind === 'beg')
        ? '这一支是玩家请求停下时 TA 的应答，与强度档位无关。'
        : '档位决定用哪一组句子（越往后越失控）。';
    }
  }

  function paintLibLines() {
    var sel = $('#s-voice-line');
    if (!sel) return;
    var cur = libSelGet();
    var n = (cur.kind === 'beg') ? VOICE_LIB.beg.length : libStagePool(cur.kind, cur.stage).length;
    if (!n) n = 1;
    sel.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = libLineAt(cur.kind, cur.stage, i);
      sel.appendChild(o);
    }
    sel.value = String(clamp(cur.idx, 0, n - 1));
    paintLibNote();
  }

  var VoiceKindCount = '';
  function paintLibNote() {
    var cur = libSelGet();
    var line = libLineAt(cur.kind, cur.stage, cur.idx);
    var tag = $('#vs-text-tag');
    if (tag) tag.textContent = VoiceKindCount;
    var note = $('#vs-preview-note');
    if (note) {
      note.innerHTML = '这一句：<b style="color:var(--cyan)">' + esc4(line) + '</b>'
        + '<br>台词库共 ' + VoiceKindCount + '（呻吟 17 · 调教 14 · 自己玩 10 · 求停 4）。'
        + '情绪标记是每条随机取的，换一句可能配到别的标记。';
    }
  }

  (function initLibPicker() {
    var k = $('#s-voice-kind');
    if (!k) return;
    var total = 0;
    ['moan', 'tease', 'self'].forEach(function (kk) {
      for (var s = 1; s <= 5; s++) total += libStagePool(kk, s).length;
    });
    total += VOICE_LIB.beg.length;
    VoiceKindCount = total + ' 句';
    k.innerHTML = '';
    var order = ['moan', 'tease', 'self', 'beg'];
    order.forEach(function (kk) {
      var o = document.createElement('option');
      o.value = kk;
      var cnt = (kk === 'beg') ? VOICE_LIB.beg.length
        : (function () { var n = 0; for (var s = 1; s <= 5; s++) n += libStagePool(kk, s).length; return n; })();
      o.textContent = (VOICE_KIND_LABEL[kk] || kk) + ' · ' + cnt + ' 句';
      k.appendChild(o);
    });
    k.value = voiceKind();          // 默认跟着当前档位走，跳过去就能试当下这一档
    // 切换档位时的同步走 syncLibKind()（见 setTarget），这里只管首次初始化
    if (libSelGet().kind !== k.value) k.value = 'moan';
    paintLibStage();
    paintLibLines();
  })();

  /* 把「台词分类」下拉对齐到当前档位。切换作用对象时调用（见 setTarget）。
     初始化时该元素还不存在，所以先判空。 */
  function syncLibKind() {
    var k = $('#s-voice-kind');
    if (!k) return;
    var want = voiceKind();
    if (k.value === want) return;
    k.value = want;
    paintLibStage();
    paintLibLines();
    paintLibNote();
  }

  onEl('#s-voice-kind', 'change', function () { paintLibStage(); paintLibLines(); });
  onEl('#s-voice-stage', 'change', function () { paintLibLines(); });
  onEl('#s-voice-line', 'change', function () { paintLibNote(); });

  function previewLibLine(advance) {
    var cur = libSelGet();
    if (advance) {
      var n = (cur.kind === 'beg') ? VOICE_LIB.beg.length : libStagePool(cur.kind, cur.stage).length;
      cur.idx = (cur.idx + 1) % Math.max(1, n);
      var sel = $('#s-voice-line');
      if (sel) sel.value = String(cur.idx);
      paintLibNote();
    }
    var line = libLineAt(cur.kind, cur.stage, cur.idx);
    VOC.resume();
    if (VOC.buzzMode() && S.on) VOC.tick(S.env);
    if (VOC.voiceOn()) {
      if (!S.ttsTarget) { toast('先填「合成地址」'); return; }
      if (S.ttsTransport === 'direct' && S.ttsAuth !== 'none' && !S.ttsKey) { toast('直连模式还要填令牌'); return; }
      var v = (cur.kind === 'tease' && S.ttsVoiceTease) ? S.ttsVoiceTease : S.ttsVoice;
      VOC.say(line, { vol: S.voiceVol / 100, voice: v });
      toast('试听：' + line.slice(0, 24));
    } else {
      toast('语音开关还没开（要在 TTS 语音或两个都要）');
    }
  }
  onEl('#c-preview-line', 'click', function () { previewLibLine(false); });
  onEl('#c-preview-next', 'click', function () { previewLibLine(true); });

  /* 连通性检查：空文本探一次。它不产生合成计费，却能把四种情况分开 ——
     跨域被拦 / 鉴权失败 / 路由不存在 / 只是参数不合法（那说明前两关都过了）。
     两种传输方式都走这一条，只是打出去的地址不同。 */
  function voicePing() {
    var h = $('#vs-ping-hint');
    function say(msg, cls) {
      if (h) h.textContent = msg;
      VOC.addLog('[检查] ' + msg, cls || (/连不上|拦下|失败|不对|404|401|403|超时|没填/.test(msg) ? 'err'
        : (/过了|通了|可以试听/.test(msg) ? 'ok' : 'hi')));
    }
    /* 经作者中转时，检查走的是一个专门的健康接口：GET /tts/health，
       不带 Key、不带文本、不碰上游 —— 服务器不为它垫付任何合成费用。
       它只说明中转活着，不能当成"你的 Key 与音色可用"。 */
    var direct = !forwarding();
    var af = usingAF() ? afURL(S.ttsTarget) : '';
    var chan = af ? '经作者中转' : '直连';
    VOC.addLog('=== 连通性检查开始（' + chan + '）===', 'hi');
    if (!S.ttsTarget) { say('还没填「合成地址」。'); toast('先填合成地址'); return Promise.resolve(false); }
    if (!direct && isOfficial() && !afReady()) {
      say('这个官方地址本脚本中转不认 —— 它只转 Fish 官方与 MiniMax 国际站两个端点。'
        + '请把地址改回官方端点，或切到「中转 api」填你自己的中转地址。');
      toast('作者中转不支持这个地址');
      return Promise.resolve(false);
    }

    var url = af ? afHealth() : S.ttsTarget;
    if (S.ttsAuth !== 'none' && !S.ttsKey) {
      say(af ? '经作者中转要用你自己的官方 API Key，先填「官方 API Key」。'
        : '要填令牌（或把鉴权改成「不带」）。');
      toast('缺令牌');
      return Promise.resolve(false);
    }

    say('正在检查（' + chan + '）…', 'hi');
    VOC.addLog(af ? ('打 ' + url + '（健康接口，不带 Key、不带文本）')
      : ('打 ' + url + '（空文本，不产生合成计费）'), 'hi');
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    var t0 = Date.now();
    var headers = { 'Content-Type': 'application/json' };
    // 跟真正合成时（cfgNow）同一条规则：OpenAI / MiniMax 一律不带模型头。头不一样，跨域预检的结果就对不上，检查会报反
    var noMH = (S.ttsPlatform === 'openai' || S.ttsPlatform === 'minimax') ? true : !!S.ttsNoModelHdr;
    if (!af) {
      if (S.ttsAuth === 'x-api-key' && S.ttsKey) headers['x-api-key'] = S.ttsKey;
      else if (S.ttsAuth === 'raw' && S.ttsKey) headers['Authorization'] = S.ttsKey;
      else if (S.ttsAuth !== 'none' && S.ttsKey) headers['Authorization'] = 'Bearer ' + S.ttsKey;
      if (S.ttsModel && !noMH) headers[S.ttsModelHdr || 'model'] = S.ttsModel;
      var exRaw = String(S.ttsExtraHdrs || '').trim();
      if (exRaw) { try { var ex = JSON.parse(exRaw) || {}; Object.keys(ex).forEach(function (k) { headers[k] = String(ex[k]); }); } catch (e) { /* 忽略 */ } }
    }

    var req = af
      ? fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined })
      : fetch(url, {
        method: 'POST', headers: headers,
        body: JSON.stringify({ text: '', format: S.ttsFormat }),
        signal: ctl ? ctl.signal : undefined,
        credentials: 'omit', referrerPolicy: 'no-referrer'
      });
    return req.then(function (r) {
      if (timer) clearTimeout(timer);
      var ms = Date.now() - t0;
      var ct = r.headers.get('content-type') || '';
      if (af) {
        // 只有 GET 200 且 ok:true 才算中转活着
        return r.text().then(function (tx) {
          var j = null; try { j = JSON.parse(tx); } catch (e) { /* 非 JSON 就走下面的分支 */ }
          if (r.ok && j && j.ok) {
            say('本脚本中转在线（' + r.status + ' · ' + ms + 'ms · 当前处理中 ' + (j.active | 0) + '）—— '
              + '这只能说明中转活着，能不能出声还得点「试听一句」用真实 Key 验一次。', 'ok');
            return true;
          }
          if (r.status === 429) {
            say('中转正忙（429）—— 同时合成的路数满了，等几秒再试，别连着重发。', 'err');
          } else {
            say('本脚本中转回了 ' + r.status + (tx ? '：' + String(tx).slice(0, 120) : ''), 'err');
          }
          return false;
        }, function () { return false; });
      }
      if (r.ok && ct.indexOf('json') < 0) {
        say('通到上游了（' + r.status + ' · ' + ms + 'ms）—— 可以直接试听。', 'ok');
        return true;
      } else if (r.status === 400 || r.status === 422) {
        // 参数不合法 = 通道与密钥都过了，只是空文本被拒。这正是我们要看到的。
        say('通道与鉴权都过了（上游回 ' + r.status + '，因为空文本被拒）—— 可以试听。', 'ok');
        return true;
      } else if (r.status === 401 || r.status === 403) {
        say(direct
          ? '鉴权失败（' + r.status + '）：检查令牌与「鉴权方式」是不是和中转文档一致。'
          : '路由通了，但令牌不对（' + r.status + '）。检查「官方 API Key」（它要用你自己的官方 Key）。', 'err');
      } else if (r.status === 404) {
        say('404：合成地址的路径不对。检查中转文档给的确是 /v1/tts 还是别的路径。', 'err');
      } else {
        say('上游回 ' + r.status + '：看运行日志里那条 REST 的响应内容', 'err');
      }
      return r.text().then(function (tx) {
        if (tx && tx.length && /error|message|ok|detail/i.test(tx)) {
          VOC.addLog('响应体：' + String(tx).slice(0, 220), 'err');
        }
        return false;
      }, function () { return false; });
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      var msg = (e && e.name === 'AbortError') ? '超时（12 秒）' : ((e && e.message) || String(e));
      if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
        say(af ? '连不上作者中转 —— 检查一下网络，或换成「浏览器直打」再试。'
          : (direct && isOfficial()
            ? '直连被拦下了（官方端点不给跨域头）—— 把走法切到「作者的中转服务器」就能跑通。'
            : '连不上这个地址：要么地址写错了，要么对方没开跨域（CORS）。'), 'err');
      } else {
        say('检查失败：' + msg, 'err');
      }
      return false;
    });
  }
  onEl('#c-voice-ping', 'click', voicePing);

  /* 「对比检查通道」「能不能真的出声」两颗按钮已按要求移除；通道检查只留上面那一颗。 */
  onEl('#c-voice-test', 'click', function () {
    if (S.voice === 'off') { toast('先把语音开关打开（至少要 TTS 语音）'); return; }
    VOC.resume();
    if (VOC.buzzMode() && S.on) VOC.tick(S.env);
    if (VOC.voiceOn()) {
      if (!S.ttsTarget) { toast('先填「合成地址」'); return; }
      /* 试听走台词库，不看「台词来源」：这两颗按钮是拿来验通道的，
         正文档下正文里没有对白，照台词来源取会取到空、什么都听不见。 */
      var kind = voiceKind();
      var pick = { text: libPick(kind, S.stage), kind: kind, voice: voicePick() };
      var h = $('#vs-try-hint');
      if (h) {
        h.textContent = '测试台词：' + pick.text + '（'
          + (pick.kind === 'tease' ? '调教对白' : (pick.kind === 'self' ? '自己玩 · 气音' : '呻吟')) + '）';
      }
      toast('正在试听：' + pick.text.slice(0, 22) + (pick.text.length > 22 ? '…' : ''), 2400);
      VOC.say(pick.text, { vol: S.voiceVol / 100, voice: pick.voice });
    } else {
      toast('振动音已开：启动装置就能听到');
    }
  });

  onEl('#c-voice-clear', 'click', function () {
    VOC.clearCache().then(function () { toast('语音缓存已清空'); });
  });

  // 设置页那条只是入口，真正调参数在语音页
  onEl('#c-goto-voice', 'click', function () { go('voice'); });

  /* ---- 运行日志：复制 / 清空 ---- */
  onEl('#c-log-clear', 'click', function () {
    VOC.clearLog();
    toast('日志已清空');
  });
  onEl('#c-log-copy', 'click', function () {
    var t = VOC.logText();
    if (!t) { toast('日志是空的'); return; }
    copyToClipboard(t, '日志已复制（' + VOC.logCount() + ' 条）');
  });

  /* =========================================================
   * 合成记录：分页浏览 + 单条下载 + 打包下载 + 清空
   *
   * 数据源就是音频缓存本身，所以"清空记录"和「清空语音缓存」是同一件事 ——
   * 界面上两处按钮文案写清这一点，免得以为是两份数据。
   * ======================================================= */
  var AUD_PAGE = 0, AUD_PER = 6;

  function fmtClock(ms) {
    var d = new Date(ms || 0);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtBytes(n) {
    n = n || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }
  /* 用的就是合成时那份 meta —— 显示的和实际发出去的一致，不另存一份 */
  function recLine(rec) {
    return String((rec.meta && rec.meta.text) || '（无文本）').replace(/\s+/g, ' ').trim();
  }
  function recVoice(rec) {
    var v = (rec.meta && rec.meta.voice) || '';
    return v ? ('音色 ' + v.slice(0, 12)) : '默认音色';
  }

  function paintAudioList() {
    if (!$('#vs-list')) return;
    VOC.listAll().then(function (all) {
      var total = all.length;
      var pages = Math.max(1, Math.ceil(total / AUD_PER));
      if (AUD_PAGE > pages - 1) AUD_PAGE = pages - 1;
      if (AUD_PAGE < 0) AUD_PAGE = 0;

      var cnt = $('#vs-list-count');
      if (cnt) cnt.textContent = total ? (total + ' 条') : '';
      var info = $('#vs-page-info');
      if (info) info.textContent = total ? ('共 ' + total + ' 条 · 第 ' + (AUD_PAGE + 1) + ' / ' + pages + ' 页') : '共 0 条';
      var prev = $('#c-page-prev'), next = $('#c-page-next');
      // 空列表时两个都禁掉：页数按 max(1,...) 算出来是 1，光比下标会误判成可翻
      if (prev) prev.disabled = (total === 0 || AUD_PAGE <= 0);
      if (next) next.disabled = (total === 0 || AUD_PAGE >= pages - 1);

      var box = $('#vs-list');
      if (!box) return;
      if (!total) {
        box.innerHTML = '<div class="lgdim" style="padding:10px 0">（还没有合成记录）</div>';
        return;
      }
      box.innerHTML = '';
      all.slice(AUD_PAGE * AUD_PER, AUD_PAGE * AUD_PER + AUD_PER).forEach(function (rec) {
        var row = document.createElement('div');
        row.className = 'recl';
        var m = document.createElement('div');
        m.className = 'm';
        var t = document.createElement('div');
        t.className = 't';
        t.textContent = recLine(rec);
        var s = document.createElement('div');
        s.className = 's';
        s.textContent = fmtClock(rec.at) + ' · ' + recVoice(rec) + ' · '
          + fmtBytes(rec.blob ? rec.blob.size : 0);
        m.appendChild(t); m.appendChild(s);

        var pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'b';
        pb.textContent = '播';
        pb.addEventListener('click', function () {
          if (!rec.blob) { toast('这条音频已不在本地'); return; }
          VOC.resume();
          VOC.play(rec.blob, { vol: S.voiceVol / 100, voice: (rec.meta && rec.meta.voice) || S.ttsVoice });
          VOC.addLog('回放记录：' + recLine(rec).slice(0, 30), 'hi');
        });

        var db = document.createElement('button');
        db.type = 'button';
        db.className = 'b';
        db.textContent = '存';
        db.addEventListener('click', function () {
          saveOne(rec);
        });

        row.appendChild(m); row.appendChild(pb); row.appendChild(db);
        box.appendChild(row);
      });
    });
  }

  /* 单条落盘 */
  function saveOne(rec) {
    if (!rec.blob) { toast('这条音频已不在本地'); return; }
    try {
      var url = URL.createObjectURL(rec.blob);
      var hd = hostDoc();
      var a = hd.createElement('a');
      a.href = url;
      a.download = 'toylink-' + safeName(recLine(rec).slice(0, 20)) + '-'
        + (rec.id || 'x') + '.' + ((rec.meta && rec.meta.format) || S.ttsFormat || 'mp3');
      (hd.body || document.body).appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
      toast('已保存：' + a.download);
    } catch (e) {
      toast('保存失败：' + ((e && e.message) || e));
    }
  }

  /* 全部落盘：在浏览器里自己打一个 zip（stored，不压缩） */
  function packAll() {
    VOC.listAll().then(function (all) {
      if (!all.length) { toast('还没有可打包的音频'); return; }
      VOC.addLog('开始打包 ' + all.length + ' 条音频…', 'hi');
      var items = [];
      var chain = Promise.resolve();
      all.forEach(function (rec) {
        chain = chain.then(function () {
          return rec.blob.arrayBuffer().then(function (buf) {
            items.push({ name: safeName(recLine(rec).slice(0, 20)) + '-' + rec.id + '.' + ((rec.meta && rec.meta.format) || 'mp3'), data: new Uint8Array(buf) });
          }, function () { /* 单条读失败就跳过 */ });
        });
      });
      return chain.then(function () {
        if (!items.length) { toast('打包失败：没有可读的音频'); return; }
        var bytes = zipBuild(items);
        var blob = new Blob([bytes], { type: 'application/zip' });
        var url = URL.createObjectURL(blob);
        var hd = hostDoc();
        var a = hd.createElement('a');
        a.href = url;
        a.download = 'toylink-voice-' + all.length + '.zip';
        (hd.body || document.body).appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 12000);
        VOC.addLog('打包完成：' + items.length + ' 个文件，' + fmtBytes(bytes.length), 'ok');
        toast('已打包 ' + items.length + ' 条（' + fmtBytes(bytes.length) + '）', 3200);
      });
    });
  }

  onEl('#c-page-prev', 'click', function () { AUD_PAGE--; paintAudioList(); });
  onEl('#c-page-next', 'click', function () { AUD_PAGE++; paintAudioList(); });
  onEl('#c-audio-zip', 'click', packAll);
  onEl('#c-audio-clear', 'click', function () {
    if (!confirm('清空全部合成记录？\n这也等于清空语音缓存 —— 之后播同样的句子会重新联网合成。')) return;
    VOC.clearCache().then(function () {
      AUD_PAGE = 0;
      paintAudioList();
      VOC.addLog('合成记录已清空', 'warn');
      toast('记录已清空');
    });
  });

  // 输入框：边打边存，切走再确认一次，避免手机上输入法不触发 change
  function bindText(sel, key, isNum) {
    var el = $(sel);
    if (!el) return;
    var apply = function (ev) {
      if (isNum) {
        var n = parseFloat(el.value);
        S[key] = isFinite(n) ? clamp(n, key === 'ttsSpeed' ? 0.5 : 0, key === 'ttsSpeed' ? 1.5 : 100) : S[key];
        // 打字途中不回写：敲「0」会被立刻夹成 0.5，「0.8」就永远敲不进去。离开输入框时再规整显示
        if (!ev || ev.type !== 'input') el.value = S[key];
      } else {
        S[key] = String(el.value || '').trim();
      }
      persistSoon(ev);
      paintVoice();
    };
    el.addEventListener('input', apply);
    el.addEventListener('change', apply);
    el.addEventListener('blur', apply);
  }
  bindText('#s-tts-target', 'ttsTarget');
  // 地址手打时，能认出是哪家官方地址就把平台跟过去（选/填两条路都通）
  onEl('#s-tts-target', 'input', function () { adoptPlatformFromTarget(); });
  // 本机转发已拆掉，原先给「转发脚本地址」挂的 bindText 一并去掉
  bindText('#s-tts-key', 'ttsKey');
  // 音色不走 bindText：它由下拉 + 自定义输入框两个控件共同管，逻辑在 bindVoiceSlot 里
  bindText('#s-tts-model', 'ttsModel');
  bindText('#s-tts-modelhdr', 'ttsModelHdr');
  bindText('#s-tts-reffield', 'ttsRefField');
  /* 额外请求头在两个平台各有输入框，存的是同一个值 —— 谁改了同步给另一个，免得切平台后看着像丢了 */
  bindText('#s-tts-extra', 'ttsExtraHdrs');
  (function () {
    var box = $('#s-tts-extra-oai');
    if (!box) return;
    var apply = function (ev) {
      S.ttsExtraHdrs = String(box.value || '').trim();
      var other = $('#s-tts-extra');
      if (other && other.value !== box.value) other.value = box.value;
      persistSoon(ev);
    };
    box.addEventListener('input', apply);
    box.addEventListener('change', apply);
    box.addEventListener('blur', apply);
  })();
  // OpenAI 的 instructions 开关
  (function () {
    var el = $('#s-tts-langboost');
    if (!el) return;
    el.classList.toggle('on', !!S.ttsLangBoost);
    el.addEventListener('click', function () {
      S.ttsLangBoost = !S.ttsLangBoost;
      el.classList.toggle('on', S.ttsLangBoost);
      persist();
      toast(S.ttsLangBoost ? '会一起发语气指令（需要较新的语音模型）' : '不发语气指令');
    });
  })();
  bindText('#s-tts-speed', 'ttsSpeed', true);
  bindText('#s-voicevol', 'voiceVol', true);

  // 延迟档：三档循环
  var LAT_ORDER = ['low', 'balanced', 'normal'];
  onEl('#s-tts-latency', 'click', function () {
    var i = LAT_ORDER.indexOf(S.ttsLatency);
    S.ttsLatency = LAT_ORDER[(i + 1) % LAT_ORDER.length];
    this.textContent = S.ttsLatency;
    persist();
    toast('延迟档：' + S.ttsLatency + (S.ttsLatency === 'normal' ? '（质量优先，慢）' : ''));
  });
  // 不发 model 头
  (function () {
    var el = $('#s-tts-nomodel');
    if (!el) return;
    el.classList.toggle('on', !!S.ttsNoModelHdr);
    el.addEventListener('click', function () {
      S.ttsNoModelHdr = !S.ttsNoModelHdr;
      el.classList.toggle('on', S.ttsNoModelHdr);
      persist();
      toast(S.ttsNoModelHdr ? '不再发送 model 请求头' : '恢复发送 model 请求头');
    });
  })();
  // 额外请求头：填错 JSON 时立刻说，别等到请求失败才发现
  onEl('#s-tts-extra', 'blur', function () {
    var v = String(this.value || '').trim();
    if (!v) return;
    try { JSON.parse(v); }
    catch (e) { toast('额外请求头不是合法 JSON，会被忽略', 3200); }
  });

  /* 连到哪儿：官网直连 / 中转。
     只换"打到哪个地址"，不动用户填的其它东西 —— 中转地址会留着，
     下次点回「中转」就还在，不用重填。 */
  onEl('#s-tp-official', 'click', function () {
    var off = OFFICIAL_URL[S.ttsPlatform];
    if (!off) { toast('这个平台没有固定官方地址，请用「中转 api」并自己填地址', 3000); return; }
    if (isOfficial()) return;                       // 已经是官网，不做无谓的重置
    S.relaySavedTarget = S.ttsTarget || '';         // 把中转地址记下来，切回来时还回去
    S.ttsTarget = off;
    var el = $('#s-tts-target'); if (el) el.value = off;
    /* 通道：切到官网时，如果这个官方地址正好是作者中转认识的那两个，
       就默认走它 —— 否则新用户看到的是一套"打不通"的配置。
       「中转 api」那边的直连状态不外传，切回来还是回到浏览器直打。 */
    S.ttsTransport = (OFFICIAL_URL[S.ttsPlatform] && afReady()) ? 'af' : 'direct';
    paintTransport(); persist();
    toast(afReady()
      ? '官网 api：已填官方地址，请求走「作者的中转服务器」'
      : '官网 api：已填官方地址（这个地址作者中转不认，只能浏览器直打）', 4600);
  });
  onEl('#s-tp-relay', 'click', function () {
    if (!isOfficial()) { toast('当前已经是「中转 api」模式'); return; }
    // 回到中转：把上次填的中转地址还回去（没有就留空，等用户填）
    S.ttsTarget = S.relaySavedTarget || '';
    var el = $('#s-tts-target'); if (el) el.value = S.ttsTarget;
    /* 通道也跟着落回直连：「作者的中转服务器」只服务官网端点，
       留着 af 会让那颗按钮继续显示它，而地址却是中转地址 —— 状态自相矛盾。
       切回来要恢复的那档通道另存一份，别把用户在官网选的中转方式弄丢。 */
    S.ttsTransport = 'direct';
    paintTransport(); persist();
    toast(S.ttsTarget ? '已切回「中转 api」' : '已切回「中转 api」，填上你自己的中转地址', 3200);
  });

  /* 请求怎么发：作者的中转服务器（默认，官网那一档唯一打得通的路）/
     浏览器直打（备选：第三方中转自己开了跨域时用得上）。
     切这一下只改走法，不动地址也不动 Key。 */
  onEl('#s-tp-forward', 'click', function () {
    var official = isOfficial();
    if (forwarding()) {
      S.ttsTransport = 'direct';
      paintTransport(); persist();
      toast(official
        ? '改回「浏览器直打」—— 官方端点不给跨域头，这样是打不通的（备选状态）'
        : '改回「浏览器直打」', official ? 5200 : 3200);
      return;
    }
    /* 打开转发：只有官网那一档走得通 —— 作者的中转只认两个官方端点。
       先看能不能走，别让人点完才发现地址不认。 */
    if (!official || !afReady()) {
      paintTransport(); persist();
      toast(official
        ? '这个官方地址作者中转不认（只转 Fish 与 MiniMax 国际站官方端点）'
        : '「作者的中转服务器」只服务官网端点。中转 api 这一档只有浏览器直打 —— '
          + '你自己的中转没开跨域的话，让它带上 CORS 响应头即可', 6000);
      return;
    }
    S.ttsTransport = 'af';
    paintTransport(); persist();
    toast('改走「作者的中转服务器」：请求由它发到官方端点，手机上也能用', 4600);
  });

  // 鉴权方式：四档循环
  onEl('#s-tts-authstyle', 'click', function () {
    var i = AUTH_ORDER.indexOf(S.ttsAuth);
    S.ttsAuth = AUTH_ORDER[(i + 1) % AUTH_ORDER.length];
    paintTransport();
    persist();
    toast('鉴权方式：' + AUTH_LABEL[S.ttsAuth]);
  });
  // 令牌显示/隐藏：默认遮住，点了才明文（用于确认粘贴没被截断）
  onEl('#c-eye-key', 'click', function () {
    var el = $('#s-tts-key');
    if (!el) return;
    var show = (el.type === 'password');
    el.type = show ? 'text' : 'password';
    this.textContent = show ? '隐藏' : '显示';
    this.classList.toggle('on', show);
    if (show) { try { el.focus(); } catch (e) { /* noop */ } }
  });

  onEl('#s-tts-format', 'click', function () {
    S.ttsFormat = (S.ttsFormat === 'mp3') ? 'wav' : (S.ttsFormat === 'wav' ? 'opus' : 'mp3');
    this.textContent = S.ttsFormat;
    persist();
  });
  /* 台词来源：点一下换下一档 —— 正文对白 → AI 生成 → 台词库 → 正文。 */
  onEl('#s-voiceai', 'click', function () {
    var cur = VOICE_SRC_ORDER.indexOf(voiceSrcOf());
    S.voiceSrc = VOICE_SRC_ORDER[(cur + 1) % VOICE_SRC_ORDER.length];
    bindVoice();
    persist();
    syncWorldbook(true, 'updateOnly');
    toast('台词来源：' + VOICE_SRC_LABEL[S.voiceSrc] + '　'
      + (S.voiceSrc === 'body' ? '只念正文里的对白'
        : S.voiceSrc === 'ai' ? '只念读数里的「语音」' : '只念本地台词库'), 2600);
  });
  function voiceSwitch(sel, key) {
    var el = $(sel);
    if (!el) return;
    el.classList.toggle('on', !!S[key]);
    el.addEventListener('click', function () {
      S[key] = !S[key];
      el.classList.toggle('on', S[key]);
      // 预热开关碰过就记一笔：老存档里存的还是旧的 true，恢复时只对没碰过的人改成新默认
      var touched = false;
      if (key === 'voiceWarm') { S.warmTouched = true; touched = true; }
      persist();
      // 自动播放是唯一会"自己出声"的开关，切它的时候要把三处警示一起刷新
      if (key === 'voiceAuto') paintAutoWarn();
      if (touched) persistSettingsFlags();
    });
  }
  voiceSwitch('#s-voiceauto', 'voiceAuto');
  voiceSwitch('#s-voicewarm', 'voiceWarm');

  bindVoice();
  bindCustomSay();   // 语气符号模板 + 自定义试听（放在 bindVoice 之后：用到 S.ttsVoice 等已恢复的值）

  /* 启动装置时顺手预热，免得第一次听到要等。三档共用，音色和口气按当前档位取。 */
  function voiceOnStart() {
    if (!S.on || S.voice === 'off') return;
    VOC.resume();
    if (VOC.buzzMode()) VOC.tick(S.env);
    if (VOC.voiceOn() && S.voiceWarm && S.ttsTarget) warmVoice();
  }

  $('#s-inject').addEventListener('click', function () {
    S.inject = !S.inject;
    if (!S.inject) BRIDGE.uninject(['toy_state_sync']);
    bindSettings();
    persist();
    paintMountStatus();
  });
  $('#s-auto').addEventListener('click', function () {
    S.auto = !S.auto;
    S.autoTouched = true;
    if (!AUTO_SET_STAMP) AUTO_SET_STAMP = VERSION;
    bindSettings();
    persist();
    toast(S.auto ? '自动反应已开启' : '自动反应已关闭，不会再自动生成回复');
  });
  $('#s-stage').addEventListener('click', function () { S.stageForce = !S.stageForce; bindSettings(); persist(); });
  $('#s-freeze').addEventListener('click', function () { S.freezeOnGen = !S.freezeOnGen; bindSettings(); persist(); });
  // 首页顶部的分段切换：两个段各自点到自己的档上就直接返回，不做无谓重写
  $('#tgtbar').addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.tgt') : null;
    if (!btn) return;
    // 运行中不换。这里必须自己判一次再提示，因为按钮没有 disabled ——
    // 用了 disabled 就收不到 click，用户点了没反应也不知道为什么。
    if (S.on) {
      HAP.tap([0, 18, 22, 18]);   // 连着两下短促的拒绝感
      toast('装置还在运行，先停下才能换作用对象', 2600);
      return;
    }
    setTarget(btn.dataset.t, true);
  });
  /* 「对方是谁」：世界卡 / 多人卡上卡名不是一个人，填了名字，世界书里的 {{char}} 和注入里的点名都认它 */
  function commitHolder() {
    var el = $('#s-holder'); if (!el) return;
    var v = String(el.value || '').trim().slice(0, 24);
    el.value = v;
    if (v === S.holder) return;   // change 和 blur 会先后各来一次，第二次什么都不做
    S.holder = v;
    if (v) rememberHolder(v);
    persist();
    syncWorldbook(true, 'updateOnly');   // 仅在当前卡已装配时更新 {{char}}
    bindSettings();
    paintMountStatus();
    paintWearerPill();
    syncVars(true);
    if (!$('#v-config').hidden) { lastStatePaint = Date.now(); $('#state-box').value = stateText(true); }
    toast(v ? '对方改为 ' + v : '对方恢复为角色卡名', 2400);
  }
  $('#s-holder').addEventListener('change', commitHolder);
  $('#s-holder').addEventListener('blur', commitHolder);

  /* 装置形态：换的是世界书 ①③ 的描述、③ 的触发词、⑪ 末尾的写法，运行中不许换（和作用对象同一个道理） */
  $('#s-dev').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.chip') : null;
    if (!b) return;
    var k = b.getAttribute('data-dev');
    if (!hasDev(k)) return;
    if (S.on) {
      HAP.tap([0, 18, 22, 18]);
      toast('装置运行中不能换形态，先停下', 2600);
      return;
    }
    if (S.dev === k) return;
    S.dev = k;
    bindSettings();
    persist();
    S.lastEvent = '装置形态改为' + DEV[k].name;
    syncWorldbook(true, 'updateOnly');
    HAP.tap(22);
    toast('装置形态：' + DEV[k].name);
    if (k === 'ring' && S.body !== 'male') {
      setTimeout(function () { toast('震动环一般配合「男性身体」', 2800); }, 300);
    }
  });
  $('#s-body').addEventListener('click', function () {    S.body = (S.body === 'male') ? 'female' : 'male';
    bindSettings();
    persist();
    S.lastEvent = (S.body === 'male') ? '反应写法改为男性身体' : '反应写法改为女性身体';
    syncWorldbook(true, 'updateOnly');   // 仅在当前卡已装配时按身体重写 ④
    toast(S.body === 'male'
      ? '已切换：按男性身体写反应（顶点后有不应期）'
      : '已切换：按女性身体写反应（可连续高潮）');
  });
  // 描写尺度：换的是整条写法的方向，不是禁用词表，所以运行中也能换
  $('#s-explicit').addEventListener('click', function () {
    S.explicit = !S.explicit;
    bindSettings();
    persist();
    S.lastEvent = S.explicit ? '描写尺度改为直写' : '描写尺度改为忍耐 · 假装镇定';
    syncWorldbook(true, 'updateOnly');   // 仅在当前卡已装配时按尺度重写
    toast(S.explicit
      ? '已切换：直写（体内感觉与顶点照写）'
      : '已切换：忍耐 · 假装镇定（只写撑不住的样子）', 2600);
  });
  /* 悬浮球偏好：只有脚本版才有球（TK_API 由构建脚本里的球运行时提供），网页单开时整节隐藏 */
  (function () {
    var sec = $('#s-ball-sec'); if (!sec) return;
    var api = (typeof TK_API !== 'undefined' && TK_API) ? TK_API : null;
    if (!api) return;
    sec.hidden = false;
    var sizeBox = $('#s-ball-size'), fadeBox = $('#s-ball-fade'), hideSw = $('#s-ball-hide'), tuckSw = $('#s-ball-tuck'), hideNote = $('#s-ball-hide-note');
    function paint() {
      var p = api.get();
      var cs = sizeBox.children;
      for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', +cs[i].getAttribute('data-s') === p.size);
      var fs = fadeBox.children;
      for (var j = 0; j < fs.length; j++) fs[j].classList.toggle('on', +fs[j].getAttribute('data-f') === p.fade);
      hideSw.classList.toggle('on', p.hidden);
      tuckSw.classList.toggle('on', p.tuck);
      if (!p.btnOk) {
        hideSw.style.opacity = '.4'; hideSw.style.pointerEvents = 'none';
        hideNote.innerHTML = '<b>这个环境里没注册上脚本按钮</b>，球是唯一的入口，不能藏。';
      }
    }
    sizeBox.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      api.set('size', +b.getAttribute('data-s')); paint(); HAP.tap([30]);
    });
    fadeBox.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      api.set('fade', +b.getAttribute('data-f')); paint(); HAP.tap([30]);
    });
    hideSw.addEventListener('click', function () {
      var p = api.get(); api.set('hidden', !p.hidden); paint();
      toast(!p.hidden
        ? '已隐藏悬浮球。收起面板后，点快速回复栏里的「TOY·LINK 控制器」再打开'
        : '悬浮球回来了', 3200);
    });
    tuckSw.addEventListener('click', function () {
      var p = api.get(); api.set('tuck', !p.tuck); paint();
    });
    paint();
  })();
  $('#s-beg').addEventListener('click', function () {
    S.begDocile = !S.begDocile;
    bindSettings();
    persist();
    toast(S.begDocile
      ? '已改回：开口求一次，TA 就停'
      : '已开启：TA 会按自己的性格拖着，通常要请求两三次', 2800);
  });
  $('#s-send').addEventListener('click', function () {
    S.sendMode = (S.sendMode === 'slash') ? 'generate' : 'slash';
    bindSettings();
    persist();
    toast(S.sendMode === 'slash'
      ? '改用 /trigger：酒馆原生流程，生成期间会被拦'
      : '改用 generate：不会撞上酒馆的生成锁');
  });
  /* 「自动维护角色卡世界书」（高级细控）：
     打开时清掉本卡拔出记录并装配；关掉只停自动维护，不卸书（彻底卸载走上方主按钮）。 */
  $('#s-wb').addEventListener('click', function () {
    S.manageWb = !S.manageWb;
    if (S.manageWb) {
      setCardOptOut(false);
      bindSettings();
      persist();
      toast('正在把装置设定装配到当前卡…');
      syncWorldbook(false, 'mount', function () { bindSettings(); paintMountStatus(); });
    } else {
      bindSettings();
      persist();
      paintMountStatus();
      toast('已关闭自动维护。若要彻底卸载并清变量，请点上方「拔出并彻底清理」', 5500);
    }
  });
  /* 「拔出并彻底清理」：原子化完成停机 + 清定时/注入 + 清 18 个 toy_* 变量 + 联动关总控开关 +
     按当前角色卡记入黑名单 + 解绑并删脚本世界书 + 检测残留卡自带世界书。 */
  var UNINSTALL_TIMER = 0;
  $('#s-uninstall').addEventListener('click', function () {
    var b = this;
    if (b.dataset.arm !== '1') {
      b.dataset.arm = '1';
      b.classList.add('armed');
      b.textContent = '再点一下彻底拔出';
      clearTimeout(UNINSTALL_TIMER);
      UNINSTALL_TIMER = setTimeout(function () {
        b.dataset.arm = '';
        b.classList.remove('armed');
        b.textContent = '拔出并彻底清理';
      }, 5000);
      return;
    }
    clearTimeout(UNINSTALL_TIMER);
    b.dataset.arm = '';
    b.classList.remove('armed');
    b.textContent = '正在清理…';

    // 1) 若装置正在跑，先静音停机（不触发 AI 回复），掐断震动与声音
    if (S.on) stop('已拔出装置', true);
    else { HAP.kill(); AUD.stop(); VOC.stopAll(); }

    // 2) 清空所有挂起触发与冻结状态
    clearTimeout(PEND_TIMER); PEND_KIND = null;
    clearTimeout(REACT_DEBOUNCE);
    clearTimeout(PENDING_TIMER); PENDING = false;
    clearTimeout(ACTION_EXPIRE);
    holdOff(); markIdle(); markPending(false);

    // 3) 重置会话运行态，撤销残留的单次注入并清空聊天里的 toy_* 状态变量
    S.actions.length = 0;
    S.lastActionNote = '';
    S.beg = 0;
    S.t = 0; S.aro = 0; S.stage = 1; S.hi = false; S.slow = 1; S.env = 0;
    S.lastEvent = '装置已拔出清理';
    S.stopReason = '已拔出装置';
    hist.length = 0;
    BRIDGE.uninject(['toy_state_sync']);
    clearToyStateVars();

    // 4) 联动关闭总控开关，按角色卡记入 opt-out（绝不被旧聊天变量复活）
    S.manageWb = false;
    S.inject = false;
    S.auto = false;
    S.autoTouched = true;
    if (!AUTO_SET_STAMP) AUTO_SET_STAMP = VERSION;
    setCardOptOut(true);
    persist();
    bindSettings();
    render();

    // 5) 摘除绑定 + 删除脚本建的世界书 + 检查是否有卡自带世界书
    uninstallClean(function (msg) {
      b.textContent = '拔出并彻底清理';
      paintMountStatus();
      paintWearerPill();
      if (!$('#v-config').hidden) $('#state-box').value = stateText(true);
      toast(msg, 7500);
      VOC.addLog('拔出并彻底清理：' + msg, 'ok');
    });
  });

  /* 「装配到当前卡」：清掉本卡拔出记录，打开世界书维护与实时注入，立刻装配并同步状态。 */
  $('#s-wear').addEventListener('click', function () {
    var b = this;
    setCardOptOut(false);
    S.manageWb = true;
    S.inject = true;
    bindSettings();
    persist();
    b.textContent = '正在装配…';
    toast('正在把装置设定装配到当前角色卡…');
    syncWorldbook(false, 'mount', function () {
      syncVars(true);
      b.textContent = '装配到当前卡';
      bindSettings();
      paintMountStatus();
      paintWearerPill();
    });
  });
  $('#s-reset').addEventListener('click', function () { S.resetOnPeak = !S.resetOnPeak; bindSettings(); persist(); });
  $('#s-recfreq').addEventListener('click', function () { S.recFreq = !S.recFreq; bindSettings(); persist(); });
  $('#s-drive').addEventListener('click', function () {
    S.drive = (S.drive === 'inner') ? 'floor' : 'inner';
    bindSettings(); persist();
    toast(S.drive === 'inner' ? '回复改为在面板内生成' : '回复改为进入酒馆聊天');
  });
  $('#s-cd').addEventListener('change', function (e) { S.cd = clamp(+e.target.value || 45, 5, 600); bindSettings(); persist(); });
  $('#s-gain').addEventListener('change', function (e) { S.gain = clamp(+e.target.value || 100, 10, 400); bindSettings(); persist(); });
  $('#s-dashrate').addEventListener('change', function (e) {
    S.dashRate = clamp(+e.target.value || 0.35, 0.1, 1);
    e.target.value = S.dashRate;
    toast('冲刺后累积放慢到 ' + Math.round(S.dashRate * 100) + '%');
    bindSettings();
    persist();
  });

  // 视图切换
  ROOT.querySelector('.dock').addEventListener('click', function (e) {
    var b = e.target.closest('.tab'); if (!b) return;
    if (!b.dataset.go) return;   // 脚本版底栏多一个「收起」页签（构建脚本插的），它不切视图，自己绑了收起
    HAP.tap(14);   // 页签：一下很轻的确认
    go(b.dataset.go);
  });
  function go(view) {
    ['device', 'chat', 'voice', 'config'].forEach(function (v) {
      $('#v-' + v).hidden = (v !== view);
    });
    var sh = $('#shell');
    if (sh) sh.dataset.view = view;
    var ts = ROOT.querySelectorAll('.tab');
    for (var i = 0; i < ts.length; i++) ts[i].classList.toggle('on', ts[i].dataset.go === view);
    if (view === 'chat') scrollFeed();
    if (view === 'device') { paintWearerPill(); setTimeout(fitCanvas, 30); }
    if (view === 'voice') { paintVoice(); VOC.repaintLog(); paintAudioList(); }
    if (view === 'config') { lastStatePaint = Date.now(); $('#state-box').value = stateText(true); paintMountStatus(); }
  }
  onEl('#p-voice-log', 'toggle', function () { if (this.open) VOC.repaintLog(); });
  onEl('#p-state-snap', 'toggle', function () {
    if (this.open) { lastStatePaint = Date.now(); $('#state-box').value = stateText(true); }
  });

  /* =========================================================
   * 10. 设置持久化 —— 分两处存，因为这两类东西的生命周期根本不同
   *
   *  A. 语音接口配置（平台 / 地址 / 令牌 / 音色 / 模型…）
   *     这是"我这台机器怎么连中转"，与玩哪个聊天无关。
   *     存全局变量 + 本机 localStorage —— 新建对话、换角色卡、换聊天都还在。
   *
   *  B. 剧情会话状态（作用对象、装置形态、模式、频率、强度…）
   *     这些和"这一局怎么玩"绑定，应当随聊天各自独立。
   *     仍存聊天变量，新建对话回到默认值是正确的。
   *
   * 早先全塞进聊天变量里，结果是每开一个新对话都要重填地址与令牌 —— 那是错的。
   * ======================================================= */
  var LS_KEY = 'toylink_cfg_v1';
  var CHAT_TO_GLOBAL = {
    toy_cfg_voice: 'toy_out_voice',
    toy_cfg_voicevol: 'toy_out_vol',
    toy_cfg_voiceauto: 'toy_out_auto',
    toy_cfg_voicesrc: 'toy_out_src',
    toy_cfg_voicewarm: 'toy_out_warm',
    toy_cfg_warmset: 'toy_out_warmset',
    toy_cfg_haptap: 'toy_out_haptap',
    toy_cfg_hapfol: 'toy_out_hapfol',
    toy_cfg_audio: 'toy_out_audio',
    toy_cfg_proxy: 'toy_tts_proxy',
    toy_cfg_transport: 'toy_tts_transport',
    toy_cfg_ttskey: 'toy_tts_key',
    toy_cfg_modelhdr: 'toy_tts_modelhdr',
    toy_cfg_reffield: 'toy_tts_reffield',
    toy_cfg_nomodel: 'toy_tts_nomodel',
    toy_cfg_extra: 'toy_tts_extra',
    toy_cfg_latency: 'toy_tts_latency',
    toy_cfg_platform: 'toy_tts_platform',
    toy_cfg_langboost: 'toy_tts_langboost',
    toy_cfg_target_url: 'toy_tts_target',
    toy_cfg_ttsvoice: 'toy_tts_voice',
    toy_cfg_ttsvoicet: 'toy_tts_voicet',
    toy_cfg_ttsmodel: 'toy_tts_model',
    toy_cfg_ttsformat: 'toy_tts_format',
    toy_cfg_ttsspeed: 'toy_tts_speed',
    toy_cfg_ttsauth: 'toy_tts_auth'
  };
  var GLOBAL_SEEN = {};   // restoreGlobal 读到了哪些全局键（有全局值的，聊天里的旧值就不再采用）

  function lsSave(obj) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(obj)); } catch (e) { /* 无痕模式等情形忽略 */ }
  }
  function lsLoad() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null') || {}; } catch (e) { return {}; }
  }

  /* 只写"是否亲手碰过预热开关"这一个标记，两种存储都写一份 */
  function persistSettingsFlags() {
    var ls = lsLoad();
    ls.toy_out_warmset = !!S.warmTouched;
    lsSave(ls);
    BRIDGE.setVars({ toy_out_warmset: !!S.warmTouched }, 'global');
  }

  /* A 类：与聊天无关的接口配置 */
  function persistGlobal() {
    var g = {
      toy_tts_platform: S.ttsPlatform,
      toy_tts_target: S.ttsTarget,
      // 切到「官网直连」时把原中转地址记下来，切回「中转」要还给用户
      toy_tts_relay_target: S.relaySavedTarget,
      toy_tts_key: S.ttsKey,
      toy_tts_transport: S.ttsTransport,
      toy_tts_auth: S.ttsAuth,
      toy_tts_voice: S.ttsVoice,
      toy_tts_voicet: S.ttsVoiceTease,
      // 音色簿里当前选中哪一条（名字）。音色值本身会有"改了没存"的中间态，
      // 这两个选择跟踪的是"上次套用的是哪条"，所以单独存。
      toy_voicesel1: S.voiceSel1,
      toy_voicesel2: S.voiceSel2,
      toy_voice_two: !!S.voiceTwo,
      toy_tts_model: S.ttsModel,
      toy_tts_format: S.ttsFormat,
      toy_tts_speed: S.ttsSpeed,
      toy_tts_modelhdr: S.ttsModelHdr,
      toy_tts_reffield: S.ttsRefField,
      toy_tts_nomodel: S.ttsNoModelHdr,
      toy_tts_extra: S.ttsExtraHdrs,
      toy_tts_latency: S.ttsLatency,
      toy_tts_langboost: S.ttsLangBoost,
      // 音色簿跟全局走（它不含令牌，且"我存过哪几个音色"是跨对话的偏好）
      toy_voicebook: S.voiceBook,
      // 输出开关也算偏好：换聊天时不该被重置
      toy_out_vol: S.voiceVol,
      toy_out_auto: S.voiceAuto,
      toy_out_warm: S.voiceWarm,
      toy_out_warmset: !!S.warmTouched,   // 一起写进来：lsSave 是整份覆盖，漏了它会把预热标记冲掉
      toy_out_src: S.voiceSrc,
      /* 按角色卡名记录"已拔出清理"的映射表：序列化为字符串存储，避免酒馆 insertOrAssignVariables 深度合并导致删不掉旧键 */
      toy_out_wbopt_cards: JSON.stringify(S.wbOptCards || {}),
      toy_out_holder_hist: JSON.stringify(S.holderHist || {}),
      toy_out_wbopt: isCardOptOut(),
      toy_out_haptap: S.hapticTap,
      toy_out_hapfol: S.hapticFollow,
      toy_out_audio: S.audio,
      toy_out_voice: S.voice,
      toy_out_uitheme: S.uiTheme,
      toy_out_uitheme_v: S.uiThemeV || 0
    };
    lsSave(g);                       // 本机兜底：酒馆没就绪、或全局变量不可用时也记得住
    BRIDGE.setVars(g, 'global');     // 全局变量：跟着用户存档走
  }

  /* B 类 + 兼容：聊天级状态照旧写聊天变量 */
  function persist() {
    persistGlobal();
    if (!BRIDGE.ready) return;
    var blob = {
      toy_cfg_drive: S.drive,
      toy_cfg_inject: S.inject,
      toy_cfg_cd: S.cd,
      toy_cfg_gain: S.gain,
      toy_cfg_reset: S.resetOnPeak,
      toy_cfg_hold: S.hold,
      toy_cfg_dashrate: S.dashRate,
      toy_cfg_recfreq: S.recFreq,
      toy_cfg_freeze: S.freezeOnGen,
      toy_cfg_managewb: S.manageWb,
      toy_cfg_wbopt: null,   // 已迁入按角色卡隔离的全局 toy_out_wbopt_cards，清理旧聊天键避免回流覆盖
      toy_cfg_sendmode: S.sendMode,
      toy_cfg_target: S.target,
      toy_cfg_holder: S.holder,
      toy_cfg_dev: S.dev,
      toy_cfg_body: S.body,
      toy_cfg_explicit: S.explicit,
      toy_cfg_begdocile: S.begDocile,
      toy_cfg_auto: S.auto,
      // 首次运行补写"用户开始自己管这个开关"的版本号；一旦写下就不再改，
      // 否则老用户下次打开又会被判成"没碰过"
      toy_cfg_autoset: (AUTO_SET_STAMP || S.autoTouched) ? (AUTO_SET_STAMP || VERSION) : '',
      toy_cfg_mode: S.mode,
      toy_cfg_freq: S.freq,
      toy_cfg_pow: S.pow
    };
    /* 接口配置和输出偏好已经搬到全局（persistGlobal）。聊天里不再存它们，
       并且把旧版写进来的值清成 null：令牌不该跟着每个聊天文件走（导出/分享聊天会一起带出去），
       旧聊天里的旧值也不该在切回来时盖掉全局里的新值。 */
    Object.keys(CHAT_TO_GLOBAL).forEach(function (k) { blob[k] = null; });
    BRIDGE.setVars(blob, 'chat');
  }

  /* 恢复顺序很关键：全局配置 → 聊天状态 →（聊天里若也存过接口配置，说明是旧存档，用它兜一次）
     这样"新对话里接口配置还在"，而"旧存档里的配置也不会丢"。 */
  function restoreGlobal() {
    var fromLs = lsLoad();
    var fromGlobal = BRIDGE.ready ? (BRIDGE.getVars('global') || {}) : {};
    // 全局变量优先（它跟着用户存档走），localStorage 兜底
    var g = {};
    Object.keys(fromLs).forEach(function (k) { g[k] = fromLs[k]; });
    Object.keys(fromGlobal).forEach(function (k) { if (fromGlobal[k] != null) g[k] = fromGlobal[k]; });
    GLOBAL_SEEN = {};
    Object.keys(g).forEach(function (k) { if (g[k] != null) GLOBAL_SEEN[k] = 1; });

    if (typeof g.toy_tts_platform === 'string' && PLATFORMS[g.toy_tts_platform]) S.ttsPlatform = g.toy_tts_platform;
    if (typeof g.toy_tts_target === 'string') S.ttsTarget = g.toy_tts_target;
    if (typeof g.toy_tts_relay_target === 'string') S.relaySavedTarget = g.toy_tts_relay_target;
    /* 老存档里没有 relaySavedTarget：如果当前地址不是官网，就把它当作中转地址记下来 ——
       否则用户第一次点「官网 api」会把自己填的中转地址弄丢。 */
    if (!S.relaySavedTarget && S.ttsTarget && !isOfficial()) S.relaySavedTarget = S.ttsTarget;
    /* 从没填过地址的（新装用户）补上官方的默认端点。
       配合下面通道的默认值 af，新装用户打开语音设置看到的就是一套能直接填 Key 用起来的配置：
       平台 Fish、地址官方端点、走作者的中转服务器。不补的话默认通道虽在 af，
       地址却是空的，afReady() 为假 —— 界面会显示"这个地址作者中转不认"，等于默认状态是坏的。 */
    if (!String(S.ttsTarget || '').trim() && OFFICIAL_URL[S.ttsPlatform]) {
      S.ttsTarget = OFFICIAL_URL[S.ttsPlatform];
    }
    if (typeof g.toy_tts_key === 'string') S.ttsKey = g.toy_tts_key;
    if (typeof g.toy_tts_proxy === 'string') S.ttsProxy = g.toy_tts_proxy;   // 已废弃键：读进来只为兼容老存档，不再使用
    /* 通道：只有显式存过才覆盖默认值（默认是 af＝作者的中转服务器）。
       老存档里的：
         'relay' —— 当年的"经本机转发"，那条路已经拆掉，折算成 'direct'：
                    宁可让用户重新点一次开关，也不能把他的 Key 与台词悄悄送到别人的服务器上；
         'direct' —— 保持直连，那是他自己选的。
       反过来说，键根本不存在的（从没配过 TTS 的人）才留在默认的 af 上。 */
    if (g.toy_tts_transport === 'af') S.ttsTransport = 'af';
    else if (g.toy_tts_transport === 'direct' || g.toy_tts_transport === 'relay') S.ttsTransport = 'direct';
    if (typeof g.toy_tts_auth === 'string') S.ttsAuth = g.toy_tts_auth;
    if (typeof g.toy_tts_voice === 'string') S.ttsVoice = g.toy_tts_voice;
    if (typeof g.toy_tts_voicet === 'string') S.ttsVoiceTease = g.toy_tts_voicet;
    if (typeof g.toy_voicesel1 === 'string') S.voiceSel1 = g.toy_voicesel1;
    if (typeof g.toy_voicesel2 === 'string') S.voiceSel2 = g.toy_voicesel2;
    if (typeof g.toy_voice_two === 'boolean') S.voiceTwo = g.toy_voice_two;
    if (typeof g.toy_tts_model === 'string') S.ttsModel = g.toy_tts_model;
    if (typeof g.toy_tts_format === 'string') S.ttsFormat = g.toy_tts_format;
    if (typeof g.toy_tts_speed === 'number') S.ttsSpeed = clamp(g.toy_tts_speed, 0.5, 1.5);
    if (typeof g.toy_tts_modelhdr === 'string' && g.toy_tts_modelhdr) S.ttsModelHdr = g.toy_tts_modelhdr;
    if (typeof g.toy_tts_reffield === 'string' && g.toy_tts_reffield) S.ttsRefField = g.toy_tts_reffield;
    if (typeof g.toy_tts_nomodel === 'boolean') S.ttsNoModelHdr = g.toy_tts_nomodel;
    if (typeof g.toy_tts_extra === 'string') S.ttsExtraHdrs = g.toy_tts_extra;
    if (['low', 'balanced', 'normal'].indexOf(g.toy_tts_latency) >= 0) S.ttsLatency = g.toy_tts_latency;
    if (typeof g.toy_tts_langboost === 'boolean') S.ttsLangBoost = g.toy_tts_langboost;
    /* 音色簿：只收形状对的条目，别让一段坏数据把整个下拉框搞崩。
       name 必填，id 允许为空（存过但还没填 ID 的情况）。 */
    if (Object.prototype.toString.call(g.toy_voicebook) === '[object Array]') {
      var bk = [];
      for (var bi = 0; bi < g.toy_voicebook.length && bk.length < 60; bi++) {
        var be = g.toy_voicebook[bi];
        if (!be || typeof be !== 'object') continue;
        var bn = String(be.name == null ? '' : be.name).trim().slice(0, 16);
        if (!bn) continue;
        bk.push({
          name: bn,
          id: String(be.id == null ? '' : be.id).trim(),
          model: String(be.model == null ? '' : be.model).trim(),
          format: String(be.format == null ? 'mp3' : be.format).trim() || 'mp3',
          speed: (typeof be.speed === 'number' ? clamp(be.speed, 0.5, 1.5) : 1)
        });
      }
      S.voiceBook = bk;
    }
    /* 界面主题：只有带 v2.2.1+ 迁移标记（toy_out_uitheme_v === 2）才沿用存档，
       否则忽略旧版默认写入的 minimal/sfx/hud，确保升级后默认展示「奶白微震」。 */
    if (g.toy_out_uitheme_v === 2) {
      S.uiThemeV = 2;
      if (g.toy_out_uitheme === 'hypno' || g.toy_out_uitheme === 'hud') S.uiTheme = 'pink';
      else if (['pink', 'device', 'sfx', 'minimal'].indexOf(g.toy_out_uitheme) >= 0) S.uiTheme = g.toy_out_uitheme;
    } else {
      S.uiTheme = 'pink';
      S.uiThemeV = 0;
    }
    if (typeof g.toy_out_vol === 'number') S.voiceVol = clamp(g.toy_out_vol, 0, 100);
    if (typeof g.toy_out_auto === 'boolean') S.voiceAuto = g.toy_out_auto;
    /* 预热：只有用户亲手改过（toy_out_warmset）才沿用存档值。
       老存档里存的是旧默认 true，直接用会替用户继续花额度，所以那种情况落回新默认 false。 */
    if (g.toy_out_warmset === true) { S.warmTouched = true; if (typeof g.toy_out_warm === 'boolean') S.voiceWarm = g.toy_out_warm; }
    if (VOICE_SRC_ORDER.indexOf(g.toy_out_src) >= 0) S.voiceSrc = g.toy_out_src;
    /* 按角色卡隔离的"已拔出清理"记录：兼容 JSON 字符串与对象，旧存档单布尔迁到当前卡 */
    var rawOpt = g.toy_out_wbopt_cards;
    if (typeof rawOpt === 'string' && rawOpt) {
      try { rawOpt = JSON.parse(rawOpt); } catch (e) { rawOpt = null; }
    }
    if (rawOpt && typeof rawOpt === 'object' && !Array.isArray(rawOpt)) {
      var optMap = {};
      Object.keys(rawOpt).forEach(function (k) {
        if (k && rawOpt[k] === true) optMap[k] = true;
      });
      S.wbOptCards = optMap;
    } else if (g.toy_out_wbopt === true) {
      S.wbOptCards = {};
      S.wbOptCards[cardKey()] = true;
    }
    S.wbOpt = isCardOptOut();
    var rawHist = g.toy_out_holder_hist;
    if (typeof rawHist === 'string' && rawHist) {
      try { rawHist = JSON.parse(rawHist); } catch (e) { rawHist = null; }
    }
    if (rawHist && typeof rawHist === 'object' && !Array.isArray(rawHist)) {
      var hMap = {};
      Object.keys(rawHist).forEach(function (k) {
        if (k && Array.isArray(rawHist[k])) {
          hMap[k] = rawHist[k].map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 8);
        }
      });
      S.holderHist = hMap;
    }
    if (typeof g.toy_out_haptap === 'boolean') S.hapticTap = g.toy_out_haptap;
    if (typeof g.toy_out_hapfol === 'boolean') S.hapticFollow = g.toy_out_hapfol;
    if (typeof g.toy_out_audio === 'boolean') S.audio = g.toy_out_audio;
    if (VOICE_IDS.indexOf(g.toy_out_voice) >= 0) S.voice = g.toy_out_voice;
  }

  function restore() {
    /* 先恢复与聊天无关的接口配置 —— 它在酒馆未就绪时也要能读到（localStorage 兜底），
       所以这一步放在 BRIDGE.ready 判断之前。 */
    restoreGlobal();
    if (!BRIDGE.ready) return;
    var v0 = BRIDGE.getVars('chat') || {}, v = {};
    Object.keys(v0).forEach(function (k) {
      if (CHAT_TO_GLOBAL[k] && GLOBAL_SEEN[CHAT_TO_GLOBAL[k]]) return;   // 全局已有新值，旧聊天里的不算
      v[k] = v0[k];
    });
    if (typeof v.toy_cfg_drive === 'string') S.drive = v.toy_cfg_drive;
    if (typeof v.toy_cfg_inject === 'boolean') S.inject = v.toy_cfg_inject;
    if (typeof v.toy_cfg_cd === 'number') S.cd = v.toy_cfg_cd;
    if (typeof v.toy_cfg_gain === 'number') S.gain = v.toy_cfg_gain;
    if (typeof v.toy_cfg_reset === 'boolean') S.resetOnPeak = v.toy_cfg_reset;
    if (typeof v.toy_cfg_hold === 'boolean') S.hold = v.toy_cfg_hold;
    if (typeof v.toy_cfg_dashrate === 'number') S.dashRate = clamp(v.toy_cfg_dashrate, 0.1, 1);
    if (typeof v.toy_cfg_recfreq === 'boolean') S.recFreq = v.toy_cfg_recfreq;
    if (typeof v.toy_cfg_freeze === 'boolean') S.freezeOnGen = v.toy_cfg_freeze;
    if (typeof v.toy_cfg_managewb === 'boolean') S.manageWb = v.toy_cfg_managewb;
    /* 本卡若已拔出清理，强制维持“未装配、未注入”状态，绝不被旧聊天存档翻回 */
    if (isCardOptOut()) {
      S.wbOpt = true;
      S.manageWb = false;
      S.inject = false;
    }
    if (v.toy_cfg_sendmode === 'slash' || v.toy_cfg_sendmode === 'generate') S.sendMode = v.toy_cfg_sendmode;
    if (v.toy_cfg_target === 'user' || v.toy_cfg_target === 'char' || v.toy_cfg_target === 'self') S.target = v.toy_cfg_target;
    if (typeof v.toy_cfg_holder === 'string') S.holder = v.toy_cfg_holder.trim().slice(0, 24);
    if (hasDev(v.toy_cfg_dev)) S.dev = v.toy_cfg_dev;
    if (v.toy_cfg_body === 'male' || v.toy_cfg_body === 'female') S.body = v.toy_cfg_body;
    // 老聊天里没有这个键，缺失时保持默认（直写），不改变已有存档的行为
    if (typeof v.toy_cfg_explicit === 'boolean') S.explicit = v.toy_cfg_explicit;
    if (typeof v.toy_cfg_begdocile === 'boolean') S.begDocile = v.toy_cfg_begdocile;
    /* 自动反应改成默认关闭。这里的迁移有点绕，值得说明：
       老存档里 auto 是 true，而它多半不是用户选的 —— 是旧默认值被顺手写进了存档。
       所以不能一律沿用，否则"改成默认关"对老用户等于没生效，而他们才是最该被省额度的。
       办法是记住"这个开关是从哪个版本开始由用户自己管的"（toy_cfg_autoset 存版本号）：
         · 标记缺失或早于 AUTO_DEFAULT_FROM → 存档里的值只是旧默认，丢掉，走新默认（关）；
         · 标记不早于它 → 用户在新规则下亲手设过，沿用。
       标记在首次运行时补写成本版号，之后不再变。 */
    var autoSetFrom = (typeof v.toy_cfg_autoset === 'string') ? v.toy_cfg_autoset : '';
    if (autoSetFrom && !newerThan(autoSetFrom, AUTO_DEFAULT_FROM)) {   // 按数字比：字符串比较到 1.13.100 会错
      S.autoTouched = true;
      if (typeof v.toy_cfg_auto === 'boolean') S.auto = v.toy_cfg_auto;
    } else {
      S.auto = false;         // 旧默认留下的值：不是用户选的，不认
      S.autoTouched = false;
      AUTO_SET_STAMP = VERSION;
    }
    // 三个输出开关原先没有持久化，每次重载都会弹回默认值，一并补上
    if (typeof v.toy_cfg_haptap === 'boolean') S.hapticTap = v.toy_cfg_haptap;
    if (typeof v.toy_cfg_hapfol === 'boolean') S.hapticFollow = v.toy_cfg_hapfol;
    if (typeof v.toy_cfg_audio === 'boolean') S.audio = v.toy_cfg_audio;
    if (typeof v.toy_cfg_mode === 'string' && modeExists(v.toy_cfg_mode)) S.mode = v.toy_cfg_mode;
    if (typeof v.toy_cfg_freq === 'number') S.freq = clamp(v.toy_cfg_freq, 1, 100);
    if (typeof v.toy_cfg_pow === 'number') S.pow = clamp(v.toy_cfg_pow, 1, 100);

    // 语音（VOC）。这些也是新键，老聊天里没有 —— 缺失一律保持默认（关），
    // 不动已有存档的行为；要开语音得自己到设置页开一次。
    if (VOICE_IDS.indexOf(v.toy_cfg_voice) >= 0) S.voice = v.toy_cfg_voice;
    if (typeof v.toy_cfg_voicevol === 'number') S.voiceVol = clamp(v.toy_cfg_voicevol, 0, 100);
    if (typeof v.toy_cfg_voiceauto === 'boolean') S.voiceAuto = v.toy_cfg_voiceauto;
    if (VOICE_SRC_ORDER.indexOf(v.toy_cfg_voicesrc) >= 0) S.voiceSrc = v.toy_cfg_voicesrc;
    if (typeof v.toy_cfg_warmset === 'boolean') S.warmTouched = v.toy_cfg_warmset;
    if (S.warmTouched && typeof v.toy_cfg_voicewarm === 'boolean') S.voiceWarm = v.toy_cfg_voicewarm;
    if (typeof v.toy_cfg_proxy === 'string') S.ttsProxy = v.toy_cfg_proxy;   // 已废弃键，同上
    // 传输方式与令牌。老聊天里的 'relay' 折算成 'direct'：那一档（本机转发）已经拆掉，
    // 折算成直连最安全 —— 用户想走作者中转，点一次开关就行。
    if (v.toy_cfg_transport === 'af') S.ttsTransport = 'af';
    else if (v.toy_cfg_transport === 'direct' || v.toy_cfg_transport === 'relay') S.ttsTransport = 'direct';
    if (typeof v.toy_cfg_ttskey === 'string') S.ttsKey = v.toy_cfg_ttskey;
    // 高级项：老聊天里没有，缺省保持标准 Fish 协议的行为
    if (typeof v.toy_cfg_modelhdr === 'string' && v.toy_cfg_modelhdr) S.ttsModelHdr = v.toy_cfg_modelhdr;
    if (typeof v.toy_cfg_reffield === 'string' && v.toy_cfg_reffield) S.ttsRefField = v.toy_cfg_reffield;
    if (typeof v.toy_cfg_nomodel === 'boolean') S.ttsNoModelHdr = v.toy_cfg_nomodel;
    if (typeof v.toy_cfg_extra === 'string') S.ttsExtraHdrs = v.toy_cfg_extra;
    if (['low', 'balanced', 'normal'].indexOf(v.toy_cfg_latency) >= 0) S.ttsLatency = v.toy_cfg_latency;
    /* 平台白名单以前写死成 ['fish','openai','custom']，漏了 minimax ——
       结果：选过 MiniMax 的人一换聊天，平台就被悄悄退回 Fish，音色与请求体全错。
       现在从 PLATFORMS 自己取键，加平台不用再记得改这里。 */
    if (Object.prototype.hasOwnProperty.call(PLATFORMS, v.toy_cfg_platform)) S.ttsPlatform = v.toy_cfg_platform;
    if (typeof v.toy_cfg_langboost === 'boolean') S.ttsLangBoost = v.toy_cfg_langboost;
    if (typeof v.toy_cfg_target_url === 'string') S.ttsTarget = v.toy_cfg_target_url;
    if (typeof v.toy_cfg_ttsvoice === 'string') S.ttsVoice = v.toy_cfg_ttsvoice;    // 旧存档里的 toy_cfg_ttsvoicet（调教音色）已废弃：音色合并成一套，读到了也不采用
    if (typeof v.toy_cfg_ttsmodel === 'string') S.ttsModel = v.toy_cfg_ttsmodel;
    if (typeof v.toy_cfg_ttsformat === 'string') S.ttsFormat = v.toy_cfg_ttsformat;
    if (typeof v.toy_cfg_ttsspeed === 'number') S.ttsSpeed = clamp(v.toy_cfg_ttsspeed, 0.5, 1.5);
    if (typeof v.toy_cfg_ttsauth === 'string') S.ttsAuth = v.toy_cfg_ttsauth;
  }

  /* =========================================================
   * 11. 酒馆事件监听
   * ======================================================= */
  var TAV_BOUND = [];
  function bindTav(evt, fn) {
    if (BRIDGE.on(evt, fn)) TAV_BOUND.push([evt, fn]);
  }
  function unbindTavernEvents() {
    for (var i = 0; i < TAV_BOUND.length; i++) {
      try { BRIDGE.off(TAV_BOUND[i][0], TAV_BOUND[i][1]); } catch (e) { /* noop */ }
    }
    TAV_BOUND = [];
  }
  function bindTavernEvents() {
    if (!BRIDGE.ready || TAV_BOUND.length) return;
    // 新楼层到达 = 这一轮生成结束了，先把冻结解掉。
    // 注意这里不再把正文搬进面板：面板现在只显示心声，而心声是随正文一起
    // 生成、随即被剥掉的（正文落库时已经不含 <TOY>），从楼层里捞不到。
    // 正文本身就在聊天记录里躺着，不需要面板再复述一遍。
    bindTav(EVT.MSG_RECEIVED, function () {
      markIdle();
    });
    // 生成状态：AI 在回复中时不要调用 /trigger，酒馆会直接拦掉
    bindTav(EVT.GEN_STARTED, markBusy);
    bindTav(EVT.GEN_ENDED, markIdle);
    bindTav(EVT.GEN_STOPPED, markIdle);      // 被停止按钮打断
    bindTav(EVT.JS_GEN_STARTED, markBusy);   // 面板内 generate()
    bindTav(EVT.JS_GEN_ENDED, markIdle);
    bindTav(EVT.CHAT_CHANGED, function () { location.reload(); });
  }

  /* =========================================================
   * 12. 启动
   * ======================================================= */
  function boot() {
    BRIDGE.probe();
    restore();
    buildModes();
    bindSettings();
    bindVoice();      // restore 之后再刷一次：读档的值要反映到语音设置界面上
    paintHold();      // 两个闸门的初始外观也要跟着读档的值走
    paintModeLocks();
    markDurChip();
    ['#freq', '#pow', '#dur'].forEach(function (s) {
      var el = $(s);
      el.value = s === '#freq' ? S.freq : (s === '#pow' ? S.pow : S.limit);
      paintSlider(el);
    });
    $('#modes').querySelectorAll('.mode').forEach(function (n) {
      n.classList.toggle('on', n.dataset.id === S.mode);
    });
    fitCanvas();
    ONWIN('resize', fitCanvas);
    ONWIN('orientationchange', function () { setTimeout(fitCanvas, 120); });

    // 全屏 / 窗口切换：窄屏本来是全屏，宽屏默认窗口，可手动切
    var shellEl = $('#shell'), sizeBtn = $('#btn-size'), fitSw = $('#s-fit'), FIT_KEY = 'toylink_fit_mode';
    if (shellEl) shellEl.dataset.view = 'device';
    var pvM = (!BRIDGE.ready && location && location.hash) ? location.hash.match(/preview=(minimal|sfx|device|pink|hypno)/) : null;
    if (pvM) S.uiTheme = pvM[1] === 'hypno' ? 'pink' : pvM[1];
    applyUiTheme(S.uiTheme, false);
    var tBtn = $('#btn-theme'), tPop = $('#theme-pop');
    if (tBtn && tPop) {
      tBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        HAP.tap(10);
        var open = tPop.hidden;
        tPop.hidden = !open;
        tBtn.classList.toggle('on', open);
        tBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      tPop.addEventListener('click', function (e) {
        var b = e.target.closest('[data-th]');
        if (!b || !b.dataset.th) return;
        e.stopPropagation();
        HAP.tap(14);
        applyUiTheme(b.dataset.th, true);
        closeThemePop();
      });
      if (shellEl) {
        shellEl.addEventListener('click', function (e) {
          if (tPop.hidden) return;
          if (tPop.contains(e.target) || tBtn.contains(e.target)) return;
          closeThemePop();
        });
      }
      ONWIN('keydown', function (e) {
        if (e.key === 'Escape' && !tPop.hidden) closeThemePop();
      });
    }
    var hBox = $('#hero-box');
    if (hBox) {
      var thDown = false, thLx = 0, thLy = 0;
      function thRubMove(e) {
        if (S.uiTheme === 'minimal') return;
        var rr = hBox.getBoundingClientRect();
        var x = clamp(e.clientX - rr.left, 0, rr.width);
        var y = clamp(e.clientY - rr.top, 0, rr.height);
        var dist = Math.hypot(x - thLx, y - thLy);
        thLx = x; thLy = y;
        TH_FX.rubHeat = clamp(TH_FX.rubHeat + Math.min(dist * 0.008, 0.14), 0, 1);
        wakeLoop();
        if (S.uiTheme === 'sfx') {
          var nowT = Date.now();
          if (nowT - TH_FX.lastRubSfx > 380) {
            TH_FX.lastRubSfx = nowT;
            var sr = $('#shell').getBoundingClientRect();
            thSpawnSfx('rub', clamp((e.clientX - sr.left) / sr.width * 100, 14, 86), clamp((e.clientY - sr.top) / sr.height * 100 - 3, 14, 52), 60);
          }
        }
      }
      hBox.addEventListener('pointerdown', function (e) {
        if (S.uiTheme === 'minimal') return;
        thDown = true; TH_FX.pressed = true;
        var rr = hBox.getBoundingClientRect();
        thLx = e.clientX - rr.left; thLy = e.clientY - rr.top;
        thRubMove(e);
        if (S.uiTheme === 'device' || S.uiTheme === 'pink') {
          TH_FX.devWaves.push({ r: 24, a: 0.78 });
          wakeLoop();
        }
      });
      hBox.addEventListener('pointermove', function (e) { if (thDown) thRubMove(e); });
      ONWIN('pointerup', function () { thDown = false; TH_FX.pressed = false; });
      ONWIN('pointercancel', function () { thDown = false; TH_FX.pressed = false; });
    }
    function applyFit(on) {
      shellEl.classList.toggle('fit', on);
      if (sizeBtn) sizeBtn.textContent = on ? '⤡' : '⤢';
      if (fitSw) fitSw.classList.toggle('on', on);
      setTimeout(fitCanvas, 60);
    }
    // 首开规则要和脚本版 layout() 的一致：没存过偏好时，窄屏（<860）默认全屏。
    // 以前这里默认 false，会把脚本版刚加上的 fit 摘掉——面板是满屏的、状态却是「窗口」，⤢ 要点两次才缩小。
    var fitOn = false;
    try {
      var fitSaved = localStorage.getItem(FIT_KEY);
      fitOn = fitSaved === null ? (viewport().w < 860) : fitSaved === '1';   // 构建版把这里换成酒馆页面的宽度
    } catch (e) { /* noop */ }
    applyFit(fitOn);
    // 顶栏 ⤢ 和设置页的「全屏」开关是同一个动作。手机上顶栏可能被系统状态栏盖住（2026-10-12 玩家反馈：
    // 满屏、退不出来），所以设置页里也放一个，底栏「设置」永远点得到。
    function toggleFit() {
      fitOn = !shellEl.classList.contains('fit');
      applyFit(fitOn);
      try { localStorage.setItem(FIT_KEY, fitOn ? '1' : '0'); } catch (e) { /* noop */ }
      toast(fitOn ? '全屏模式' : '窗口模式');
    }
    if (sizeBtn) sizeBtn.addEventListener('click', toggleFit);
    if (fitSw) fitSw.addEventListener('click', toggleFit);

    var dot = $('#dot'), txt = $('#conn-txt');
    if (BRIDGE.ready) {
      dot.classList.add('live');
      txt.textContent = '已连接酒馆';
      bindTavernEvents();
      if (!isCardOptOut()) syncVars(true);
      syncWorldbook(true, 'updateOnly', paintMountStatus);   // 只更新本卡已绑定的那本；未装配不新建不绑定
      paintMountStatus();
      $('#env-hint').textContent = '运行环境：酒馆助手 iframe，接口就绪。装置状态写进聊天变量，并作为系统提示注入给角色；回复走' +
        (S.drive === 'inner' ? '面板内生成' : '酒馆聊天') + '。';
    } else {
      dot.classList.add('demo');
      txt.textContent = '演示模式';
      $('#env-hint').textContent = '未检测到酒馆助手接口，当前为演示模式：界面、波形、触觉可用，角色回复由本地模板模拟。' +
        '把本文件作为前端界面载入酒馆助手后即可接入真实角色。';
      toast('演示模式：未检测到酒馆助手', 2600);
      paintMountStatus();
    }

    // 首次交互解锁音频
    var unlock = function () {
      if (S.audio) AUD.start();
      OFFWIN('touchstart', unlock);
      OFFWIN('click', unlock);
    };
    ONWIN('touchstart', unlock, { passive: true });
    ONWIN('click', unlock);

    // 页面隐藏时停输出，避免后台白震
    ONDOC('visibilitychange', function () {
      if (document.hidden) {
        HAP.kill();
        AUD.update(0, hz());
      }
    });
    var HB_TIMER = 0;
    function disposeInner() {
      if (HB_TIMER) { clearInterval(HB_TIMER); HB_TIMER = 0; }
      if (raf) { try { cancelAnimationFrame(raf); } catch (e) { /* noop */ } raf = 0; }
      if (BUSY_WATCH) { clearInterval(BUSY_WATCH); BUSY_WATCH = 0; }
      clearTimeout(BUSY_GUARD);
      clearTimeout(HOLD_GUARD);
      clearTimeout(PENDING_TIMER);
      clearTimeout(PEND_TIMER);
      clearTimeout(REACT_DEBOUNCE);
      clearTimeout(ACTION_EXPIRE);
      clearTimeout(PD_TIMER);
      clearTimeout(UNINSTALL_TIMER);
      try { unbindTavernEvents(); } catch (e) { /* noop */ }
      try { HAP.kill(); } catch (e) { /* noop */ }
      try { AUD.stop(); if (AUD.ctx) { AUD.ctx.close(); AUD.ctx = null; } } catch (e) { /* noop */ }
      try { VOC.close(); } catch (e) { /* noop */ }
    }
    if (typeof TK_API !== 'undefined' && TK_API) TK_API.disposeInner = disposeInner;

    ONWIN('pagehide', disposeInner);

    render();
    wakeLoop();
    HB_TIMER = setInterval(heartbeat, 50);   // rAF 被挂起时的兜底心跳；装置关着时自动降到 ~4Hz

    // 后台问一次有没有新版，不阻塞启动、失败也不影响使用
    /* 自更新：构建版由外层在启动最前跑过一次，这里不再重复 */

    var verEl = $('#ver-hint');
    if (verEl) verEl.textContent = 'TOY·LINK v' + VERSION + '（' + BUILD_DATE + '）';
    var brandVer = $('#brand-ver');
    if (brandVer) brandVer.textContent = 'v' + VERSION;

    // 兜底：某些环境里 iframe 晚于脚本就绪
    if (!BRIDGE.ready) {
      setTimeout(function () {
        if (BRIDGE.probe()) {
          $('#dot').classList.remove('demo');
          $('#dot').classList.add('live');
          $('#conn-txt').textContent = '已连接酒馆';
          restore(); bindSettings(); bindTavernEvents();
          if (!isCardOptOut()) syncVars(true);
          syncWorldbook(true, 'updateOnly', paintMountStatus);
          paintMountStatus();
          $('#env-hint').textContent = '运行环境：酒馆助手 iframe，接口就绪。';
        }
      }, 1200);
    }
  }

  /* =========================================================
   * 自更新
   *
   * 脚本库里存的本来就是「本体自己」。启动时问一次版本指针，发现比手上这个
   * 新，就把新本体写回脚本库 —— 下次启动直接跑新版，不再需要网络。
   *
   * 为什么是这个方案，而不是一行 `import '网址'`：
   *   · jsDelivr 给固定网址的响应头是 max-age=604800，浏览器缓存 7 天，
   *     purge 只清 CDN 那一层，够不着浏览器 → 热更新失效。
   *   · GitHub raw 缓存只有 5 分钟，但给的是 text/plain 加 nosniff，
   *     而 import 按规范要求 JavaScript 的 MIME，浏览器直接拒绝执行。
   * 两头都堵，所以只能自己拿 fetch 拉（fetch 不看 MIME），再写回脚本库。
   * 好处是更新过的本体落在本地，之后断网也照常跑。
   *
   * 只在酒馆助手脚本环境里生效；当前端卡加载时这些接口不存在，直接跳过。
   * ======================================================= */
  /* 指针也要多源：jsDelivr 会长时间缓存 version.txt 本身，只问它一家会把
     "缓存没翻页"误判成"没有新版"。顺序按"翻页最快"排，raw 放最后（可能被墙）。 */
  var UPD_POINTERS = [
    'https://fastly.jsdelivr.net/gh/fJForever/toy-link@main/version.txt',
    'https://cdn.jsdelivr.net/gh/fJForever/toy-link@main/version.txt',
    'https://raw.githubusercontent.com/fJForever/toy-link/main/version.txt'
  ];
  var UPD_BASES = [
    'https://cdn.jsdelivr.net/gh/fJForever/toy-link@main/dist/',
    'https://fastly.jsdelivr.net/gh/fJForever/toy-link@main/dist/',
    'https://raw.githubusercontent.com/fJForever/toy-link/main/dist/'
  ];

  // 脚本里这些是全局函数；导出到 TavernHelper 的也试一下，两边都探
  function thai(name) {
    try { if (typeof window[name] === 'function') return window[name]; } catch (e) { /* noop */ }
    try {
      if (typeof TavernHelper !== 'undefined' && TavernHelper && typeof TavernHelper[name] === 'function') {
        return TavernHelper[name].bind(TavernHelper);
      }
    } catch (e) { /* noop */ }
    return null;
  }

  function newerThan(mine, theirs) {
    var a = String(mine).split('.').map(Number);
    var b = String(theirs).split('.').map(Number);
    for (var i = 0; i < 3; i++) {
      var x = a[i] || 0, y = b[i] || 0;
      if (y > x) return true;
      if (y < x) return false;
    }
    return false;
  }

  function fetchText(url, ms) {
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
    return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  /* 认出"脚本库里哪一条是自己"。
     ① getScriptId() —— 接口是真的，但它只在脚本内可用，**不在脚本里调用会抛错**，
        所以必须包 try，不能拿"函数存不存在"当判断依据。
     ② 退一步用 getScriptName() 拿自己的名字去脚本树里对。名字可能被用户改过，
        所以再加一道"内容是本体那种长度"的确认；脚本库里本体只有一条，够用。 */
  function myHandles() {
    var ids = {}, names = {};
    var idFn = thai('getScriptId');
    if (idFn) { try { var s = idFn(); if (s) ids[s] = 1; } catch (e) { /* 不在脚本内，正常 */ } }
    var nmFn = thai('getScriptName');
    if (nmFn) { try { var n = nmFn(); if (n) names[n] = 1; } catch (e) { /* noop */ } }
    return { ids: ids, names: names, ok: Object.keys(ids).length > 0 || Object.keys(names).length > 0 };
  }

  function isMe(it, h) {
    if (!it) return false;
    if (h.ids[it.id]) return true;
    return !!(h.names[it.name] && String(it.content || '').length > 5000);
  }

  /* 把自己这个脚本的 content 换成新版本。
     逐个 scope 试，只在真的找到自己那条时才改，其余原样返回。 */
  function writeBackSelf(code, done) {
    var upd = thai('updateScriptTreesWith');
    var trees = thai('getScriptTrees');
    if (!upd || !trees) { done(false, '这个环境没有脚本管理接口'); return; }
    var h = myHandles();
    if (!h.ok) { done(false, '拿不到自己的脚本 id / 名称'); return; }

    /* 走一遍所有作用域，逐个问"我这条在不在里面"。
       用 getScriptTrees 判断、再整树写回，避免改到别的脚本。 */
    var scopes = ['global', 'preset', 'character'];
    var i = 0;
    (function nextScope() {
      if (i >= scopes.length) { done(false, '三个作用域里都没找到自己'); return; }
      var scope = scopes[i++];
      var hit = false;
      try {
        var list = trees({ type: scope }) || [];
        (function walk(a) {
          for (var k = 0; k < a.length; k++) {
            var it = a[k];
            if (!it) continue;
            if (it.type === 'folder' && it.scripts) walk(it.scripts);
            else if (isMe(it, h)) hit = true;
          }
        })(list);
      } catch (e) { /* 这个作用域不存在或没权限，换下一个 */ }
      if (!hit) { nextScope(); return; }

      try {
        upd(function (script_trees) {
          (function walk(a) {
            if (!a || !a.length) return;
            for (var k = 0; k < a.length; k++) {
              var it = a[k];
              if (!it) continue;
              if (it.type === 'folder' && it.scripts) walk(it.scripts);
              else if (isMe(it, h)) it.content = code;
            }
          })(script_trees);
          return script_trees;
        }, { type: scope });
        done(true, scope);
      } catch (e) { done(false, '写回 ' + scope + ' 失败'); }
    })();
  }

  function selfUpdate() {
    // 每次启动都自报一次版本，方便确认"我到底在跑哪一版"
    console.log('[TOY·LINK] v' + VERSION + ' 启动，检查更新…');
    // 不在脚本里（前端卡 / 演示模式）就没必要跑
    if (!thai('updateScriptTreesWith') || !thai('getScriptTrees')) {
      console.log('[TOY·LINK] 这个环境没有脚本库接口，跳过自更新（前端卡属正常）');
      return;
    }

    /* 指针文件也要逐个源试。
       踩过的坑：jsDelivr 对 version.txt 的响应头 max-age=604800，改完之后
       它还照旧发上一个版本号长达十几分钟。早先只在第一个源上取一次指针，
       于是"指针没翻页"被当成"没有新版"，后面两个已经翻页的源根本没机会问。
       现在谁先给出更新的版本号就用谁。 */
    var best = '';
    var pi = 0;
    (function nextPointer() {
      if (pi >= UPD_POINTERS.length) { afterPointer(); return; }
      var u = UPD_POINTERS[pi++];
      fetchText(u, 6000).then(function (txt) {
        var v = String(txt || '').trim();
        if (/^[0-9]+\.[0-9]+\.[0-9]+$/.test(v) && newerThan(best || '0.0.0', v)) best = v;
        // 已经拿到比手头这个新的了，不用再问别的源
        if (best && newerThan(VERSION, best)) { afterPointer(); return; }
        nextPointer();
      }, function (e) {
        console.log('[TOY·LINK] 指针源失败 ' + u + '：' + ((e && e.message) || e));
        nextPointer();
      });
    })();

    function afterPointer() {
      var remote = best;
      if (!remote) { console.log('[TOY·LINK] 拿不到版本指针，保持当前版本'); return; }
      if (!newerThan(VERSION, remote)) { console.log('[TOY·LINK] 已是最新（线上 ' + remote + '）'); return; }

      console.log('[TOY·LINK] 发现新版 ' + remote + '（当前 ' + VERSION + '），准备更新');
      var file = 'TOY-LINK-' + remote + '.js';
      var j = 0;
      (function tryNext() {
        if (j >= UPD_BASES.length) { console.log('[TOY·LINK] 所有源都不通，保持当前版本'); return; }
        var url = UPD_BASES[j++] + file;
        fetchText(url, 15000).then(function (code) {
          // 宁可停在当前版本，也不把半截内容写进用户的脚本库
          if (!code || code.length < 50000) throw new Error('内容异常 ' + (code ? code.length : 0) + ' 字符');
          /* 只看长度不够：运营商劫持页、门户登录页也能有 50KB，写进去脚本就永久变砖（连自更新都跑不了）。
             必须认得出是本体、版本号对得上，并且能编译。 */
          if (code.indexOf('function TOYLINK_BOOT') === -1 || code.indexOf("var VERSION = '" + remote + "'") === -1) {
            throw new Error('取到的不是 v' + remote + ' 本体');
          }
          try { new Function(code); } catch (e) {
            // 酒馆开了禁止 eval 的 CSP 时 new Function 本身就会被拦（EvalError），那不代表代码坏了：跳过这一步，靠上面两道认人
            var csp = (typeof EvalError !== 'undefined' && e instanceof EvalError) || /Content Security Policy|unsafe-eval/i.test(String((e && e.message) || e));
            if (!csp) throw new Error('v' + remote + ' 编译不过：' + ((e && e.message) || e));
          }
          writeBackSelf(code, function (ok, where) {
            if (ok) {
              console.log('[TOY·LINK] 已写入脚本库（' + where + '），刷新页面生效');
              try { toastr.info('TOY·LINK 已更新到 v' + remote + '，刷新页面生效', 'TOY·LINK'); } catch (e) { /* noop */ }
            } else {
              console.log('[TOY·LINK] 写回失败：' + where);
            }
          });
        }).catch(function (e) {   // 用 catch 而不是 then 的第二个参数：上面成功回调里抛的错也要接住、换下一个源
          console.log('[TOY·LINK] 源失败 ' + url + '：' + ((e && e.message) || e));
          tryNext();
        });
      })();
    }
  }

  if (document.readyState === 'loading') {
    ONDOC('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
  /* ==================== 同源逻辑结束 ==================== */

  /* ---------- 定位：悬浮窗 / 全屏 ----------
   * 全部用内联样式算，不走 CSS 媒体查询。
   * 默认悬浮窗：固定在视口一角、可拖动，酒馆其他地方照常点击与输入。
   */
  var sizeBtn = ROOT.querySelector("#btn-size");
  var FIT_KEY = "toylink_fit_mode", POS_KEY = "toylink_win_pos";

  /* 视口尺寸。这里必须层层兜底 —— 脚本跑在酒馆助手的 iframe 里，
     而 iframe 有可能是隐藏的（resolvePage 回落到 self 时）。隐藏 iframe 的
     innerWidth/clientWidth 都是 0，拿 0 去算布局会把面板定成 left=0;width=0：
     贴在左上角、内容一个点不到。宁可回落到一个保守的默认值，也不要 0。 */
  function viewport() {
    function pick() {
      for (var i = 0; i < arguments.length; i++) {
        var v = arguments[i];
        if (typeof v === "number" && isFinite(v) && v > 0) return v;
      }
      return 0;
    }
    var w = pick(WIN.innerWidth, DOC.documentElement && DOC.documentElement.clientWidth,
      (typeof window !== "undefined" ? window.innerWidth : 0),
      (typeof window !== "undefined" && window.document.documentElement)
        ? window.document.documentElement.clientWidth : 0)
      || 360;
    var h = pick(WIN.innerHeight, DOC.documentElement && DOC.documentElement.clientHeight,
      (typeof window !== "undefined" ? window.innerHeight : 0),
      (typeof window !== "undefined" && window.document.documentElement)
        ? window.document.documentElement.clientHeight : 0)
      || 640;
    return { w: w, h: h };
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } }

  var savedPos = (function () {
    var s = lsGet(POS_KEY);
    if (!s) return null;
    var a = s.split(",");
    if (a.length !== 2) return null;
    var x = parseFloat(a[0]), y = parseFloat(a[1]);
    if (!isFinite(x) || !isFinite(y)) return null;
    /* 明显不可用的旧记录直接丢掉：面板宽 280-368，x 落在 0-10 之间一定是当年
       用一个错的视口宽度算出来的（比如隐藏 iframe 的 0），留着就会永远贴左边。 */
    if (x < 12 && y < 12) return null;
    return { left: x, top: y };
  })();

  var layingOut = false;   // layout 末尾会广播 resize，而 layout 自己也挂在 resize 上：不设闸就无限递归（控制台成串的 Maximum call stack）
  function layout() {
    if (!shellEl || layingOut) return;
    layingOut = true;
    try { layoutInner(); } finally { layingOut = false; }
  }
  function layoutInner() {
    var vp = viewport();
    // 窄屏第一次打开默认全屏，之后听用户的
    if (lsGet(FIT_KEY) === null && vp.w < 860) shellEl.classList.add("fit");
    /* 视口小到放不下一个窗口时，宁可全屏也不摆一个宽度接近 0 的窗口 ——
       那样面板会贴在左边、里面的按钮全点不到，等于把整个界面废掉。
       只是这一次按全屏摆，不写进 FIT_KEY、也不改 fit 类：手机横屏一下高度不到 320，
       以前会把用户自己选的「窗口」永久改成全屏，而设置页的开关和 ⤢ 图标都不知道。 */
    var tooSmall = (vp.w < 300 || vp.h < 320);
    var full = shellEl.classList.contains("fit") || tooSmall;
    shellEl.style.position = "fixed";
    shellEl.style.pointerEvents = "auto";
    if (full) {
      shellEl.style.left = "0px"; shellEl.style.top = "0px";
      shellEl.style.right = "auto"; shellEl.style.bottom = "auto";
      shellEl.style.width = vp.w + "px";
      shellEl.style.height = vp.h + "px";
      shellEl.style.maxHeight = "none";
      shellEl.style.minHeight = "0px";
      shellEl.style.borderRadius = "0px";
      shellEl.style.border = "0";
      shellEl.style.boxShadow = "none";
    } else {
      var w = Math.max(280, Math.min(368, vp.w - 20));
      var h = Math.max(300, Math.min(Math.round(vp.h * 0.78), vp.h - 120, 640));
      shellEl.style.width = w + "px";
      shellEl.style.height = h + "px";
      shellEl.style.maxHeight = h + "px";
      shellEl.style.minHeight = "0px";   // 样式表里 #shell{min-height:100vh} 会压过上面的高度：手机上窗口模式底栏整排跑出屏幕
      shellEl.style.borderRadius = "20px";
      shellEl.style.border = "1px solid rgba(232,214,236,.10)";
      shellEl.style.boxShadow = "0 24px 70px rgba(0,0,0,.72)";
      /* 上一次拖到的位置只有在"当前视口下真的放得下"时才认。
         以前是一票否决：savedPos 存在就永远用它，于是窗口变宽之后
         面板还钉在当年那个左边的坐标上，看起来就是"贴在左边"。 */
      var maxL = vp.w - w - 4, maxT = vp.h - h - 4;
      var useSaved = !!savedPos && maxL >= 0 && maxT >= 0;
      var L, T;
      if (useSaved) {
        L = Math.min(Math.max(4, savedPos.left), maxL);
        T = Math.min(Math.max(4, savedPos.top), maxT);
        // 纠偏后的位置与记录差得多，说明那条记录已经过期，就地修掉
        if (Math.abs(L - savedPos.left) > 24 || Math.abs(T - savedPos.top) > 24) {
          savedPos = { left: L, top: T };
          lsSet(POS_KEY, L + "," + T);
        }
      } else {
        L = Math.max(8, vp.w - w - 18);
        T = Math.max(8, vp.h - h - 88);
      }
      shellEl.style.left = L + "px";
      shellEl.style.top = T + "px";
      shellEl.style.right = "auto";
      shellEl.style.bottom = "auto";
    }
    try { WIN.dispatchEvent(new Event("resize")); } catch (e) { /* noop */ }
  }

  /* ---------- 拖动窗身 ---------- */
  var bar = ROOT.querySelector(".bar");
  if (bar) {
    bar.style.cursor = "grab";
    bar.style.touchAction = "none";
    var dg = { on: false, ox: 0, oy: 0 };
    bar.addEventListener("pointerdown", function (e) {
      if (!shellEl || shellEl.classList.contains("fit")) return;
      if (e.target && e.target.closest && e.target.closest("button")) return;
      var r = shellEl.getBoundingClientRect();
      dg.on = true; dg.ox = e.clientX - r.left; dg.oy = e.clientY - r.top;
      bar.style.cursor = "grabbing";
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    });
    bar.addEventListener("pointermove", function (e) {
      if (!dg.on) return;
      var vp = viewport();
      var w = shellEl.offsetWidth, h = shellEl.offsetHeight;
      var L = Math.min(Math.max(4, e.clientX - dg.ox), Math.max(4, vp.w - w - 4));
      var T = Math.min(Math.max(4, e.clientY - dg.oy), Math.max(4, vp.h - h - 4));
      shellEl.style.left = L + "px";
      shellEl.style.top = T + "px";
      savedPos = { left: L, top: T };
      lsSet(POS_KEY, Math.round(L) + "," + Math.round(T));
    });
    var dgEnd = function () {
      if (!dg.on) return;
      dg.on = false;
      bar.style.cursor = "grab";
    };
    bar.addEventListener("pointerup", dgEnd);
    bar.addEventListener("pointercancel", dgEnd);
  }

  layout();
  ONWIN("resize", layout);
  ONWIN("orientationchange", function () { setTimeout(layout, 120); });
  if (sizeBtn) sizeBtn.addEventListener("click", function () { setTimeout(layout, 0); });
  var fitSw = ROOT.querySelector("#s-fit");   // 设置页的「全屏」开关和 ⤢ 是同一个动作，尺寸同样要重算
  if (fitSw) fitSw.addEventListener("click", function () { setTimeout(layout, 0); });

  /* ---------- 自助复位 ----------
   * 面板贴在角落、或者位置怎么都不对时，在浏览器控制台敲这一行即可：
   *     __TOYLINK__.resetLayout()
   * 它会清掉记下来的窗口位置和全屏偏好，然后按当前视口重算一次。
   * 之所以要留这个口子：位置是存在 localStorage 里的，一旦存进一个坏值，
   * 光刷新页面是出不来的 —— 用户会被锁在一个自己修不好的状态里。 */
  TK_API.resetLayout = function () {
    try { localStorage.removeItem(POS_KEY); } catch (e) { /* noop */ }
    try { localStorage.removeItem(FIT_KEY); } catch (e) { /* noop */ }
    savedPos = null;
    var vp = viewport();
    if (vp.w < 300 || vp.h < 320) shellEl.classList.add("fit");
    else shellEl.classList.remove("fit");
    layout();
    console.log("[TOY·LINK] 已复位布局：view " + vp.w + "x" + vp.h
      + " | fit=" + shellEl.classList.contains("fit")
      + " | left=" + (shellEl.style.left || "auto"));
    return "已复位";
  };

  /* ---------- 开合 ---------- */
  // 同一次会话里记住上次的收起状态，避免切聊天就又弹一脸
  /* 这几样（opened / apply / open / collapse / toggle / 收起按钮）已经在函数开头
     定义并绑定过了 —— 那里是"必须最先跑通"的一段，别在这里重复定义：
     重复声明会让后面这份覆盖前面那份，等于把最早的保险拆掉。 */
  tkBind(toggle);   // 点按开合，拖动吸边

  // 装置运行时的动态由悬浮球自己的循环直接读 S（见 TOY_BALL_RUNTIME），这里不用再轮询面板

  var btnOff = null;
  var inst = {
    version: "2.2.1",
    frameWin: window,
    host: host, root: root, ball: ball, page: PAGE,
    resetLayout: TK_API.resetLayout,   // 面板位置不对劲时，控制台敲 __TOYLINK__.resetLayout()
    open: open, collapse: collapse, toggle: toggle,
    /* 面板里的运行日志。手机上没有控制台，语音出问题时这份日志就是唯一的现场。
       走一层 window 而不是直接引用闭包里的 VOC —— 闭包引用在宿主里未必解析得到。 */
    logText: function () { try { return WIN.__toylink_log.logText(); } catch (e) { return "(日志取不到: " + e.message + ")"; } },
    logCount: function () { try { return WIN.__toylink_log.logCount(); } catch (e) { return 0; } },
    stop: function () {
      if (stopped) return;
      stopped = true;
      try { if (NAV.vibrate) NAV.vibrate(0); } catch (e) { /* noop */ }
      try { if (btnOff) { btnOff(); btnOff = null; } } catch (e) { /* noop */ }
      try { if (TK_API && TK_API.disposeInner) TK_API.disposeInner(); } catch (e) { /* noop */ }
      try { tkDispose(); } catch (e) { /* noop */ }
      try { OFFALL(); } catch (e) { /* noop */ }
      /* 只摘除本实例自己的节点，不按全局 ID 误杀已经接管的新实例 */
      try { if (host && host.parentNode) host.parentNode.removeChild(host); } catch (e) { /* noop */ }
      try { if (ball && ball.parentNode) ball.parentNode.removeChild(ball); } catch (e) { /* noop */ }
      try { if (tkStyle && tkStyle.parentNode) tkStyle.parentNode.removeChild(tkStyle); } catch (e) { /* noop */ }
      try { if (WIN.__TOYLINK__ === inst) WIN.__TOYLINK__ = null; } catch (e) { /* noop */ }
      if (window.__TOYLINK__ === inst) window.__TOYLINK__ = null;
    }
  };
  window.__TOYLINK__ = inst;
  try { WIN.__TOYLINK__ = inst; } catch (e) { /* noop */ }

  /* ---------- 脚本按钮 ----------
   * 点击事件的通道是 getButtonEvent(name) 返回的事件类型，
   * 不能用 eventOnButton（那是脚本设置里的按键绑定）。
   */
  function pickApi(name) {
    try { if (typeof window[name] === "function") return window[name]; } catch (e) { /* noop */ }
    try {
      if (typeof TavernHelper !== "undefined" && TavernHelper && typeof TavernHelper[name] === "function") {
        return TavernHelper[name].bind(TavernHelper);
      }
    } catch (e) { /* noop */ }
    try {
      var p = window.parent;
      if (p && p !== window && p.TavernHelper && typeof p.TavernHelper[name] === "function") {
        return p.TavernHelper[name].bind(p.TavernHelper);
      }
    } catch (e) { /* noop */ }
    return null;
  }

  try {
    var rsb = pickApi("replaceScriptButtons");
    if (rsb) { rsb([{ name: "TOY·LINK 控制器", visible: true }]); TK_API.btnOk = true; }

    var eon = pickApi("eventOn");
    var erl = pickApi("eventRemoveListener");
    var gbe = pickApi("getButtonEvent");
    if (eon && gbe) {
      var btnEv = gbe("TOY·LINK 控制器");
      var btnHandler = function () { open(); };
      eon(btnEv, btnHandler);
      btnOff = function () { if (erl) erl(btnEv, btnHandler); };
    } else {
      // 极老版本没有 getButtonEvent 时留个念想
      var eob = pickApi("eventOnButton");
      if (eob) eob("TOY·LINK 控制器", function () { open(); });
    }
  } catch (e) {
    console.log("[TOY·LINK] 脚本按钮注册失败：", e);
  }
  if (!TK_API.btnOk) tkPref.hidden = false;   // 没按钮的环境里，球是唯一的门，不许藏

  /* ---------- 卸载清理 ---------- */
  var bye = function () {
    try { if (NAV.vibrate) NAV.vibrate(0); } catch (e) { /* noop */ }
    inst.stop();
  };
  ONWIN("pagehide", bye);
  try { window.addEventListener("unload", bye); } catch (e) { /* noop */ }

  apply();
  try { WIN.__toylink_ready = true; } catch (e) { /* noop */ }   // 走到这里才算启动完成

  console.log("[TOY·LINK] 已挂载到 " + (PAGE.via === "self" ? "脚本自身 iframe（未找到酒馆页面，界面可能不可见）" : "酒馆页面 via " + PAGE.via));
  setTimeout(function () {
    try {
      var hb = host.getBoundingClientRect();
      var sb = ROOT.querySelector("#shell").getBoundingClientRect();
      var dr = ROOT.querySelector("#v-device").getBoundingClientRect();
      var rg = ROOT.querySelector(".ring").getBoundingClientRect();
      console.log("[TOY·LINK] 尺寸 host " + Math.round(hb.width) + "x" + Math.round(hb.height)
        + " | shell " + Math.round(sb.width) + "x" + Math.round(sb.height)
        + " | stage " + Math.round(dr.width) + "x" + Math.round(dr.height)
        + " | ring " + Math.round(rg.width) + "x" + Math.round(rg.height)
        + " | dpr " + (WIN.devicePixelRatio || 1));
      /* 这一行是给"面板贴在左边 / 点不到"这类问题准备的：
         view 用的是算出来那个视口，shell 是最终落到页面上的大小。
         两个数对不上、或者 shell 宽度接近 0，看这行就知道卡在哪一步。 */
      var vpv = viewport();
      console.log("[TOY·LINK] 布局 view " + vpv.w + "x" + vpv.h
        + " | fit=" + shellEl.classList.contains("fit")
        + " | left=" + (shellEl.style.left || "auto")
        + " | 定位来源=" + (shellEl.style.left ? "内联（layout 算出来的）" : "CSS")
        + " | via=" + PAGE.via);
    } catch (e) { /* noop */ }
  }, 400);
}

// 酒馆页面可能尚未就绪
try {
  if (typeof $ === "function") { $(function () { TOYLINK_BOOT(); }); } else { TOYLINK_BOOT(); }
} catch (e) {
  console.error("[TOY·LINK] 启动失败，面板不会工作：", e);
}
/* 兜底自检：boot 若是半途抛错，面板会"看得见、全点不动"，
   而控制台里往往只有一行容易漏掉的红字。这里明确报出来。
   （外层 try/catch 抓不到 $(fn) 里的错误 —— jQuery 是异步调用的。） */
setTimeout(function () {
  if (!window.__TOYLINK__) {
    console.error("[TOY·LINK] 启动流程没有完成：window.__TOYLINK__ 不存在 —— "
      + "面板虽然可能已经画出来，但按钮全是死的。请把控制台里 TOY·LINK 相关的报错发出来。");
  }
}, 3000);

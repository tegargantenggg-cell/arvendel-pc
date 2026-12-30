const { app, BaseWindow, WebContentsView, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const N = 4, URL_GAME = 'https://arvendel.online/', SIDE = 360;
// bot tetap jalan walau jendela diperkecil, dan WebGL tetap hidup di VPS tanpa GPU
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('autoplay-policy', 'document-user-activation-required');

let win, dash, cfgFile;
let view = 0;               // 0..3 = satu akun, 'grid' = empat akun, 'off' = tidak digambar
const games = Array(N).fill(null);
const status = Array.from({ length: N }, () => ({}));
let cfg = { open: [] };

const saveCfg = () => { try { fs.writeFileSync(cfgFile, JSON.stringify(cfg)); } catch (e) {} };
const shown = i => view === 'grid' || view === i;
const push = () => { if (dash && !dash.webContents.isDestroyed()) dash.webContents.send('state', { status, view, open: games.map(Boolean) }); };

function patch(js, i) {
  const at = js.lastIndexOf('boot().catch');
  if (at < 0) { status[i] = { status: 'Game berubah, bot tidak bisa dipasang' }; return js; }
  const bot = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8').replace(/__ACC__/g, String(i));
  js = js.slice(0, at) + bot + '\n' + js.slice(at);
  return js
    .split('if(!bg)draw()').join('if(!bg&&!window.__nodraw)draw()')
    .split('const mf=Engine.max_fps;').join('const mf=window.__nodraw?20:(window.__fps||Engine.max_fps);')
    .split('!MAIN.auto_on)').join('!(MAIN.auto_on||window.__botOn))');
}

async function hook(wc, i) {
  const dbg = wc.debugger;
  dbg.attach('1.3');
  dbg.on('message', async (_e, method, p) => {
    if (method !== 'Fetch.requestPaused') return;
    try {
      if (p.responseStatusCode !== 200) return await dbg.sendCommand('Fetch.continueRequest', { requestId: p.requestId });
      const r = await dbg.sendCommand('Fetch.getResponseBody', { requestId: p.requestId });
      const js = Buffer.from(r.body, r.base64Encoded ? 'base64' : 'utf8').toString('utf8');
      await dbg.sendCommand('Fetch.fulfillRequest', {
        requestId: p.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'application/javascript; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }],
        body: Buffer.from(patch(js, i), 'utf8').toString('base64')
      });
    } catch (e) {
      status[i] = { status: 'Gagal memasang bot, tekan Muat ulang' };
      dbg.sendCommand('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    }
  });
  await dbg.sendCommand('Network.enable');
  await dbg.sendCommand('Network.setCacheDisabled', { cacheDisabled: true });
  await dbg.sendCommand('Fetch.enable', { patterns: [{ urlPattern: '*/game.js*', requestStage: 'Response' }] });
}

async function create(i) {
  if (games[i]) return;
  const v = new WebContentsView({
    webPreferences: { partition: 'persist:akun' + (i + 1), preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false }
  });
  games[i] = v;
  v.setBackgroundColor('#000000');
  win.contentView.addChildView(v, 0);
  const wc = v.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('did-finish-load', () => layout());
  if (!cfg.open.includes(i)) { cfg.open.push(i); saveCfg(); }
  layout();
  try {
    await wc.loadURL('about:blank');
    await hook(wc, i);
    await wc.loadURL(URL_GAME);
  } catch (e) { status[i] = { status: 'Gagal membuka arvendel.online, tekan Muat ulang' }; }
}

function close(i) {
  const v = games[i];
  if (!v) return;
  games[i] = null;
  status[i] = {};
  win.contentView.removeChildView(v);
  v.webContents.close();
  cfg.open = cfg.open.filter(x => x !== i);
  saveCfg();
}

function layout() {
  if (!win) return;
  const { width, height } = win.getContentBounds();
  dash.setBounds({ x: 0, y: 0, width: view === 'off' ? width : SIDE, height });
  const w = Math.max(0, width - SIDE), hw = Math.floor(w / 2), hh = Math.floor(height / 2);
  games.forEach((v, i) => {
    if (!v) return;
    v.setBounds(view === 'grid'
      ? { x: SIDE + (i % 2) * hw, y: Math.floor(i / 2) * hh, width: hw - 1, height: hh - 1 }
      : { x: SIDE, y: 0, width: w, height });
    v.webContents.executeJavaScript('window.__nodraw=' + !shown(i)).catch(() => {});
  });
  // akun yang dipilih ditaruh paling atas; mode tanpa gambar menutup semua dengan dash
  if (view === 'off') win.contentView.addChildView(dash);
  else if (typeof view === 'number' && games[view]) win.contentView.addChildView(games[view]);
}

const idx = e => games.findIndex(v => v && v.webContents === e.sender);
ipcMain.on('report', (e, j) => { const i = idx(e); if (i >= 0) try { status[i] = JSON.parse(j); } catch (x) {} });
ipcMain.on('nodraw', e => { const i = idx(e); e.returnValue = i >= 0 && !shown(i); });

ipcMain.on('dash', (e, action, a, b, c) => {
  if (e.sender !== dash.webContents) return;
  if (action === 'view') { view = a; if (typeof a === 'number') create(a); layout(); }
  else if (action === 'open') create(a);
  else if (action === 'openall') for (let i = 0; i < N; i++) create(i);
  else if (action === 'close') close(a);
  else if (action === 'reload') { if (games[a]) games[a].webContents.reload(); else create(a); }
  else if (action === 'cmd' && games[a]) {
    games[a].webContents.executeJavaScript(`window.__bot&&window.__bot.cmd(${JSON.stringify(b)},${JSON.stringify(c)})`).catch(() => {});
  }
  push();
});

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  cfgFile = path.join(app.getPath('userData'), 'cfg.json');
  try { cfg = Object.assign(cfg, JSON.parse(fs.readFileSync(cfgFile, 'utf8'))); } catch (e) {}
  win = new BaseWindow({ width: 1360, height: 768, minWidth: 1000, minHeight: 600, title: 'Arvendel 4 Akun', backgroundColor: '#12151c' });
  dash = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.contentView.addChildView(dash);
  dash.webContents.loadFile(path.join(__dirname, 'dash.html'));
  win.on('resize', layout);
  win.on('closed', () => app.quit());
  app.on('second-instance', () => { win.restore(); win.focus(); });
  win.maximize();
  layout();
  cfg.open.slice().forEach(create);
  setInterval(push, 800);
});

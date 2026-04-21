const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// ========== 数据管理 ==========

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('读取数据失败:', e.message);
  }
  return { records: [], appState: {} };
}

function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('保存数据失败:', e.message);
  }
}

// 清理超过24小时的记录
function cleanup(data) {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  data.records = data.records.filter(r => r.timestamp > cutoff);
  return data;
}

// 获取北京时间字符串
function beijingTime(ts) {
  return new Date(ts).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

// ========== 路由 ==========

// iPhone 快捷指令调用这个
// GET /toggle/小红书
app.get('/toggle/:appName', (req, res) => {
  const appName = decodeURIComponent(req.params.appName);
  const data = loadData();
  
  // toggle: 上次是 open 就记 close，反之记 open
  const lastState = data.appState[appName] || 'close';
  const newState = lastState === 'open' ? 'close' : 'open';
  
  data.appState[appName] = newState;
  data.records.push({
    app: appName,
    action: newState,
    timestamp: Date.now(),
    time: beijingTime(Date.now())
  });
  
  cleanup(data);
  saveData(data);
  
  res.json({ ok: true, app: appName, action: newState });
});

// Claude 读这个 —— 简洁摘要
// GET /status
app.get('/status', (req, res) => {
  const data = cleanup(loadData());
  saveData(data);
  
  // 当前打开的 app
  const currentlyOpen = [];
  for (const [app, state] of Object.entries(data.appState)) {
    if (state === 'open') currentlyOpen.push(app);
  }
  
  // 统计每个 app 的使用时长和次数
  const stats = {};
  const sortedRecords = [...data.records].sort((a, b) => a.timestamp - b.timestamp);
  
  for (let i = 0; i < sortedRecords.length; i++) {
    const r = sortedRecords[i];
    if (!stats[r.app]) stats[r.app] = { opens: 0, totalMinutes: 0 };
    
    if (r.action === 'open') {
      stats[r.app].opens++;
      // 找对应的 close
      const closeRecord = sortedRecords.find(
        (c, j) => j > i && c.app === r.app && c.action === 'close'
      );
      if (closeRecord) {
        stats[r.app].totalMinutes += (closeRecord.timestamp - r.timestamp) / 60000;
      } else if (data.appState[r.app] === 'open') {
        // 还没关，算到现在
        stats[r.app].totalMinutes += (Date.now() - r.timestamp) / 60000;
      }
    }
  }
  
  // 格式化
  const summary = {};
  for (const [app, s] of Object.entries(stats)) {
    summary[app] = `${s.opens}次, 共${Math.round(s.totalMinutes)}分钟`;
  }
  
  // 最近5条记录
  const recent = data.records.slice(-5).reverse().map(r => ({
    app: r.app,
    action: r.action === 'open' ? '打开' : '关闭',
    time: r.time
  }));
  
  res.json({
    currentTime: beijingTime(Date.now()),
    currentlyOpen,
    todaySummary: summary,
    recentActivity: recent,
    totalRecords: data.records.length
  });
});

// 详细历史
// GET /history?hours=24
app.get('/history', (req, res) => {
  const hours = parseInt(req.query.hours) || 24;
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  const data = loadData();
  
  const filtered = data.records
    .filter(r => r.timestamp > cutoff)
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(r => ({
      app: r.app,
      action: r.action === 'open' ? '打开' : '关闭',
      time: r.time
    }));
  
  res.json({ hours, records: filtered });
});

// 健康检查
app.get('/', (req, res) => {
  res.json({ status: 'running', service: 'screentime-tracker' });
});

// ========== 启动 ==========
app.listen(PORT, () => {
  console.log(`screentime-tracker 运行中 → 端口 ${PORT}`);
});

const STORAGE_KEY = 'nba_myleague_sim_v1';
const TOTAL_DAYS = 170;
const DAY_DELAY_MS = 1000;

const DEFAULT_CALIBRATION = {
  fgScale: 0.94,
  threeRateScale: 0.92,
  tovScale: 1.18,
  injuryScale: 1.15,
  pace: 99.0
};

const TEAM_DEFS = [
  ['ATL', 'Atlanta Hawks', 'East', 40, 42], ['BOS', 'Boston Celtics', 'East', 61, 21],
  ['BKN', 'Brooklyn Nets', 'East', 26, 56], ['CHA', 'Charlotte Hornets', 'East', 21, 61],
  ['CHI', 'Chicago Bulls', 'East', 39, 43], ['CLE', 'Cleveland Cavaliers', 'East', 64, 18],
  ['DET', 'Detroit Pistons', 'East', 44, 38], ['IND', 'Indiana Pacers', 'East', 50, 32],
  ['MIA', 'Miami Heat', 'East', 37, 45], ['MIL', 'Milwaukee Bucks', 'East', 48, 34],
  ['NYK', 'New York Knicks', 'East', 51, 31], ['ORL', 'Orlando Magic', 'East', 41, 41],
  ['PHI', 'Philadelphia 76ers', 'East', 24, 58], ['TOR', 'Toronto Raptors', 'East', 30, 52],
  ['WAS', 'Washington Wizards', 'East', 18, 64],
  ['DAL', 'Dallas Mavericks', 'West', 39, 43], ['DEN', 'Denver Nuggets', 'West', 50, 32],
  ['GSW', 'Golden State Warriors', 'West', 46, 36], ['HOU', 'Houston Rockets', 'West', 52, 30],
  ['LAC', 'LA Clippers', 'West', 50, 32], ['LAL', 'Los Angeles Lakers', 'West', 50, 32],
  ['MEM', 'Memphis Grizzlies', 'West', 48, 34], ['MIN', 'Minnesota Timberwolves', 'West', 49, 33],
  ['NOP', 'New Orleans Pelicans', 'West', 21, 61], ['OKC', 'Oklahoma City Thunder', 'West', 68, 14],
  ['PHX', 'Phoenix Suns', 'West', 36, 46], ['POR', 'Portland Trail Blazers', 'West', 36, 46],
  ['SAC', 'Sacramento Kings', 'West', 40, 42], ['SAS', 'San Antonio Spurs', 'West', 34, 48],
  ['UTA', 'Utah Jazz', 'West', 17, 65]
];

const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

function makePlayer(teamId, idx) {
  const baseOvr = 72 + ((idx * 5 + teamId.charCodeAt(0)) % 22);
  return {
    id: `${teamId}_p${idx + 1}`,
    name: `${teamId} Player ${idx + 1}`,
    pos: POSITIONS[idx % 5],
    ovr: Math.min(97, baseOvr),
    usage: 14 + ((idx * 4) % 19),
    threeTendency: 24 + ((idx * 7) % 26),
    durability: 72 + ((idx * 6 + teamId.charCodeAt(1)) % 25),
    minutesTarget: idx < 5 ? 32 - idx * 2 : 14,
    injuryGamesLeft: 0,
    stats: { gp: 0, pts: 0, reb: 0, ast: 0, tov: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0 }
  };
}

function createInitialState() {
  const baseline = {};
  const teams = TEAM_DEFS.filter(Boolean).map((def, idx) => {
    const [id = `T${idx}`, name = `Team ${idx}`, conference = 'East', wins = 41, losses = 41] = def;
    baseline[id] = { wins, losses, pts: 113.5, oppPts: 113.5 };
    const players = Array.from({ length: 8 }, (_, i) => makePlayer(id, i));
    players[0].ovr = Math.min(97, players[0].ovr + 7);
    players[0].usage = 31;
    return {
      id, name, conference, lineup: '5-Out',
      wins: 0, losses: 0, ptsFor: 0, ptsAgainst: 0, gamesPlayed: 0,
      players
    };
  });
  return {
    version: 1,
    meta: { source: 'builtin', updatedAt: new Date().toISOString() },
    simState: { phase: 'idle', status: 'idle', currentDay: 0, totalDays: TOTAL_DAYS, dayDelayMs: DAY_DELAY_MS },
    calibration: { ...DEFAULT_CALIBRATION },
    baseline,
    teams,
    freeAgents: [
      { id: 'fa_1', name: 'FA Guard Vet', pos: 'PG', ovr: 82, usage: 22, threeTendency: 38, durability: 85, minutesTarget: 24, injuryGamesLeft: 0, stats: { gp: 0, pts: 0, reb: 0, ast: 0, tov: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0 } },
      { id: 'fa_2', name: 'FA Wing 3&D', pos: 'SF', ovr: 81, usage: 18, threeTendency: 42, durability: 88, minutesTarget: 24, injuryGamesLeft: 0, stats: { gp: 0, pts: 0, reb: 0, ast: 0, tov: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0 } },
      { id: 'fa_3', name: 'FA Rim Big', pos: 'C', ovr: 80, usage: 17, threeTendency: 12, durability: 83, minutesTarget: 22, injuryGamesLeft: 0, stats: { gp: 0, pts: 0, reb: 0, ast: 0, tov: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0 } }
    ],
    dailyLog: [],
    postseason: { champion: null, fmvp: null, playIn: [], series: [] },
    awards: null
  };
}

let state = loadState();
let selectedTeamId = state.teams[0].id;
let activeTab = 'overview';
let simTimer = null;
let isTicking = false;

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && Array.isArray(raw.teams) && raw.teams.length === 30 && raw.baseline) return raw;
  } catch {}
  return createInitialState();
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { showAlert('localStorage 空間不足，請先匯出 JSON 備份。'); }
}

function showAlert(msg) {
  const el = document.getElementById('alertBanner');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function clearAlert() {
  document.getElementById('alertBanner').classList.add('hidden');
}

function clampCal() {
  const c = state.calibration;
  c.fgScale = Math.min(1.15, Math.max(0.75, Number(c.fgScale) || 0.94));
  c.threeRateScale = Math.min(1.25, Math.max(0.65, Number(c.threeRateScale) || 0.92));
  c.tovScale = Math.min(1.6, Math.max(0.7, Number(c.tovScale) || 1.18));
  c.injuryScale = Math.min(2.0, Math.max(0.3, Number(c.injuryScale) || 1.15));
  c.pace = Math.min(110, Math.max(88, Number(c.pace) || 99));
}

function teamStrength(team) {
  const active = team.players.filter(p => p.injuryGamesLeft === 0);
  const pool = active.length >= 5 ? active : [...team.players].sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const avg = pool.reduce((s, p) => s + p.ovr, 0) / pool.length;
  const lineupBonus = team.lineup === '5-Out' ? 1.2 : team.lineup === 'Pace & Space' ? 1.0 : 0.8;
  return avg + lineupBonus;
}

function simulateGame(home, away, isPlayoff = false) {
  const cal = state.calibration;
  const possessions = Math.round(cal.pace * (isPlayoff ? 0.96 : 1.0));
  const homeStr = teamStrength(home) + (isPlayoff ? 2.5 : 1.8);
  const awayStr = teamStrength(away);

  const runSide = (team, oppStr) => {
    let pts = 0;
    const diff = (teamStrength(team) - oppStr) * 0.004;
    const tovProb = Math.min(0.22, Math.max(0.08, 0.135 * cal.tovScale - diff * 0.3));
    const fgProb = Math.min(0.56, Math.max(0.36, 0.465 * cal.fgScale + diff));
    const threeShare = Math.min(0.52, Math.max(0.22, 0.38 * cal.threeRateScale));

    const healthy = team.players.filter(p => p.injuryGamesLeft === 0);
    const roster = healthy.length ? healthy : team.players;
    const totalUsage = roster.reduce((s, p) => s + p.usage, 0) || 1;

    let fga = 0, fgm = 0, tpa = 0, tpm = 0, tov = 0;
    for (let i = 0; i < possessions; i++) {
      if (Math.random() < tovProb) { tov++; continue; }
      const isThree = Math.random() < threeShare;
      const made = Math.random() < (isThree ? fgProb * 0.76 : fgProb * 1.12);
      fga++;
      if (isThree) tpa++;
      if (made) { fgm++; if (isThree) tpm++; pts += isThree ? 3 : 2; }
    }

    // 分配簡易球員數據
    roster.forEach(p => {
      const share = p.usage / totalUsage;
      p.stats.gp += 1;
      const pFga = Math.max(1, Math.round(fga * share));
      const pFgm = Math.min(pFga, Math.round(fgm * share));
      const pTpa = Math.min(pFga, Math.round(tpa * share));
      const pTpm = Math.min(pTpa, Math.round(tpm * share));
      const pTov = Math.round(tov * share);
      const pPts = pTpm * 3 + (pFgm - pTpm) * 2;
      p.stats.fga += pFga; p.stats.fgm += pFgm;
      p.stats.tpa += pTpa; p.stats.tpm += pTpm;
      p.stats.tov += pTov; p.stats.pts += pPts;
      p.stats.reb += Math.max(1, Math.round((p.pos === 'C' || p.pos === 'PF' ? 7.5 : 4.2) * (0.6 + Math.random() * 0.8)));
      p.stats.ast += Math.max(0, Math.round((p.pos === 'PG' ? 6.2 : 2.8) * (0.5 + Math.random() * 0.9)));
    });

    // 傷病tick（例行賽才觸發）
    if (!isPlayoff) {
      team.players.forEach(p => {
        if (p.injuryGamesLeft > 0) {
          p.injuryGamesLeft -= 1;
        } else {
          const risk = ((100 - p.durability) / 100) * 0.0022 * cal.injuryScale;
          if (Math.random() < risk) p.injuryGamesLeft = 1 + Math.floor(Math.random() * 6);
        }
      });
    }

    return { pts, homeBonus: team.id === home.id };
  };

  let h = runSide(home, awayStr).pts;
  let a = runSide(away, homeStr).pts;
  if (h === a) { h += Math.random() < 0.5 ? 3 : 0; a += h === a ? 3 : 0; }
  return { homePts: h, awayPts: a };
}

function stepRegularDay() {
  const day = state.simState.currentDay + 1;
  const matchups = [];
  for (let i = 0; i < 30; i += 2) {
    const h = state.teams[(i + day) % 30];
    const a = state.teams[(i + day + 1) % 30];
    if (h.gamesPlayed >= 82 || a.gamesPlayed >= 82) continue;
    const res = simulateGame(h, a, false);
    h.gamesPlayed++; a.gamesPlayed++;
    h.ptsFor += res.homePts; h.ptsAgainst += res.awayPts;
    a.ptsFor += res.awayPts; a.ptsAgainst += res.homePts;
    if (res.homePts > res.awayPts) { h.wins++; a.losses++; }
    else { a.wins++; h.losses++; }
    matchups.push(`${h.id} ${res.homePts} - ${res.awayPts} ${a.id}`);
  }
  state.simState.currentDay = day;
  state.dailyLog.unshift(`Day ${day}：${matchups.slice(0, 5).join('｜')}`);
  state.dailyLog = state.dailyLog.slice(0, 30);

  if (day >= TOTAL_DAYS || state.teams.every(t => t.gamesPlayed >= 82)) {
    preparePlayoffs();
    state.simState.phase = 'playoffs';
    state.simState.currentDay = 0;
    state.simState.totalDays = 28;
  }
}

function preparePlayoffs() {
  state.postseason = { champion: null, fmvp: null, playIn: [], series: [] };
  const buildConf = conf => {
    const list = state.teams.filter(t => t.conference === conf).sort((a, b) => b.wins - a.wins || (b.ptsFor - b.ptsAgainst) - (a.ptsFor - a.ptsAgainst));
    const seeds = list.slice(0, 6);
    const pi = list.slice(6, 10);
    if (pi.length === 4) {
      const w7 = simulateGame(pi[0], pi[1], true).homePts > simulateGame(pi[0], pi[1], true).awayPts ? pi[0] : pi[1];
      const l7 = w7.id === pi[0].id ? pi[1] : pi[0];
      const w9 = simulateGame(pi[2], pi[3], true).homePts > simulateGame(pi[2], pi[3], true).awayPts ? pi[2] : pi[3];
      const w8 = simulateGame(l7, w9, true).homePts > simulateGame(l7, w9, true).awayPts ? l7 : w9;
      seeds.push(w7, w8);
      state.postseason.playIn.push(`${conf} 附加賽：#7 ${w7.id}、#8 ${w8.id} 晉級`);
    }
    return [[0, 7], [3, 4], [2, 5], [1, 6]].map(([a, b], idx) => ({
      id: `${conf}_R1_${idx}`, conf, round: 1,
      teamA: seeds[a].id, teamB: seeds[b].id, winsA: 0, winsB: 0, winner: null
    }));
  };
  state.postseason.series = [...buildConf('East'), ...buildConf('West')];
}

function stepPlayoffDay() {
  const ps = state.postseason;
  const activeSeries = ps.series.filter(s => !s.winner);
  if (!activeSeries.length) {
    const rounds = [...new Set(ps.series.map(s => s.round))];
    const maxR = Math.max(...rounds);
    const winners = ps.series.filter(s => s.round === maxR).map(s => s.winner);
    if (winners.length === 1) {
      ps.champion = winners[0];
      const champTeam = state.teams.find(t => t.id === ps.champion);
      const topPlayer = [...champTeam.players].sort((a, b) => b.stats.pts - a.stats.pts)[0];
      ps.fmvp = topPlayer ? `${topPlayer.name} (${champTeam.id})` : champTeam.id;
      computeAwards();
      stopSim('finished');
      return;
    }
    if (maxR < 3) {
      ['East', 'West'].forEach(conf => {
        const cw = ps.series.filter(s => s.conf === conf && s.round === maxR).map(s => s.winner);
        for (let i = 0; i < cw.length; i += 2) {
          ps.series.push({ id: `${conf}_R${maxR + 1}_${i}`, conf, round: maxR + 1, teamA: cw[i], teamB: cw[i + 1], winsA: 0, winsB: 0, winner: null });
        }
      });
    } else {
      ps.series.push({ id: 'FINALS', conf: 'Finals', round: 4, teamA: winners[0], teamB: winners[1], winsA: 0, winsB: 0, winner: null });
    }
  } else {
    ps.series.filter(s => !s.winner).forEach(s => {
      const tA = state.teams.find(t => t.id === s.teamA);
      const tB = state.teams.find(t => t.id === s.teamB);
      const res = simulateGame(tA, tB, true);
      if (res.homePts > res.awayPts) s.winsA++; else s.winsB++;
      if (s.winsA === 4) s.winner = s.teamA;
      if (s.winsB === 4) s.winner = s.teamB;
    });
  }
  state.simState.currentDay += 1;
}

function computeAwards() {
  const all = state.teams.flatMap(t => t.players.map(p => ({ ...p, teamId: t.id, teamWins: t.wins })));
  const gpOk = all.filter(p => p.stats.gp >= 40);
  const pool = gpOk.length ? gpOk : all;
  const ppg = p => p.stats.pts / Math.max(1, p.stats.gp);
  const rpg = p => p.stats.reb / Math.max(1, p.stats.gp);
  const apg = p => p.stats.ast / Math.max(1, p.stats.gp);

  const mvp = [...pool].sort((a, b) => (ppg(b) + rpg(b) + apg(b) + b.teamWins * 0.25) - (ppg(a) + rpg(a) + apg(a) + a.teamWins * 0.25))[0];
  const dpoy = [...pool].sort((a, b) => (rpg(b) * 1.3 + b.ovr * 0.2) - (rpg(a) * 1.3 + a.ovr * 0.2))[0];
  const scoringLeader = [...all].sort((a, b) => ppg(b) - ppg(a))[0];
  const rebLeader = [...all].sort((a, b) => rpg(b) - rpg(a))[0];
  const astLeader = [...all].sort((a, b) => apg(b) - apg(a))[0];

  state.awards = { mvp, dpoy, scoringLeader, rebLeader, astLeader };
}

function tick() {
  if (isTicking || state.simState.status !== 'running') return;
  isTicking = true;
  try {
    if (state.simState.phase === 'regular') stepRegularDay();
    else if (state.simState.phase === 'playoffs') stepPlayoffDay();
    saveState();
    render();
  } finally {
    isTicking = false;
  }
}

function startSim() {
  if (simTimer) return;
  clearAlert();
  if (state.simState.phase === 'idle') {
    state.simState.phase = 'regular';
    state.simState.totalDays = TOTAL_DAYS;
  }
  state.simState.status = 'running';
  updateButtons();
  tick();
  simTimer = setInterval(tick, Math.max(DAY_DELAY_MS, state.simState.dayDelayMs || DAY_DELAY_MS));
}

function pauseSim() {
  if (!simTimer) return;
  clearInterval(simTimer);
  simTimer = null;
  state.simState.status = 'paused';
  saveState();
  updateButtons();
}

function stopSim(status = 'idle') {
  clearInterval(simTimer);
  simTimer = null;
  state.simState.status = status;
  saveState();
  updateButtons();
}

function resetSim() {
  stopSim('idle');
  const keepCal = { ...state.calibration };
  const keepBaseline = JSON.parse(JSON.stringify(state.baseline));
  const keepTeams = state.teams.map(t => ({
    ...t, wins: 0, losses: 0, ptsFor: 0, ptsAgainst: 0, gamesPlayed: 0,
    players: t.players.map(p => ({ ...p, injuryGamesLeft: 0, stats: { gp: 0, pts: 0, reb: 0, ast: 0, tov: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0 } }))
  }));
  state.teams = keepTeams;
  state.baseline = keepBaseline;
  state.calibration = keepCal;
  state.dailyLog = [];
  state.postseason = { champion: null, fmvp: null, playIn: [], series: [] };
  state.awards = null;
  state.simState = { phase: 'idle', status: 'idle', currentDay: 0, totalDays: TOTAL_DAYS, dayDelayMs: DAY_DELAY_MS };
  saveState();
  render();
}

function updateButtons() {
  const running = state.simState.status === 'running';
  const paused = state.simState.status === 'paused';
  const btnStart = document.getElementById('btnStart');
  const btnPause = document.getElementById('btnPause');
  btnStart.disabled = running;
  btnStart.textContent = paused ? '繼續模擬' : '開始模擬';
  btnPause.disabled = !running;
}

function deltaClass(val) {
  if (val > 0) return 'up';
  if (val < 0) return 'down';
  return 'flat';
}

function renderSidebar() {
  const listEl = document.getElementById('teamList');
  listEl.innerHTML = state.teams.map(t => {
    const base = state.baseline[t.id] || { wins: 0 };
    const diff = t.wins - base.wins;
    return `
      <div class="team-item ${t.id === selectedTeamId ? 'active' : ''}" data-id="${t.id}">
        <span><strong>${t.id}</strong> ${t.name.split(' ').pop()}</span>
        <span>${t.wins}-${t.losses} <small class="${deltaClass(diff)}">${diff >= 0 ? '+' + diff : diff}</small></span>
      </div>`;
  }).join('');
  listEl.querySelectorAll('.team-item').forEach(el => {
    el.onclick = () => { selectedTeamId = el.dataset.id; render(); };
  });

  const c = state.calibration;
  const defs = [
    ['fgScale', '命中率縮放', 0.75, 1.15, 0.01],
    ['threeRateScale', '三分權重', 0.65, 1.25, 0.01],
    ['tovScale', '失誤率倍率', 0.7, 1.6, 0.02],
    ['injuryScale', '傷病倍率', 0.3, 2.0, 0.05],
    ['pace', '節奏 Pace', 88, 110, 1]
  ];
  const form = document.getElementById('calibrationForm');
  form.innerHTML = defs.map(([k, label, min, max, step]) => `
    <label>${label}：<strong>${c[k]}</strong>
      <input type="range" data-cal="${k}" min="${min}" max="${max}" step="${step}" value="${c[k]}" />
    </label>
  `).join('');
  form.querySelectorAll('input').forEach(inp => {
    inp.oninput = () => {
      state.calibration[inp.dataset.cal] = Number(inp.value);
      clampCal();
      saveState();
      renderSidebar();
    };
  });
}

function renderTabs() {
  const s = state.simState;
  document.getElementById('phaseBadge').textContent =
    s.phase === 'regular' ? '例行賽進行中' : s.phase === 'playoffs' ? '季後賽進行中' : s.status === 'finished' ? '賽季已結束' : '休賽期／待命';
  document.getElementById('dayText').textContent = `Day ${s.currentDay} / ${s.totalDays}`;
  document.getElementById('dayFill').style.width = `${Math.min(100, (s.currentDay / Math.max(1, s.totalDays)) * 100)}%`;

  // 總覽
  const totalGames = state.teams.reduce((sum, t) => sum + t.gamesPlayed, 0) / 2;
  const champText = state.postseason.champion ? `${state.postseason.champion}（FMVP: ${state.postseason.fmvp}）` : '尚未產生';
  document.getElementById('tab-overview').innerHTML = `
    <div class="cards">
      <div class="stat-card"><div class="label">已完賽場次</div><div class="value">${totalGames}</div></div>
      <div class="stat-card"><div class="label">總冠軍</div><div class="value" style="font-size:1.1rem">${champText}</div></div>
      <div class="stat-card"><div class="label">逐日節奏</div><div class="value">≥ 1.0s / 日</div></div>
    </div>
    <div class="panel">
      <h2>最新逐日快報</h2>
      ${state.dailyLog.length ? state.dailyLog.map(l => `<div style="padding:4px 0;border-bottom:1px solid #1e293b">${l}</div>`).join('') : '<p style="color:#94a3b8">尚未開始模擬。</p>'}
    </div>
  `;

  // 交易與輪換
  const team = state.teams.find(t => t.id === selectedTeamId) || state.teams[0];
  const otherTeams = state.teams.filter(t => t.id !== team.id);
  document.getElementById('tab-roster').innerHTML = `
    <div class="panel">
      <h2>${team.name}（${team.conference}）陣容與輪換</h2>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <select id="lineupSelect">
          ${['5-Out', 'Pace & Space', 'Inside-Out'].map(l => `<option value="${l}" ${team.lineup === l ? 'selected' : ''}>陣型：${l}</option>`).join('')}
        </select>
        <select id="tradeTarget">
          ${otherTeams.map(o => `<option value="${o.id}">交易對象：${o.id} ${o.name.split(' ').pop()}</option>`).join('')}
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>球員</th><th>位置</th><th class="num">OVR</th><th class="num">USG%</th><th class="num">耐久</th><th class="num">傷停</th><th>操作</th></tr></thead>
          <tbody>
            ${team.players.map(p => `
              <tr>
                <td>${p.name}</td><td>${p.pos}</td><td class="num">${p.ovr}</td>
                <td class="num">${p.usage}</td><td class="num">${p.durability}</td>
                <td class="num">${p.injuryGamesLeft ? p.injuryGamesLeft + ' 場' : '-'}</td>
                <td><button class="btn small" data-trade="${p.id}">交易送出</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <h3 style="margin:16px 0 8px;font-size:0.95rem">自由球員簽約</h3>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        ${state.freeAgents.map(fa => `<button class="btn small" data-sign="${fa.id}">簽下 ${fa.name} (${fa.pos} ${fa.ovr})</button>`).join('')}
      </div>
    </div>
  `;
  document.getElementById('lineupSelect').onchange = e => { team.lineup = e.target.value; saveState(); renderSidebar(); };
  document.querySelectorAll('[data-trade]').forEach(btn => {
    btn.onclick = () => {
      const targetId = document.getElementById('tradeTarget').value;
      const target = state.teams.find(t => t.id === targetId);
      const pIdx = team.players.findIndex(p => p.id === btn.dataset.trade);
      if (pIdx < 0 || !target) return showAlert('交易對象無效。');
      clearAlert();
      const [moved] = team.players.splice(pIdx, 1);
      target.players.push(moved);
      saveState(); render();
    };
  });
  document.querySelectorAll('[data-sign]').forEach(btn => {
    btn.onclick = () => {
      const idx = state.freeAgents.findIndex(f => f.id === btn.dataset.sign);
      if (idx < 0) return;
      const [fa] = state.freeAgents.splice(idx, 1);
      team.players.push(fa);
      saveState(); render();
    };
  });

  // 例行賽
  const sorted = [...state.teams].sort((a, b) => b.wins - a.wins || (b.ptsFor - b.ptsAgainst) - (a.ptsFor - a.ptsAgainst));
  document.getElementById('tab-regular').innerHTML = `
    <div class="panel">
      <h2>30 隊例行賽戰績（對照前一季基準）</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>#</th><th>球隊</th><th>分區</th><th class="num">W-L</th><th class="num">基準W</th><th class="num">ΔW</th><th class="num">場均得分</th></tr></thead>
          <tbody>
            ${sorted.map((t, i) => {
              const bw = (state.baseline[t.id] || { wins: 0 }).wins;
              const dw = t.wins - bw;
              const ppg = t.gamesPlayed ? (t.ptsFor / t.gamesPlayed).toFixed(1) : '0.0';
              return `<tr>
                <td>${i + 1}</td><td>${t.name}</td><td>${t.conference}</td>
                <td class="num">${t.wins}-${t.losses}</td><td class="num">${bw}</td>
                <td class="num ${deltaClass(dw)}">${dw >= 0 ? '+' + dw : dw}</td><td class="num">${ppg}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // 季後賽
  const ps = state.postseason;
  document.getElementById('tab-playoffs').innerHTML = `
    <div class="panel">
      <h2>附加賽與季後賽系列賽</h2>
      ${ps.playIn.length ? `<p>${ps.playIn.join(' / ')}</p>` : '<p style="color:#94a3b8">完成 82 場例行賽後自動產生對戰。</p>'}
      <div class="table-wrap">
        <table>
          <thead><tr><th>輪次</th><th>分區</th><th>對戰</th><th class="num">比分</th><th>晉級</th></tr></thead>
          <tbody>
            ${ps.series.map(s => `
              <tr><td>R${s.round}</td><td>${s.conf}</td><td>${s.teamA} vs ${s.teamB}</td><td class="num">${s.winsA} - ${s.winsB}</td><td>${s.winner || '進行中'}</td></tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // 獎項
  const aw = state.awards;
  document.getElementById('tab-awards').innerHTML = `
    <div class="panel">
      <h2>年度獎項與數據王</h2>
      ${!aw ? '<p style="color:#94a3b8">總冠軍產生後自動結算獎項。</p>' : `
        <ul>
          <li><strong>MVP</strong>：${aw.mvp.name} (${aw.mvp.teamId}) — ${(aw.mvp.stats.pts / Math.max(1, aw.mvp.stats.gp)).toFixed(1)} PPG</li>
          <li><strong>DPOY</strong>：${aw.dpoy.name} (${aw.dpoy.teamId}) — ${(aw.dpoy.stats.reb / Math.max(1, aw.dpoy.stats.gp)).toFixed(1)} RPG</li>
          <li><strong>得分王</strong>：${aw.scoringLeader.name} (${aw.scoringLeader.teamId}) — ${(aw.scoringLeader.stats.pts / Math.max(1, aw.scoringLeader.stats.gp)).toFixed(1)} PPG</li>
          <li><strong>籃板王</strong>：${aw.rebLeader.name} (${aw.rebLeader.teamId}) — ${(aw.rebLeader.stats.reb / Math.max(1, aw.rebLeader.stats.gp)).toFixed(1)} RPG</li>
          <li><strong>助攻王</strong>：${aw.astLeader.name} (${aw.astLeader.teamId}) — ${(aw.astLeader.stats.ast / Math.max(1, aw.astLeader.stats.gp)).toFixed(1)} APG</li>
        </ul>
      `}
    </div>
  `;
}

function render() {
  renderSidebar();
  renderTabs();
  updateButtons();
}

document.querySelectorAll('.tab').forEach(tab => {
  tab.onclick = () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${activeTab}`));
  };
});

document.getElementById('btnStart').onclick = startSim;
document.getElementById('btnPause').onclick = pauseSim;
document.getElementById('btnReset').onclick = resetSim;
document.getElementById('btnResetCal').onclick = () => {
  state.calibration = { ...DEFAULT_CALIBRATION };
  saveState(); renderSidebar();
};
document.getElementById('btnExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  a.download = 'nba-myleague-sim.json';
  a.click();
};
document.getElementById('fileImport').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.teams) || data.teams.length !== 30 || !data.baseline) throw new Error();
    stopSim('idle');
    state = { ...createInitialState(), ...data, calibration: { ...DEFAULT_CALIBRATION, ...(data.calibration || {}) } };
    clampCal();
    saveState(); clearAlert(); render();
  } catch {
    showAlert('JSON 存檔格式不符，已保留原本資料。');
  }
  e.target.value = '';
};

render();
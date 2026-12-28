const STORAGE_KEY = 'nba_myleague_sim_v1';
const ROSTER_URL = './nba_roster_30teams.json';
const TOTAL_DAYS = 170;
const DAY_DELAY_MS = 1000;

const DEFAULT_CALIBRATION = {
  fgScale: 1.00,
  threeRateScale: 1.12,
  tovScale: 1.00,
  injuryScale: 1.15,
  pace: 100.0,
  volatility: 1.00
};
const TEAM_ALIASES = {
  'la clippers': 'los angeles clippers',
  'los angeles clippers': 'la clippers'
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
  ['LAC', 'Los Angeles Clippers', 'West', 50, 32], ['LAL', 'Los Angeles Lakers', 'West', 50, 32],
  ['MEM', 'Memphis Grizzlies', 'West', 48, 34], ['MIN', 'Minnesota Timberwolves', 'West', 49, 33],
  ['NOP', 'New Orleans Pelicans', 'West', 21, 61], ['OKC', 'Oklahoma City Thunder', 'West', 68, 14],
  ['PHX', 'Phoenix Suns', 'West', 36, 46], ['POR', 'Portland Trail Blazers', 'West', 36, 46],
  ['SAC', 'Sacramento Kings', 'West', 40, 42], ['SAS', 'San Antonio Spurs', 'West', 34, 48],
  ['UTA', 'Utah Jazz', 'West', 17, 65]
];

const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

function emptyStats() {
  return {
    gp: 0, gs: 0, mp: 0,
    fgm: 0, fga: 0,
    tpm: 0, tpa: 0,
    ftm: 0, fta: 0,
    orb: 0, drb: 0, reb: 0,
    ast: 0, stl: 0, blk: 0,
    tov: 0, pf: 0, pts: 0
  };
}

function numOr(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePos(rawPos, idx) {
  const s = String(rawPos || '').toUpperCase();
  for (const p of POSITIONS) {
    if (s.includes(p)) return p;
  }
  return POSITIONS[idx % 5];
}

function makePlayer(teamId, idx) {
  const baseOvr = 72 + ((idx * 5 + teamId.charCodeAt(0)) % 22);
  const posStr = POSITIONS[idx % 5];
  const isBig = posStr === 'C' || posStr === 'PF';
  return {
    id: `${teamId}_p${idx + 1}`,
    name: `${teamId} Player ${idx + 1}`,
    pos: posStr,
    ovr: Math.min(97, baseOvr),
    usage: 14 + ((idx * 4) % 19),
    threeTendency: 24 + ((idx * 7) % 26),
    durability: 72 + ((idx * 6 + teamId.charCodeAt(1)) % 25),
    minutesTarget: idx < 5 ? 32 - idx * 2 : 14,
    injuryGamesLeft: 0,
    ratings: {
      drawFoul: baseOvr,
      freeThrow: 76,
      offReb: isBig ? 76 : 40,
      defReb: isBig ? 80 : 52,
      steal: 60,
      block: isBig ? 74 : 36
    },
    stats: emptyStats()
  };
}
const STAT_1_100_MAP = new Map([
  // 可由建置腳本從 NBA_stat_1_100.csv 匯入：
  // ['luka doncic', { pts: 100.0, ast: 98.7, reb: 88.4, stl: 75.0, blk: 45.0 }]
]);

function clamp1to100(v, fallback = 50) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(1, n));
}

function buildFiveRatings(p, ovr) {
  const key = String(p.player_name || p.name || '').trim().toLowerCase();
  const hit = STAT_1_100_MAP.get(key);
  if (hit) {
    return {
      ptsRating: clamp1to100(hit.pts),
      astRating: clamp1to100(hit.ast),
      rebRating: clamp1to100(hit.reb),
      stlRating: clamp1to100(hit.stl),
      blkRating: clamp1to100(hit.blk)
    };
  }
  // 缺漏名單退回：用既有 2K 屬性估算到 1-100
  return {
    ptsRating: clamp1to100(numOr(p.shot_iq, ovr) * 0.6 + numOr(p.three_point_shot, ovr) * 0.4),
    astRating: clamp1to100(numOr(p.pass_vision, ovr) * 0.6 + numOr(p.pass_accuracy, ovr) * 0.4),
    rebRating: clamp1to100(numOr(p.defensive_rebound, ovr) * 0.65 + numOr(p.offensive_rebound, ovr) * 0.35),
    stlRating: clamp1to100(numOr(p.steal, ovr) * 0.7 + numOr(p.pass_perception, ovr) * 0.3),
    blkRating: clamp1to100(numOr(p.block, ovr))
  };
}
function mapRosterJsonToTeams(rosterJson) {
  if (!rosterJson || typeof rosterJson !== 'object') return null;
  const sourceObj = (rosterJson.teams && typeof rosterJson.teams === 'object')
  ? rosterJson.teams
  : rosterJson;

  const byFullName = new Map();
  const byAbbr = new Map();
  for (const [k, v] of Object.entries(sourceObj)) {
    if (!Array.isArray(v)) continue;
    const key = String(k).trim();
    byFullName.set(key.toLowerCase(), v);
    byAbbr.set(key.toUpperCase(), v);
  }

  const teams = TEAM_DEFS.map(([id, fullName, conference]) => {
    const lowerName = fullName.toLowerCase();
    const aliasName = TEAM_ALIASES[lowerName];
    const rawPlayers =
      byFullName.get(lowerName) ||
      (aliasName ? byFullName.get(aliasName) : null) ||
      byAbbr.get(id.toUpperCase()) ||
      [];

    const players = rawPlayers.length
      ? rawPlayers.map((p, idx) => {
          const ovr = Math.min(99, Math.max(60, Math.round(numOr(p.overall ?? p.ovr, 75))));
          const pts = numOr(p.PTS, 0);
          const fga = numOr(p.FGA, 0);
          const tpa = numOr(p['3PA'], 0);
          const usage = Math.min(42, Math.max(8, Math.round(pts > 0 ? pts * 1.15 : 14 + ((idx * 3) % 14))));
          const threePtRating = Math.min(99, Math.max(25, Math.round(numOr(p.three_point_shot ?? p['3P'] ?? p.threePt, 72))));
          const threeTendency = Math.min(72, Math.max(2, Math.round(
            fga > 0
              ? (tpa / fga) * 100
              : threePtRating < 60 ? 3
              : threePtRating < 70 ? (threePtRating - 55) * 0.8
              : (threePtRating - 45) * 0.95
          )));
          const durability = Math.min(99, Math.max(50, Math.round(numOr(p.overall_durability ?? p.durability, 82))));
          const posStr = normalizePos(p.position ?? p.Pos ?? p.pos, idx);
          const isBig = posStr === 'C' || posStr === 'PF';
          const ratings = {
            drawFoul: Math.min(99, Math.max(40, Math.round(numOr(p.draw_foul ?? p.driving_layup ?? p.overall, ovr)))),
            freeThrow: Math.min(99, Math.max(40, Math.round(numOr(p.free_throw ?? p.ft, 78)))),
            offReb: Math.min(99, Math.max(25, Math.round(numOr(p.offensive_rebound ?? p.orb, isBig ? 78 : 40)))),
            defReb: Math.min(99, Math.max(30, Math.round(numOr(p.defensive_rebound ?? p.drb, isBig ? 82 : 52)))),
            steal: Math.min(99, Math.max(25, Math.round(numOr(p.steal ?? p.stl ?? p.perimeter_defense, 60)))),
            block: Math.min(99, Math.max(25, Math.round(numOr(p.block ?? p.blk ?? p.interior_defense, isBig ? 76 : 36)))),
            threePt: threePtRating
          };

          return {
            id: `${id}_p${idx + 1}`,
            name: String(p.player_name || p.Player || p.name || `${id} Player ${idx + 1}`).trim(),
            pos: posStr,
            ovr,
            usage,
            threeTendency,
            durability,
            minutesTarget: idx < 5 ? Math.max(18, 34 - idx * 2) : 14,
            injuryGamesLeft: 0,
            ratings,
            stats: emptyStats()
          };
        })
      : Array.from({ length: 10 }, (_, idx) => makePlayer(id, idx));

    players.sort((a, b) => b.ovr - a.ovr);

    return {
      id,
      name: fullName,
      conference,
      lineup: '5-Out',
      wins: 0,
      losses: 0,
      ptsFor: 0,
      ptsAgainst: 0,
      gamesPlayed: 0,
      players
    };
  });

  return teams.length === 30 ? teams : null;
}

function buildTeamsFromRealData() {
  return TEAM_DEFS.map(([id, name, conference]) => ({
    id,
    name,
    conference,
    lineup: '5-Out',
    wins: 0,
    losses: 0,
    ptsFor: 0,
    ptsAgainst: 0,
    gamesPlayed: 0,
    players: Array.from({ length: 10 }, (_, idx) => makePlayer(id, idx))
  }));
}

async function fetchDefaultRosterTeams() {
  const targetUrl = typeof ROSTER_URL === 'string' && ROSTER_URL
    ? ROSTER_URL
    : './nba_roster_30teams.json';

  const tryEmbedded = () => {
    const embedded = typeof window !== 'undefined' ? window.EMBEDDED_ROSTER_30TEAMS : null;
    if (!embedded) return null;
    const mapped = mapRosterJsonToTeams(embedded);
    return Array.isArray(mapped) && mapped.length === 30 ? mapped : null;
  };

  if (typeof window !== 'undefined' && window.location?.protocol === 'file:') {
    const embeddedTeams = tryEmbedded();
    if (embeddedTeams) return embeddedTeams;
  }

  try {
    const res = await fetch(targetUrl, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`新名單載入失敗：${targetUrl} 回傳 HTTP ${res.status}`);
    }

    const rawText = await res.text();
    const cleaned = rawText.replace(/:\s*(NaN|Infinity|-Infinity)\b/g, ': null');

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (err) {
      throw new Error(`新名單 JSON 格式錯誤：${err.message}`);
    }

    const mapped = mapRosterJsonToTeams(parsed);
    if (!Array.isArray(mapped) || mapped.length !== 30) {
      throw new Error(`新名單隊數不符（預期 30 隊，實際 ${mapped?.length ?? 0} 隊）`);
    }

    return mapped;
  } catch (err) {
    const embeddedTeams = tryEmbedded();
    if (embeddedTeams) return embeddedTeams;
    throw err;
  }
}

function createInitialState(customTeams = null, source = 'realData') {
  const teams = Array.isArray(customTeams) && customTeams.length === 30
    ? customTeams
    : buildTeamsFromRealData();

  return {
    version: 1,
    meta: { source, updatedAt: new Date().toISOString() },
    simState: { phase: 'idle', status: 'idle', currentDay: 0, totalDays: TOTAL_DAYS, dayDelayMs: DAY_DELAY_MS },
    calibration: { ...DEFAULT_CALIBRATION },
    teams,
    freeAgents: [
      { id: 'fa_1', name: 'FA Guard Vet', pos: 'PG', ovr: 82, usage: 22, threeTendency: 38, durability: 85, minutesTarget: 24, injuryGamesLeft: 0, ratings: { drawFoul: 80, freeThrow: 84, offReb: 42, defReb: 56, steal: 68, block: 32 }, stats: emptyStats() },
      { id: 'fa_2', name: 'FA Wing 3&D', pos: 'SF', ovr: 81, usage: 18, threeTendency: 42, durability: 88, minutesTarget: 24, injuryGamesLeft: 0, ratings: { drawFoul: 76, freeThrow: 80, offReb: 52, defReb: 66, steal: 72, block: 48 }, stats: emptyStats() },
      { id: 'fa_3', name: 'FA Rim Big', pos: 'C', ovr: 80, usage: 17, threeTendency: 12, durability: 83, minutesTarget: 22, injuryGamesLeft: 0, ratings: { drawFoul: 78, freeThrow: 68, offReb: 84, defReb: 86, steal: 52, block: 84 }, stats: emptyStats() }
    ],
    dailyLog: [],
    postseason: { champion: null, fmvp: null, playIn: [], series: [] },
    awards: null,
    awardsForecast: null
  };
}

let state = null;
let selectedTeamId = 'ATL';
let activeTab = 'overview';
let statsSubTab = 'players'; // 'players' | 'teams' | 'leaders'
let statsTeamIdx = 0;
let statsSortKey = 'pts'; // 預設依場均得分由高到低
let simTimer = null;
let isTicking = false;

async function loadStateAsync() {
  const rosterTeams = await fetchDefaultRosterTeams();

  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {}

  if (saved && saved.version === 1 && saved.meta?.rosterSource === ROSTER_URL) {
    return {
      ...createInitialState(rosterTeams, 'nba_roster_30teams.json'),
      ...saved,
      teams: rosterTeams, // 強制覆蓋成新名單
      calibration: { ...DEFAULT_CALIBRATION, ...(saved.calibration || {}) }
    };
  }

  const fresh = createInitialState(rosterTeams, 'nba_roster_30teams.json');
  fresh.meta.rosterSource = ROSTER_URL;
  return fresh;
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { showAlert('localStorage 空間不足，請先匯出 JSON 備份。'); }
}

function showAlert(msg) {
  const el = document.getElementById('alertBanner');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function clearAlert() {
  const el = document.getElementById('alertBanner');
  if (!el) return;
  el.classList.add('hidden');
}

function clampCal() {
  const c = state.calibration;
  c.fgScale = Math.min(1.15, Math.max(0.75, Number(c.fgScale) || 1.00));
  c.threeRateScale = Math.min(1.25, Math.max(0.65, Number(c.threeRateScale) || 1.12));
  c.tovScale = Math.min(1.6, Math.max(0.7, Number(c.tovScale) || 1.00));
  c.injuryScale = Math.min(2.0, Math.max(0.3, Number(c.injuryScale) || 1.15));
  c.pace = Math.min(110, Math.max(88, Number(c.pace) || 100));
  c.volatility = Math.min(2.5, Math.max(0, Number(c.volatility) ?? 1.00));
}

function teamStrength(team) {
  const active = team.players.filter(p => p.injuryGamesLeft === 0);
  const pool = active.length >= 5 ? active : [...team.players].sort((a, b) => b.ovr - a.ovr).slice(0, 5);
  const avg = pool.reduce((s, p) => s + p.ovr, 0) / pool.length;
  const lineupBonus = team.lineup === '5-Out' ? 1.2 : team.lineup === 'Pace & Space' ? 1.0 : 0.8;
  return avg + lineupBonus;
}

function getOffenseDefenseRatio(p) {
  const r = p.ratings || {};
  const offScore =
    (Number(p.ovr || 75) * 0.55) +
    (Number(p.usage || 18) * 0.8) +
    (Number(r.drawFoul || p.ovr || 75) * 0.25);
  const defScore =
    (Number(r.steal || 60) * 0.35) +
    (Number(r.block || 50) * 0.35) +
    (Number(r.defReb || 60) * 0.3);
  const total = Math.max(1, offScore + defScore);
  return { offShare: offScore / total, defShare: defScore / total };
}

function buildRotationWithInjuries(team) {
  const sortedByRole = [...team.players].sort(
    (a, b) => (b.minutesTarget || b.ovr) - (a.minutesTarget || a.ovr)
  );
  const healthy = sortedByRole.filter(p => (p.injuryGamesLeft || 0) === 0);
  const injured = sortedByRole.filter(p => (p.injuryGamesLeft || 0) > 0);

  const targetSize = Math.min(team.players.length, 9);
  const rotation = healthy.slice(0, targetSize);
  while (rotation.length < Math.min(team.players.length, 8) && injured.length) {
    rotation.push(injured.shift());
  }

  const top3Slice = rotation.slice(0, 3);
  const restSlice = rotation.slice(3);
  const top3Avg = top3Slice.reduce((s, p) => s + p.ovr, 0) / Math.max(1, top3Slice.length);
  const restAvg = restSlice.length
    ? restSlice.reduce((s, p) => s + p.ovr, 0) / restSlice.length
    : top3Avg - 14;

  const spreadFactor = Math.min(
    1.08,
    Math.max(0.82, 1.02 - (restAvg - (top3Avg - 14)) * 0.006)
  );

  return { rotation, spreadFactor };
}
function rollInjuryGames(durability) {
  const durFactor = Math.max(0.5, Math.min(1.5, (100 - (Number(durability) || 80)) / 22));
  const minDays = 1;
  const maxDays = 82;

  const candidates = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    21, 30, 41, 60, 82
  ];

  const weights = candidates.map((days) => {
    const t = (days - minDays) / (maxDays - minDays);
    const baseLinearDecay = Math.max(0.03, 1 - t * 0.96);
    const shortBoost = days <= 7 ? 2.4 : days <= 14 ? 1.35 : 1.0;
    const longPenalty = days >= 41 ? Math.pow(durFactor, 0.45) : 1.0;
    return baseLinearDecay * shortBoost * longPenalty;
  });

  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalW;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return 3;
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
    const threeShare = Math.min(0.52, Math.max(0.22, 0.385 * cal.threeRateScale));
    const ftFreq = 0.16; // 提高造殺傷入口，對齊現代 NBA FTr

    const { rotation } = buildRotationWithInjuries(team);

    const vol = Number.isFinite(Number(cal.volatility)) ? Number(cal.volatility) : 1.0;

    const randFactor = (spread, min = 0.45, max = 1.85) => {
      const u = (Math.random() + Math.random()) * 0.5;
      const scaledSpread = spread * vol;
      const val = 1 + (u * 2 - 1) * scaledSpread;
      const lo = Math.max(0.1, 1 - (1 - min) * Math.min(1.6, Math.max(0.2, vol)));
      const hi = Math.max(lo + 0.1, 1 + (max - 1) * Math.min(1.6, Math.max(0.2, vol)));
      return Math.min(hi, Math.max(lo, val));
    };

    const gameForm = rotation.map((p, idx) => {
      const starBoost = Math.max(0, ((p.ovr || 75) - 78) * 0.012);
      const benchBoost = idx >= 5 ? 0.14 : 0.04;
      const formMult = randFactor(0.26 + starBoost + benchBoost, 0.52, 1.68);
      const hot3Mult = randFactor(0.35 + starBoost * 0.5, 0.35, 1.85);
      const foulTrouble = Math.random() < (0.07 + (100 - (p.durability || 80)) * 0.0012);
      const minJitter = foulTrouble ? randFactor(0.22, 0.55, 0.9) : randFactor(0.14, 0.72, 1.28);
      return { formMult, hot3Mult, foulTrouble, minJitter };
    });

    const rawMin = rotation.map((p, idx) => {
      const base = p.minutesTarget || (idx < 5 ? 30 - idx * 2 : 12);
      return Math.max(3, base * (0.88 + (p.ovr - 75) * 0.006) * gameForm[idx].minJitter);
    });
    const minSum = rawMin.reduce((a, b) => a + b, 0) || 1;
    const allocMin = rawMin.map(m => (m / minSum) * 240);

    const gameFgProb = Math.min(0.60, Math.max(0.33, fgProb * randFactor(0.10, 0.82, 1.18)));
    const gameThreeShare = Math.min(0.58, Math.max(0.18, threeShare * randFactor(0.12, 0.78, 1.22)));

    let fga = 0, fgm = 0, tpa = 0, tpm = 0, fta = 0, ftm = 0, tov = 0;
    for (let i = 0; i < possessions; i++) {
      if (Math.random() < tovProb) { tov++; continue; }
      const isThree = Math.random() < gameThreeShare;
      const made = Math.random() < (isThree ? gameFgProb * 0.755 : gameFgProb * 1.16);
      fga++;
      if (isThree) tpa++;
      if (made) { fgm++; if (isThree) tpm++; pts += isThree ? 3 : 2; }
      if (Math.random() < ftFreq) {
        const trips = Math.random() < 0.14 ? 3 : 2;
        fta += trips;
        const ftHit = Math.round(trips * Math.min(0.96, Math.max(0.45, 0.78 * randFactor(0.16, 0.65, 1.25))));
        ftm += ftHit;
        pts += ftHit;
      }
    }

    const effUsg = rotation.map((p, idx) => {
      const { offShare, defShare } = getOffenseDefenseRatio(p);
      const profileMult = Math.min(1.06, Math.max(0.84, 0.92 + (offShare - defShare) * 0.45));
      const ovrBoost = Math.max(0.85, 1 + ((p.ovr || 75) - 82) * 0.025);
      return Math.max(12, (p.usage || 18) * profileMult * ovrBoost * gameForm[idx].formMult);
    });

    const top3Avg = rotation.slice(0, 3).reduce((s, p) => s + p.ovr, 0) / Math.max(1, Math.min(3, rotation.length));
    const restSlice = rotation.slice(3);
    const restAvg = restSlice.length
      ? restSlice.reduce((s, p) => s + p.ovr, 0) / restSlice.length
      : top3Avg - 14;
    const gap = Math.max(0, top3Avg - restAvg);
    const concentrationExp = Math.min(1.35, Math.max(0.85, 0.85 + (gap - 4) * 0.036));

    const starShotBoost = rotation.map(p =>
      Math.max(0.75, 1 + ((p.ovr || 75) - 83) * 0.045)
    );
    const rawShotW = rotation.map((p, idx) =>
      allocMin[idx] *
      Math.pow(effUsg[idx], concentrationExp) *
      starShotBoost[idx] *
      randFactor(0.18, 0.65, 1.45)
    );
    const rawSum = rawShotW.reduce((a, b) => a + b, 0) || 1;
    let shares = rawShotW.map(w => w / rawSum);

    const MAX_SHOT_SHARE = 0.44;
    let excess = 0;
    const uncappedIdx = [];
    shares = shares.map((s, idx) => {
      if (s > MAX_SHOT_SHARE) {
        excess += (s - MAX_SHOT_SHARE);
        return MAX_SHOT_SHARE;
      }
      uncappedIdx.push(idx);
      return s;
    });
    if (excess > 0 && uncappedIdx.length > 0) {
      const uncappedSum = uncappedIdx.reduce((a, idx) => a + shares[idx], 0) || 1;
      uncappedIdx.forEach(idx => {
        shares[idx] += excess * (shares[idx] / uncappedSum);
      });
    }
    const shotWeights = shares;

    // 罰球權重：拉開造犯規差距，並用上限把最頂尖造犯規者控制在 ~6 FTA/場
    const rawFtW = rotation.map((p, idx) => {
      const r = p.ratings || {};
      const drawFoul = Number(r.drawFoul ?? p.ovr ?? 75);
      const driveFactor = 1.30 - Math.min(0.65, (p.threeTendency || 30) / 100);
      const drawCurve = Math.pow(Math.max(0.4, drawFoul / 78), 2.1);
      return allocMin[idx] * Math.pow(effUsg[idx], 0.95) * drawCurve * driveFactor * gameForm[idx].formMult;
    });
    const rawFtSum = rawFtW.reduce((a, b) => a + b, 0) || 1;
    let ftShares = rawFtW.map(w => w / rawFtSum);

    const MAX_FT_SHARE = 0.28;
    let ftExcess = 0;
    const uncappedFtIdx = [];
    ftShares = ftShares.map((s, idx) => {
      if (s > MAX_FT_SHARE) {
        ftExcess += (s - MAX_FT_SHARE);
        return MAX_FT_SHARE;
      }
      uncappedFtIdx.push(idx);
      return s;
    });
    if (ftExcess > 0 && uncappedFtIdx.length > 0) {
      const uncappedFtSum = uncappedFtIdx.reduce((a, idx) => a + ftShares[idx], 0) || 1;
      uncappedFtIdx.forEach(idx => {
        ftShares[idx] += ftExcess * (ftShares[idx] / uncappedFtSum);
      });
    }
    const ftWeights = ftShares;

    const orbW = rotation.map((p, i) => allocMin[i] * Math.pow(Number(p.ratings?.offReb ?? (['C', 'PF'].includes(p.pos) ? 78 : 40)) / 58, 1.35) * randFactor(0.28, 0.4, 1.8));
    const drbW = rotation.map((p, i) => allocMin[i] * Math.pow(Number(p.ratings?.defReb ?? (['C', 'PF'].includes(p.pos) ? 82 : 52)) / 60, 1.30) * randFactor(0.22, 0.5, 1.65));
    const stlW = rotation.map((p, i) => allocMin[i] * Math.pow(Number(p.ratings?.steal ?? 60) / 60, 1.6) * randFactor(0.45, 0.2, 2.2));
    const blkW = rotation.map((p, i) => allocMin[i] * Math.pow(Number(p.ratings?.block ?? (['C', 'PF'].includes(p.pos) ? 76 : 36)) / 58, 1.8) * randFactor(0.45, 0.2, 2.2));
    const maxTeamUsg = Math.max(...rotation.map(r => Number(r.usage || 15)));
    const astW = rotation.map((p, i) => {
      const posMult =
        p.pos === 'PG' ? 1.65 :
        p.pos === 'SG' ? 1.10 :
        p.pos === 'SF' ? 1.10 :
        p.pos === 'PF' ? 0.85 : 0.70;
      const usg = Math.max(10, Number(p.usage || 15));
      const ovr = Number(p.ovr || 75);
      const isPrimaryCreator =
        (p.pos === 'PG' && ovr >= 80) ||
        (usg >= maxTeamUsg - 2 && ['PG', 'SG', 'SF'].includes(p.pos));
      const playmakerBoost =
        (isPrimaryCreator ? 1.75 : 0.88) *
        Math.max(0.78, 1 + (ovr - 80) * 0.03);
      return (
        allocMin[i] *
        Math.pow(usg, 1.2) *
        posMult *
        playmakerBoost *
        randFactor(0.20, 0.55, 1.60)
      );
    });
    const sum = arr => arr.reduce((a, b) => a + b, 0) || 1;
    const shotSum = sum(shotWeights), ftSum = sum(ftWeights);
    const threeWeights = rotation.map((p, i) => {
      const r3 = Number(p.ratings?.threePt ?? 72);
      const tend = Number(p.threeTendency ?? 25);
      const skillMult = r3 < 60 ? 0.25 : r3 < 70 ? 0.6 : 1.0;
      return allocMin[i] * Math.max(0.5, tend) * skillMult * gameForm[i].hot3Mult;
    });
    const threeSum = sum(threeWeights);
    const orbSum = sum(orbW), drbSum = sum(drbW), stlSum = sum(stlW), blkSum = sum(blkW), astSum = sum(astW);

    const teamOrb = Math.round(11.2 * randFactor(0.32, 0.55, 1.55));
    const teamDrb = Math.round(33.5 * randFactor(0.20, 0.72, 1.35));
    const teamStl = Math.round(8.2 * randFactor(0.42, 0.45, 1.65));
    const teamBlk = Math.round(5.4 * randFactor(0.48, 0.35, 1.85));
    const teamAst = Math.round(25.5 * randFactor(0.26, 0.65, 1.40));

    const box = [];

    rotation.forEach((p, rIdx) => {
      if (!p.stats) p.stats = emptyStats();
      const baseStats = emptyStats();
      for (const k of Object.keys(baseStats)) {
        if (!Number.isFinite(Number(p.stats[k]))) p.stats[k] = 0;
      }

      const gf = gameForm[rIdx];
      const mpGain = Math.max(3, Math.round(allocMin[rIdx]));
      const isStarter = rIdx < 5;
      const share = shotWeights[rIdx] / shotSum;
      const ftShare = ftWeights[rIdx] / ftSum;
      const minFactor = mpGain / 30;

      const pFga = Math.max(1, Math.round(fga * share));
      const pTpa = Math.min(pFga, Math.max(0, Math.round(tpa * (threeWeights[rIdx] / threeSum))));
      const p2a = Math.max(0, pFga - pTpa);

      const player3Rating = Number(p.ratings?.threePt ?? 72);
      const base3Pct = Math.min(0.44, Math.max(0.23, 0.365 + (player3Rating - 75) * 0.0032));
      const night3Pct = Math.min(0.55, Math.max(0.16, base3Pct * (0.95 + (gf.hot3Mult - 1) * 0.38)));
      const pTpm = Math.min(pTpa, Math.max(0, Math.round(pTpa * night3Pct)));

      const ovr2Bonus = ((p.ovr || 75) - 78) * 0.003;
      const base2Pct = Math.min(0.62, Math.max(0.44, 0.53 * (cal.fgScale || 1) + ovr2Bonus));
      const night2Pct = Math.min(0.78, Math.max(0.25, base2Pct * (0.97 + (randFactor(0.18, 0.65, 1.35) - 1) * 0.5)));
      const p2m = Math.min(p2a, Math.max(0, Math.round(p2a * night2Pct)));

      const pFgm = Math.min(pFga, p2m + pTpm);

      const pFta = Math.max(0, Math.round(fta * ftShare));
      const baseFtPct = Math.min(0.95, Math.max(0.50, Number(p.ratings?.freeThrow ?? 78) / 100));
      const nightFtPct = Math.min(1.0, Math.max(0.35, baseFtPct * randFactor(0.18, 0.72, 1.2)));
      const pFtm = Math.min(pFta, Math.round(pFta * nightFtPct));

      const orbGain = Math.max(0, Math.round(teamOrb * (orbW[rIdx] / orbSum)));
      const drbGain = Math.max(0, Math.round(teamDrb * (drbW[rIdx] / drbSum)));
      const stlGain = Math.max(0, Math.round(teamStl * (stlW[rIdx] / stlSum)));
      const blkGain = Math.max(0, Math.round(teamBlk * (blkW[rIdx] / blkSum)));
      const astGain = Math.max(0, Math.round(teamAst * (astW[rIdx] / astSum)));
      const pTov = Math.max(0, Math.round(tov * share * randFactor(0.35, 0.3, 2.0)));
      const pfBase = gf.foulTrouble ? 4.4 : 1.88;
      const pfGain = Math.min(6, Math.max(0, Math.round(pfBase * minFactor * randFactor(0.35, 0.4, 1.6))));
      const pPts = pTpm * 3 + (pFgm - pTpm) * 2 + pFtm;

      p.stats.gp += 1;
      if (isStarter) p.stats.gs += 1;
      p.stats.mp += mpGain;
      p.stats.fga += pFga; p.stats.fgm += pFgm;
      p.stats.tpa += pTpa; p.stats.tpm += pTpm;
      p.stats.fta += pFta; p.stats.ftm += pFtm;
      p.stats.orb += orbGain; p.stats.drb += drbGain; p.stats.reb += orbGain + drbGain;
      p.stats.ast += astGain;
      p.stats.stl += stlGain; p.stats.blk += blkGain;
      p.stats.tov += pTov; p.stats.pf += pfGain;
      p.stats.pts += pPts;

      box.push({
        id: p.id, name: p.name, pos: p.pos, gs: isStarter ? 1 : 0, mp: mpGain,
        pts: pPts, reb: orbGain + drbGain, orb: orbGain, drb: drbGain,
        ast: astGain, stl: stlGain, blk: blkGain, tov: pTov, pf: pfGain,
        fg: pFgm, fga: pFga, tp: pTpm, tpa: pTpa, ft: pFtm, fta: pFta
      });
    });

    if (!isPlayoff) {
      team.players.forEach(p => {
        if (p.injuryGamesLeft > 0) {
          p.injuryGamesLeft -= 1;
        } else {
          const risk = ((100 - p.durability) / 100) * 0.025 * cal.injuryScale;
          if (Math.random() < risk) {
            p.injuryGamesLeft = rollInjuryGames(p.durability);
          }
        }
      });
    }

    const totals = box.reduce((acc, r) => {
      for (const k of ['pts','reb','orb','drb','ast','stl','blk','tov','pf','fg','fga','tp','tpa','ft','fta']) {
        acc[k] = (acc[k] || 0) + r[k];
      }
      return acc;
    }, {});

    return { pts: totals.pts, box, totals };
  };

  let hRes = runSide(home, awayStr);
  let aRes = runSide(away, homeStr);
  if (hRes.pts === aRes.pts) {
    if (Math.random() < 0.5) hRes.pts += 3;
    else aRes.pts += 3;
  }
  return {
    homePts: hRes.homeTotals ? hRes.homeTotals.pts : hRes.pts,
    awayPts: aRes.awayTotals ? aRes.awayTotals.pts : aRes.pts,
    homeBox: hRes.box,
    awayBox: aRes.box,
    homeTotals: hRes.totals,
    awayTotals: aRes.totals
  };
}

function stepRegularDay() {
  const day = state.simState.currentDay + 1;
  const games = [];
  for (let i = 0; i < 30; i += 2) {
    const h = state.teams[(i + day) % 30];
    const a = state.teams[(i + day + 1) % 30];
    if (h.gamesPlayed >= 82 || a.gamesPlayed >= 82) continue;
    const res = simulateGame(h, a, false);
    h.gamesPlayed++; a.gamesPlayed++;
    h.ptsFor += res.homeTotals.pts; h.ptsAgainst += res.awayTotals.pts;
    a.ptsFor += res.awayTotals.pts; a.ptsAgainst += res.homeTotals.pts;
    if (res.homePts > res.awayPts) { h.wins++; a.losses++; }
    else { a.wins++; h.losses++; }

    games.push({
      id: `d${day}_${h.id}_${a.id}`,
      day,
      homeId: h.id,
      awayId: a.id,
      homeName: h.name,
      awayName: a.name,
      homePts: res.homePts,
      awayPts: res.awayPts,
      homeBox: res.homeBox,
      awayBox: res.awayBox,
      homeTotals: res.homeTotals,
      awayTotals: res.awayTotals
    });
  }

  state.simState.currentDay = day;
  state.dailyLog.unshift({ day, games });
  state.dailyLog = state.dailyLog.slice(0, 30);
  state.awardsForecast = computeAwards(true);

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

function computeAwards(isForecast = false) {
  const all = state.teams.flatMap(t => {
    const winPct = t.gamesPlayed > 0 ? t.wins / t.gamesPlayed : 0.5;
    return t.players.map(p => ({ ...p, teamId: t.id, conf: t.conference, teamWins: t.wins, winPct }));
  });

  const minGp = isForecast ? Math.max(1, Math.floor((state.simState.currentDay || 1) * 0.25)) : 40;
  const gpOk = all.filter(p => p.stats.gp >= minGp);
  const pool = gpOk.length >= 20 ? gpOk : all.filter(p => p.stats.gp > 0);
  if (!pool.length) return null;

  const ppg = p => p.stats.pts / Math.max(1, p.stats.gp);
  const rpg = p => p.stats.reb / Math.max(1, p.stats.gp);
  const apg = p => p.stats.ast / Math.max(1, p.stats.gp);
  const spg = p => p.stats.stl / Math.max(1, p.stats.gp);
  const bpg = p => p.stats.blk / Math.max(1, p.stats.gp);
  const stocks = p => spg(p) + bpg(p);

  // 戰績加分比重：個人表現為主，戰績適度拉開差距（戰績差但數據爆表仍能入選）
  const mvpScore = p => ppg(p) * 1.0 + rpg(p) * 0.75 + apg(p) * 0.9 + stocks(p) * 1.2 + p.winPct * 14;
  const dpoyScore = p => rpg(p) * 0.8 + spg(p) * 4.5 + bpg(p) * 4.2 + p.winPct * 8;
  const sixthPool = pool.filter(p => p.stats.gp > 0 && (p.stats.gs / p.stats.gp) < 0.5);
  const smoyScore = p => ppg(p) * 1.1 + rpg(p) * 0.6 + apg(p) * 0.8 + p.winPct * 6;
  const allNbaScore = p => ppg(p) * 1.0 + rpg(p) * 0.65 + apg(p) * 0.8 + stocks(p) * 1.0 + p.winPct * 9;
  const allDefScore = p => rpg(p) * 0.65 + spg(p) * 4.2 + bpg(p) * 4.0 + p.winPct * 6;
  const allStarScore = p => ppg(p) * 1.0 + rpg(p) * 0.6 + apg(p) * 0.75 + stocks(p) * 0.8 + p.winPct * 7;

  const byScore = (arr, fn) => [...arr].sort((a, b) => fn(b) - fn(a));

  const mvp = byScore(pool, mvpScore)[0];
  const dpoy = byScore(pool, dpoyScore)[0];
  const smoy = byScore(sixthPool.length ? sixthPool : pool, smoyScore)[0];

  if (isForecast) {
    return { mvp, dpoy, smoy };
  }

  const allNbaSorted = byScore(pool, allNbaScore);
  const allDefSorted = byScore(pool, allDefScore);
  const eastStars = byScore(pool.filter(p => p.conf === 'East'), allStarScore).slice(0, 12);
  const westStars = byScore(pool.filter(p => p.conf === 'West'), allStarScore).slice(0, 12);

  state.awards = {
    mvp,
    dpoy,
    smoy,
    scoringLeader: byScore(pool, ppg)[0],
    rebLeader: byScore(pool, rpg)[0],
    astLeader: byScore(pool, apg)[0],
    allNba: [
      allNbaSorted.slice(0, 5),
      allNbaSorted.slice(5, 10),
      allNbaSorted.slice(10, 15)
    ],
    allDef: [
      allDefSorted.slice(0, 5),
      allDefSorted.slice(5, 10)
    ],
    allStars: { east: eastStars, west: westStars }
  };
  return state.awards;
}
function tick() {
  if (!state || isTicking || state.simState.status !== 'running') return;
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

async function resetSim() {
  stopSim('idle');
  const keepCal = { ...state.calibration };

  try {
    const freshTeams = await fetchDefaultRosterTeams();
    state.teams = freshTeams;
    state.meta.source = 'nba_roster_30teams.json';
    state.meta.rosterSource = ROSTER_URL;
    state.meta.updatedAt = new Date().toISOString();
    clearAlert();
  } catch (err) {
    // 抓不到新名單就先退回只重置戰績，並在畫面提示
    showAlert(`重置時無法載入新名單：${err.message}`);
    state.teams = state.teams.map(t => ({
      ...t, wins: 0, losses: 0, ptsFor: 0, ptsAgainst: 0, gamesPlayed: 0,
      players: t.players.map(p => ({ ...p, injuryGamesLeft: 0, stats: emptyStats() }))
    }));
  }

  state.calibration = keepCal;
  state.dailyLog = [];
  state.postseason = { champion: null, fmvp: null, playIn: [], series: [] };
  state.awards = null;
  state.awardsForecast = null;
  state.simState = { phase: 'idle', status: 'idle', currentDay: 0, totalDays: TOTAL_DAYS, dayDelayMs: DAY_DELAY_MS };
  saveState();
  render();
}

function updateButtons() {
  const running = state.simState.status === 'running';
  const paused = state.simState.status === 'paused';
  const btnStart = document.getElementById('btnStart');
  const btnPause = document.getElementById('btnPause');
  if (btnStart) {
    btnStart.disabled = running;
    btnStart.textContent = paused ? '繼續模擬' : '開始模擬';
  }
  if (btnPause) btnPause.disabled = !running;
}

function renderSidebar() {
  const headings = Array.from(document.querySelectorAll('h2, h3'));
  const rosterHeading = headings.find(el => el.textContent.includes('30 隊名單'));
  const calHeading = headings.find(el => el.textContent.includes('現實校準係數'));

  // 1. 左側舊的「現實校準係數」卡片：只要不在 #tab-settings 內就先隱藏
  const calCard = calHeading?.closest('.panel, .card, section');
  if (calCard && !calCard.closest('#tab-settings')) {
    calCard.style.display = 'none';
  }

  // 2. 左側「聯盟 30 隊名單」卡片與整個側邊欄：只在 roster 分頁顯示
  const rosterCard = rosterHeading?.closest('.panel, .card, section') || document.getElementById('teamList')?.parentElement;
  const sidebarEl = rosterCard?.closest('aside, .sidebar') || document.getElementById('sidebar');
  const showRoster = activeTab === 'roster';

  if (rosterCard) rosterCard.style.display = showRoster ? '' : 'none';
  if (sidebarEl) sidebarEl.style.display = showRoster ? '' : 'none';
  const layoutEl = sidebarEl?.parentElement;
  if (layoutEl) {
    layoutEl.style.gridTemplateColumns = showRoster ? '' : '1fr';
  }
  if (!showRoster) return;

  let listEl = document.getElementById('teamList');
  if (!listEl && rosterHeading) {
    listEl = rosterHeading.parentElement.querySelector('.team-list') || document.createElement('div');
    listEl.id = 'teamList';
    listEl.className = 'team-list';
    if (!listEl.parentElement) rosterHeading.insertAdjacentElement('afterend', listEl);
  }
  if (!listEl) return;

  listEl.innerHTML = state.teams.map((t, idx) => `
    <div class="team-item ${t.id === selectedTeamId ? 'active' : ''}" data-id="${t.id}" data-idx="${idx}" style="cursor:pointer;display:flex;justify-content:space-between;padding:6px 8px;border-radius:6px;">
      <span><strong>${t.id}</strong> ${t.name.split(' ').pop()}</span>
      <span>${t.wins}-${t.losses}</span>
    </div>`).join('');
}

function render() {
  try {
    renderSidebar();
    renderTabs();
    renderStatsTab();
    updateButtons();
  } catch (err) {
    console.error('render() 發生錯誤：', err);
  }
}
function renderStatsTab() {
  const host = document.getElementById('tab-stats');
  if (!host || !state) return;

  const subNav = `
    <div style="display:flex;gap:8px;margin-bottom:12px">
      <button class="btn small ${statsSubTab === 'players' ? 'active' : ''}" data-sub="players">球員數據</button>
      <button class="btn small ${statsSubTab === 'teams' ? 'active' : ''}" data-sub="teams">球隊數據</button>
      <button class="btn small ${statsSubTab === 'leaders' ? 'active' : ''}" data-sub="leaders">領先聯盟數據</button>
    </div>`;

  // 統一的欄位定義（依你的指定順序）
  const cols = [
    { key: 'pts', label: 'PTS', color: '#facc15', bold: true, fmt: r => r.pts.toFixed(1) },
    { key: 'reb', label: 'REB', fmt: r => r.reb.toFixed(1) },
    { key: 'ast', label: 'AST', fmt: r => r.ast.toFixed(1) },
    { key: 'stl', label: 'STL', fmt: r => r.stl.toFixed(1) },
    { key: 'blk', label: 'BLK', fmt: r => r.blk.toFixed(1) },
    { key: 'tov', label: 'TOV', fmt: r => r.tov.toFixed(1) },
    { key: 'pf',  label: 'PF',  fmt: r => r.pf.toFixed(1) },
    { key: 'gp',  label: 'GP',  fmt: r => r.gp },
    { key: 'gs',  label: 'GS',  fmt: r => r.gs },
    { key: 'mp',  label: 'MP',  fmt: r => r.mp.toFixed(1) },
    { key: 'fg',  label: 'FG',  fmt: r => r.fg.toFixed(1) },
    { key: 'fga', label: 'FGA', fmt: r => r.fga.toFixed(1) },
    { key: 'fgPct', label: 'FG%', fmt: r => formatPct(r.raw.fg, r.raw.fga) },
    { key: 'tp',  label: '3P',  fmt: r => r.tp.toFixed(1) },
    { key: 'tpa', label: '3PA', fmt: r => r.tpa.toFixed(1) },
    { key: 'tpPct', label: '3P%', fmt: r => formatPct(r.raw.tp, r.raw.tpa) },
    { key: 'p2',  label: '2P',  fmt: r => r.p2.toFixed(1) },
    { key: 'p2a', label: '2PA', fmt: r => r.p2a.toFixed(1) },
    { key: 'p2Pct', label: '2P%', fmt: r => formatPct(r.raw.p2, r.raw.p2a) },
    { key: 'efgPct', label: 'eFG%', fmt: r => formatPct(r.raw.fg + 0.5 * r.raw.tp, r.raw.fga) },
    { key: 'ft',  label: 'FT',  fmt: r => r.ft.toFixed(1) },
    { key: 'fta', label: 'FTA', fmt: r => r.fta.toFixed(1) },
    { key: 'ftPct', label: 'FT%', fmt: r => formatPct(r.raw.ft, r.raw.fta) },
    { key: 'orb', label: 'ORB', fmt: r => r.orb.toFixed(1) },
    { key: 'drb', label: 'DRB', fmt: r => r.drb.toFixed(1) }
  ];

  // 把球員資料轉成可直接排序的物件
  const buildPlayerRow = (p, teamId) => {
    const raw = normalizePlayerStats(p.stats);
    const g = raw.g > 0 ? raw.g : 1;
    return {
      id: p.id,
      name: p.name,
      teamId,
      raw,
      pts: raw.pts / g,
      reb: raw.trb / g,
      ast: raw.ast / g,
      stl: raw.stl / g,
      blk: raw.blk / g,
      tov: raw.tov / g,
      pf: raw.pf / g,
      gp: raw.g,
      gs: raw.gs,
      mp: raw.mp / g,
      fg: raw.fg / g,
      fga: raw.fga / g,
      fgPct: raw.fga > 0 ? raw.fg / raw.fga : 0,
      tp: raw.tp / g,
      tpa: raw.tpa / g,
      tpPct: raw.tpa > 0 ? raw.tp / raw.tpa : 0,
      p2: raw.p2 / g,
      p2a: raw.p2a / g,
      p2Pct: raw.p2a > 0 ? raw.p2 / raw.p2a : 0,
      efgPct: raw.fga > 0 ? (raw.fg + 0.5 * raw.tp) / raw.fga : 0,
      ft: raw.ft / g,
      fta: raw.fta / g,
      ftPct: raw.fta > 0 ? raw.ft / raw.fta : 0,
      orb: raw.orb / g,
      drb: raw.drb / g
    };
  };

  // 共用的可排序表格產生器
  const renderSortableTable = (rows, showTeamCol) => {
    const sorted = [...rows].sort((a, b) => (b[statsSortKey] ?? 0) - (a[statsSortKey] ?? 0));
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th class="num">#</th>
              <th>球員</th>
              ${showTeamCol ? '<th>球隊</th>' : ''}
              ${cols.map(c => {
                const isActive = statsSortKey === c.key;
                return `<th class="num" data-sort-key="${c.key}" style="cursor:pointer;user-select:none;white-space:nowrap;${isActive ? 'color:#38bdf8;text-decoration:underline;' : (c.color ? `color:${c.color};` : '')}">${c.label}${isActive ? ' ▼' : ''}</th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>
            ${sorted.map((r, i) => `
              <tr>
                <td class="num" style="color:#94a3b8">${i + 1}</td>
                <td><span class="player-link" data-player-id="${r.id}" style="cursor:pointer;color:#7dd3fc;text-decoration:underline">${r.name}</span></td>
                ${showTeamCol ? `<td>${r.teamId}</td>` : ''}
                ${cols.map(c => {
                  const style = c.bold && c.color ? `font-weight:700;color:${c.color}` : (statsSortKey === c.key ? 'font-weight:600;color:#e0f2fe' : '');
                  return `<td class="num" style="${style}">${c.fmt(r)}</td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  };

  let bodyHtml = '';

  if (statsSubTab === 'players') {
    const team = state.teams[statsTeamIdx] || state.teams[0];
    selectedTeamId = team.id;

    const sideBtnStyle = (side) =>
      `position:fixed;${side}:12px;top:50%;transform:translateY(-50%);z-index:50;` +
      `width:40px;height:64px;border-radius:10px;border:1px solid #334155;` +
      `background:rgba(15,23,42,0.88);color:#e2e8f0;font-size:1.2rem;cursor:pointer;`;

    const rows = team.players.map(p => buildPlayerRow(p, team.id));
    bodyHtml = `
      <button id="prevTeamBtn" style="${sideBtnStyle('left')}" aria-label="上一隊">◀</button>
      <button id="nextTeamBtn" style="${sideBtnStyle('right')}" aria-label="下一隊">▶</button>
      <div class="panel" style="margin:0 44px">
        <h2 style="margin-top:0">${team.name}（${team.id}）球員數據</h2>
        <p style="color:#94a3b8;font-size:0.85rem;margin:-4px 0 10px">點擊上方任一數據名稱，即可依該項由高到低排序。</p>
        ${renderSortableTable(rows, false)}
      </div>`;
  } else if (statsSubTab === 'teams') {
    bodyHtml = `
      <div class="panel">
        <h2 style="margin-top:0">球隊數據（場均）</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>球隊</th><th class="num">W-L</th>
                <th class="num" style="color:#facc15">PTS</th><th class="num">REB</th><th class="num">AST</th>
                <th class="num">STL</th><th class="num">BLK</th><th class="num">TOV</th><th class="num">PF</th>
              </tr>
            </thead>
            <tbody>
              ${state.teams.map(t => {
                const gp = Math.max(1, t.gamesPlayed);
                const sum = k => t.players.reduce((a, p) => a + (p.stats?.[k] || 0), 0) / gp;
                return `<tr>
                  <td>${t.name}</td><td class="num">${t.wins}-${t.losses}</td>
                  <td class="num" style="font-weight:700;color:#facc15">${(t.ptsFor / gp).toFixed(1)}</td>
                  <td class="num">${sum('reb').toFixed(1)}</td>
                  <td class="num">${sum('ast').toFixed(1)}</td>
                  <td class="num">${sum('stl').toFixed(1)}</td>
                  <td class="num">${sum('blk').toFixed(1)}</td>
                  <td class="num">${sum('tov').toFixed(1)}</td>
                  <td class="num">${sum('pf').toFixed(1)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } else {
    const allRows = state.teams.flatMap(t => t.players.map(p => buildPlayerRow(p, t.id)));
    bodyHtml = `
      <div class="panel">
        <h2 style="margin-top:0">領先聯盟數據（全聯盟球員）</h2>
        <p style="color:#94a3b8;font-size:0.85rem;margin:-4px 0 10px">點擊上方任一數據名稱，即可將全聯盟球員依該項由高到低排名。</p>
        ${renderSortableTable(allRows, true)}
      </div>`;
  }

  host.innerHTML = subNav + bodyHtml;

  // 切換子分頁
  host.querySelectorAll('[data-sub]').forEach(btn => {
    btn.onclick = () => { statsSubTab = btn.dataset.sub; renderStatsTab(); };
  });

  // 點擊表頭排序
  host.querySelectorAll('[data-sort-key]').forEach(th => {
    th.onclick = () => {
      statsSortKey = th.dataset.sortKey;
      renderStatsTab();
    };
  });

  // 左右切隊
  const prevBtn = document.getElementById('prevTeamBtn');
  const nextBtn = document.getElementById('nextTeamBtn');
  if (prevBtn) prevBtn.onclick = () => {
    statsTeamIdx = (statsTeamIdx - 1 + state.teams.length) % state.teams.length;
    renderStatsTab();
  };
  if (nextBtn) nextBtn.onclick = () => {
    statsTeamIdx = (statsTeamIdx + 1) % state.teams.length;
    renderStatsTab();
  };
}
function renderTabs() {
  if (!state) return;
  const s = state.simState;

  const phaseBadge = document.getElementById('phaseBadge');
  const dayText = document.getElementById('dayText');
  const dayFill = document.getElementById('dayFill');
  if (phaseBadge) {
    phaseBadge.textContent =
      s.phase === 'regular' ? '例行賽進行中'
      : s.phase === 'playoffs' ? '季後賽進行中'
      : s.status === 'finished' ? '賽季已結束'
      : '休賽期／待命';
  }
  if (dayText) dayText.textContent = `Day ${s.currentDay} / ${s.totalDays}`;
  if (dayFill) dayFill.style.width = `${Math.min(100, (s.currentDay / Math.max(1, s.totalDays)) * 100)}%`;

  // 季後賽開打或賽季結束才顯示季後賽分頁
  const showPlayoffsTab = s.phase === 'playoffs' || s.status === 'finished' || (state.postseason?.series?.length > 0);
  const playoffsTabBtn = document.querySelector('.tab[data-tab="playoffs"]');
  if (playoffsTabBtn) {
    playoffsTabBtn.style.display = showPlayoffsTab ? '' : 'none';
    if (!showPlayoffsTab && activeTab === 'playoffs') {
      activeTab = 'overview';
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'overview'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-overview'));
    }
  }

  const renderConfStandings = (conf, title) => {
    const list = state.teams
      .filter(t => t.conference === conf)
      .sort((a, b) => b.wins - a.wins || (b.ptsFor - b.ptsAgainst) - (a.ptsFor - a.ptsAgainst));
    return `
      <div class="panel" style="height:100%;margin:0;min-width:0">
        <h3 style="margin-top:0">${title}</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>#</th><th>球隊</th><th class="num">W-L</th></tr></thead>
            <tbody>
              ${list.map((t, i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td>${t.name}</td>
                  <td class="num">${t.wins}-${t.losses}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  };

  const overviewEl = document.getElementById('tab-overview');
  if (overviewEl) {
    overviewEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:stretch;width:100%;min-height:70vh">
        ${renderConfStandings('West', '西區戰績')}
        ${renderConfStandings('East', '東區戰績')}
        <div class="panel" style="grid-column:span 2;height:100%;margin:0;min-width:0;overflow-y:auto">
          <h3 style="margin-top:0">每日戰況（點擊比分查看 Box Score）</h3>
          ${state.dailyLog.length
            ? state.dailyLog.map((entry, dIdx) => {
                if (typeof entry === 'string') {
                  return `<div style="padding:6px 0;border-bottom:1px solid #1e293b">${entry}</div>`;
                }
                return `
                  <div style="padding:8px 0;border-bottom:1px solid #1e293b">
                    <div style="font-weight:700;margin-bottom:6px;color:#93c5fd">Day ${entry.day}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px">
                      ${(entry.games || []).map((g, gIdx) => `
                        <button class="btn small game-box-btn" data-day-idx="${dIdx}" data-game-idx="${gIdx}" style="cursor:pointer">
                          ${g.homeId} ${g.homePts} - ${g.awayPts} ${g.awayId}
                        </button>
                      `).join('')}
                    </div>
                  </div>`;
              }).join('')
            : '<p style="color:#94a3b8">尚未開始模擬。</p>'}
        </div>
      </div>
    `;
  }

  const rosterEl = document.getElementById('tab-roster');
  if (rosterEl) {
    const team = state.teams.find(t => String(t.id) === String(selectedTeamId)) || state.teams[0];
    rosterEl.innerHTML = `
      <div class="panel">
        <h2>${team.name}（${team.conference}）陣容與輪換</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>球員</th><th>位置</th><th class="num">OVR</th><th class="num">USG%</th><th class="num">耐久</th><th class="num">傷停</th></tr></thead>
            <tbody>
              ${team.players.map(p => `
                <tr>
                  <td><span class="player-link" data-player-id="${p.id}" style="cursor:pointer;color:#7dd3fc;text-decoration:underline">${p.name}</span></td>
                  <td>${p.pos}</td><td class="num">${p.ovr}</td>
                  <td class="num">${p.usage}</td><td class="num">${p.durability}</td>
                  <td class="num">${p.injuryGamesLeft ? p.injuryGamesLeft + ' 場' : '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const regularEl = document.getElementById('tab-regular');
  if (regularEl) {
    const sorted = [...state.teams].sort((a, b) => b.wins - a.wins || (b.ptsFor - b.ptsAgainst) - (a.ptsFor - a.ptsAgainst));
    regularEl.innerHTML = `
      <div class="panel">
        <h2>30 隊例行賽戰績</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>#</th><th>球隊</th><th>分區</th><th class="num">W-L</th></tr></thead>
            <tbody>
              ${sorted.map((t, i) => `
                <tr>
                  <td>${i + 1}</td><td>${t.name}</td><td>${t.conference}</td>
                  <td class="num">${t.wins}-${t.losses}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const playoffsEl = document.getElementById('tab-playoffs');
  if (playoffsEl) {
    const ps = state.postseason;
    playoffsEl.innerHTML = `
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
  }

  const awardsEl = document.getElementById('tab-awards');
  if (awardsEl) {
    const aw = state.awards;
    const fc = state.awardsForecast || (s.currentDay > 0 ? computeAwards(true) : null);
    const fmtPlayer = p => p
      ? `${p.name} (${p.teamId}) — ${(p.stats.pts / Math.max(1, p.stats.gp)).toFixed(1)} PPG / ${(p.stats.reb / Math.max(1, p.stats.gp)).toFixed(1)} RPG / ${(p.stats.ast / Math.max(1, p.stats.gp)).toFixed(1)} APG`
      : '-';

    awardsEl.innerHTML = !aw ? `
      <div class="panel">
        <h2>獎項預測（季後賽前即時更新）</h2>
        ${!fc ? '<p style="color:#94a3b8">開始模擬後會自動更新最可能獲獎的球員。</p>' : `
          <ul>
            <li><strong>MVP 預測</strong>：${fmtPlayer(fc.mvp)}</li>
            <li><strong>DPOY 預測</strong>：${fmtPlayer(fc.dpoy)}</li>
            <li><strong>最佳第六人預測</strong>：${fmtPlayer(fc.smoy)}</li>
          </ul>
        `}
      </div>
    ` : `
      <div class="panel">
        <h2>年度獎項與數據王</h2>
        <ul>
          <li><strong>MVP</strong>：${fmtPlayer(aw.mvp)}</li>
          <li><strong>DPOY</strong>：${fmtPlayer(aw.dpoy)}</li>
          <li><strong>最佳第六人</strong>：${fmtPlayer(aw.smoy)}</li>
          <li><strong>得分王</strong>：${aw.scoringLeader.name} (${aw.scoringLeader.teamId}) — ${(aw.scoringLeader.stats.pts / Math.max(1, aw.scoringLeader.stats.gp)).toFixed(1)} PPG</li>
          <li><strong>籃板王</strong>：${aw.rebLeader.name} (${aw.rebLeader.teamId}) — ${(aw.rebLeader.stats.reb / Math.max(1, aw.rebLeader.stats.gp)).toFixed(1)} RPG</li>
          <li><strong>助攻王</strong>：${aw.astLeader.name} (${aw.astLeader.teamId}) — ${(aw.astLeader.stats.ast / Math.max(1, aw.astLeader.stats.gp)).toFixed(1)} APG</li>
        </ul>
        <h3 style="margin:14px 0 6px;font-size:0.95rem">年度最佳陣容</h3>
        ${aw.allNba.map((team, idx) => `<div style="margin-bottom:6px"><strong>第 ${idx + 1} 隊：</strong>${team.map(p => `${p.name} (${p.teamId})`).join('、')}</div>`).join('')}
        <h3 style="margin:14px 0 6px;font-size:0.95rem">年度最佳防守陣容</h3>
        ${aw.allDef.map((team, idx) => `<div style="margin-bottom:6px"><strong>第 ${idx + 1} 隊：</strong>${team.map(p => `${p.name} (${p.teamId})`).join('、')}</div>`).join('')}
        <h3 style="margin:14px 0 6px;font-size:0.95rem">全明星陣容</h3>
        <div style="margin-bottom:6px"><strong>東區：</strong>${aw.allStars.east.map(p => `${p.name} (${p.teamId})`).join('、')}</div>
        <div><strong>西區：</strong>${aw.allStars.west.map(p => `${p.name} (${p.teamId})`).join('、')}</div>
      </div>
    `;
  }
  const settingsEl = document.getElementById('tab-settings');
  if (settingsEl) {
    const c = state.calibration;
    const delaySec = Math.max(0.2, (state.simState.dayDelayMs || DAY_DELAY_MS) / 1000);
    settingsEl.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0">模擬設定</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
          <label>命中率倍率 (fgScale)：<input id="setFg" type="number" step="0.01" value="${c.fgScale}"></label>
          <label>三分率倍率 (threeRateScale)：<input id="set3p" type="number" step="0.01" value="${c.threeRateScale}"></label>
          <label>失誤倍率 (tovScale)：<input id="setTov" type="number" step="0.01" value="${c.tovScale}"></label>
          <label>傷病倍率 (injuryScale)：<input id="setInj" type="number" step="0.05" value="${c.injuryScale}"></label>
          <label>回合節奏 (pace)：<input id="setPace" type="number" step="1" value="${c.pace}"></label>
          <label>每日模擬間隔（秒）：<input id="setDelay" type="number" step="0.1" min="0.2" value="${delaySec}"></label>
          <label>整體不穩定倍率 (volatility)：<input id="setVol" type="number" step="0.05" min="0" max="2.5" value="${c.volatility ?? 1}"></label>
        </div>
        <div style="display:flex;gap:8px;margin-top:14px;">
          <button id="btnSaveSettings" class="btn">套用設定</button>
          <button id="btnResetSettings" class="btn">恢復預設</button>
        </div>
      </div>`;

    document.getElementById('btnSaveSettings').onclick = () => {
      
      state.calibration.fgScale = Number(document.getElementById('setFg').value);
      state.calibration.threeRateScale = Number(document.getElementById('set3p').value);
      state.calibration.tovScale = Number(document.getElementById('setTov').value);
      state.calibration.injuryScale = Number(document.getElementById('setInj').value);
      state.calibration.pace = Number(document.getElementById('setPace').value);
      state.calibration.volatility = Number(document.getElementById('setVol').value);
      clampCal();
      const nextSec = Math.max(0.2, Number(document.getElementById('setDelay').value) || 1);
      state.simState.dayDelayMs = Math.round(nextSec * 1000);
      if (simTimer) {
        clearInterval(simTimer);
        simTimer = setInterval(tick, state.simState.dayDelayMs);
      }
      saveState();
      render();
    };

    document.getElementById('btnResetSettings').onclick = () => {
      state.calibration = { ...DEFAULT_CALIBRATION };
      state.simState.dayDelayMs = DAY_DELAY_MS;
      saveState();
      render();
    };
  }
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.onclick = () => {
      activeTab = tab.dataset.tab;
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${activeTab}`));
      render();
    };
  });
  const teamListEl = document.getElementById('teamList');
  if (teamListEl && !teamListEl.dataset.boundClick) {
    teamListEl.dataset.boundClick = '1';
    teamListEl.addEventListener('click', (e) => {
      const item = e.target.closest('.team-item');
        if (!item) return;
      const id = item.dataset.id;
      const idx = Number(item.dataset.idx);
      if (!id) return;
      selectedTeamId = id;
      if (Number.isFinite(idx)) statsTeamIdx = idx;
      render();
    });
  }
  document.getElementById('btnStart').onclick = startSim;
  document.getElementById('btnPause').onclick = pauseSim;
  document.getElementById('btnReset').onclick = resetSim;
  document.getElementById('btnResetCal').onclick = () => {
    state.calibration = { ...DEFAULT_CALIBRATION };
    saveState(); renderSidebar();
  };

  const btnExport = document.getElementById('btnExport');
  if (btnExport) {
    btnExport.onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      a.download = 'nba-myleague-sim.json';
      a.click();
    };
  }

  const fileImport = document.getElementById('fileImport');
  if (fileImport) {
    fileImport.onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.teams) || data.teams.length !== 30) throw new Error('存檔缺少 30 隊資料');

        // 嚴格只讀最新 nba_roster_30teams.json
        const rosterTeams = await fetchDefaultRosterTeams();

        // 若要「直接拒絕舊名單」而非覆蓋，改用下面這段：
        // if (data.meta?.rosterSource !== ROSTER_URL) {
        //   throw new Error('此存檔不是最新名單來源，已拒絕匯入。');
        // }

        stopSim('idle');
        state = {
          ...createInitialState(rosterTeams, 'nba_roster_30teams.json'),
          ...data,
          teams: rosterTeams, // 強制換成新名單，避免舊陣容灌回
          calibration: { ...DEFAULT_CALIBRATION, ...(data.calibration || {}) },
          meta: {
            ...(data.meta || {}),
            source: 'nba_roster_30teams.json',
            rosterSource: ROSTER_URL,
            updatedAt: new Date().toISOString()
          }
        };
        clampCal();
        saveState();
        clearAlert();
        render();
      } catch (err) {
        showAlert(err?.message || 'JSON 存檔格式不符或無法載入新名單，已保留原本資料。');
      }
      e.target.value = '';
    };
  }

  const rosterImportEl = document.getElementById('rosterImport');
  if (rosterImportEl && typeof bindRosterImportInput === 'function') {
    bindRosterImportInput(rosterImportEl, (newTeams) => {
      stopSim('idle');
      state.teams = newTeams;
      selectedTeamId = state.teams[0]?.id || selectedTeamId;
      state.meta.source = 'importedRoster';
      state.meta.updatedAt = new Date().toISOString();
      saveState();
      clearAlert();
      render();
    });
  }
}
async function boot() {
  try {
    state = await loadStateAsync();
    clampCal();
    selectedTeamId = state.teams[0]?.id || 'ATL';
    bindEvents();
    render();
  } catch (err) {
    console.error(err);
    showAlert(err.message || '無法載入 nba_roster_30teams.json，已停止使用舊名單。');
  }
}

boot();

function formatPct(num, den) {
  if (!den || den <= 0) return '.000';
  return (num / den).toFixed(3).replace(/^0/, '');
}

function safeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePlayerStats(raw) {
  const s = raw || {};
  const g = safeNum(s.gp ?? s.g);
  const gs = safeNum(s.gs);
  const mp = safeNum(s.mp);
  const fga = safeNum(s.fga);
  const fg = safeNum(s.fgm ?? s.fg);
  const tpa = safeNum(s.tpa);
  const tp = safeNum(s.tpm ?? s.tp);
  const fta = safeNum(s.fta);
  const ft = safeNum(s.ftm ?? s.ft);
  const orb = safeNum(s.orb);
  const drb = safeNum(s.drb);
  const trb = safeNum(s.reb ?? s.trb ?? (orb + drb));
  const ast = safeNum(s.ast);
  const stl = safeNum(s.stl);
  const blk = safeNum(s.blk);
  const tov = safeNum(s.tov);
  const pf = safeNum(s.pf);
  const pts = safeNum(s.pts);
  const p2a = Math.max(0, fga - tpa);
  const p2 = Math.max(0, fg - tp);
  return { g, gs, mp, fg, fga, tp, tpa, p2, p2a, ft, fta, orb, drb, trb, ast, stl, blk, tov, pf, pts };
}

function openPlayerStatsModal(playerId) {
  let foundTeam = null;
  let foundPlayer = null;
  for (const t of state?.teams || []) {
    const p = (t.players || []).find(x => x.id === playerId);
    if (p) { foundTeam = t; foundPlayer = p; break; }
  }
  if (!foundPlayer) return;

  const s = normalizePlayerStats(foundPlayer.stats);
  const div = s.g > 0 ? s.g : 1;
  const row = (label, isAvg, color = '') => `
    <tr style="border-top:1px solid #2b3446;${color ? `color:${color};` : ''}">
      <td style="padding:8px;text-align:left;font-weight:${isAvg ? '600' : '400'};">${label}</td>
      <td style="padding:8px;font-weight:700;color:${isAvg ? '#facc15' : '#eef2f7'};">${isAvg ? (s.pts / div).toFixed(1) : s.pts}</td>
      <td style="padding:8px;">${isAvg ? (s.trb / div).toFixed(1) : s.trb}</td>
      <td style="padding:8px;">${isAvg ? (s.ast / div).toFixed(1) : s.ast}</td>
      <td style="padding:8px;">${isAvg ? (s.stl / div).toFixed(1) : s.stl}</td>
      <td style="padding:8px;">${isAvg ? (s.blk / div).toFixed(1) : s.blk}</td>
      <td style="padding:8px;">${isAvg ? (s.tov / div).toFixed(1) : s.tov}</td>
      <td style="padding:8px;">${isAvg ? (s.pf / div).toFixed(1) : s.pf}</td>
      <td style="padding:8px;">${s.g}</td>
      <td style="padding:8px;">${s.gs}</td>
      <td style="padding:8px;">${isAvg ? (s.mp / div).toFixed(1) : Math.round(s.mp)}</td>
      <td style="padding:8px;">${isAvg ? (s.fg / div).toFixed(1) : s.fg}</td>
      <td style="padding:8px;">${isAvg ? (s.fga / div).toFixed(1) : s.fga}</td>
      <td style="padding:8px;">${formatPct(s.fg, s.fga)}</td>
      <td style="padding:8px;">${isAvg ? (s.tp / div).toFixed(1) : s.tp}</td>
      <td style="padding:8px;">${isAvg ? (s.tpa / div).toFixed(1) : s.tpa}</td>
      <td style="padding:8px;">${formatPct(s.tp, s.tpa)}</td>
      <td style="padding:8px;">${isAvg ? (s.p2 / div).toFixed(1) : s.p2}</td>
      <td style="padding:8px;">${isAvg ? (s.p2a / div).toFixed(1) : s.p2a}</td>
      <td style="padding:8px;">${formatPct(s.p2, s.p2a)}</td>
      <td style="padding:8px;">${formatPct(s.fg + 0.5 * s.tp, s.fga)}</td>
      <td style="padding:8px;">${isAvg ? (s.ft / div).toFixed(1) : s.ft}</td>
      <td style="padding:8px;">${isAvg ? (s.fta / div).toFixed(1) : s.fta}</td>
      <td style="padding:8px;">${formatPct(s.ft, s.fta)}</td>
      <td style="padding:8px;">${isAvg ? (s.orb / div).toFixed(1) : s.orb}</td>
      <td style="padding:8px;">${isAvg ? (s.drb / div).toFixed(1) : s.drb}</td>
    </tr>`;

  document.getElementById('pmName').textContent = foundPlayer.name;
  document.getElementById('pmMeta').textContent = `${foundTeam.name} · ${foundPlayer.pos} · OVR ${foundPlayer.ovr} · USG ${foundPlayer.usage}`;
  document.getElementById('pmBody').innerHTML = row('場均', true, '#7dd3fc') + row('總計', false, '#cbd5e1');
  document.getElementById('playerStatsModal').style.display = 'flex';
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('.player-link');
  if (link) {
    openPlayerStatsModal(link.dataset.playerId);
    return;
  }
  if (e.target.id === 'pmClose' || e.target.id === 'playerStatsModal') {
    document.getElementById('playerStatsModal').style.display = 'none';
  }
});
let boxModalSubTab = 'home'; // 'home' | 'away' | 'compare'
let currentBoxGame = null;

function ensureGameBoxModal() {
  let modal = document.getElementById('gameBoxModal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'gameBoxModal';
  modal.style.cssText =
    'display:none;position:fixed;inset:0;background:rgba(2,6,23,0.78);z-index:100;' +
    'align-items:center;justify-content:center;padding:16px;';
  modal.innerHTML = `
    <div style="background:#0f172a;border:1px solid #334155;border-radius:12px;width:min(1150px,96vw);max-height:88vh;overflow:auto;padding:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 id="gbTitle" style="margin:0;">比賽數據</h3>
        <button id="gbClose" class="btn small">關閉</button>
      </div>
      <div id="gbTabs" style="display:flex;gap:8px;margin-bottom:12px;"></div>
      <div id="gbBody"></div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e) => {
    if (e.target.id === 'gbClose' || e.target.id === 'gameBoxModal') {
      modal.style.display = 'none';
    }
  });
  return modal;
}

function renderGameBoxModal() {
  const g = currentBoxGame;
  if (!g) return;
  const modal = ensureGameBoxModal();
  document.getElementById('gbTitle').textContent =
    `Day ${g.day}｜${g.homeName} (${g.homePts}) vs ${g.awayName} (${g.awayPts})`;

  const tabsEl = document.getElementById('gbTabs');
  tabsEl.innerHTML = `
    <button class="btn small ${boxModalSubTab === 'home' ? 'active' : ''}" data-gb-tab="home">${g.homeId} 球員數據</button>
    <button class="btn small ${boxModalSubTab === 'away' ? 'active' : ''}" data-gb-tab="away">${g.awayId} 球員數據</button>
    <button class="btn small ${boxModalSubTab === 'compare' ? 'active' : ''}" data-gb-tab="compare">球隊總數據比較</button>
  `;
  tabsEl.querySelectorAll('[data-gb-tab]').forEach(btn => {
    btn.onclick = () => {
      boxModalSubTab = btn.dataset.gbTab;
      renderGameBoxModal();
    };
  });

  const bodyEl = document.getElementById('gbBody');
  if (boxModalSubTab === 'compare') {
    const h = g.homeTotals || {};
    const a = g.awayTotals || {};
    const metrics = [
      ['得分 (PTS)', h.pts, a.pts],
      ['籃板 (REB)', h.reb, a.reb],
      ['進攻籃板 (ORB)', h.orb, a.orb],
      ['防守籃板 (DRB)', h.drb, a.drb],
      ['助攻 (AST)', h.ast, a.ast],
      ['抄截 (STL)', h.stl, a.stl],
      ['阻攻 (BLK)', h.blk, a.blk],
      ['失誤 (TOV)', h.tov, a.tov],
      ['犯規 (PF)', h.pf, a.pf],
      ['投籃 (FG/FGA)', `${h.fg}/${h.fga} (${formatPct(h.fg, h.fga)})`, `${a.fg}/${a.fga} (${formatPct(a.fg, a.fga)})`],
      ['三分 (3P/3PA)', `${h.tp}/${h.tpa} (${formatPct(h.tp, h.tpa)})`, `${a.tp}/${a.tpa} (${formatPct(a.tp, a.tpa)})`],
      ['罰球 (FT/FTA)', `${h.ft}/${h.fta} (${formatPct(h.ft, h.fta)})`, `${a.ft}/${a.fta} (${formatPct(a.ft, a.fta)})`]
    ];
    bodyEl.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th class="num" style="width:35%">${g.homeName} (${g.homeId})</th>
              <th style="text-align:center;width:30%">項目</th>
              <th style="width:35%">${g.awayName} (${g.awayId})</th>
            </tr>
          </thead>
          <tbody>
            ${metrics.map(([label, hv, av]) => `
              <tr>
                <td class="num" style="font-weight:600">${hv ?? 0}</td>
                <td style="text-align:center;color:#94a3b8">${label}</td>
                <td style="font-weight:600">${av ?? 0}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  } else {
    const box = boxModalSubTab === 'home' ? g.homeBox : g.awayBox;
    bodyEl.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>球員</th><th class="num" style="color:#facc15">PTS</th><th class="num">REB</th><th class="num">AST</th>
              <th class="num">STL</th><th class="num">BLK</th><th class="num">TOV</th><th class="num">PF</th>
              <th class="num">MP</th><th class="num">FG</th><th class="num">FGA</th><th class="num">FG%</th>
              <th class="num">3P</th><th class="num">3PA</th><th class="num">3P%</th>
              <th class="num">FT</th><th class="num">FTA</th><th class="num">FT%</th>
              <th class="num">ORB</th><th class="num">DRB</th>
            </tr>
          </thead>
          <tbody>
            ${(box || []).map(r => `
              <tr>
                <td><span class="player-link" data-player-id="${r.id}" style="cursor:pointer;color:#7dd3fc;text-decoration:underline">${r.name}</span></td>
                <td class="num" style="font-weight:700;color:#facc15">${r.pts}</td>
                <td class="num">${r.reb}</td><td class="num">${r.ast}</td>
                <td class="num">${r.stl}</td><td class="num">${r.blk}</td>
                <td class="num">${r.tov}</td><td class="num">${r.pf}</td>
                <td class="num">${r.mp}</td>
                <td class="num">${r.fg}</td><td class="num">${r.fga}</td><td class="num">${formatPct(r.fg, r.fga)}</td>
                <td class="num">${r.tp}</td><td class="num">${r.tpa}</td><td class="num">${formatPct(r.tp, r.tpa)}</td>
                <td class="num">${r.ft}</td><td class="num">${r.fta}</td><td class="num">${formatPct(r.ft, r.fta)}</td>
                <td class="num">${r.orb}</td><td class="num">${r.drb}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  modal.style.display = 'flex';
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.game-box-btn');
  if (!btn) return;
  const dIdx = Number(btn.dataset.dayIdx);
  const gIdx = Number(btn.dataset.gameIdx);
  const entry = state?.dailyLog?.[dIdx];
  const game = entry?.games?.[gIdx];
  if (!game) return;
  currentBoxGame = game;
  boxModalSubTab = 'home';
  renderGameBoxModal();
});
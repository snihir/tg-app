// Рушій слота «Солодка лавина»: поле 6x5, виграш за 8+ однакових будь-де,
// після виграшу символи зникають, нові падають зверху (каскад).
// Результат рахується один раз до анімації. Виплати цілі, у десятих частках ставки.
(function (root) {
  const COLS = 6, ROWS = 5, N = COLS * ROWS, SCATTER = 9;
  const NAMES = ['Сердце', 'Звезда', 'Бриллиант', 'Виноград', 'Яблоко', 'Вишня', 'Лимон', 'Апельсин', 'Конфета', 'Леденец'];
  // Вага символа на барабані. Останній - льодяник (скатер).
  const WEIGHTS = [7, 8, 9, 10, 10, 11, 11, 12, 12, 3];
  const TOTAL = WEIGHTS.reduce((a, b) => a + b, 0);
  // Виплата за 8-9, 10-11, 12+ однакових, у десятих частках ставки (10 = x1)
  const PAYS = [[180, 450, 900], [110, 270, 540], [70, 180, 360], [45, 110, 220], [36, 72, 144], [27, 54, 110], [18, 45, 90], [18, 36, 72], [18, 27, 54]];
  const SCATTER_PAY = { 4: 30, 5: 50, 6: 200 };
  const FS_START = 10, FS_RETRIGGER = 5, MAX_WIN = 50000;

  const cr = root.crypto || (typeof require === 'function' ? require('crypto').webcrypto : null);
  // Випадкове ціле [0,n) без зсуву: відкидаємо значення понад LIMIT
  function randInt(n) {
    const limit = Math.floor(4294967296 / n) * n;
    const b = new Uint32Array(1);
    for (;;) { cr.getRandomValues(b); if (b[0] < limit) return b[0] % n; }
  }
  function pick() {
    let r = randInt(TOTAL);
    for (let i = 0; i < WEIGHTS.length; i++) { r -= WEIGHTS[i]; if (r < 0) return i; }
  }
  const tier = c => (c >= 12 ? 2 : c >= 10 ? 1 : 0);

  function cascade(grid, free, mult, budget) {
    const steps = []; let x = 0;
    for (;;) {
      const cnt = Array(SCATTER + 1).fill(0);
      grid.forEach(s => cnt[s]++);
      const wins = [];
      for (let s = 0; s < SCATTER; s++) if (cnt[s] >= 8) wins.push({ sym: s, count: cnt[s], pay: PAYS[s][tier(cnt[s])] });
      if (!wins.length || x >= budget) break;
      let base = 0; wins.forEach(w => (base += w.pay));
      const m = free ? mult : 1;
      let stepX = base * m;
      if (x + stepX > budget) stepX = budget - x;
      x += stepX;
      const gone = new Set(wins.map(w => w.sym));
      const cells = []; grid.forEach((s, i) => { if (gone.has(s)) cells.push(i); });
      // гравітація по стовпцях: поле зберігається по рядках зверху вниз
      const next = grid.slice();
      for (let c = 0; c < COLS; c++) {
        const keep = [];
        for (let r = ROWS - 1; r >= 0; r--) { const s = grid[r * COLS + c]; if (!gone.has(s)) keep.push(s); }
        for (let r = ROWS - 1, k = 0; r >= 0; r--, k++) next[r * COLS + c] = k < keep.length ? keep[k] : pick();
      }
      steps.push({ wins, cells, mult: m, x: stepX, grid: next });
      grid = next;
      if (free) mult += 1;
    }
    return { steps, x, mult };
  }

  function round(free, mult, budget) {
    const grid = Array.from({ length: N }, pick);
    const sc = grid.filter(s => s === SCATTER).length;
    let scatterX = 0, fsAdd = 0;
    if (!free && sc >= 4) { scatterX = SCATTER_PAY[Math.min(sc, 6)]; fsAdd = FS_START; }
    if (free && sc >= 3) fsAdd = FS_RETRIGGER;
    const c = cascade(grid, free, mult, budget - scatterX);
    return { free, grid, scatters: sc, scatterX, fsAdd, steps: c.steps, x: scatterX + c.x, mult: c.mult };
  }

  // Повний платний спін: основна гра і, якщо випали льодяники, безкоштовні оберти
  function play() {
    const rounds = []; let x = 0;
    const r0 = round(false, 1, MAX_WIN); rounds.push(r0); x += r0.x;
    let left = r0.fsAdd, mult = 1;
    while (left > 0 && x < MAX_WIN) {
      left--;
      const r = round(true, mult, MAX_WIN - x);
      rounds.push(r); x += r.x; mult = r.mult; left += r.fsAdd;
    }
    return { rounds, x };
  }

  // Симуляція для оцінки RTP (це оцінка, а не точний перебір)
  function stats(n) {
    let sum = 0, hit = 0, profit = 0, fs = 0, max = 0;
    for (let i = 0; i < n; i++) {
      const p = play(); sum += p.x; if (p.x > 0) hit++; if (p.x > 10) profit++; if (p.rounds.length > 1) fs++; if (p.x > max) max = p.x;
    }
    return { n, rtp: sum / n / 10, hit: hit / n, profit: profit / n, fs: fs / n, max: max / 10 };
  }

  const API = { COLS, ROWS, N, SCATTER, NAMES, WEIGHTS, PAYS, SCATTER_PAY, FS_START, FS_RETRIGGER, MAX_WIN, play, stats };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SweetEngine = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);

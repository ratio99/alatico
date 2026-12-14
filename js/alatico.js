const canvas = document.getElementById('gameCanvas'), ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const resetBtn = document.getElementById('resetBtn');

    const W = 480, H = 720;

    // ============================================================
    //  🎮 TEXTOS DE LA PANTALLA DE INICIO (cámbialos aquí)
    // ============================================================
    const GAME_TITLE = '';           // ← nombre del juego (aún por definir)
    const START_SUB_1 = 'Mantén el equilibrio con ◀ ▶'; // ← línea 1 instrucciones
    const START_SUB_2 = 'En tu movil, arrastrando el dedo'; // ← línea 2 instrucciones
    const START_SUB_3 = 'Esquiva plátanos, recoge café'; // ← línea 3 instrucciones

    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    // if (isTouch) resetBtn.style.display = 'block';  // descomenta para mostrar el botón reiniciar

    // ============================================================
    //  CONFIGURACIÓN PRINCIPAL
    // ============================================================
    const CONFIG = {
      LATERAL_MOVEMENT: true,
      LATERAL_SPEED: 0.04,
      LATERAL_MOUSE_FACTOR: 0.5,
      LATERAL_LIMIT: 0.55,
      LATERAL_ACCEL: 0.018,
      LATERAL_FRICTION: 0.88,
      LATERAL_MAX_VEL: 0.01,
      HORIZON_Y: 560,
      PLAYER_BASE_Y: 640,
      PLAYER_Z: 0.12,
      DIFFICULTY_START_DIST: 50,
      DIFFICULTY_RAMP: 250,
      SPAWN_MIN: 45,
      SPAWN_MAX: 110,
      APPROACH_BASE: 0.0035,
      APPROACH_MAX_MULT: 2.2
    };

    // ============================================================
    //  AUDIO
    // ============================================================
    let audioCtx = null;
    function initAudio() {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    }
    function playSound(type) {
      if (!audioCtx) return;
      const now = audioCtx.currentTime, osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.connect(gain); gain.connect(audioCtx.destination);
      if (type === 'step') {
        osc.type = 'triangle'; osc.frequency.setValueAtTime(110, now); osc.frequency.exponentialRampToValueAtTime(45, now + 0.06);
        gain.gain.setValueAtTime(0.08, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now); osc.stop(now + 0.06);
      } else if (type === 'hiccup') {
        osc.type = 'sine'; osc.frequency.setValueAtTime(320, now); osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);
        gain.gain.setValueAtTime(0.15, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now); osc.stop(now + 0.1);
      } else if (type === 'coffee') {
        osc.type = 'square'; osc.frequency.setValueAtTime(440, now); osc.frequency.setValueAtTime(660, now + 0.08); osc.frequency.setValueAtTime(880, now + 0.16);
        gain.gain.setValueAtTime(0.12, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now); osc.stop(now + 0.28);
      } else if (type === 'slip') {
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(550, now); osc.frequency.linearRampToValueAtTime(160, now + 0.25);
        gain.gain.setValueAtTime(0.15, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now); osc.stop(now + 0.25);
      } else if (type === 'crash') {
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(140, now); osc.frequency.exponentialRampToValueAtTime(30, now + 0.45);
        gain.gain.setValueAtTime(0.28, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now); osc.stop(now + 0.45);
      }
    }

    // ============================================================
    //  IMÁGENES
    // ============================================================
    const IMAGES = {};
    let imagesReady = false;

    function loadImage(name, src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { IMAGES[name] = img; resolve(); };
        img.onerror = () => { console.warn('No se pudo cargar', name, src); resolve(); };
        img.src = src;
      });
    }

    function makeBitmap(rows, palette, scale = 5) {
      const w = rows[0].length, h = rows.length;
      const c = document.createElement('canvas');
      c.width = w * scale; c.height = h * scale;
      const g = c.getContext('2d');
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const ch = rows[y][x];
          if (palette[ch]) { g.fillStyle = palette[ch]; g.fillRect(x * scale, y * scale, scale, scale); }
        }
      return c.toDataURL();
    }

    const pal = { 'H':'#4a3018','S':'#ffcdb2','N':'#e63946','E':'#1d3557','C':'#f4a261','T':'#e76f51','B':'#2a9d8f','L':'#8ecae6','P':'#2b2d42','Z':'#111','W':'#fff','K':'#6f4e37','Y':'#ffd166' };
    const coffeeRows = ["..W..W..",".W..W...","........",".WWWWWW.",".WKKKKWW",".WKKKKWW",".WKKKKW.","..WWWW.."];
    const bananaRows = ["...HH...","...YY...","..YYYY..",".YYYYYY.","YY.YY.YY","Y..YY..Y","........"];

    Promise.all([
      loadImage('sky', 'images/estrellas.png'), 
      loadImage('sky2', 'images/estrellas2.png'), 
      loadImage('torso',     'images/torso.png'),
      loadImage('brazoIzq',  'images/brazo-izq.png'),
      loadImage('brazoDer',  'images/brazo-der.png'),
      loadImage('cabeza',    'images/cabeza.png'),
      loadImage('piernaDer', 'images/pierna-der.png'),
      loadImage('piernaIzq', 'images/pierna-izq.png'),
      loadImage('coffee', makeBitmap(coffeeRows, pal, 4)),
      loadImage('banana', makeBitmap(bananaRows, pal, 4))
    ]).then(() => {
  imagesReady = true;
  if (screen === 'start') draw();   // repinta el inicio cuando ya hay imágenes
});

    // ============================================================
    //  CAPAS DEL JUGADOR - ubicacion de la piezas
    // ============================================================
    const PLAYER_LAYERS = [
      { name: 'piernaDer', dx:  20, dy:    0, group: 'legs',  rot: 0.90 },
      { name: 'piernaIzq', dx: -10, dy:    0, group: 'legs',  rot: 0.90 },
      { name: 'torso',     dx:   0, dy: -100, group: 'torso', rot: 0.80 },
      { name: 'brazoIzq',  dx: -50, dy: -135, group: 'torso', rot: 1.00 },
      { name: 'brazoDer',  dx:  74, dy: -250, group: 'torso', rot: 1.00 },
      { name: 'cabeza',    dx:   0, dy: -180, group: 'torso', rot: 1.00 }
    ];

    // ============================================================
    //  ESTADO
    // ============================================================
    let angle = 0, angVel = 0, dist = 0;
    let highScore = Number(localStorage.getItem('drunkWalkHighScore')) || 0;
    let gameOver = false, isNewRecord = false, walkCycle = 0, lastStep = 1;
    let mouseF = 0, keyF = 0, keyLateral = 0;
    let items = [], texts = [], spawnT = 0;
    let worldZ = 0;
    let playerLateral = 0;
    let lateralVel = 0;
    //del random de estrellas
    let starX= Math.random();
    let starY= Math.random();

    // ---- Pantalla actual: 'start' | 'playing' | 'gameover' ----
    let screen = 'start';

    const playerZ = CONFIG.PLAYER_Z;

    // ============================================================
    //  BOTÓN ¡JUGAR! (rectángulo dibujado en el canvas)
    // ============================================================
    const PLAY_BTN = { x: W/2 - 110, y: 470, w: 220, h: 64 };

    // ============================================================
    //  PROYECCIÓN
    // ============================================================
    function project(z) {
      const clamped = Math.max(0.0001, Math.min(1, z));
      const p = Math.pow(1 - clamped, 1.7);
      const y = CONFIG.HORIZON_Y + p * (H - CONFIG.HORIZON_Y);
      const scale = 0.05 + p * 1.15;
      const halfW = 20 + p * (W * 0.42);
      return { y, scale, halfW, p };
    }

    // ============================================================
    //  DIFICULTAD
    // ============================================================
    function getDifficulty() {
      const d = Math.max(0, dist - CONFIG.DIFFICULTY_START_DIST);
      return Math.min(1, d / CONFIG.DIFFICULTY_RAMP);
    }

    // ============================================================
    //  HELPERS PARA COORDENADAS ESCALADAS
    // ============================================================
    function getCanvasPos(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / r.width) * W,
        y: ((clientY - r.top) / r.height) * H
      };
    }
    function hitPlayBtn(clientX, clientY) {
      const p = getCanvasPos(clientX, clientY);
      return p.x >= PLAY_BTN.x && p.x <= PLAY_BTN.x + PLAY_BTN.w &&
             p.y >= PLAY_BTN.y && p.y <= PLAY_BTN.y + PLAY_BTN.h;
    }

    // ============================================================
    //  EVENTOS
    // ============================================================
    canvas.addEventListener('mousemove', e => {
      if (screen !== 'playing') return;
      initAudio();
      const r = canvas.getBoundingClientRect();
      const relX = (e.clientX - r.left) / r.width;
      mouseF = ((relX - 0.5) * 2) * 0.0036;
    });
    window.addEventListener('keydown', e => {
      initAudio();
      if (screen === 'start') {
        if (e.code === 'Space' || e.key === 'Enter') { startGame(); }
        return;
      }
      if (e.key === 'ArrowLeft')  { keyF = -0.0036; if (CONFIG.LATERAL_MOVEMENT) keyLateral = -1; }
      if (e.key === 'ArrowRight') { keyF =  0.0036; if (CONFIG.LATERAL_MOVEMENT) keyLateral =  1; }
      if (e.key === 'l' || e.key === 'L') {
        CONFIG.LATERAL_MOVEMENT = !CONFIG.LATERAL_MOVEMENT;
        playerLateral = 0; lateralVel = 0;
        addText(CONFIG.LATERAL_MOVEMENT ? 'LATERAL: ON' : 'LATERAL: OFF', W/2, 280, '#ffd166');
      }
      if (e.key === 'r' || e.key === 'R') reset();
      if (e.code === 'Space' && gameOver) reset();
    });
    window.addEventListener('keyup', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keyF = 0; keyLateral = 0; }
    });
    canvas.addEventListener('click', (e) => {
      initAudio();
      if (screen === 'start') {
        if (hitPlayBtn(e.clientX, e.clientY)) startGame();
      } else if (screen === 'gameover') {
        reset();
      }
    });

    resetBtn.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); reset(); });

    // ============================================================
    //  TOUCH
    // ============================================================
    let touchStartX = null, touchStartY = null, touchStartT = 0, touchMoved = false;
    canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      initAudio();
      const r = canvas.getBoundingClientRect();
      const t = e.touches[0];
      touchStartX = t.clientX - r.left;
      touchStartY = t.clientY - r.top;
      touchStartT = performance.now();
      touchMoved = false;

      // En pantalla de inicio: detectar toque en el botón ¡Jugar!
      if (screen === 'start' && hitPlayBtn(t.clientX, t.clientY)) {
        touchStartT = -1; // marca para no contar como tap de reinicio
        startGame();
        return;
      }
      if (CONFIG.LATERAL_MOVEMENT && !gameOver && screen === 'playing') {
        keyLateral = 0;
      }
    }, { passive: false });

    canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      if (screen !== 'playing') return;
      const r = canvas.getBoundingClientRect();
      const t = e.touches[0];
      const x = t.clientX - r.left;
      const y = t.clientY - r.top;
      if (Math.abs(x - touchStartX) > 8 || Math.abs(y - touchStartY) > 8) touchMoved = true;

      const relX = x / r.width;
      mouseF = ((relX - 0.5) * 2) * 0.0036;

      if (CONFIG.LATERAL_MOVEMENT && !gameOver && touchStartX !== null) {
        const dx = x - touchStartX;
        keyLateral = Math.max(-1, Math.min(1, dx / 40));
      }
    }, { passive: false });

    canvas.addEventListener('touchend', e => {
      const dur = performance.now() - touchStartT;
      const wasTap = !touchMoved && dur < 300 && touchStartT !== -1;
      mouseF = 0; keyLateral = 0; touchStartX = null; touchStartY = null;
      if (wasTap && screen === 'gameover') {
        e.preventDefault();
        reset();
      }
    });
    canvas.addEventListener('touchcancel', () => {
      mouseF = 0; keyLateral = 0; touchStartX = null; touchStartY = null;
    });

    // ============================================================
    //  UTILIDADES
    // ============================================================
    function addText(t, x, y, c) { texts.push({ t, x, y, c, a: 1 }); }

    function startGame() {
      // Reinicia estado y pasa a jugar (sin tocar highScore)
      angle = (Math.random() - 0.5) * 0.1;
      angVel = 0; dist = 0; gameOver = false; isNewRecord = false;
      items = []; texts = []; spawnT = 120;
      worldZ = 0; playerLateral = 0; lateralVel = 0;
      mouseF = 0; keyF = 0; keyLateral = 0;
      touchStartX = null; touchStartY = null; touchMoved = false;
      screen = 'playing';

      loop();
    }

    function reset() {
      // Desde game over o tecla R: reinicia partida directamente
      startGame();
    }

    const GRAV = 0.0017, MAX_A = Math.PI / 2.3, POWER = 0.0036;

    // ============================================================
    //  UPDATE
    // ============================================================
    function update() {
      if (screen !== 'playing' || gameOver) return;

      dist += 0.05;
      walkCycle += 0.15;

      const diff01 = getDifficulty();
      const approachSpeed = CONFIG.APPROACH_BASE * (1 + diff01 * (CONFIG.APPROACH_MAX_MULT - 1));
      worldZ = (worldZ + approachSpeed) % 1;

      if (CONFIG.LATERAL_MOVEMENT) {
        let input = keyLateral;
        if (input === 0 && Math.abs(mouseF) > 0.001) {
          input = (mouseF / POWER) * CONFIG.LATERAL_MOUSE_FACTOR;
        }
        lateralVel += input * CONFIG.LATERAL_ACCEL;
        lateralVel = Math.max(-CONFIG.LATERAL_MAX_VEL, Math.min(CONFIG.LATERAL_MAX_VEL, lateralVel));
        lateralVel *= CONFIG.LATERAL_FRICTION;
        playerLateral += lateralVel;

        if (playerLateral < -CONFIG.LATERAL_LIMIT) { playerLateral = -CONFIG.LATERAL_LIMIT; lateralVel = 0; }
        if (playerLateral >  CONFIG.LATERAL_LIMIT) { playerLateral =  CONFIG.LATERAL_LIMIT; lateralVel = 0; }
      } else {
        playerLateral = 0; lateralVel = 0;
      }

      // ---- Pasos y hipo ----
      //listado de frases a parte del hic
      const frases=["SEÑOR SÁNCHEZ, RELÁJESE","¡HIC!","¡BULO DEL CULO!","¡CHAO PESCADO!","¡HIJO DE FRUTA!","¡CAÑITAS!","¡ARRIBA EJPAÑA!","SE IBAN AMORIR IGUAL","¡GARRAPATAS!"]
      const sSign = Math.sign(Math.sin(walkCycle));
      if (sSign !== lastStep) { lastStep = sSign; playSound('step'); }
      if (Math.random() < 0.004 + diff01 * 0.006) {
        const ran=Math.floor(Math.random()*frases.length);
        console.log(ran);
        const interj = frases[ran];
        playSound('hiccup');
        angVel += (Math.random() > 0.5 ? 1 : -1) * 0.018;
        addText(interj, W / 2 + 30, 300, '#8ecae6');
      }

      if (--spawnT <= 0) {
        const type = Math.random() > 0.45 ? 'banana' : 'coffee';
        items.push({ type, z: 0.02, lane: (Math.random() - 0.5) * 0.7 });
        const baseSpawn = CONFIG.SPAWN_MAX - diff01 * (CONFIG.SPAWN_MAX - CONFIG.SPAWN_MIN);
        spawnT = Math.floor(baseSpawn * (0.8 + Math.random() * 0.4));
      }

      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const prevZ = it.z;
        it.z += approachSpeed * 1.2;

        if (prevZ < playerZ && it.z >= playerZ) {
          const pr = project(playerZ);
          const itemX = it.lane * pr.halfW;
          const playerX = playerLateral * pr.halfW;
          const lateralDist = Math.abs(itemX - playerX);

          if (lateralDist < pr.halfW * 0.35) {
            if (it.type === 'coffee') {
              playSound('coffee');
              angle *= 0.25; angVel *= 0.2; dist += 10;
              addText('¡CAFÉ! +10m', W / 2, 340, '#00f5d4');
            } else {
              playSound('slip');
              angVel += Math.sign(angle || (Math.random() - 0.5)) * 0.042;
              addText('¡RESBALÓN!', W / 2, 340, '#ffd166');
            }
            items.splice(i, 1);
            continue;
          }
        }
        if (it.z > 1.05) items.splice(i, 1);
      }

      for (let i = texts.length - 1; i >= 0; i--) {
        texts[i].y -= 0.8; texts[i].a -= 0.018;
        if (texts[i].a <= 0) texts.splice(i, 1);
      }

      const diffPhys = 1 + diff01 * 1.2;
      angVel = (angVel
        + Math.sin(angle) * GRAV * diffPhys
        + (Math.random() - 0.5) * 0.0026 * diffPhys
        + mouseF + keyF) * 0.96;
      angle += angVel;

      if (Math.abs(angle) >= MAX_A) {
        gameOver = true; screen = 'gameover'; playSound('crash');
        const final = Math.floor(dist);
        if (final > highScore) {
          highScore = final;
          localStorage.setItem('drunkWalkHighScore', highScore);
          isNewRecord = true;
        }
      }
    }

    // ============================================================
    //  DRAW: ESCENA DEL JUEGO
    // ============================================================
    function drawScene() {
      ctx.clearRect(0, 0, W, H);
      // ============================================================
      //  FONDO: CIELO, LUNA, MUROS, SUELO, CARRETERA
      // ============================================================

      // 1. CIELO (más claro arriba para que la rendija destaque)

      if (imagesReady && IMAGES.sky2) {
        ctx.drawImage(IMAGES.sky2, 0, 0, W, CONFIG.HORIZON_Y);
      } else {
        const sky = ctx.createLinearGradient(0, 0, 0, CONFIG.HORIZON_Y);
        sky.addColorStop(0, '#1a1a2e');
        sky.addColorStop(1, '#132363');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, CONFIG.HORIZON_Y);
      }

      // // 1.5 ESTRELLITAS
      // ctx.fillStyle = 'rgba(255,255,255,0.6)';
      // for (let i = 0; i < 10; i++) {
      //   const sx = Math.random()* (i * 137) % W;
      //   const sy = (i * 53) % 500;
      //   ctx.fillRect(sx, sy, 2, 2);
      // }
      // 2. LUNA
     // ctx.fillStyle = '#fefae0';
     // //arc (circulo) (x,y,radio,anguloinicial, angulofinal)
     // ctx.beginPath(); ctx.arc(W - 180, 160, 36, 0, Math.PI * 2); ctx.fill();
      // 3. SUELO BASE (fondo oscuro detrás de todo)
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, CONFIG.HORIZON_Y, W, H - CONFIG.HORIZON_Y);

      // 4. MUROS DEL CALLEJÓN (AJUSTADOS)
      const SIDEWALK_GAP = 1.98; //separación, veredas
      const WALL_BASE_HEIGHT = 1000;//altura de los edificions

      const wallGrad = ctx.createLinearGradient(0, CONFIG.HORIZON_Y - WALL_BASE_HEIGHT * project(1).scale, 0, H);
     // const wallGrad = ctx.createLinearGradient(0, CONFIG.HORIZON_Y, 0, H);
      wallGrad.addColorStop(0, '#031f48');//color de arriba
      wallGrad.addColorStop(1, '#000205');//color de abajo de los muros
      ctx.fillStyle = wallGrad;

      const WALL_STEPS = 4;
      const leftBottomPts = [], leftTopPts = [];
      const rightBottomPts = [], rightTopPts = [];

      for (let s = 0; s <= WALL_STEPS; s++) {
        const z = s / WALL_STEPS;
        const pr = project(z);
        const h = WALL_BASE_HEIGHT * pr.scale;
        const halfW = pr.halfW * SIDEWALK_GAP;
        leftBottomPts.push({ x: W/2 - halfW, y: pr.y });
        leftTopPts.push({ x: W/2 - halfW, y: pr.y - h });
        rightBottomPts.push({ x: W/2 + halfW, y: pr.y });
        rightTopPts.push({ x: W/2 + halfW, y: pr.y - h });
      }

      ctx.beginPath();
      leftBottomPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      for (let s = WALL_STEPS; s >= 0; s--) ctx.lineTo(leftTopPts[s].x, leftTopPts[s].y);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      rightBottomPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      for (let s = WALL_STEPS; s >= 0; s--) ctx.lineTo(rightTopPts[s].x, rightTopPts[s].y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(66, 38, 2, 0.98)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      leftTopPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.beginPath();
      rightTopPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      leftBottomPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.beginPath();
      rightBottomPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.stroke();
     // 5. VENTANAS (textura mapeada al muro)
      const NUM_WALL_COLS = 30;
      const NUM_FLOORS = 7;

      for (let i = 0; i < NUM_WALL_COLS; i++) {
        let z1 = ((i / NUM_WALL_COLS) + worldZ) % 1;
        let z2 = z1 + (1 / NUM_WALL_COLS) * 0.55;
        if (z1 < 0.02 || z2 > 1.02) continue;
        z2 = Math.min(1, z2);

        const pr1 = project(z1);
        const pr2 = project(z2);
        const h1 = WALL_BASE_HEIGHT * pr1.scale;
        const h2 = WALL_BASE_HEIGHT * pr2.scale;

        const x1L = W/2 - pr1.halfW * SIDEWALK_GAP;
        const x2L = W/2 - pr2.halfW * SIDEWALK_GAP;
        const x1R = W/2 + pr1.halfW * SIDEWALK_GAP;
        const x2R = W/2 + pr2.halfW * SIDEWALK_GAP;

        const alpha = 0.05 + (1 - z1) * 0.14;
        ctx.strokeStyle = `rgba(20, 20, 20, ${alpha})`;
        ctx.lineWidth = Math.max(1, 1 + (1 - z1) * 2.5);
        ctx.beginPath();
        ctx.moveTo(x1L, pr1.y); ctx.lineTo(x1L, pr1.y - h1);
        ctx.moveTo(x1R, pr1.y); ctx.lineTo(x1R, pr1.y - h1);
        ctx.stroke();

        for (let f = 0; f < NUM_FLOORS; f++) {
          const rBot = 0.12 + (f / NUM_FLOORS) * 0.78;
          const rTop = rBot + (0.78 / NUM_FLOORS) * 0.58;
          const y1Bot = pr1.y - h1 * rBot;
          const y1Top = pr1.y - h1 * rTop;
          const y2Bot = pr2.y - h2 * rBot;
          const y2Top = pr2.y - h2 * rTop;
          const isLit = (i * 3 + f * 7) % 5 === 0;
          ctx.fillStyle = isLit
            ? `rgba(255, 209, 102, ${0.15 + (1 - z1) * 0.45})`
            : `rgba(8, 10, 18, ${0.35 + (1 - z1) * 0.45})`;
          ctx.beginPath();
          ctx.moveTo(x1L, y1Bot); ctx.lineTo(x1L, y1Top); ctx.lineTo(x2L, y2Top); ctx.lineTo(x2L, y2Bot);
          ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x1R, y1Bot); ctx.lineTo(x1R, y1Top); ctx.lineTo(x2R, y2Top); ctx.lineTo(x2R, y2Bot);
          ctx.closePath(); ctx.fill();
        }
      }
      // 6. SUELO
      const roadTop = project(1);
      const roadBot = project(0);
      const roadGrad = ctx.createLinearGradient(0, CONFIG.HORIZON_Y, 0, H);
      roadGrad.addColorStop(0, '#060609');
      roadGrad.addColorStop(1, '#3d3d5c');
      ctx.fillStyle = roadGrad;
      ctx.beginPath();
      ctx.moveTo(W/2 - roadTop.halfW, roadTop.y);
      ctx.lineTo(W/2 + roadTop.halfW, roadTop.y);
      ctx.lineTo(W/2 + roadBot.halfW, roadBot.y);
      ctx.lineTo(W/2 - roadBot.halfW, roadBot.y);
      ctx.closePath();
      ctx.fill();

      // 7. FRANJAS DEL SUELO
      ctx.strokeStyle = '#744203';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(W/2 - roadTop.halfW, roadTop.y); ctx.lineTo(W/2 - roadBot.halfW, roadBot.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W/2 + roadTop.halfW, roadTop.y); ctx.lineTo(W/2 + roadBot.halfW, roadBot.y); ctx.stroke();

      const NUM_ROAD_STRIPES = 2;//cantidad de baldosas en el suelo
      for (let i = 0; i < NUM_ROAD_STRIPES; i++) {
        let z = ((i / NUM_ROAD_STRIPES) + worldZ) % 1;
        if (z < 0.03) continue;
        const pr = project(z);
        const alpha = 0.01 + (1 - z) * 0.14;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        const thick = Math.max(1, 1 + (1 - z) * 5);
        ctx.fillRect(W/2 - pr.halfW * 0.96, pr.y - thick/2, pr.halfW * 1.92, thick);
      }
      for (let i = 0; i < NUM_ROAD_STRIPES; i++) {
        let z = ((i / NUM_ROAD_STRIPES) + worldZ + 0.5/NUM_ROAD_STRIPES) % 1;
        if (z < 0.05) continue;
        const pr = project(z);
        const dashW = Math.max(1, 1 + (1 - z) * 5);
        const dashH = Math.max(2, 2 + (1 - z) * 14);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(W/2 - dashW/2, pr.y - dashH/2, dashW, dashH);
      }

      if (imagesReady) {
        items.forEach(it => {
          if (it.z <= 0.01 || it.z > 1.02) return;
          const pr = project(Math.min(1, it.z));
          const x = W/2 + it.lane * pr.halfW;
          const y = pr.y;
          const scale = Math.max(0.08, pr.scale);
          const spr = it.type === 'coffee' ? IMAGES.coffee : IMAGES.banana;
          if (!spr) return;
          const w = spr.width * scale * 0.9;
          const h = spr.height * scale * 0.9;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath(); ctx.ellipse(x, y + h*0.1, w*0.5, h*0.12, 0, 0, Math.PI*2); ctx.fill();
          const bob = it.type === 'coffee' ? Math.sin(walkCycle*1.5) * 2 * scale : 0;
          ctx.drawImage(spr, x - w/2, y - h + bob, w, h);
        });
      }
      // =====================================================
      //  JUGADOR
      // =====================================================
      const prPlayer = project(playerZ);
      const playerScreenX = W/2 + playerLateral * prPlayer.halfW;
      const playerBaseY = CONFIG.PLAYER_BASE_Y;

      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(playerScreenX, playerBaseY, 40, 12, 0, 0, Math.PI * 2); ctx.fill();

      if (imagesReady) {
        const torsoScale = 1.15;
        const legScale   = 1.1;
        const walkL = Math.max(0, Math.sin(walkCycle)) * 7;
        const walkR = Math.max(0, Math.sin(walkCycle + Math.PI)) * 7;

        ctx.save();
        ctx.translate(playerScreenX, playerBaseY);

        PLAYER_LAYERS.forEach(layer => {
          if (layer.group !== 'legs') return;
          const img = IMAGES[layer.name];
          if (!img) return;
          const bob = layer.name === 'piernaIzq' ? walkL : walkR;
          const s = legScale;
          ctx.save();
          ctx.translate(layer.dx, layer.dy - bob);
          ctx.drawImage(img, -img.width * s / 2, -img.height * s, img.width * s, img.height * s);
          ctx.restore();
        });

        const torsoImg = IMAGES.torso;
        const torsoH = torsoImg ? torsoImg.height * torsoScale : 55;
        const waistY = -torsoH * 0.98;

        PLAYER_LAYERS.forEach(layer => {
          if (layer.group !== 'torso') return;
          const img = IMAGES[layer.name];
          if (!img) return;
          const s = torsoScale;
          const layerRot = angle * 0.85 * (layer.rot ?? 1);
          ctx.save();
          ctx.translate(0, waistY);
          ctx.rotate(layerRot);
          ctx.drawImage(img,
            layer.dx - img.width * s / 2,
            (layer.dy - waistY) - img.height * s,
            img.width * s,
            img.height * s
          );
          ctx.restore();
        });

        ctx.restore();
      }

      // HUD
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(`DISTANCIA: ${Math.floor(dist)}m`, 18, 36);

      ctx.fillStyle = '#00f5d4';
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`RÉCORD: ${highScore}m`, W - 18, 36);

      ctx.textAlign = 'center';
      ctx.fillStyle = CONFIG.LATERAL_MOVEMENT ? '#00f5d4' : '#a2a8d3';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(CONFIG.LATERAL_MOVEMENT ? '◀ LATERAL ON ▶' : '◀ LATERAL OFF ▶', W/2, 58);

      const diff01 = getDifficulty();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(W/2 - 60, 66, 120, 10);
      ctx.fillStyle = diff01 > 0.66 ? '#e63946' : diff01 > 0.33 ? '#ffd166' : '#00f5d4';
      ctx.fillRect(W/2 - 60, 66, 120 * diff01, 10);
      ctx.textAlign = 'left';

      const barY = 86, barW = 200;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(W/2 - barW/2, barY, barW, 16);
      ctx.fillStyle = 'rgba(42,157,143,0.4)';
      ctx.fillRect(W/2 - barW/2 + 10, barY + 3, barW - 20, 10);
      ctx.fillStyle = Math.abs(angle) > MAX_A * 0.65 ? '#e63946' : '#00f5d4';
      const needleX = W/2 + (angle / MAX_A) * (barW/2 - 8);
      ctx.fillRect(needleX - 4, barY - 4, 8, 24);

      texts.forEach(ft => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.a);
        ctx.fillStyle = ft.c;
        ctx.font = 'bold 18px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(ft.t, ft.x, ft.y);
        ctx.restore();
      });
    }

    // ============================================================
    //  DRAW: PANTALLA DE INICIO
    // ============================================================
    function drawStart() {
      // Fondo tipo callejón nocturno (reutiliza escena estática simple)
      if (imagesReady && IMAGES.sky) {
         ctx.drawImage(IMAGES.sky, 0, 0, W, H);
       } else {
         const sky = ctx.createLinearGradient(0, 0, 0, H);
         sky.addColorStop(0, '#1a1a2e');
         sky.addColorStop(0.6, '#132363');
         sky.addColorStop(1, '#050508');
         ctx.fillStyle = sky;
         ctx.fillRect(0, 0, W, H);
       }
     //  const sky = ctx.createLinearGradient(0, 0, 0, H);
     //  sky.addColorStop(0, '#1a1a2e');
     //  sky.addColorStop(0.6, '#132363');
     //  sky.addColorStop(1, '#050508');
     //  ctx.fillStyle = sky;
     //  ctx.fillRect(0, 0, W, H);

     //  // Luna
     //  ctx.fillStyle = '#fefae0';
     //  ctx.beginPath(); ctx.arc(W - 90, 80, 30, 0, Math.PI * 2); ctx.fill();
     // // ctx.beginPath(); ctx.arc(W - 180, 160, 36, 0, Math.PI * 2); ctx.fill();

     //  // Estrellitas
     //  ctx.fillStyle = 'rgba(255,255,255,0.6)';
     //  for (let i = 0; i < 160; i++) {
     //    const sx = Math.random()* (i * 137) % W;
     //    const sy = (i * 53) % 500;
     //    ctx.fillRect(sx, sy, 2, 2);
     //  }

      // SOMBRA Título
      ctx.textAlign = 'center';
      ctx.fillStyle = '#040a03';
      ctx.font = 'bold 40px monospace';
      ctx.fillText(GAME_TITLE, W/2+3, 203);
      //Titulo
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 40px monospace';
      ctx.fillText(GAME_TITLE, W/2, 200);

      // Subtítulo (2 líneas)
      ctx.fillStyle = '#b8c0ff';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(START_SUB_1, W/2, 320);
      ctx.fillText(START_SUB_2, W/2, 348);
      ctx.fillText(START_SUB_3, W/2, 376);

      // Botón ¡Jugar!
      const b = PLAY_BTN;
      ctx.fillStyle = 'rgba(0,245,212,0.18)';
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 12) : ctx.rect(b.x, b.y, b.w, b.h);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#00f5d4';
      ctx.font = 'bold 30px monospace';
      ctx.fillText('¡HIC!', W/2, b.y + b.h/2 + 10);

      // Récord
      ctx.fillStyle = '#a2a8d3';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`RÉCORD: ${highScore}m`, W/2, b.y + b.h + 40);
    }

    // ============================================================
    //  DRAW: GAME OVER
    // ============================================================
    function drawGameOver() {
      ctx.fillStyle = 'rgba(10,10,18,0.85)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e63946';
      ctx.font = 'bold 44px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('¡TE HAS', W/2, 260);
      ctx.fillText('CAÍDO!', W/2, 310);
      ctx.fillStyle = '#fff';
      ctx.font = '22px monospace';
      ctx.fillText(`Distancia: ${Math.floor(dist)} m`, W/2, 370);
      ctx.fillStyle = isNewRecord ? '#00f5d4' : '#a2a8d3';
      ctx.font = 'bold 19px monospace';
      ctx.fillText(isNewRecord ? '★ ¡NUEVO RÉCORD! ★' : `Mejor marca: ${highScore} m`, W/2, 415);
      ctx.fillStyle = '#ffd166';
      ctx.font = '16px monospace';
      ctx.fillText('[ TOCA o ESPACIO ]', W/2, 470);
      ctx.textAlign = 'left';
    }

    // ============================================================
    //  DRAW PRINCIPAL
    // ============================================================
    function draw() {
      if (screen === 'start') {
        drawStart();
      } else {
        drawScene();
        if (screen === 'gameover') drawGameOver();
      }
    }

    // ============================================================
    //  LOOP
    // ============================================================
    function loop() {
      update();
      draw();
      if (screen !== 'gameover') requestAnimationFrame(loop);
    }
    // Arrancamos mostrando la pantalla de inicio
    draw();
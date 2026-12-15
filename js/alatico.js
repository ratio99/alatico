/* @ratio_99 - 2026
Basado en el juego 'HomeRun' de 2004
Comparte, cita y disfruta  */
const canvas = document.getElementById('gameCanvas'), ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const resetBtn = document.getElementById('resetBtn');

    const W = 480, H = 720;

    // ============================================================
    //  🎮 TEXTOS DE LA PANTALLA DE INICIO (cámbialos aquí)
    // ============================================================
    const GAME_TITLE = '¡No seas ROJO, ayúdala a llegar!';           // ← nombre del juego (aún por definir)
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
      DIFFICULTY_START_DIST: 15, //de 15 a 150 o mas
      DIFFICULTY_RAMP: 180, //de 250 a 800
      SPAWN_MIN: 65, //mas o menos cafes y platanos
      SPAWN_MAX: 160, //mas o menos cafes y platanos
      APPROACH_BASE: 0.0035,
      APPROACH_MAX_MULT: 1.4  //de 2.2 a 1.6 estos parametros cambian la curva de difcultad y el control de la gravedad.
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
      loadImage('sky', 'images/estrellas.jpg'), 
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
    //del boton compartir record
    let shareFeedbackT = 0;

    // ---- Pantalla actual: 'start' | 'playing' | 'gameover' ----
    let screen = 'start';

    const playerZ = CONFIG.PLAYER_Z;

    // ============================================================
    //  BOTÓN ¡JUGAR! (rectángulo dibujado en el canvas)
    // ============================================================
    const PLAY_BTN = { x: W/2 - 110, y: 470+60, w: 220, h: 64 };
    const SHARE_BTN = { x: W/2 - 105, y: 525, w: 210, h: 48 };

    function hitShareBtn(clientX, clientY) {
      const p = getCanvasPos(clientX, clientY);
      return p.x >= SHARE_BTN.x && p.x <= SHARE_BTN.x + SHARE_BTN.w &&
             p.y >= SHARE_BTN.y && p.y <= SHARE_BTN.y + SHARE_BTN.h;
    }

    function shareScore() {
      const puntos = Math.floor(dist);
      // ← Cambia este texto de simulación cuando tengas el definitivo
      const texto = `¡He aguantado ${puntos}m sin caerme en "${GAME_TITLE}"! (Mi récord: ${highScore}m) 🍌☕ ¿Superas mi marca?`;

      if (navigator.share) {
        navigator.share({
          title: GAME_TITLE,
          text: texto
        }).catch(() => {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(texto).then(() => {
          shareFeedbackT = 120; // Muestra aviso de "Texto copiado" durante 2 segundos
        });
      }
    }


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
        if (hitShareBtn(e.clientX, e.clientY)) {
          shareScore();
        } else {
          reset();
        }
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
      //game over y compartir
       if (screen === 'gameover' && hitShareBtn(t.clientX, t.clientY)) {
        touchStartT = -1; // Evita que al levantar el dedo reinicie el juego
        shareScore();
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
      shareFeedbackT = 0;

      loop();
    }

    function reset() {
      // Desde game over o tecla R: reinicia partida directamente
      startGame();
    }

    const GRAV = 0.0011, MAX_A = Math.PI / 2.3, POWER = 0.0036;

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
      if (Math.random() < 0.005 + diff01 * 0.006) { //cambia la frecuencia de los hipos
        const ran=Math.floor(Math.random()*frases.length);
        console.log(ran);
        const interj = frases[ran];
        playSound('hiccup');
        angVel += (Math.random() > 0.5 ? 1 : -1) * 0.018;
        addText(interj, W / 2 + 30, 300, '#8ecae6');
      }

      if (--spawnT <= 0) {
        const type = Math.random() > 0.28 ? 'banana' : 'coffee';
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
        + (Math.random() - 0.5) * 0.0026 * diffPhys //cambia los bandazos espontaneos, más suaves al principio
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
      //  3. ACERAS Y BORDILLOS (CON EFECTO DE AVANCE)
      // ============================================================
      const SIDEWALK_GAP = 1.42; // Ancho total hasta la base de los edificios
      const CURB_GAP = 1.04;     // Borde del bordillo junto a la carretera

      const pTop = project(1);
      const pBot = project(0);

      // Superficie de las aceras (izquierda y derecha)
      ctx.fillStyle = '#252a3a';
      // Acera izquierda
      ctx.beginPath();
      ctx.moveTo(W/2 - pTop.halfW * SIDEWALK_GAP, pTop.y);
      ctx.lineTo(W/2 - pTop.halfW, pTop.y);
      ctx.lineTo(W/2 - pBot.halfW, pBot.y);
      ctx.lineTo(W/2 - pBot.halfW * SIDEWALK_GAP, pBot.y);
      ctx.closePath();
      ctx.fill();

      // Acera derecha
      ctx.beginPath();
      ctx.moveTo(W/2 + pTop.halfW, pTop.y);
      ctx.lineTo(W/2 + pTop.halfW * SIDEWALK_GAP, pTop.y);
      ctx.lineTo(W/2 + pBot.halfW * SIDEWALK_GAP, pBot.y);
      ctx.lineTo(W/2 + pBot.halfW, pBot.y);
      ctx.closePath();
      ctx.fill();

      // Líneas de unión de losas en la acera moviéndose con worldZ
      const NUM_SIDEWALK_LINES = 14;
      for (let i = 0; i < NUM_SIDEWALK_LINES; i++) {
        let z = ((i / NUM_SIDEWALK_LINES) + worldZ) % 1;
        if (z < 0.02) continue;
        const pr = project(z);
        ctx.strokeStyle = `rgba(10, 12, 20, ${0.15 + (1 - z) * 0.35})`;
        ctx.lineWidth = Math.max(1, (1 - z) * 2.5);
        
        ctx.beginPath();
        ctx.moveTo(W/2 - pr.halfW * SIDEWALK_GAP, pr.y);
        ctx.lineTo(W/2 - pr.halfW, pr.y);
        ctx.moveTo(W/2 + pr.halfW, pr.y);
        ctx.lineTo(W/2 + pr.halfW * SIDEWALK_GAP, pr.y);
        ctx.stroke();
      }

      // ============================================================
      //  4. CARRETERA Y BORDILLOS
      // ============================================================
      const roadGrad = ctx.createLinearGradient(0, CONFIG.HORIZON_Y, 0, H);
      roadGrad.addColorStop(0, '#020408');
      roadGrad.addColorStop(1, '#2f3545');
      ctx.fillStyle = roadGrad;
      ctx.beginPath();
      ctx.moveTo(W/2 - pTop.halfW, pTop.y);
      ctx.lineTo(W/2 + pTop.halfW, pTop.y);
      ctx.lineTo(W/2 + pBot.halfW, pBot.y);
      ctx.lineTo(W/2 - pBot.halfW, pBot.y);
      ctx.closePath();
      ctx.fill();

      // Bordillos con relieve (línea clara arriba, sombra abajo)
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#4a536b';
      ctx.beginPath();
      ctx.moveTo(W/2 - pTop.halfW * CURB_GAP, pTop.y - 2);
      ctx.lineTo(W/2 - pBot.halfW * CURB_GAP, pBot.y - 4);
      ctx.moveTo(W/2 + pTop.halfW * CURB_GAP, pTop.y - 2);
      ctx.lineTo(W/2 + pBot.halfW * CURB_GAP, pBot.y - 4);
      ctx.stroke();

      // Línea amarilla discontinua central
      const NUM_ROAD_STRIPES = 4;
      for (let i = 0; i < NUM_ROAD_STRIPES; i++) {
        let z = ((i / NUM_ROAD_STRIPES) + worldZ) % 1;
        if (z < 0.04) continue;
        const pr = project(z);
        const dashW = Math.max(1.5, 1.5 + (1 - z) * 6);
        const dashH = Math.max(3, 3 + (1 - z) * 18);
        ctx.fillStyle = '#e9b949';
        ctx.fillRect(W/2 - dashW/2, pr.y - dashH/2, dashW, dashH);
      }
// =====================================================
      //  ÍTEMS (CAFÉS Y PLÁTANOS)
      // =====================================================
      items.forEach(it => {
        const pr = project(it.z);
        const ix = W / 2 + it.lane * pr.halfW;
        const iy = pr.y;
        const img = IMAGES[it.type];
        if (img) {
          // pr.scale ya va de grande (cerca, z=0) a pequeño (horizonte, z=1)
          const itemScale = pr.scale * 0.65;
          const iw = img.width * itemScale;
          const ih = img.height * itemScale;
          ctx.drawImage(img, ix - iw / 2, iy - ih, iw, ih);
        }
      });
      // ============================================================
      //  5. BLOQUES DE EDIFICIOS ESTILO ILUSTRACIÓN (EN PERSPECTIVA)
      // ============================================================
      // Silueta de ciudad lejana en el horizonte
      ctx.fillStyle = '#0d1324';
      ctx.fillRect(W/2 - 45, CONFIG.HORIZON_Y - 38, 22, 38);
      ctx.fillRect(W/2 - 18, CONFIG.HORIZON_Y - 24, 28, 24);
      ctx.fillRect(W/2 + 15, CONFIG.HORIZON_Y - 30, 18, 30);

      // Dibujamos los bloques desde el fondo (z más alto) hacia la cámara (z=0)
      // para que los edificios cercanos tapen correctamente a los lejanos
      const NUM_BLOCKS = 5;
      const BLOCK_STEP = 1 / NUM_BLOCKS;
      const ALLEY_GAP = 0.018; // Hueco oscuro entre edificio y edificio

      // Ordenamos índices de atrás hacia adelante según su posición actual con worldZ
      let blockList = [];
      for (let i = 0; i < NUM_BLOCKS; i++) {
        let zNear = ((i * BLOCK_STEP) + worldZ) % 1;
        blockList.push({ index: i, zNear });
      }
      blockList.sort((a, b) => b.zNear - a.zNear);

      blockList.forEach(({ index, zNear }) => {
        let zFar = Math.min(1, zNear + BLOCK_STEP - ALLEY_GAP);
        if (zFar <= zNear + 0.01) return;

        // Variación sutil de altura por bloque para que parezcan edificios distintos
        const heightVariations = new Array(510, 460, 530, 480, 500, 450, 520);
        const baseH = heightVariations[index % heightVariations.length]* 1.40;

        const prNear = project(zNear);
        const prFar = project(zFar);

        const hNear = baseH * prNear.scale;
        const hFar = baseH * prFar.scale;

        // Dibujar ambos lados (izquierdo = -1, derecho = 1)
        [-1, 1].forEach(side => {
          const xNear = W/2 + side * (prNear.halfW * SIDEWALK_GAP);
          const xFar = W/2 + side * (prFar.halfW * SIDEWALK_GAP);

          // Cara frontal/lateral del edificio (azul pizarra oscuro como en tu imagen)
          const wallGrad = ctx.createLinearGradient(xNear, prNear.y, xFar, prFar.y);
          wallGrad.addColorStop(0, '#2a3d5c');
          wallGrad.addColorStop(1, '#182338');
          ctx.fillStyle = wallGrad;

          ctx.beginPath();
          ctx.moveTo(xNear, prNear.y);
          ctx.lineTo(xNear, prNear.y - hNear);
          ctx.lineTo(xFar, prFar.y - hFar);
          ctx.lineTo(xFar, prFar.y);
          ctx.closePath();
          ctx.fill();

          // Contorno oscuro estilo cómic / ilustración
          ctx.strokeStyle = '#0c111d';
          ctx.lineWidth = Math.max(1, (1 - zNear) * 2.5);
          ctx.stroke();

          // Cara lateral estrecha del callejón (para dar volumen 3D al bloque)
          const depthOffset = side * Math.max(4, 24 * prNear.scale);
          ctx.fillStyle = '#131c2e';
          ctx.beginPath();
          ctx.moveTo(xNear, prNear.y);
          ctx.lineTo(xNear + depthOffset, prNear.y);
          ctx.lineTo(xNear + depthOffset, prNear.y - hNear);
          ctx.lineTo(xNear, prNear.y - hNear);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Cornisa superior y moldura entre planta baja y pisos
          const cornisaNear = hNear * 0.05;
          const cornisaFar = hFar * 0.05;
          ctx.fillStyle = '#3a527a';
          ctx.beginPath();
          ctx.moveTo(xNear, prNear.y - hNear);
          ctx.lineTo(xNear, prNear.y - hNear + cornisaNear);
          ctx.lineTo(xFar, prFar.y - hFar + cornisaFar);
          ctx.lineTo(xFar, prFar.y - hFar);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Línea divisoria de planta baja (al 26% de altura)
          const groundRatio = 0.26;
          ctx.strokeStyle = '#131c2e';
          ctx.lineWidth = Math.max(1, (1 - zNear) * 3);
          ctx.beginPath();
          ctx.moveTo(xNear, prNear.y - hNear * groundRatio);
          ctx.lineTo(xFar, prFar.y - hFar * groundRatio);
          ctx.stroke();

          // --- VENTANAS DE PISOS SUPERIORES (3 filas x 3 columnas por edificio) ---
          const cols = 3;
          const floors = 3;
          for (let c = 0; c < cols; c++) {
            const t1 = 0.14 + (c / cols) * 0.76;
            const t2 = t1 + (0.76 / cols) * 0.52;

            // Interpolación en perspectiva entre zNear y zFar
            const zW1 = zNear + (zFar - zNear) * t1;
            const zW2 = zNear + (zFar - zNear) * t2;
            const prW1 = project(zW1);
            const prW2 = project(zW2);

            const wx1 = W/2 + side * (prW1.halfW * SIDEWALK_GAP);
            const wx2 = W/2 + side * (prW2.halfW * SIDEWALK_GAP);
            const wh1 = baseH * prW1.scale;
            const wh2 = baseH * prW2.scale;

            for (let f = 0; f < floors; f++) {
              const rBot = 0.34 + (f / floors) * 0.56;
              const rTop = rBot + (0.56 / floors) * 0.62;

              // Determinar si la ventana está encendida (amarillo cálido) o apagada (azul oscuro)
              const isLit = ((index * 7 + c * 3 + f * 5) % 4 === 0);

              ctx.fillStyle = isLit ? '#f4b952' : '#162236';
              ctx.beginPath();
              ctx.moveTo(wx1, prW1.y - wh1 * rBot);
              ctx.lineTo(wx1, prW1.y - wh1 * rTop);
              ctx.lineTo(wx2, prW2.y - wh2 * rTop);
              ctx.lineTo(wx2, prW2.y - wh2 * rBot);
              ctx.closePath();
              ctx.fill();

              // Marco oscuro de la ventana
              ctx.strokeStyle = '#0c111d';
              ctx.lineWidth = Math.max(0.8, (1 - zW1) * 1.8);
              ctx.stroke();
            }

            // --- PLANTA BAJA: PUERTA CENTRAL Y ESCAPARATES LATERALES ---
            const gBot = 0.0;
            const gTop = (c === 1) ? 0.21 : 0.19; // La puerta del centro (c===1) llega hasta el suelo
            const gStart = (c === 1) ? 0.0 : 0.06;

            ctx.fillStyle = (c === 1) ? '#1c283d' : (index % 2 === 0 && c === 0 ? '#e09f3e' : '#162236');
            ctx.beginPath();
            ctx.moveTo(wx1, prW1.y - wh1 * gStart);
            ctx.lineTo(wx1, prW1.y - wh1 * gTop);
            ctx.lineTo(wx2, prW2.y - wh2 * gTop);
            ctx.lineTo(wx2, prW2.y - wh2 * gStart);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        });
      });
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
    

      // SOMBRA Título
      ctx.textAlign = 'center';
      ctx.fillStyle = '#040a03';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(GAME_TITLE, W/2+3, 53);
      //Titulo
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e80608';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(GAME_TITLE, W/2, 50);

      // Subtítulo (3 líneas)
      ctx.save(); // Guarda el estado actual para que la sombra no afecte a otros elementos después

      //  Configuración de la sombra
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)'; // Color negro semi-transparente
      ctx.shadowBlur = 6;                      // Difuminado de la sombra
      ctx.shadowOffsetX = 7;                   // Desplazamiento horizontal (derecha)
      ctx.shadowOffsetY = 7;                   // Desplazamiento vertical (abajo)
      
      //   TExTO 3 LINEAS
      ctx.fillStyle = '#b8c0ff';
      ctx.font = 'bold 18px monospace';
      const posy = 60; // se le suma a la posición de texto y botones
      ctx.fillText(START_SUB_1, W/2, 320 + posy + 40);
      ctx.fillText(START_SUB_2, W/2, 348 + posy + 40);
      ctx.fillText(START_SUB_3, W/2, 376 + posy + 40);
      
      ctx.restore(); // Restaura el estado (elimina la sombra para los siguientes dibujos)
      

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
      ctx.fillText(`RÉCORD: ${highScore}m`, W/2, b.y + b.h + 25);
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
      ctx.fillText('¡TE HAS', W/2, 240);
      ctx.fillText('CAÍDO!', W/2, 290);

      ctx.fillStyle = '#fff';
      ctx.font = '22px monospace';
      ctx.fillText(`Distancia: ${Math.floor(dist)} m`, W/2, 350);

      ctx.fillStyle = isNewRecord ? '#00f5d4' : '#a2a8d3';
      ctx.font = 'bold 19px monospace';
      ctx.fillText(isNewRecord ? '★ ¡NUEVO RÉCORD! ★' : `Mejor marca: ${highScore} m`, W/2, 395);

      ctx.fillStyle = '#ffd166';
      ctx.font = '16px monospace';
      ctx.fillText('[ TOCA o ESPACIO para repetir ]', W/2, 465);

      // --- Botón COMPARTIR ---
      const b = SHARE_BTN;
      ctx.fillStyle = 'rgba(0, 245, 212, 0.18)';
      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 10) : ctx.rect(b.x, b.y, b.w, b.h);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#00f5d4';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('📤 COMPARTIR', W/2, b.y + b.h/2 + 7);

      // Aviso si se copió al portapapeles (en PC)
      if (shareFeedbackT > 0) {
        shareFeedbackT--;
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('¡Texto copiado al portapapeles!', W/2, b.y + b.h + 26);
        requestAnimationFrame(draw);
      }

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
/* ==========================================================================
   HAND PONG - FULLSCREEN HORIZONTAL ENGINE (1P VS AI & 2P 1V1 MODES)
   ========================================================================== */

(function () {
  'use strict';

  // --- AUDIO SYNTHESIS & SOUND EFFECTS (Web Audio API) ---
  class SoundManager {
    constructor() {
      this.ctx = null;
      this.musicPlaying = false;
      this.musicInterval = null;
      this.musicStep = 0;
      this.init();
    }

    init() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    playPaddleHit(isSmash = false, currentSpeed = 8) {
      if (!this.ctx) return;
      this.resume();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = isSmash ? 'sawtooth' : 'sine';
      // Pitch increases dynamically with ball velocity
      const speedBonus = Math.max(0, (currentSpeed - 8) * 30);
      const baseFreq = isSmash ? 620 : 460;
      const startFreq = baseFreq + speedBonus;
      const endFreq = startFreq + 350;

      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.1);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playWallHit() {
      if (!this.ctx) return;
      this.resume();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playScore() {
      if (!this.ctx) return;
      this.resume();
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const time = now + idx * 0.08;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);

        gain.gain.setValueAtTime(0.25, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(time);
        osc.stop(time + 0.2);
      });
    }

    playLoseLife() {
      if (!this.ctx) return;
      this.resume();
      const now = this.ctx.currentTime;
      const notes = [330, 293.66, 261.63, 196]; // E4, D4, C4, G3
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const time = now + idx * 0.1;

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        gain.gain.setValueAtTime(0.25, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(time);
        osc.stop(time + 0.15);
      });
    }

    toggleMusic(enabled) {
      if (enabled) {
        this.musicPlaying = true;
        this.startBgmLoop();
      } else {
        this.musicPlaying = false;
        if (this.musicInterval) {
          clearInterval(this.musicInterval);
          this.musicInterval = null;
        }
      }
    }

    startBgmLoop() {
      if (this.musicInterval) clearInterval(this.musicInterval);
      const bassline = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
      this.musicStep = 0;

      this.musicInterval = setInterval(() => {
        if (!this.musicPlaying || !this.ctx) return;
        this.resume();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassline[this.musicStep % bassline.length], now);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);

        this.musicStep++;
      }, 220);
    }
  }

  // --- PARTICLE SYSTEM ---
  class Particle {
    constructor(x, y, color, speedScale = 1) {
      this.x = x;
      this.y = y;
      this.color = color;
      const angle = Math.random() * Math.PI * 2;
      const speed = (Math.random() * 5 + 2) * speedScale;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.size = Math.random() * 4 + 2;
      this.alpha = 1;
      this.decay = Math.random() * 0.02 + 0.015;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.alpha -= this.decay;
      this.size = Math.max(0, this.size - 0.05);
      return this.alpha > 0;
    }

    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, this.alpha);
      ctx.fillStyle = this.color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- MAIN GAME ENGINE (1P & 2P FULLSCREEN HORIZONTAL) ---
  class HandPongHorizontalGame {
    constructor() {
      // DOM Elements
      this.videoElement = document.getElementById('webcam');
      this.handCanvas = document.getElementById('handCanvas');
      this.handCtx = this.handCanvas.getContext('2d');
      this.gameCanvas = document.getElementById('gameCanvas');
      this.gameCtx = this.gameCanvas.getContext('2d');
      this.arena = document.getElementById('arena');

      // Mode Selector & Badges
      this.btnMode1P = document.getElementById('btnMode1P');
      this.btnMode2P = document.getElementById('btnMode2P');
      this.gameSubtitle = document.getElementById('gameSubtitle');
      this.p2Badge = document.getElementById('p2Badge');
      this.p2ScoreLabel = document.getElementById('p2ScoreLabel');
      this.livesRow = document.getElementById('livesRow');
      this.p2ScoreDisplay = document.getElementById('p2ScoreDisplay');
      this.p1SubDisplay = document.getElementById('p1SubDisplay');
      this.aiDiffSection = document.getElementById('aiDifficultySection');

      // HUD & Overlays
      this.scoreDisplay = document.getElementById('scoreDisplay');
      this.bestDisplay = document.getElementById('bestDisplay');
      this.livesHearts = document.getElementById('livesHearts');
      this.speedBar = document.getElementById('speedBar');
      this.timeDisplay = document.getElementById('timeDisplay');
      this.comboDisplay = document.getElementById('comboDisplay');
      this.comboCount = document.getElementById('comboCount');
      this.statusDot = document.getElementById('statusDot');
      this.statusText = document.getElementById('statusText');

      // Buttons & Drawer
      this.btnStart = document.getElementById('btnStart');
      this.btnPause = document.getElementById('btnPause');
      this.btnRestart = document.getElementById('btnRestart');
      this.btnFullscreen = document.getElementById('btnFullscreen');
      this.btnExit = document.getElementById('btnExit');
      this.btnResume = document.getElementById('btnResume');
      this.btnPlayAgain = document.getElementById('btnPlayAgain');
      this.btnToggleHelp = document.getElementById('btnToggleHelp');
      this.btnCloseDrawer = document.getElementById('btnCloseDrawer');
      this.infoDrawer = document.getElementById('infoDrawer');
      this.musicToggle = document.getElementById('musicToggle');
      this.diffBtns = document.querySelectorAll('.diff-btn');

      // Screens & Game Over
      this.loadingScreen = document.getElementById('loadingScreen');
      this.loadingBar = document.getElementById('loadingBar');
      this.loadingText = document.getElementById('loadingText');
      this.app = document.getElementById('app');
      this.gameOverScreen = document.getElementById('gameOverScreen');
      this.pauseScreen = document.getElementById('pauseScreen');
      this.gameOverTitle = document.getElementById('gameOverTitle');
      this.winnerAnnouncement = document.getElementById('winnerAnnouncement');
      this.finalScore = document.getElementById('finalScore');
      this.finalScoreP2 = document.getElementById('finalScoreP2');
      this.finalScoreP2Wrap = document.getElementById('finalScoreP2Wrap');
      this.finalBest = document.getElementById('finalBest');
      this.finalBestWrap = document.getElementById('finalBestWrap');

      // Audio
      this.sound = new SoundManager();
      this.isMusicEnabled = false;

      // Game States
      this.gameMode = '1p'; // '1p' (vs AI) or '2p' (1v1)
      this.state = 'STOPPED'; // STOPPED, PLAYING, PAUSED, GAMEOVER
      this.scoreP1 = 0;
      this.scoreP2 = 0;
      this.bestScore = parseInt(localStorage.getItem('handpong_best') || '0', 10);
      this.livesP1 = 3;
      this.combo = 0;
      this.gameTime = 0;
      this.timerInterval = null;
      this.difficulty = 'easy'; // easy, medium, hard
      this.targetWinningScore = 7; // In 2P mode, first to 7 points wins

      // Hand Tracking & Keyboard Coordinates
      this.handDetectedP1 = false;
      this.handDetectedP2 = false;
      this.targetPlayer1Y = 0;
      this.targetPlayer2Y = 0;
      this.player1Y = 0;
      this.player2Y = 0;
      this.handTrails = [];
      this.camera = null;
      this.hands = null;

      // Keyboard movement state
      this.keys = {
        w: false,
        s: false,
        arrowUp: false,
        arrowDown: false
      };

      // Entities & Physics
      this.particles = [];
      this.ballTrail = [];
      this.paddleThickness = 16;
      this.paddleLength = 130;
      this.baseSpeed = 8;
      this.maxSpeed = 32;

      // Left Paddle (Player 1)
      this.paddleP1 = {
        x: 40,
        y: 0,
        width: 16,
        height: 130,
        color: '#00f0ff',
        glow: 'rgba(0, 240, 255, 0.8)'
      };

      // Right Paddle (Player 2 or AI)
      this.paddleP2 = {
        x: 0,
        y: 0,
        width: 16,
        height: 130,
        color: '#ff007f',
        glow: 'rgba(255, 0, 127, 0.8)',
        speed: 6
      };

      // Ball
      this.ball = {
        x: 0,
        y: 0,
        radius: 11,
        vx: 6,
        vy: 3,
        speed: 7,
        color: '#ffffff',
        glow: '#00ff88'
      };

      this.init();
    }

    async init() {
      this.bestDisplay.innerText = this.bestScore;
      this.updateLivesDisplay();
      this.bindEvents();
      this.resizeCanvases();

      window.addEventListener('resize', () => this.resizeCanvases());

      this.updateLoadingProgress(30, 'Connecting Camera & Dual Tracker...');
      await this.initMediaPipe();
    }

    updateLoadingProgress(percent, text) {
      if (this.loadingBar) this.loadingBar.style.width = `${percent}%`;
      if (this.loadingText) this.loadingText.innerText = text;
    }

    setGameMode(mode) {
      this.gameMode = mode;
      if (mode === '1p') {
        this.btnMode1P.classList.add('active');
        this.btnMode2P.classList.remove('active');
        this.p2Badge.innerText = 'AI BOT';
        this.p2Badge.className = 'player-badge p2-badge';
        this.p2ScoreLabel.innerText = 'LIVES';
        this.livesRow.classList.remove('hidden');
        this.p2ScoreDisplay.classList.add('hidden');
        this.p1SubDisplay.classList.remove('hidden');
        this.gameSubtitle.innerText = 'MOVE HAND UP & DOWN TO CONTROL PADDLE';
        if (this.aiDiffSection) this.aiDiffSection.classList.remove('hidden');
      } else {
        this.btnMode2P.classList.add('active');
        this.btnMode1P.classList.remove('active');
        this.p2Badge.innerText = 'P2 (PINK)';
        this.p2Badge.className = 'player-badge p2-badge';
        this.p2ScoreLabel.innerText = 'SCORE';
        this.livesRow.classList.add('hidden');
        this.p2ScoreDisplay.classList.remove('hidden');
        this.p1SubDisplay.classList.add('hidden');
        this.gameSubtitle.innerText = 'P1 (LEFT HAND) VS P2 (RIGHT HAND) – FIRST TO 7 WINS!';
        if (this.aiDiffSection) this.aiDiffSection.classList.add('hidden');
      }

      if (this.state === 'PLAYING') {
        this.restartGame();
      } else {
        this.exitGame();
      }
    }

    resizeCanvases() {
      const w = window.innerWidth;
      const h = window.innerHeight;

      if (w > 0 && h > 0) {
        this.gameCanvas.width = w;
        this.gameCanvas.height = h;
        this.handCanvas.width = w;
        this.handCanvas.height = h;

        this.paddleP1.x = 40;
        this.paddleP2.x = w - 40 - this.paddleP2.width;

        this.paddleLength = Math.max(90, Math.min(160, Math.floor(h * 0.22)));
        this.paddleP1.height = this.paddleLength;
        this.paddleP2.height = this.paddleLength;
        
        if (this.state === 'STOPPED') {
          this.paddleP1.y = h / 2 - this.paddleP1.height / 2;
          this.paddleP2.y = h / 2 - this.paddleP2.height / 2;
          this.ball.x = w / 2;
          this.ball.y = h / 2;
          this.targetPlayer1Y = this.paddleP1.y;
          this.targetPlayer2Y = this.paddleP2.y;
          this.player1Y = this.paddleP1.y;
          this.player2Y = this.paddleP2.y;
        }
      }
    }

    // --- MEDIAPIPE MULTI-HAND INITIALIZATION ---
    async initMediaPipe() {
      try {
        if (!window.Hands || !window.Camera) {
          throw new Error('MediaPipe libraries failed to load');
        }

        this.hands = new window.Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        this.hands.setOptions({
          maxNumHands: 2, // Enable 2 hands tracking for dual player mode
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        this.hands.onResults((results) => this.onHandResults(results));

        this.updateLoadingProgress(70, 'Starting Video Feed...');

        this.camera = new window.Camera(this.videoElement, {
          onFrame: async () => {
            if (this.videoElement.videoWidth > 0) {
              await this.hands.send({ image: this.videoElement });
            }
          },
          width: 640,
          height: 480
        });

        await this.camera.start();
        this.updateLoadingProgress(100, 'Ready!');

        setTimeout(() => {
          this.loadingScreen.classList.add('fade-out');
          this.app.classList.remove('hidden');
          this.statusDot.className = 'status-dot lost';
          this.statusText.innerText = 'Hand Tracking Ready';
          this.requestGameLoop();
        }, 500);

      } catch (err) {
        console.warn('Camera/MediaPipe error, fallback to keyboard/mouse controls:', err);
        this.updateLoadingProgress(100, 'Keyboard/Mouse Mode');
        this.statusDot.className = 'status-dot active';
        this.statusText.innerText = 'Keyboard: W/S (P1) & Up/Down (P2)';

        setTimeout(() => {
          this.loadingScreen.classList.add('fade-out');
          this.app.classList.remove('hidden');
          this.enableMouseFallback();
          this.requestGameLoop();
        }, 600);
      }
    }

    enableMouseFallback() {
      window.addEventListener('mousemove', (e) => {
        if (this.gameMode === '1p') {
          this.targetPlayer1Y = e.clientY - this.paddleP1.height / 2;
          this.handDetectedP1 = true;
        } else {
          // If on left half, move P1; if on right half, move P2
          if (e.clientX < window.innerWidth / 2) {
            this.targetPlayer1Y = e.clientY - this.paddleP1.height / 2;
            this.handDetectedP1 = true;
          } else {
            this.targetPlayer2Y = e.clientY - this.paddleP2.height / 2;
            this.handDetectedP2 = true;
          }
        }
      });
    }

    // --- DUAL HAND RESULTS HANDLER ---
    onHandResults(results) {
      const w = this.handCanvas.width;
      const h = this.handCanvas.height;
      this.handCtx.clearRect(0, 0, w, h);

      const multiHands = results.multiHandLandmarks;

      if (multiHands && multiHands.length > 0) {
        this.statusDot.className = 'status-dot active';
        
        if (this.gameMode === '1p') {
          // 1 Player: first detected hand controls P1
          this.handDetectedP1 = true;
          this.statusText.innerText = 'P1 Hand Active';

          const lm = multiHands[0];
          const palm = this.getHandCenter(lm, w, h);
          this.targetPlayer1Y = palm.y - this.paddleP1.height / 2;

          this.drawFuturisticHandLandmarks(lm, w, h, '#00f0ff', '#ffffff');
          this.addHandTrail(palm.x, palm.y, '#00f0ff');

        } else {
          // 2 Players Mode: Assign left side hand to P1, right side hand to P2
          let p1Found = false;
          let p2Found = false;

          const detectedList = multiHands.map(lm => {
            const center = this.getHandCenter(lm, w, h);
            return { lm, center };
          });

          // Sort hands by horizontal screen position (left to right)
          detectedList.sort((a, b) => a.center.x - b.center.x);

          if (detectedList.length === 1) {
            const hObj = detectedList[0];
            if (hObj.center.x < w * 0.5) {
              // Left half -> P1
              this.targetPlayer1Y = hObj.center.y - this.paddleP1.height / 2;
              p1Found = true;
              this.drawFuturisticHandLandmarks(hObj.lm, w, h, '#00f0ff', '#ffffff');
              this.addHandTrail(hObj.center.x, hObj.center.y, '#00f0ff');
            } else {
              // Right half -> P2
              this.targetPlayer2Y = hObj.center.y - this.paddleP2.height / 2;
              p2Found = true;
              this.drawFuturisticHandLandmarks(hObj.lm, w, h, '#ff007f', '#ffffff');
              this.addHandTrail(hObj.center.x, hObj.center.y, '#ff007f');
            }
          } else if (detectedList.length >= 2) {
            // First is P1 (left hand), second is P2 (right hand)
            const h1 = detectedList[0];
            const h2 = detectedList[1];

            this.targetPlayer1Y = h1.center.y - this.paddleP1.height / 2;
            p1Found = true;
            this.drawFuturisticHandLandmarks(h1.lm, w, h, '#00f0ff', '#ffffff');
            this.addHandTrail(h1.center.x, h1.center.y, '#00f0ff');

            this.targetPlayer2Y = h2.center.y - this.paddleP2.height / 2;
            p2Found = true;
            this.drawFuturisticHandLandmarks(h2.lm, w, h, '#ff007f', '#ffffff');
            this.addHandTrail(h2.center.x, h2.center.y, '#ff007f');
          }

          this.handDetectedP1 = p1Found;
          this.handDetectedP2 = p2Found;

          if (p1Found && p2Found) {
            this.statusText.innerText = 'P1 & P2 Hands Active!';
          } else if (p1Found) {
            this.statusText.innerText = 'P1 Active (Show P2 Hand)';
          } else if (p2Found) {
            this.statusText.innerText = 'P2 Active (Show P1 Hand)';
          }
        }
      } else {
        this.handDetectedP1 = false;
        this.handDetectedP2 = false;
        this.statusDot.className = 'status-dot lost';
        this.statusText.innerText = this.gameMode === '1p' ? 'Show Hand to Camera' : 'Show 2 Hands (P1 & P2)';
      }

      this.drawHandTrails();
    }

    getHandCenter(landmarks, w, h) {
      const indexTip = landmarks[8];
      const wrist = landmarks[0];
      const palmX = (indexTip.x + wrist.x) / 2;
      const palmY = (indexTip.y + wrist.y) / 2;
      return {
        x: (1 - palmX) * w,
        y: palmY * h
      };
    }

    addHandTrail(x, y, color) {
      this.handTrails.push({ x, y, color, alpha: 0.7 });
      if (this.handTrails.length > 24) this.handTrails.shift();
    }

    drawFuturisticHandLandmarks(landmarks, w, h, mainColor, accentColor) {
      const ctx = this.handCtx;

      if (window.HAND_CONNECTIONS) {
        ctx.save();
        ctx.lineWidth = 3;
        ctx.strokeStyle = mainColor;
        ctx.shadowBlur = 12;
        ctx.shadowColor = mainColor;

        for (const conn of window.HAND_CONNECTIONS) {
          const from = landmarks[conn[0]];
          const to = landmarks[conn[1]];
          ctx.beginPath();
          ctx.moveTo((1 - from.x) * w, from.y * h);
          ctx.lineTo((1 - to.x) * w, to.y * h);
          ctx.stroke();
        }
        ctx.restore();
      }

      landmarks.forEach((pt, index) => {
        const px = (1 - pt.x) * w;
        const py = pt.y * h;
        const isTip = [4, 8, 12, 16, 20].includes(index);

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isTip ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? accentColor : mainColor;
        ctx.shadowBlur = isTip ? 16 : 8;
        ctx.shadowColor = mainColor;
        ctx.fill();

        if (isTip) {
          ctx.beginPath();
          ctx.arc(px, py, 11, 0, Math.PI * 2);
          ctx.strokeStyle = mainColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    drawHandTrails() {
      const ctx = this.handCtx;
      for (let i = 0; i < this.handTrails.length; i++) {
        const point = this.handTrails[i];
        point.alpha -= 0.035;
        if (point.alpha > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(point.x, point.y, 14 * point.alpha, 0, Math.PI * 2);
          ctx.fillStyle = point.color;
          ctx.globalAlpha = point.alpha * 0.4;
          ctx.shadowBlur = 10;
          ctx.shadowColor = point.color;
          ctx.fill();
          ctx.restore();
        }
      }
      this.handTrails = this.handTrails.filter(p => p.alpha > 0);
    }

    // --- GAME LOOP & UPDATES ---
    requestGameLoop() {
      const loop = () => {
        this.update();
        this.render();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    update() {
      const w = this.gameCanvas.width;
      const h = this.gameCanvas.height;

      // Handle keyboard overrides
      const keySpeed = 16;
      if (this.keys.w) this.targetPlayer1Y -= keySpeed;
      if (this.keys.s) this.targetPlayer1Y += keySpeed;
      if (this.gameMode === '2p') {
        if (this.keys.arrowUp) this.targetPlayer2Y -= keySpeed;
        if (this.keys.arrowDown) this.targetPlayer2Y += keySpeed;
      }

      // Smooth player 1 paddle movement with lerp
      this.player1Y += (this.targetPlayer1Y - this.player1Y) * 0.28;
      this.player1Y = Math.max(10, Math.min(h - this.paddleP1.height - 10, this.player1Y));
      this.paddleP1.y = this.player1Y;

      // Update Player 2 paddle (Human or AI)
      if (this.gameMode === '2p') {
        this.player2Y += (this.targetPlayer2Y - this.player2Y) * 0.28;
        this.player2Y = Math.max(10, Math.min(h - this.paddleP2.height - 10, this.player2Y));
        this.paddleP2.y = this.player2Y;
      } else if (this.state === 'PLAYING') {
        this.updateAIPaddle(h);
      }

      if (this.state !== 'PLAYING') return;

      // --- BALL PHYSICS (HORIZONTAL TRAVEL) ---
      this.ball.x += this.ball.vx;
      this.ball.y += this.ball.vy;

      // Add to ball trail
      this.ballTrail.push({
        x: this.ball.x,
        y: this.ball.y,
        color: this.combo > 3 ? '#ff007f' : '#00ff88',
        alpha: 0.8
      });
      if (this.ballTrail.length > 20) this.ballTrail.shift();

      // Top & Bottom Wall Collisions
      if (this.ball.y - this.ball.radius <= 0) {
        this.ball.y = this.ball.radius;
        this.ball.vy = Math.abs(this.ball.vy);
        this.sound.playWallHit();
        this.createSparks(this.ball.x, this.ball.y, '#00f0ff', 12);
      } else if (this.ball.y + this.ball.radius >= h) {
        this.ball.y = h - this.ball.radius;
        this.ball.vy = -Math.abs(this.ball.vy);
        this.sound.playWallHit();
        this.createSparks(this.ball.x, this.ball.y, '#00f0ff', 12);
      }

      // Left Paddle Collision (Player 1)
      if (
        this.ball.x - this.ball.radius <= this.paddleP1.x + this.paddleP1.width &&
        this.ball.x + this.ball.radius >= this.paddleP1.x &&
        this.ball.y >= this.paddleP1.y - 8 &&
        this.ball.y <= this.paddleP1.y + this.paddleP1.height + 8 &&
        this.ball.vx < 0
      ) {
        this.handlePaddleCollision(this.paddleP1, true);
      }

      // Right Paddle Collision (Player 2 or AI)
      if (
        this.ball.x + this.ball.radius >= this.paddleP2.x &&
        this.ball.x - this.ball.radius <= this.paddleP2.x + this.paddleP2.width &&
        this.ball.y >= this.paddleP2.y - 8 &&
        this.ball.y <= this.paddleP2.y + this.paddleP2.height + 8 &&
        this.ball.vx > 0
      ) {
        this.handlePaddleCollision(this.paddleP2, false);
      }

      // Ball Out of Bounds - Right (P1 scores)
      if (this.ball.x - this.ball.radius > w) {
        this.handlePointForP1();
      }

      // Ball Out of Bounds - Left (P2 scores in 2P, or P1 loses life in 1P)
      if (this.ball.x + this.ball.radius < 0) {
        this.handlePointForP2();
      }

      // Update particle effects
      this.particles = this.particles.filter(p => p.update());
    }

    updateAIPaddle(h) {
      let speedFactor = 0.09;
      let errorOffset = 0;

      // Scale AI tracking speed dynamically with ball velocity so rallies stay intense
      const currentBallSpeed = Math.hypot(this.ball.vx, this.ball.vy);
      const dynamicMultiplier = 1 + (currentBallSpeed - this.baseSpeed) * 0.045;

      if (this.difficulty === 'easy') {
        speedFactor = 0.075 * dynamicMultiplier;
        errorOffset = Math.sin(Date.now() * 0.003) * 35;
      } else if (this.difficulty === 'medium') {
        speedFactor = 0.14 * dynamicMultiplier;
        errorOffset = Math.sin(Date.now() * 0.005) * 15;
      } else if (this.difficulty === 'hard') {
        speedFactor = 0.24 * dynamicMultiplier;
        errorOffset = 0;
      }

      const aiTargetY = (this.ball.y - this.paddleP2.height / 2) + errorOffset;
      this.paddleP2.y += (aiTargetY - this.paddleP2.y) * speedFactor;
      this.paddleP2.y = Math.max(10, Math.min(h - this.paddleP2.height - 10, this.paddleP2.y));
    }

    handlePaddleCollision(paddle, isP1) {
      const hitPoint = (this.ball.y - (paddle.y + paddle.height / 2)) / (paddle.height / 2);
      const angle = hitPoint * (Math.PI / 3.2);

      // Fast speed acceleration: +1.6 on standard hit, +2.8 on power smash
      const isSmash = Math.abs(hitPoint) > 0.65;
      const speedBoost = isSmash ? 2.8 : 1.6;
      const currentSpeed = Math.min(this.maxSpeed, Math.hypot(this.ball.vx, this.ball.vy) + speedBoost);
      
      this.ball.vx = (isP1 ? 1 : -1) * currentSpeed * Math.cos(angle);
      this.ball.vy = currentSpeed * Math.sin(angle);

      this.sound.playPaddleHit(isSmash, currentSpeed);
      this.createSparks(
        isP1 ? paddle.x + paddle.width : paddle.x,
        this.ball.y,
        currentSpeed > 18 ? '#ffe600' : (isP1 ? '#00f0ff' : '#ff007f'),
        isSmash ? 30 : 18
      );

      this.combo++;
      this.updateComboDisplay();
      if (isSmash || currentSpeed > 18) {
        this.triggerScreenShake();
      }

      this.updateSpeedBar(currentSpeed);
    }

    handlePointForP1() {
      this.scoreP1 += (this.gameMode === '1p' ? (10 + this.combo * 5) : 1);
      this.scoreDisplay.innerText = this.scoreP1;

      if (this.gameMode === '1p' && this.scoreP1 > this.bestScore) {
        this.bestScore = this.scoreP1;
        this.bestDisplay.innerText = this.bestScore;
        localStorage.setItem('handpong_best', this.bestScore.toString());
      }

      this.sound.playScore();
      this.createSparks(this.gameCanvas.width - 50, this.gameCanvas.height / 2, '#ffe600', 35);

      if (this.gameMode === '2p' && this.scoreP1 >= this.targetWinningScore) {
        this.triggerGameOver('PLAYER 1 WINS THE MATCH!');
      } else {
        this.resetBall(true);
      }
    }

    handlePointForP2() {
      if (this.gameMode === '1p') {
        // In 1P mode, Player 1 loses life
        this.livesP1--;
        this.combo = 0;
        this.updateComboDisplay();
        this.updateLivesDisplay();
        this.sound.playLoseLife();
        this.triggerScreenShake();
        this.createSparks(50, this.paddleP1.y + this.paddleP1.height / 2, '#ff2255', 30);

        if (this.livesP1 <= 0) {
          this.triggerGameOver('GAME OVER – COMPUTER WINS');
        } else {
          this.resetBall(false);
        }
      } else {
        // In 2P mode, Player 2 gets a point
        this.scoreP2 += 1;
        this.p2ScoreDisplay.innerText = this.scoreP2;
        this.combo = 0;
        this.updateComboDisplay();
        this.sound.playScore();
        this.createSparks(50, this.paddleP1.y + this.paddleP1.height / 2, '#ff007f', 35);

        if (this.scoreP2 >= this.targetWinningScore) {
          this.triggerGameOver('PLAYER 2 WINS THE MATCH!');
        } else {
          this.resetBall(false);
        }
      }
    }

    resetBall(p1WonRound) {
      const w = this.gameCanvas.width;
      const h = this.gameCanvas.height;
      this.ball.x = w / 2;
      this.ball.y = h / 2;
      
      const scoreCount = this.gameMode === '1p' ? Math.floor(this.scoreP1 / 60) : Math.floor((this.scoreP1 + this.scoreP2) / 3);
      const baseSpd = Math.min(this.maxSpeed - 2, this.baseSpeed + scoreCount);
      this.ball.speed = baseSpd;

      const angle = (Math.random() * Math.PI / 4) - (Math.PI / 8);
      this.ball.vx = (p1WonRound ? -1 : 1) * baseSpd * Math.cos(angle);
      this.ball.vy = baseSpd * Math.sin(angle);
      
      this.ballTrail = [];
      this.updateSpeedBar(baseSpd);
    }

    triggerScreenShake() {
      this.arena.classList.remove('shake');
      void this.arena.offsetWidth;
      this.arena.classList.add('shake');
      setTimeout(() => {
        this.arena.classList.remove('shake');
      }, 300);
    }

    createSparks(x, y, color, count = 15) {
      for (let i = 0; i < count; i++) {
        this.particles.push(new Particle(x, y, color, 1.2));
      }
    }

    updateLivesDisplay() {
      const hearts = this.livesHearts.querySelectorAll('.heart');
      hearts.forEach((heart, idx) => {
        if (idx < this.livesP1) {
          heart.classList.add('active');
        } else {
          heart.classList.remove('active');
        }
      });
    }

    updateSpeedBar(spd) {
      const pct = Math.min(100, Math.max(15, ((spd - this.baseSpeed) / (this.maxSpeed - this.baseSpeed)) * 100));
      this.speedBar.style.width = `${pct}%`;
    }

    updateComboDisplay() {
      if (this.combo > 1) {
        this.comboDisplay.classList.remove('hidden');
        this.comboCount.innerText = `x${this.combo}`;
      } else {
        this.comboDisplay.classList.add('hidden');
      }
    }

    // --- RENDERING ---
    render() {
      const ctx = this.gameCtx;
      const w = this.gameCanvas.width;
      const h = this.gameCanvas.height;

      ctx.clearRect(0, 0, w, h);

      // 1. Center Court
      this.renderArenaCourt(ctx, w, h);

      // 2. Ball Trail
      for (let i = 0; i < this.ballTrail.length; i++) {
        const t = this.ballTrail[i];
        t.alpha -= 0.035;
        if (t.alpha > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(t.x, t.y, this.ball.radius * (i / this.ballTrail.length), 0, Math.PI * 2);
          ctx.fillStyle = t.color;
          ctx.globalAlpha = t.alpha * 0.45;
          ctx.shadowBlur = 12;
          ctx.shadowColor = t.color;
          ctx.fill();
          ctx.restore();
        }
      }
      this.ballTrail = this.ballTrail.filter(t => t.alpha > 0);

      // 3. Particles
      for (const p of this.particles) {
        p.draw(ctx);
      }

      // 4. Player 1 Paddle (Left Vertical)
      this.renderPaddle(ctx, this.paddleP1, true);

      // 5. Player 2 / AI Paddle (Right Vertical)
      this.renderPaddle(ctx, this.paddleP2, false);

      // 6. Glowing Ball (Dynamic Supercharged Glow based on speed)
      const ballSpd = Math.hypot(this.ball.vx, this.ball.vy);
      let glowColor = '#00ff88';
      let innerGlow = '#a0ffdd';
      if (ballSpd > 20) {
        glowColor = '#ffe600'; // Supercharged Gold Plasma
        innerGlow = '#ffffff';
      } else if (ballSpd > 14 || this.combo > 3) {
        glowColor = '#ff007f'; // Hyper Neon Pink
        innerGlow = '#ff9ee2';
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(this.ball.x, this.ball.y, this.ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = Math.min(40, 18 + (ballSpd - 8) * 1.5);
      ctx.shadowColor = glowColor;
      ctx.fill();

      // Inner core
      ctx.beginPath();
      ctx.arc(this.ball.x, this.ball.y, this.ball.radius * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = innerGlow;
      ctx.fill();
      ctx.restore();
    }

    renderArenaCourt(ctx, w, h) {
      ctx.save();
      // Vertical Center Divider Line
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([16, 14]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      // Center court circle
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 75, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(157, 0, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner center dot
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 240, 255, 0.5)';
      ctx.fill();

      ctx.restore();
    }

    renderPaddle(ctx, paddle, isP1) {
      ctx.save();
      const radius = 8;
      const x = paddle.x;
      const y = paddle.y;
      const w = paddle.width;
      const h = paddle.height;

      // Glow effect
      ctx.shadowBlur = 22;
      ctx.shadowColor = paddle.glow;

      // Rounded vertical paddle
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      if (isP1) {
        grad.addColorStop(0, '#00f0ff');
        grad.addColorStop(0.5, '#ffffff');
        grad.addColorStop(1, '#00f0ff');
      } else {
        grad.addColorStop(0, '#ff007f');
        grad.addColorStop(0.5, '#ffffff');
        grad.addColorStop(1, '#ff007f');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // Border outline
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Center power core
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ffffff';
      ctx.fill();

      ctx.restore();
    }

    // --- GAME STATE CONTROLS ---
    startGame() {
      this.sound.resume();
      this.state = 'PLAYING';
      this.scoreP1 = 0;
      this.scoreP2 = 0;
      this.livesP1 = 3;
      this.combo = 0;
      this.gameTime = 0;
      this.scoreDisplay.innerText = '0';
      this.p2ScoreDisplay.innerText = '0';
      this.updateLivesDisplay();
      this.updateComboDisplay();

      this.btnStart.disabled = true;
      this.btnPause.disabled = false;
      this.btnRestart.disabled = false;
      this.btnExit.disabled = false;

      this.gameOverScreen.classList.add('hidden');
      this.pauseScreen.classList.add('hidden');

      this.startTimer();
      this.resetBall(true);
    }

    pauseGame() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.pauseScreen.classList.remove('hidden');
        this.btnPause.innerHTML = '<span class="btn-icon">▶</span>RESUME';
        clearInterval(this.timerInterval);
      } else if (this.state === 'PAUSED') {
        this.resumeGame();
      }
    }

    resumeGame() {
      if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this.pauseScreen.classList.add('hidden');
        this.btnPause.innerHTML = '<span class="btn-icon">⏸</span>PAUSE';
        this.startTimer();
      }
    }

    restartGame() {
      this.stopTimer();
      this.startGame();
    }

    exitGame() {
      this.state = 'STOPPED';
      this.stopTimer();
      this.btnStart.disabled = false;
      this.btnPause.disabled = true;
      this.btnRestart.disabled = true;
      this.btnExit.disabled = true;
      this.btnPause.innerHTML = '<span class="btn-icon">⏸</span>PAUSE';

      this.gameOverScreen.classList.add('hidden');
      this.pauseScreen.classList.add('hidden');
      this.resizeCanvases();
    }

    triggerGameOver(winnerText = 'GAME OVER') {
      this.state = 'GAMEOVER';
      this.stopTimer();
      
      this.winnerAnnouncement.innerText = winnerText;
      this.finalScore.innerText = this.scoreP1;

      if (this.gameMode === '2p') {
        this.finalScoreP2Wrap.classList.remove('hidden');
        this.finalScoreP2.innerText = this.scoreP2;
        this.finalBestWrap.classList.add('hidden');
        this.gameOverTitle.innerText = 'MATCH COMPLETE';
        this.gameOverTitle.className = 'overlay-title neon-blue';
      } else {
        this.finalScoreP2Wrap.classList.add('hidden');
        this.finalBestWrap.classList.remove('hidden');
        this.finalBest.innerText = this.bestScore;
        this.gameOverTitle.innerText = 'GAME OVER';
        this.gameOverTitle.className = 'overlay-title neon-red';
      }

      this.gameOverScreen.classList.remove('hidden');
      this.btnStart.disabled = false;
      this.btnPause.disabled = true;
    }

    startTimer() {
      if (this.timerInterval) clearInterval(this.timerInterval);
      this.timerInterval = setInterval(() => {
        this.gameTime++;
        const mins = Math.floor(this.gameTime / 60).toString().padStart(2, '0');
        const secs = (this.gameTime % 60).toString().padStart(2, '0');
        this.timeDisplay.innerText = `${mins}:${secs}`;
      }, 1000);
    }

    stopTimer() {
      if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
      }
    }

    toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          console.warn(`Fullscreen error: ${err.message}`);
        });
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen();
        }
      }
    }

    // --- EVENT BINDINGS ---
    bindEvents() {
      this.btnStart.addEventListener('click', () => this.startGame());
      this.btnPause.addEventListener('click', () => this.pauseGame());
      this.btnRestart.addEventListener('click', () => this.restartGame());
      this.btnExit.addEventListener('click', () => this.exitGame());
      this.btnResume.addEventListener('click', () => this.resumeGame());
      this.btnPlayAgain.addEventListener('click', () => this.startGame());
      this.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

      // Mode switch buttons
      this.btnMode1P.addEventListener('click', () => this.setGameMode('1p'));
      this.btnMode2P.addEventListener('click', () => this.setGameMode('2p'));

      // Drawer toggle
      this.btnToggleHelp.addEventListener('click', () => {
        this.infoDrawer.classList.toggle('drawer-closed');
      });

      this.btnCloseDrawer.addEventListener('click', () => {
        this.infoDrawer.classList.add('drawer-closed');
      });

      // Music Toggle
      this.musicToggle.addEventListener('click', () => {
        this.isMusicEnabled = !this.isMusicEnabled;
        this.sound.toggleMusic(this.isMusicEnabled);
        if (this.isMusicEnabled) {
          this.musicToggle.classList.add('active');
          this.musicToggle.querySelector('.music-label').innerText = 'SYNTH MUSIC: ON';
        } else {
          this.musicToggle.classList.remove('active');
          this.musicToggle.querySelector('.music-label').innerText = 'SYNTH MUSIC: OFF';
        }
      });

      // Difficulty Selectors (1P mode)
      this.diffBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this.diffBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.difficulty = btn.dataset.diff;
        });
      });

      // Keyboard Controls (W/S for P1, Up/Down for P2, Space for pause/start, F for Fullscreen)
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyW') this.keys.w = true;
        if (e.code === 'KeyS') this.keys.s = true;
        if (e.code === 'ArrowUp') this.keys.arrowUp = true;
        if (e.code === 'ArrowDown') this.keys.arrowDown = true;

        if (e.code === 'Space') {
          if (this.state === 'STOPPED' || this.state === 'GAMEOVER') {
            this.startGame();
          } else {
            this.pauseGame();
          }
        } else if (e.code === 'KeyF') {
          this.toggleFullscreen();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyW') this.keys.w = false;
        if (e.code === 'KeyS') this.keys.s = false;
        if (e.code === 'ArrowUp') this.keys.arrowUp = false;
        if (e.code === 'ArrowDown') this.keys.arrowDown = false;
      });
    }
  }

  // --- INITIALIZE ON DOM READY ---
  window.addEventListener('DOMContentLoaded', () => {
    new HandPongHorizontalGame();
  });

})();

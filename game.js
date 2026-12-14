const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const levelDisplay = document.getElementById('level-display');
const messageEl = document.getElementById('message');

let W = canvas.width, H = canvas.height;
function resize() {
  W = canvas.width = canvas.clientWidth;
  H = canvas.height = canvas.clientHeight;
  levelDisplay.textContent = 'লেভেল ' + (currentLevel + 1);
}
window.addEventListener('resize', resize);
resize();

// ---------- ইনপুট ----------
const keys = { left: false, right: false, jump: false };
document.getElementById('leftBtn').addEventListener('touchstart', e => { e.preventDefault(); keys.left = true; });
document.getElementById('leftBtn').addEventListener('touchend', e => { e.preventDefault(); keys.left = false; });
document.getElementById('rightBtn').addEventListener('touchstart', e => { e.preventDefault(); keys.right = true; });
document.getElementById('rightBtn').addEventListener('touchend', e => { e.preventDefault(); keys.right = false; });
document.getElementById('jumpBtn').addEventListener('touchstart', e => { e.preventDefault(); keys.jump = true; });
document.getElementById('jumpBtn').addEventListener('touchend', e => { e.preventDefault(); keys.jump = false; });

// কীবোর্ড সাপোর্ট (ডেস্কটপ টেস্টের জন্য)
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
  if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w') keys.jump = true;
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
  if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w') keys.jump = false;
});

// ---------- খেলোয়াড় ----------
const player = {
  x: 50, y: 0, w: 24, h: 24,
  vx: 0, vy: 0,
  speed: 3.5, jumpPower: -9.5,
  grounded: false, alive: true
};

let currentLevel = 0;
let missiles = [];
let platforms = [];
let traps = [];
let goal = { x: 0, y: 0, w: 40, h: 60 };
let gravity = 0.5;
let frame = 0;

// ---------- লেভেল ডিজাইন (কঠিন ও ট্রলি) ----------
function loadLevel(idx) {
  player.x = 40; player.y = 100; player.vx = 0; player.vy = 0; player.alive = true;
  missiles = []; platforms = []; traps = [];
  messageEl.textContent = '';

  if (idx === 0) {
    // লেভেল ১: সহজ দেখতে, কিন্তু মিসাইল ট্রিগার হয়
    platforms = [
      { x: 0, y: H - 40, w: W, h: 40 },
      { x: W * 0.6, y: H - 140, w: 100, h: 15 }
    ];
    goal = { x: W - 80, y: H - 100, w: 40, h: 60 };
    traps = [{ x: W * 0.3, y: H - 300, triggerX: W * 0.2, fired: false, type: 'missile' }];
  } else if (idx === 1) {
    // লেভেল ২: মেঝে ধসে যাওয়া + একাধিক মিসাইল
    platforms = [
      { x: 0, y: H - 40, w: W * 0.4, h: 40, falling: true, triggered: false },
      { x: W * 0.5, y: H - 40, w: W * 0.5, h: 40 },
      { x: W * 0.45, y: H - 180, w: 80, h: 15 }
    ];
    goal = { x: W - 60, y: H - 100, w: 40, h: 60 };
    traps = [
      { x: W * 0.2, y: 50, triggerX: W * 0.15, fired: false, type: 'missile' },
      { x: W * 0.8, y: 50, triggerX: W * 0.6, fired: false, type: 'missile' }
    ];
  } else {
    // লেভেল ৩: চূড়ান্ত কঠিন — মিথ্যা গোল, মিসাইল বৃষ্টি
    platforms = [
      { x: 0, y: H - 40, w: W * 0.3, h: 40 },
      { x: W * 0.4, y: H - 140, w: 70, h: 15 },
      { x: W * 0.6, y: H - 40, w: W * 0.4, h: 40 },
      { x: W * 0.75, y: H - 220, w: 60, h: 15 }
    ];
    goal = { x: W - 50, y: H - 120, w: 40, h: 60 };
    traps = [
      { x: 50, y: 50, triggerX: 60, fired: false, type: 'missile' },
      { x: W - 50, y: 50, triggerX: W * 0.45, fired: false, type: 'missile' },
      { x: W * 0.5, y: 20, triggerX: W * 0.3, fired: false, type: 'missile' }
    ];
  }
}

// ---------- মিসাইল ক্লাস ----------
class HomingMissile {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.speed = 3.2;
    this.turnSpeed = 0.08; // কত দ্রুত ঘুরে প্লেয়ারকে ফলো করবে
    this.angle = 0;
    this.radius = 8;
    this.exploded = false;
  }
  update() {
    if (!player.alive) return;
    const targetAngle = Math.atan2(player.y - this.y, player.x - this.x);
    let diff = targetAngle - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < this.turnSpeed) this.angle = targetAngle;
    else this.angle += Math.sign(diff) * this.turnSpeed;

    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;

    // সংঘর্ষ: প্লেয়ারকে মারলেই বিস্ফোরণ
    const dx = this.x - (player.x + player.w / 2);
    const dy = this.y - (player.y + player.h / 2);
    if (Math.hypot(dx, dy) < this.radius + 12) {
      player.alive = false;
      this.exploded = true;
      messageEl.textContent = '💥 মিসাইলে মারা গেছেন!';
    }
  }
  draw() {
    if (this.exploded) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    // মিসাইলের শরীর
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // লেজের আগুন
    ctx.fillStyle = '#ffa502';
    ctx.beginPath();
    ctx.moveTo(-12, -4); ctx.lineTo(-20, 0); ctx.lineTo(-12, 4);
    ctx.fill();
    ctx.restore();
  }
}

// ---------- গেম লুপ ----------
function update() {
  frame++;
  if (!player.alive) return;

  // মুভমেন্ট
  if (keys.left) player.vx = -player.speed;
  else if (keys.right) player.vx = player.speed;
  else player.vx *= 0.8;

  if (keys.jump && player.grounded) {
    player.vy = player.jumpPower;
    player.grounded = false;
  }

  // মাধ্যাকর্ষণ
  player.vy += gravity;
  player.x += player.vx;
  player.y += player.vy;

  // স্ক্রিনের সীমানা
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > W) player.x = W - player.w;

  // প্ল্যাটফর্ম সংঘর্ষ
  player.grounded = false;
  for (let p of platforms) {
    if (player.x + player.w > p.x && player.x < p.x + p.w &&
        player.y + player.h > p.y && player.y < p.y + p.h) {
      if (player.vy > 0 && player.y + player.h - player.vy <= p.y + 5) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.grounded = true;

        // ট্রল: মেঝে ধসে যাওয়া
        if (p.falling && !p.triggered && frame % 60 < 5) {
          p.triggered = true;
          setTimeout(() => { if (platforms.includes(p)) platforms.splice(platforms.indexOf(p), 1); }, 400);
        }
      }
    }
  }

  // মিসাইল ট্রিগার ও আপডেট
  for (let t of traps) {
    if (!t.fired && player.x > t.triggerX) {
      t.fired = true;
      missiles.push(new HomingMissile(t.x, t.y));
      // ট্রল: হঠাৎ আরও একটি মিসাইল পেছন দিক থেকে
      if (currentLevel >= 1) {
        setTimeout(() => {
          if (player.alive) missiles.push(new HomingMissile(W - t.x, 50));
        }, 600);
      }
    }
  }
  for (let m of missiles) m.update();
  missiles = missiles.filter(m => !m.exploded && m.x > -100 && m.x < W + 100 && m.y > -100 && m.y < H + 100);

  // মৃত্যু: নিচে পড়ে গেলে
  if (player.y > H + 50) {
    player.alive = false;
    messageEl.textContent = '💀 পড়ে মারা গেছেন!';
  }

  // গোল (Goal) এ পৌঁছালে পরের লেভেল
  if (player.alive &&
      player.x + player.w > goal.x && player.x < goal.x + goal.w &&
      player.y + player.h > goal.y && player.y < goal.y + goal.h) {
    currentLevel = (currentLevel + 1) % 3;
    loadLevel(currentLevel);
    levelDisplay.textContent = 'লেভেল ' + (currentLevel + 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // ব্যাকগ্রাউন্ড
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, W, H);

  // প্ল্যাটফর্ম
  for (let p of platforms) {
    ctx.fillStyle = p.falling ? '#c0392b' : '#3498db';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = '#000';
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // গোল (দরজা)
  ctx.fillStyle = '#2ecc71';
  ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
  ctx.fillStyle = '#fff';
  ctx.font = '12px sans-serif';
  ctx.fillText('GOAL', goal.x + 5, goal.y + 30);

  // মিসাইল
  for (let m of missiles) m.draw();

  // প্লেয়ার
  if (player.alive) {
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(player.x, player.y, player.w, player.h);
    // চোখ
    ctx.fillStyle = '#000';
    ctx.fillRect(player.x + 5, player.y + 6, 4, 4);
    ctx.fillRect(player.x + 15, player.y + 6, 4, 4);
  } else {
    ctx.fillStyle = '#e74c3c';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💀', player.x + player.w / 2, player.y + player.h / 2);
    ctx.textAlign = 'left';
  }
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

// রিস্টার্ট বাটন
document.getElementById('restartBtn').addEventListener('click', () => {
  loadLevel(currentLevel);
});

// শুরু
loadLevel(currentLevel);
loop();

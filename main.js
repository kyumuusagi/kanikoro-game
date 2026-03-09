const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Set canvas size
canvas.width = 800;
canvas.height = 800;

// Game Variables
let obstacles = [];
let collectibles = [];
let scoreFloaters = [];
let spawnTimer = 0;
let gameSpeed = 5;
let score = 0;
let animationFrameId;
let frames = 0;

// Game Constants
const GROUND_Y = 650;
const GRAVITY = 0.6;
const JUMP_FORCE = -15;

// Audio Context
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

// BGM
const bgm = new Audio('kanikorojazz.mp3');
bgm.loop = true;
bgm.volume = 0.5;

// Game Over Sound
const frySound = new Audio('fry_food.mp3');
frySound.volume = 0.8;

function playSound(type) {
    if (isMuted) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    // Play BGM on first interaction or jump if not playing
    if (bgm.paused && (type === 'jump')) {
        bgm.play().catch(e => console.log('BGM Play failed:', e));
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'jump') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'collect') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.setValueAtTime(1200, now + 0.05);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'powerup') {
        // パワーアップ音（キラキラとした効果音）
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.2);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.4);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.4, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
        osc.start(now);
        osc.stop(now + 0.5);
    } else if (type === 'pop') {
        // ボタンホバー時のPOP音
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.05);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'mega_powerup') {
        // 300%到達時のピロリロリンという効果音
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1318, now + 0.1);
        osc.frequency.setValueAtTime(1760, now + 0.2);
        osc.frequency.setValueAtTime(2637, now + 0.3);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
        osc.start(now);
        osc.stop(now + 0.6);
    } else if (type === 'invincible_tick') {
        // 無敵中のチカチカ・キラキラ音
        osc.type = 'sine';
        // 毎回ランダムな高音を鳴らす
        osc.frequency.setValueAtTime(1000 + Math.random() * 1000, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    }
}

// Load Player Image
const playerImgNormal = new Image();
playerImgNormal.src = 'kanikoro-koro.png';
const playerImgCrab = new Image();
playerImgCrab.src = 'kanikoro.png';
const kaniItemImg = new Image();
kaniItemImg.src = 'kani-item.png';

// Player Object
const player = {
    x: 100,
    y: 300,
    width: 60,
    height: 60,
    dy: 0,
    jumpPower: JUMP_FORCE,
    grounded: false,
    crabStage: 0, // 0: Normal, 1: Legs, 2: Claws, 3: Full Crab
    powerupTimer: 0, // パワーアップ演出用タイマー

    draw: function () {
        // スタート画面やゲームオーバー画面では描画しない
        if (gameState === 'START') return;

        // スコアに応じて画像を切り替える
        const currentImg = score >= 100 ? playerImgCrab : playerImgNormal;

        if (currentImg.complete) {
            // 画像を少し大きめに表示して見栄えを良くする
            const imgWidth = this.width + 40;
            const imgHeight = this.height + 40;
            let offsetX = -20;
            let offsetY = -38; // 2px下に下げる (-40 -> -38)

            // パワーアップ中（カニコロちゃん変身時）の震え演出
            if (this.powerupTimer > 0) {
                offsetX += (Math.random() - 0.5) * 10;
                offsetY += (Math.random() - 0.5) * 10;
            }

            // 画像の回転処理（走りアニメーション＆ジャンプ中）
            ctx.save(); // 現在の描画状態を保存

            // カニ度300%以上で神々しく光る演出（無敵中は別の光を優先）
            if (score >= 300 && this.invincibleTimer === 0) {
                ctx.shadowColor = '#FFF59D'; // 薄い黄色（ゴールド系）の光
                ctx.shadowBlur = 20 + Math.sin(frames * 0.1) * 10; // ふわふわと光る
            }

            // 無敵状態の点滅＆神々しい光（ピンク）
            if (this.invincibleTimer > 0) {
                // 点滅（残り時間が少ない60フレーム未満の時は速く点滅）
                let blinkInterval = this.invincibleTimer < 60 ? 4 : 8;
                if (Math.floor(frames / blinkInterval) % 2 === 0) {
                    ctx.globalAlpha = 0.5; // 半透明にしてチカチカさせる
                }

                ctx.shadowColor = '#FF4081';
                ctx.shadowBlur = 20 + Math.sin(frames * 0.4) * 15;
            }

            // 回転の基準点をプレイヤーの中心に移動
            ctx.translate(this.x + this.width / 2, this.y + this.height / 2);

            let angle = 0;
            if (!this.grounded) {
                // ジャンプ中は少し傾ける
                angle = -0.1;
            } else if (gameState === 'PLAYING') {
                // 走っている間（地面にいる時）は左右に揺らす
                // 揺れを速く（0.3 -> 0.6）、角度を小さく（0.15 -> 0.08）調整
                angle = Math.sin(frames * 0.6) * 0.08;
            }
            ctx.rotate(angle);

            // 中心を基準に描画するため、座標をずらす
            ctx.drawImage(
                currentImg,
                -this.width / 2 + offsetX,
                -this.height / 2 + offsetY,
                imgWidth,
                imgHeight
            );

            ctx.restore(); // 描画状態を元に戻す

            // 無敵モードのテキスト表示（画像の上に描画）
            if (this.invincibleTimer > 0) {
                let blinkInterval = this.invincibleTimer < 60 ? 4 : 8;
                if (Math.floor(frames / blinkInterval) % 2 === 0) {
                    ctx.fillStyle = '#FF4081'; // ピンク
                } else {
                    ctx.fillStyle = '#FFEB3B'; // 黄色
                }
                ctx.font = 'bold 20px "Kiwi Maru"';
                ctx.textAlign = 'center';
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 4;
                ctx.strokeText("無敵モード", this.x + this.width / 2, this.y - 15);
                ctx.fillText("無敵モード", this.x + this.width / 2, this.y - 15);
                ctx.textAlign = 'left'; // 左寄せに戻す
            }
        } else {
            // 画像読み込み前の仮の姿
            ctx.fillStyle = '#FFCC80';
            ctx.beginPath();
            ctx.roundRect(this.x, this.y, this.width, this.height, 20);
            ctx.fill();
        }
    },

    update: function () {
        // 無敵タイマーの減少
        if (this.invincibleTimer > 0) {
            this.invincibleTimer--;

            // 無敵中のサウンドエフェクト (チカチカ音)
            // 終了間近は音を速くする
            let soundInterval = this.invincibleTimer < 60 ? 4 : 8;
            if (gameState === 'PLAYING' && frames % soundInterval === 0) {
                playSound('invincible_tick');
            }
        }

        // パワーアップ演出のタイマーを減らす
        if (this.powerupTimer > 0) {
            this.powerupTimer--;
        }

        // Transformation Logic based on Score
        if (score < 30) this.crabStage = 0;
        else if (score < 60) this.crabStage = 1;
        else if (score < 100) this.crabStage = 2;
        else this.crabStage = 3;

        // Jump logic
        if (keys.Active && this.grounded) {
            this.dy = this.jumpPower;
            this.grounded = false;
            playSound('jump');
        }

        this.dy += GRAVITY;
        this.y += this.dy;

        // Ground collision
        if (this.y + this.height > GROUND_Y) {
            this.y = GROUND_Y - this.height;
            this.dy = 0;
            this.grounded = true;
        }
    }
};

// Input Handling
const keys = { Active: false };

function handleInput(e) {
    // Prevent default touch behaviors (scrolling, zooming)
    if (e.type === 'touchstart') e.preventDefault();
    if (e.type === 'keydown' && e.code !== 'Space') return;

    // Start Game Logic
    if (gameState === 'START' || gameState === 'GAMEOVER') {
        // Debounce slightly to prevent jump immediately after restart
        if (gameState === 'GAMEOVER' && e.target.id !== 'restart-btn') return;
        if (gameState === 'START') resetGame();
        return;
    }

    // Gameplay Logic
    if (gameState === 'PLAYING') {
        keys.Active = true;
        // Resume Audio Context (user interaction)
        if (audioCtx.state === 'suspended') audioCtx.resume();
    }
}

function handleInputEnd(e) {
    if (e.type === 'keyup' && e.code !== 'Space') return;
    keys.Active = false;
}

// Keyboard (Global)
window.addEventListener('keydown', handleInput);
window.addEventListener('keyup', handleInputEnd);

// Touch/Mouse (Global - 画面のどこをタップしてもジャンプできるように変更)
window.addEventListener('mousedown', (e) => {
    // ボタンのクリックはジャンプ反応から除外する
    if (e.target.tagName !== 'BUTTON') handleInput(e);
});
window.addEventListener('mouseup', handleInputEnd);
window.addEventListener('touchstart', (e) => {
    if (e.target.tagName !== 'BUTTON') handleInput(e);
}, { passive: false });
window.addEventListener('touchend', handleInputEnd);


// Obstacle Class
class Obstacle {
    constructor() {
        this.x = canvas.width;
        this.y = GROUND_Y - 40;
        this.width = 15;
        this.height = 50;
        this.type = Math.random() > 0.5 ? 'FORK' : 'KNIFE';
        this.markedForDeletion = false;
    }

    update() {
        this.x -= gameSpeed;
        if (this.x + this.width < 0) this.markedForDeletion = true;
    }

    draw() {
        ctx.fillStyle = '#B0BEC5'; // Metallic Silver
        ctx.strokeStyle = '#78909C';

        if (this.type === 'FORK') {
            // Fork Handle
            ctx.fillRect(this.x + 5, this.y, 5, 40);
            // Prongs
            ctx.beginPath();
            ctx.moveTo(this.x + 5, this.y);
            ctx.lineTo(this.x, this.y - 15);
            ctx.moveTo(this.x + 7.5, this.y);
            ctx.lineTo(this.x + 7.5, this.y - 15);
            ctx.moveTo(this.x + 10, this.y);
            ctx.lineTo(this.x + 15, this.y - 15);
            ctx.stroke();
        } else {
            // Knife
            ctx.beginPath();
            ctx.moveTo(this.x + 5, this.y + 40);
            ctx.lineTo(this.x + 5, this.y - 20); // Handle to tip
            ctx.bezierCurveTo(this.x + 15, this.y - 10, this.x + 15, this.y + 20, this.x + 5, this.y + 40);
            ctx.fill();
            ctx.stroke();
        }
    }
}

// Collectible Class
class Collectible {
    constructor() {
        this.x = canvas.width;
        this.y = GROUND_Y - 60 - Math.random() * 80;
        this.width = 30;
        this.height = 30;
        this.markedForDeletion = false;
        this.oscillationOffset = Math.random() * Math.PI * 2;
    }

    update() {
        this.x -= gameSpeed;
        this.y += Math.sin(frames * 0.05 + this.oscillationOffset) * 0.5; // Float
        if (this.x + this.width < 0) this.markedForDeletion = true;
    }

    draw() {
        if (kaniItemImg.complete) {
            // 画像を描画（30x30より少し大きく描画して見栄え良く）
            ctx.drawImage(kaniItemImg, this.x - 5, this.y - 5, this.width + 10, this.height + 10);
        } else {
            // 画像読み込み前の仮の姿（元の赤い丸）
            ctx.fillStyle = '#FF5252';
            ctx.beginPath();
            ctx.arc(this.x + 15, this.y + 15, 15, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFF';
            ctx.font = '20px "Kiwi Maru"';
            ctx.fillText('🦀', this.x + 5, this.y + 22);
        }

        // 光るエフェクト（Glow）は残しておく
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.abs(Math.sin(frames * 0.1))})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x + 15, this.y + 15, 18, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// Clouds
class Cloud {
    constructor() {
        this.x = canvas.width;
        this.y = Math.random() * 200 + 20; // 画面の上の方（最上部〜200px程度）だけに配置
        this.size = Math.random() * 20 + 20;
        this.speed = Math.random() * 0.5 + 0.2; // ゆっくり動く
        this.opacity = Math.random() * 0.4 + 0.4;
        this.markedForDeletion = false;
    }
    update() {
        this.x -= this.speed + (gameSpeed * 0.1);
        if (this.x + this.size * 3 < 0) this.markedForDeletion = true;
    }
    draw() {
        ctx.fillStyle = `rgba(255, 255, 255, ${this.opacity})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.arc(this.x + this.size, this.y - this.size * 0.3, this.size * 0.8, 0, Math.PI * 2);
        ctx.arc(this.x + this.size * 1.5, this.y + this.size * 0.2, this.size * 0.9, 0, Math.PI * 2);
        ctx.arc(this.x - this.size * 0.5, this.y + this.size * 0.1, this.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Hidden Block Classes
class HiddenBlock {
    constructor() {
        this.x = canvas.width;
        this.y = GROUND_Y - 140 - Math.random() * 40; // ジャンプで届く高さ
        this.width = 40;
        this.height = 40;
        this.markedForDeletion = false;
        this.hit = false;
    }
    update() {
        this.x -= gameSpeed;
        if (this.x + this.width < 0) this.markedForDeletion = true;
    }
    draw() {
        if (!this.hit) {
            // 普通の見えるブロック（オレンジ色のレンガ風）
            ctx.fillStyle = '#FFA726'; // オレンジ
            ctx.fillRect(this.x, this.y, this.width, this.height);
            ctx.strokeStyle = '#E65100'; // 濃いオレンジの枠
            ctx.lineWidth = 2;
            ctx.strokeRect(this.x, this.y, this.width, this.height);
            // ？マークをつける
            ctx.fillStyle = '#FFF';
            ctx.font = 'bold 24px "Kiwi Maru"';
            ctx.textAlign = 'center';
            ctx.fillText('？', this.x + this.width / 2, this.y + 28);
            ctx.textAlign = 'left';
        } else {
            // 叩かれた後（空っぽのブロック）
            ctx.fillStyle = '#D7CCC8';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            ctx.strokeStyle = '#8D6E63';
            ctx.lineWidth = 2;
            ctx.strokeRect(this.x, this.y, this.width, this.height);
        }
    }
}

class StarItem {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 30;
        this.height = 30;
        this.markedForDeletion = false;
        this.dy = -10; // ポップアップする
        this.dx = 4;   // 前方（右）に飛び出す
        this.grounded = false;
    }
    update() {
        if (!this.grounded) {
            // 空中では前（右）に飛ぶことで、プレイヤーが追い越さないようにする
            this.x += this.dx;
            this.dy += GRAVITY;
            this.y += this.dy;
            if (this.y + this.height > GROUND_Y) {
                this.y = GROUND_Y - this.height;
                this.dy = 0;
                this.dx = 0;
                this.grounded = true;
            }
        } else {
            // 地面に落ちたあとは、通常のアイテムと同様に左へ流れてプレイヤーに向かってくる
            this.x -= gameSpeed;
        }

        // 画面外（左側、もしくは右に行きすぎた場合）で消去
        if (this.x + this.width < 0 || this.x > canvas.width + 100) this.markedForDeletion = true;
    }
    draw() {
        ctx.save();
        ctx.shadowColor = '#FFEB3B'; // 黄色のオーラ
        ctx.shadowBlur = 15;
        ctx.fillStyle = '#FFF176';
        ctx.beginPath();
        ctx.arc(this.x + 15, this.y + 15, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#FFF';
        ctx.font = '20px "Kiwi Maru"';
        ctx.fillText('⭐', this.x + 5, this.y + 22);
    }
}

// Floating Score Effect
class ScoreFloater {
    constructor(x, y, text) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.life = 30;
    }
    update() {
        this.y -= 2;
        this.life--;
    }
    draw() {
        ctx.fillStyle = `rgba(255, 87, 34, ${this.life / 30})`;
        ctx.font = 'bold 20px "Kiwi Maru"';
        ctx.fillText(this.text, this.x, this.y);
    }
}

function spawnObject() {
    spawnTimer++;

    // ベースとなる出現間隔（スコアが上がると短くなる）
    let baseInterval = Math.max(45, 100 - score * 0.5);

    // 0〜40フレームのランダムな揺らぎを加えて、毎回ランダムに狭くなったり広くなったりさせる
    let spawnInterval = baseInterval + (Math.random() * 40);

    if (spawnTimer > spawnInterval) {
        spawnTimer = 0; // 追加: タイマーをリセットしないと毎フレーム生成されてしまうバグの修正
        let isObstacle = false;
        // ナイフ・フォークが出る確率(70%)、カニアイテムが出る確率(30%)
        if (Math.random() > 0.3) {
            obstacles.push(new Obstacle());
            isObstacle = true;
        } else {
            collectibles.push(new Collectible());
        }

        // 障害物の上には隠しブロックを配置しない
        // 障害物がない場合（カニアイテムの場合）に、30%の確率で隠しブロックも一緒に出現（全体として約9%）
        if (!isObstacle && Math.random() < 0.30) {
            hiddenBlocks.push(new HiddenBlock());
        }
    }
}

function checkCollisions() {
    // Player Hitbox (smaller than sprite for forgiveness)
    // 描画サイズ：幅100(60+40), 高さ100(60+40)、オフセット: x-20, y-38
    // 画像より少しだけ小さめの判定にして、避けやすく、アイテムを取りやすくする
    const px = player.x - 10;
    const py = player.y - 20;
    const pw = player.width + 20;
    const ph = player.height + 20;

    // Obstacles
    for (let i = 0; i < obstacles.length; i++) {
        let obs = obstacles[i];
        if (
            px < obs.x + obs.width &&
            px + pw > obs.x &&
            py < obs.y + obs.height &&
            py + ph > obs.y
        ) {
            if (player.invincibleTimer > 0) {
                // 無敵時は障害物を破壊
                playSound('pop');
                scoreFloaters.push(new ScoreFloater(obs.x, obs.y, "弾き飛ばした！"));
                obstacles.splice(i, 1);
                i--;
            } else {
                gameOver();
            }
        }
    }

    // Collectibles
    for (let i = 0; i < collectibles.length; i++) {
        let col = collectibles[i];
        if (
            px < col.x + col.width &&
            px + pw > col.x &&
            py < col.y + col.height &&
            py + ph > col.y
        ) {
            // カニ度100%に到達した瞬間
            if (score < 100 && score + 10 >= 100) {
                playSound('powerup');
                player.powerupTimer = 30; // 30フレーム（約0.5秒）震える
                scoreFloaters.push(new ScoreFloater(player.x, player.y - 40, "カニコロちゃんに変身！"));

                // 100%に到達したらスピードアップして難易度を上げる
                gameSpeed += 2.0;
            } else if (score < 300 && score + 10 >= 300) {
                // カニ度300%に到達した瞬間
                playSound('mega_powerup');
                player.powerupTimer = 60; // 60フレーム（約1秒）長めに震える
                scoreFloaters.push(new ScoreFloater(player.x, player.y - 40, "光るカニコロちゃん！覚醒！"));

                // 300%に到達したらさらにスピードアップして超難易度にする
                gameSpeed += 3.0;
            } else {
                playSound('collect');
            }
            score += 10;
            scoreFloaters.push(new ScoreFloater(player.x, player.y, "+10% カニ"));

            updateScore();
            collectibles.splice(i, 1);
            i--;
        }
    }

    // HiddenBlocks (下から叩く)
    for (let block of hiddenBlocks) {
        if (!block.hit &&
            px < block.x + block.width &&
            px + pw > block.x &&
            py < block.y + block.height &&
            py + ph > block.y) {

            // 下から上昇中（dy < 0）にブロックの底に当たった場合
            if (player.dy < 0 && player.y > block.y + block.height - 25) {
                block.hit = true;
                player.dy = 0; // 頭をぶつけて落下
                playSound('pop');
                // 無敵スターアイテム出現
                stars.push(new StarItem(block.x + 5, block.y - 30));
            }
        }
    }

    // Stars (無敵アイテム)
    for (let i = 0; i < stars.length; i++) {
        let star = stars[i];
        if (
            px < star.x + star.width &&
            px + pw > star.x &&
            py < star.y + star.height &&
            py + ph > star.y
        ) {
            playSound('mega_powerup');
            player.invincibleTimer = 300; // 5秒間無敵 (60fps * 5)
            scoreFloaters.push(new ScoreFloater(player.x, player.y - 40, "無敵スターパワー！"));
            stars.splice(i, 1);
            i--;
        }
    }
}

function updateScore() {
    scoreDisplay.innerText = score;
}

function gameOver() {
    gameState = 'GAMEOVER';
    finalScoreDisplay.innerText = score;

    // ハイスコアの更新と保存プロセス
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('kanikoroHighScore', highScore);
        if (newRecordMsg) newRecordMsg.style.display = 'block';
    } else {
        if (newRecordMsg) newRecordMsg.style.display = 'none';
    }

    // ベストスコア表示の更新
    if (bestScoreOverDisplay) bestScoreOverDisplay.innerText = highScore;
    if (bestScoreStartDisplay) bestScoreStartDisplay.innerText = highScore;

    gameOverScreen.classList.remove('hidden');
    cancelAnimationFrame(animationFrameId);

    // ゲームオーバー時にBGMを止めて、揚がる音を鳴らす
    bgm.pause();
    frySound.play().catch(e => console.log('Fry sound failed:', e));
}

// UI Elements
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const scoreDisplay = document.getElementById('score');
const finalScoreDisplay = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');

// ハイスコア表示用要素
const bestScoreStartDisplay = document.getElementById('best-score');
const bestScoreOverDisplay = document.getElementById('game-over-best-score');
const newRecordMsg = document.getElementById('new-record-msg');

// X（Twitter）シェア機能
const shareBtnStart = document.getElementById('share-btn-start');
const shareBtnOver = document.getElementById('share-btn-over');

function shareScore(e) {
    if (e) e.stopPropagation();
    const text = encodeURIComponent(`『カニになりたいクリームコロッケちゃんゲーム』で、ベストカニ度 ${highScore}% を達成しました！🦀✨`);
    const hashtags = encodeURIComponent('カニコロちゃん');
    const gameUrl = encodeURIComponent('https://kanikoro-game.netlify.app/');
    const url = `https://twitter.com/intent/tweet?text=${text}&url=${gameUrl}&hashtags=${hashtags}`;
    window.open(url, '_blank');
}

if (shareBtnStart) {
    shareBtnStart.addEventListener('click', shareScore);
    shareBtnStart.addEventListener('touchstart', shareScore);
}
if (shareBtnOver) {
    shareBtnOver.addEventListener('click', shareScore);
    shareBtnOver.addEventListener('touchstart', shareScore);
}

// ハイスコアの読み込み（保存されていない場合は0）
let highScore = parseInt(localStorage.getItem('kanikoroHighScore')) || 0;
if (bestScoreStartDisplay) bestScoreStartDisplay.innerText = highScore;
if (bestScoreOverDisplay) bestScoreOverDisplay.innerText = highScore;

restartBtn.addEventListener('click', resetGame);
restartBtn.addEventListener('mouseenter', () => playSound('pop'));

function resetGame() {
    // 既に動いているループがあれば止めて、ボタン等のフォーカスを外す（スペースキー連打で誤作動しないように）
    cancelAnimationFrame(animationFrameId);
    if (document.activeElement) {
        document.activeElement.blur();
    }

    // ブラウザの自動再生ポリシー対策：ユーザー操作（ボタンクリックなど）で開始した際に確実にAudioContextを再開する
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    gameState = 'PLAYING';
    score = 0;
    frames = 0;
    updateScore();
    spawnTimer = 0;
    gameSpeed = 5;

    player.y = GROUND_Y - 60; // 地面の上に配置
    player.dy = 0;
    player.grounded = false;
    player.crabStage = 0;
    player.powerupTimer = 0;
    player.invincibleTimer = 0;

    obstacles = [];
    collectibles = [];
    scoreFloaters = [];
    clouds = [];
    hiddenBlocks = [];
    stars = [];

    // 初期状態で少しだけ（2個程度）雲を出しておく
    for (let i = 0; i < 2; i++) {
        let c = new Cloud();
        c.x = Math.random() * canvas.width;
        clouds.push(c);
    }

    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');

    // Attempt to start BGM
    if (bgm.paused) {
        bgm.play().catch(e => console.log('BGM Play failed:', e));
    }

    loop();
}

function update() {
    if (gameState !== 'PLAYING') return;

    player.update();
    spawnObject();

    // Spawn Clouds (出現確率を0.02から0.005へ大幅に減らす)
    if (Math.random() < 0.005) clouds.push(new Cloud());

    [...obstacles, ...collectibles, ...clouds, ...hiddenBlocks, ...stars].forEach(obj => obj.update());

    // Score Floaters
    scoreFloaters.forEach(f => f.update());
    scoreFloaters = scoreFloaters.filter(f => f.life > 0);

    // Remove off-screen objects
    obstacles = obstacles.filter(o => !o.markedForDeletion);
    collectibles = collectibles.filter(c => !c.markedForDeletion);
    clouds = clouds.filter(c => !c.markedForDeletion);
    hiddenBlocks = hiddenBlocks.filter(b => !b.markedForDeletion);
    stars = stars.filter(s => !s.markedForDeletion);

    checkCollisions();

    // Gradual speed increase
    if (frames % 600 === 0) gameSpeed += 0.2;
    frames++;
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Gradient Sky
    const grd = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grd.addColorStop(0, '#E0F7FA');
    grd.addColorStop(1, '#B2EBF2');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Clouds (空に描画)
    clouds.forEach(c => c.draw());

    // Table/Sand
    ctx.fillStyle = '#FFF3E0';
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);
    // Table pattern
    ctx.fillStyle = '#FFE0B2';
    for (let i = 0; i < canvas.width; i += 40) {
        ctx.fillRect((i - (frames * gameSpeed) % 40), GROUND_Y, 20, canvas.height - GROUND_Y);
    }

    // Draw Objects
    player.draw();
    [...hiddenBlocks, ...obstacles, ...collectibles, ...stars].forEach(obj => obj.draw());
    scoreFloaters.forEach(obj => obj.draw());
}

function loop() {
    update();
    draw();

    if (gameState === 'PLAYING') {
        animationFrameId = requestAnimationFrame(loop);
    }
}

// Sound Toggle Logic
const soundBtn = document.getElementById('sound-toggle');
let isMuted = false;

if (soundBtn) {
    soundBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isMuted = !isMuted;

        if (isMuted) {
            bgm.pause();
            audioCtx.suspend();
            soundBtn.innerText = '🔇';
        } else {
            if (gameState === 'PLAYING') bgm.play().catch(e => console.log(e));
            audioCtx.resume();
            soundBtn.innerText = '🔊';
        }
    });
    // Prevent touch defaults
    soundBtn.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        e.preventDefault();
        soundBtn.click();
    });
}

// Start Button Logic
const startBtn = document.getElementById('start-btn');
if (startBtn) {
    startBtn.addEventListener('mouseenter', () => playSound('pop'));
    startBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent bubbling to window listeners
        resetGame();
    });
    startBtn.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        e.preventDefault();
        resetGame();
    });
}

// Initial Draw
draw();

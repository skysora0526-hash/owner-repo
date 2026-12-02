"use client";
import { useEffect, useRef, useState } from "react";
import type { GameComponentProps } from "../clientTypes";
import { RUNNER, runnerSpeed } from "./physics";

// ---- 画面（論理座標） ----
const W = 600;
const H = 220;
const GROUND_Y = 180;
const GRAVITY = 2400; // px/s^2
const JUMP_V = 780; // px/s
const CAT = { x: 70, w: 44, h: 34 };

type Obstacle = { kind: "pot" | "crow"; x: number; y: number; w: number; h: number; seed: number };
type Phase = "ready" | "starting" | "running" | "over";

interface State {
  t: number; // ゲーム内経過時間 [s]
  dist: number; // [m]
  catY: number; // 足元の高さ（地面=0、上が正）
  vy: number;
  obstacles: Obstacle[];
  nextGap: number;
  scroll: number;
  clouds: { x: number; y: number; s: number }[];
}

const newState = (): State => ({
  t: 0,
  dist: 0,
  catY: 0,
  vy: 0,
  obstacles: [],
  nextGap: 500,
  scroll: 0,
  clouds: [
    { x: 120, y: 40, s: 1 },
    { x: 380, y: 60, s: 0.7 },
    { x: 560, y: 30, s: 0.9 },
  ],
});

export default function RunnerGame({ start, finish, highScore }: GameComponentProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef<State>(newState());
  const phaseRef = useRef<Phase>("ready");
  const [phase, setPhase] = useState<Phase>("ready");
  const highRef = useRef(highScore);
  highRef.current = highScore;
  const overAt = useRef(0);

  const setP = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  // ---- 入力 ----
  const press = async () => {
    const p = phaseRef.current;
    if (p === "running") {
      const s = state.current;
      if (s.catY <= 0.01) s.vy = JUMP_V;
      return;
    }
    if (p === "starting") return;
    if (p === "over" && performance.now() - overAt.current < 600) return; // 連打で即リトライしないように
    setP("starting");
    const ok = await start();
    if (!ok) {
      setP("ready");
      return;
    }
    state.current = newState();
    setP("running");
  };
  const pressRef = useRef(press);
  pressRef.current = press;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        if (!e.repeat) pressRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- ゲームループ ----
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round((cssW * H * dpr) / W);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const loop = (now: number) => {
      // タブ非表示などで間が空いても一気に進まないよう dt を制限（ゲーム時間 ≤ 実時間）
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (phaseRef.current === "running") update(dt);
      draw(ctx, state.current, phaseRef.current, highRef.current, now);
      raf = requestAnimationFrame(loop);
    };

    const update = (dt: number) => {
      const s = state.current;
      s.t += dt;
      const v = runnerSpeed(s.t); // m/s
      s.dist += v * dt;
      const dx = v * RUNNER.PX_PER_M * dt;
      s.scroll += dx;

      // ジャンプ
      if (s.catY > 0 || s.vy > 0) {
        s.vy -= GRAVITY * dt;
        s.catY = Math.max(0, s.catY + s.vy * dt);
        if (s.catY === 0) s.vy = 0;
      }

      // 雲
      for (const c of s.clouds) {
        c.x -= dx * 0.15;
        if (c.x < -60) {
          c.x = W + Math.random() * 100;
          c.y = 20 + Math.random() * 60;
        }
      }

      // 障害物
      for (const o of s.obstacles) o.x -= o.kind === "crow" ? dx * 1.15 : dx;
      s.obstacles = s.obstacles.filter((o) => o.x + o.w > -10);
      s.nextGap -= dx;
      if (s.nextGap <= 0) {
        const speedPx = v * RUNNER.PX_PER_M;
        const canCrow = s.dist > 400;
        if (canCrow && Math.random() < 0.25) {
          s.obstacles.push({ kind: "crow", x: W + 20, y: GROUND_Y - 30 - Math.random() * 14, w: 36, h: 20, seed: Math.random() });
        } else {
          const big = Math.random() < 0.3 + Math.min(0.3, s.dist / 5000);
          const count = big && Math.random() < 0.5 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const w = big ? 26 : 20;
            const h = big ? 38 : 28;
            s.obstacles.push({ kind: "pot", x: W + 20 + i * (w + 2), y: GROUND_Y - h, w, h, seed: Math.random() });
          }
        }
        // 次の障害物までの間隔: 速いほど広く（必ずジャンプで越えられる距離を確保）
        s.nextGap = speedPx * (0.75 + Math.random() * 0.9) + 60;
      }

      // 当たり判定（少し小さめに）
      const cx = CAT.x + 8;
      const cw = CAT.w - 16;
      const cy = GROUND_Y - s.catY - CAT.h + 6;
      const ch = CAT.h - 8;
      for (const o of s.obstacles) {
        const ox = o.x + 4;
        const ow = o.w - 8;
        const oy = o.y + 4;
        const oh = o.h - 6;
        if (cx < ox + ow && cx + cw > ox && cy < oy + oh && cy + ch > oy) {
          gameOver();
          return;
        }
      }
    };

    const gameOver = () => {
      overAt.current = performance.now();
      setP("over");
      const distance = Math.floor(state.current.dist);
      if (distance > highRef.current) highRef.current = distance;
      finish({ distance });
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="select-none">
      <canvas
        ref={canvasRef}
        className="block w-full touch-manipulation rounded-2xl shadow-sm ring-1 ring-black/5"
        style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={(e) => {
          e.preventDefault();
          press();
        }}
      />
      <p className="mt-2 text-center text-xs text-gray-500">
        {phase === "running" ? "タップ / スペースキーでジャンプ" : "画面をタップ / スペースキーでスタート"}
      </p>
    </div>
  );
}

// ---------------- 描画（すべてオリジナルの図形で描く） ----------------

function draw(ctx: CanvasRenderingContext2D, s: State, phase: Phase, high: number, now: number) {
  // 空（夕方っぽいグラデーション）
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#c7d2fe");
  g.addColorStop(1, "#fde68a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 雲
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const c of s.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 26 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 16 * c.s, c.y - 6 * c.s, 16 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 遠くの家並み（パララックス）
  ctx.fillStyle = "#a5b4fc";
  const off = (s.scroll * 0.3) % 120;
  for (let i = -1; i < W / 120 + 2; i++) {
    const x = i * 120 - off;
    ctx.fillRect(x + 10, GROUND_Y - 50, 40, 50);
    ctx.beginPath();
    ctx.moveTo(x + 5, GROUND_Y - 50);
    ctx.lineTo(x + 30, GROUND_Y - 70);
    ctx.lineTo(x + 55, GROUND_Y - 50);
    ctx.fill();
    ctx.fillRect(x + 70, GROUND_Y - 35, 35, 35);
  }

  // 地面
  ctx.fillStyle = "#86efac";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = "#4ade80";
  const goff = s.scroll % 40;
  for (let x = -goff; x < W; x += 40) ctx.fillRect(x, GROUND_Y + 12, 18, 4);
  ctx.fillStyle = "#166534";
  ctx.fillRect(0, GROUND_Y, W, 2);

  // 障害物
  for (const o of s.obstacles) (o.kind === "pot" ? drawPot : drawCrow)(ctx, o, now);

  // ネコ
  drawCat(ctx, CAT.x, GROUND_Y - s.catY, s, phase, now);

  // スコア
  ctx.fillStyle = "#1e1b4b";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${Math.floor(s.dist).toLocaleString()} m`, W - 12, 26);
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillStyle = "#4338ca";
  ctx.fillText(`HI ${high.toLocaleString()} m`, W - 12, 44);

  if (phase !== "running") {
    ctx.fillStyle = "rgba(30,27,75,0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = "bold 26px system-ui, sans-serif";
    const title = phase === "over" ? "ゲームオーバー" : phase === "starting" ? "じゅんび中…" : "ネコダッシュ";
    ctx.fillText(title, W / 2, H / 2 - 8);
    ctx.font = "bold 14px system-ui, sans-serif";
    if (phase !== "starting") ctx.fillText(phase === "over" ? "タップでもう一回" : "タップでスタート", W / 2, H / 2 + 20);
  }
}

function drawCat(ctx: CanvasRenderingContext2D, x: number, footY: number, s: State, phase: Phase, now: number) {
  const running = phase === "running";
  const airborne = footY < GROUND_Y - 0.5;
  const step = running && !airborne ? Math.floor(now / 90) % 2 : 0;
  const bodyY = footY - 20;
  const orange = "#fb923c";
  const dark = "#c2410c";

  // しっぽ（ゆらゆら）
  ctx.strokeStyle = orange;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x + 4, bodyY);
  ctx.quadraticCurveTo(x - 10, bodyY - 6, x - 6, bodyY - 18 + Math.sin(now / 120) * 3);
  ctx.stroke();

  // 足
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  const legs = airborne ? [[8, 4], [30, 4]] : step ? [[8, 0], [30, 6]] : [[12, 6], [26, 0]];
  for (const [lx, lift] of legs) {
    ctx.beginPath();
    ctx.moveTo(x + lx, bodyY + 6);
    ctx.lineTo(x + lx + (airborne ? 4 : 0), footY - lift);
    ctx.stroke();
  }

  // 胴体
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.ellipse(x + 20, bodyY, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // しま模様
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  for (const sx of [12, 19, 26]) {
    ctx.beginPath();
    ctx.moveTo(x + sx, bodyY - 10);
    ctx.lineTo(x + sx + 2, bodyY - 4);
    ctx.stroke();
  }

  // 頭
  const hx = x + 40;
  const hy = bodyY - 10;
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.arc(hx, hy, 11, 0, Math.PI * 2);
  ctx.fill();
  // 耳
  ctx.beginPath();
  ctx.moveTo(hx - 9, hy - 5);
  ctx.lineTo(hx - 6, hy - 17);
  ctx.lineTo(hx - 1, hy - 9);
  ctx.moveTo(hx + 1, hy - 9);
  ctx.lineTo(hx + 7, hy - 17);
  ctx.lineTo(hx + 10, hy - 5);
  ctx.fill();
  // 顔
  ctx.fillStyle = "#1f2937";
  if (phase === "over") {
    ctx.font = "bold 9px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("x  x", hx + 2, hy + 1);
  } else {
    ctx.beginPath();
    ctx.arc(hx - 1, hy - 1, 1.8, 0, Math.PI * 2);
    ctx.arc(hx + 6, hy - 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#f472b6";
  ctx.beginPath();
  ctx.arc(hx + 3, hy + 3, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // ヒゲ
  ctx.strokeStyle = "#7c2d12";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(hx + 7, hy + 3);
  ctx.lineTo(hx + 15, hy + 1);
  ctx.moveTo(hx + 7, hy + 5);
  ctx.lineTo(hx + 15, hy + 6);
  ctx.stroke();
}

function drawPot(ctx: CanvasRenderingContext2D, o: Obstacle) {
  const potH = o.h * 0.55;
  const potY = o.y + o.h - potH;
  // 植物
  ctx.fillStyle = "#15803d";
  const leaves = 3;
  for (let i = 0; i < leaves; i++) {
    const lx = o.x + o.w / 2 + (i - 1) * (o.w / 4);
    ctx.beginPath();
    ctx.ellipse(lx, potY - (o.h - potH) / 2 + (i === 1 ? -3 : 2), 4, (o.h - potH) / 2 + 2, (i - 1) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (o.seed > 0.5) {
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(o.x + o.w / 2, o.y + 3, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // 鉢
  ctx.fillStyle = "#b45309";
  ctx.beginPath();
  ctx.moveTo(o.x, potY);
  ctx.lineTo(o.x + o.w, potY);
  ctx.lineTo(o.x + o.w - 4, o.y + o.h);
  ctx.lineTo(o.x + 4, o.y + o.h);
  ctx.fill();
  ctx.fillStyle = "#92400e";
  ctx.fillRect(o.x - 2, potY, o.w + 4, 5);
}

function drawCrow(ctx: CanvasRenderingContext2D, o: Obstacle, now: number) {
  const flap = Math.sin(now / 80 + o.seed * 10);
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  ctx.fillStyle = "#111827";
  // 翼
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy);
  ctx.lineTo(cx + 6, cy - 2);
  ctx.lineTo(cx + 2, cy - 4 - flap * 10);
  ctx.fill();
  // 体
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // 頭とくちばし
  ctx.beginPath();
  ctx.arc(o.x + 4, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.moveTo(o.x, cy - 1);
  ctx.lineTo(o.x - 7, cy + 1);
  ctx.lineTo(o.x, cy + 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(o.x + 3, cy - 1, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

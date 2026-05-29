/* ═══════════════════════════════════════════════════════════════
   SISTEMA INTELIGENTE DE CÁLCULOS DE CAÍDA LIBRE
   script.js — Lógica principal de la aplicación
   ═══════════════════════════════════════════════════════════════ */

// ─── CONSTANTES ──────────────────────────────────────────────────
const G_DEFAULT = 9.8;   // m/s² — aceleración gravitacional estándar

// ─── ESTADO GLOBAL ───────────────────────────────────────────────
let historial      = [];      // historial de cálculos realizados
let soundEnabled   = false;   // sonido desactivado por defecto
let simAnimation   = null;    // referencia al requestAnimationFrame de la simulación
let simRunning     = false;   // estado de la simulación
let audioCtx       = null;    // Web Audio API context

// ═══════════════════════════════════════════════════════════════
// ─── INICIALIZACIÓN ───────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  // 1) Pantalla de carga (2 segundos)
  setTimeout(() => {
    const ls = document.getElementById('loading-screen');
    ls.classList.add('fade-out');
    setTimeout(() => { ls.style.display = 'none'; }, 600);
  }, 2000);

  // 2) Partículas de fondo
  initParticles();

  // 3) Reloj digital (actualiza cada segundo)
  updateClocks();
  setInterval(updateClocks, 1000);

  // 4) Fecha automática en sección estudiante
  setStudentDate();

  // 5) Inicializar lienzo de simulación con mensaje de espera
  initSimCanvas();

  // 6) Botones de sonido
  document.getElementById('sound-toggle').addEventListener('click',  toggleSound);
  document.getElementById('sound-toggle-2').addEventListener('click', toggleSound);

  // 7) Render inicial del historial
  renderHistorial();
});

// ═══════════════════════════════════════════════════════════════
// ─── PANTALLAS Y PANELES ──────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * showScreen(id) — muestra una sección (pantalla) ocultando las demás
 */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

/**
 * showPanel(btn, id) — activa un panel dentro de la pantalla principal
 */
function showPanel(btn, id) {
  document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ═══════════════════════════════════════════════════════════════
// ─── RELOJ DIGITAL ────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function updateClocks() {
  const now  = new Date();
  const hh   = String(now.getHours()).padStart(2, '0');
  const mm   = String(now.getMinutes()).padStart(2, '0');
  const ss   = String(now.getSeconds()).padStart(2, '0');
  const str  = `${hh}:${mm}:${ss}`;
  ['clock-display', 'clock-manual', 'clock-main'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = str;
  });
}

// ═══════════════════════════════════════════════════════════════
// ─── VALIDACIÓN DE INPUTS ────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * getNum(id) — obtiene valor numérico de un campo, retorna null si inválido
 */
function getNum(id) {
  const el  = document.getElementById(id);
  const val = parseFloat(el.value);
  el.classList.remove('error');
  if (el.value.trim() === '' || isNaN(val)) {
    el.classList.add('error');
    return null;
  }
  return val;
}

/**
 * validatePositive(val, label) — valida que un valor sea positivo
 */
function validatePositive(val, label) {
  if (val < 0) return `${label} no puede ser negativo.`;
  return null;
}

/**
 * validateGtZero(val, label) — valida que un valor sea estrictamente mayor a 0
 */
function validateGtZero(val, label) {
  if (val <= 0) return `${label} debe ser mayor que cero.`;
  return null;
}

// ═══════════════════════════════════════════════════════════════
// ─── RENDERIZADO DE RESULTADOS ───────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * renderEmpty(containerId) — muestra estado vacío en un contenedor de resultado
 */
function renderEmpty(containerId) {
  document.getElementById(containerId).innerHTML = `
    <div class="result-empty">
      <span>🔬</span>
      Ingresa los valores y presiona Calcular
    </div>`;
}

/**
 * renderError(containerId, msg) — muestra mensaje de error elegante
 */
function renderError(containerId, msg) {
  document.getElementById(containerId).innerHTML = `
    <div class="result-error">⚠️ ${msg}</div>`;
  showToast(msg, 'error');
}

/**
 * renderResult(containerId, html) — inyecta HTML de resultado con animación
 */
function renderResult(containerId, html) {
  document.getElementById(containerId).innerHTML = `
    <div class="result-block">
      <h3>📐 Procedimiento Paso a Paso</h3>
      ${html}
    </div>`;
  if (soundEnabled) playBeep(880, 0.15, 0.12);
}

/**
 * buildStep(label, formula, sub) — construye HTML de un paso matemático
 */
function buildStep(label, formula, sub) {
  return `
    <div class="step">
      <div class="step-label">${label}</div>
      <div class="step-formula">${formula}</div>
      ${sub ? `<div class="step-sub">${sub}</div>` : ''}
    </div>`;
}

/**
 * buildFinal(label, value) — construye HTML del resultado final
 */
function buildFinal(label, value) {
  return `
    <div class="result-final">
      <div class="rf-label">${label}</div>
      <div class="rf-value">${value}</div>
    </div>`;
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO A: TIEMPO DE CAÍDA ────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * calcTiempo() — calcula t = √(2h/g)
 * Entrada: altura h [m], gravedad g [m/s²]
 */
function calcTiempo() {
  const h = getNum('t-h');
  const g = getNum('t-g');
  if (h === null || g === null) return renderError('result-tiempo', 'Completa todos los campos con valores numéricos.');

  const errH = validatePositive(h, 'Altura');
  const errG = validateGtZero(g, 'Gravedad');
  if (errH) return renderError('result-tiempo', errH);
  if (errG) return renderError('result-tiempo', errG);

  const t   = Math.sqrt((2 * h) / g);
  const res = t.toFixed(4);

  const html = `
    ${buildStep('FÓRMULA', 't = √( 2h / g )')}
    ${buildStep('SUSTITUYENDO', `t = √( 2 × ${h} / ${g} )`, `t = √( ${(2*h).toFixed(4)} / ${g} ) = √( ${(2*h/g).toFixed(6)} )`)}
    ${buildStep('RESULTADO', `t = ${res} s`)}
    ${buildFinal('TIEMPO DE CAÍDA', `t = ${res} s`)}`;

  renderResult('result-tiempo', html);
  addHistorial('⏱ Tiempo de Caída', `h=${h}m, g=${g}m/s²`, `t = ${res} s`);
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO B: VELOCIDAD FINAL ────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * calcVF() — calcula vf = vi + g·t
 * Entrada: velocidad inicial vi [m/s], tiempo t [s], gravedad g [m/s²]
 */
function calcVF() {
  const vi = getNum('vf-vi');
  const t  = getNum('vf-t');
  const g  = getNum('vf-g');
  if (vi === null || t === null || g === null) return renderError('result-vf', 'Completa todos los campos con valores numéricos.');

  const errT = validateGtZero(t, 'Tiempo');
  const errG = validateGtZero(g, 'Gravedad');
  if (errT) return renderError('result-vf', errT);
  if (errG) return renderError('result-vf', errG);

  const vf  = vi + g * t;
  const res = vf.toFixed(4);

  const html = `
    ${buildStep('FÓRMULA', 'vf = vi + g · t')}
    ${buildStep('SUSTITUYENDO', `vf = ${vi} + ${g} × ${t}`, `vf = ${vi} + ${(g*t).toFixed(4)}`)}
    ${buildStep('RESULTADO', `vf = ${res} m/s`)}
    ${buildFinal('VELOCIDAD FINAL', `vf = ${res} m/s`)}`;

  renderResult('result-vf', html);
  addHistorial('⚡ Velocidad Final', `vi=${vi}m/s, t=${t}s, g=${g}m/s²`, `vf = ${res} m/s`);
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO C: ALTURA RECORRIDA ───────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * calcAltura() — calcula h = vi·t + ½·g·t²
 * Entrada: velocidad inicial vi [m/s], tiempo t [s], gravedad g [m/s²]
 */
function calcAltura() {
  const vi = getNum('h-vi');
  const t  = getNum('h-t');
  const g  = getNum('h-g');
  if (vi === null || t === null || g === null) return renderError('result-altura', 'Completa todos los campos con valores numéricos.');

  const errT = validateGtZero(t, 'Tiempo');
  const errG = validateGtZero(g, 'Gravedad');
  if (errT) return renderError('result-altura', errT);
  if (errG) return renderError('result-altura', errG);

  const term1 = vi * t;
  const term2 = 0.5 * g * t * t;
  const h     = term1 + term2;
  const res   = h.toFixed(4);

  const html = `
    ${buildStep('FÓRMULA', 'h = vi · t + ½ · g · t²')}
    ${buildStep('DESGLOSANDO', `h = (${vi})(${t}) + ½(${g})(${t}²)`, `h = ${term1.toFixed(4)} + ½(${g})(${(t*t).toFixed(4)})`)}
    ${buildStep('SUSTITUYENDO', `h = ${term1.toFixed(4)} + ${term2.toFixed(4)}`)}
    ${buildStep('RESULTADO', `h = ${res} m`)}
    ${buildFinal('ALTURA RECORRIDA', `h = ${res} m`)}`;

  renderResult('result-altura', html);
  addHistorial('📏 Altura Recorrida', `vi=${vi}m/s, t=${t}s, g=${g}m/s²`, `h = ${res} m`);
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO D: VF CON ALTURA ──────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * calcVFH() — calcula vf² = vi² + 2·g·h → vf = √(vi²+2gh)
 * Entrada: velocidad inicial vi [m/s], altura h [m], gravedad g [m/s²]
 */
function calcVFH() {
  const vi = getNum('vfh-vi');
  const h  = getNum('vfh-h');
  const g  = getNum('vfh-g');
  if (vi === null || h === null || g === null) return renderError('result-vfh', 'Completa todos los campos con valores numéricos.');

  const errH = validatePositive(h, 'Altura');
  const errG = validateGtZero(g, 'Gravedad');
  if (errH) return renderError('result-vfh', errH);
  if (errG) return renderError('result-vfh', errG);

  const vi2  = vi * vi;
  const sum  = vi2 + 2 * g * h;
  if (sum < 0) return renderError('result-vfh', 'Resultado físicamente imposible: la suma vi²+2gh es negativa.');

  const vf  = Math.sqrt(sum);
  const res = vf.toFixed(4);

  const html = `
    ${buildStep('FÓRMULA', 'vf² = vi² + 2 · g · h')}
    ${buildStep('DESPEJANDO', 'vf = √( vi² + 2·g·h )')}
    ${buildStep('SUSTITUYENDO', `vf = √( ${vi}² + 2(${g})(${h}) )`, `vf = √( ${vi2.toFixed(4)} + ${(2*g*h).toFixed(4)} ) = √( ${sum.toFixed(4)} )`)}
    ${buildStep('RESULTADO', `vf = ${res} m/s`)}
    ${buildFinal('VELOCIDAD FINAL (por altura)', `vf = ${res} m/s`)}`;

  renderResult('result-vfh', html);
  addHistorial('🔢 Vel. con Altura', `vi=${vi}m/s, h=${h}m, g=${g}m/s²`, `vf = ${res} m/s`);
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO E: LANZAMIENTO VERTICAL ──────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * calcLanzamiento() — calcula hmax, t_subida, t_total para lanzamiento vertical
 * Entrada: velocidad inicial vi [m/s], gravedad g [m/s²]
 * Fórmulas:
 *   hmax    = vi² / (2g)
 *   t_sube  = vi / g
 *   t_total = 2·vi / g
 */
function calcLanzamiento() {
  const vi = getNum('lv-vi');
  const g  = getNum('lv-g');
  if (vi === null || g === null) return renderError('result-lv', 'Completa todos los campos con valores numéricos.');

  const errV = validatePositive(vi, 'Velocidad inicial');
  const errG = validateGtZero(g, 'Gravedad');
  if (errV) return renderError('result-lv', errV);
  if (errG) return renderError('result-lv', errG);
  if (vi === 0) return renderError('result-lv', 'La velocidad inicial debe ser mayor que 0 para un lanzamiento vertical.');

  const hmax   = (vi * vi) / (2 * g);
  const tsube  = vi / g;
  const ttotal = (2 * vi) / g;

  const html = `
    ${buildStep('① ALTURA MÁXIMA', 'hmax = vi² / (2g)', `hmax = ${vi}² / (2×${g}) = ${(vi*vi).toFixed(4)} / ${(2*g).toFixed(4)}`)}
    <div class="multi-result">
      <div class="multi-card"><span class="mc-label">📐 Altura Máxima</span><span class="mc-val">${hmax.toFixed(4)} m</span></div>
    </div>
    ${buildStep('② TIEMPO DE SUBIDA', 'tsube = vi / g', `tsube = ${vi} / ${g}`)}
    <div class="multi-result">
      <div class="multi-card"><span class="mc-label">⬆ Tiempo de Subida</span><span class="mc-val">${tsube.toFixed(4)} s</span></div>
    </div>
    ${buildStep('③ TIEMPO TOTAL', 'ttotal = 2·vi / g', `ttotal = 2×${vi} / ${g} = ${(2*vi).toFixed(4)} / ${g}`)}
    <div class="multi-result">
      <div class="multi-card"><span class="mc-label">⬆⬇ Tiempo Total</span><span class="mc-val">${ttotal.toFixed(4)} s</span></div>
    </div>
    <div class="multi-result">
      ${buildFinal('RESUMEN', `hmax=${hmax.toFixed(2)}m | tsube=${tsube.toFixed(2)}s | ttotal=${ttotal.toFixed(2)}s`)}
    </div>`;

  renderResult('result-lv', html);
  addHistorial('🚀 Lanzamiento Vertical', `vi=${vi}m/s, g=${g}m/s²`, `hmax=${hmax.toFixed(2)}m, ttotal=${ttotal.toFixed(2)}s`);
}

// ═══════════════════════════════════════════════════════════════
// ─── MÓDULO F: SIMULACIÓN VISUAL ─────────────────────────────
// ═══════════════════════════════════════════════════════════════

const SIM = {
  canvas: null,
  ctx:    null,
  h:      50,      // altura de caída en metros
  vi:     0,       // velocidad inicial
  g:      9.8,     // gravedad
  t:      0,       // tiempo transcurrido
  dt:     0.016,   // delta tiempo por frame (~60fps)
  yPx:    0,       // posición y en pixeles
  done:   false    // bandera de finalización
};

/** Inicializa el canvas de simulación */
function initSimCanvas() {
  SIM.canvas = document.getElementById('sim-canvas');
  SIM.ctx    = SIM.canvas.getContext('2d');
  drawSimScene(SIM.canvas.height - 30, SIM.canvas.height);
}

/**
 * startSim() — inicia la simulación de caída libre
 */
function startSim() {
  const h  = parseFloat(document.getElementById('sim-h').value);
  const vi = parseFloat(document.getElementById('sim-vi').value) || 0;
  if (!h || isNaN(h) || h <= 0) { showToast('Ingresa una altura válida mayor a 0', 'error'); return; }

  resetSim();

  SIM.h    = h;
  SIM.vi   = vi;
  SIM.t    = 0;
  SIM.done = false;
  document.getElementById('sl-h').textContent = h;

  simRunning = true;
  simAnimation = requestAnimationFrame(simLoop);
  if (soundEnabled) playBeep(440, 0.08, 0.1);
}

/**
 * simLoop() — bucle de animación de la simulación
 */
function simLoop() {
  if (!simRunning) return;

  SIM.t += SIM.dt;

  // Posición actual: y = vi·t + ½·g·t²  (desde el inicio de la caída)
  const yMetros    = SIM.vi * SIM.t + 0.5 * SIM.g * SIM.t * SIM.t;
  const velActual  = SIM.vi + SIM.g * SIM.t;
  const canvasH    = SIM.canvas.height;
  const margen     = 30; // px de margen top/bottom

  // Escalar posición de metros a píxeles
  const yPx = margen + (yMetros / SIM.h) * (canvasH - 2 * margen);

  // Actualizar data panels
  document.getElementById('sd-t').textContent = SIM.t.toFixed(2) + ' s';
  document.getElementById('sd-h').textContent = Math.min(yMetros, SIM.h).toFixed(2) + ' m';
  document.getElementById('sd-v').textContent = velActual.toFixed(2) + ' m/s';

  drawSimScene(yPx, canvasH);

  // Condición de llegada al suelo
  if (yMetros >= SIM.h) {
    SIM.done = true;
    simRunning = false;
    showToast(`✅ Impacto en t=${SIM.t.toFixed(2)}s, vf=${velActual.toFixed(2)}m/s`, 'success');
    if (soundEnabled) playBeep(220, 0.2, 0.25);
    return;
  }

  simAnimation = requestAnimationFrame(simLoop);
}

/**
 * drawSimScene(ballY, canvasH) — dibuja la escena en el canvas (paleta verde neón)
 */
function drawSimScene(ballY, canvasH) {
  const ctx = SIM.ctx;
  const W   = SIM.canvas.width;
  ctx.clearRect(0, 0, W, canvasH);

  // Fondo degradado verde oscuro
  const grad = ctx.createLinearGradient(0, 0, 0, canvasH);
  grad.addColorStop(0,   '#010d07');
  grad.addColorStop(1,   '#03150c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, canvasH);

  // Grid de fondo (estilo papel milimetrado futurista)
  ctx.strokeStyle = 'rgba(0, 255, 100, 0.05)';
  ctx.lineWidth = 0.5;
  const step = 30;
  for (let x = 0; x < W; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvasH); ctx.stroke();
  }
  for (let y = 0; y < canvasH; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // Progreso de caída (barra lateral derecha)
  const progreso = Math.min((ballY - 30) / (canvasH - 60), 1);
  ctx.fillStyle = 'rgba(0,255,100,0.06)';
  ctx.fillRect(W - 12, 30, 6, canvasH - 60);
  ctx.fillStyle = 'rgba(0,255,100,0.5)';
  ctx.fillRect(W - 12, 30, 6, (canvasH - 60) * progreso);
  ctx.shadowColor = '#00ff64'; ctx.shadowBlur = 6;
  ctx.fillRect(W - 12, 30 + (canvasH - 60) * progreso - 2, 6, 3);
  ctx.shadowBlur = 0;

  // Línea de trayectoria punteada
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(0, 255, 100, 0.18)';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(W / 2, 30);
  ctx.lineTo(W / 2, canvasH - 30);
  ctx.stroke();
  ctx.setLineDash([]);

  // Regla lateral izquierda con labels de metros
  ctx.strokeStyle = 'rgba(0, 255, 100, 0.2)';
  ctx.lineWidth   = 1;
  for (let i = 0; i <= 10; i++) {
    const y    = 30 + (i / 10) * (canvasH - 60);
    const largo = i % 5 === 0 ? 16 : 10;
    ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(8 + largo, y); ctx.stroke();
    if (i % 5 === 0 && SIM.h > 0) {
      const metro = ((i / 10) * SIM.h).toFixed(0);
      ctx.fillStyle = 'rgba(0,255,100,0.4)';
      ctx.font = '8px "Share Tech Mono", monospace';
      ctx.fillText(`${metro}m`, 27, y + 3);
    }
  }

  // Suelo con glow verde
  const sueloGrad = ctx.createLinearGradient(20, 0, W - 20, 0);
  sueloGrad.addColorStop(0,   'transparent');
  sueloGrad.addColorStop(0.3, 'rgba(0,255,100,0.6)');
  sueloGrad.addColorStop(0.7, 'rgba(0,255,100,0.6)');
  sueloGrad.addColorStop(1,   'transparent');
  ctx.fillStyle = sueloGrad;
  ctx.shadowColor = '#00ff64'; ctx.shadowBlur = 12;
  ctx.fillRect(20, canvasH - 30, W - 40, 2);
  ctx.shadowBlur = 0;
  // Textura suelo
  ctx.strokeStyle = 'rgba(0,255,100,0.12)';
  ctx.lineWidth = 1;
  for (let x = 20; x < W - 20; x += 10) {
    ctx.beginPath(); ctx.moveTo(x, canvasH - 28); ctx.lineTo(x - 6, canvasH - 22); ctx.stroke();
  }

  // Estela larga con gradiente
  for (let i = 1; i <= 10; i++) {
    const trailY  = ballY - i * 8;
    const alpha   = (1 - i / 11) * 0.3;
    const radius  = Math.max(12 - i * 0.9, 2);
    if (trailY > 30 && radius > 0) {
      ctx.beginPath();
      ctx.arc(W / 2, trailY, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0, 255, 100, ${alpha})`;
      ctx.fill();
    }
  }

  // Línea de velocidad (trazo desde arriba hasta la pelota)
  if (SIM.t > 0) {
    const trailGrad = ctx.createLinearGradient(W/2, 30, W/2, ballY);
    trailGrad.addColorStop(0,   'transparent');
    trailGrad.addColorStop(0.7, 'rgba(0,255,100,0.08)');
    trailGrad.addColorStop(1,   'rgba(0,255,100,0.25)');
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth   = 3;
    ctx.beginPath(); ctx.moveTo(W/2, 30); ctx.lineTo(W/2, ballY - 13); ctx.stroke();
  }

  // Pelota principal (verde neón)
  const ballR    = 14;
  const ballGrad = ctx.createRadialGradient(W/2 - 4, ballY - 4, 1, W/2, ballY, ballR);
  ballGrad.addColorStop(0,   '#ffffff');
  ballGrad.addColorStop(0.25,'#b6ff00');
  ballGrad.addColorStop(0.6, '#00ff64');
  ballGrad.addColorStop(1,   '#003318');
  ctx.shadowColor = '#00ff64'; ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.arc(W / 2, ballY, ballR, 0, Math.PI * 2);
  ctx.fillStyle = ballGrad;
  ctx.fill();
  // Anillo exterior neón
  ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(0,255,100,0.6)';
  ctx.lineWidth   = 1.5;
  ctx.stroke();
  ctx.shadowBlur  = 0;

  // Etiqueta de tiempo sobre la pelota
  ctx.fillStyle   = 'rgba(0,255,100,0.85)';
  ctx.font        = '10px "Share Tech Mono", monospace';
  ctx.textAlign   = 'center';
  ctx.fillText(`${SIM.t.toFixed(1)}s`, W / 2, ballY - ballR - 6);

  // Velocidad instantánea (debajo de la pelota si hay espacio)
  if (ballY + ballR + 20 < canvasH - 30 && SIM.t > 0) {
    const vel = (SIM.vi + SIM.g * SIM.t).toFixed(1);
    ctx.fillStyle = 'rgba(57,255,160,0.6)';
    ctx.font      = '9px "Share Tech Mono", monospace';
    ctx.fillText(`${vel}m/s`, W / 2, ballY + ballR + 14);
  }
}

/**
 * resetSim() — detiene y reinicia la simulación
 */
function resetSim() {
  simRunning = false;
  if (simAnimation) cancelAnimationFrame(simAnimation);
  SIM.t = 0;
  document.getElementById('sd-t').textContent = '0.00 s';
  document.getElementById('sd-h').textContent = '0.00 m';
  document.getElementById('sd-v').textContent = '0.00 m/s';
  document.getElementById('sl-h').textContent = '—';
  const canvasH = SIM.canvas ? SIM.canvas.height : 480;
  if (SIM.ctx) drawSimScene(30, canvasH);
}

// ═══════════════════════════════════════════════════════════════
// ─── HISTORIAL ───────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * addHistorial(tipo, datos, resultado) — agrega un cálculo al historial
 */
function addHistorial(tipo, datos, resultado) {
  const now  = new Date();
  const hora = now.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  historial.unshift({ tipo, datos, resultado, hora });
  // Limitar a 50 entradas
  if (historial.length > 50) historial.pop();
  renderHistorial();
}

/**
 * renderHistorial() — actualiza la vista del historial
 */
function renderHistorial() {
  const container = document.getElementById('historial-list');
  if (!container) return;
  if (historial.length === 0) {
    container.innerHTML = '<div class="hist-empty">No hay cálculos en el historial aún.</div>';
    return;
  }
  container.innerHTML = historial.map(item => `
    <div class="hist-item">
      <div class="hist-top">
        <span class="hist-type">${item.tipo}</span>
        <span class="hist-time">🕐 ${item.hora}</span>
      </div>
      <div class="hist-data">📥 Entrada: ${item.datos}</div>
      <div class="hist-res">📤 Resultado: ${item.resultado}</div>
    </div>`).join('');
}

/**
 * clearHistory() — limpia el historial de cálculos
 */
function clearHistory() {
  historial = [];
  renderHistorial();
  showToast('Historial limpiado.', 'success');
}

// ═══════════════════════════════════════════════════════════════
// ─── LIMPIAR PANELS ──────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

const PANEL_CONFIG = {
  tiempo:  { inputs: ['t-h', 't-g'], result: 'result-tiempo' },
  vf:      { inputs: ['vf-vi', 'vf-t', 'vf-g'], result: 'result-vf' },
  altura:  { inputs: ['h-vi', 'h-t', 'h-g'], result: 'result-altura' },
  vfh:     { inputs: ['vfh-vi', 'vfh-h', 'vfh-g'], result: 'result-vfh' },
  lv:      { inputs: ['lv-vi', 'lv-g'], result: 'result-lv' }
};

/**
 * clearPanel(key) — limpia inputs y resultado de un panel
 */
function clearPanel(key) {
  const cfg = PANEL_CONFIG[key];
  if (!cfg) return;
  cfg.inputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.value = id.endsWith('-g') ? '9.8' : ''; el.classList.remove('error'); }
  });
  renderEmpty(cfg.result);
  showToast('Campos limpiados.', 'success');
}

// Inicializar todos los resultados como vacíos
window.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    Object.values(PANEL_CONFIG).forEach(cfg => renderEmpty(cfg.result));
  }, 100);
});

// ═══════════════════════════════════════════════════════════════
// ─── SECCIÓN ESTUDIANTE ───────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * setStudentDate() — establece la fecha actual en el campo de fecha
 */
function setStudentDate() {
  const fecha = new Date().toLocaleDateString('es-GT', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const el = document.getElementById('st-fecha');
  if (el) el.value = fecha;
  const pv = document.getElementById('pv-fecha');
  if (pv) pv.textContent = fecha;
}

/**
 * saveStudent() — guarda y actualiza la vista previa de la credencial
 */
function saveStudent() {
  const fields = ['nombre', 'carrera', 'curso', 'uni', 'seccion', 'carnet', 'fecha', 'proyecto'];
  fields.forEach(f => {
    const input   = document.getElementById(`st-${f}`);
    const preview = document.getElementById(`pv-${f}`);
    if (input && preview) preview.textContent = input.value || '—';
  });
  // Actualizar inicial del avatar
  const nombre  = document.getElementById('st-nombre').value;
  const inicial = nombre ? nombre.charAt(0).toUpperCase() : 'A';
  document.querySelectorAll('.avatar-icon, .preview-avatar').forEach(el => {
    el.textContent = inicial;
  });
  showToast('✅ Datos del estudiante guardados.', 'success');
}

// ═══════════════════════════════════════════════════════════════
// ─── EXPORTAR PDF ────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * exportPDF() — genera un documento de texto imprimible con el historial
 */
function exportPDF() {
  if (historial.length === 0) {
    showToast('No hay resultados en el historial para exportar.', 'error');
    return;
  }

  const nombre     = document.getElementById('st-nombre')?.value   || 'Estudiante';
  const carrera    = document.getElementById('st-carrera')?.value  || 'Ingeniería en Sistemas';
  const curso      = document.getElementById('st-curso')?.value    || 'Física 1';
  const uni        = document.getElementById('st-uni')?.value      || '—';
  const seccion    = document.getElementById('st-seccion')?.value  || 'Sección A';
  const carnet     = document.getElementById('st-carnet')?.value   || '5990-25-9309';
  const fecha      = document.getElementById('st-fecha')?.value    || new Date().toLocaleDateString();
  const proyecto   = document.getElementById('st-proyecto')?.value || 'Programa de Caída Libre';

  // Construir HTML para la ventana de impresión
  const rows = historial.map((item, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${item.tipo}</td>
      <td>${item.datos}</td>
      <td><strong>${item.resultado}</strong></td>
      <td>${item.hora}</td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Historial de Caída Libre — ${nombre}</title>
  <style>
    body { font-family: 'Segoe UI', sans-serif; color: #111; padding: 2rem; }
    h1   { font-size: 1.4rem; color: #005f99; border-bottom: 2px solid #005f99; padding-bottom: 0.5rem; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 2rem; margin: 1rem 0 1.5rem; font-size: 0.9rem; }
    .info-grid span:first-child { color: #666; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th    { background: #005f99; color: white; padding: 0.5rem 0.7rem; text-align: left; }
    td    { padding: 0.45rem 0.7rem; border-bottom: 1px solid #ddd; }
    tr:nth-child(even) td { background: #f4f8fb; }
    .footer { margin-top: 2rem; font-size: 0.75rem; color: #888; text-align: center; }
  </style>
</head>
<body>
  <h1>⬇ Sistema de Cálculos de Caída Libre — Historial</h1>
  <div class="info-grid">
    <span>Estudiante:</span><span>${nombre}</span>
    <span>Carrera:</span><span>${carrera}</span>
    <span>Curso:</span><span>${curso}</span>
    <span>Universidad:</span><span>${uni}</span>
    <span>Sección:</span><span>${seccion}</span>
    <span>Carnet:</span><span>${carnet}</span>
    <span>Proyecto:</span><span>${proyecto}</span>
    <span>Fecha:</span><span>${fecha}</span>
    <span>Total cálculos:</span><span>${historial.length}</span>
  </div>
  <table>
    <thead><tr><th>#</th><th>Tipo</th><th>Datos de entrada</th><th>Resultado</th><th>Hora</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">Generado por Sistema Inteligente de Cálculos de Caída Libre · Física 1 · 2026 · ${fecha}</div>
  <script>window.print();<\/script>
</body>
</html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    showToast('Habilita ventanas emergentes para exportar.', 'error');
  }
}

// ═══════════════════════════════════════════════════════════════
// ─── PARTÍCULAS DE FONDO ─────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * initParticles() — sistema de partículas animadas verde neón con conexiones
 */
function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx  = canvas.getContext('2d');
  let W, H, particles;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticles() {
    particles = [];
    const count = Math.floor((W * H) / 10000); // más densas
    for (let i = 0; i < count; i++) {
      particles.push({
        x:     Math.random() * W,
        y:     Math.random() * H,
        vy:    0.15 + Math.random() * 0.55,
        vx:    (Math.random() - 0.5) * 0.25,
        size:  0.6 + Math.random() * 1.8,
        alpha: 0.08 + Math.random() * 0.38,
        // color variado entre verde neón y lima
        hue:   100 + Math.random() * 40
      });
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Dibujar conexiones entre partículas cercanas (efecto red)
    const connectDist = 90;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx   = particles[i].x - particles[j].x;
        const dy   = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < connectDist) {
          const a = (1 - dist / connectDist) * 0.08;
          ctx.strokeStyle = `rgba(0,255,100,${a})`;
          ctx.lineWidth   = 0.5;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }

    // Dibujar partículas
    particles.forEach(p => {
      // Estela vertical
      ctx.strokeStyle = `hsla(${p.hue},100%,55%,${p.alpha * 0.35})`;
      ctx.lineWidth   = 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - p.vy * 6);
      ctx.stroke();

      // Punto
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue},100%,65%,${p.alpha})`;
      ctx.fill();

      p.y += p.vy;
      p.x += p.vx;
      if (p.y > H + 5) { p.y = -5; p.x = Math.random() * W; }
      if (p.x < 0)     p.x = W;
      if (p.x > W)     p.x = 0;
    });

    requestAnimationFrame(draw);
  }

  resize();
  createParticles();
  draw();
  window.addEventListener('resize', () => { resize(); createParticles(); });
}

// ═══════════════════════════════════════════════════════════════
// ─── SONIDO (Web Audio API) ───────────────────────────────────
// ═══════════════════════════════════════════════════════════════

/**
 * toggleSound() — activa/desactiva el sonido
 */
function toggleSound() {
  soundEnabled = !soundEnabled;
  const icons  = [document.getElementById('sound-toggle'), document.getElementById('sound-toggle-2')];
  icons.forEach(btn => { if (btn) btn.textContent = soundEnabled ? '🔊' : '🔇'; });
  if (soundEnabled) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    playBeep(660, 0.1, 0.1);
    showToast('Sonido activado 🔊', 'success');
  } else {
    showToast('Sonido desactivado 🔇');
  }
}

/**
 * playBeep(freq, volume, duration) — reproduce un beep sencillo
 * freq      — frecuencia en Hz
 * volume    — volumen 0-1
 * duration  — duración en segundos
 */
function playBeep(freq = 440, volume = 0.1, duration = 0.15) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type            = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) { /* silencioso si el navegador no soporta Web Audio */ }
}

// ═══════════════════════════════════════════════════════════════
// ─── TOAST NOTIFICATIONS ─────────────────────────────────────
// ═══════════════════════════════════════════════════════════════

let toastTimer = null;

/**
 * showToast(msg, type) — muestra una notificación emergente
 * type: 'success' | 'error' | '' (neutral)
 */
function showToast(msg, type = '') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.className   = `toast ${type}`;
  // Forzar reflow para reiniciar animación
  void toast.offsetWidth;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.classList.remove('show'); }, 3200);
}

// ═══════════════════════════════════════════════════════════════
// ─── PREVENIR LETRAS EN INPUTS NUMÉRICOS ─────────────────────
// ═══════════════════════════════════════════════════════════════
document.addEventListener('keydown', e => {
  const el = e.target;
  if (el.type !== 'number') return;
  // Permitir: dígitos, backspace, delete, flechas, tab, punto/coma, signo menos
  const allowed = ['Backspace','Delete','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Tab','.',',','-'];
  if (!allowed.includes(e.key) && isNaN(Number(e.key))) e.preventDefault();
});

/* ═══════════════════════════════════════════════════════════════
   FIN DEL ARCHIVO script.js
   ═══════════════════════════════════════════════════════════════ */

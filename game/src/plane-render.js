// plane-render.js — the little seaplane herself, drawn with canvas paths:
// cream fuselage, coral wings, twin floats, spinning prop blur, glass canopy,
// blinking nav lights. Also the cockpit nose used by the C camera.

function roundedPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], [px, py] = pts[i - 1];
    ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
  }
  ctx.closePath();
}

/**
 * Draw the plane centred at (cx, cy), `size` = wingspan in px.
 * roll rotates the whole airframe; time drives prop blur and nav-light blink.
 */
export function drawSeaplane(ctx, cx, cy, size, roll, propAngle, time, throttle) {
  const u = size / 340; // design units: 340px wingspan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  ctx.scale(u, u);
  ctx.lineJoin = 'round';

  // --- tail feathers (behind everything) ---
  ctx.fillStyle = '#e4572e';
  roundedPath(ctx, [[-86, 34], [-118, 58], [-112, 74], [-70, 58], [-52, 44]]); ctx.fill(); // left tailplane
  roundedPath(ctx, [[86, 34], [118, 58], [112, 74], [70, 58], [52, 44]]); ctx.fill();   // right tailplane
  const finGrad = ctx.createLinearGradient(0, -6, 0, 66);
  finGrad.addColorStop(0, '#f2762e'); finGrad.addColorStop(1, '#c94a24');
  ctx.fillStyle = finGrad;
  roundedPath(ctx, [[-13, 62], [-11, 2], [0, -16], [13, 0], [15, 62]]); ctx.fill();     // vertical fin
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(0, 26, 8, 0, Math.PI * 2); ctx.fill();                      // fin roundel
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(0, 26, 4.5, 0, Math.PI * 2); ctx.fill();

  // --- main wing (high wing, seen from behind-above) ---
  const wingGrad = ctx.createLinearGradient(0, -34, 0, 26);
  wingGrad.addColorStop(0, '#ff8a4c'); wingGrad.addColorStop(0.55, '#f2622e'); wingGrad.addColorStop(1, '#c94a24');
  ctx.fillStyle = wingGrad;
  roundedPath(ctx, [[-170, -2], [-166, -22], [-60, -34], [60, -34], [166, -22], [170, -2], [120, 16], [-120, 16]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,10,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Cream wing stripes + aileron lines.
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(-150, -20, 26, 30); ctx.fillRect(124, -20, 26, 30);
  ctx.strokeStyle = 'rgba(120,40,10,0.4)'; ctx.lineWidth = 1.6;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 66, -30); ctx.lineTo(sx * 66, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * 104, -27); ctx.lineTo(sx * 104, 13); ctx.stroke();
  }
  // Wing struts down to the floats.
  ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 4;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 58, 8); ctx.lineTo(sx * 44, 74); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * 30, 12); ctx.lineTo(sx * 44, 74); ctx.stroke();
  }

  // --- fuselage ---
  const bodyGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, '#e8d9b8'); bodyGrad.addColorStop(0.35, '#fff6de');
  bodyGrad.addColorStop(0.65, '#fdf0d2'); bodyGrad.addColorStop(1, '#d9c49c');
  ctx.fillStyle = bodyGrad;
  roundedPath(ctx, [[-30, 66], [-36, 6], [-30, -44], [-16, -78], [0, -88], [16, -78], [30, -44], [36, 6], [30, 66], [12, 78], [-12, 78]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,100,50,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Coral cheatline along the hull.
  ctx.fillStyle = '#e4572e';
  roundedPath(ctx, [[-35, 26], [35, 26], [33, 40], [-33, 40]]); ctx.fill();
  // Registration on the rear fuselage.
  ctx.fillStyle = '#7a4a22';
  ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('LN-07', 0, 60);

  // --- canopy glass with sunset reflection ---
  const glass = ctx.createLinearGradient(-20, -66, 20, -18);
  glass.addColorStop(0, '#ffe9b0'); glass.addColorStop(0.35, '#7fb6c9');
  glass.addColorStop(0.7, '#2e5f74'); glass.addColorStop(1, '#1d4256');
  ctx.fillStyle = glass;
  roundedPath(ctx, [[-21, -16], [-23, -46], [-12, -66], [0, -70], [12, -66], [23, -46], [21, -16], [10, -8], [-10, -8]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,60,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-13, -60); ctx.quadraticCurveTo(-17, -38, -12, -20); ctx.stroke();
  // Pilot silhouette.
  ctx.fillStyle = 'rgba(24,32,40,0.85)';
  ctx.beginPath(); ctx.arc(0, -40, 8.5, 0, Math.PI * 2); ctx.fill();
  roundedPath(ctx, [[-10, -14], [-9, -30], [9, -30], [10, -14]]); ctx.fill();
  ctx.fillStyle = '#e4572e'; // headset band
  ctx.fillRect(-9, -46, 18, 3.4);

  // --- engine cowling + spinning prop (nose, top of frame) ---
  ctx.fillStyle = '#c94a24';
  roundedPath(ctx, [[-17, -76], [-15, -96], [0, -102], [15, -96], [17, -76], [8, -70], [-8, -70]]);
  ctx.fill();
  const blur = 0.14 + throttle * 0.2;
  ctx.save();
  ctx.translate(0, -98);
  ctx.fillStyle = `rgba(40,34,30,${blur})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 58, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(propAngle % Math.PI);
  ctx.fillStyle = 'rgba(52,40,32,0.85)';
  for (const s of [-1, 1]) {
    roundedPath(ctx, [[s * 6, -4.5], [s * 56, -2.5], [s * 58, 2], [s * 6, 4.5]]); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(s > 0 ? 48 : -58, -2.6, 10, 5.2);
    ctx.fillStyle = 'rgba(52,40,32,0.85)';
  }
  ctx.restore();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(0, -98, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#a87c1e'; ctx.lineWidth = 1.6; ctx.stroke();

  // --- twin floats ---
  for (const sx of [-1, 1]) {
    const fg = ctx.createLinearGradient(sx * 30, 0, sx * 60, 0);
    fg.addColorStop(0, '#fdf0d2'); fg.addColorStop(1, '#cbb489');
    ctx.fillStyle = fg;
    roundedPath(ctx, [[sx * 33, 96], [sx * 34, 44], [sx * 40, 30], [sx * 52, 30], [sx * 57, 46], [sx * 56, 96], [sx * 45, 104]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,100,50,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(sx > 0 ? 34 : -56, 58, 22, 7);
    // Float struts.
    ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(sx * 45, 44); ctx.lineTo(sx * 20, 30); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * 45, 84); ctx.lineTo(sx * 18, 62); ctx.stroke();
  }

  // --- nav lights: red left, green right, white tail strobe ---
  const blink = (time % 1.4) < 0.12;
  const lamp = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  };
  lamp(-168, -8, 'rgba(255,60,50,0.95)', 5);
  lamp(168, -8, 'rgba(60,255,130,0.95)', 5);
  if (blink) lamp(0, 72, 'rgba(255,255,255,1)', 6);

  ctx.restore();
}

/** Cockpit view dressing: nose, prop arc and glareshield along the bottom. */
export function drawCockpitNose(ctx, w, h, propAngle, throttle, roll) {
  ctx.save();
  ctx.translate(w / 2, h);
  ctx.rotate(roll * 0.55);
  // Prop arc.
  ctx.strokeStyle = `rgba(40,34,30,${0.1 + throttle * 0.16})`;
  ctx.lineWidth = 26;
  ctx.beginPath(); ctx.arc(0, -h * 0.34, w * 0.21, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.save();
  ctx.translate(0, -h * 0.34);
  ctx.rotate(propAngle % Math.PI);
  ctx.fillStyle = 'rgba(52,40,32,0.38)';
  ctx.fillRect(-w * 0.155, -3.5, w * 0.31, 7);
  ctx.restore();
  // Cowling hump.
  const g = ctx.createLinearGradient(0, -h * 0.36, 0, 0);
  g.addColorStop(0, '#f2622e'); g.addColorStop(1, '#a83c1a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w * 0.16, 0);
  ctx.quadraticCurveTo(-w * 0.13, -h * 0.3, 0, -h * 0.345);
  ctx.quadraticCurveTo(w * 0.13, -h * 0.3, w * 0.16, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,214,0.9)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.045, 0);
  ctx.quadraticCurveTo(-w * 0.035, -h * 0.28, 0, -h * 0.33);
  ctx.quadraticCurveTo(w * 0.035, -h * 0.28, w * 0.045, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

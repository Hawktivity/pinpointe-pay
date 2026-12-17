/* -----------------------------------------------------------------------------
 * The gift card, drawn on a <canvas> (17 Dec 2026, gift hand-over).
 *
 * One renderer for every place the card appears, so they all match: the live preview while
 * choosing (gift.html), the card after paying (gift.html?s=), the recipient's gift page
 * (g.html) and the picture people save or print. Three designs: christmas, birthday, plain.
 *
 * Nothing external: the shapes are drawn here and the type is the site's own Anton and
 * Montserrat (call GiftCard.ready() first so the fonts are in before drawing).
 *
 *   GiftCard.ready()                     -> Promise, resolves when the fonts are in (or 3 s)
 *   GiftCard.draw(canvas, data, opts)    draws; opts.width = CSS px (default: its own width),
 *                                        opts.scale = backing pixels per card unit instead
 *   GiftCard.toBlob(data, opts)          -> Promise<Blob> PNG (opts.scale default 2: 1200 px wide)
 *   GiftCard.toDataURL(data, opts)       -> PNG data URL
 *   GiftCard.describe(data)              -> the card as one sentence, for aria-label
 *   GiftCard.picture(data, filename)     -> { ready, blob(), save() }: renders the PNG now;
 *                                        save() shares it on a phone, else downloads it
 *
 *   data = { design, minutes, toName, fromName, venue, message, code, stamp }
 *   The words (17 Dec 2026): the design's headline, "An hour of daft games for you and your
 *   mates at <venue>." and "No skill needed. Honestly." (dropped first when space is tight).
 *   code null draws a dimmed placeholder (the preview); stamp ('PLAYED') draws across it.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var W = 600, H = 846;            // A-series proportions (1 : 1.41), so it prints at A5 or A6
  var DISPLAY = "'Anton', 'Arial Narrow', Impact, sans-serif";
  var BODY = "'Montserrat', -apple-system, 'Segoe UI', system-ui, sans-serif";
  var DESIGNS = ['christmas', 'birthday', 'plain'];

  var THEMES = {
    christmas: {
      text: '#fbf6e9', dim: 'rgba(251,246,233,.8)', accent: '#e3b65a',
      codeFill: '#fbf6e9', codeText: '#8e1622', codeEdge: '#e3b65a', stamp: '#e3b65a'
    },
    birthday: {
      text: '#fff8ee', dim: 'rgba(255,248,238,.85)', accent: '#ffd166',
      codeFill: '#3b1029', codeText: '#fff8ee', codeEdge: '#ffd166', stamp: '#fff8ee'
    },
    plain: {
      text: '#f0f0f2', dim: 'rgba(240,240,242,.78)', accent: '#d9a441',
      codeFill: '#14141a', codeText: '#f0f0f2', codeEdge: 'rgba(217,164,65,.55)', stamp: '#f0f0f2'
    }
  };

  // ---- small helpers -----------------------------------------------------------------------

  // A seeded random sequence: the confetti and snow fall the same way on every copy of a card.
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function font(ctx, weight, size, family, italic) {
    ctx.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + family;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Letter-spaced text by hand (ctx.letterSpacing is not in every browser yet).
  function spacedWidth(ctx, text, spacing) {
    var w = 0;
    for (var i = 0; i < text.length; i++) w += ctx.measureText(text[i]).width;
    return w + spacing * Math.max(0, text.length - 1);
  }
  function spacedText(ctx, text, cx, y, spacing) {
    var x = cx - spacedWidth(ctx, text, spacing) / 2;
    var align = ctx.textAlign;
    ctx.textAlign = 'left';
    for (var i = 0; i < text.length; i++) {
      ctx.fillText(text[i], x, y);
      x += ctx.measureText(text[i]).width + spacing;
    }
    ctx.textAlign = align;
  }

  // Wraps text to a width, keeping the writer's own line breaks and breaking a word too long
  // for a whole line (a 40-letter name with no spaces still has to fit).
  function wrap(ctx, text, maxW) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      var line = '';
      words.forEach(function (w) {
        while (ctx.measureText(w).width > maxW && w.length > 1) {
          if (line) { out.push(line); line = ''; }
          var n = w.length - 1;
          while (n > 1 && ctx.measureText(w.slice(0, n)).width > maxW) n--;
          out.push(w.slice(0, n));
          w = w.slice(n);
        }
        var test = line ? line + ' ' + w : w;
        if (!line || ctx.measureText(test).width <= maxW) line = test;
        else { out.push(line); line = w; }
      });
      out.push(line);
    });
    return out;
  }

  function ellipsize(ctx, line, maxW) {
    if (ctx.measureText(line + '…').width <= maxW) return line + '…';
    while (line.length && ctx.measureText(line + '…').width > maxW) line = line.slice(0, -1);
    return line.replace(/\s+$/, '') + '…';
  }

  // The largest size from max down to min at which the text wraps into maxW x maxH; at min,
  // whatever still does not fit is cut with an ellipsis. Never overflows.
  function fit(ctx, text, o) {
    var lh = o.lineHeight || 1.3;
    for (var size = o.max; size >= o.min; size--) {
      font(ctx, o.weight, size, o.family, o.italic);
      var lines = wrap(ctx, text, o.maxW);
      if (lines.length * size * lh <= o.maxH && lines.length <= (o.maxLines || 99)) return { size: size, lines: lines, lh: lh };
    }
    font(ctx, o.weight, o.min, o.family, o.italic);
    var all = wrap(ctx, text, o.maxW);
    var keep = Math.max(1, Math.min(o.maxLines || 99, Math.floor(o.maxH / (o.min * lh))));
    var cut = all.slice(0, keep);
    if (all.length > keep) cut[keep - 1] = ellipsize(ctx, cut[keep - 1], o.maxW);
    return { size: o.min, lines: cut, lh: lh, cut: all.length > keep };
  }

  function drawLines(ctx, block, cx, top, o) {
    font(ctx, o.weight, block.size, o.family, o.italic);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var step = block.size * block.lh;
    block.lines.forEach(function (line, i) { ctx.fillText(line, cx, top + step * i + step / 2); });
    return block.lines.length * step;
  }

  function clean(s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim().slice(0, max || 200);
  }
  // At most four line breaks are kept; any more run on as spaces, so a list of one-word lines
  // cannot push the words off the card.
  function cleanMessage(s) {
    var lines = clean(s, 200).replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').split('\n');
    return lines.length > 5 ? lines.slice(0, 4).concat(lines.slice(4).join(' ')).join('\n') : lines.join('\n');
  }

  // ---- the shapes --------------------------------------------------------------------------

  // A dartboard: 20 segments, trebles and doubles, bull. `c` picks the colours.
  function dartboard(ctx, cx, cy, r, c) {
    var seg = Math.PI * 2 / 20, start = -Math.PI / 2 - seg / 2;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = c.rim; ctx.fill();
    var rings = [
      [0.78, 0.70, c.ringA, c.ringB],   // double
      [0.70, 0.47, c.segA, c.segB],     // outer single
      [0.47, 0.40, c.ringA, c.ringB],   // treble
      [0.40, 0.12, c.segA, c.segB]      // inner single
    ];
    rings.forEach(function (ring) {
      for (var i = 0; i < 20; i++) {
        var a0 = start + i * seg, a1 = a0 + seg;
        ctx.beginPath();
        ctx.arc(cx, cy, r * ring[0], a0, a1);
        ctx.arc(cx, cy, r * ring[1], a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? ring[3] : ring[2];
        ctx.fill();
      }
    });
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2); ctx.fillStyle = c.bull; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.055, 0, Math.PI * 2); ctx.fillStyle = c.eye; ctx.fill();
    // the wire
    ctx.strokeStyle = c.wire; ctx.lineWidth = Math.max(0.6, r * 0.012);
    [0.78, 0.70, 0.47, 0.40, 0.12].forEach(function (k) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, Math.PI * 2); ctx.stroke(); });
    for (var i = 0; i < 20; i++) {
      var a = start + i * seg;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.12, cy + Math.sin(a) * r * 0.12);
      ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      ctx.stroke();
    }
    if (c.rimLine) { ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, Math.PI * 2); ctx.strokeStyle = c.rimLine; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  }

  // A dart, tip at (x, y), flying in from `angle` (radians, the direction the tail points).
  function dart(ctx, x, y, len, angle, flight) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d8d8de'; ctx.lineWidth = len * 0.025;           // point
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.22, 0); ctx.stroke();
    var g = ctx.createLinearGradient(0, -len * 0.04, 0, len * 0.04);    // barrel
    g.addColorStop(0, '#9a9aa4'); g.addColorStop(0.5, '#f4f4f8'); g.addColorStop(1, '#6c6c76');
    ctx.fillStyle = g;
    roundRect(ctx, len * 0.2, -len * 0.04, len * 0.3, len * 0.08, len * 0.03); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
    for (var k = 0.26; k < 0.48; k += 0.05) { ctx.beginPath(); ctx.moveTo(len * k, -len * 0.035); ctx.lineTo(len * k, len * 0.035); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = len * 0.045;   // shaft, outlined so it reads on any board
    ctx.beginPath(); ctx.moveTo(len * 0.5, 0); ctx.lineTo(len * 0.8, 0); ctx.stroke();
    ctx.strokeStyle = '#d4d4dc'; ctx.lineWidth = len * 0.028;
    ctx.beginPath(); ctx.moveTo(len * 0.5, 0); ctx.lineTo(len * 0.8, 0); ctx.stroke();
    ctx.fillStyle = flight;                                              // flights
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(len * 0.7, 0); ctx.lineTo(len * 0.86, -len * 0.15); ctx.lineTo(len, -len * 0.15); ctx.lineTo(len * 0.97, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.82;
    ctx.beginPath(); ctx.moveTo(len * 0.7, 0); ctx.lineTo(len * 0.86, len * 0.15); ctx.lineTo(len, len * 0.15); ctx.lineTo(len * 0.97, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function snowflake(ctx, x, y, r, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(255,255,255,' + alpha + ')';
    ctx.lineWidth = Math.max(1, r * 0.13);
    ctx.lineCap = 'round';
    for (var i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.25, -r * 0.78);
      ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.25, -r * 0.78);
      ctx.moveTo(0, -r * 0.3); ctx.lineTo(-r * 0.16, -r * 0.44);
      ctx.moveTo(0, -r * 0.3); ctx.lineTo(r * 0.16, -r * 0.44);
      ctx.stroke();
    }
    ctx.restore();
  }

  // One holly leaf, base at (0,0) pointing along +x, with three spikes a side.
  function hollyLeaf(ctx, len, wid) {
    var spikes = [0.18, 0.42, 0.66, 0.88];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    var prev = { x: 0, y: 0 };
    spikes.forEach(function (k) {
      var p = { x: len * k, y: -wid / 2 * (k > 0.8 ? 0.55 : 1) };
      ctx.quadraticCurveTo((prev.x + p.x) / 2, (prev.y + p.y) / 2 + wid * 0.28, p.x, p.y);
      prev = p;
    });
    ctx.quadraticCurveTo((prev.x + len) / 2, (prev.y) / 2 + wid * 0.1, len, 0);
    prev = { x: len, y: 0 };
    spikes.slice().reverse().forEach(function (k) {
      var p = { x: len * k, y: wid / 2 * (k > 0.8 ? 0.55 : 1) };
      ctx.quadraticCurveTo((prev.x + p.x) / 2, (prev.y + p.y) / 2 - wid * 0.28, p.x, p.y);
      prev = p;
    });
    ctx.quadraticCurveTo(prev.x / 2, prev.y / 2 - wid * 0.1, 0, 0);
    ctx.closePath();
  }

  function holly(ctx, x, y, scale, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    [[-0.35, '#1f7d47'], [0.55, '#17673a'], [2.2, '#1b7342']].forEach(function (l) {
      ctx.save();
      ctx.rotate(l[0]);
      var g = ctx.createLinearGradient(0, -18, 0, 18);
      g.addColorStop(0, '#2a9a5a'); g.addColorStop(1, l[1]);
      hollyLeaf(ctx, 74, 34);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(66, 0);
      ctx.strokeStyle = 'rgba(200,240,210,.45)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    });
    [[0, -2], [12, 8], [-9, 9]].forEach(function (b) {
      var g = ctx.createRadialGradient(b[0] - 3, b[1] - 3, 1, b[0], b[1], 9);
      g.addColorStop(0, '#ff6b6b'); g.addColorStop(0.6, '#d2202f'); g.addColorStop(1, '#8d0f1b');
      ctx.beginPath(); ctx.arc(b[0], b[1], 9, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.arc(b[0] - 3, b[1] - 3.5, 2.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
    });
    ctx.restore();
  }

  function star(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }

  // A short gold rule with a little star in the middle, between the who and the message.
  function ornament(ctx, cx, y, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(cx - 70, y); ctx.lineTo(cx - 14, y); ctx.moveTo(cx + 14, y); ctx.lineTo(cx + 70, y); ctx.stroke();
    star(ctx, cx, y, 8, color);
    ctx.restore();
  }

  // ---- the designs: background and art in the top 200 units --------------------------------

  var BOARD_TRAD = { rim: '#15151a', segA: '#15151a', segB: '#f1e6cc', ringA: '#c8202f', ringB: '#1d7a3e',
    bull: '#1d7a3e', eye: '#c8202f', wire: 'rgba(210,210,215,.55)', rimLine: '#e3b65a' };

  function christmas(ctx) {
    var g = ctx.createRadialGradient(W / 2, H * 0.32, 40, W / 2, H * 0.45, H * 0.75);
    g.addColorStop(0, '#17633f'); g.addColorStop(0.55, '#0e4129'); g.addColorStop(1, '#082618');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    var rand = rng(1224);
    for (var i = 0; i < 34; i++) {
      var x = rand() * W, y = rand() * H, r = 5 + rand() * 12;
      var inText = x > 90 && x < 510 && y > 200 && y < H - 60;
      snowflake(ctx, x, y, r, inText ? 0.06 + rand() * 0.05 : 0.12 + rand() * 0.16);
    }
    // dots of falling snow
    for (var j = 0; j < 70; j++) {
      ctx.beginPath(); ctx.arc(rand() * W, rand() * H, 0.8 + rand() * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.1 + rand() * 0.25) + ')'; ctx.fill();
    }

    // gold double frame
    ctx.strokeStyle = '#e3b65a'; ctx.lineWidth = 2.5;
    roundRect(ctx, 16, 16, W - 32, H - 32, 18); ctx.stroke();
    ctx.globalAlpha = 0.55; ctx.lineWidth = 1;
    roundRect(ctx, 25, 25, W - 50, H - 50, 13); ctx.stroke();
    ctx.globalAlpha = 1;

    // the dartboard as a bauble, hanging from the frame on a gold thread
    var bx = W / 2, by = 118, br = 60;
    ctx.strokeStyle = '#e3b65a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, 16); ctx.lineTo(bx, by - br - 12); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx, by - br - 16, 5, 0, Math.PI * 2); ctx.stroke();
    var cap = ctx.createLinearGradient(bx - 14, 0, bx + 14, 0);
    cap.addColorStop(0, '#a87a2a'); cap.addColorStop(0.5, '#f6d78b'); cap.addColorStop(1, '#a87a2a');
    ctx.fillStyle = cap; roundRect(ctx, bx - 13, by - br - 12, 26, 15, 3); ctx.fill();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = '#15151a'; ctx.fill();
    ctx.restore();
    dartboard(ctx, bx, by, br, BOARD_TRAD);
    var shine = ctx.createRadialGradient(bx - br * 0.4, by - br * 0.45, 2, bx - br * 0.3, by - br * 0.3, br * 0.9);
    shine.addColorStop(0, 'rgba(255,255,255,.45)'); shine.addColorStop(0.35, 'rgba(255,255,255,.08)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = shine; ctx.fill();
    dart(ctx, bx + 4, by - 3, 92, -0.62, '#c8202f');

    // holly in the top corners, a little in the bottom ones
    holly(ctx, 70, 66, 0.95, 0.15);
    holly(ctx, W - 70, 66, 0.95, Math.PI - 0.15);
    holly(ctx, 58, H - 56, 0.55, -0.5);
    holly(ctx, W - 58, H - 56, 0.55, Math.PI + 0.5);

    star(ctx, 168, 54, 6, 'rgba(246,215,139,.9)');
    star(ctx, W - 160, 150, 5, 'rgba(246,215,139,.8)');
    star(ctx, 150, 168, 4, 'rgba(246,215,139,.7)');
  }

  var PARTY = ['#ffd166', '#fff8ee', '#3ecbb3', '#7b2d8b', '#ff6b8b', '#5ab0ff'];

  function birthday(ctx) {
    var g = ctx.createLinearGradient(0, 0, W * 0.6, H);
    g.addColorStop(0, '#d8344f'); g.addColorStop(0.55, '#c22a4c'); g.addColorStop(1, '#ec7a36');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(W / 2, 150, 10, W / 2, 150, 340);
    glow.addColorStop(0, 'rgba(255,214,120,.45)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // sun rays behind the board
    ctx.save();
    ctx.translate(W / 2, 156);
    ctx.fillStyle = 'rgba(255,240,200,.09)';
    for (var i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -330); ctx.lineTo(22, -330); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // confetti, kept to the edges and the top so the words stay clear
    var rand = rng(907);
    for (var c = 0; c < 90; c++) {
      var x = rand() * W, y = rand() * H;
      var clear = x > 56 && x < 544 && y > 205 && y < H - 40;
      if (clear) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = PARTY[Math.floor(rand() * PARTY.length)];
      ctx.globalAlpha = 0.65 + rand() * 0.35;
      var kind = rand();
      if (kind < 0.5) ctx.fillRect(-3.5, -7, 7, 14);
      else if (kind < 0.8) { ctx.beginPath(); ctx.arc(0, 0, 3 + rand() * 2.5, 0, Math.PI * 2); ctx.fill(); }
      else {
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-4.5, -6, 0, 0); ctx.quadraticCurveTo(4.5, 6, 9, 0); ctx.stroke();
      }
      ctx.restore();
    }

    // bunting across the top
    var p0 = { x: 18, y: 34 }, pc = { x: W / 2, y: 112 }, p1 = { x: W - 18, y: 34 };
    function bez(t, a, b, cc) { return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * cc; }
    ctx.strokeStyle = 'rgba(255,248,238,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.quadraticCurveTo(pc.x, pc.y, p1.x, p1.y); ctx.stroke();
    var flags = 11;
    for (var f = 0; f < flags; f++) {
      var t = (f + 0.5) / flags;
      var fx = bez(t, p0.x, pc.x, p1.x), fy = bez(t, p0.y, pc.y, p1.y);
      var dx = 2 * (1 - t) * (pc.x - p0.x) + 2 * t * (p1.x - pc.x);
      var dy = 2 * (1 - t) * (pc.y - p0.y) + 2 * t * (p1.y - pc.y);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(17, 0); ctx.lineTo(0, 38); ctx.closePath();
      ctx.fillStyle = ['#ffd166', '#3ecbb3', '#fff8ee', '#7b2d8b', '#ff6b8b'][f % 5];
      ctx.shadowColor = 'rgba(80,0,20,.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
      ctx.fill();
      ctx.restore();
    }

    dartboard(ctx, W / 2, 156, 42, { rim: '#2b0d1f', segA: '#2b0d1f', segB: '#fff1dc', ringA: '#ffd166', ringB: '#3ecbb3',
      bull: '#3ecbb3', eye: '#ff6b8b', wire: 'rgba(255,240,220,.5)', rimLine: '#ffd166' });
    dart(ctx, W / 2 + 3, 154, 74, -0.7, '#3ecbb3');

    ctx.strokeStyle = 'rgba(255,248,238,.55)'; ctx.lineWidth = 2;
    roundRect(ctx, 16, 16, W - 32, H - 32, 18); ctx.stroke();
  }

  function plain(ctx) {
    var g = ctx.createLinearGradient(0, 0, W * 0.55, H);
    g.addColorStop(0, '#a8433f'); g.addColorStop(1, '#5e2422');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // a faint dartboard's rings, off the top-right corner
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    [70, 120, 150, 260, 290, 330].forEach(function (r, i) {
      ctx.lineWidth = i % 3 === 2 ? 10 : 2;
      ctx.beginPath(); ctx.arc(W + 20, -30, r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    [90, 160].forEach(function (r) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-40, H + 30, r, 0, Math.PI * 2); ctx.stroke(); });
    dartboard(ctx, W / 2, 112, 54, { rim: '#1a1a20', segA: '#1a1a20', segB: '#e9dcc6', ringA: '#a8433f', ringB: '#2f5d4a',
      bull: '#2f5d4a', eye: '#c0504b', wire: 'rgba(220,220,225,.4)', rimLine: 'rgba(217,164,65,.8)' });
    dart(ctx, W / 2 + 4, 109, 86, -0.62, '#d9a441');
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5;
    roundRect(ctx, 16, 16, W - 32, H - 32, 18); ctx.stroke();
  }

  var ART = { christmas: christmas, birthday: birthday, plain: plain };

  // ---- the words ---------------------------------------------------------------------------

  // Richard's headlines (17 Dec 2026), one per design, broken where the joke breaks. Each line
  // is sized to its own width, so a short punchline line can stand bigger than the set-up.
  var HEADLINES = {
    christmas: ['BETTER THAN', 'SOCKS'],
    birthday: ['OLDER.', 'NOT BETTER AT DARTS.'],
    plain: ['RUBBISH AT DARTS?', 'PERFECT.']
  };
  // The same, as said aloud (alt text and screen readers).
  var SAY = { christmas: 'Better than socks.', birthday: 'Older. Not better at darts.', plain: 'Rubbish at darts? Perfect.' };

  // Layouts from roomiest to tightest. The first that lets the message sit at a readable size
  // wins; "No skill needed. Honestly." is the first thing to go. Everything is measured first,
  // then drawn, so nothing can run into the code at the bottom.
  var HEADS = [
    { bigMax: 86, subMax: 22, skill: true },
    { bigMax: 86, subMax: 22, skill: false },
    { bigMax: 78, subMax: 20, skill: false },
    { bigMax: 62, subMax: 19, skill: false }
  ];
  var EYEBROW_Y = 210, BIG_TOP = 238, BIG_LH = 0.96, SKILL_SIZE = 17;
  var CODE_TOP = H - 210, MAX_W = 470;

  function lengthWords(minutes) {
    return minutes === 60 ? 'An hour' : minutes === 30 ? 'Half an hour' : minutes + ' minutes';
  }

  // "An hour of daft games for you and your mates at The Rising Sun." /
  // "For Alex and your mates: an hour of daft games at The Rising Sun."
  function subLine(d) {
    var minutes = Number(d.minutes) > 0 ? Math.round(Number(d.minutes)) : 60;
    var length = lengthWords(minutes);
    var to = clean(d.toName, 40), venue = clean(d.venue, 80);
    var at = venue ? ' at ' + venue : '';
    return to
      ? 'For ' + to + ' and your mates: ' + length.charAt(0).toLowerCase() + length.slice(1) + ' of daft games' + at + '.'
      : length + ' of daft games for you and your mates' + at + '.';
  }
  var NO_SKILL = 'No skill needed. Honestly.';

  function designOf(d) { return DESIGNS.indexOf(d && d.design) >= 0 ? d.design : 'plain'; }

  function layout(ctx, d, head) {
    var L = { head: head };
    var y = BIG_TOP;
    L.big = HEADLINES[designOf(d)].map(function (line) {
      var b = fit(ctx, line, { family: DISPLAY, weight: 400, max: head.bigMax, min: 34, maxW: MAX_W, maxH: 999, maxLines: 1, lineHeight: BIG_LH });
      b.top = y;
      y += b.size * BIG_LH;
      return b;
    });
    y += 10;
    L.subTop = y;
    L.sub = fit(ctx, subLine(d), { family: BODY, weight: 600, max: head.subMax, min: 15, maxW: MAX_W, maxH: head.subMax * 1.3 * 3, maxLines: 3, lineHeight: 1.3 });
    y += L.sub.lines.length * L.sub.size * L.sub.lh;
    if (head.skill) { L.skillY = y + 6; y += 6 + SKILL_SIZE * 1.3; }
    L.top = y + 14;
    L.avail = CODE_TOP - 18 - L.top;
    L.message = cleanMessage(d.message);
    L.from = clean(d.fromName, 40);
    L.fromH = L.from ? 38 : 0;
    L.block = L.message ? fit(ctx, '“' + L.message + '”', { family: BODY, weight: 500, italic: true, max: 25, min: 15, maxW: 450,
      maxH: L.avail - L.fromH - 30, lineHeight: 1.3 }) : null;
    return L;
  }

  function roomy(L) {
    if (L.block) return !L.block.cut && L.block.size >= 19;
    return L.avail >= (L.from ? 24 + L.fromH : 30);
  }

  function words(ctx, d, th) {
    var cx = W / 2;
    var L;
    for (var i = 0; i < HEADS.length; i++) {
      L = layout(ctx, d, HEADS[i]);
      if (roomy(L)) break;
    }
    var head = L.head;

    ctx.fillStyle = th.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    font(ctx, 700, 17, BODY);
    spacedText(ctx, 'A GIFT FOR YOU', cx, EYEBROW_Y, 5);

    // the headline: the set-up in the card's ink, the punchline in its accent
    L.big.forEach(function (b, n) {
      ctx.fillStyle = n === L.big.length - 1 ? th.accent : th.text;
      drawLines(ctx, b, cx, b.top, { family: DISPLAY, weight: 400 });
    });

    ctx.fillStyle = th.text;
    drawLines(ctx, L.sub, cx, L.subTop, { family: BODY, weight: 600 });
    if (head.skill) {
      ctx.fillStyle = th.dim;
      font(ctx, 500, SKILL_SIZE, BODY, true);
      ctx.fillText(NO_SKILL, cx, L.skillY + SKILL_SIZE * 1.3 / 2);
    }

    bottom(ctx, d, th, CODE_TOP);

    // the middle: message and From, centred in what is left
    var msgH = L.block ? L.block.lines.length * L.block.size * L.block.lh : 0;
    var used = (L.message || L.from ? 24 : 0) + msgH + (L.from ? L.fromH + (L.message ? 4 : 0) : 0);
    var yy = L.top + Math.max(0, (L.avail - used) / 2);
    if (L.message || L.from) {
      ornament(ctx, cx, yy + 6, th.accent);
      yy += 24;
    } else {
      ornament(ctx, cx, L.top + L.avail / 2, th.accent);
    }
    if (L.block) {
      ctx.fillStyle = th.text;
      yy += drawLines(ctx, L.block, cx, yy, { family: BODY, weight: 500, italic: true });
      yy += 4;
    }
    if (L.from) {
      ctx.fillStyle = th.accent;
      var fromBlock = fit(ctx, 'From ' + L.from, { family: BODY, weight: 600, max: 23, min: 15, maxW: MAX_W, maxH: 32, maxLines: 1, lineHeight: 1.2, italic: true });
      drawLines(ctx, fromBlock, cx, yy + (L.fromH - 32) / 2, { family: BODY, weight: 600, italic: true });
    }
  }

  function bottom(ctx, d, th, top) {
    var cx = W / 2;
    var code = clean(d.code, 40).toUpperCase();
    var placeholder = !code;
    if (placeholder) code = 'GIFT-XXXX-XXXX';
    var size = 52, spacing;
    do {
      font(ctx, 400, size, DISPLAY);
      spacing = size * 0.12;
      if (spacedWidth(ctx, code, spacing) <= 420) break;
      size -= 2;
    } while (size > 26);
    var tw = spacedWidth(ctx, code, spacing);
    var bw = Math.min(500, tw + 64), bh = 84;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = th.codeFill;
    roundRect(ctx, cx - bw / 2, top, bw, bh, 16); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = th.codeEdge; ctx.lineWidth = 2;
    roundRect(ctx, cx - bw / 2 + 5, top + 5, bw - 10, bh - 10, 12); ctx.stroke();
    ctx.fillStyle = th.codeText;
    ctx.globalAlpha = placeholder ? 0.35 : 1;
    ctx.textBaseline = 'middle';
    spacedText(ctx, code, cx, top + bh / 2 + 2, spacing);
    ctx.globalAlpha = 1;

    ctx.fillStyle = th.text;
    ctx.textAlign = 'center';
    font(ctx, 500, 19, BODY);
    var pre = 'At the board, tap ', strong = 'GOT A CODE?';
    var w1 = ctx.measureText(pre).width;
    font(ctx, 700, 19, BODY);
    var w2 = ctx.measureText(strong).width;
    var x0 = cx - (w1 + w2) / 2;
    ctx.textAlign = 'left';
    font(ctx, 500, 19, BODY); ctx.fillText(pre, x0, top + bh + 34);
    font(ctx, 700, 19, BODY); ctx.fillText(strong, x0 + w1, top + bh + 34);
    ctx.textAlign = 'center';

    ctx.fillStyle = th.accent;
    font(ctx, 400, 17, DISPLAY);
    spacedText(ctx, 'GROUPDARTS.COM', cx, H - 52, 4);
  }

  function stamp(ctx, text, th) {
    ctx.save();
    ctx.translate(W / 2, H * 0.6);
    ctx.rotate(-0.2);
    font(ctx, 400, 92, DISPLAY);
    var w = spacedWidth(ctx, text, 8) + 60;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(ctx, -w / 2, -66, w, 132, 14); ctx.fill();
    ctx.strokeStyle = th.stamp; ctx.lineWidth = 6;
    roundRect(ctx, -w / 2, -66, w, 132, 14); ctx.stroke();
    ctx.fillStyle = th.stamp;
    ctx.textBaseline = 'middle';
    spacedText(ctx, text, 0, 6, 8);
    ctx.restore();
  }

  // ---- public ------------------------------------------------------------------------------

  function paint(ctx, data) {
    var d = data || {};
    var design = designOf(d);
    var th = THEMES[design];
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 30);
    ctx.clip();
    ART[design](ctx);
    words(ctx, d, th);
    if (d.stamp) stamp(ctx, String(d.stamp).toUpperCase(), th);
    ctx.restore();
  }

  function draw(canvas, data, opts) {
    opts = opts || {};
    var s = opts.scale;
    if (!s) {
      var cssW = opts.width || canvas.clientWidth || W / 2;
      s = cssW * (window.devicePixelRatio || 1) / W;
    }
    s = Math.max(0.1, Math.min(s, 4));
    var pw = Math.round(W * s), ph = Math.round(H * s);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
    paint(ctx, data);
    if (opts.label !== false) {
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', describe(data));
    }
    return canvas;
  }

  function offscreen(data, opts) {
    var c = document.createElement('canvas');
    draw(c, data, { scale: (opts && opts.scale) || 2, label: false });
    return c;
  }

  function toBlob(data, opts) {
    var c = offscreen(data, opts);
    return new Promise(function (resolve, reject) {
      if (c.toBlob) c.toBlob(function (b) { b ? resolve(b) : reject(new Error('no picture')); }, 'image/png');
      else resolve(dataURLtoBlob(c.toDataURL('image/png')));
    });
  }
  function dataURLtoBlob(u) {
    var bin = atob(u.split(',')[1]), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: 'image/png' });
  }
  function toDataURL(data, opts) { return offscreen(data, opts).toDataURL('image/png'); }

  function describe(data) {
    var d = data || {};
    var parts = ['Gift card: ' + SAY[designOf(d)], subLine(d), NO_SKILL];
    var m = cleanMessage(d.message);
    if (m) parts.push('Message: “' + m.replace(/\s*\n+\s*/g, ' ') + '”');
    if (d.fromName) parts.push('From ' + clean(d.fromName, 40) + '.');
    if (d.code) parts.push('Code ' + clean(d.code, 40) + '.');
    if (d.stamp) parts.push(String(d.stamp) + '.');
    return parts.join(' ');
  }

  var readyPromise = null;
  function ready() {
    if (readyPromise) return readyPromise;
    if (!document.fonts || !document.fonts.load) { readyPromise = Promise.resolve(); return readyPromise; }
    var loads = ['400 60px Anton', '500 20px Montserrat', '600 20px Montserrat', '700 20px Montserrat', 'italic 500 20px Montserrat']
      .map(function (f) { return document.fonts.load(f).catch(function () {}); });
    readyPromise = Promise.race([
      Promise.all(loads),
      new Promise(function (r) { setTimeout(r, 3000); })
    ]).then(function () {});
    return readyPromise;
  }

  // A saved picture, rendered as soon as it is asked for, so that the tap on "Save as picture"
  // can hand it straight to navigator.share (Safari drops a share() that waits on anything).
  // On a phone (coarse pointer) with file sharing: the share sheet. Everywhere else: a PNG download.
  function picture(data, filename, opts) {
    var blob = null;
    var made = toBlob(data, opts).then(function (b) { blob = b; return b; });
    function download(b) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return 'downloaded';
    }
    function go(b) {
      var file = null;
      try { file = new File([b], filename, { type: 'image/png' }); } catch (e) { file = null; }
      var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (file && coarse && navigator.canShare && navigator.share) {
        var can = false;
        try { can = navigator.canShare({ files: [file] }); } catch (e) { can = false; }
        if (can) {
          return navigator.share({ files: [file], title: 'A gift: daft games at the pub' })
            .then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'cancelled' : download(b); });
        }
      }
      return Promise.resolve(download(b));
    }
    return {
      ready: made,
      blob: function () { return blob; },
      save: function () { return blob ? go(blob) : made.then(go); }
    };
  }

  window.GiftCard = {
    W: W, H: H, designs: DESIGNS,
    ready: ready, draw: draw, toBlob: toBlob, toDataURL: toDataURL, describe: describe, picture: picture
  };
})();

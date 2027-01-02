/* doodles.js - crayon drawings, the way children draw them, all original and written here:
   the soft wallpaper behind every page (decoration only: it stays behind, cannot be tapped and is not read aloud)
   and the school bus that drives while something is being fetched. */
(function (g) {
  'use strict';

  const RED = '#e5484d', ORANGE = '#f28a1e', YELLOW = '#f5b700', GREEN = '#2f9e4f', BLUE = '#2f81d6',
    PURPLE = '#8e5bd0', PINK = '#e8629b', BROWN = '#9a6435', SKY = '#55b2ea', SKIN = '#ffd3ad',
    INK = '#7c76bd'; /* the pencil lines: a middle shade that shows on light and on dark pages */

  /* colouring in: slanted strokes with paper showing between them */
  const COLOURS = { red: RED, orange: ORANGE, yellow: '#ffc933', green: GREEN, blue: BLUE, purple: PURPLE, pink: PINK, brown: BROWN };
  const hatching = () => Object.entries(COLOURS).map(([name, c]) => '<pattern id="dd-' + name + '" width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)">' +
    '<rect width="4.6" height="3.1" fill="' + c + '" fill-opacity=".8"/></pattern>').join('');

  const p = (d, colour, extra) => '<path d="' + d + '" stroke="' + colour + '"' + (extra || '') + '/>';
  const ink = (d, extra) => p(d, INK, extra);
  const filled = name => ' fill="url(#dd-' + name + ')"';
  const dot = (x, y, r, fill) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" stroke="none"/>';
  const face = (x, y) => ink('M' + (x - 5) + ' ' + (y - 2) + 'v1M' + (x + 5) + ' ' + (y - 2) + 'v1', ' stroke-width="4"') +
    ink('M' + (x - 6) + ' ' + (y + 5) + 'q6 6 12 0', ' stroke-width="2.4"');

  /* every drawing fills a square of 100 by 100 */
  const ART = {
    sun: '<circle cx="50" cy="50" r="21" stroke="' + ORANGE + '"' + filled('yellow') + '/>' +
      p('M50 21V6M50 79v15M21 50H6M79 50h15M30 30L19 19M70 30l11-11M30 70L19 81M70 70l11 11', ORANGE, ' stroke-width="4"') + face(50, 49),
    kite: p('M52 6L80 36H52Z', RED, filled('red')) + p('M26 36H52V68Z', ORANGE, filled('yellow')) + p('M52 6L80 36L52 68L26 36Z', BLUE) +
      ink('M52 6V68M26 36H80', ' stroke-width="2"') + ink('M52 68q-14 8-5 15t-7 15', ' stroke-width="2"') +
      p('M42 76l11 6M53 76l-11 6M37 90l11 6M48 90l-11 6', PINK),
    rainbow: p('M9 72a41 41 0 0 1 82 0', RED, ' stroke-width="6.5"') + p('M16 72a34 34 0 0 1 68 0', ORANGE, ' stroke-width="6.5"') +
      p('M23 72a27 27 0 0 1 54 0', YELLOW, ' stroke-width="6.5"') + p('M30 72a20 20 0 0 1 40 0', GREEN, ' stroke-width="6.5"') +
      p('M37 72a13 13 0 0 1 26 0', BLUE, ' stroke-width="6.5"') +
      p('M6 80q-4-10 7-10q3-8 12-4q10-2 9 7q7 8-3 10H10q-7 0-4-3z', SKY) + p('M69 80q-4-10 7-10q3-8 12-4q10-2 9 7q7 8-3 10H73q-7 0-4-3z', SKY),
    plane: p('M5 80q19 8 23-7t-11-11q-12 6 4 17t35-13', SKY, ' stroke-dasharray="2 8" stroke-width="3.4"') +
      p('M49 52L96 17L67 75L60 59Z', BLUE) + p('M60 59L96 17M60 59l-1 14l8 2', BLUE),
    butterfly: p('M50 47C35 13 5 17 11 38c4 13 23 13 39 9', PINK, filled('pink')) + p('M50 47c17-32 45-28 39-9-4 13-23 13-39 9', PINK, filled('pink')) +
      p('M50 52C35 50 17 62 24 77s23 0 26-25', PURPLE, filled('purple')) + p('M50 52c15-2 34 9 27 24s-24 1-27-24', PURPLE, filled('purple')) +
      ink('M50 40v35', ' stroke-width="6"') + ink('M50 40q-3-15-13-17M50 40q3-15 13-17', ' stroke-width="2.2"') + dot(36, 23, 2.6, ORANGE) + dot(64, 23, 2.6, ORANGE),
    flower: p('M50 56q3 18-1 39', GREEN, ' stroke-width="4"') + p('M49 80q-19-2-23-17q19-2 23 17M50 75q15-4 22-19q-19-1-22 19', GREEN, filled('green')) +
      [[50, 19], [68, 33], [61, 54], [39, 54], [32, 33]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="12" stroke="' + RED + '"' + filled('red') + '/>').join('') +
      '<circle cx="50" cy="38" r="11" fill="#ffc933" stroke="' + ORANGE + '"/>' + face(50, 37),
    kids: p('M22 45h22l-3 24H25Z', BLUE, filled('blue')) + p('M70 45L55 75h31Z', PINK, filled('pink')) +
      '<circle cx="33" cy="30" r="13" fill="' + SKIN + '" stroke="' + BROWN + '"/><circle cx="70" cy="32" r="13" fill="' + SKIN + '" stroke="' + BROWN + '"/>' +
      '<circle cx="54" cy="29" r="5.5" stroke="' + BROWN + '"' + filled('brown') + '/><circle cx="86" cy="29" r="5.5" stroke="' + BROWN + '"' + filled('brown') + '/>' +
      p('M21 25q3-15 16-12q11-1 10 11M29 13l-3-6M37 12l2-7M58 27q2-14 13-13q10 0 12 12', BROWN, ' stroke-width="3.4"') +
      '<path d="M29 28v1M38 28v1M66 30v1M75 30v1" stroke="#3b2b20" stroke-width="3.6"/><path d="M28 35q5 5 11 0M65 37q5 5 11 0" stroke="#8a2f2f" stroke-width="2.2"/>' +
      ink('M24 49L11 61M43 50L51 61L61 55M79 55l12-14M30 69l-6 24M37 69l7 24M65 75v18M76 75v18') + p('M6 94q22-4 44 0t45 0', GREEN),
    house: p('M22 49h56v39H22Z', ORANGE, filled('yellow')) + p('M65 34V19h11v24', BROWN, filled('brown')) + p('M13 50L50 17L87 50Z', RED, filled('red')) +
      p('M71 14q-7-4 0-8t1-6', '#8c97ab') + p('M43 88V66h14v22', BROWN, filled('brown')) + dot(53, 78, 2, '#ffc933') +
      p('M27 58h12v11H27zM61 58h12v11H61zM33 58v11M27 63.5h12M67 58v11M61 63.5h12', BLUE, ' stroke-width="2.4"') + p('M5 90q22-4 45 0t45 0', GREEN),
    tree: p('M43 93q4-18 2-36M58 93q-4-18-2-36M35 93h31', BROWN, ' stroke-width="4"') +
      p('M29 61q-19-2-14-19q-6-16 13-20q2-18 22-15q16-10 26 6q18 0 14 18q12 14-6 24q0 14-18 10q-12 10-24 0q-13 6-13-4z', GREEN, filled('green')) +
      dot(34, 34, 5.5, RED) + dot(62, 27, 5.5, RED) + dot(55, 50, 5.5, RED) + dot(73, 45, 5.5, RED),
    balloons: '<ellipse cx="34" cy="31" rx="19" ry="23" stroke="' + RED + '"' + filled('red') + '/><ellipse cx="67" cy="38" rx="17" ry="22" stroke="' + BLUE + '"' + filled('blue') + '/>' +
      p('M30 57l4-4l4 4zM63 63l4-4l4 4z', ORANGE) + ink('M34 57q-8 13 5 21t4 19M67 63q5 11-8 17t-13 17', ' stroke-width="2"'),
    rocket: ink('M50 6q19 16 16 45l-2 18H36l-2-18Q31 22 50 6z') + '<circle cx="50" cy="36" r="9" stroke="' + BLUE + '"' + filled('blue') + '/>' +
      p('M34 51L19 70v10l17-9M66 51l15 19v10l-17-9', RED, filled('red')) + p('M39 18q11 6 22 0', RED) +
      p('M40 71q1 13 10 25q9-12 10-25', ORANGE, filled('orange')) + p('M47 73q0 8 3 14q3-6 3-14', YELLOW) + dot(15, 22, 2.5, YELLOW) + dot(84, 14, 2.5, YELLOW) + dot(88, 45, 2.5, YELLOW),
    letters: p('M6 45L18 8l12 37M11 31h14', RED, ' stroke-width="5"') + p('M39 8v37M39 8c18 0 18 17 0 17c21 0 21 20 0 20', BLUE, ' stroke-width="5"') +
      p('M91 14c-13-12-29-2-27 14s17 22 29 10', GREEN, ' stroke-width="5"') + p('M12 67l9-9v36', PURPLE, ' stroke-width="5"') +
      p('M37 67c4-13 24-11 22 2c-2 10-18 15-21 25h23', ORANGE, ' stroke-width="5"') + p('M70 63c10-10 25 1 8 13c19 0 15 25-9 14', PINK, ' stroke-width="5"'),
    cricket: p('M17 36v55M29 36v55M41 36v55', BROWN, ' stroke-width="4.6"') + p('M14 33h30', BROWN, ' stroke-width="4"') +
      p('M57 88l17-46l14 5l-17 46q-9 3-14-5z', ORANGE, filled('orange')) + ink('M81 44l8-23', ' stroke-width="6"') +
      '<circle cx="61" cy="22" r="10" stroke="' + RED + '"' + filled('red') + '/>' + ink('M38 13h11M35 22h10M39 31h9', ' stroke-width="2"') + p('M5 93q45-5 90 0', GREEN),
    boat: p('M13 62h74l-15 21H28Z', BROWN, filled('brown')) + ink('M50 62V11') + p('M54 17l31 39H54Z', RED, filled('red')) +
      p('M46 23L20 56h26Z', ORANGE, filled('yellow')) + p('M51 11l15 5l-15 6', GREEN, filled('green')) +
      p('M3 87q8-8 16 0t16 0t16 0t16 0t16 0t14 0M12 97q8-8 16 0t16 0t16 0t16 0t13 0', BLUE),
    star: p('M50 9l11 27l29 2l-22 19l7 29l-25-16l-25 16l7-29l-22-19l29-2z', ORANGE, filled('yellow')) + face(50, 50),
    birds: p('M23 47q-13 0-12-10q1-9 12-8q1-12 17-12q11-9 23-1q15-2 15 11q13 1 11 12q-2 9-13 8z', SKY) +
      ink('M11 72q8-10 14 0q7-10 15 0M49 90q6-9 12 0q6-9 12 0M62 68q5-8 10 0q5-8 10 0')
  };

  /* small marks for the gaps between the drawings */
  const MARKS = [
    p('M0 7C-10 0-9-9-4-9C-1-9 0-6 0-5C0-6 1-9 4-9C9-9 10 0 0 7Z', PINK),
    p('M0-10l3 7l7 1l-5 5l1 7l-6-4l-6 4l1-7l-5-5l7-1z', ORANGE),
    p('M0 0c3-2 6 2 2 4c-5 3-9-4-3-7c7-4 13 4 8 9', PURPLE),
    dot(-6, 3, 2.4, BLUE) + dot(1, -5, 2.4, BLUE) + dot(7, 4, 2.4, BLUE),
    p('M-11 2q5-8 11 0t11 0', GREEN),
    '<circle r="6" stroke="' + RED + '"/>',
    p('M0-8l8 14H-8z', SKY),
    p('M-7 0H7M0-7V7', BROWN)
  ];

  /* one square of the wallpaper: 16 drawings in staggered rows, with the small marks between them */
  const SIDE = 480;
  const ORDER = ['sun', 'plane', 'tree', 'balloons', 'kids', 'rainbow', 'star', 'boat',
    'house', 'butterfly', 'letters', 'kite', 'cricket', 'flower', 'rocket', 'birds'];
  const TILT = [-9, 7, -4, 10, 6, -8, 11, -6, -7, 9, -11, 5, 8, -5, 7, -10];
  function tile() {
    let art = '';
    ORDER.forEach((name, i) => {
      const row = Math.floor(i / 4), x = (row % 2 ? 85 : 35) + 120 * (i % 4), y = 60 + 120 * row;
      const size = (row + i) % 2 ? 62 : 72;
      art += '<g transform="translate(' + x + ' ' + y + ') rotate(' + TILT[i] + ') scale(' + size / 100 + ') translate(-50 -50)">' + ART[name] + '</g>';
      /* one mark in the gap after and below this drawing */
      const mx = (x + (row % 2 ? 40 : 70)) % SIDE, my = y + 60;
      art += '<g transform="translate(' + mx + ' ' + Math.min(my, SIDE - 12) + ') rotate(' + TILT[(i + 5) % 16] * 2 + ')">' + MARKS[(i * 3 + row) % MARKS.length] + '</g>';
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + SIDE + '" height="' + SIDE + '" viewBox="0 0 ' + SIDE + ' ' + SIDE + '">' + hatching() +
      /* a slight shake, so that no line looks ruled */
      '<filter id="dd-hand" filterUnits="userSpaceOnUse" x="0" y="0" width="' + SIDE + '" height="' + SIDE + '">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" stitchTiles="stitch" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '<g filter="url(#dd-hand)" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">' + art + '</g></svg>';
  }

  let image = '';

  /* ---------- waiting: a school bus drives to school ---------- */
  const reduce = () => g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wheel = x => '<g transform="translate(' + x + ' 57)"><g class="wheel"><circle r="10.5" fill="#4a4668" stroke="' + INK + '"/>' +
    '<circle r="3.6" fill="#ffd34d" stroke="none"/><path d="M-8 0H8M0-8V8" stroke="#fff" stroke-width="1.8"/></g></g>';
  /* a head in a window of the bus */
  const rider = (x, hair) => '<circle cx="' + x + '" cy="27" r="7" fill="' + SKIN + '" stroke="' + BROWN + '" stroke-width="2"/>' +
    p('M' + (x - 7) + ' 25q2-9 7-8t7 8', hair, ' stroke-width="3"') +
    '<path d="M' + (x - 3) + ' 26v1M' + (x + 3) + ' 26v1" stroke="#3b2b20" stroke-width="2.4"/><path d="M' + (x - 3) + ' 30q3 3 6 0" stroke="#8a2f2f" stroke-width="1.5"/>';
  const BUS = '<path d="M7 57V16q0-9 10-9h78q9 0 13 10l8 20v15q0 5-5 5z"' + filled('yellow') + ' stroke="' + ORANGE + '"/>' +
    '<g fill="#e3f3ff" stroke="' + BLUE + '" stroke-width="2.4"><path d="M14 17h18v19H14zM37 17h18v19H37zM60 17h18v19H60zM84 17h13l9 19H84z"/></g>' +
    rider(23, BROWN) + rider(46, ORANGE) + rider(69, PURPLE) + '<text x="92" y="34" font-size="15" text-anchor="middle" stroke="none" fill="#000">🐵</text>' +
    p('M9 43h103', RED, ' stroke-width="4"') + p('M112 49h6', ORANGE, ' stroke-width="4"') + wheel(30) + wheel(94);
  const cloud = (x, y, k) => '<g transform="translate(' + x + ' ' + y + ')"><g class="cloud c' + k + '">' +
    '<path d="M4 16q-7-9 6-10q4-9 15-5q12-4 13 7q10 6-1 10H9q-7 0-5-2z" fill="#e3f3ff" stroke="' + SKY + '"/></g></g>';
  const scene = () => '<svg viewBox="0 0 360 150" aria-hidden="true" focusable="false">' +
    '<g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + cloud(30, 14, 1) + cloud(150, 30, 2) +
    '<g transform="translate(232 0) scale(.62)"><g class="shine">' + ART.sun + '</g></g>' +
    '<g transform="translate(262 40) scale(.95)">' + ART.house + p('M50 17V1', INK) + p('M50 2h15l-4 5l4 5H50', RED, filled('red')) + '</g>' +
    '<path class="road" d="M2 134H358" stroke="' + INK + '" stroke-width="5"/>' +
    '<path class="gone" d="M2 134H358" stroke="' + ORANGE + '" stroke-width="5"/>' +
    '<path d="M8 143h344" stroke="' + INK + '" stroke-width="2.4" stroke-dasharray="10 14"/>' +
    '<g class="drive"><g class="bob"><g transform="translate(0 66)">' + BUS + '</g></g></g></g></svg>';

  let ride = null; /* one bus at a time: a second request only changes what it says */
  function bus(words, o) {
    if (ride) { ride.say(words); return ride; }
    o = o || {};
    if (!o.later && !o.silent && g.UI) g.UI.beep('horn');
    const before = document.activeElement;
    const box = document.createElement('div');
    box.className = 'busload' + (o.later ? ' later' : '');
    box.tabIndex = -1;
    box.innerHTML = '<svg width="0" height="0" aria-hidden="true" style="position:absolute">' + hatching() + '</svg>' +
      '<div class="ride">' + scene() + '<p class="say" role="status" aria-live="polite"></p></div>';
    const said = box.querySelector('.say');
    let text = words, at = 0, shown = 0, over = false;
    const born = Date.now();
    const to = (where, seconds) => {
      at = Math.max(at, where);
      box.style.setProperty('--t', (seconds || .5) + 's');
      box.style.setProperty('--p', at);
    };
    const write = () => { said.textContent = text + (shown ? ' ' + shown + '%' : ''); };
    ride = {
      say(next) { if (next) text = next; write(); },
      /* so much of the records is here */
      load(done, total) {
        shown = Math.round(done * 100 / total);
        text = g.I18N.t('busBooks');
        write();
        to(.3 + .65 * done / total);
      },
      /* drive up to the school; a very quick job still shows the ride for a moment */
      async arrive(words) {
        if (o.later && Date.now() - born < 300) return; /* it has not been seen yet */
        if (words) { text = words; shown = 0; write(); }
        const wait = reduce() ? 0 : Math.max(0, 600 - (Date.now() - born));
        if (wait) await new Promise(r => setTimeout(r, wait));
        to(1, .35);
        if (!reduce()) await new Promise(r => setTimeout(r, 380));
      },
      close() {
        if (over) return;
        over = true; ride = null;
        if (g.Remote && g.Remote.watch) g.Remote.watch(null);
        /* the focus goes back only if nothing else (a pop-up that opened meanwhile) has taken it */
        const held = box.contains(document.activeElement) || document.activeElement === document.body;
        box.classList.add('leaving');
        setTimeout(() => box.remove(), reduce() ? 0 : 220);
        if (held && before && before.focus && document.contains(before)) before.focus();
      }
    };
    write();
    document.body.append(box);
    box.focus({ preventScroll: true }); /* so that Enter does not press the button again */
    to(0);
    /* nobody knows how long the first part takes: the bus slows down as it goes, and does not arrive */
    setTimeout(() => ride && to(.28, 9), 30);
    if (g.Remote && g.Remote.watch) g.Remote.watch((done, total) => ride && ride.load(done, total));
    return ride;
  }

  g.Doodles = {
    tile,
    bus,
    /* one drawing's strokes, for the school website (gyanodaya/) */
    raw: name => (name === 'bus' ? BUS : ART[name]) || '',
    defs: () => hatching(),
    riding: () => !!ride,
    /* put behind the whole app, once. The picture is also named --doodles, for the style sheet. */
    wall() {
      if (image) return;
      image = 'url("data:image/svg+xml,' + encodeURIComponent(tile()) + '")';
      document.documentElement.style.setProperty('--doodles', image);
      const wall = document.createElement('div');
      wall.className = 'wallpaper';
      wall.setAttribute('aria-hidden', 'true');
      wall.style.backgroundImage = image;
      document.body.prepend(wall);
    }
  };
})(globalThis);

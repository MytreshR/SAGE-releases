/**
 * Christmas on the SAGE site - see xmas.css for the rules it switches on.
 *
 * The season is 1 December to 1 January, every year, by the visitor's own
 * clock. ?season=christmas shows it any day (for checking a change in July),
 * ?season=off hides it on Christmas Day. Outside the season this script does
 * nothing at all and the page is exactly what it was.
 *
 * Shared by every page. The home page gets the whole show (sleigh, greeting,
 * wrapped prices, the snowy village); the others get the lights, the hat and
 * the snow, which is all a sign-in page wants.
 */
;(function () {
  var params = new URLSearchParams(location.search)
  var forced = params.get('season')
  var now = new Date()
  var inSeason = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() === 1)
  if (forced === 'christmas') inSeason = true
  if (forced === 'off') inSeason = false
  if (!inSeason) return

  document.documentElement.classList.add('is-xmas')

  var SVG = 'http://www.w3.org/2000/svg'
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  var isHome = !!document.getElementById('pricing')
  var COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f472b6']

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn)
    else fn()
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (html) n.innerHTML = html
    return n
  }

  /* ---------- a string of lights, sized to whatever it hangs from ---------- */

  // Every string on the page, redrawn together on resize. One listener, however
  // many times a string is put back after a React page re-renders its header.
  var strings = []
  var resizeTimer
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(function () {
      strings = strings.filter(function (s) {
        return s.box.isConnected
      })
      strings.forEach(function (s) {
        s.draw()
      })
    }, 120)
  })

  function lights(host, spacing) {
    var box = el('div', 'xm-lights')
    box.setAttribute('aria-hidden', 'true')
    host.appendChild(box)

    function draw() {
      var w = box.clientWidth
      if (!w) return
      var n = Math.max(4, Math.round(w / spacing))
      var step = w / n
      var sag = 7
      var defs = ''
      for (var c = 0; c < COLORS.length; c++) {
        defs +=
          '<radialGradient id="xmg' + c + '"><stop offset="0" stop-color="' + COLORS[c] +
          '" stop-opacity=".9"/><stop offset="1" stop-color="' + COLORS[c] + '" stop-opacity="0"/></radialGradient>'
      }
      // The wire dips between each pair of hooks; a bulb hangs at every dip.
      var d = 'M0 1'
      var bulbs = ''
      for (var i = 0; i < n; i++) {
        var x0 = i * step
        var mid = x0 + step / 2
        d += ' Q' + mid.toFixed(1) + ' ' + (1 + sag * 2) + ' ' + (x0 + step).toFixed(1) + ' 1'
        var color = i % COLORS.length
        var by = 1 + sag
        var delay = ((i * 0.37) % 2.2).toFixed(2) + 's'
        bulbs +=
          '<circle class="xm-glow" cx="' + mid.toFixed(1) + '" cy="' + (by + 6) + '" r="10" fill="url(#xmg' + color +
          ')" style="animation-delay:' + delay + '"/>' +
          '<rect x="' + (mid - 1.6).toFixed(1) + '" y="' + (by - 1) + '" width="3.2" height="3" rx=".8" fill="#2f4a3a"/>' +
          '<ellipse class="xm-bulb" cx="' + mid.toFixed(1) + '" cy="' + (by + 6) + '" rx="3.3" ry="4.8" fill="' +
          COLORS[color] + '" style="animation-delay:' + delay + '"/>' +
          '<ellipse cx="' + (mid - 1).toFixed(1) + '" cy="' + (by + 4.4) + '" rx=".9" ry="1.5" fill="#fff" opacity=".7"/>'
      }
      box.innerHTML =
        '<svg xmlns="' + SVG + '" viewBox="0 0 ' + w + ' 24" preserveAspectRatio="none"><defs>' + defs +
        '</defs><path class="xm-wire" d="' + d + '"/>' + bulbs + '</svg>'
    }

    draw()
    strings.push({ box: box, draw: draw })
    return box
  }

  /* ---------- the hat ---------- */

  var HAT =
    '<svg class="xm-hat" viewBox="0 0 24 20" aria-hidden="true">' +
    '<path d="M3.5 15.5 Q6 4.2 14 3.6 Q20.2 3.4 21.6 9.6 Q18.6 7.6 16.8 8.6 Q18.3 11.8 18.9 15.5 Z" fill="#dc2626"/>' +
    '<path d="M6 13 Q8.5 6.5 14 5.6" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.2" stroke-linecap="round"/>' +
    '<rect x="2" y="14.2" width="18.6" height="5" rx="2.5" fill="#fff"/>' +
    '<circle cx="21.4" cy="10.2" r="2.6" fill="#fff"/></svg>'

  /* ---------- snow, and anything else that falls ---------- */

  var snow = null

  function startSnow() {
    var canvas = el('canvas', 'xm-snow')
    canvas.setAttribute('aria-hidden', 'true')
    document.body.appendChild(canvas)
    var ctx = canvas.getContext('2d')
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    var W = 0
    var H = 0
    var flakes = []
    var sparks = []
    var mouse = { x: -999, y: -999 }
    var blizzardUntil = 0
    var running = false
    var raf = 0

    // Pre-drawn sprites: a soft pale-blue dot (pure white would vanish on a
    // white page) and a six-armed crystal for the nearer flakes.
    function sprite(size, paint) {
      var c = document.createElement('canvas')
      c.width = c.height = size
      paint(c.getContext('2d'), size)
      return c
    }
    var DOT = sprite(32, function (g, s) {
      var grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
      grd.addColorStop(0, 'rgba(255,255,255,1)')
      grd.addColorStop(0.35, 'rgba(219,234,254,0.95)')
      grd.addColorStop(0.7, 'rgba(147,197,253,0.55)')
      grd.addColorStop(1, 'rgba(147,197,253,0)')
      g.fillStyle = grd
      g.fillRect(0, 0, s, s)
    })
    var CRYSTAL = sprite(48, function (g, s) {
      g.translate(s / 2, s / 2)
      g.strokeStyle = 'rgba(56,189,248,0.95)'
      g.lineWidth = 2
      g.lineCap = 'round'
      for (var a = 0; a < 6; a++) {
        g.save()
        g.rotate((a * Math.PI) / 3)
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(0, -19)
        g.moveTo(0, -11)
        g.lineTo(-5, -15)
        g.moveTo(0, -11)
        g.lineTo(5, -15)
        g.stroke()
        g.restore()
      }
    })

    function target() {
      var area = W * H
      var n = Math.round(area / 13000)
      n = Math.max(30, Math.min(isHome ? 130 : 70, n))
      if (W < 640) n = Math.min(n, 45)
      return Date.now() < blizzardUntil ? n * 4 : n
    }

    function flake(top) {
      var depth = Math.random()
      var crystal = Math.random() < 0.12
      return {
        x: Math.random() * W,
        y: top ? -20 - Math.random() * 60 : Math.random() * H,
        r: crystal ? 6 + depth * 6 : 1.6 + depth * 3,
        vy: 0.35 + depth * 0.9,
        sway: Math.random() * Math.PI * 2,
        swayAmp: 0.3 + Math.random() * 0.8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.02,
        a: 0.45 + depth * 0.5,
        crystal: crystal
      }
    }

    function resize() {
      W = window.innerWidth
      H = window.innerHeight
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      while (flakes.length < target()) flakes.push(flake(false))
    }

    function frame() {
      raf = requestAnimationFrame(frame)
      ctx.clearRect(0, 0, W, H)
      var want = target()
      var wind = Date.now() < blizzardUntil ? 2.2 : Math.sin(Date.now() / 6000) * 0.35

      for (var i = flakes.length - 1; i >= 0; i--) {
        var f = flakes[i]
        f.sway += 0.012
        f.y += f.vy * (Date.now() < blizzardUntil ? 2.2 : 1)
        f.x += Math.sin(f.sway) * f.swayAmp + wind * (0.4 + f.vy)
        f.rot += f.vr
        // The cursor is a warm hand: flakes drift away from it.
        var dx = f.x - mouse.x
        var dy = f.y - mouse.y
        var dist = dx * dx + dy * dy
        if (dist < 110 * 110) {
          var push = (1 - Math.sqrt(dist) / 110) * 2.4
          var len = Math.sqrt(dist) || 1
          f.x += (dx / len) * push
          f.y += (dy / len) * push * 0.6
        }
        if (f.y > H + 20 || f.x < -40 || f.x > W + 40) {
          if (flakes.length > want) {
            flakes.splice(i, 1)
            continue
          }
          var n = flake(true)
          if (f.x < -40) n.x = W + 20
          else if (f.x > W + 40) n.x = -20
          flakes[i] = n
          continue
        }
        ctx.globalAlpha = f.a
        if (f.crystal) {
          ctx.save()
          ctx.translate(f.x, f.y)
          ctx.rotate(f.rot)
          ctx.drawImage(CRYSTAL, -f.r, -f.r, f.r * 2, f.r * 2)
          ctx.restore()
        } else {
          ctx.drawImage(DOT, f.x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4)
        }
      }
      while (flakes.length < want) flakes.push(flake(true))

      // Sparkles from a click: they burst, fall, and fade.
      for (var j = sparks.length - 1; j >= 0; j--) {
        var s = sparks[j]
        s.vy += 0.09
        s.vx *= 0.985
        s.x += s.vx
        s.y += s.vy
        s.life -= 0.016
        s.rot += s.vr
        if (s.life <= 0) {
          sparks.splice(j, 1)
          continue
        }
        ctx.globalAlpha = Math.min(1, s.life * 1.4)
        ctx.fillStyle = s.color
        ctx.save()
        ctx.translate(s.x, s.y)
        ctx.rotate(s.rot)
        star(ctx, s.size)
        ctx.restore()
      }
      ctx.globalAlpha = 1
    }

    function star(g, r) {
      g.beginPath()
      for (var k = 0; k < 10; k++) {
        var rr = k % 2 ? r * 0.45 : r
        var a = (k * Math.PI) / 5 - Math.PI / 2
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      g.closePath()
      g.fill()
    }

    function start() {
      if (running) return
      running = true
      frame()
    }
    function stop() {
      running = false
      cancelAnimationFrame(raf)
    }

    resize()
    start()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', function (e) {
      mouse.x = e.clientX
      mouse.y = e.clientY
    })
    document.addEventListener('pointerleave', function () {
      mouse.x = mouse.y = -999
    })
    document.addEventListener('visibilitychange', function () {
      document.hidden ? stop() : start()
    })

    return {
      burst: function (x, y) {
        for (var i = 0; i < 18; i++) {
          var a = Math.random() * Math.PI * 2
          var v = 2 + Math.random() * 4.5
          sparks.push({
            x: x,
            y: y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 2.2,
            life: 1,
            size: 3 + Math.random() * 4,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.3,
            color: COLORS[i % COLORS.length]
          })
        }
      },
      blizzard: function (ms) {
        blizzardUntil = Date.now() + ms
      }
    }
  }

  function toast(text) {
    var t = el('div', 'xm-toast')
    t.setAttribute('role', 'status')
    t.textContent = text
    document.body.appendChild(t)
    setTimeout(function () {
      t.remove()
    }, 3300)
  }

  /* ---------- Santa, flying across now and then ---------- */

  var SLEIGH =
    '<svg viewBox="0 0 230 74" width="230" height="74" aria-hidden="true">' +
    // a trail of glitter behind the sleigh
    '<g fill="#fbbf24">' +
    '<circle class="xm-trail" cx="6" cy="50" r="2"/><circle class="xm-trail" cx="18" cy="44" r="1.4" style="animation-delay:.3s"/>' +
    '<circle class="xm-trail" cx="-6" cy="56" r="1.6" style="animation-delay:.5s"/><circle class="xm-trail" cx="-18" cy="46" r="1.2" style="animation-delay:.2s"/></g>' +
    // the sleigh
    '<path d="M24 60 Q20 68 30 68 L80 68 Q90 68 90 60" fill="none" stroke="#d97706" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M32 60 L34 66 M76 60 L74 66" stroke="#d97706" stroke-width="2"/>' +
    '<path d="M26 36 L70 36 Q82 36 82 48 L82 60 L32 60 Q24 60 24 50 Z" fill="#dc2626"/>' +
    '<path d="M26 36 L70 36 Q82 36 82 48" fill="none" stroke="#fbbf24" stroke-width="2"/>' +
    // the sack, and Santa
    '<circle cx="36" cy="30" r="10" fill="#92400e"/><path d="M33 21 Q36 18 39 21" stroke="#fbbf24" stroke-width="1.6" fill="none"/>' +
    '<circle cx="56" cy="30" r="10" fill="#dc2626"/><rect x="47" y="31" width="18" height="3" fill="#1f2937"/>' +
    '<circle cx="58" cy="16" r="6" fill="#fcd5b5"/><path d="M52 18 Q58 30 64 18 Z" fill="#fff"/>' +
    '<path d="M51 13 Q57 2 66 8 Q62 9 64 13 Z" fill="#dc2626"/><circle cx="66" cy="8" r="2.2" fill="#fff"/>' +
    '<rect x="50" y="12" width="15" height="3" rx="1.5" fill="#fff"/>' +
    // reins
    '<path d="M80 40 Q118 46 150 38 M150 38 Q178 34 196 32" fill="none" stroke="#78350f" stroke-width="1.4"/>' +
    // two reindeer, the front one with the famous nose
    reindeer(118, 0) +
    reindeer(176, 1) +
    '</svg>'

  function reindeer(x, lead) {
    return (
      '<g transform="translate(' + x + ' 0)">' +
      '<ellipse cx="14" cy="40" rx="15" ry="7.5" fill="#92400e"/>' +
      '<path d="M2 44 L-4 54 M8 46 L6 56 M20 46 L26 55 M26 44 L32 52" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M26 36 Q30 26 34 22" stroke="#92400e" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="38" cy="21" rx="6.5" ry="4.2" fill="#92400e"/>' +
      '<path d="M33 17 Q30 8 25 6 M30 11 Q27 10 26 12 M36 16 Q38 7 44 4 M39 10 Q42 9 43 11" stroke="#78350f" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="37" cy="19.5" r="1" fill="#1f2937"/>' +
      (lead
        ? '<circle class="xm-nose" cx="45" cy="22" r="5" fill="#ef4444" opacity=".35"/><circle cx="44.5" cy="22" r="2.4" fill="#ef4444"/>'
        : '<circle cx="44.5" cy="22" r="1.8" fill="#1f2937"/>') +
      '<path d="M1 37 Q-4 33 -2 30" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      '</g>'
    )
  }

  function sleigh() {
    var wrap = el('div', 'xm-sleigh')
    wrap.setAttribute('aria-hidden', 'true')
    var bob = el('div', 'xm-sleigh-bob', SLEIGH)
    wrap.appendChild(bob)
    document.body.appendChild(wrap)

    function fly() {
      if (document.hidden) return schedule(8000)
      wrap.style.setProperty('--y0', 80 + Math.random() * 150 + 'px')
      wrap.style.setProperty('--y1', 70 + Math.random() * 120 + 'px')
      wrap.style.setProperty('--fly', 11 + Math.random() * 5 + 's')
      wrap.classList.remove('go')
      void wrap.offsetWidth
      wrap.classList.add('go')
    }
    function schedule(ms) {
      setTimeout(fly, ms)
    }
    wrap.addEventListener('animationend', function (e) {
      if (e.target === wrap) schedule(26000 + Math.random() * 14000)
    })
    schedule(3500)
  }

  /* ---------- the home page's pieces ---------- */

  var TREE_ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L16 8 H14 L18 14 H15 L19 20 H5 L9 14 H6 L10 8 H8 Z" fill="#15803d"/>' +
    '<rect x="10.8" y="20" width="2.4" height="3" fill="#92400e"/><circle cx="12" cy="2.6" r="1.8" fill="#fbbf24"/>' +
    '<circle cx="10" cy="11" r="1" fill="#ef4444"/><circle cx="14" cy="16" r="1" fill="#fbbf24"/><circle cx="9.5" cy="17" r="1" fill="#38bdf8"/></svg>'

  var GIFT_ICON =
    '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="2" fill="#fff" fill-opacity=".14" stroke="#fff" stroke-width="1.6"/>' +
    '<rect x="2" y="6.5" width="20" height="4" rx="1.4" fill="#fbbf24"/><rect x="10.8" y="6.5" width="2.4" height="14.5" fill="#fbbf24"/>' +
    '<path d="M12 6.5 C9 2 5 4 7.5 6.5 M12 6.5 C15 2 19 4 16.5 6.5" stroke="#fbbf24" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>'

  function bow(gold) {
    var main = gold ? '#f59e0b' : '#dc2626'
    var deep = gold ? '#b45309' : '#991b1b'
    return (
      '<svg class="xm-bow" viewBox="0 0 46 30" aria-hidden="true">' +
      '<path d="M23 15 C14 2 2 4 6 14 C8 20 16 19 23 15 Z" fill="' + main + '"/>' +
      '<path d="M23 15 C32 2 44 4 40 14 C38 20 30 19 23 15 Z" fill="' + main + '"/>' +
      '<path d="M23 15 C17 9 9 8 9 13" stroke="' + deep + '" stroke-width="1.4" fill="none"/>' +
      '<path d="M23 15 C29 9 37 8 37 13" stroke="' + deep + '" stroke-width="1.4" fill="none"/>' +
      '<path d="M21 16 L15 29 L19 27 L21 30 L23 17 Z M25 16 L31 29 L27 27 L25 30 L23 17 Z" fill="' + deep + '"/>' +
      '<circle cx="23" cy="15" r="4" fill="' + deep + '"/></svg>'
    )
  }

  function village() {
    var stars = ''
    var spots = [
      [60, 20], [140, 46], [230, 14], [320, 38], [410, 22], [470, 52], [560, 12], [640, 34],
      [720, 18], [800, 48], [880, 16], [960, 30], [1100, 22], [1160, 50], [30, 60], [520, 66],
      [760, 70], [1000, 64], [270, 70], [1180, 12]
    ]
    for (var i = 0; i < spots.length; i++) {
      stars +=
        '<circle class="xm-star" cx="' + spots[i][0] + '" cy="' + spots[i][1] + '" r="' + (i % 3 ? 1.2 : 1.8) +
        '" fill="#fff" style="animation-delay:' + ((i * 0.43) % 3).toFixed(2) + 's"/>'
    }
    function pine(x, y, s) {
      var lightsOn = ''
      var cols = ['#ef4444', '#fbbf24', '#38bdf8', '#f472b6']
      for (var k = 0; k < 4; k++) {
        lightsOn +=
          '<circle class="xm-star" cx="' + (x + (k % 2 ? 4 : -4) * s) + '" cy="' + (y - (8 + k * 7) * s) + '" r="' + 1.6 * s +
          '" fill="' + cols[k] + '" style="animation-delay:' + (k * 0.5) + 's"/>'
      }
      return (
        '<path d="M' + x + ' ' + (y - 40 * s) + ' L' + (x + 13 * s) + ' ' + (y - 18 * s) + ' L' + (x + 7 * s) + ' ' +
        (y - 18 * s) + ' L' + (x + 17 * s) + ' ' + y + ' L' + (x - 17 * s) + ' ' + y + ' L' + (x - 7 * s) + ' ' +
        (y - 18 * s) + ' L' + (x - 13 * s) + ' ' + (y - 18 * s) + ' Z" fill="#14532d"/>' +
        '<path d="M' + (x - 9 * s) + ' ' + (y - 21 * s) + ' Q' + x + ' ' + (y - 17 * s) + ' ' + (x + 9 * s) + ' ' + (y - 21 * s) +
        '" stroke="#fff" stroke-width="' + 2 * s + '" fill="none" opacity=".85"/>' +
        lightsOn +
        '<path d="M' + x + ' ' + (y - 44 * s) + ' l1.6 3.4 3.6.4-2.7 2.4.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.7-2.4 3.6-.4Z" fill="#fbbf24"/>'
      )
    }
    function house(x, y) {
      return (
        '<rect x="' + x + '" y="' + (y - 26) + '" width="40" height="26" fill="#7c2d12"/>' +
        '<path d="M' + (x - 5) + ' ' + (y - 24) + ' L' + (x + 20) + ' ' + (y - 44) + ' L' + (x + 45) + ' ' + (y - 24) + ' Z" fill="#450a0a"/>' +
        '<path d="M' + (x - 6) + ' ' + (y - 23) + ' L' + (x + 20) + ' ' + (y - 45) + ' L' + (x + 46) + ' ' + (y - 23) + '" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>' +
        '<rect class="xm-window" x="' + (x + 6) + '" y="' + (y - 18) + '" width="9" height="8" rx="1" fill="#fcd34d"/>' +
        '<rect class="xm-window" x="' + (x + 25) + '" y="' + (y - 18) + '" width="9" height="8" rx="1" fill="#fcd34d" style="animation-delay:1.7s"/>'
      )
    }
    var svg =
      '<svg viewBox="0 0 1200 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs><linearGradient id="xm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1f3a"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient>' +
      '<radialGradient id="xm-moon"><stop offset=".55" stop-color="#fef3c7"/><stop offset="1" stop-color="#fef3c7" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="1200" height="170" fill="url(#xm-sky)"/>' + stars +
      '<circle cx="1060" cy="44" r="34" fill="url(#xm-moon)" opacity=".5"/><circle cx="1060" cy="44" r="15" fill="#fef3c7"/>' +
      '<path d="M0 128 Q160 92 330 120 T690 112 T1010 118 T1200 104 V170 H0 Z" fill="#c7d7f2"/>' +
      pine(120, 132, 1) + pine(170, 140, 0.8) + house(260, 142) + pine(420, 138, 1.1) + pine(462, 146, 0.75) +
      house(560, 148) + pine(700, 140, 1) + pine(990, 136, 1.05) + house(1060, 146) + pine(1150, 142, 0.85) +
      '<path d="M0 150 Q210 126 420 146 T840 142 T1200 136 V170 H0 Z" fill="#f8fbff"/>' +
      '</svg>'
    var band = el('div', 'xm-village', svg)
    band.setAttribute('aria-hidden', 'true')
    var text = el('div', 'xm-village-text', 'Happy holidays from everyone at SAGE<span>Good luck with every interview in the new year.</span>')
    band.appendChild(text)
    return band
  }

  function greeting() {
    var root = el('div', 'xm-pop')
    root.hidden = true
    root.innerHTML =
      '<div class="xm-dialog" role="dialog" aria-modal="true" aria-labelledby="xm-title" tabindex="-1">' +
      '<button class="xm-close" type="button" aria-label="Close">&times;</button>' +
      globeSvg() +
      '<p class="xm-eyebrow">Merry Christmas</p>' +
      '<h2 id="xm-title">Interviews don’t stop<br /><span>for the holidays.</span></h2>' +
      '<p>Neither does SAGE. Hours never expire, so buy them now and keep them ready for January’s interviews.</p>' +
      '<div class="xm-count" aria-live="off"></div><div class="xm-count-label"></div>' +
      '<div class="xm-actions"><a class="btn btn-primary" href="#pricing">See the hour packs</a>' +
      '<button class="btn btn-ghost" type="button" data-later>Maybe later</button></div>' +
      '</div>'
    document.body.appendChild(root)

    var dialog = root.querySelector('.xm-dialog')
    var before = null
    function onKey(e) {
      if (e.key === 'Escape') close()
    }
    function open() {
      before = document.activeElement
      root.hidden = false
      document.documentElement.style.overflow = 'hidden'
      document.addEventListener('keydown', onKey)
      dialog.focus()
      try {
        sessionStorage.setItem('sage-xm-seen', '1')
      } catch (e) {}
    }
    function close() {
      root.hidden = true
      document.documentElement.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      if (before && before.focus) before.focus()
    }
    root.querySelector('.xm-close').addEventListener('click', close)
    root.querySelector('[data-later]').addEventListener('click', close)
    root.querySelector('.btn-primary').addEventListener('click', close)
    root.addEventListener('click', function (e) {
      if (e.target === root) close()
    })

    // Christmas Day by the visitor's clock, then New Year's Day.
    var box = root.querySelector('.xm-count')
    var label = root.querySelector('.xm-count-label')
    function tick() {
      var t = new Date()
      var year = t.getMonth() === 0 ? t.getFullYear() - 1 : t.getFullYear()
      var xmas = new Date(year, 11, 25)
      var ny = new Date(year + 1, 0, 1)
      var goal = t < xmas ? xmas : ny
      var left = goal - t
      if (left <= 0 || (t >= xmas && t < new Date(year, 11, 26))) {
        box.innerHTML = ''
        label.textContent = t < ny ? 'Merry Christmas! 🎄' : 'Happy New Year! 🎆'
        return
      }
      var mins = Math.floor(left / 60000)
      var parts = [
        [Math.floor(mins / 1440), 'days'],
        [Math.floor((mins % 1440) / 60), 'hours'],
        [mins % 60, 'mins']
      ]
      box.innerHTML = parts
        .map(function (p) {
          return '<div><b>' + (p[0] < 10 ? '0' : '') + p[0] + '</b><span>' + p[1] + '</span></div>'
        })
        .join('')
      label.textContent = goal === xmas ? 'until Christmas' : 'until the new year'
    }
    tick()
    setInterval(tick, 30000)

    var seen = false
    try {
      seen = sessionStorage.getItem('sage-xm-seen') === '1'
    } catch (e) {}
    var asked = location.hash === '#christmas'
    // A beat after arrival, so the page is seen before it is covered.
    if (asked || !seen) setTimeout(open, asked ? 0 : 1400)
  }

  function globeSvg() {
    var flakes = ''
    for (var i = 0; i < 14; i++) {
      flakes +=
        '<circle cx="' + (24 + ((i * 37) % 72)) + '" cy="' + (20 + ((i * 23) % 40)) + '" r="' + (i % 3 ? 1.3 : 2) +
        '" fill="#fff" style="animation-duration:' + (3 + (i % 4)) + 's;animation-delay:-' + ((i * 0.7) % 4).toFixed(1) + 's"/>'
    }
    return (
      '<svg class="xm-globe" viewBox="0 0 120 130" aria-hidden="true">' +
      '<defs><radialGradient id="xm-glass" cx=".4" cy=".35"><stop offset="0" stop-color="#f0f9ff"/><stop offset=".75" stop-color="#bae6fd"/><stop offset="1" stop-color="#7dd3fc"/></radialGradient>' +
      '<clipPath id="xm-dome"><circle cx="60" cy="56" r="46"/></clipPath></defs>' +
      '<path d="M22 100 L98 100 L106 124 Q60 132 14 124 Z" fill="#991b1b"/>' +
      '<rect x="16" y="108" width="88" height="5" fill="#fbbf24"/>' +
      '<circle cx="60" cy="56" r="47" fill="url(#xm-glass)"/>' +
      '<g clip-path="url(#xm-dome)">' +
      '<ellipse cx="60" cy="100" rx="56" ry="18" fill="#fff"/>' +
      '<path d="M60 26 L74 50 H68 L80 72 H72 L84 92 H36 L48 72 H40 L52 50 H46 Z" fill="#15803d"/>' +
      '<rect x="56" y="92" width="8" height="8" fill="#92400e"/>' +
      '<circle cx="54" cy="58" r="2.2" fill="#ef4444"/><circle cx="68" cy="68" r="2.2" fill="#fbbf24"/><circle cx="50" cy="80" r="2.2" fill="#38bdf8"/><circle cx="70" cy="84" r="2.2" fill="#f472b6"/>' +
      '<path d="M60 18 l3 6 6.6.8-4.9 4.4 1.4 6.5-6.1-3.5-6.1 3.5 1.4-6.5-4.9-4.4 6.6-.8Z" fill="#fbbf24"/>' +
      '<g class="xm-globe-snow">' + flakes + '</g></g>' +
      '<path d="M30 32 Q40 16 58 12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".7"/>' +
      '<circle cx="60" cy="56" r="47" fill="none" stroke="#e0f2fe" stroke-width="2"/>' +
      '</svg>'
    )
  }

  function homePage() {
    // A greeting above the version pill
    var hero = document.querySelector('.hero')
    var pill = hero && hero.querySelector('.pill')
    if (pill) {
      var chip = el('div', 'xm-chip', TREE_ICON + '<span>Merry Christmas from SAGE</span>')
      pill.parentNode.insertBefore(chip, pill)
    }

    // A garland across the top of the screenshot
    var shot = document.querySelector('.hero-shot')
    if (shot) {
      var garland = lights(shot, 46)
      garland.className = 'xm-lights xm-garland'
    }

    // Every pack wrapped like a present
    ;[].forEach.call(document.querySelectorAll('.tier'), function (tier) {
      var gold = tier.classList.contains('featured')
      tier.insertAdjacentHTML('afterbegin', '<span class="xm-ribbon-edge" aria-hidden="true"></span>' + bow(gold))
    })

    // A banner above the packs
    var tiers = document.querySelector('#pricing .tiers')
    if (tiers) {
      var banner = el(
        'div',
        'xm-banner',
        GIFT_ICON +
          '<span><b>Holiday hours.</b> Hours never expire — pick some up now and keep them ready for your January interviews.</span>'
      )
      tiers.parentNode.insertBefore(banner, tiers)
    }

    // A snowy night above the footer
    var footer = document.querySelector('footer')
    if (footer) footer.insertBefore(village(), footer.firstChild)

    greeting()
  }

  /* ---------- put it all up ---------- */

  // The lights on the header and the hat on every mark. Idempotent, so it can
  // run again whenever the page changes: the Resume Tailor is a React app, and
  // a re-render of its header throws away anything it did not draw itself.
  function decorate() {
    var header = document.querySelector('header')
    if (header && !header.querySelector(':scope > .xm-lights')) {
      if (getComputedStyle(header).position === 'static') header.style.position = 'relative'
      lights(header, 38)
    }
    ;[].forEach.call(document.querySelectorAll('.sage-mark'), function (mark) {
      if (!mark.querySelector('.xm-hat')) mark.insertAdjacentHTML('afterbegin', HAT)
    })
  }

  ready(function () {
    decorate()
    var pending = false
    new MutationObserver(function () {
      if (pending) return
      pending = true
      requestAnimationFrame(function () {
        pending = false
        decorate()
      })
    }).observe(document.body, { childList: true, subtree: true })
    if (isHome) homePage()

    if (reduceMotion) return
    snow = startSnow()
    if (isHome) sleigh()

    // A click anywhere bursts into sparkles - except on things that type.
    document.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('input, textarea, select')) return
      snow.burst(e.clientX, e.clientY)
    })

    // Type "letitsnow" anywhere on the page.
    var typed = ''
    document.addEventListener('keydown', function (e) {
      if (e.target.closest && e.target.closest('input, textarea, select')) return
      if (!e.key || e.key.length !== 1) return
      typed = (typed + e.key.toLowerCase()).slice(-9)
      if (typed === 'letitsnow') {
        typed = ''
        snow.blizzard(12000)
        toast('Let it snow! ❄')
      }
    })
  })
})()

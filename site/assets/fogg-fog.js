/* Fogg landing page: the fog banner, and three small enhancements (copy, demo tabs, menu).
   No dependencies and no network. The page reads and works with this file missing. */
(function () {
  'use strict'

  /* ------------------------------------------------------------------ the fog banner
     Ray-marched on the GPU in white light only: a stream of silk-threaded mist that comes in at the left edge of the
     screen, parts round a bead of dark glass in the middle and leaves at the right edge. The stream is carried by the
     flow of an ideal fluid round a sphere, so every thread bends round the bead and none passes through it; the
     vapour that meets it head on spreads into a thin skin over the glass, which is what lights its limb. The view
     widens with the screen and the stream has no ends, so it always reaches both edges. Decorative only; hidden
     without WebGL.

     window.__foggFogRenderAt(seconds, { pointer: [x, y] }) draws one exact frame and stops the banner's own clock,
     so a frame-by-frame video capture can drive it. window.__foggFogRelease() hands the clock back. */

  var VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'

  // units: the bead's radius is 1; the view looks along +z, the stream runs along x
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform vec3 uPtr;', // the pointer in bead units from the centre, and how present it is (0..1)

    'const float ZC = 0.25;', // the stream runs a little behind the bead
    'const float WZ = 1.0;', // its depth
    'const float STEPS = 30.0;',

    'float hash(vec3 p) {',
    '  p = fract(p * 0.1031);',
    '  p += dot(p, p.zyx + 31.32);',
    '  return fract((p.x + p.y) * p.z);',
    '}',
    'float noise(vec3 p) {',
    '  vec3 i = floor(p);',
    '  vec3 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  vec2 e = vec2(1.0, 0.0);',
    '  return mix(',
    '    mix(mix(hash(i), hash(i + e.xyy), f.x), mix(hash(i + e.yxy), hash(i + e.xxy), f.x), f.y),',
    '    mix(mix(hash(i + e.yyx), hash(i + e.xyx), f.x), mix(hash(i + e.yxx), hash(i + e.xxx), f.x), f.y),',
    '    f.z);',
    '}',

    // half the height of the stream before it meets the bead: it opens out toward the screen edges
    'float width(float x) { return 0.30 * (1.0 + abs(x) / 9.0); }',
    // the stream wanders a little up and down on its way in and out, and lies still where it meets the bead
    'float wander(float x, float t) {',
    '  return (0.16 * sin(x * 0.31 - t * 0.22) + 0.07 * sin(x * 0.83 + t * 0.31)) * smoothstep(1.6, 6.0, abs(x));',
    '}',

    // how much light the vapour at p gives off, per unit of depth. With body 1 the bead stands in the stream and the
    // vapour flows round it; with body 0 the stream runs straight, as it is seen through the glass.
    'float fog(vec3 p, float t, float body) {',
    '  p.y -= wander(p.x, t);',
    // the flow of an ideal fluid round a body keeps each thread on its own stream surface: k says how far from the
    // axis this point was before the bead pushed it aside. The body is drawn out along the line of sight, so the
    // whole depth of the stream parts over and under the bead and none of it crosses the glass.
    '  vec3 b = vec3(p.xy, p.z * 0.22) / 1.06;', // a hair wider than the glass, so its edge stands clear
    '  float r2 = dot(b, b);',
    '  if (body > 0.5 && r2 < 1.0) return 0.0;',
    '  float r3 = max(r2 * sqrt(r2), 1.0);',
    '  float k = mix(1.0, pow(1.0 - 1.0 / r3, 1.5), body);',
    '  float u = p.x * (1.0 + body * 0.5 / r3);',
    '  float W = width(p.x);',
    '  vec2 q = vec2(p.y * k / W, (p.z * k - ZC) / WZ);',
    '  float d2 = dot(q, q);',
    '  if (d2 > 7.0) return 0.0;',
    // threads are thin in height and broad in depth, so each reads as a line and a ray crosses it over several
    // steps. They weave as they flow, left to right.
    '  float y = q.x + 0.3 * sin(u * 0.55 + q.y * 0.25 - t * 0.5);',
    '  vec3 s = vec3(u * 0.30 - t * 0.26, y * 2.3, q.y * 0.36);',
    '  float n = noise(s) * 0.68 + noise(s * vec3(2.3, 2.7, 1.0) + 5.3) * 0.32;',
    '  float silk = pow(1.0 - abs(2.0 * n - 1.0), 8.0);',
    // hard against the glass the threads are drawn out too fine to show, and melt into plain vapour
    '  silk *= smoothstep(0.015, 0.14, k);',
    // the mist the silk runs through: a wider, slower bank, worn into wisps
    '  float m = noise(vec3(u * 0.20 - t * 0.11, q.x * 0.9 + t * 0.03, q.y * 0.8 + 3.7));',
    '  float mist = 0.30 * exp(-d2 * 0.34) * m * m * m * smoothstep(7.0, 3.5, d2);',
    // where it is pressed thin against the glass it gives less light, or the bead would wear a white collar
    '  float thin = 0.2 + 0.8 * smoothstep(0.0, 0.45, k);',
    '  return thin * (exp(-d2) * (0.04 + 2.6 * silk) + 0.5 * exp(-d2 * 14.0) + mist) / (W * 3.1);',
    '}',

    // the mist held inside the glass: slow ribbons that turn round the bead's upright axis and breathe
    'float inner(vec3 p, float t, float breath) {',
    '  float r = length(p);',
    '  float a = t * 0.11;',
    '  vec3 w = vec3(p.x * cos(a) - p.z * sin(a), p.y, p.x * sin(a) + p.z * cos(a));',
    '  w.y += 0.22 * sin(w.x * 2.1 + t * 0.19);',
    '  float n = noise(w * 1.55 + vec3(11.0, t * 0.05, 4.0));',
    '  float ribbon = pow(1.0 - abs(2.0 * n - 1.0), 4.0);',
    '  vec3 c = p - vec3(uPtr.xy * 0.22 * uPtr.z, 0.0);', // its light leans a little toward the pointer
    '  float heart = exp(-dot(c, c) * 3.2);',
    '  return smoothstep(0.98, 0.4, r) * (0.20 * ribbon + 0.14 * heart) * (0.55 + 0.45 * breath);',
    '}',

    'void main() {',
    '  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;',
    // half the view height in bead radii; narrow screens zoom out so some stream shows on either side
    '  float H = max(1.86, 3.9 * uRes.y / uRes.x);',
    '  p *= 2.0 * H;',
    '  float t = uTime;',
    '  float rho = length(p);',
    '  float jit = hash(vec3(gl_FragCoord.xy, 7.0));',
    '  float breath = 0.5 + 0.5 * sin(t * 1.05);',

    '  float light = 0.0;',
    '  float T = 1.0;', // how much of what lies further along still shows
    '  float W = width(p.x);',
    '  float bulge = 1.0 - smoothstep(0.0, 2.8, abs(p.x));',
    // only rays that can meet the stream are marched
    '  if (abs(p.y - wander(p.x, t)) < 2.7 * W + 1.5 * bulge) {',
    '    float dz = 5.6 / STEPS;',
    '    for (float i = 0.0; i < STEPS; i++) {',
    '      float e = fog(vec3(p, -2.6 + (i + jit) * dz), t, 1.0) * dz;',
    '      light += T * e * 0.7;',
    '      T *= exp(-e * 0.3);',
    '      if (T < 0.01) break;',
    '    }',
    '  }',
    // the bead stands in front of the vapour that slips round behind it
    '  float open = smoothstep(1.0, 1.05, rho);',
    '  light *= open;',
    '  T = mix(1.0, T, open);',

    // through the glass: the bead is a lens, so it holds a small picture of the stream behind it, upside down and
    // drawn out toward the limb, dimmed by the dark glass. Over it, the bead's own mist.
    '  if (rho < 1.0) {',
    '    float c = sqrt(1.0 - rho * rho);',
    '    vec2 l = -p * 1.3 / (c + 0.3);',
    '    float seen = 0.0;',
    '    float own = 0.0;',
    '    for (float i = 0.0; i < 9.0; i++) {',
    '      float f = (i + 0.5) / 9.0;',
    '      seen += fog(vec3(l, -1.6 + 3.8 * f), t, 0.0);',
    '      own += inner(vec3(p, (2.0 * f - 1.0) * c), t, breath);',
    '    }',
    '    light += T * (0.30 * (0.35 + 0.65 * c) * seen * 3.8 / 9.0 + own * 2.0 * c / 9.0);',
    '  }',

    // the bead's edge: a hairline of light on the limb, a fainter one just inside it where the glass ends, and a
    // soft glow outside. Drawn from the exact distance to the edge, so it stays smooth at any size.
    '  float px = 2.0 * H / uRes.y;', // one pixel, in bead radii
    '  float d = rho - 1.0;',
    '  float sharp = 0.55 / max(px, 0.004);',
    '  float lean = 1.0 + 0.22 * uPtr.z * dot(normalize(p + 1e-4), normalize(uPtr.xy + 1e-4));',
    '  float rim = exp(-abs(d) * sharp) * (0.80 + 0.20 * breath) * lean;',
    '  float wall = 0.26 * exp(-abs(d + 0.085) * sharp * 0.8);',
    '  float halo = 0.16 * exp(-max(d, 0.0) * 5.5) * step(0.0, d) + 0.10 * exp(-abs(d) * 14.0);',
    '  float veil = mix(1.0, T, 0.45);',
    '  light += veil * (1.6 * rim + wall + halo * (0.8 + 0.2 * breath));',

    '  float alpha = 1.0 - exp(-light * 1.4);',
    '  alpha = clamp(alpha + (jit - 0.5) / 255.0, 0.0, 1.0);',
    // the limb splits the light a very little, as a prism does: a whisper of colour on either side of the hairline,
    // turning slowly round the bead
    '  float th = atan(p.y, p.x);',
    '  vec3 hue = 0.5 + 0.5 * cos(th + t * 0.12 + vec3(0.0, 2.094, 4.189));',
    '  float side = smoothstep(-1.0, 1.0, d * sharp * 0.5);',
    '  vec3 tint = mix(hue, hue.gbr, side);',
    '  float fringe = veil * 0.30 * exp(-abs(d) * sharp * 0.32) * (0.55 + 0.45 * cos(th * 2.0 - t * 0.2));',
    '  float fa = (1.0 - alpha) * fringe;',
    '  gl_FragColor = vec4(vec3(alpha) + fa * tint, alpha + fa);',
    '}',
  ].join('\n')

  function fogBanner(canvas) {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    var still = reduced.matches
    var external = false // a capture is driving the clock through __foggFogRenderAt
    var time = 41.5 // seconds into the animation; a still picture shows this moment
    var gl = null
    var uRes = null
    var uTime = null
    var uPtr = null
    var frame = 0
    var visible = true
    var maxScale = Math.min(window.devicePixelRatio || 1, 1.5)
    var scale = maxScale
    var t0 = performance.now() - time * 1000
    var last = 0
    var slow = 0
    // the pointer, eased: where it is heading and where the picture has it now
    var aim = [0, 0, 0]
    var ptr = [0, 0, 0]

    function setup() {
      gl = canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' })
      if (!gl) return false
      // WebGL without a GPU (a software renderer, as in headless browsers) would take a whole CPU core even when each
      // frame looks fast enough, so it gets one still picture. Chrome and Safari name the renderer only through the
      // debug extension.
      var info = gl.getExtension('WEBGL_debug_renderer_info')
      var name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
      if (/swiftshader|llvmpipe|softpipe|software/i.test(name)) {
        still = true
        scale = 1
      }
      function shader(type, src) {
        var s = gl.createShader(type)
        gl.shaderSource(s, src)
        gl.compileShader(s)
        return s
      }
      var prog = gl.createProgram()
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
      gl.bindAttribLocation(prog, 0, 'a')
      gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false
      gl.useProgram(prog)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      uRes = gl.getUniformLocation(prog, 'uRes')
      uTime = gl.getUniformLocation(prog, 'uTime')
      uPtr = gl.getUniformLocation(prog, 'uPtr')
      return true
    }

    function draw() {
      if (!gl || gl.isContextLost()) return
      var w = Math.max(1, Math.round(canvas.clientWidth * scale))
      var h = Math.max(1, Math.round(canvas.clientHeight * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.uniform2f(uRes, w, h)
      gl.uniform1f(uTime, time)
      gl.uniform3f(uPtr, ptr[0], ptr[1], ptr[2])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    function tick(now) {
      frame = 0
      if (external) return
      // a slow GPU gets fewer pixels, and one too slow even at half size gets a still picture
      if (last) {
        var dt = now - last
        slow = dt > 24 ? slow + (dt > 100 ? 4 : 1) : Math.max(0, slow - 1)
        if (slow >= 12) {
          slow = 0
          if (scale > 0.5) scale = Math.max(0.5, scale * 0.7)
          else still = true
        }
      }
      last = now
      if (!still) {
        time = (now - t0) / 1000
        for (var i = 0; i < 3; i++) ptr[i] += (aim[i] - ptr[i]) * 0.045
      }
      draw()
      if (visible && !still) frame = requestAnimationFrame(tick)
    }
    function start() {
      if (frame || external) return
      last = 0
      frame = requestAnimationFrame(tick)
    }
    function refresh() {
      if (external || still) draw()
      else start()
    }

    if (!setup()) {
      canvas.hidden = true
      return
    }
    // its first call, right away, draws the first frame; a still picture is drawn again only when the size changes
    var resized = new ResizeObserver(refresh)
    resized.observe(canvas)
    // stop drawing while the banner is scrolled out of view
    var seen = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting
      if (visible && !still) start()
    })
    seen.observe(canvas)
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault()
    })
    canvas.addEventListener('webglcontextrestored', function () {
      if (setup()) refresh()
    })
    reduced.addEventListener('change', function () {
      if (reduced.matches) still = true
    })

    // the pointer, in bead radii from the middle of the banner; it lets go when the pointer leaves the page
    function unit() {
      var h = canvas.clientHeight || 1
      return h / (2 * Math.max(1.86, (3.9 * h) / (canvas.clientWidth || 1)))
    }
    window.addEventListener(
      'pointermove',
      function (e) {
        if (e.pointerType === 'touch') return
        var box = canvas.getBoundingClientRect()
        var u = unit()
        var x = (e.clientX - box.left - box.width / 2) / u
        var y = (box.top + box.height / 2 - e.clientY) / u
        var near = Math.max(0, 1 - Math.hypot(x, y) / 9)
        aim = [x, y, near]
      },
      { passive: true },
    )
    document.documentElement.addEventListener('pointerleave', function () {
      aim = [aim[0], aim[1], 0]
    })

    window.__foggFogRenderAt = function (seconds, opts) {
      external = true
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      scale = (opts && opts.scale) || 1
      time = seconds
      var at = opts && opts.pointer
      ptr = at ? [at[0], at[1], at.length > 2 ? at[2] : 1] : [0, 0, 0]
      draw()
    }
    window.__foggFogRelease = function () {
      external = false
      scale = maxScale
      t0 = performance.now() - time * 1000
      refresh()
    }
  }

  var canvas = document.querySelector('canvas.fog')
  if (canvas) {
    try {
      fogBanner(canvas)
    } catch (e) {
      canvas.hidden = true
    }
  }

  /* ------------------------------------------------------------------ copy the install command */
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    var label = btn.querySelector('[data-copy-label]') || btn
    var idle = label.textContent
    var timer = 0
    function text() {
      var from = document.querySelector(btn.getAttribute('data-copy'))
      return from ? from.textContent.trim() : ''
    }
    function done() {
      btn.setAttribute('data-copied', '')
      label.textContent = btn.getAttribute('data-copied-label') || 'Copied'
      clearTimeout(timer)
      timer = setTimeout(function () {
        btn.removeAttribute('data-copied')
        label.textContent = idle
      }, 1800)
    }
    // browsers without the clipboard API, and pages not served over https
    function fallback() {
      var area = document.createElement('textarea')
      area.value = text()
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
      document.body.appendChild(area)
      area.select()
      var ok = false
      try {
        ok = document.execCommand('copy')
      } catch (e) {}
      document.body.removeChild(area)
      if (ok) done()
    }
    btn.hidden = false
    btn.addEventListener('click', function () {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text()).then(done, fallback)
      else fallback()
    })
  })

  /* ------------------------------------------------------------------ demo switcher
     Without this script both pictures show, one under the other, and the tab buttons stay hidden. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-tabs]'), function (list) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'))
    function select(tab, focus) {
      tabs.forEach(function (other) {
        var on = other === tab
        other.setAttribute('aria-selected', on ? 'true' : 'false')
        other.tabIndex = on ? 0 : -1
        var panel = document.getElementById(other.getAttribute('aria-controls'))
        if (panel) panel.hidden = !on
      })
      if (focus) tab.focus()
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        select(tab, false)
      })
      tab.addEventListener('keydown', function (e) {
        var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!step) return
        e.preventDefault()
        select(tabs[(i + step + tabs.length) % tabs.length], true)
      })
    })
    list.hidden = false
    select(tabs[0], false)
  })

  /* ------------------------------------------------------------------ the phone menu closes after a choice */
  var menu = document.querySelector('.menu')
  if (menu) {
    menu.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) menu.removeAttribute('open')
    })
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.hasAttribute('open')) {
        menu.removeAttribute('open')
        var s = menu.querySelector('summary')
        if (s) s.focus()
      }
    })
  }
})()

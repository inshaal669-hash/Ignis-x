/* Original line-and-light illustrations of a Belta-inspired three-box sedan.
   These are drawings, not a scan or model of any particular car. */
'use strict';
(function (IX) {
  const PAINT = {
    silver: ['#E9EEF4', '#8D9BAA', '#2B343F'],
    pearl: ['#FFFFFF', '#C9CFD6', '#59616B'],
    black: ['#4A525C', '#181C22', '#05070A'],
    blue: ['#8FB8E0', '#2F5A86', '#0E2033'],
    red: ['#E08A84', '#8E2B2B', '#2A0C0E'],
    graphite: ['#9BA4AE', '#4B535D', '#171C22']
  };
  IX.PAINTS = Object.keys(PAINT);
  let uid = 0;

  function paintDefs(id, color) {
    const [hi, mid, lo] = PAINT[color] || PAINT.silver;
    return `<linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${hi}"/><stop offset=".34" stop-color="${mid}"/>
        <stop offset=".52" stop-color="${hi}" stop-opacity=".92"/><stop offset=".58" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/>
      </linearGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#2A3A4D"/><stop offset=".45" stop-color="#0B1119"/><stop offset=".55" stop-color="#1A2634"/><stop offset="1" stop-color="#080C12"/>
      </linearGradient>
      <radialGradient id="${id}f"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}l"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="var(--accent)" stop-opacity=".5"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></radialGradient>`;
  }

  function wheel(cx, cy) {
    let spokes = '';
    for (let i = 0; i < 5; i++) {
      spokes += `<g transform="rotate(${i * 72 + 8} ${cx} ${cy})"><path d="M${cx - 9} ${cy - 13}L${cx - 5} ${cy - 46}H${cx + 5}L${cx + 9} ${cy - 13}Z" fill="#AEB9C5"/></g>`;
    }
    return `<circle cx="${cx}" cy="${cy}" r="74" fill="#05070A" stroke="#1E2732" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="63" fill="none" stroke="#161D26" stroke-width="6"/>
      <circle cx="${cx}" cy="${cy}" r="50" fill="#10161E" stroke="#C3CDD8" stroke-width="4"/>
      ${spokes}<circle cx="${cx}" cy="${cy}" r="15" fill="#6D7987" stroke="#D5DEE8" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="4" fill="#0B1016"/>`;
  }

  function side(color) {
    const id = 'c' + (++uid);
    const body = 'M14 318 C8 292 10 262 22 240 C34 222 62 212 100 206 C158 196 228 190 290 184 ' +
      'C344 138 404 82 462 56 C512 36 570 32 626 35 C690 38 738 52 778 78 C818 104 852 136 884 156 ' +
      'C942 154 1000 156 1046 164 C1062 170 1068 186 1070 210 L1078 262 C1080 292 1074 318 1058 332 ' +
      'C1040 344 1000 346 946 346 C944 296 906 244 857 244 C808 244 770 292 768 348 ' +
      'L309 348 C307 292 269 244 220 244 C171 244 133 292 131 346 C92 346 46 344 28 336 Z';
    const glass = 'M318 184 C366 142 420 90 468 68 C516 48 574 45 626 47 C684 50 728 62 766 88 C790 104 812 128 826 150 ' +
      'C806 162 780 166 740 167 C600 170 440 176 318 184 Z';
    return `<svg class="car car-side" viewBox="0 0 1090 440" role="img" aria-label="Illustration of a Belta-inspired sedan, side view">
    <defs>${paintDefs(id, color)}<clipPath id="${id}c"><path d="${body}"/></clipPath></defs>
    <ellipse cx="545" cy="400" rx="560" ry="30" fill="url(#${id}f)"/>
    <ellipse cx="540" cy="398" rx="470" ry="8" fill="#000" opacity=".65"/>
    <path d="M140 346C142 286 176 238 220 238S298 286 300 348ZM777 348C779 286 813 238 857 238S935 286 937 346Z" fill="#030406"/>
    <path class="car-body" d="${body}" fill="url(#${id}b)"/>
    <g clip-path="url(#${id}c)">
      <path d="M0 318 C200 308 800 308 1090 300 V360 H0Z" fill="#05070A" opacity=".55"/>
      <path d="M30 250 C260 222 700 214 1066 200" fill="none" stroke="#fff" stroke-width="2.500" opacity=".55"/>
      <path d="M30 254 C260 227 700 219 1066 205" fill="none" stroke="#000" stroke-width="5" opacity=".28"/>
      <path d="M296 312 C420 304 640 302 780 300" fill="none" stroke="#fff" stroke-width="2" opacity=".28"/>
      <rect class="car-sweep" x="-260" y="0" width="150" height="440" fill="#fff" opacity=".16" transform="skewX(-22)"/>
    </g>
    <path d="${glass}" fill="url(#${id}g)" stroke="#05080C" stroke-width="7" stroke-linejoin="round"/>
    <path d="${glass}" fill="none" stroke="#C8D3DF" stroke-width="1.500" opacity=".7"/>
    <path d="M568 49 L578 171" stroke="#05080C" stroke-width="13"/>
    <path d="M746 76 L734 167" stroke="#05080C" stroke-width="6"/>
    <path d="M326 188 C318 232 314 286 322 322 M578 174 C584 220 584 282 576 322 M748 168 C766 196 772 236 768 270" fill="none" stroke="#05080C" stroke-width="2" opacity=".65"/>
    <path d="M500 214 h44 M688 208 h44" stroke="#E9F0F7" stroke-width="6" stroke-linecap="round" opacity=".75"/>
    <path d="M318 178 C318 160 336 154 362 156 C378 158 384 166 382 176 C362 182 340 184 318 178Z" fill="url(#${id}b)" stroke="#05080C" stroke-width="2"/>
    <path d="M24 238 C48 220 92 212 142 208 C130 226 100 238 56 242 C42 244 30 243 24 238Z" fill="#DDEBFA" stroke="#05080C" stroke-width="3"/>
    <path d="M36 236 C60 224 90 218 124 215" stroke="#fff" stroke-width="3" fill="none"/>
    <circle class="car-glow" cx="58" cy="230" r="54" fill="url(#${id}l)"/>
    <path d="M986 160 C1018 162 1046 166 1056 174 C1064 188 1066 204 1068 222 C1042 224 1018 218 1006 206 C996 194 990 178 986 160Z" fill="#B5262E" stroke="#05080C" stroke-width="3"/>
    <path d="M998 170 C1024 174 1044 180 1056 192" stroke="#FF9A9A" stroke-width="3" fill="none"/>
    <path d="M16 292 C34 288 62 290 82 298 L90 322 C62 328 36 326 20 318Z" fill="#06090D"/>
    ${wheel(220, 326)}${wheel(857, 326)}
    <path class="car-rim" d="M22 240 C34 222 62 212 100 206 C158 196 228 190 290 184 C344 138 404 82 462 56 C512 36 570 32 626 35 C690 38 738 52 778 78 C818 104 852 136 884 156 C942 154 1000 156 1046 164" fill="none" stroke="var(--accent)" stroke-width="2.500" opacity=".85" pathLength="1"/>
    </svg>`;
  }

  function front(color) {
    const id = 'c' + (++uid);
    /* one half is drawn, then mirrored */
    const half = `
      <path d="M300 74 C248 75 190 82 170 96 C150 118 128 160 112 192 C90 200 72 214 64 236 C54 264 52 312 56 352 C58 372 66 380 84 382 L300 386 Z" fill="url(#${id}b)"/>
      <path d="M118 196 C180 186 240 184 300 184" fill="none" stroke="#05080C" stroke-width="3" opacity=".6"/>
      <path d="M140 196 C176 214 206 244 220 268" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/>
      <path d="M112 192 C92 186 62 188 52 200 C50 212 60 218 74 218 C90 214 106 206 112 192Z" fill="url(#${id}b)" stroke="#05080C" stroke-width="2"/>
      <path d="M68 238 C100 232 146 244 196 272 C184 288 160 294 130 292 C100 288 78 272 68 238Z" fill="#DDEBFA" stroke="#05080C" stroke-width="3"/>
      <path d="M80 244 C112 244 146 254 180 272" fill="none" stroke="#fff" stroke-width="3"/>
      <circle cx="132" cy="268" r="13" fill="#8FA9C4" stroke="#fff" stroke-width="2"/>
      <circle class="car-glow" cx="132" cy="268" r="62" fill="url(#${id}l)"/>
      <path d="M76 330 C96 328 118 332 130 340 L136 356 C114 360 92 356 80 346Z" fill="#090D13" stroke="#6E7B89" stroke-width="1.500"/>
      <path d="M300 74 C248 75 190 82 170 96 C150 118 128 160 112 192 C90 200 72 214 64 236" fill="none" stroke="var(--accent)" stroke-width="2.500" opacity=".85"/>`;
    return `<svg class="car car-front" viewBox="0 0 600 450" role="img" aria-label="Illustration of a Belta-inspired sedan, front view">
    <defs>${paintDefs(id, color)}</defs>
    <ellipse cx="300" cy="412" rx="310" ry="30" fill="url(#${id}f)"/>
    <ellipse cx="300" cy="411" rx="250" ry="8" fill="#000" opacity=".65"/>
    <rect x="68" y="340" width="70" height="68" rx="16" fill="#05070A" stroke="#1E2732" stroke-width="2"/>
    <rect x="462" y="340" width="70" height="68" rx="16" fill="#05070A" stroke="#1E2732" stroke-width="2"/>
    ${half}<g transform="translate(600 0) scale(-1 1)">${half}</g>
    <path d="M300 90C246 91 196 98 182 108C164 128 144 162 130 190C180 182 240 178 300 178S420 182 470 190C456 162 436 128 418 108C404 98 354 91 300 90Z" fill="url(#${id}g)" stroke="#05080C" stroke-width="5" stroke-linejoin="round"/>
    <path d="M208 274H392L378 298H222Z" fill="#070A0F" stroke="#AEBBC9" stroke-width="2"/>
    <path d="M150 324C190 318 410 318 450 324C446 338 438 352 428 362H172C162 352 154 338 150 324Z" fill="#05070A" stroke="#1E2732" stroke-width="2"/>
    <path d="M170 338H430M180 350H420" stroke="#27313D" stroke-width="3"/>
    <ellipse cx="300" cy="247" rx="19" ry="13" fill="none" stroke="#DCE5EF" stroke-width="2"/>
    <text x="300" y="252" text-anchor="middle" font-size="14" fill="#DCE5EF" font-family="Inter, sans-serif" font-weight="600">X</text>
    <rect x="256" y="300" width="88" height="24" rx="3" fill="#E8EDF2"/>
    <text x="300" y="317" text-anchor="middle" font-size="13" letter-spacing="1.500" fill="#10151C" font-family="Inter, sans-serif" font-weight="600">IGNIS X</text>
    </svg>`;
  }

  IX.carArt = (view, color) => (view === 'front' ? front : side)(color || IX.settings.carColor);
})(window.IX);

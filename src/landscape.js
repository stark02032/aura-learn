// Layered vector landscape for the study desk.
function scenery() {
  let seed = 241;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function pine(x, y, h, fill) {
    let p = "M0 0";
    for (let s = 1; s >= -1; s -= 2) {
      if (s < 0) p += "L0 100M0 0";
      for (let k = 1; k < 13; k++) {
        let w = (k + 2) * s * 1.15,
          b = k * 7.4;
        p += `L${w * 0.53} ${b - 6} L${w * (0.81 + rand() * 0.32)} ${b + rand() * 3} l${-w * 0.22} -1 l${w * 0.32} 3 L${w * 0.47} ${b + 1}`;
      }
      p += "L0 93Z";
    }
    return `<g transform="translate(${x} ${y - h}) scale(${h / 100})" fill="${fill}"><rect x="-1.2" y="28" width="2.4" height="74"/><path d="${p}"/></g>`;
  }
  function bank(x, y, w, b, h, color, step) {
    let path = "",
      trees = "";
    for (let i = 0; i <= w; i += step) {
      const z = y + (b * i) / w + 4 * Math.sin(i * 0.035) + rand() * 2;
      path += (i ? "L" : "M") + (x + i) + " " + z;
      trees += pine(x + i, z + 3, h * (rand() + 0.3), color);
    }
    return `<path fill="${color}" d="${path}L${x + w} 310H${x}Z"/>` + trees;
  }
  const sky = `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#72b7ae"/><stop offset=".46" stop-color="#ffdea2"/><stop offset="1" stop-color="#f7976a"/></linearGradient>
 <linearGradient id="water" x2="0" y2="1"><stop stop-color="#ffda92"/><stop offset=".26" stop-color="#8dbdad"/><stop offset="1" stop-color="#246767"/></linearGradient>
 <linearGradient id="fade"><stop stop-color="#0f3935"/><stop offset=".32" stop-color="#123d38"/><stop offset=".62" stop-color="#103a38" stop-opacity="0"/></linearGradient>
 <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch"/></filter></defs>
 <rect width="1150" height="310" fill="url(#sky)"/>
 <circle cx="815" cy="109" r="87" fill="#fff2b5" opacity=".17"/><circle cx="815" cy="109" r="65" fill="#fff2b5" opacity=".25"/><circle cx="815" cy="109" r="46" fill="#fff4c6"/>
 <path d="M503 96h199L634 90 610 87 584 92ZM905 65h163l-36-5-21 1-33-4-11 3ZM830 115h119l-36-4-30 1-8-2Z" fill="#fff4cd" opacity=".66"/>
 <path d="M250 170L500 90 600 115 667 80 766 132 815 119 856 134 981 76 1150 151V218H250" fill="#cd9e7d"/>
 <path d="M480 101L594 65 675 132 711 113 788 148 898 118 940 89 962 94 1040 50 1150 113V203H480Z" fill="#829d8e"/>
 <path d="M1040 50L950 126 979 90 938 114 954 90 962 94Z M594 65L675 132 606 95 621 111Z" fill="#f0d3a3"/>
 <path d="M300 22L528 51 634 132 670 126 765 176 881 142 964 131 1150 40V205H300" fill="#528683"/>
 <path d="M420 74L634 157 720 168 823 188 911 165 978 143 1074 78 1150 98V202H420" fill="#366f6e"/>
 <rect x="430" y="184" width="720" height="126" fill="url(#water)"/>`;
  let ripples = "",
    birds = "";
  for (let i = 0; i < 92; i++) {
    const light = i % 2;
    ripples += `<rect fill="${light ? "#fff5b6" : "#f3eaca"}" opacity="${light ? 0.7 : 0.35}" x="${light ? 770 + rand() * 65 : 555 + rand() * 540}" y="${187 + rand() * 87}" width="${rand() * 38 + 3}" height="${rand() * 2}"/>`;
  }
  for (const [x, y, k] of [
    [715, 54, 0.9],
    [737, 45, 0.67],
    [755, 62, 0.42],
    [690, 67, 0.47],
    [929, 84, 0.5],
  ])
    birds += `<path transform="translate(${x} ${y}) scale(${k})" d="M-12 -3Q-4 -4 0 1Q4 -6 13 -6Q5 -4 0 4Q-4 -2 -12 -3" fill="#24534c"/>`;
  return `<svg class="scene" viewBox="0 0 1150 310" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${sky}${ripples}${birds}
 <path d="M400 99L623 160 730 188 659 194 727 204H400M1150 98L998 155 876 189 1009 195 945 213H1150" fill="#275c58"/>
 ${bank(308, 112, 380, 162, 30, "#1c514b", 6)}${bank(915, 269, 240, -118, 39, "#205753", 6)}
 <path d="M468 219Q605 202 722 268Q788 278 890 267Q970 236 1150 211V310H468" fill="#13433e"/>
 ${bank(397, 190, 260, 90, 64, "#103b37", 9)}${bank(977, 265, 180, -42, 73, "#103b37", 9)}
 <g transform="translate(825 210)"><path fill="#f7cc77" d="M0 50L35 1 68 50Z"/><path fill="#da8050" d="M35 1L87 12 113 48 68 50Z"/><path fill="#803f2c" d="M24 50L35 13 52 50Z"/><path fill="#ffdc87" d="M29 50L35 28 42 50Z"/><path fill="none" stroke="#fff3c5" d="M-14 52L35 1 87 12 123 50M35 1L68 50"/></g>
 ${pine(1066, 285, 218, "#0a3534")}${pine(1125, 266, 282, "#0a3332")}${pine(1013, 287, 128, "#0a3432")}${pine(528, 269, 206, "#103e39")}
 <path fill="#0c3432" d="M400 228L639 258 758 294 859 281 954 289 1150 245V310H400Z"/>
 <rect width="1150" height="310" fill="url(#fade)"/><rect width="1150" height="310" filter="url(#grain)" opacity=".085"/></svg>`;
}

'use strict';
(() => {
  const mint = '#6ef0d4';
  const blue = '#adcae7';
  const label = (x, y, name, fill = '#f4f8ff', size = 14, anchor = 'middle') =>
    `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" text-anchor="${anchor}">${name}</text>`;
  const arrow = ([x,y,angle]) =>
    `<path transform="translate(${x} ${y}) rotate(${angle})" d="M7 0 -6 -6 -3 0 -6 6Z" fill="${mint}" />`;
  const link = (href, name) =>
    `<a href="${href}" target="_blank" rel="noopener noreferrer">${name}<span aria-hidden="true"> ↗</span></a>`;
  const video = (id, name) => link('https://www.douyin.com/video/' + id, name);

  // The two arms are shortened independently to keep the central junctions readable.
  // World heading a = 0 points north. Separate the outbound and return carriageways.
  function project({x, z, a}, A, y) {
    const cos = Math.cos(a), sin = Math.sin(a), north = cos > 0;
    if (A && z >= 1260) return [300 + 10*cos, 232 - 10*sin];
    if (!A && z <= -1141) return [112 + 10*cos, 50 - 10*sin];
    const east = A ? 19 : 21, bank = A ? 21 : 19, bend = A ? 13 : 16;
    if (z > east) {
      const h = z < 245 ? y + 14 + 30*(z-east)/(245-east) : y + 44 + (z-245)*90/1015;
      return [north ? 310 : 290, h];
    }
    if (z < -bank) {
      const off = north ? 76 : 56, d = -z;
      if (d < 160) return [off, y - bend - (44-bend)*(d-bank)/(160-bank)];
      if (d < 637) return [off, y - 44 - (d-160)*25/477];
      const t = (d-637)/504;
      return [off + 46*t*t*(3-2*t), 108 - 58*t];
    }
    // Use heading through each quarter turn, then align with the four waypoints.
    if (x > -east) return [(A ? 296 : 276) + 14*Math.abs(cos), y + 14*(1-Math.abs(sin))];
    if (x < bank-976) return [(A ? 89 : 72) - bend*Math.abs(cos), y - bend*(1-Math.abs(sin))];
    if (!A && x > -190) return [254 + 22*(x+190)/169, y];
    if (A && x < -742) return [122 + 33*(x+742)/213, y];
    return [300 + x*234/976, y];
  }

  function map(A, pose) {
    const y = A ? 98 : 177;
    const [sx,sy,ex,ey] = A ? [290,142,76,54] : [76,133,290,221];
    const [px,py] = pose ? project(pose,A,y) : [];
    const path = A
      ? 'M290 142V232a10 10 0 0 0 20 0V112Q310 98 296 98H89Q76 98 76 85V54'
      : 'M76 133V108C76 89 122 69 122 50a10 10 0 0 0 -20 0C102 69 56 89 56 108V161Q56 177 72 177H276Q290 177 290 191V221';
    const points = [[122,'公交站'],[172,'路口直行'],[217,'人行横道'],[254,'学校']];
    const arrows = A
      ? [[290,187,90],[310,167,-90],[276,y,180],[196,y,180],[98,y,180],[76,75,-90]]
      : [[86,91,-41],[56,137,90],[98,y,0],[196,y,0],[276,y,0],[290,202,90]];
    const water = A ? 'M34 0Q24 57 38 137T31 274' : 'M80 0C88 65 28 62 32 110S46 205 31 274';
    const bank = A ? 'M66 0V159' : 'M112 0V50C112 69 66 89 66 108V274';
    const description = A
      ? '从清源大街向南，掉头向北，左转进入创业路，右转至绣源河东岸。'
      : '沿绣源河东岸向北，掉头向南，左转进入创业路，右转至清源大街。';
    return `<svg class="cd-map" viewBox="0 0 370 274" role="img" aria-label="${description}">
      <path d="${water}H0V0Z" fill="#174267"/>
      <path d="${water}" stroke="#29739a" stroke-width="2"/>
      <path d="${water}" transform="translate(-9 0)" stroke="#276188" stroke-width="1" stroke-dasharray="18 12"/>
      <g stroke="#243952" fill="none" stroke-width="11">
        <path d="${bank}M300 0V274" stroke-width="30"/>
        <path d="M66 ${y}H370" stroke-width="18"/>
        <path d="M172 ${y-38}v99M46 ${A ? 261 : 15}H370"/>
      </g>
      <g stroke="#536983" stroke-width="1" stroke-dasharray="4 5">
        <path d="${bank}M300 0V274M172 ${y-38}v99"/>
      </g>
      <g fill="#e2f3ff" font-weight="550">
        <path transform="translate(345 33)" d="M0 -14 7 6 0 2 -7 6Z"/>
        ${label(345,56,'北',blue,13)}
        ${label(A ? 193 : 221,A ? 266 : 20,A ? '经十东路方向' : '世纪大道方向',blue,13)}
        ${label(194,y-43,'创业路',blue)}
        ${label(161,y+49,'清河大街',blue,13,'end')}
        ${[...'清源大街'].map((ch,i)=>label(341,y+15+i*16,ch,blue,13)).join('')}
        ${[...'绣源河'].map((ch,i)=>label(17,y+4+i*17,ch,'#9bdafc',13)).join('')}
        ${label(A ? 254 : 156,A ? 237 : 55,'掉头',mint)}
      </g>
      <path d="${path}" stroke="#071729" stroke-width="7" fill="none"/>
      <path d="${path}" stroke="${mint}" stroke-width="4" fill="none"/>
      ${arrows.map(arrow).join('')}
      ${points.map(([x,name],i)=>`<circle cx="${x}" cy="${y}" r="5" fill="#0b2032" stroke="${mint}" stroke-width="2.5"/>
        ${label(x,y+(i%2 ? 25 : -14),name)}`).join('')}
      <circle cx="${sx}" cy="${sy}" r="6.5" fill="${mint}" stroke="#0e1d32" stroke-width="2"/>
      <rect x="${ex-6}" y="${ey-6}" width="12" height="12" rx="2.5" fill="#ffd697" stroke="#0e1d32" stroke-width="2"/>
      ${label(sx+(A ? -29 : 29),sy+5,'起点',mint)}
      ${label(ex+(A ? 29 : -29),ey+5,'终点','#ffd697')}
      <g transform="translate(${A ? '63 198' : '151 87'})">
        ${label(0,0,A ? '6A' : '6B',mint,32,'start')}
        ${label(53,-13,'济南 · 章丘','#edf5ff',14,'start')}
        ${label(53,6,'约 3.4 公里',blue,13,'start')}
        ${pose ? label(16,26,'车辆位置',blue,12,'start')+'<circle cx="6" cy="22" r="4" fill="#468eff" stroke="white" stroke-width="1.5"/>' : ''}
      </g>
      ${pose ? `<circle cx="${px}" cy="${py}" r="10" fill="#468eff" opacity=".35"/>
      <circle cx="${px}" cy="${py}" r="5.5" fill="#468eff" stroke="white" stroke-width="2"/>` : ''}
    </svg>`;
  }

  window.drawAtlas = function(container, route, pose) {
    const A = route === '6A';
    const turns = A
      ? '沿清源大街向南，往经十东路方向掉头。北行左转进入创业路，再右转到绣源河东岸靠边停车。'
      : '沿绣源河东岸向北，往世纪大道方向掉头。南行左转进入创业路，再右转到清源大街靠边停车。';
    const times = A
      ? ['02:07 南端掉头','04:25 等灯','06:50 右转','07:18 交接车']
      : ['07:18 交接车','09:08 北端掉头','11:00 左转路口','13:15 临近右转'];
    container.innerHTML = `<div class="cd-atlas">
      <style>
        .cd-atlas .cd-map{display:block;width:100%;height:auto;stroke:none;background:#0b182c;border:1px solid #324863;border-radius:15px;overflow:hidden}
        .cd-atlas a{color:var(--mint);text-decoration:underline;text-underline-offset:3px;text-decoration-color:#6ef0d475}
        .cd-atlas a:hover,.cd-atlas a:focus-visible{text-decoration-color:currentColor}
        .cd-atlas .cd-links,.cd-atlas .cd-times{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:14px;line-height:1.7}
        .cd-atlas .cd-times{font-size:13px;color:#c6d5e9;font-variant-numeric:tabular-nums;margin:6px 0}
        .cd-atlas .cd-note{margin-top:14px;border-top:1px solid var(--edge);padding-top:12px;font-size:13px;color:#a8b9d2}
        .cd-atlas .cd-credit{font-size:12px;margin-top:4px}
      </style>
      ${map(A,pose)}
      <p>${turns}</p>
      <h3>实车视频</h3>
      <p class="cd-links">${video('7214391150025690427','张小龙 · 六号线全程')}<span>2023-03-25</span></p>
      <div class="cd-times">${times.map(t=>`<span>${t}</span>`).join('')}</div>
      <div class="cd-links">${video('7156153881137777951','怡通驾校讲解')}${video(A ? '7171691604648971557' : '7172422478159990053','博哥说考试 · '+(A ? '6A' : '6B'))}</div>
      <p class="cd-note">非官方示意图，根据早期实车视频和公开路网推绘，未按比例绘制。掉头位置、项目点位及里程均为估算。当前路线以考场安排为准。</p>
      <div class="cd-links cd-credit">${link('https://www.openstreetmap.org/#map=15/36.6805/117.4733','查看周边地图')}${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}</div>
    </div>`;
  };
})();

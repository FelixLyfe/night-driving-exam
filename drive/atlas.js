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
  const tips = items => '<h3>操作要点</h3><ol class="cd-tips">'+items.map(t=>'<li>'+t+'</li>').join('')+'</ol>';
  const turnNote = cue => `掉头时，${cue}只作参考。车型和坐姿会影响参照位置，请根据车身轨迹调整方向，不要硬套固定圈数。模拟器不按这些参照判分。`;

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
        ${label(A ? 237 : 171,A ? 237 : 47,A ? '网状线掉头' : '花坛掉头',mint)}
      </g>
      <path d="${path}" stroke="#071729" stroke-width="7" fill="none"/>
      <path d="${path}" stroke="${mint}" stroke-width="4" fill="none"/>
      ${arrows.map(arrow).join('')}
      ${points.map(([x,name],i)=>`<circle cx="${x}" cy="${y}" r="5" fill="#0b2032" stroke="${mint}" stroke-width="2.5"/>
        ${label(x,y+(i%2 ? 25 : -14),name)}`).join('')}
      ${A ? label(99,123,'右转蓝牌','#9bdafc') : label(267,144,'自主右变道','#9bdafc')}
      <path d="${A ? 'M99 106v4' : 'M271 150v17'}" stroke="#9bdafc" stroke-dasharray="2 3"/>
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

  const stopPoint = (x,y) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#0b2032" stroke="${mint}" stroke-width="2.4"/>`;
  const vertical = (x,y,name) => [...name].map((ch,i)=>label(x,y+i*19,ch,blue,15)).join('');
  const diamonds = (x,y) => `<path transform="translate(${x} ${y})" d="M-11 0l5-5 5 5-5 5Z M1 0l5-5 5 5-5 5Z" fill="#0b2032" stroke="#fff" stroke-width="2"/>`;

  // Line 3 shares one loop. Rotate its other half around the centre of the
  // drawing, including the two shared handover points and direction arrows.
  function qingzhaoMap(track, pose, description) {
    const two = track.route === '2', B = track.route === '3B';
    const half = [[94,60],[94,184],[110,200,16],[206,200],[222,216,16],[222,346],[246,346,12],[246,316]];
    const points = two
      ? [[254,128],[254,34],[224,34,15],[224,160],[208,176,16],[33,176],[33,206,15],[236,206],[254,188,18],[254,128]]
      : B ? half.map(([x,y,r])=>[340-x,376-y,r]) : half;
    const distances = [0,...track.bends.flatMap(b=>[b.start,b.end]),track.stop];
    const parts = points.slice(1).map(([x,y,r],i) =>
      (r ? `A${r} ${r} 0 0 ${+(track.bends[(i-1)/2].dir===1)} ` : 'L') + x+' '+y);
    const path = 'M'+points[0].slice(0,2).join(' ')+parts.join('');
    const [sx,sy] = points[0];
    const [ex,ey] = points[points.length-1];

    // Preserve space for closely grouped labels on the two long legs of 3.
    // Use the same metre anchors for the car and the landmark positions.
    const events = track.steps.filter(step=>!step.returning &&
      ['straight','pass','slow','cross','junction','lane'].includes(step.type));
    const secondBus=events.filter(step=>step.name==='公共汽车站')[1];
    const anchors = points.map(([x,,r],i)=>{
      if(!i||r)return;
      const start=distances[i-1], end=distances[i];
      const within=events.filter(step=>step.goal>start&&step.goal<end);
      const marks=[[start,0]];
      if(two){
        // Keep the second diamond just before the crossing on each pass.
        const diamond=within.find(step=>step.diamond);
        if(diamond){
          const from=points[i-1][0];
          const fraction=target=>(target-from)/(x-from);
          marks.push([diamond.checkAt,fraction(x<from?131:97)],[diamond.goal,fraction(114)]);
        }
      }else if(i===1 || i===5){
        // Leave a little more space before the first label for an arrow.
        within.forEach((step,j)=>marks.push([step.goal,(j+1.6)/(within.length+1.6)]));
      }
      return [...marks,[end,1]];
    });
    function point(s) {
      const at = Math.min(track.stop,Math.max(0,s));
      const i = distances.findIndex((end,j)=>j>0&&at<=end);
      const start=distances[i-1], end=distances[i];
      const [x,y] = points[i-1], [X,Y,r] = points[i];
      if(!r){
        const marks=anchors[i],j=marks.findIndex(([d],k)=>k>0&&at<=d);
        const [a,f]=marks[j-1], [b,g]=marks[j];
        const t=f+(g-f)*(at-a)/(b-a);
        return {x:x+(X-x)*t,y:y+(Y-y)*t};
      }
      const arc = document.createElementNS('http://www.w3.org/2000/svg','path');
      arc.setAttribute('d','M'+x+' '+y+parts[i-1]);
      return arc.getPointAtLength(arc.getTotalLength()*(at-start)/(end-start));
    }

    const car=pose && point(pose.s);
    const arrows=two
      ? [[254,77,-90],[224,65,90],[224,141,90],[181,176,180],[47,176,180],[128,206,0],[217,206,0],[254,157,-90]]
      : [[94,74,90],[120,200,0],[188,200,0],[222,230,90],[246,332,-90]];
    const roads=two?'M239 0V284M0 191H340':'M106 0V188H234V376';
    const [tx,ty]=two?[18,34]:[208,43];
    function twoMarks(step){
      const {x,y}=point(step.diamond?step.checkAt:step.marker??step.goal);
      if(step.diamond)return diamonds(x+(y===176?6:-6),y);
      if(step.type==='junction')return stopPoint(x,y)+label(x+3,y+28,'路口直行');
      if(step.type==='slow')return stopPoint(x,y)+(step.name.includes('学校')
        ?label(x,y-17,'学校 30'):label(x-16,y+5,'公交站','#f4f8ff',14,'end'));
      if(step.autonomous)return stopPoint(x,y)+label(x,y+28,'提前左变道',mint);
      return '';
    }
    function threeMarks(step){
      const {x,y}=point(step.marker??step.goal);
      if(step.autonomous)return stopPoint(x,y)+label(B?206:141,B?156:226,
        B?'首个花坛口 · 自主右变道':'红牌 · 自主右变道','#ffe0ab',14);
      const names={straight:'直线',pass:'超车',lane:'向左变道',junction:'路口直行',cross:'人行横道'};
      const name=names[step.type]||(step.name.includes('学校')?'学校':step===secondBus?'公交站牌':'公交站');
      const right=x===118||x===246;
      return stopPoint(x,y)+label(x+(right?14:-14),y+5,name,'#f4f8ff',14,right?'start':'end');
    }
    return `<svg class="cd-map" viewBox="0 0 340 ${two?284:376}" role="img" aria-label="${description}">
      <g fill="none">
        <path d="${roads}" stroke="#243952" stroke-width="${two?44:38}"/>
        <path d="${two?roads:'M106 0V166M234 210V376'}" stroke="#536983" stroke-width="1" stroke-dasharray="4 5"/>
        ${two?'<path d="M114 148V229" stroke="#243952" stroke-width="13"/><path d="M108 180h12M108 187h12M108 194h12M108 201h12" stroke="#96aac5" stroke-width="3"/>'
          :`<path d="${path}" transform="rotate(180 170 188)" stroke="#728cae" stroke-width="4"/>`}
        <path d="${path}" stroke="#071729" stroke-width="8"/>
        <path d="${path}" stroke="${mint}" stroke-width="4"/>
      </g>
      <g transform="${B?'rotate(180 170 188)':''}">${arrows.map(arrow).join('')}</g>
      <g font-weight="550">
        <path transform="translate(315 29)" d="M0 -14 7 6 0 2 -7 6Z" fill="#e2f3ff"/>
        ${label(315,53,'北',blue)}
        ${label(tx,ty,two?'2 号线':B?'3B 段':'3A 段',mint,22,'start')}
        ${label(two?tx+75:tx,two?ty-1:ty+23,'约 '+(track.stop/1000).toFixed(1)+' 公里',blue,15,'start')}
        ${two?`
          ${label(199,61,'北端掉头',mint,15,'end')}
          ${label(44,129,'西端掉头',mint,15)}
          ${vertical(284,54,'清照大街')}
          ${label(269,133,'起终点','#ffd697',15,'start')}
          ${label(301,196,'福康路',blue,16)}
          ${label(195,159,'右转',mint)}
          ${label(249,234,'左转',mint)}
          ${label(114,263,'济南智慧农贸城',blue,15)}
          <path d="M114 220v24" stroke="#819cbf" stroke-dasharray="3 3"/>
          ${diamonds(29,60)}${label(49,65,'菱形标记',blue,14,'start')}
        `:`
          ${vertical(31,243,'清照大街')}
          ${vertical(309,83,'清平大街')}
          ${label(170,193,'创业路',blue,13)}
          ${label(B?273:66,B?181:205,'左转',mint)}
          ${label(B?66:273,B?181:205,'右转',mint)}
          ${label(B?80:210,B?35:351,'网状线掉头',mint,14,'end')}
          ${label(sx+(B?14:-14),sy+5,'起点',mint,15,B?'start':'end')}
          ${label(ex+(B?-14:14),ey+5,'终点','#ffd697',15,B?'end':'start')}
          <path d="M68 322h24" stroke="#728cae" stroke-width="4"/>
          ${label(102,327,B?'3A 段':'3B 段',blue,14,'start')}
        `}
        ${events.map(two?twoMarks:threeMarks).join('')}
        ${car ? `<circle cx="${tx+6}" cy="86" r="4.5" fill="#468eff" stroke="white" stroke-width="1.5"/>
          ${label(tx+21,91,'车辆位置',blue,14,'start')}` : ''}
      </g>
      <circle cx="${sx}" cy="${sy}" r="7" fill="${mint}" stroke="#0e1d32" stroke-width="2"/>
      <rect x="${ex-6}" y="${ey-6}" width="12" height="12" rx="2.5" fill="#ffd697" stroke="#0e1d32" stroke-width="2"/>
      ${car ? `<circle cx="${car.x}" cy="${car.y}" r="11" fill="#468eff" opacity=".35"/>
        <circle cx="${car.x}" cy="${car.y}" r="6" fill="#468eff" stroke="white" stroke-width="2"/>` : ''}
    </svg>`;
  }

  function qingzhao(route, pose) {
    const two = route==='2', B = route==='3B';
    const turns = two
      ? '沿清照大街北行，北端掉头后右转进入福康路。西端掉头后向东行驶，在信号灯路口左转，回到起点附近停车。'
      : B ? '从清平大街向北，左转进入创业路，右转到清照大街。北端掉头后靠边停车，衔接 A 段起点。'
          : '从清照大街向南，左转进入创业路，右转到清平大街。南端掉头后靠边停车，衔接 B 段起点。';
    const hints = two ? [
      '起步后直行、向左变道，北端掉头。南返练习超车和返道。过公交站时点刹、左右观察，再右转向西。',
      '去程和回程各有一组菱形标记。车头通过每组第二个菱形前，点刹并左右观察。',
      '向西过学校区域时点刹、左右观察，控制在 30 km/h 以内。西端掉头后先过直行路口，点刹并左右观察。',
      '过回程菱形标记，在济南智慧农贸城附近观察左后方，提前自主向左变道，按信号灯左转。'
    ] : B ? [
      '先直线行驶、超车、返回原车道，再向左变道。路口左转后看第一个花坛口，观察右后方，自主向右变道。',
      '右转后依次经过公交、学校、人行横道和公交站牌，再过直行路口，注意点刹和左右观察。',
      '向左变道，留意北端网状线。减速观察对向来车，确认安全再掉头。'
    ] : [
      '直线行驶、超车并返回原车道。依次经过公交站、学校和人行横道，注意点刹和左右观察。学校附近看公交站牌，横道附近看交通技校。',
      '向左变道，路口左转。见红牌后观察右后方，自主向右变道，再右转。',
      '通过直行路口后向左变道。留意南端网状线，减速观察对向来车，确认安全再掉头。'
    ];
    const videos = two
      ? video('7614501341465831846','苏教练 · 二号线全程（2026 年 3 月）')
      : video('7156121218045758727','怡通驾校 · 三号线讲解（2022 年）')+
        link('https://www.bilibili.com/video/BV1pZ4y1H7Fy/','哔哩哔哩 · 操作详解（2020 年）');
    const note = two
      ? '两处菱形和减速点按路线图设置。直线、变道与超车采用固定练习顺序，路名参考济南智慧农贸城周边路网。'
      : '按路线图分 A、B 两段练习。路名根据周边路网推测，早期视频的起点与项目顺序可能不同。';
    const center = two?'36.7097/117.4885':'36.6820/117.4986';
    return `<div class="cd-guide" style="--ratio:${two?1.2:.9}">${qingzhaoMap(Chengdong.tracks[route],pose,turns)}<div>
      <p>${turns}</p>
      ${tips(hints)}
      <p>${turnNote(two?'图中“方向盘打一圈”的示范':'肩膀与花坛齐平的位置')}</p>
      <h3>路线讲解视频</h3>
      <p class="cd-links">${videos}</p>
      <p class="cd-note">${note}示意图非官方轨迹，掉头口、项目点位和里程为估算。实际操作以现场路况和考场指令为准。</p>
      <div class="cd-links cd-credit">${link('https://www.openstreetmap.org/#map=15/'+center,'查看周边地图')}${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}</div></div></div>`;
  }

  function six(route, pose) {
    const A = route === '6A';
    const turns = A
      ? '沿清源大街向南，往经十东路方向掉头。北行左转进入创业路，再右转到绣源河东岸靠边停车。'
      : '沿绣源河东岸向北，往世纪大道方向掉头。南行左转进入创业路，再右转到清源大街靠边停车。';
    const times = A
      ? ['02:07 南端掉头','04:25 等灯','06:50 右转','07:18 交接车']
      : ['07:18 交接车','09:08 北端掉头','11:00 左转路口','13:15 临近右转'];
    const hints = A ? [
      '起步后直线行驶，向左变道。留意南端网状线。观察对向来车，确认安全再掉头，北返练习超车和变道。',
      '左转后依次经过学校、人行横道、直行路口和公交站。注意点刹减速并左右观察。',
      '过公交站，留意右转蓝牌。观察右后方，自主向右变道。右转后河岸停车带较窄，缓慢靠边。'
    ] : [
      '沿河直行，留意北端花坛缺口。观察对向来车，确认安全再掉头。',
      '南返超车，等返道口令再返回原车道。左转后依次经过公交站、直行路口、人行横道和学校，注意点刹和左右观察。',
      '过学校后观察右后方，自主向右变道。右转经过取水点，留意右侧停车区。'
    ];
    return `<div class="cd-guide" style="--ratio:1.35">${map(A,pose)}<div>
      <p>${turns}</p>
      ${tips(hints)}
      ${A?'':'<p>'+turnNote('车辆行至花坛一半的位置')+'</p>'}
      <h3>实车视频</h3>
      <p class="cd-links">${video('7214391150025690427','张小龙 · 六号线全程')}<span>2023-03-25</span></p>
      <div class="cd-times">${times.map(t=>`<span>${t}</span>`).join('')}</div>
      <div class="cd-links">${video('7156153881137777951','怡通驾校讲解')}${video(A ? '7171691604648971557' : '7172422478159990053','博哥说考试 · '+(A ? '6A' : '6B'))}</div>
      <p class="cd-note">按路线图、早期教练讲解和公开路网推绘，非官方轨迹。掉头口、标牌位置和里程为估算。练习固定先直行、掉头后超车，实际顺序以考场口令为准。</p>
      <div class="cd-links cd-credit">${link('https://www.openstreetmap.org/#map=15/36.6805/117.4733','查看周边地图')}${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}</div></div></div>`;
  }

  window.drawAtlas = function(container, route, pose) {
    container.innerHTML = `<div class="cd-atlas">
      <style>
        .cd-atlas .cd-map{display:block;width:100%;height:auto;stroke:none;background:#0b182c;border:1px solid #324863;border-radius:15px;overflow:hidden}
        .cd-atlas a{color:var(--mint);text-decoration:underline;text-underline-offset:3px;text-decoration-color:#6ef0d475}
        .cd-atlas a:hover,.cd-atlas a:focus-visible{text-decoration-color:currentColor}
        .cd-atlas .cd-links,.cd-atlas .cd-times{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:14px;line-height:1.7}
        .cd-atlas .cd-times{font-size:13px;color:#c6d5e9;font-variant-numeric:tabular-nums;margin:6px 0}
        .cd-atlas .cd-note{margin-top:14px;border-top:1px solid var(--edge);padding-top:12px;font-size:13px;color:#a8b9d2}
        .cd-atlas .cd-credit{font-size:12px;margin-top:4px}
        .cd-atlas .cd-tips{margin:6px 0 16px;padding-left:1.5em;font-size:15px;color:#d8e4f6;line-height:1.65}
        .cd-atlas .cd-tips li+li{margin-top:6px}
        .cd-atlas .cd-tips li::marker{color:var(--mint);font-weight:600}
        @media(min-width:540px) and (max-height:535px) and (orientation:landscape){
          dialog:has(#routePanel:not([hidden]) .cd-guide){width:min(820px,calc(100% - var(--left) - var(--right) - 20px))}
          .cd-guide{display:grid;grid-template-columns:clamp(234px,calc((100svh - 132px - var(--top) - var(--bottom))*var(--ratio)),48%) minmax(0,1fr);gap:16px;align-items:start}
          .cd-guide .cd-map{position:sticky;top:88px}
          .cd-guide p:first-child{margin:0;font-size:14px}
        }
        @media(max-height:395px) and (orientation:landscape){
          .cd-guide .cd-map{position:static}
        }
      </style>
      ${route==='2'||route==='3'||route==='3B' ? qingzhao(route,pose) : six(route,pose)}
    </div>`;
  };
})();

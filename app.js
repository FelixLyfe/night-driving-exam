'use strict';

const embeddedFull = document.documentElement.dataset.full === 'true' || window.frameElement?.name === 'c2-full';
const trainingNames = {learn:'新手教学', practice:'日常练习', exam:'模拟考试'};
const requestedMode = window.frameElement?.dataset?.training ?? document.documentElement.dataset.training;
const training = Object.hasOwn(trainingNames, requestedMode) ? requestedMode : 'practice';
const strict = training === 'exam';
const deferReview = strict && embeddedFull;
const standalone = window.parent === window;
const requestedFocus = window.frameElement?.dataset?.focus ?? document.documentElement.dataset.focus;
const focusScene = !embeddedFull && /^(?:[0-9]|1[0-4])$/.test(requestedFocus) ? Number(requestedFocus) : null;
const focused = focusScene !== null;
// Local file and srcdoc sessions can have opaque origins.
const parentOrigin = window.location?.origin;
const send = data => window.parent.postMessage({source:'c2-lights',...data},
  parentOrigin && parentOrigin !== 'null' ? parentOrigin : '*');
const scenes = [
  ['请开启前照灯', 'low'],
  ['夜间通过急弯', 'flash'],
  ['夜间通过坡路', 'flash'],
  ['夜间通过拱桥', 'flash'],
  ['夜间通过人行横道', 'flash'],
  ['夜间超越前方车辆', 'flash'],
  ['夜间通过没有交通信号灯控制的路口', 'flash'],
  ['夜间通过有交通信号灯控制的路口', 'low'],
  ['夜间同方向近距离跟车行驶', 'low'],
  ['夜间与机动车会车', 'low'],
  ['夜间在有路灯的道路上行驶', 'low'],
  ['夜间在照明良好的道路上行驶', 'low'],
  ['夜间在没有路灯、照明不良条件下行驶', 'high'],
  ['路边临时停车', 'park'],
  ['请关闭所有灯光', 'off']
];
const names = {low:'近光灯', high:'远光灯', flash:'远近光交替', park:'示廓灯', off:'灯光已关闭'};
const expected = {...names, park:'示廓灯 + 双闪灯', off:'关闭所有灯光'};
const teachingNotes = {
  low:'近光灯会保留，已开启时无需重复操作',
  high:'留意「没有路灯、照明不良」，本题要用远光灯',
  flash:'每道交替题都要重新操作，结束时保持近光',
  park:'示廓灯和双闪灯是两个开关，需要同时开启',
  off:'「关闭灯光」会同时关闭车灯和双闪灯'
};
const byId = id => document.getElementById(id);
const keys = Array.from(byId('keys').querySelectorAll('button'));
const panel = byId('panel');
const win = document.querySelector('.windshield');
const duration = 5000;
const narrow = matchMedia('(max-width: 540px), (pointer: coarse)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let phase = 'home';
let sequence = [], reports = [], index = -1;
let lamp = 'off', hazard = false, alternated = false, previous = '';
let timeLeft = duration;
let generation = 0, deadline = 0, animation = 0, timeout = 0;
let flashTimers = [];
let voice = true;
try { voice = localStorage.getItem('night-exam-voice') !== 'off'; } catch {}

// Fisher–Yates, without replacement. The start and end commands are fixed.
function drawExam() {
  const deck = Array.from({length:13}, (_, i) => i + 1);
  for (let i = 0; i < 5; i++) {
    const j = i + Math.floor(Math.random() * (deck.length - i));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, ...deck.slice(0, 5), 14];
}

function setPhase(value) {
  phase = value;
  const active = phase !== 'home' && phase !== 'end';
  byId('welcome').hidden = phase !== 'home';
  byId('result').hidden = phase !== 'end';
  byId('exam').hidden = !active;
  byId('lightHistory').hidden = active || !standalone;
  byId('showBank').hidden = byId('showHelp').hidden = active || strict;
  byId('pauseExam').hidden = !active;
  byId('timer').hidden = phase !== 'answer';
  byId('signal').hidden = phase === 'answer';
  keys.forEach(key => { key.disabled = (active || strict) && phase !== 'answer'; });
  updateTip();
}

function matchesAnswer(answer) {
  return alternated === (answer === 'flash')
    && lamp === (answer === 'flash' ? 'low' : answer)
    && hazard === (answer === 'park');
}

function nextAction(answer) {
  if (matchesAnswer(answer)) return '灯光已符合要求，保持当前状态';
  if (alternated && answer !== 'flash') return '本题误用了交替，应选' + expected[answer];
  if (answer === 'off') return '点「关闭灯光」关掉所有灯';
  if (answer === 'park') {
    if (lamp === 'park') return '示廓灯已开，再点「双闪灯」';
    return hazard ? '保持双闪，点「示廓灯」' : '点「示廓灯」，再开「双闪灯」';
  }
  if (hazard) return '先点「双闪灯」关闭双闪';
  if (answer === 'flash') return alternated ? '交替结束后切回近光灯' : '点一次「远近光交替」';
  if (answer === 'low' && previous === 'high') return '本题应选近光灯，远光切近光会被记为交替';
  return '点「' + names[answer] + '」';
}

function updateCoach() {
  const coach = byId('lightCoach');
  const last = reports[reports.length - 1];
  let text = '', error = false;
  if (phase === 'answer' && training === 'learn') {
    const answer = scenes[sequence[index]][1];
    text = nextAction(answer);
    error = alternated && answer !== 'flash';
  } else if (last && (phase === 'read' || phase === 'cue')) {
    error = !last.correct;
    text = last.correct ? '上一题正确' : '上一题错误' + (embeddedFull ? ' · −15 分' : '');
    if (error && training === 'learn') text += ' · 应选' + expected[last.answer];
  }
  coach.hidden = !text;
  coach.classList.toggle('error', error);
  coach.textContent = text;
}

function updateTip() {
  if (strict) return;
  updateCoach();
  if (phase === 'answer' && training === 'learn') {
    const answer = scenes[sequence[index]][1];
    byId('tip').textContent = alternated && answer !== 'flash'
      ? '本题已记录交替操作，再切换灯光也无法取消'
      : teachingNotes[answer];
    return;
  }
  if (phase === 'answer' && alternated) {
    byId('tip').textContent = '本题已完成远近光交替';
    return;
  }
  if (phase === 'end') {
    byId('tip').textContent = '点击「查看复盘」可核对本轮每条指令的操作';
    return;
  }
  const free = phase === 'home';
  byId('tip').textContent = free
    ? narrow.matches ? '考前可点击灯光按钮自由试灯' : '考前可自由试灯，点击按钮或按数字键 1 – 6 操作'
    : phase === 'answer' ? '灯光状态会保留，已符合要求时无需重复操作' : '请等提示音结束后再操作灯光';
}
narrow.addEventListener('change', updateTip);

function describeState() {
  const final = hazard && lamp === 'off' ? '仅双闪灯' : names[lamp] + (hazard ? ' + 双闪灯' : '');
  return alternated ? '远近光交替 → ' + final : final;
}

function renderLamps() {
  win.dataset.beam = lamp;
  win.dataset.hazard = String(hazard);
  const active = lamp !== 'off' || hazard;
  byId('lampStatus').textContent = hazard && lamp === 'off' ? '双闪灯' : names[lamp] + (hazard ? ' + 双闪灯' : '');
  document.querySelector('.status').classList.toggle('on', active);
  for (const key of keys) {
    const action = key.dataset.action;
    if (action === 'flash') continue;
    key.setAttribute('aria-pressed', String(action === 'hazard' ? hazard : action === 'off' ? !active : action === lamp));
  }
}

function stopFlash() {
  flashTimers.forEach(clearTimeout);
  flashTimers = [];
  keys[2].classList.remove('flashing');
  renderLamps();
}

function flashLights() {
  keys[2].classList.add('flashing');
  byId('lampStatus').textContent = '远近光交替' + (hazard ? ' + 双闪灯' : '');
  if (!reducedMotion.matches) {
    win.dataset.beam = 'high';
    for (const [ms, beam] of [[210,'low'], [420,'high'], [630,'low']]) {
      flashTimers.push(setTimeout(() => { win.dataset.beam = beam; }, ms));
    }
  }
  flashTimers.push(setTimeout(stopFlash, 780));
}

function operate(action) {
  if (panel.open || !['home', 'end', 'answer'].includes(phase)) return;
  if (strict && phase !== 'answer') return;
  if (phase === 'answer' && performance.now() >= deadline) { finishCommand(); return; }
  if (flashTimers.length) stopFlash();
  if (action === 'hazard') {
    hazard = !hazard;
  } else {
    if (action === 'off') hazard = false;
    if (action === 'flash' || (action === 'low' && previous === 'high')) alternated = true;
    lamp = action === 'flash' ? 'low' : action;
    previous = action;
  }
  renderLamps();
  if (action === 'flash') flashLights();
  updateTip();
}

function resetLights() {
  lamp = 'off';
  hazard = alternated = false;
  previous = '';
  stopFlash();
}

for (const key of keys) {
  key.addEventListener('click', () => operate(key.dataset.action));
  key.setAttribute('aria-keyshortcuts', key.querySelector('kbd').textContent);
  key.querySelector('kbd').setAttribute('aria-hidden','true');
}

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.repeat || panel.open) return;
  if (/^[1-6]$/.test(event.key)) operate(keys[Number(event.key) - 1].dataset.action);
  if (event.key === 'Escape' && !byId('exam').hidden) {
    event.preventDefault();
    pauseExam();
  }
});

// Resume Web Audio from the initiating gesture, including on mobile browsers.
let audioContext, playing;
const audioCache = new Map();
const audioPath = id => 'audio/' + id + '.mp3';

function unlockAudio() {
  try {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state !== 'running') audioContext.resume().catch(() => {});
  } catch { /* Continue with visible prompts on devices without audio support. */ }
}

function clip(id) {
  if (!audioCache.has(id)) {
    const controller = new AbortController();
    const request = fetch(audioPath(id), {signal: controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Audio not found');
        return response.arrayBuffer();
      })
      .then(bytes => audioContext.decodeAudioData(bytes))
      .catch(() => {
        if (audioCache.get(id)?.request === request) audioCache.delete(id);
        return null;
      });
    audioCache.set(id, {request, controller});
  }
  return audioCache.get(id).request;
}

function stopAudio() {
  if (playing) {
    playing.onended = null;
    try { playing.stop(); } catch {}
    playing = null;
  }
}

function expireAfter(ms, run, callback) {
  clearTimeout(timeout);
  timeout = setTimeout(() => { if (generation === run) callback(); }, ms);
}

// Each prompt owns its audio, timeout and animation. A pause invalidates all callbacks.
function cancelStep() {
  generation++;
  clearTimeout(timeout);
  cancelAnimationFrame(animation);
  stopAudio();
  stopFlash();
}

function playOnce(source, seconds, run, done) {
  playing = source;
  function complete() {
    if (run !== generation || playing !== source) return;
    clearTimeout(timeout);
    stopAudio();
    done();
  }
  source.onended = complete;
  expireAfter(seconds * 1000 + 450, run, complete);
  source.start();
  if (!source.buffer) source.stop(audioContext.currentTime + seconds);
}

function cue(run) {
  setPhase('cue');
  byId('signalText').textContent = '提示音';
  if (audioContext?.state === 'running') {
    try {
      const osc = audioContext.createOscillator();
      const volume = audioContext.createGain();
      const t = audioContext.currentTime;
      osc.frequency.value = 950;
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(.16, t + .012);
      volume.gain.setValueAtTime(.16, t + .16);
      volume.gain.linearRampToValueAtTime(0, t + .19);
      osc.connect(volume).connect(audioContext.destination);
      playOnce(osc, .20, run, beginAnswer);
      return;
    } catch { stopAudio(); }
  }
  byId('signalText').textContent = '准备操作';
  expireAfter(300, run, beginAnswer);
}

// Keep long phrases together when a phone needs two lines.
function showPrompt(id) {
  const text = id === 15 ? '提示音结束后，请在 5 秒内完成操作' : scenes[id][0];
  const phrase = {
    6:'交通信号灯控制的路口', 7:'交通信号灯控制的路口',
    8:'近距离跟车行驶', 10:'道路上行驶', 11:'道路上行驶',
    12:'照明不良条件下行驶', 15:'请在 5 秒内完成操作'
  }[id];
  const heading = byId('prompt');
  if (!phrase) { heading.textContent = text; return; }
  const tail = document.createElement('span');
  tail.textContent = phrase;
  heading.replaceChildren(text.slice(0, -phrase.length), tail);
}

function readCommand(resuming = false) {
  cancelStep();
  const run = generation;
  if (!resuming) {
    alternated = false;
    previous = '';
    timeLeft = duration;
  }
  const intro = index === -1;
  const id = intro ? 15 : sequence[index];
  setPhase(intro ? 'intro' : 'read');
  byId('progress').textContent = focused ? '错题专项 · 1 / 1' : intro ? '考前提示'
    : index === 0 ? '准备 · 开启灯光' : index === 6 ? '收尾 · 关闭灯光' : '场景 ' + index + ' / 5';
  showPrompt(id);
  const next = () => {
    if (intro) { index = 0; readCommand(); }
    else cue(run);
  };
  const fallback = () => {
    byId('signalText').textContent = voice ? '语音不可用，请看文字' : '请看指令';
    expireAfter(intro ? 1450 : 1100, run, next);
  };
  if (!voice || !audioContext) { fallback(); return; }
  byId('signalText').textContent = '准备播报';
  let waiting = true;
  expireAfter(3100, run, () => {
    waiting = false;
    // A stalled clip must not suppress audio on every later retry.
    audioCache.get(id)?.controller.abort();
    audioCache.delete(id);
    fallback();
  });
  clip(id).then(buffer => {
    if (generation !== run || !waiting) return;
    clearTimeout(timeout);
    if (!buffer || audioContext.state !== 'running') { fallback(); return; }
    byId('signalText').textContent = '语音播报中';
    try {
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContext.destination);
      playOnce(source, buffer.duration, run, next);
    } catch { stopAudio(); fallback(); }
  });
  if (index + 1 < sequence.length) clip(sequence[index + 1]);
}

function beginAnswer() {
  deadline = performance.now() + timeLeft;
  setPhase('answer');
  const run = generation;
  const seconds = byId('seconds'), remaining = byId('remaining'), timer = byId('timer');
  let shown;
  function tick() {
    if (generation !== run || phase !== 'answer') return;
    const left = Math.max(0, deadline - performance.now());
    // The progress bar moves continuously, the readout only changes every 100 ms.
    const tenths = Math.ceil(left / 100);
    if (tenths !== shown) {
      seconds.textContent = (tenths / 10).toFixed(1);
      timer.classList.toggle('urgent', left <= 1500);
      shown = tenths;
    }
    remaining.style.transform = 'scaleX(' + (left / duration) + ')';
    if (left <= 0) finishCommand();
    else animation = requestAnimationFrame(tick);
  }
  // The first tick can already finish a resumed question and start the next one.
  expireAfter(timeLeft, run, finishCommand);
  tick();
}

function finishCommand() {
  if (phase !== 'answer') return;
  const remaining = deadline - performance.now();
  if (remaining > 0) { expireAfter(Math.ceil(remaining), generation, finishCommand); return; }
  const scene = sequence[index];
  const [text, answer] = scenes[scene];
  const correct = matchesAnswer(answer);
  reports.push({scene, text, answer, expected:expected[answer], actual:describeState(), correct});
  if (++index < sequence.length) readCommand();
  else finishExam();
}

function startExam() {
  if (panel.open) panel.close();
  unlockAudio();
  resetLights();
  sequence = focused ? [focusScene] : drawExam();
  // A single scene has no preceding command. Require a fresh operation on every retry.
  if (focused && focusScene !== 0) {
    lamp = scenes[focusScene][1] === 'low' ? 'high' : 'low';
    if (focusScene === 14) { lamp = 'park'; hazard = true; }
  }
  reports = [];
  index = voice && !focused ? -1 : 0;
  readCommand();
}

function recordLights() {
  if (!standalone) {
    send({action:'finished', reports, focus:focusScene});
    return;
  }
  let saved = false;
  try { saved = window.ExamHistory?.recordLights({training, reports, focus:focusScene}); } catch {}
  byId('saveWarning').hidden = !!saved;
}

function finishExam() {
  if (phase === 'end') return;
  cancelStep();
  setPhase('end');
  if (!embeddedFull) recordLights();
  if (deferReview) {
    byId('conclusion').textContent = '灯光考试已完成';
    byId('summary').textContent = '道路考试结束后统一查看成绩和复盘';
    return;
  }
  const passed = reports.every(row => row.correct);
  const message = focused ? '专项答对 ' + Number(passed) + ' / 1'
    : '场景答对 ' + reports.slice(1, 6).filter(row => row.correct).length + ' / 5　·　开灯' + (reports[0].correct ? '正确' : '错误') + '　·　关灯' + (reports[6].correct ? '正确' : '错误');
  const verdict = focused ? (passed ? '本题正确' : '本题错误')
    : (embeddedFull ? '灯光考试' : '模拟考试') + (passed ? '通过' : '未通过');
  byId('conclusion').textContent = verdict;
  byId('summary').textContent = message;
  byId('report').textContent = message;
  byId('answers').innerHTML = reports.map(({text,expected,actual,correct}, i) =>
    '<li class="' + (correct ? 'right' : 'wrong') + '"><span class="mark"><svg class="i"><use href="#' +
    (correct ? 'check' : 'close') + '"/></svg></span><div><span class="sr">' + (correct ? '正确' : '错误') + '</span>' +
    (focused ? '专项' : i === 0 ? '准备' : i === 6 ? '收尾' : '场景 ' + i) + ' · ' + text +
    '<small>' + (correct ? expected : '<em>实际操作　' + actual + '</em><br>参考答案　' + expected) + '</small></div></li>'
  ).join('');
  openPanel('review', verdict);
}

function openPanel(name, title) {
  byId('panelTitle').textContent = title;
  for (const section of panel.querySelectorAll('section')) section.hidden = section.id !== name;
  panel.showModal();
  panel.scrollTop = 0;
}

function pauseExam() {
  if (panel.open || byId('exam').hidden) return;
  if (phase === 'answer') {
    timeLeft = Math.max(0, deadline - performance.now());
    if (timeLeft === 0) {
      finishCommand();
      if (phase === 'end') return;
    }
  }
  cancelStep();
  setPhase('paused');
  openPanel('paused', '考试已暂停');
}

function resumeExam() {
  if (phase !== 'paused') return;
  panel.close();
  unlockAudio();
  readCommand(true);
}

function home() {
  panel.close();
  cancelStep();
  resetLights();
  setPhase('home');
}

function closePanel() {
  if (phase === 'paused') resumeExam();
  else panel.close();
}

function renderVoice() {
  byId('sound').setAttribute('aria-checked', String(voice));
  byId('sound').querySelector('use').setAttribute('href', voice ? '#speaker' : '#mute');
}

byId('sound').addEventListener('click', () => {
  voice = !voice;
  renderVoice();
  try { localStorage.setItem('night-exam-voice', voice ? 'on' : 'off'); } catch {}
  if (voice) unlockAudio();
  if (phase === 'intro' || phase === 'read') {
    if (phase === 'intro' && !voice) index = 0;
    readCommand(true);
  }
});
byId('start').onclick = byId('retry').onclick = byId('retryNow').onclick = startExam;
byId('goHome').onclick = byId('quit').onclick = home;
byId('showBank').onclick = () => openPanel('bank', '题库速览');
byId('showReview').onclick = () => openPanel('review', byId('conclusion').textContent);
byId('showHelp').onclick = () => openPanel('helpText', '操作说明');
byId('pauseExam').onclick = pauseExam;
byId('resume').onclick = resumeExam;
byId('closePanel').onclick = closePanel;
panel.addEventListener('cancel', event => { event.preventDefault(); closePanel(); });
panel.addEventListener('click', event => {
  if (event.target !== panel) return;
  const box = panel.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closePanel();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseExam(); });
window.addEventListener?.('blur', pauseExam);
window.addEventListener?.('pagehide', pauseExam);
byId('lightTraining').textContent = '科目三 · ' + trainingNames[training];
byId('lightFoot').hidden = strict;
byId('showReview').hidden = deferReview;
byId('reviewHistory').hidden = !standalone;
if (focused) {
  document.title = '灯光错题专项练习 · 科目三';
  byId('lightTitle').textContent = '灯光错题专项';
  byId('lightIntro').textContent = '只练当前错题，提示音结束后 5 秒内完成操作';
  byId('lightRules').textContent = '每轮练习一条指令，结束后可查看复盘并重练同一题。';
  byId('start').lastChild.textContent = '开始专项练习';
  byId('retry').lastChild.textContent = byId('retryNow').textContent = '再练此题';
  byId('goHome').textContent = '返回错题';
}
if (!strict) byId('scenes').innerHTML = scenes.slice(1, 14).map(([text, answer], i) =>
  '<li><span class="no">' + String(i + 1).padStart(2, '0') + '</span><span>' + text + '</span><strong class="' + answer + '">' + expected[answer] + '</strong></li>'
).join('');
renderVoice();
renderLamps();
setPhase('home');
byId('lightFallback').hidden = true;
byId('start').hidden = false;

// The standalone light simulator also runs inside the C2 training page.
if (!standalone) {
  document.documentElement.dataset.embedded = 'true';
  const back=document.createElement('button');
  back.className='tool';
  back.textContent='‹ 返回';
  back.addEventListener('click',()=>{
    if (phase !== 'home' && phase !== 'end') { pauseExam(); return; }
    send({action:'exit'});
  });
  document.querySelector('.brand').replaceChildren(back);
  document.querySelector('.brand').append('夜间灯光');
  byId('quit').onclick=()=>send({action:'exit'});
  if(embeddedFull){
    function proceed(){
      if(phase!=='end')return;
      send({action:'continue', reports});
    }
    if(!deferReview){
      byId('goHome').textContent='重考灯光';
      byId('goHome').onclick=startExam;
    }
    for(const id of ['retry','retryNow']){
      byId(id).textContent='继续道路考试';
      byId(id).onclick=proceed;
    }
    byId('start').lastChild.textContent='开始灯光考试';
  } else {
    byId('goHome').onclick=()=>send({action:'exit'});
  }
  send({action:'ready'});
}

// Public controls only. Room, door and circuit labels travel with the sealed model.
const messages={
  title:['全屋 3D','3D home tour'],
  loading:['加载中','Loading the model'],
  noKey:['请使用包含密钥的完整链接打开。','Open the full link, including the access key.'],
  secure:['请在支持安全连接的浏览器中打开。','Open this page over HTTPS in a supported browser.'],
  download:['加载失败，请刷新重试。','Download failed. Refresh the page to try again.'],
  unlock:['无法解锁，请检查链接是否完整。','Unable to unlock the model. Check that the link is complete.'],
  webgl:['浏览器未启用 WebGL 2，请开启硬件加速后重试。','WebGL 2 is unavailable. Enable hardware acceleration and try again.'],
  failed:['无法加载模型，请用新版浏览器刷新重试。','Unable to load the model. Try again in an up-to-date browser.'],
  canvas:['三维模型。拖动旋转，滚轮缩放，双击进入房间。点击门扇开关门，漫游时也可点击提示或按 F 键。漫游中用方向键或 WASD 行走，移动鼠标环顾，按 L 打开灯光控制，按 Esc 释放鼠标，再按 Esc 回到全屋。手机可拖动或转动设备。',
    '3D model. Drag to rotate, scroll or pinch to zoom, and double-click a room to enter. Click a door to open or close it. While walking, use the prompt or press F. Move with WASD or the arrow keys. Move the mouse to look around. Press L for lights. Press Esc to release the pointer and again for the overview. On a phone, drag or turn your device to look around.'],
  rooms:['选择房间','Choose a room'],
  views:['视角与灯光','Views and lighting'],
  reset:['全屋，重置视角','Reset overview'],
  overview:['全屋 · 重置视角','Reset overview'],
  plan:['平面俯视','Floor plan'],
  walk:['漫游','Walk'],
  enter:['进入室内','Start walkthrough'],
  resetRoom:['回到房间初始视角','Reset room view'],
  resetHere:['回到{}初始视角','Reset view in {}'],
  lights:['灯光控制','Lighting'],
  selectZone:['选择灯光区域','Choose a lighting zone'],
  allOn:['全开','All on'],
  allOff:['全关','All off'],
  turnOn:['开启{}所有灯','Turn on all lights in {}'],
  turnOff:['关闭{}所有灯','Turn off all lights in {}'],
  night:['夜晚模式','Night mode'],
  toDay:['切换到白天 · N','Switch to day · N'],
  toNight:['切换到夜晚 · N','Switch to night · N'],
  door:['门','door'],
  open:['开启{}','Open {}'],
  close:['关闭{}','Close {}'],
  raiseFront:['升起正面罗马帘','Raise front Roman shade'],
  raiseSide:['升起侧面罗马帘','Raise side Roman shade'],
  lowerFront:['放下正面罗马帘','Lower front Roman shade'],
  lowerSide:['放下侧面罗马帘','Lower side Roman shade'],
  drag:['拖动环顾，点击地面或用 WASD 行走','Drag to look around. Click the floor or use WASD to walk.'],
  locked:['WASD 行走 · L 调灯 · Esc 释放鼠标','WASD to walk · L for lights · Esc to release the pointer'],
  paused:['点击画面继续漫游 · Esc 回到全屋','Click to resume · Esc for overview'],
  motion:['转动手机或拖动环顾 · 轻点地面移动','Turn your phone or drag to look around. Tap the floor to move.'],
  swipe:['拖动环顾 · 轻点地面移动','Drag to look around. Tap the floor to move.']
}

export function preferredLanguage(browser){
  for(const tag of [...(browser.languages||[]),browser.language]){
    const code=tag?.toLowerCase().split(/[-_]/)[0]
    if(code==='zh'||code==='en')return code
  }
  return 'en'
}

export function localize(win){
  let language=preferredLanguage(win.navigator)
  const listeners=new Set()
  const t=(key,value='')=>messages[key][language==='zh'?0:1].replace('{}',value)
  const name=(names,raw)=>language==='zh'?raw:names[raw]
  const refresh=()=>{
    const next=preferredLanguage(win.navigator)
    if(next===language)return
    language=next
    for(const update of listeners)update()
  }
  win.addEventListener('languagechange',refresh)
  win.addEventListener('pageshow',refresh)
  const doc=win.document
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)refresh()})
  function onChange(fn){listeners.add(fn);fn()}
  onChange(()=>{
    doc.documentElement.lang=language==='zh'?'zh-CN':'en'
    doc.title=t('title')
    for(const el of doc.querySelectorAll('[data-text]'))el.textContent=t(el.dataset.text)
    for(const el of doc.querySelectorAll('[data-label]'))el.setAttribute('aria-label',t(el.dataset.label))
    for(const el of doc.querySelectorAll('[data-tip]'))el.title=t(el.dataset.tip)+(el.id==='lights'?' · L':'')
  })
  return {t,name,onChange}
}

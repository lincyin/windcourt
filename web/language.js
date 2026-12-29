const messages={
  loading:['正在加载模型','Loading model'],
  preparing:['正在准备场景','Preparing scene'],
  framing:['正在绘制画面','Drawing first view'],
  download:['模型下载中断，请检查网络。','Model download interrupted. Check your connection.'],
  retry:['重新加载','Try again'],
  unreachable:['无法走到这里，请换一个落点。','No clear path. Try another spot.'],
  enterTap:['{} · 轻点两次进入','{} · Double-tap to enter'],
  enterClick:['{} · 双击进入','{} · Double-click to enter'],
  webgl:['浏览器未启用 WebGL 2，请开启硬件加速后重试。','WebGL 2 is unavailable. Enable hardware acceleration and try again.'],
  failed:['无法加载模型，请用新版浏览器刷新重试。','Unable to load the model. Try again in an up-to-date browser.'],
  canvas:['三维模型。拖动旋转，滚轮缩放，双击进入房间。点击门扇开关门，漫游时也可点击提示或按 F 键。漫游中用方向键或 WASD 行走，移动鼠标环顾，按 L 打开灯光控制，按 Esc 释放鼠标，再按 Esc 回到全屋。手机可拖动或转动设备。',
    '3D model. Drag to rotate, scroll or pinch to zoom, and double-click a room to enter. Click a door to open or close it. While walking, use the prompt or press F. Move with WASD or the arrow keys. Move the mouse to look around. Press L for lights. Press Esc to release the pointer and again for the overview. On a phone, drag or turn your device to look around.'],
  rooms:['选择房间','Choose a room'],
  menswear:['衣帽间 · 男装','Closet · Men'],
  womenswear:['衣帽间 · 女装','Closet · Women'],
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
  scenesDay:['全屋场景 · 白天','Whole home · Day'],
  scenesNight:['全屋场景 · 夜晚','Whole home · Night'],
  arrive:['回家','Arrival'],
  dine:['用餐','Dining'],
  read:['阅读','Reading'],
  nightPath:['起夜','Night path'],
  arriveTip:['点亮玄关、客餐厅和岛台，关闭其他灯','Light the entry, living area, sideboard and island. Other lights turn off.'],
  dineTip:['点亮餐桌、岛台和周围的辅助灯，关闭其他灯','Light the table, island and nearby worktops. Other lights turn off.'],
  readTip:['点亮书房、休闲区、床头和过道，关闭其他灯','Light the study, reading nook, bedsides and passage. Other lights turn off.'],
  nightPathTip:['仅保留卧室到卫生间沿途的间接照明','Keep only indirect light along the routes to both bathrooms.'],
  undoScene:['恢复选场景前的灯光','Restore lighting from before scene selection'],
  sceneReset:['恢复默认','Reset'],
  sceneResetTip:['恢复默认灯光，作用于当前时段的全屋','Reset whole-home lighting for this time of day'],
  turnOn:['开启{}所有灯','Turn on all lights in {}'],
  turnOff:['关闭{}所有灯','Turn off all lights in {}'],
  night:['夜晚模式','Night mode'],
  toDay:['切换到白天 · N','Switch to day · N'],
  toNight:['切换到夜晚 · N','Switch to night · N'],
  door:['门','door'],
  fridge:['冰箱门','fridge door'],
  freezer:['冷冻抽屉','freezer drawer'],
  cabinet:['柜门','cabinet'],
  drawer:['抽屉','drawer'],
  washer:['洗衣机门','washer door'],
  dryer:['烘干机门','dryer door'],
  hatch:['检修盖','service hatch'],
  dispenser:['洗涤剂盒','dispenser'],
  tank:['储水盒','water tank'],
  dishwasher:['洗碗机门','dishwasher'],
  mirror:['镜柜','mirror cabinet'],
  snack:['零食柜','snack pantry'],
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
    for(const el of doc.querySelectorAll('[data-text]'))el.textContent=t(el.dataset.text)
    for(const el of doc.querySelectorAll('[data-label]'))el.setAttribute('aria-label',t(el.dataset.label))
    for(const el of doc.querySelectorAll('[data-tip]'))el.title=t(el.dataset.tip)+(el.id==='lights'?' · L':'')
  })
  return {t,name,onChange}
}

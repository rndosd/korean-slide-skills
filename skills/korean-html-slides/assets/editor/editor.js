(()=>{
 'use strict';
 const stage=document.querySelector('deck-stage'),panel=document.querySelector('.inspector'),$=id=>document.getElementById(id),keyOf=el=>el.dataset.editId||el.id;
 let selected=null,selection=[],edits={},history=[],future=[],editing=false,timer,gesture=null,marqueeMode=false;
 const storageKey='baoyu-ko:'+document.body.dataset.documentId+':'+location.pathname;
 const initial=new Map([...stage.querySelectorAll('[data-edit-id],.photo')].map(el=>[keyOf(el),{text:el.textContent,style:el.getAttribute('style'),src:el.getAttribute('src'),group:el.getAttribute('data-group-id')}]));
 const runtimeObjects=new Set(),isText=el=>el&&el.tagName!=='IMG'&&el.dataset.objectKind!=='shape';
 const frame=document.createElement('div');frame.className='object-frame';frame.hidden=true;
 frame.innerHTML='<button class="move-grip" type="button" aria-label="선택 항목 이동">✥ 이동</button>'+['nw','n','ne','e','se','s','sw','w'].map(d=>'<button type="button" class="resize-grip '+d+'" data-direction="'+d+'" aria-label="'+d+' 크기 조절"></button>').join('');document.body.append(frame);
 const marquee=document.createElement('div');marquee.className='marquee';marquee.hidden=true;document.body.append(marquee);
 const status=(s,error=false)=>{$('status').textContent=s;$('status').title=s+' · 이 브라우저에 임시 저장됩니다. 파일 보관은 HTML로 저장하세요.';$('status').classList.toggle('status-error',error)};
 function historyUI(){$('undo').disabled=!history.length;$('redo').disabled=!future.length}
 function keepHistory(){history.push(JSON.stringify(edits));if(history.length>50)history.shift();future=[];historyUI()}
 function writeDraft(){clearTimeout(timer);timer=null;try{const savedAt=new Date().toISOString();localStorage.setItem(storageKey,JSON.stringify({version:3,edits,savedAt}));const time=new Date(savedAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});status('브라우저 저장됨 · '+time);$('draft-note').textContent='마지막 임시 저장 '+time+' · 이 브라우저에 보관';return true}catch(e){status('임시 저장 공간 부족 · HTML로 저장하세요',true);return false}}
 function persist(){status('변경 내용 저장 중…');clearTimeout(timer);timer=setTimeout(writeDraft,300)}
 function syncChart(el){if(el.classList.contains('bar-value')){const n=Number(edits[keyOf(el)]?.text??el.textContent);if(Number.isFinite(n)&&n>=0)el.parentElement.style.setProperty('--value',n)}}
 function apply(){syncObjects();initial.forEach((base,id)=>{const el=document.getElementById(id);if(!el)return;const change=edits[id]||{};
  if(el.tagName==='IMG'){const src=change.src||base.src;if(el.getAttribute('src')!==src)el.src=src}else if(!el.isContentEditable&&el.textContent!==(change.text??base.text))el.textContent=change.text??base.text;
  if(base.style===null)el.removeAttribute('style');else el.setAttribute('style',base.style);Object.entries(change.styles||{}).forEach(([k,v])=>el.style.setProperty(k,v));
  const group=Object.hasOwn(change,'group')?change.group:base.group;if(group)el.dataset.groupId=group;else el.removeAttribute('data-group-id');syncChart(el);
 });applyAnimationEdits();if(selection.some(el=>!el.isConnected||el.style.visibility==='hidden'))setSelection(selection.filter(el=>el.isConnected&&el.style.visibility!=='hidden'));requestAnimationFrame(()=>{checkFit();placeFrame()})}
 function update(patch){if(!selected)return;const id=keyOf(selected);edits[id]={...(edits[id]||{}),...patch};apply();persist()}
 function updateStyle(key,value){for(const el of selection){if(el.tagName==='IMG')continue;const id=keyOf(el);edits[id]={...(edits[id]||{}),styles:{...(edits[id]?.styles||{}),[key]:value}}}apply();persist()}
 function checkFit(){const page=stage.querySelector('[data-deck-active] .page');if(!page)return;const box=page.getBoundingClientRect(),issues=[];
  for(const el of page.querySelectorAll('[data-edit-id],.photo')){if(el.style.visibility==='hidden')continue;const r=el.getBoundingClientRect();if(r.right>box.right+2||r.left<box.left-2||r.bottom>box.bottom+2||r.top<box.top-2)issues.push(el.tagName==='IMG'?'사진이 화면 경계를 벗어납니다':el.textContent.trim().slice(0,16));else if(el.tagName!=='IMG'&&el.scrollHeight>el.clientHeight+2)issues.push('상자보다 긴 문구: '+el.textContent.trim().slice(0,12))}
  $('warning').textContent=issues.length?'배치 확인 · '+issues.join(' · '):'';document.body.classList.toggle('has-layout-warning',!!issues.length)
 }
 function groupMembers(el){const group=el.dataset.groupId;if(!group)return[el];return [...el.closest('.page').querySelectorAll('[data-edit-id],.photo')].filter(x=>x.dataset.groupId===group&&x.style.visibility!=='hidden')}
 function setSelection(list,primary=list[0]){if(selected!==primary||list.length!==1)finishText();stage.querySelectorAll('[data-picked]').forEach(x=>x.removeAttribute('data-picked'));selection=[...new Set(list)];selected=selection.includes(primary)?primary:selection[0]||null;selection.forEach(x=>x.setAttribute('data-picked',''));refreshControls();checkFit();placeFrame()}
 function pick(el,{additive=false,individual=false,keep=false}={}){const members=individual?[el]:groupMembers(el);if(keep&&selection.includes(el)){selected=el;refreshControls();placeFrame();return}if(additive){const remove=members.every(x=>selection.includes(x));setSelection(remove?selection.filter(x=>!members.includes(x)):[...selection,...members],el)}else setSelection(members,el)}
 function refreshControls(){const multiple=selection.length>1,allText=selection.length>0&&selection.every(isText),isImage=selected?.tagName==='IMG',groups=new Set(selection.map(x=>x.dataset.groupId).filter(Boolean)),oneGroup=multiple&&groups.size===1&&selection.every(x=>x.dataset.groupId);
  $('selection-count').textContent=multiple?(oneGroup?'그룹 · ':'')+selection.length+'개 선택':selected?(isImage?'그림':isText(selected)?'문구':'도형'):'항목 선택';
  $('group').disabled=selection.length<2||oneGroup;$('ungroup').disabled=!groups.size;$('position-action').disabled=!selected;$('reset-item').hidden=!selected;
  $('quick-text').hidden=false;$('quick-text').querySelectorAll('button,input,select').forEach(el=>el.disabled=!allText);$('align').disabled=!allText;$('empty').hidden=!!selected;$('text-controls').hidden=!allText;$('image-controls').hidden=!isImage||multiple;$('multi-controls').hidden=!multiple;
  $('item-name').textContent=multiple?'선택 항목 속성':selected?(isImage?'사진 속성':'문구 속성'):'상세 설정';
  if(allText){const cs=getComputedStyle(selected);$('font').value=[...$('font').options].find(o=>o.value&&cs.fontFamily.includes(o.value))?.value||'Pretendard';$('size').value=parseFloat(cs.fontSize);$('line').value=(parseFloat(cs.lineHeight)/parseFloat(cs.fontSize)).toFixed(2);$('space').value=(parseFloat(cs.letterSpacing)||0).toFixed(1);$('align').value=['center','right'].includes(cs.textAlign)?cs.textAlign:'left'}else if(isImage)$('crop').value=parseFloat(getComputedStyle(selected).objectPosition)||50;
  if(allText&&multiple){const styles=selection.map(el=>getComputedStyle(el));if(new Set(styles.map(c=>c.fontFamily)).size>1)$('font').value='';if(new Set(styles.map(c=>c.fontSize)).size>1)$('size').value=''}
  for(const id of ['duplicate-object','delete-object','bring-front','send-back'])$(id).disabled=!selected;
  for(const id of ['shape-fill','shape-stroke'])$(id).disabled=!selection.length||!selection.every(el=>el.dataset.objectKind==='shape');
  if(allText){const c=getComputedStyle(selected);$('bold').setAttribute('aria-pressed',String(parseFloat(c.fontWeight)>=700));$('italic').setAttribute('aria-pressed',String(c.fontStyle==='italic'));$('underline').setAttribute('aria-pressed',String(c.textDecorationLine.includes('underline')))}
  const hex=color=>{const parts=color.match(/\d+/g);return parts&&parts.length>=3?'#'+parts.slice(0,3).map(n=>(+n).toString(16).padStart(2,'0')).join(''):'#173e33'};
  if(allText)$('text-color').value=hex(getComputedStyle(selected).color);if(selected?.dataset.objectKind==='shape'){$('shape-fill').value=hex(getComputedStyle(selected).backgroundColor);$('shape-stroke').value=hex(getComputedStyle(selected).borderColor)}
  if(!selected)$('object-size').textContent='';refreshAnimationControls()
 }
 function bounds(list=selection){const rs=list.map(el=>el.getBoundingClientRect());if(!rs.length)return null;const left=Math.min(...rs.map(r=>r.left)),top=Math.min(...rs.map(r=>r.top)),right=Math.max(...rs.map(r=>r.right)),bottom=Math.max(...rs.map(r=>r.bottom));return{left,top,right,bottom,width:right-left,height:bottom-top}}
 function placeFrame(){placeGuides();frame.hidden=!editing||!selected||!selected.closest('[data-deck-active]');if(frame.hidden)return;const r=bounds();Object.assign(frame.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});const limit=editing?document.querySelector('.contextbar').getBoundingClientRect().bottom+4:60;
  frame.querySelector('.move-grip').style.top=(r.top<limit+28?Math.max(3,limit-r.top):-28)+'px';frame.querySelector('.move-grip').textContent=selection.length>1?'✥ '+selection.length+'개 이동':'✥ 이동';
  frame.classList.toggle('typing',selected.isContentEditable);frame.classList.toggle('multi',selection.length>1);const scale=selected.closest('.page').getBoundingClientRect().width/1440;$('object-size').textContent=Math.round(r.width/scale)+' × '+Math.round(r.height/scale)+' · 슬라이드 좌표'
 }
 function refreshPhotoButton(){$('pick-photo').hidden=!stage.querySelector('[data-deck-active] .photo')}
 function properties(open=!document.body.classList.contains('show-properties')){document.body.classList.toggle('show-properties',open);$('properties').setAttribute('aria-expanded',String(open));window.dispatchEvent(new Event('resize'));requestAnimationFrame(placeFrame)}

 // Animation authoring shares the editor's draft and undo history.
 const animAttrs=['data-anim','data-anim-trigger','data-anim-order','data-anim-duration','data-anim-delay','data-anim-dir','data-anim-repeat','data-anim-auto-reverse','data-anim-scale','data-anim-rotate','data-anim-path'];
 const animBase=new Map();let animSequence=0;
 const animNames={'none':'없음','appear':'나타내기','fade-in':'페이드','fly-in':'날아오기','zoom-in':'확대','pulse':'강조'};
 const readAnim=el=>Object.fromEntries(animAttrs.filter(a=>el.hasAttribute(a)).map(a=>[a,el.getAttribute(a)]));
 function registerAnim(el){
  let id=el.id||el.dataset.animationId;
  if(!id){do{id='animation-'+(++animSequence)}while(stage.querySelector('[data-animation-id="'+id+'"]'));el.dataset.animationId=id}
  if(!animBase.has(id)||animBase.get(id).el!==el)animBase.set(id,{el,attrs:readAnim(el)});
  return id;
 }
 stage.querySelectorAll('[data-anim]').forEach(registerAnim);
 function animElement(id){return document.getElementById(id)||stage.querySelector('[data-animation-id="'+CSS.escape(id)+'"]')}
 function applyAnimationEdits(){
  for(const id of Object.keys(edits.__animations||{})){const el=animElement(id);if(el&&stage.contains(el))registerAnim(el)}
  for(const [id,base] of animBase){if(!base.el.isConnected)continue;const record=Object.hasOwn(edits.__animations||{},id)?edits.__animations[id]:base.attrs;
   animAttrs.forEach(a=>base.el.removeAttribute(a));
   if(record&&typeof record==='object')for(const a of animAttrs)if(record[a]!=null)base.el.setAttribute(a,String(record[a]));
  }
  if(editing)stage.setEditingMode(true);else stage.replayBuild();
 }
 function animationTargets(){
  return [...new Set(selection.map(el=>{
   if($('animation-scope').value==='element')return el;
   const group=el.closest('[data-anim],[data-animation-id]');
   return group&&group.closest('.page')===el.closest('.page')?group:el;
  }))];
 }
 function animationEntries(){
  const page=stage.querySelector('[data-deck-active] .page');
  return page?[...page.querySelectorAll('[data-anim]')].filter(el=>el.style.visibility!=='hidden').map((el,index)=>({el,index,order:Number(el.getAttribute('data-anim-order'))||0})).sort((a,b)=>a.order-b.order||a.index-b.index):[];
 }
 function animationLabel(el){return (el.querySelector('h3,h2,h1')||el).textContent.trim().replace(/\s+/g,' ').slice(0,65)||'그림 / 도형'}
 function animationTabActive(){return $('tab-animation').getAttribute('aria-selected')==='true'}
 function refreshAnimationControls(){
  const active=editing&&animationTabActive(),targets=animationTargets(),first=targets[0];
  $('animation-controls').hidden=!active;
  if(active){$('item-name').textContent='애니메이션 창';['text-controls','image-controls','multi-controls'].forEach(id=>$(id).hidden=true)}
  $('object-size').hidden=active;
  $('animation-target').textContent=first?(targets.length>1?targets.length+'개 개체':(($('animation-scope').value==='group'&&first!==selected?'현재 묶음: ':'선택 개체: ')+animationLabel(first))):'문구나 그림을 선택하세요.';
  for(const id of ['animation-effect','animation-start','animation-order','animation-duration','animation-apply'])$(id).disabled=!first;
  document.querySelectorAll('[data-animation-effect]').forEach(button=>{button.disabled=!first;button.setAttribute('aria-pressed',String(!!first&&button.dataset.animationEffect===(first.getAttribute('data-anim')||'none')))});
  const hasEffect=targets.some(el=>el.hasAttribute('data-anim'));
  $('animation-remove').disabled=!hasEffect;
  if(first){const effect=first.getAttribute('data-anim')||'none';
   if(![...$('animation-effect').options].some(o=>o.value===effect)){
    const option=document.createElement('option');option.value=effect;option.textContent='기존 효과: '+effect;$('animation-effect').append(option);
   }
   $('animation-effect').value=effect;$('animation-start').value=first.hasAttribute('data-anim')?(first.getAttribute('data-anim-trigger')||'after'):'click';
   $('animation-order').value=first.getAttribute('data-anim-order')||String(animationEntries().length+1);
   $('animation-duration').value=String((Number(first.getAttribute('data-anim-duration'))||240)/1000);
  }
  const entries=animationEntries(),list=$('animation-list');list.replaceChildren();
  entries.forEach(({el},index)=>{const button=document.createElement('button');button.type='button';button.className='animation-list-item';
   button.textContent=(index+1)+' · '+(animNames[el.getAttribute('data-anim')]||el.getAttribute('data-anim'))+' · '+animationLabel(el);
   button.title=button.textContent;button.setAttribute('aria-pressed',String(targets.includes(el)));
   button.onclick=()=>{const leaf=el.matches('[data-edit-id],.photo')?el:[...el.querySelectorAll('[data-edit-id],.photo')].find(x=>getComputedStyle(x).display!=='none');if(!leaf)return;$('animation-scope').value='group';pick(leaf,{individual:true});refreshAnimationControls()};list.append(button);
  });
  $('animation-empty').hidden=!!entries.length;
  const index=entries.findIndex(e=>targets.includes(e.el));
  $('animation-earlier').disabled=index<=0;$('animation-later').disabled=index<0||index>=entries.length-1;
 }
 function commitAnimation(effect=$('animation-effect').value){
  const targets=animationTargets();if(!targets.length)return;
  finishText();keepHistory();edits.__animations={...(edits.__animations||{})};
  const fallback=animationEntries().length+1,order=Math.max(1,Math.min(9999,Number($('animation-order').value)||fallback));
  const duration=Math.max(10,Math.min(60000,Math.round((Number($('animation-duration').value)||.24)*1000)));
  targets.forEach((el,i)=>{const id=registerAnim(el);edits.__animations[id]=effect==='none'?null:{...readAnim(el),'data-anim':effect,'data-anim-trigger':$('animation-start').value||'click','data-anim-order':String(order+i),'data-anim-duration':String(duration)}});
  apply();persist();refreshControls();status(effect==='none'?'애니메이션을 제거했습니다.':'애니메이션을 적용했습니다.');
 }
 function reorderAnimation(dir){
  const entries=animationEntries(),targets=animationTargets(),index=entries.findIndex(e=>targets.includes(e.el)),next=index+dir;
  if(index<0||next<0||next>=entries.length)return;
  finishText();keepHistory();[entries[index],entries[next]]=[entries[next],entries[index]];edits.__animations={...(edits.__animations||{})};
  entries.forEach(({el},i)=>{const id=registerAnim(el);edits.__animations[id]={...readAnim(el),'data-anim-order':String(i+1)}});
  apply();persist();refreshControls();
 }
 function openAnimationMenu(){if(!editing)toggle();ribbonTab('animation');properties(true);refreshAnimationControls()}
 $('animation-menu').onclick=openAnimationMenu;
 $('animation-pane').onclick=()=>{properties(true);refreshAnimationControls()};
 $('animation-apply').onclick=()=>commitAnimation();$('animation-remove').onclick=()=>commitAnimation('none');
 $('animation-earlier').onclick=()=>reorderAnimation(-1);$('animation-later').onclick=()=>reorderAnimation(1);
 $('animation-scope').onchange=refreshAnimationControls;
 document.querySelectorAll('[data-animation-effect]').forEach(button=>button.onclick=()=>commitAnimation(button.dataset.animationEffect));
 $('animation-preview').onclick=()=>{finishText();if(editing)toggle();stage.replayBuild()};

 // Compact vector commands retain accessible names and hover help.
 const iconPaths={
 save:'M5 3h12l4 4v14H3V3z M7 3v6h10V3 M7 21v-8h10v8',
 edit:'m4 16 12-12 4 4L8 20l-5 1z M14 6l4 4',
 play:'m8 4 13 8-13 8z', copy:'M8 8h13v13H8z M16 8V3H3v13h5',
 trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
 text:'M3 5h18 M12 5v15 M8 20h8', image:'M3 3h18v18H3z M3 17l6-7 5 5 3-3 4 5 M16 7h.01',
 rect:'M3 5h18v14H3z', circle:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
 select:'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5',
 sliders:'M4 3v18 M12 3v18 M20 3v18 M1 8h6 M9 16h6 M17 7h6',
 lines:'M4 5h16 M4 10h12 M4 15h16 M4 20h12',
 front:'M8 3h13v13H8z M8 8H3v13h13v-5', back:'M3 8h13v13H3z M8 8V3h13v13h-5',
 group:'M3 3h18v18H3z M7 7h5v5H7z M12 12h5v5h-5z',
 ungroup:'M3 8V3h5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5 M7 7h5v5H7z M12 12h5v5h-5z',
 grid:'M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18',
 guides:'M12 2v20 M2 12h20 M5 5h14v14H5z',
 home:'m3 10 9-7 9 7 M5 9v12h5v-7h4v7h5V9',
 plus:'M12 3v18 M3 12h18', format:'m4 3 7 0 0 8-7 0z M7 11v10 M11 6h9v6h-6v9',
 view:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 down:'m6 9 6 6 6-6', up:'m6 15 6-6 6 6',
 undo:'M8 4 3 9l5 5 M3 9h11a7 7 0 0 1 0 14', redo:'m16 4 5 5-5 5 M21 9H10a7 7 0 0 0 0 14',
 refresh:'M20 7V2l-4 4 M20 7a9 9 0 1 0 1 9'
 };
 function commandIcon(id,name,label){const el=typeof id==='string'?$(id):id;if(!el)return;el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[name]+'"/></svg>';el.setAttribute('aria-label',label);el.title=label;}
 function compactCommands(){const commands={undo:['undo','되돌리기 · Ctrl+Z'],redo:['redo','다시 실행 · Ctrl+Shift+Z'],'draft-save':['save','브라우저에 임시 저장 · Ctrl+S'],save:['save','HTML 파일로 저장 · Ctrl+Shift+S'],'duplicate-object':['copy','복제 · Ctrl+D'],'delete-object':['trash','삭제 · Delete'],'edit-text':['edit','문구 수정'],'paragraph-more':['lines','행간·자간 설정'],'marquee-tool':['select','영역 선택'],properties:['sliders','상세 속성'],'insert-text':['text','텍스트 상자 삽입'],'pick-photo':['refresh','기존 그림 교체'],'insert-rect':['rect','사각형 삽입'],'insert-circle':['circle','원 삽입'],'bring-front':['front','맨 앞으로'],'send-back':['back','맨 뒤로'],group:['group','그룹으로 묶기 · Ctrl+G'],ungroup:['ungroup','그룹 해제 · Ctrl+Shift+G'],'show-thumbnails':['grid','슬라이드 목록'],'show-guides':['guides','가운데 안내선'],'start-presentation':['play','발표 보기'],'tab-home':['home','홈'],'tab-insert':['plus','삽입'],'tab-format':['format','서식'],'tab-view':['view','보기']};for(const[id,[name,label]]of Object.entries(commands))commandIcon(id,name,label);
 const fileLabel=document.querySelector('label[for="insert-photo-file"]');fileLabel.querySelectorAll('span,svg').forEach(el=>el.remove());fileLabel.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+iconPaths.image+'"/></svg>');fileLabel.title='그림 삽입';$('insert-photo-file').setAttribute('aria-label','그림 삽입');
 for(const id of ['bold','italic','underline','font-grow','font-shrink'])$(id).title=$(id).getAttribute('aria-label');
 commandIcon('edit','edit','편집하기');commandIcon('ribbon-collapse','up','리본 접기 · Ctrl+F1');
 }
 compactCommands();

 function toggle(){finishText();editing=!editing;document.body.classList.toggle('is-editing',editing);stage.setEditingMode(editing);stage.toggleAttribute('no-rail',editing&&$('show-thumbnails').getAttribute('aria-pressed')!=='true');$('edit').setAttribute('aria-pressed',String(editing));commandIcon('edit',editing?'play':'edit',editing?'발표 보기':'편집하기');window.dispatchEvent(new Event('resize'));refreshPhotoButton();refreshAnimationControls();requestAnimationFrame(placeFrame)}
 $('edit').onclick=toggle;$('properties').onclick=()=>properties();$('close-properties').onclick=()=>properties(false);
 $('pick-photo').onclick=()=>{const image=stage.querySelector('[data-deck-active] .photo');if(image){pick(image);properties(true)}};
 $('draft-save').onclick=()=>{finishText();writeDraft()};
 function undo(){finishText();if(!history.length)return;future.push(JSON.stringify(edits));edits=JSON.parse(history.pop());apply();persist();refreshControls();historyUI()}
 function redo(){finishText();if(!future.length)return;history.push(JSON.stringify(edits));edits=JSON.parse(future.pop());apply();persist();refreshControls();historyUI()}
 $('undo').onclick=undo;$('redo').onclick=redo;
 for(const id of ['font','size','line','space','align']){$(id).addEventListener('focus',keepHistory);$(id).addEventListener('input',()=>{if(!selected)return;if(id==='font')updateStyle('font-family',`'${$(id).value}','Pretendard',sans-serif`);else if(id==='size')updateStyle('font-size',Math.max(12,Math.min(160,Number($(id).value)||12))+'px');else if(id==='line')updateStyle('line-height',Math.max(1,Math.min(2.2,Number($(id).value)||1.5)));else if(id==='space')updateStyle('letter-spacing',Math.max(-4,Math.min(10,Number($(id).value)||0))+'px');else updateStyle('text-align',$(id).value)})}
 $('crop').onfocus=keepHistory;$('crop').oninput=()=>{if(!selected||selected.tagName!=='IMG')return;const id=keyOf(selected);update({styles:{...(edits[id]?.styles||{}),'object-position':$('crop').value+'% center'}})};
 $('photo-file').onchange=()=>{const f=$('photo-file').files[0],target=selected;if(!f||target?.tagName!=='IMG')return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024){status('PNG·JPG·WebP, 8MB 이하 사진을 선택하세요',true);return}const reader=new FileReader();reader.onload=()=>{keepHistory();const id=keyOf(target);edits[id]={...(edits[id]||{}),src:reader.result};apply();persist()};reader.readAsDataURL(f)};
 $('reset-item').onclick=()=>{if(!selected)return;finishText();keepHistory();animationTargets().forEach(el=>{if(edits.__animations)delete edits.__animations[registerAnim(el)]});selection.forEach(el=>delete edits[keyOf(el)]);apply();persist();refreshControls()};
 function makeGroup(){finishText();if(selection.length<2)return;keepHistory();const group=crypto.randomUUID();selection.forEach(el=>{const id=keyOf(el);edits[id]={...(edits[id]||{}),group}});apply();persist();refreshControls()}
 function ungroup(){finishText();const groups=new Set(selection.map(el=>el.dataset.groupId).filter(Boolean));if(!groups.size)return;keepHistory();stage.querySelectorAll('[data-group-id]').forEach(el=>{if(groups.has(el.dataset.groupId)){const id=keyOf(el);edits[id]={...(edits[id]||{}),group:null}}});apply();persist();refreshControls()}
 $('group').onclick=makeGroup;$('ungroup').onclick=ungroup;
 function position(el){const t=(getComputedStyle(el).translate||'none').split(/\s+/);return{x:parseFloat(t[0])||0,y:parseFloat(t[1])||0}}
 function move(el,x,y){const id=keyOf(el),styles={...(edits[id]?.styles||{}),translate:x.toFixed(2)+'px '+y.toFixed(2)+'px'};edits[id]={...(edits[id]||{}),styles};el.style.translate=styles.translate}
 $('position-action').onchange=()=>{const action=$('position-action').value;$('position-action').value='';if(!selected||!action)return;finishText();keepHistory();const ref=selection.length>1?bounds():selected.closest('.page').getBoundingClientRect(),scale=selected.closest('.page').getBoundingClientRect().width/1440;const plans=selection.map(el=>{const r=el.getBoundingClientRect(),p=position(el);let dx=0,dy=0;if(action==='left')dx=ref.left-r.left;if(action==='right')dx=ref.right-r.right;if(action==='center')dx=ref.left+ref.width/2-r.left-r.width/2;if(action==='top')dy=ref.top-r.top;if(action==='bottom')dy=ref.bottom-r.bottom;if(action==='middle')dy=ref.top+ref.height/2-r.top-r.height/2;return{el,x:p.x+dx/scale,y:p.y+dy/scale}});plans.forEach(p=>move(p.el,p.x,p.y));persist();placeFrame();checkFit()};
 function storeText(el){const id=keyOf(el);edits[id]={...(edits[id]||{}),text:el.innerText.replace(/\r/g,'')};syncChart(el);persist();checkFit();placeFrame()}
 function finishText(){if(!selected?.isContentEditable)return;const el=selected;storeText(el);const text=edits[keyOf(el)].text;el.removeAttribute('contenteditable');el.removeAttribute('spellcheck');el.textContent=text;placeFrame()}
 function startText(){if(!isText(selected)||selection.length!==1||selected.isContentEditable)return;keepHistory();selected.setAttribute('contenteditable','plaintext-only');selected.setAttribute('spellcheck','false');selected.focus();placeFrame()}
 $('edit-text').onclick=()=>{if(selection.length>1)setSelection([selected]);startText()};
 stage.addEventListener('click',e=>{if(!editing)return;const el=e.target.closest('[data-edit-id],.photo');if(el){e.stopPropagation();if(!el.isContentEditable)e.preventDefault()}},true);
 stage.addEventListener('dblclick',e=>{const el=e.target.closest('[data-edit-id]');if(editing&&el){e.preventDefault();e.stopPropagation();pick(el,{individual:true});startText()}},true);
 stage.addEventListener('input',e=>{if(e.target.isContentEditable&&!e.isComposing)storeText(e.target)});stage.addEventListener('compositionend',e=>{if(e.target.isContentEditable)storeText(e.target)});
 stage.addEventListener('focusout',e=>{if(e.target===selected&&selected.isContentEditable)finishText()});
 stage.addEventListener('keydown',e=>{if(e.target.isContentEditable&&e.key==='Escape'){e.preventDefault();e.stopPropagation();finishText();selected.blur()}},true);
 function setMarquee(on){marqueeMode=on;$('marquee-tool').setAttribute('aria-pressed',String(on));document.body.classList.toggle('marquee-mode',on)}
 $('marquee-tool').onclick=()=>setMarquee(!marqueeMode);
 function beginGesture(e,kind,dir=''){if(!editing||!selected||e.button!==0)return;if(kind==='resize'&&selection.length>1)return;finishText();const el=selected,r=el.getBoundingClientRect(),scale=el.closest('.page').getBoundingClientRect().width/1440;
  gesture={kind,dir,startX:e.clientX,startY:e.clientY,scale,w:r.width/scale,h:r.height/scale,members:selection.map(el=>({el,...position(el)})),started:false};e.preventDefault();e.stopPropagation();e.target.setPointerCapture?.(e.pointerId)
 }
 frame.addEventListener('pointerdown',e=>{const grip=e.target.closest('button');if(grip)beginGesture(e,grip.dataset.direction?'resize':'move',grip.dataset.direction||'')});
 stage.addEventListener('pointerdown',e=>{if(!editing||e.button!==0)return;const page=e.target.closest('.page');if(!page)return;
  if(marqueeMode){finishText();gesture={kind:'marquee',page,startX:e.clientX,startY:e.clientY,add:e.shiftKey,prior:[...selection]};marquee.hidden=false;Object.assign(marquee.style,{left:e.clientX+'px',top:e.clientY+'px',width:'0px',height:'0px'});e.preventDefault();e.stopPropagation();e.target.setPointerCapture?.(e.pointerId);return}
  const el=e.target.closest('[data-edit-id],.photo');if(!el){setSelection([]);return}if(el.isContentEditable)return;if(e.shiftKey){pick(el,{additive:true});e.preventDefault();e.stopPropagation();return}pick(el,{keep:true});beginGesture(e,'move')
 },true);
 document.addEventListener('pointermove',e=>{if(!gesture)return;const g=gesture;if(g.kind==='marquee'){Object.assign(marquee.style,{left:Math.min(g.startX,e.clientX)+'px',top:Math.min(g.startY,e.clientY)+'px',width:Math.abs(e.clientX-g.startX)+'px',height:Math.abs(e.clientY-g.startY)+'px'});return}
  const dx=(e.clientX-g.startX)/g.scale,dy=(e.clientY-g.startY)/g.scale;if(!g.started&&Math.hypot(dx,dy)<3)return;if(!g.started){keepHistory();g.started=true;document.body.classList.add('object-dragging')}
  if(g.kind==='move')g.members.forEach(p=>move(p.el,p.x+dx,p.y+dy));else{const p=g.members[0];let{x,y}=p,w=g.w,h=g.h;if(g.dir.includes('e'))w=Math.max(40,g.w+dx);if(g.dir.includes('s'))h=Math.max(24,g.h+dy);if(g.dir.includes('w')){w=Math.max(40,g.w-dx);x+=g.w-w}if(g.dir.includes('n')){h=Math.max(24,g.h-dy);y+=g.h-h}move(p.el,x,y);const id=keyOf(p.el),styles={...edits[id].styles,width:w.toFixed(2)+'px',height:h.toFixed(2)+'px','max-width':'none','box-sizing':'border-box',flex:'none'};edits[id].styles=styles;Object.entries(styles).forEach(([k,v])=>p.el.style.setProperty(k,v))}placeFrame();checkFit()
 });
 function endGesture(commit=true){if(!gesture)return;const g=gesture;gesture=null;if(g.kind==='marquee'){if(commit){const r=marquee.getBoundingClientRect(),items=[...g.page.querySelectorAll('[data-edit-id],.photo')].filter(el=>{const b=el.getBoundingClientRect();return el.style.visibility!=='hidden'&&b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom});setSelection([...(g.add?g.prior:[]),...items.flatMap(groupMembers)])}marquee.hidden=true;setMarquee(false)}else if(g.started)persist();document.body.classList.remove('object-dragging')}
 document.addEventListener('pointerup',()=>endGesture());document.addEventListener('pointercancel',()=>endGesture(false));window.addEventListener('blur',()=>endGesture(false));
 stage.addEventListener('slidechange',()=>{finishText();setSelection([]);refreshPhotoButton();setMarquee(false);requestAnimationFrame(checkFit)});
 function save(){finishText();const draftSaved=writeDraft();const sections=[...stage.children].filter(el=>el.tagName==='SECTION').map(el=>{const c=el.cloneNode(true);[c,...c.querySelectorAll('*')].forEach(x=>[...x.attributes].filter(a=>a.name.startsWith('data-deck-')||['data-picked','contenteditable','spellcheck'].includes(a.name)).forEach(a=>x.removeAttribute(a.name)));c.removeAttribute('style');return c.outerHTML}).join('\n');
  const head=[...document.head.querySelectorAll('meta,title,style[data-bundle]')].map(n=>n.outerHTML).join('\n'),app=document.querySelector('.appbar').cloneNode(true),context=document.querySelector('.contextbar').cloneNode(true),inspector=panel.cloneNode(true);
  commandIcon(app.querySelector('#edit'),'edit','편집하기');app.querySelector('#edit').setAttribute('aria-pressed','false');app.querySelector('#status').textContent='저장한 문서를 열었습니다';app.querySelector('#undo').disabled=true;app.querySelector('#redo').disabled=true;app.querySelector('#presentation-help').open=false;context.querySelector('#selection-count').textContent='항목 선택';context.querySelector('#properties').setAttribute('aria-expanded','false');context.querySelector('#marquee-tool').setAttribute('aria-pressed','false');
  inspector.querySelector('#animation-controls').hidden=true;inspector.querySelector('#animation-list').replaceChildren();inspector.querySelector('#item-name').textContent='상세 설정';inspector.querySelector('#empty').hidden=false;['text-controls','image-controls','multi-controls','reset-item'].forEach(id=>inspector.querySelector('#'+id).hidden=true);inspector.querySelector('#warning').textContent='';inspector.querySelector('#object-size').textContent='';inspector.querySelector('#draft-note').textContent='변경 내용은 이 브라우저에 자동 임시 저장됩니다.';
  const script=id=>'<script id="'+id+'">'+$(id).textContent.replace(/<\/script/gi,'<\\/script')+'</scr'+'ipt>',license='<script type="application/json" id="font-licenses">'+$('font-licenses').textContent+'</scr'+'ipt>';
  const source='<!doctype html><html lang="ko"><head>'+head+'</head><body data-document-id="'+crypto.randomUUID()+'">'+app.outerHTML+context.outerHTML+$('canvas-hint').outerHTML+'<deck-stage width="1920" height="1080">'+sections+'</deck-stage>'+inspector.outerHTML+license+script('deck-engine')+script('editor-engine')+'</body></html>';
  const url=URL.createObjectURL(new Blob([source],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='baoyu-korean-edited.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(draftSaved?'HTML 다운로드 완료 · 브라우저에도 저장됨':'HTML 다운로드 완료 · 브라우저 저장 공간 부족')
 }
 $('save').onclick=save;
 // Ribbon commands use the same document state as direct manipulation.
 const guides=document.createElement('div');guides.className='guide-overlay';guides.hidden=true;document.body.append(guides);
 function placeGuides(){const page=stage.querySelector('[data-deck-active] .page');guides.hidden=!editing||!document.body.classList.contains('show-guides')||!page;if(guides.hidden)return;const r=page.getBoundingClientRect();Object.assign(guides.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})}
 function collapseRibbon(on=!document.body.classList.contains('ribbon-collapsed')){document.body.classList.toggle('ribbon-collapsed',on);$('ribbon-collapse').setAttribute('aria-expanded',String(!on));commandIcon('ribbon-collapse',on?'down':'up',(on?'리본 펼치기':'리본 접기')+' · Ctrl+F1');window.dispatchEvent(new Event('resize'));requestAnimationFrame(placeFrame)}
 function ribbonTab(name,expand=true){document.querySelectorAll('[data-tab]').forEach(tab=>{const active=tab.dataset.tab===name;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1});document.querySelectorAll('.ribbon-panel').forEach(p=>p.hidden=p.id!=='ribbon-'+name);if(expand)collapseRibbon(false);if(name==='animation')properties(true);refreshControls()}
 document.querySelectorAll('[data-tab]').forEach(tab=>{tab.onclick=()=>ribbonTab(tab.dataset.tab);tab.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();const tabs=[...document.querySelectorAll('[data-tab]')],next=tabs[(tabs.indexOf(tab)+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];ribbonTab(next.dataset.tab);next.focus()})});
 $('ribbon-collapse').onclick=()=>collapseRibbon();$('paragraph-more').onclick=()=>properties(true);$('start-presentation').onclick=()=>{if(editing)toggle()};
 $('show-thumbnails').onclick=()=>{const on=$('show-thumbnails').getAttribute('aria-pressed')!=='true';$('show-thumbnails').setAttribute('aria-pressed',String(on));stage.toggleAttribute('no-rail',!on);window.dispatchEvent(new Event('resize'));requestAnimationFrame(placeFrame)};
 $('show-guides').onclick=()=>{const on=!document.body.classList.contains('show-guides');document.body.classList.toggle('show-guides',on);$('show-guides').setAttribute('aria-pressed',String(on));placeGuides()};
 function commandStyle(key,value){if(!selected)return;finishText();keepHistory();selection.forEach(el=>{const id=keyOf(el);edits[id]={...(edits[id]||{}),styles:{...(edits[id]?.styles||{}),[key]:value}}});apply();persist();refreshControls()}
 [['bold','font-weight','700','400'],['italic','font-style','italic','normal'],['underline','text-decoration','underline','none']].forEach(([id,key,on,off])=>{$(id).onclick=()=>{const active=$(id).getAttribute('aria-pressed')==='true';commandStyle(key,active?off:on);if(id==='italic')selection.forEach(el=>{const k=keyOf(el);edits[k].styles['font-synthesis']='style';el.style.fontSynthesis='style'});persist()}});
 $('font-grow').onclick=()=>commandStyle('font-size',Math.min(160,(parseFloat(getComputedStyle(selected).fontSize)||36)+2)+'px');$('font-shrink').onclick=()=>commandStyle('font-size',Math.max(12,(parseFloat(getComputedStyle(selected).fontSize)||36)-2)+'px');
 ['text-color','shape-fill','shape-stroke'].forEach(id=>{$(id).onfocus=keepHistory;$(id).oninput=()=>{if(!selected)return;finishText();const key=id==='text-color'?'color':id==='shape-fill'?'background-color':'border-color';selection.forEach(el=>{const k=keyOf(el);edits[k]={...(edits[k]||{}),styles:{...(edits[k]?.styles||{}),[key]:$(id).value}}});apply();persist()}});
 function layerObjects(front){if(!selected)return;finishText();const page=selected.closest('.page'),z=front?Math.max(3,...[...page.querySelectorAll('[data-edit-id],.photo')].map(el=>parseInt(getComputedStyle(el).zIndex)||0))+1:0;
  if(selection.some(el=>!el.classList.contains('user-object'))){const old=[...selection];addObjects(old.map(el=>({...freeRecord(el,0,z),group:old.length===1?el.dataset.groupId:null})),{replace:old})}else commandStyle('z-index',String(z))
 }
 $('bring-front').onclick=()=>layerObjects(true);$('send-back').onclick=()=>layerObjects(false);
 function syncObjects(){const records=edits.__objects||{};for(const id of [...runtimeObjects])if(!records[id]){document.getElementById(id)?.remove();initial.delete(id);runtimeObjects.delete(id)}
  for(const [id,record] of Object.entries(records)){if(document.getElementById(id))continue;const page=[...stage.children].filter(el=>el.tagName==='SECTION')[record.slide]?.querySelector('.page');if(!page)continue;const el=document.createElement(record.kind==='image'?'img':record.kind==='shape'?'div':'p');el.id=id;el.dataset.editId=id;el.dataset.objectKind=record.kind;el.className='user-object'+(record.kind==='image'?' photo':record.kind==='shape'?' shape-object':'');el.textContent=record.text||'';el.setAttribute('style',record.style);if(record.kind==='image'){el.src=record.src;el.alt='추가한 그림'}page.append(el);initial.set(id,{text:el.textContent,style:record.style,src:record.src||null,group:null});runtimeObjects.add(id)}
 }
 function addObjects(records,{replace=[]}={}){finishText();keepHistory();replace.forEach(el=>{const id=keyOf(el);edits[id]={...(edits[id]||{}),styles:{...(edits[id]?.styles||{}),visibility:'hidden','pointer-events':'none'}}});const ids=records.map(()=> 'object-'+crypto.randomUUID());edits.__objects={...(edits.__objects||{})};records.forEach((record,i)=>{edits.__objects[ids[i]]=record;if(record.group)edits[ids[i]]={group:record.group}});if(ids.length>1){const group=crypto.randomUUID();ids.forEach(id=>edits[id]={group})}apply();setSelection(ids.map(id=>document.getElementById(id)));persist();return selection}
 function activeSlide(){const section=stage.querySelector('[data-deck-active]');return{page:section?.querySelector('.page'),slide:[...stage.children].filter(el=>el.tagName==='SECTION').indexOf(section)}}
 function insertObject(kind,extra={}){const{page,slide}=activeSlide();if(!page)return;const dark=page.matches('.b1,.b5,.b8'),style='position:absolute;left:420px;top:270px;width:'+(kind==='image'?'480':kind==='shape'?(extra.circle?'180':'280'):'560')+'px;height:'+(kind==='image'?'300':kind==='shape'?'180':'125')+'px;margin:0;max-width:none;box-sizing:border-box;z-index:4;'+(kind==='shape'?'background-color:#dce6d5;border:2px solid #173e33;border-radius:'+(extra.circle?'50%':'10px')+';':kind==='image'?'object-fit:cover;':'font-family:Pretendard,sans-serif;font-size:36px;line-height:1.4;color:'+(dark?'#ffffff':'#173e33')+';');const els=addObjects([{kind,slide,style,text:kind==='text'?'새 텍스트를 입력하세요':'',src:extra.src||null}]);if(kind==='text'){startText();const range=document.createRange();range.selectNodeContents(els[0]);const s=getSelection();s.removeAllRanges();s.addRange(range)}}
 $('insert-text').onclick=()=>insertObject('text');$('insert-rect').onclick=()=>insertObject('shape');$('insert-circle').onclick=()=>insertObject('shape',{circle:true});
 $('insert-photo-file').onchange=()=>{const f=$('insert-photo-file').files[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024){status('PNG·JPG·WebP, 8MB 이하 사진을 선택하세요',true);return}const reader=new FileReader();reader.onload=()=>insertObject('image',{src:reader.result});reader.readAsDataURL(f)};
 function freeRecord(el,offset=24,z=5){const{page,slide}=activeSlide(),p=page.getBoundingClientRect(),scale=p.width/1440,r=el.getBoundingClientRect(),cs=getComputedStyle(el),kind=el.tagName==='IMG'?'image':el.dataset.objectKind==='shape'?'shape':'text',props=['font-family','font-size','font-weight','font-style','font-synthesis','line-height','letter-spacing','text-align','text-decoration','color','background-color','border','border-radius','object-fit','object-position'];return{kind,slide,text:el.textContent,src:el.getAttribute('src'),style:'position:absolute;left:'+((r.left-p.left)/scale+offset)+'px;top:'+((r.top-p.top)/scale+offset)+'px;width:'+r.width/scale+'px;height:'+r.height/scale+'px;margin:0;max-width:none;box-sizing:border-box;z-index:'+z+';'+props.map(key=>key+':'+cs.getPropertyValue(key)+';').join('')}}
 function duplicateObjects(){if(!selected)return;finishText();addObjects(selection.map(el=>freeRecord(el)))}
 function deleteObjects(){if(!selected)return;finishText();keepHistory();selection.forEach(el=>{const id=keyOf(el);edits[id]={...(edits[id]||{}),styles:{...(edits[id]?.styles||{}),visibility:'hidden','pointer-events':'none'}}});setSelection([]);apply();persist()}
 $('duplicate-object').onclick=duplicateObjects;$('delete-object').onclick=deleteObjects;
 ribbonTab('home',false);
 document.addEventListener('keydown',e=>{const input=e.target.closest('input,textarea,select,[contenteditable]'),mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();if(mod&&key==='s'){e.preventDefault();e.stopPropagation();if(e.shiftKey)save();else{finishText();writeDraft()}return}if(input)return;if(e.target.closest('[role=tab]')&&e.key.startsWith('Arrow'))return;
  if(mod&&key==='z'){e.preventDefault();e.stopPropagation();e.shiftKey?redo():undo();return}if(editing&&mod&&key==='g'){e.preventDefault();e.stopPropagation();e.shiftKey?ungroup():makeGroup();return}
  if(editing&&mod&&key==='d'){e.preventDefault();e.stopPropagation();duplicateObjects();return}if(editing&&e.key==='F1'&&e.ctrlKey){e.preventDefault();e.stopPropagation();collapseRibbon();return}if(editing&&selected&&['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();deleteObjects();return}
  if(editing&&e.key==='Escape'){e.preventDefault();setMarquee(false);setSelection([]);return}
  if(editing&&selected&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();keepHistory();const n=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0,dy=e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0;selection.forEach(el=>{const p=position(el);move(el,p.x+dx,p.y+dy)});persist();placeFrame();checkFit()}
 },true);
 window.addEventListener('pagehide',()=>{finishText();if(timer)writeDraft()});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){finishText();if(timer)writeDraft()}});
 window.addEventListener('resize',()=>requestAnimationFrame(placeFrame));document.addEventListener('scroll',placeFrame,true);
 try{const stored=localStorage.getItem(storageKey);if(stored){const parsed=JSON.parse(stored);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){edits=parsed.version===3?parsed.edits:parsed;if(!edits||typeof edits!=='object'||Array.isArray(edits))edits={};apply();status('브라우저 임시 저장 복원됨');if(parsed.savedAt)$('draft-note').textContent='복원된 임시 저장 · '+new Date(parsed.savedAt).toLocaleString('ko-KR')}}}catch(e){status('임시 저장을 사용할 수 없습니다 · HTML로 저장하세요',true)}
 refreshControls();historyUI();refreshPhotoButton();document.fonts.ready.then(()=>requestAnimationFrame(()=>{checkFit();placeFrame()}));
})();


// Standalone presentation controls (serialized with editor-engine).
(()=>{
 'use strict';
 const stage=document.querySelector('deck-stage'),body=document.body;
 const editing=()=>body.classList.contains('is-editing');
 const restore=()=>body.removeAttribute('data-presentation-blank');
 const replay=()=>{if(!editing())stage.replayBuild()};
 async function fullscreen(fromStart=false){
  if(editing())document.getElementById('edit').click();
  if(fromStart)stage.goTo(0);
  replay();
  document.getElementById('presentation-help').open=false;
  setPresenting(true);
  try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen()}catch(e){/* Embedded browsers may disallow native fullscreen; keep the viewport presentation. */}
 }
 document.getElementById('build-replay').onclick=replay;
 document.getElementById('show-fullscreen').onclick=()=>fullscreen(false);
 function setPresenting(on){
  body.classList.toggle('is-slideshow',on);
  stage.toggleAttribute('no-rail',on);
  window.postMessage({__omelette_presenting:on},'*');
  window.dispatchEvent(new Event('resize'));
 }
 document.addEventListener('fullscreenchange',()=>setPresenting(!!document.fullscreenElement));
 document.addEventListener('click',e=>{
  if(!body.hasAttribute('data-presentation-blank')||e.button!==0)return;
  restore();e.preventDefault();e.stopImmediatePropagation();
 },true);
 document.addEventListener('keydown',e=>{
  const t=e.composedPath()[0];
  if(editing()||e.ctrlKey||e.metaKey||e.altKey||t?.isContentEditable||t?.closest?.('input,textarea,select'))return;
  const key=e.key.toLowerCase();if(t?.closest?.('button,summary,a[href]')&&['enter',' '].includes(key))return;let handled=true;
  if(body.hasAttribute('data-presentation-blank')&&['escape','b','w',' ','arrowright','enter','n','pagedown'].includes(key)){restore()}
  else if(key==='f5'){fullscreen(!e.shiftKey)}
  else if(key==='b'||key==='w'){body.setAttribute('data-presentation-blank',key==='b'?'black':'white')}
  else if(key==='t'){replay()}
  else if(key==='a'){stage.showBuild()}
  else if(key==='n'||key==='enter'){stage.next()}
  else if(key==='p'||key==='backspace'){stage.prev()}
  else if(key==='escape'){document.getElementById('presentation-help').open=false;if(!document.fullscreenElement&&body.classList.contains('is-slideshow'))setPresenting(false);else handled=false}
  else handled=false;
  if(handled){e.preventDefault();e.stopImmediatePropagation()}
 },true);
})();

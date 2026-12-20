const units=[
['Find your A','Tap the bottom string, then the top, then the bottom again. Both are A, an octave apart.',[6,1,6],[0,1,2],'Hear how the two A notes feel like home?'],
['Climb the scale','Play from low A to high A. These five distinct notes form the A minor pentatonic scale. Try one slow upward swipe.',[6,5,4,3,2,1],[0,1,2,3,4,5],'You played the whole scale.'],
['Make a melody','Skip from C to E, then step back down to A. Listen first and leave a little space after the E.',[6,5,3,4,5,6],[0,1,1.5,3,3.5,4],'That last A resolves the phrase.'],
['Bend the D','Play D in the middle, then tap near the far right of the same string to bend it up a half step. Finish on E.',[4,-4,3],[0,1,2],'D, E♭, E. That middle note adds a blues sound.'],
['Hold the pulse','Tap E four times, one tap per click. Your first tap starts the clock. Aim for even spacing at 72 BPM.',[3,3,3,3],[0,1,2,3],'Four evenly spaced notes. You held the pulse.'],
['Call and response','Listen for two short phrases. The first rises like a question. Pause, then answer it by walking down to A.',[6,5,3,2,3,4,5,6],[0,.5,1,2,4,4.5,5,6],'You played a question and an answer.'],
['Your first solo','The band is yours. Start on low A, choose four notes, then land on either A. Use at least two different pitches in the middle.',[6,0,0,0,0,7],[0,1,1.5,3,4,5],'You wrote a solo. Try recording it in free play.']
]
let training=false,unit=0,pos=0,demoing=false,clock=[],lastTap=0,choices=[],completed=[],saved,example=0
const learn=$('#learn'),advance=$('#advance'),demo=$('#demo'),msg=$('#message'),letters=['','A','G','E','D','C','A'],original=$('.caption').innerHTML,help=$('#help').onclick
try{completed=units.map((_,i)=>localStorage.getItem('drift.lesson.'+i)==='yes')}catch{}
function menu(){
if(recorder?.state==='recording'){popup('Finish your take','<p>Tap Stop and save your recording before starting a lesson.</p>');return}
if(training)stopDemo()
popup('Lessons','<small>'+completed.filter(Boolean).length+' of '+units.length+' complete</small>'+units.map(([title],i)=>'<button data-unit="'+i+'">'+(i+1)+'. '+title+(completed[i]?'<strong>✓</strong>':'')+'</button>').join('')+(training?'<button id="leave">Free play</button>':''))
modal.querySelectorAll('[data-unit]').forEach(el=>el.onclick=()=>{modal.close();startUnit(+el.dataset.unit)})
if(training)$('#leave').onclick=()=>{modal.close();leave()}
}
learn.onclick=menu
function beginBand(){
if(!running){enabled.splice(0,4,true,true,true,false);tempo.value=72;toggle()}
}
function startUnit(n){
init()
if(!training)saved=[running,enabled.slice(),tempo.value]
if(running)toggle()
training=true;unit=n;learn.textContent='Lessons';$('main').classList.add('study')
$('article').hidden=$('aside').hidden=false
$('#number').textContent='Lesson '+(unit+1)+' / '+units.length
$('#title').textContent=units[n][0];$('#tip').textContent=units[n][1]
$('.caption').textContent='Follow the gold dot'
$('#help').onclick=()=>{stopDemo();popup('Playing a lesson','<p>Tap the highlighted string or press its number key. The top A is 1 and the bottom A is 6. For a bend, tap the far right or hold Shift with the number.</p><p>Listen plays an example. Restart clears this attempt. Only Hold the pulse scores timing.</p><p>Choose Lessons to switch exercises or return to free play. Completion is saved in this browser.</p>')}
restart();paint()
}
function leave(){
stopDemo();if(running)toggle();training=false;$('.study').classList.remove('study')
$('article').hidden=$('aside').hidden=true;$('.caption').innerHTML=original;$('#help').onclick=help
enabled.splice(0,4,...saved[1]);tempo.value=saved[2];clearTargets();paint();if(saved[0])toggle()
}
function clearTargets(){document.querySelectorAll('.notes span').forEach(el=>el.className='')}
function say(text,cls=''){msg.textContent=text;msg.className=cls}
function label(n){return n===7?'A':n===0?'♪':letters[Math.abs(n)]}
function renderStep(){
const seq=units[unit][2],done=pos===seq.length,k=demoing?example:pos,target=demoing?sample()[k]:seq[k]
$('#score').innerHTML=seq.map((n,i)=>'<span class="'+(i<k?'done':i===k?'current':'')+'">'+(n<0?'D↗':label(choices[i]||n))+'</span>').join('')
clearTargets()
document.querySelectorAll('.notes span').forEach((el,i)=>{if(i+1===Math.abs(target)||target===7&&(i===0||i===5))el.className='target'+(target<0?' bend':'')})
advance.disabled=!done||demoing;advance.textContent=unit===units.length-1?'Free play':'Next lesson'
$('.caption').textContent=demoing?'Listen and watch':done?'Lesson complete':target===0?'Choose your note':target===7?'Land on either A':'Follow the gold dot'
}
function cue(){
const n=units[unit][2][pos]
return n===0?'Choose any string.':n===7?'Finish on high or low A.':n<0?'Bend D at the right edge.':'Play '+(n===6?'low ':n===1?'high ':'')+label(n)+' · string '+n
}
function clearClock(){clock.forEach(clearTimeout);clock=[]}
function later(fn,ms){clock.push(setTimeout(fn,ms))}
function stopDemo(){clearClock();lastTap=0;demoing=false;demo.textContent='Listen';if(training){renderStep();say(pos===units[unit][2].length?units[unit][4]:cue())}}
function restart(){pos=0;choices=[];stopDemo();if(unit===6)beginBand()}
$('#reset').onclick=restart
advance.onclick=()=>unit===units.length-1?leave():startUnit(unit+1)
function sample(){return unit===6?[6,5,3,2,3,1]:units[unit][2]}
const interval=60000/72
demo.onclick=()=>{
init();if(demoing){stopDemo();return}
restart();demoing=true;demo.textContent='Stop';say('Listen first. Your turn comes next.')
let times=units[unit][3]
sample().forEach((n,k)=>later(()=>{example=k;renderStep();if(unit===4)drum(2,ac.currentTime,.14);pluck(Math.abs(n)-1,n<0?.95:.5,ac.currentTime,true)},times[k]*interval))
later(()=>{stopDemo();say('Your turn. '+cue())},(times.at(-1)+1.15)*interval)
}
function pulse(){
clearClock();lastTap=performance.now()
for(let i=1;i<=4-pos;i++)later(()=>{drum(2,ac.currentTime,.14);msg.animate([{opacity:.35},{opacity:1}],250)},interval*i)
later(()=>{pos=0;lastTap=0;renderStep();say('Try again. Tap E to start the clicks.','miss')},interval*(4-pos)+275)
}
function checkNote(i,f){
if(!training||demoing)return
let seq=units[unit][2],n=seq[pos],key=i+1
if(n===undefined)return
if((n===7&&key!==1&&key!==6)||(n!==0&&n!==7&&key!==Math.abs(n))){say('You played '+letters[key]+'. '+cue(),'miss');return}
if(n!==0&&(n<0)!==(f>.86)){say(n<0?'Tap farther right, on the gold dot.':'That was a bend. Tap the middle.','miss');return}
if(unit===4){
if(!pos||!lastTap){pos=0;pulse()}
else{
let error=performance.now()-lastTap-pos*interval
if(Math.abs(error)>240){clearClock();pos=0;renderStep();say((error<0?'Early. ':'Late. ')+'Tap E to start again.','miss');return}
}}
if(n===0)choices[pos]=key===1?6:key
if(unit===6&&pos===4&&new Set(choices.slice(1,5)).size<2){say('Try a different string for this note.','miss');return}
pos++;renderStep()
if(pos===seq.length){
clearClock();say(units[unit][4],'win');completed[unit]=true
try{localStorage.setItem('drift.lesson.'+unit,'yes')}catch{}
}else say(unit===4?'Keep going · '+pos+' of 4':'Good. '+cue())
}

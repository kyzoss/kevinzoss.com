const $=s=>document.querySelector(s),c=$('canvas'),g=c.getContext('2d'),bg=document.createElement('canvas'),b=bg.getContext('2d'),pad=$('#strings'),modal=$('dialog')
const sessions=[
['Golden Hour',78,['#36205f','#b94b80','#ff8561','#ffc062','#99375e','#321d46','#110f20'],[0,1,2,3,0,1,4,3]],
['Marine Layer',66,['#0a2342','#396695','#77bcc0','#fbc9a5','#32617c','#172846','#090f20'],[2,5,0,0,2,5,4,3]],
['After Midnight',96,['#100832','#39227c','#a23993','#ff6676','#562568','#23143c','#09091b'],[4,0,1,5,4,0,2,3]]]
const chords=[['Am9',33,48,55,59,64],['G6',31,50,55,59,64],['Fmaj9',29,48,55,57,64],['Em7',28,50,55,59,64],['Dm9',26,48,53,57,64],['Cmaj9',36,50,55,59,64]]
let scene=0,W,H,R,box,particles=[],hits=[],running=false,beat=-1,active=0
function paint(){
W=c.clientWidth;H=c.clientHeight;R=Math.min(devicePixelRatio,2);box=pad.getBoundingClientRect();box.y+=scrollY
c.width=bg.width=W*R;c.height=bg.height=H*R;g.scale(R,R);b.scale(R,R)
let seed=472,r=()=>((seed=seed*16807%2147483647)/2147483647),p=sessions[scene][2],h=box.top-66,x=W*.716,a=Math.min(W*.155,h*.335),y=h-a*.67
function grad(t,d,colors){let l=b.createLinearGradient(0,t,0,d);colors.forEach((co,i)=>l.addColorStop(i/(colors.length-1),co));b.fillStyle=l;b.fillRect(0,t,W,d-t)}
grad(0,h,p.slice(0,4));grad(h,H,[p[4],p[5],p[6],p[6]])
for(let j=0;j<180;j++){b.fillStyle='rgba(255,246,212,'+r()*.7+')';b.fillRect(W*r(),h*r()*.62,r()*2,1.4)}
b.save();b.beginPath();b.rect(0,0,W,h);b.clip();b.beginPath();b.arc(x,y,a,0,7);b.fillStyle=scene===2?'#ffd3cf':'#fff1af';b.shadowBlur=a*.86;b.shadowColor='#ffba46';b.fill();b.restore()
b.save();b.beginPath();b.arc(x,y,a+.3,0,7);b.clip()
for(let j=0;j<10;j++){b.fillStyle=p[2];b.fillRect(x-a,y+a*(.025+j*.086),2*a,a*(.006+.004*j))}b.restore()
for(let j=0;j<84;j++){let xx=r()*W,yy=h*(.52+r()*.44);b.fillStyle='#ffc58d30';b.beginPath();b.ellipse(xx,yy,W*r()*.13,r()*2.4,0,0,7);b.fill()}
for(let j=0;j<4200;j++){let d=r()**2*(H-h)*.68,xx=r()*W;b.fillStyle=Math.abs(xx-x)<(a*.7+d)*r()?'#ffd18e':'#ffa78f';b.globalAlpha=(1-d/(H-h)/.68)**3*r()*(Math.abs(xx-x)<a?.95:.36);b.fillRect(xx,h+d,2+r()*(14+d*.22),.5+r()*1.8)}b.globalAlpha=1
for(let k=0;k<4;k++){
for(let side of [0,1]){
let end=W*(side?.23-k*.046:.64-k*.113),u=h+k*k*4,noise=0
b.fillStyle=[p[1]+'98',p[5]+'ae',p[5],p[6]][k];b.beginPath();b.moveTo(side*W,u)
for(let j=0;j<=end;j++){let f=j/end;noise=noise*.94+r()*3-1.5;let z=(1-f)*(h*(.23+k*.026)+Math.sin(f*16+k*2+side)*16+Math.sin(f*34)*5+noise);b.lineTo(side?W-j:j,u-z)}
b.closePath();b.fill()
}}
for(let j=0;j<5;j++){let xx=W*(.49+r()*.106),yy=h*(.33+r()*.22),s=3+r()*6;b.strokeStyle='#371e46';b.lineWidth=1.6;b.beginPath();b.moveTo(xx-s,yy-3);b.quadraticCurveTo(xx-2,yy-3,xx,yy);b.quadraticCurveTo(xx+3,yy-5,xx+s,yy-5);b.stroke()}
let img=b.getImageData(0,0,bg.width,bg.height),data=img.data
for(let j=0;j<data.length;j+=4){let v=(r()-.5)*19*(1-j/data.length);for(let k=0;k<3;k++)data[j+k]+=v}b.putImageData(img,0,0)
}
function glow(i,f){hits[i]=[performance.now(),f];for(let j=0;j<16;j++)particles.push([i,f,performance.now(),Math.random()*90-45,Math.random()*90+15])}
function frame(now){
let pr=pad.getBoundingClientRect();if(Math.abs(pr.top+scrollY-box.top)>1||Math.abs(pr.height-box.height)>1||Math.abs(pr.width-box.width)>1)paint()
g.drawImage(bg,0,0,W,H)
let left=box.left+32,w=box.width-(W>600?64:32),dy=box.height/6
for(let i=0;i<6;i++){
let y=box.top+(i+.5)*dy,[start,f]=hits[i]||[-1e4,0],t=(now-start)/1000,l=Math.exp(-4*t)
g.strokeStyle='rgba(255,219,166,'+(.62+l*.38)+')';g.lineWidth=.95+i*.18+l*2;g.shadowColor='#ff9b4a';g.shadowBlur=l*18;g.beginPath()
for(let j=0;j<=150;j++){let z=j/150;g.lineTo(left+w*z,y+l*dy*.39*Math.sin(z*Math.PI)*Math.cos(51*t-14*Math.abs(z-f)))}
g.stroke();g.fillStyle='#ffe7b7';for(let z of [0,1,f]){g.beginPath();g.arc(left+w*z,y,z===f?8*l:2.6,0,7);g.fill()}g.shadowBlur=0
}
particles=particles.filter(([i,f,s,v,u])=>{let t=(now-s)/1000;g.globalAlpha=Math.max(0,1-t);g.fillRect(left+w*f+v*t,box.top+(i+.5)*dy-u*t+65*t*t,2,2);return t<1});g.globalAlpha=1
requestAnimationFrame(frame)}
new ResizeObserver(paint).observe(c);paint();requestAnimationFrame(frame)
let ac,out,echo,noise,wave,stream,next,step=0,epoch=0,recorder,timer,mode=0
const layers=['Keys','Bass','Drums','Lead'],enabled=[true,true,true,false],tempo=$('input'),rec=$('#rec')
function init(){
if(ac){ac.resume();return}
ac=new (window.AudioContext||window.webkitAudioContext)()
ac.resume();out=ac.createDynamicsCompressor();out.threshold.value=-17;out.ratio.value=5;out.connect(ac.destination)
stream=ac.createMediaStreamDestination();out.connect(stream)
echo=ac.createDelay();echo.delayTime.value=.34;let feed=ac.createGain();feed.gain.value=.31
let filter=ac.createBiquadFilter();filter.frequency.value=2450;echo.connect(filter).connect(feed);feed.connect(echo);feed.connect(out)
noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);let d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
wave=ac.createPeriodicWave(new Float32Array(11),new Float32Array([0,1,.52,.28,.09,.16,.06,.045,.03,.01,.02]))
}
function note(n,t,d,v,kind='pluck',pan=0,bend=0){
let o=ac.createOscillator(),env=ac.createGain(),f=440*2**((n-69)/12),p=ac.createStereoPanner()
p.pan.value=pan;o.frequency.value=f
if(kind==='pluck'){
o.setPeriodicWave(wave);o.detune.setValueAtTime(-22,t);o.detune.linearRampToValueAtTime(0,t+.035);o.detune.linearRampToValueAtTime(bend,t+.23)
let lp=ac.createBiquadFilter();lp.frequency.setValueAtTime(4700,t);lp.frequency.exponentialRampToValueAtTime(780,t+d*.58);o.connect(lp).connect(env)
}else{o.type=kind==='bass'?'triangle':'sine';o.connect(env)}
env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(v,t+(kind==='keys'?.036:.007));env.gain.exponentialRampToValueAtTime(.0001,t+d)
env.connect(p).connect(out);if(kind==='pluck'||kind==='keys')p.connect(echo)
o.start(t);o.stop(t+d+.01)
}
function drum(type,t,vol){
let e=ac.createGain(),o
if(type===0){o=ac.createOscillator();o.frequency.setValueAtTime(148,t);o.frequency.exponentialRampToValueAtTime(45,t+.095);o.connect(e)}
else{o=ac.createBufferSource();o.buffer=noise;let f=ac.createBiquadFilter();f.type=type===1?'bandpass':'highpass';f.frequency.value=type===1?1750:7100;o.connect(f).connect(e)}
e.gain.setValueAtTime(vol,t);e.gain.exponentialRampToValueAtTime(.0001,t+[.42,.24,.105][type]);e.connect(out);o.start(t);o.stop(t+.45)
}
function showChord(id,k){
active=id;$('#chord').textContent=chords[id][0];document.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('lit',i===k))
}
const scale=[81,79,76,74,72,69]
$('.notes').innerHTML=['A','G','E','D','C','A'].map((n,i)=>'<span>'+n+'<b>'+(i+1)+'</b></span>').join('')
function pluck(i,f,t=ac.currentTime,auto=false){
note(scale[i],t,2.35,auto?.108:.19,'pluck',(f-.5)*1.2,f>.86?100:0)
if(auto){let a=epoch;setTimeout(()=>{if(a===epoch)glow(i,f)},Math.max(0,t-ac.currentTime)*1000)}else {glow(i,f);checkNote(i,f)}
}
function schedule(){
while(running&&next<ac.currentTime+.105){
if(next<ac.currentTime-.15)next=ac.currentTime+.02
let q=60/+tempo.value,j=step%16,bar=Math.floor(step/16)%8,id=sessions[scene][3][bar],ch=chords[id],t=next+(j%2?q*[.04,.015,.075][scene]:0),a=epoch
if(j%4===0)setTimeout(()=>{if(epoch===a)showChord(id,j/4)},(t-ac.currentTime)*1000)
if(enabled[0]&&[0,7,12].includes(j))ch.slice(2).forEach((n,k)=>{
let when=t+k*.021;note(n,when,q*(j?2.45:4.6),j?.055:.105,'keys',(k-1.5)*.25);note(n+12,when,.57,.018,'keys')})
if(enabled[1]&&[0,6,10,14].includes(j)){let n=ch[1]+(j===6?12:j===14?7:0);note(n,t,q*(j?1.55:2.8),.19,'bass');note(n+12,t,.57,.052,'keys')}
if(enabled[2]){
if([0,6,10].includes(j))drum(0,t,.37)
if(j===4||j===12){drum(1,t+.018,.155);note(55,t+.018,.19,.1,'keys')}
if(j%2===0||j===15)drum(2,t,j%4?.041:.067)
}
if(enabled[3]){
let phrase=[[0,3,2,5,4,9,3,10,2,14,1],[2,0,2,3,1,6,2,12,4],[2,2,3,4,2,7,1,8,0,13,2],[2,3,3,6,4,8,5]][(bar+scene)%4]
for(let k=1;k<phrase.length;k+=2)if(phrase[k]===j)pluck(phrase[k+1],.24+Math.random()*.51,t,true)
}
next+=q/4;step++
}}
setInterval(schedule,24)
function toggle(){
init();running=!running;epoch++;step=0;next=ac.currentTime+.035;schedule();button()
if(!running)showChord(sessions[scene][3][0],-1)
}
function button(){$('#play').innerHTML='<svg viewBox="0 0 24 24"><path d="'+(running?'M6 5h4v14H6zM14 5h4v14h-4z':'M7 4v16l13-8z')+'"/></svg>';$('#play').ariaLabel=running?'Pause band':'Play band'}
button();$('#play').onclick=toggle
layers.forEach((name,i)=>{let el=document.createElement('button');el.textContent=name;el.setAttribute('aria-pressed',enabled[i]);el.onclick=()=>{enabled[i]=!enabled[i];el.setAttribute('aria-pressed',enabled[i]);if(enabled[i]&&!running)toggle()};$('.mix').append(el)})
tempo.oninput=()=>$('#bpm').textContent=tempo.value
let touches=new Map()
function move(e){
if(!touches.has(e.pointerId))return
let i=Math.min(5,Math.max(0,Math.floor((e.clientY+scrollY-box.top)*6/box.height))),f=Math.min(.99,Math.max(.01,(e.clientX-box.left-32)/(box.width-(W>600?64:32)))),old=touches.get(e.pointerId)
if(old!==i){let dir=old<i?1:-1;for(let j=old===null?i:old+dir;j!==i+dir;j+=dir)pluck(j,f);touches.set(e.pointerId,i)}
}
pad.onpointerdown=e=>{init();pad.setPointerCapture(e.pointerId);touches.set(e.pointerId,null);move(e)}
pad.onpointermove=move;pad.onlostpointercapture=e=>touches.delete(e.pointerId)
document.onkeydown=e=>{if(e.repeat||modal.open)return;if(training&&e.code==="Space"&&e.target===document.body)return;if(/^Digit[1-6]$/.test(e.code)){init();pluck(+e.code.slice(-1)-1,e.shiftKey?.95:.5)}else if(e.code==='Space'&&e.target===document.body){e.preventDefault();toggle()}}
function popup(title,body){modal.innerHTML='<h2>'+title+'</h2>'+body+'<button id="close">Done</button>';$('#close').onclick=()=>modal.close();modal.showModal()}
$('#scene').onclick=()=>{
popup('Choose a session',sessions.map(([name,b],i)=>'<button data-index="'+i+'">'+name+' · '+b+' BPM</button>').join(''))
modal.querySelectorAll('[data-index]').forEach(el=>el.onclick=()=>{scene=+el.dataset.index;$('#scene span').textContent=sessions[scene][0];tempo.value=sessions[scene][1];tempo.oninput();epoch++;step=0;showChord(sessions[scene][3][0],-1);paint();modal.close();if(!running)toggle()})
}
$('#help').onclick=()=>popup('Play Pacific Drift','<p>Press play for the band. Swipe across the strings or use keys 1–6. Pluck near the right edge to bend a note.</p><p>Each session uses the same five notes over different chords. Tap the session name to switch grooves.</p><p>Toggle Lead for a solo, then turn it off and answer with your own. Record captures the mix directly, without your microphone. Tap Stop to listen and save.</p>')
rec.onclick=()=>{
if(recorder?.state==='recording'){recorder.stop();clearInterval(timer);rec.textContent='Record';rec.classList.remove('on');return}
try{
init();let chunks=[],name=sessions[scene][0];recorder=new MediaRecorder(stream.stream)
recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
recorder.onstop=()=>{let type=chunks[0]?.type||recorder.mimeType,url=URL.createObjectURL(new Blob(chunks,{type}));if(running)toggle();if(modal.open)modal.close();popup('Your take','<audio controls src="'+url+'"></audio><a download="Pacific Drift - '+name+'.'+(type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm')+'" href="'+url+'">Save audio</a>');modal.onclose=()=>{setTimeout(()=>URL.revokeObjectURL(url),60000);modal.onclose=null}}
recorder.start();if(!running)toggle();rec.classList.add('on');rec.textContent='Stop 0:00';let n=0;timer=setInterval(()=>{n++;rec.textContent='Stop '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0')},1000)
}catch{popup('Recording unavailable','<p>Try recording in a recent version of Safari or Chrome.</p>')}
}

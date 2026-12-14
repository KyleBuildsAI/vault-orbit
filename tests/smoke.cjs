const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.SHELL_EXE,args:['--enable-unsafe-swiftshader']})
try {
const page=await browser.newPage({viewport:{width:1000,height:720}})
const errors=[]
page.on('pageerror',e=>{errors.push(e.message); console.log(e.stack?.slice(0,500))})
await page.setContent('<style>body{margin:0;background:#161622;--text-muted:#999ab5;--text-accent:#daaaff;--interactive-accent-hover:white}.view-content{width:100vw;height:100vh}</style><div class="view-content"></div>')
await page.addStyleTag({path:'styles.css'})
await page.evaluate(()=>{
class Events { listeners={}; on(k,f){(this.listeners[k]??=new Set()).add(f);return {}} off(k,f){this.listeners[k].delete(f)} trigger(k,...a){this.listeners[k]?.forEach(f=>f(...a))}}
class Plugin{register(){} registerEvent(){} registerView(k,f){this[k]=f} addCommand(){} addRibbonIcon(){} async loadData(){return null} async saveData(data){window.saved=data}}
class ItemView{constructor(){this.containerEl=document.body;this.contentEl=document.querySelector('.view-content');this.app=window.app}}
class Control {setButtonText(){return this}setIcon(){return this}setTooltip(){return this}onClick(){return this}setDisabled(){return this}setName(){return this}addToggle(){return this}setClass(){return this}addSlider(){return this}}
window.createSpan = () => document.createElement("span");
window.createSvg = tag => document.createElementNS("http://www.w3.org/2000/svg", tag);
Node.prototype.instanceOf = function (type) { return this instanceof type; };
window.createEl=tag=>document.createElement(tag)
window.createDiv=({cls})=>Object.assign(document.createElement('div'),{className:cls})
HTMLElement.prototype.createDiv=function(opts){const d=createDiv(opts);this.append(d);return d}
HTMLElement.prototype.empty=function(){this.replaceChildren()}
window.module={exports:{}}
window.require=k=>({Events,Plugin,ItemView,ButtonComponent:Control,Setting:Control,ExtraButtonComponent:Control,getAllTags:()=>[],addIcon(){}})
const files=Array.from({length:241},(_,i)=>({name:'Note '+i,path:'N'+i+'.md',extension:'md'}))
files.forEach((file,i)=>file.stat={ctime:+new Date(2026,0,i===0?1:i===1?40:95),mtime:+new Date(2026,0,1)})
files.push({name:'Photo.png',path:'Photo.png',extension:'png'})
const links={}
for(let i=0;i<240;i++){
 const row=links[files[i].path]={}
 row[files[Math.floor(i/20)*20].path]=1
 if(i%20===0)row[files[(i+20)%240].path]=1
 if(i%20===1)links[files[i-1].path][files[i].path]=1
}
window.app={vault:Object.assign(new Events(),{getFiles:()=>files,getMarkdownFiles:()=>files.filter(x=>x.extension==='md')}),workspace:Object.assign(new Events(),{containerEl:document.body}),metadataCache:Object.assign(new Events(),{getFileCache(){},resolvedLinks:links})}
})
await page.addScriptTag({content:"(()=>{"+require('fs').readFileSync('main.js','utf8')+"})();"})
await page.evaluate(async()=>{
 window.p=new module.exports.default();p.app=app;await p.onload()
 window.v=p['vault-orbit-map']({});await v.onOpen();window.f=v.forceGraph;window.g=f.instance
})
await page.waitForTimeout(2100)
await page.screenshot({path:'.qa/preview.png'})
const bars = await page.locator('.pg-bars i').evaluateAll(items => items.map(item => item.getBoundingClientRect()))
assert.equal(bars.length,3)
assert(bars[0].height >= 4 && bars[1].height === bars[0].height && bars[2].height > bars[0].height)
assert(bars[1].left - bars[0].right <= 4 && bars[2].left - bars[1].right <= 4)
for (const [i,bar] of bars.entries()) {
 await page.mouse.move(bar.x + bar.width / 2, bar.y + 1)
 assert.match(await page.locator('.pg-readout').innerText(),i===2 ? /239 notes/ : /1 note/)
}
await page.getByLabel('Jump to date').fill('2026-01-28')
assert.equal(await page.evaluate(()=>f.slice.shown.length),1)
const started=await page.evaluate(()=>performance.now())
await page.getByRole('button',{name:'Play timeline'}).click()
await page.waitForFunction(()=>{
 if(f.slice.shown.length!==2)return false
 document.querySelector('.pg-play').click()
 return true
},undefined,{timeout:9500})
assert.equal(await page.getByLabel('Jump to date').inputValue(),'2026-02-09')
assert((await page.evaluate(()=>performance.now()))-started>=5500,'1x sparse interval is now 5.6 seconds')
await page.getByRole('button',{name:'Show all'}).click()
console.log('Three active days over 95 days, skipped directly to the next change')
console.log(await page.evaluate(async()=>{
 const {nodes,links}=g.graphData()
 const check=(v,m)=>{if(!v)throw Error(m)}
 check(nodes.length===241 && links.length===240,'edges '+links.length)
 check(!nodes.some(n=>n.isAttachment),'hidden files should never enter the simulation')
 check(nodes.every(n=>Number.isFinite(n.z)),'depth')
 check(new Set(nodes.map(g.nodeColor())).size>=4,'colors')
 p.app.workspace.getActiveFile=()=>({path:'N0.md'})
 check(p.field(true).nodes.length===22,'local')
 check(typeof p.field().links[0].source==='string','snapshot')
 await p.update({autoOrbit:true})
 check(g.controls().autoRotate && saved.autoOrbit,'orbit setting')
 const scene=document.querySelector('.pg-scene')
 scene.dispatchEvent(new PointerEvent('pointerenter'))
 f.onNodeHover(nodes[0]);check(!g.controls().autoRotate && f.over===nodes[0],'pause')
 const style=f.light.style
 check(nodes.every(n=>style.focus(n)>=0) && links.every(l=>style.linkFocus(l)===0),'no fading on hover')
 f.select([nodes[0]],false)
 check(nodes.some(n=>style.focus(n)===-1) && style.linkFocus(nodes[0].links[0])===1,'deliberate focus')
 f.select([],false)
 f.onNodeHover(null);check(g.controls().autoRotate,'resume')
 f.onNodeHover(nodes[0])
 scene.dispatchEvent(new PointerEvent('pointerleave'))
 f.onNodeHover(nodes[1])
 check(g.controls().autoRotate && !f.over,'moving onto a panel must clear stale hover')
 window.startX=g.camera().position.x
 app.vault.getFiles().push({name:'New',path:'New.md',extension:'md'});app.metadataCache.trigger('resolved')
 return 'Graph and settings passed'
}))
await page.waitForTimeout(700)
await page.evaluate(async()=>{
 if(g.camera().position.x===window.startX)throw Error('no orbit')
 if(g.graphData().nodes.length!==242)throw Error('no update')
 const before=g.graphData()
 app.vault.getFiles()[0].stat={mtime:1234567,ctime:1230000}
 app.metadataCache.trigger('resolved')
 await new Promise(resolve=>setTimeout(resolve,450))
 if(g.graphData()!==before || g.graphData().nodes[0].modified!==1234567)throw Error('metadata refresh restarted layout or lost edit')
 await p.update({doShowAttachments:true})
 if(g.graphData().nodes.length!==243)throw Error('attachment toggle missing')
 await p.update({doShowAttachments:false})
 if(g.graphData().nodes.length!==242)throw Error('hidden attachment remained in layout')
 await v.onClose()
})
assert.deepEqual(errors,[])
console.log('Refresh, camera motion and teardown passed')
} finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})


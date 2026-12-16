// Testa as contas do host.jsx com um Premiere de mentira: node tests/host.test.js
const fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(require('path').join(__dirname,'..','extension','jsx','host.jsx'),'utf8');
function Time(){this.seconds=0}
function prop(v,keys){ // keys: {sec:value}
  return {v, k:keys||null,
    isTimeVarying(){return !!this.k},
    getKeys(){return Object.keys(this.k).map(s=>{const t=new Time();t.seconds=+s;return t})},
    getValueAtKey(t){return this.k[t.seconds]},
    setValueAtKey(t,v){this.k[t.seconds]=v},
    getValueAtTime(t){ // linear interp
      const ks=Object.keys(this.k).map(Number).sort((a,b)=>a-b);const s=t.seconds;
      if(s<=ks[0])return this.k[ks[0]]; if(s>=ks[ks.length-1])return this.k[ks[ks.length-1]];
      for(let i=0;i<ks.length-1;i++)if(s>=ks[i]&&s<=ks[i+1]){const a=this.k[ks[i]],b=this.k[ks[i+1]],f=(s-ks[i])/(ks[i+1]-ks[i]);
        return Array.isArray(a)?[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]:a+(b-a)*f}},
    getValue(){return this.v}, setValue(v){this.v=v}};
}
function list(a){const o=a.slice();o.numItems=a.length;return o}
function clip(o){
  const m=o.m, props=list([prop(m.pos,m.posK),prop(m.scale,m.scaleK),prop(m.sw||m.scale),prop(m.uni!==false),prop(m.rot||0),prop(m.anc),prop(0),prop(m.cl||0),prop(m.ct||0),prop(m.cr||0),prop(m.cb||0)]);
  const comps=[{matchName:'AE.ADBE Opacity',displayName:'Opacity',properties:list([prop(100)])},{matchName:'AE.ADBE Motion',displayName:'Motion',properties:props}];
  let tprops=null;
  if(o.t){const t=o.t;tprops=list([prop(t.anc),prop(t.pos),prop(true),prop(t.scale||100),prop(100),prop(0),prop(0),prop(t.rot||0)]);
    comps.push({matchName:'AE.ADBE Geometry2',displayName:'Transform',properties:tprops});}
  return {mediaType:'Video',components:list(comps),start:{seconds:0},end:{seconds:10},inPoint:{seconds:0},
    projectItem:{getProjectMetadata(){return '<x:Column.Intrinsic.VideoInfo>'+o.w+' x '+o.h+' (1.0)</x>'}},m:props,t:tprops};
}
let sel=[];
const ctx={Time,Math,Number,String,isNaN,app:{version:'25',project:{activeSequence:{frameSizeHorizontal:1920,frameSizeVertical:1080,getSelection(){return sel},getPlayerPosition(){return {seconds:2}}}}}};
vm.createContext(ctx);vm.runInContext(src,ctx);
const run=s=>vm.runInContext(s,ctx);
function bounds(c){return run('(function(){var l=da_selected(app.project.activeSequence);return da_bounds(da_state(l['+sel.indexOf(c)+'], da_timeFromSecs(2)));})()')}
const near=(a,b)=>Math.abs(a-b)<1e-6;
let fail=0;function eq(name,a,b){const ok=JSON.stringify(a,(k,v)=>typeof v==='number'?Math.round(v*1000)/1000:v)===JSON.stringify(b,(k,v)=>typeof v==='number'?Math.round(v*1000)/1000:v);console.log(ok?'ok  ':'FAIL',name,ok?'':JSON.stringify(a)+' vs '+JSON.stringify(b));if(!ok)fail++}

// 1: 1000x500 image, scale 50, rot 30, crop left 10%
let c=clip({w:1000,h:500,m:{pos:[0.3,0.4],anc:[0.5,0.5],scale:50,rot:30,cl:10}});sel=[c];
let b0=bounds(c);
console.log(run('da_anchor("0","0","1","1")'));
eq('anchor TL keeps bounds',bounds(c),b0);
eq('anchor now at content TL',[c.m[5].v[0]*1000,c.m[5].v[1]*500],[100,0]);
console.log(run('da_align("left","seq")'));
eq('align left x0=0',bounds(c).x0,0);
run('da_align("bottom","seq")');eq('align bottom',bounds(c).y1,1080);
run('da_align("hcenter","seq")');let bb=bounds(c);eq('hcenter',(bb.x0+bb.x1)/2,960);
console.log(run('da_undo()'));bb=bounds(c);eq('undo restores',bb.y1,1080);

// 2: with Transform + keyframed position
c=clip({w:1920,h:1080,m:{pos:[0.2,0.5],posK:{0:[0.2,0.5],5:[0.8,0.5]},anc:[0.5,0.5],scale:40,rot:-15},t:{anc:[0.5,0.5],pos:[0.6,0.4],scale:80,rot:10}});sel=[c];
const bAt=s=>run('(function(){var l=da_selected(app.project.activeSequence);return da_bounds(da_state(l[0], da_timeFromSecs('+s+')));})()');
const k0=bAt(0),k5=bAt(5),k2=bAt(2);
console.log(run('da_anchor("1","1","1","1")'));
eq('transform+keys bounds@0',bAt(0),k0);eq('bounds@5',bAt(5),k5);eq('bounds@2',bAt(2),k2);
eq('transform anchor BR',[c.t[0].v[0],c.t[0].v[1]],[1,1]);
run('da_align("top","seq")');eq('top@playhead',bAt(2).y0,0);eq('anim kept: dx between keys',bAt(5).x0-bAt(0).x0,k5.x0-k0.x0);

// 3: selection align two clips
const a=clip({w:800,h:800,m:{pos:[0.2,0.3],anc:[0.5,0.5],scale:30}}),d=clip({w:800,h:800,m:{pos:[0.7,0.6],anc:[0.5,0.5],scale:20}});sel=[a,d];
const ref=Math.min(bounds(a).x0,bounds(d).x0);
console.log(run('da_align("left","sel")'));eq('sel left a',bounds(a).x0,ref);eq('sel left d',bounds(d).x0,ref);
sel=[a];console.log(run('da_align("left","sel")'));
// 4: alt (no compensation): anchor center->TL, image moves so TL at position
c=clip({w:1000,h:1000,m:{pos:[0.5,0.5],anc:[0.5,0.5],scale:100}});sel=[c];run('da_anchor("0","0","0","1")');eq('alt: TL at pos',[bounds(c).x0,bounds(c).y0],[960,540]);
process.exit(fail?1:0);

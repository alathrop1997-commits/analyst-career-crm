'use strict';
const by=id=>document.getElementById(id);
const USER_KEY='analystCareerCRM_user_v2';
let data=null, sample=false, request=0;
const now=()=>new Date().toISOString().slice(0,10);
function state(){try{const x=JSON.parse(localStorage.getItem(USER_KEY));if(x&&Array.isArray(x.opportunities))return x}catch{}return {contactState:{},companyState:{},agencyState:{},opportunities:[],customContacts:[],customCompanies:[],customAgencies:[]}}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function safeURL(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function recent(x){return (!x.deadline||x.deadline>=now())&&Date.parse(now())-Date.parse(x.lastSeen)<=7*86400000}
function line(parent,label,value){if(!value)return;const p=node('p');p.append(node('strong',label+': '),document.createTextNode(value));parent.append(p)}
function link(parent,label,value){const href=safeURL(value);if(!href)return;const a=node('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';parent.append(a,document.createTextNode(' · '))}
function saved(x,s){return s.opportunities.some(o=>o.feedId===x.id||(safeURL(o.url)&&safeURL(o.url)===safeURL(x.url)))}
function save(x){if(sample)return;try{const s=state();if(saved(x,s))return; s.opportunities.push({id:'o_'+crypto.randomUUID(),feedId:x.id,pipeline:x.track,company:x.company,jobTitle:x.title,country:'',workMode:x.workMode,employmentType:x.employmentType,compensation:x.compensation,currency:x.currency,status:'Saved',priority:x.fit,dateApplied:'',contact:x.contact,url:x.url,nextFollowUp:'',sourceUrl:x.sourceUrl,deadline:x.deadline,fitReason:x.fitReason,restrictions:x.restrictions,outreachAngle:x.outreachAngle});localStorage.setItem(USER_KEY,JSON.stringify(s));by('message').textContent='Saved to the existing Opportunities tracker in this browser.';render()}catch{by('message').textContent='Could not save locally. Check browser storage permissions.'}}
function render(){
 const s=state(),all=data?.items||[],active=all.filter(recent),list=all.filter(x=>(by('fresh').value==='all'||recent(x))&&(!by('track').value||x.track===by('track').value)&&(!by('fit').value||x.fit===by('fit').value));
 by('total').textContent=data?active.length:'—';by('high').textContent=data?active.filter(x=>x.fit==='High').length:'—';by('saved').textContent=s.opportunities.length;by('due').textContent=s.opportunities.filter(x=>x.status!=='Closed'&&x.nextFollowUp&&x.nextFollowUp<=now()).length;
 by('updated').textContent=data?(sample?'SAMPLE ONLY — no live opportunities':'Last successful research: '+(data.lastRefresh||'Not run yet')+' • Verify listing status at the source before applying.'):'';
 const root=by('results');root.replaceChildren();root.className='';
 if(!data||!list.length){root.append(node('div',data?'No opportunities match this view.':'Unlock the feed or open the sample layout.','empty'));return}
 for(const x of list.sort((a,b)=>(a.fit==='High'?0:1)-(b.fit==='High'?0:1)||b.lastSeen.localeCompare(a.lastSeen))){
  const article=node('article',undefined,'item'),head=node('header'),left=node('div');left.append(node('h2',x.title),node('p',x.company+' · '+x.track,'muted'));head.append(left,node('span',x.fit+' fit'+(recent(x)?'':' · Recheck'),'tag'));article.append(head);
  line(article,'Location / work', [x.location,x.workMode,x.restrictions].filter(Boolean).join(' · '));line(article,'Compensation',[x.compensation,x.currency].filter(Boolean).join(' ')||'Not published');line(article,'Dates','Posted '+(x.postedDate||'unverified')+' · Deadline '+(x.deadline||'not stated')+' · First found '+x.firstSeen);line(article,'Why it fits',x.fitReason);line(article,'Potential gap',x.gap);line(article,'Hiring signal',x.hiringSignal);line(article,'Outreach angle',x.outreachAngle);line(article,'Contact',x.contact);
  const actions=node('div',undefined,'controls');link(actions,'Apply / solicitation',x.url);link(actions,'Source evidence',x.sourceUrl);
  const button=node('button',sample?'Sample only':saved(x,s)?'Saved':'Save to tracker','primary');button.disabled=sample||saved(x,s);button.addEventListener('click',()=>save(x));actions.append(button);article.append(actions);root.append(article);
 }
}
by('unlock').addEventListener('submit',async e=>{e.preventDefault();const token=by('key').value;by('key').value='';const seq=++request;data=null;sample=false;render();by('message').textContent='Checking private feed…';try{const r=await fetch('/api/opportunity-feed',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const x=await r.json();if(seq!==request)return;if(!r.ok||!Array.isArray(x.items))throw Error(x.error||'Feed unavailable');data=x;by('message').textContent='Unlocked for this page only.';render()}catch(err){if(seq!==request)return;by('message').textContent=err.message;render()}});
by('lock').addEventListener('click',()=>{request++;data=null;sample=false;by('key').value='';by('message').textContent='Locked.';render()});
by('demo').addEventListener('click',()=>{request++;sample=true;const base={company:'Illustrative employer',location:'Remote example',workMode:'Remote',compensation:'Not a real rate',currency:'',postedDate:'',deadline:'',firstSeen:now(),lastSeen:now(),fit:'High',fitReason:'Example of a relevant match',gap:'Requirements still need verification',hiringSignal:'Illustrative only; no hiring evidence',outreachAngle:'Example of a tailored introduction',contact:'',url:'',sourceUrl:''};data={lastRefresh:now(),items:[{...base,id:'sample1',track:'Personal',title:'Sample Senior Analytics Lead'},{...base,id:'sample2',track:'Consulting',title:'Sample Fractional PMO Engagement'},{...base,id:'sample3',track:'Technical Services',title:'Sample Reliability Services Solicitation',fit:'Medium'}]};by('message').textContent='Sample mode — illustrative only, saving disabled.';render()});
for(const id of ['track','fit','fresh'])by(id).addEventListener('change',render);
addEventListener('storage',render);render();

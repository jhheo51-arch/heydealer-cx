'use strict';
const initialTime = '2026-12-07T15:00';
const cases = [
  {id:'A', title:'가상 고객 A / 보증 범위 확인', due:initialTime},
  {id:'B', title:'가상 고객 B / 수리 부품 대기', due:'2026-12-07T15:30'},
  {id:'C', title:'가상 고객 C / 정비 후 재확인', due:'2026-12-07T16:00'}
];
const prefix = 'heydealer:followup:v1:';
const get = id => document.getElementById(id);
const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
const display = time => time.replace('T',' ');
const later = (time,minutes) => new Date(Date.parse(time+'Z')+minutes*60000).toISOString().slice(0,16);
const drafts = new Map();
let active = cases[0].id;
for (const item of cases) get('case').add(new Option(item.title,item.id));

function read() {
  let now = initialTime;
  const rows = cases.map(item=>({...item,resolved:false,history:[]}));
  const events = [];
  for (let i=0;i<localStorage.length;i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) events.push(JSON.parse(localStorage.getItem(key)));
  }
  events.sort((a,b)=>a.at.localeCompare(b.at) || a.order-b.order || a.id.localeCompare(b.id));
  for (const event of events) {
    if (event.at > now) now=event.at;
    if (event.type==='clock') continue;
    const row=rows.find(item=>item.id===event.caseId);
    if (event.type==='status') row.resolved=event.resolved;
    else if (event.type==='contact') {
      row.due=event.next;
      row.history.push(event);
    } else throw Error('invalid record');
  }
  return {now,rows,order:events.reduce((max,e)=>Math.max(max,e.order),0)+1};
}
function change(action,success) {
  try {
    const state=read();
    const event=action(state,state.rows.find(r=>r.id===active));
    if (!event) return;
    event.id=crypto.randomUUID();
    event.order=state.order;
    localStorage.setItem(prefix+event.id,JSON.stringify(event));
    if(event.type==='contact') {
      drafts.delete(active);
      get('contact').reset();
    }
    render();
    get('notice').textContent=success;
  } catch { get('notice').textContent='기록을 읽거나 저장하지 못했습니다. 브라우저 저장 설정을 확인하세요.'; }
}
function selectCase(id) {
  drafts.set(active,[get('message').value,get('next').value]);
  active=id;
  [get('message').value,get('next').value]=drafts.get(id)||['',''];
  get('case').value=id;
  get('notice').textContent='';
  render();
}
function render() {
  const {now,rows}=read();
  get('now').textContent='가상 시각 '+display(now)+' (한국시간)';
  const due=rows.filter(r=>r.due && r.due<=now).sort((a,b)=>a.due.localeCompare(b.due));
  get('count').textContent=due.length+'건';
  const queue=get('queue');queue.replaceChildren();
  for(const row of due) {
    const li=node('li',''),button=node('button',row.title);
    button.onclick=()=>{selectCase(row.id);get('case').focus();};
    li.append(button,node('p',(row.resolved?'문의 해결':'문의 진행 중')+' / 약속 '+display(row.due)),
      node('p','이전 안내: '+(row.history.at(-1)?.message||'첫 연락입니다.')));
    queue.append(li);
  }
  if (!due.length) queue.append(node('li','지금 연락할 약속이 없습니다.'));
  get('jump').disabled=!rows.some(r=>r.due>now);
  const row=rows.find(r=>r.id===active);
  get('status').textContent=(row.resolved?'문의 해결':'문의 진행 중')+' / 연락 약속 '+(row.due?display(row.due):'없음');
  get('resolve').textContent=row.resolved?'문의 다시 열기':'문의 해결로 변경';
  get('next').required=!row.resolved;
  get('next').min=later(now,1);
  get('history').replaceChildren(...row.history.slice().reverse().map(e=>node('li',display(e.at)+' 모의 안내\n'+e.message+'\n다음 약속: '+(e.next?display(e.next):'없음'))));
  if (!row.history.length) get('history').append(node('li','저장된 안내가 없습니다.'));
}
get('advance').onclick=()=>change(({now})=>({type:'clock',at:later(now,30)}),'가상 시각을 30분 진행했습니다.');
get('jump').onclick=()=>change(({now,rows})=>{
  const at=rows.map(r=>r.due).filter(t=>t>now).sort()[0];
  return at && {type:'clock',at};
},'다음 약속 시각에 도착했습니다.');
get('case').onchange=e=>selectCase(e.target.value);
get('resolve').onclick=()=>change(({now},row)=>({type:'status',caseId:active,at:now,resolved:!row.resolved}),'문의 상태를 변경했습니다.');
get('contact').onsubmit=e=>{
  e.preventDefault();
  change(({now},row)=>{
    const message=get('message').value.trim(),next=get('next').value;
    if (!message || (!row.resolved && !next) || (next && next<=now)) {
      get('notice').textContent='안내 내용과 현재 시각 이후의 다음 약속을 확인하세요.';
      return;
    }
    return {type:'contact',caseId:active,at:now,message,next};
  },'모의 안내와 다음 연락 약속을 저장했습니다.');
};
function refresh() {
  try {render();} catch {
    get('count').textContent='조회 불가';
    get('queue').replaceChildren();get('history').replaceChildren();
    get('notice').textContent='저장된 기록을 읽지 못했습니다. 브라우저 저장 설정을 확인하세요.';
  }
}
window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix)) refresh();});
refresh();

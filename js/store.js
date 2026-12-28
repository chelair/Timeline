// 日期按本地日历显示，跨日计算只比较年月日。
const Calendar = {
  today() {
    const now = new Date();
    return new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  },
  shift(day, n) {
    return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
  },
  days(from, to) { return Math.round((Date.parse(to) - Date.parse(from)) / 86400000); }
};

function exampleProject(today = Calendar.today()) {
  const day = n => Calendar.shift(today, n);
  const roles = {
    pack: ['PACK 整机经理', '林知远'], mde: ['PACK MDE', '许明'],
    supply: ['采购代表', '王欣'], npi: ['制造代表', '周扬'],
    test: ['测试经理', '陈宇'], qa: ['QA', '方宁'], pm: ['项目经理', '徐涛']
  };
  const domains={pack:'PACK 整机',mde:'结构',supply:'采购',npi:'制造',test:'测试',qa:'质量',pm:'项目管理'};
  for(const id in roles) roles[id].push('','',domains[id]);
  roles.test[2]='周辰、李安';
  const gates = [
    ['TR1', '需求立项', -145, -145], ['TR3', '方案设计', -103, -101],
    ['TR4', '样机打样', -69, -68], ['TR4A', '设计验证', -32, -32],
    ['TR5', '小批量试制', 12], ['TR6', '量产与发货', 61]
  ].map(([id, name, plan, actual]) => ({id, name, plan: day(plan), actual: actual == null ? '' : day(actual)}));

  // 业务泳道按同一 TR 的明细汇总。其余活动的进度由责任角色维护。
  const activities = [
    ['kick','项目开工会','manage','TR1','pm',-163,-155,100],
    ['req','需求基线确认','design','TR1','pack',-155,-146,100,['kick']],
    ['cell','电芯规格输入','partner','TR3','supply',-143,-128,100,['req']],
    ['bom','Early BOM 发布','design','TR3','mde',-128,-105,100,['cell']],
    ['strategy','试制策略','batch','TR3','npi',-129,-106,100],
    ['sim','结构仿真','partner','TR4','mde',-102,-85,100,['bom']],
    ['sampleKit','样机齐套','material','TR4','supply',-102,-86,100,['bom']],
    ['sample','样机打样','batch','TR4','npi',-85,-70,100,['sampleKit','sim'],'batch'],
    ['dfmea','DFMEA 评审','doc','TR4','mde',-91,-71,100,[],'doc'],
    ['sdv','SDV 设计验证','test','TR4A','test',-67,-36,100,['sample'],'test'],
    ['review','SDV 验收归档','doc','TR4A','qa',-49,-33,100,[],'doc'],
    ['line','产线调试','batch','TR4A','npi',-63,-33,100],
    ['freeze','试制 BOM 冻结','design','TR5','mde',-31,-24,100,['sdv']],
    ['release','生产方案确认','manage','TR5','pack',-30,-17,100,['line']],
    ['kit','试制物料齐套','material','TR5','supply',-23,3,0,['freeze'],'material'],
    ['pilot','小批试制','batch','TR5','npi',-16,6,0,['kit','line'],'batch'],
    ['sit','SIT 验证','test','TR5','test',-8,10,0,['pilot'],'test'],
    ['reports','TR5 必选件','doc','TR5','pack',-16,11,0,[],'doc'],
    ['plan','试制问题复盘','manage','TR5','pack',-5,0,70],
    ['handoff','系统联调','partner','TR5','test',-8,8,60],
    ['gate5','TR5 评审准备','manage','TR5','pack',7,12,20,['sit','reports']],
    ['ramp','量产爬坡','batch','TR6','npi',14,32,0,['gate5'],'batch'],
    ['svt','SVT 一致性抽测','test','TR6','test',33,51,0,['ramp'],'test'],
    ['transfer','转维资料归档','doc','TR6','qa',32,54,0,[],'doc'],
    ['ship','系统集成交付','partner','TR6','pm',52,60,0,['svt']]
  ].map(([id,name,lane,gate,role,start,due,progress,deps=[],source]) =>
    ({id,name,lane,gate,role,start:day(start),due:day(due),progress,deps,source,notes:''}));
  Object.assign(activities.find(a=>a.id==='line'),{process:'setup',setupLine:'EMS 一线'});

  const material = [
    ['cell1','314Ah 方形电芯','电芯','供应商 A',480,480,0,-12,-13],
    ['tray','液冷下箱体','结构','供应商 B',12,12,0,-12,-12],
    ['link','高压连接器','配电','供应商 C',48,32,16,2,5],
    ['fpc','采集线束 FPC','线束','供应商 D',96,72,24,3,3],
    ['plate','液冷板','热管理','供应商 B',12,12,0,-11,-12],
    ['bmu','BMU 单板','单板','供应商 E',24,24,0,-11,-11],
    ['copper','模组连接排','配电','供应商 C',144,144,0,-12,-14],
    ['cover','上盖总成','结构','供应商 B',12,12,0,-10,-12]
  ].map(([id,name,domain,vendor,qty,stock,transit,due,promise]) =>
    ({id,name,domain,vendor,qty,stock,transit,due:day(due),promise:day(promise),mode:'采购',
      sourcing:'已定点',code:'已编码',role:'supply',gate:'TR5',notes:''}));

  const batch = [
    ['proto','样机批次 P0','TR4','内部样机线',8,8,null,'无','已完成',-71],
    ['pilot1','试制任务令 01','TR5','EMS 一线',8,8,94,'FAI 评审中','已完成',2],
    ['pilot2','试制任务令 02','TR5','EMS 一线',4,0,null,'FAI 评审中','待启动',6],
    ['mass','首批量产','TR6','量产二线',80,0,null,'待 MRR','待启动',32]
  ].map(([id,name,gate,line,qty,produced,yieldRate,cert,status,due]) =>
    ({id,name,gate,line,qty,produced,yieldRate,cert,status,due:day(due),role:'npi',notes:''}));
  // 仅示例项目给出模拟结果。已有项目没有记录的字段一律待确认。
  Object.assign(batch[0],{purpose:'打样',route:'研发自送',step:'已送至打样厂',resource:'无冲突'});
  Object.assign(batch[1],{purpose:'试制',route:'任务令调料',bom:'BOM-P',step:'EMS 已收料',resource:'无冲突',qualified:8});
  Object.assign(batch[2],{purpose:'试制',route:'任务令调料',bom:'BOM-P',step:'仓库缺料',resource:'无冲突',qualified:0});
  Object.assign(batch[3],{purpose:'量产',route:'任务令调料',step:'待库存模拟'});

  const test = [
    ['SDV','安全',4,8,8,0,'已通过',-42],['SDV','性能',3,10,10,0,'已通过',-39],
    ['SDV','认证',1,4,4,0,'已通过',-36],['SIT','安全',3,8,8,0,'已通过',-2],
    ['SIT','性能',3,12,10,1,'待评审',5],['SIT','认证',2,4,3,0,'待评审',9],
    ['SVT','安全',3,6,0,0,'待评审',46],['SVT','性能',3,8,0,0,'待评审',49],
    ['SVT','认证',2,4,0,0,'待评审',51]
  ].map(([phase,category,samples,total,passed,failed,review,due],i) =>
    ({id:'t'+i,name:phase+' '+category+'测试',phase,category,samples,total,passed,failed,review,
      report:review==='已通过'?'DBOX / '+phase+' / '+category:'',gate:{SDV:'TR4A',SIT:'TR5',SVT:'TR6'}[phase],
      role:'test',due:day(due),notes:''}));
  for(const item of test.filter(x=>x.phase==='SIT')) item.orderId='pilot1';

  const doc = [
    ['DFMEA 分析报告','设计','TR4','mde',-71,'已通过','关键'],
    ['SDV 验证报告','测试','TR4A','test',-33,'已通过','安全'],
    ['试制工艺规程','制造','TR5','npi',-10,'已通过','常规'],
    ['PFMEA 分析报告','制造','TR5','npi',-9,'已通过','关键'],
    ['试制 BOM 清单','物料','TR5','mde',-8,'已通过','关键'],
    ['安全需求追溯表','设计','TR5','qa',-3,'已通过','安全'],
    ['FAI 评审报告','制造','TR5','pack',2,'评审中','关键'],
    ['SIT 测试总结','测试','TR5','test',11,'待评审','安全'],
    ['转维交接清单','项目管理','TR6','qa',54,'待评审','常规']
  ].map(([name,domain,gate,role,due,review,tag],i) =>
    ({id:'d'+i,name,domain,gate,role,due:day(due),tag,review,required:'必选',method:'新建',
      archive:review==='已通过'?'eProject / '+gate+' / '+name:'',notes:''}));

  doc[2].reviewOrg='SEG 委员会（最低）';
  batch[1].minYield=95;
  const issue = [
    {id:'i1',number:'DTS00182',name:'低温工况下温差超标',domain:'热管理',role:'mde',severity:'严重',
      gate:'TR5',due:day(4),status:'处理中',notes:'调整导热垫厚度，等待复测。'},
    {id:'i2',number:'DTS00185',name:'试制扭矩数据缺失',domain:'制造',role:'pack',severity:'一般',
      gate:'TR5',due:day(5),status:'打开',notes:'协调 EMS 补录数据。'},
    {id:'i3',number:'DTS00179',name:'样机标签位置偏移',domain:'制造',role:'npi',severity:'提示',
      gate:'TR5',due:day(-3),status:'关闭',notes:'已修订图纸。'}
  ];
  return {
    version:1, project:{name:'314Ah 液冷储能 PACK',background:'验证液冷储能整机从方案设计到量产交付的开发过程。',demo:true},
    milestones: [
      {id:'launch',name:'项目启动',track:'pack',plan:day(-163),actual:day(-163),role:'pm'},
      {id:'release',name:'量产发布',track:'pack',plan:day(80),role:'pack'},
    ],
    roles, role:'pack', gates, activities, material, batch, test, doc, issue,
    disabledRules:[], handling:{}
  };
}

// 只沿用框架和相对排期。示例的生产实绩、人员和验收结论不进入新项目。
function createProject({name, start, template, background='', passedThrough}) {
  const sample=exampleProject(start);
  const offset=Calendar.days(sample.activities[0].start,start);
  const shift=d=>Calendar.shift(d,offset);
  const scaffold=template==='scaffold';
  const activities=scaffold?sample.activities.map(a=>({
    ...a, start:shift(a.start),due:shift(a.due),progress:0,setupLine:undefined
  })):[];
  const roles=Object.fromEntries(Object.entries(sample.roles).map(([id,[label,,,,domain]])=>[id,[label,'','','',domain]]));
  const gates=sample.gates.map(g=>({...g,plan:shift(g.plan),actual:''}));
  const project = Dependencies.prepare({
    version:1, project:{name,background,demo:false},
    roles,role:'pack',gates,activities,material:[],batch:[],test:[],doc:[],issue:[],
    disabledRules:[],handling:{}
  }, '示例框架');
  if (passedThrough) ProjectPlan.setHandover(project, {passedThrough, ref:'新建项目时确认'});
  return project;
}

const Store = {
  prefix:'pack.project.v1.',
  active:'pack.active.v1',
  read(id=localStorage.getItem(this.active)) {
    const saved = localStorage.getItem(id?this.prefix+id:'pack.workspace.v1');
    const p=saved ? Dependencies.prepare(JSON.parse(saved)) : Dependencies.prepare(exampleProject(),'示例项目');
    return this.managerView(p);
  },
  managerView(p){
    p.roles.pack??=['PACK 整机经理',''];
    p.role='pack';
    return p;
  },
  list() {
    return Object.keys(localStorage).filter(k=>k.startsWith(this.prefix)).map(k=>{
      const p=JSON.parse(localStorage.getItem(k));
      return {id:p.network.projectId,...p.project,count:p.activities.length};
    });
  },
  write(value) {
    const id=value.network.projectId;
    localStorage.setItem(this.prefix+id,JSON.stringify(value));
  },
  activate(value) {
    this.managerView(value);
    this.write(value);
    localStorage.setItem(this.active,value.network.projectId);
  },
  export(value, name=value.project.name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)], {type:'application/json'}));
    a.download = name + '-' + Calendar.today() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
};


// 只接收本版本的 JSON 项目，导入前检查标识、关联关系和明细字段。
function validateProject(input) {
  const require = ok => { if (!ok) throw new Error('Invalid project'); };
  const validId = id => typeof id==='string' && /^[\w-]+$/.test(id);
  const validDay = day => /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day));
  const validNumber = n => Number.isFinite(n) && n>=0;
  const validRole = role => Object.hasOwn(input.roles,role);
  require(input.version===1 && input.project.name && validRole(input.role) && validRole('pm') && Array.isArray(input.disabledRules));
  require(input.project.background===undefined || typeof input.project.background==='string');
  require(Object.entries(input.roles).every(([key,r])=>validId(key)&&r.length>=2&&r.length<=5&&r.every(v=>typeof v==='string')));
  require(input.issue.every(x=>Workflow.weight(x)!=null));
  require(input.gates.every(g=>g.diTarget==null||validNumber(g.diTarget)));
  require(input.gates.length && input.gates.every(g=>validId(g.id)&&validDay(g.plan)&&(!g.actual||validDay(g.actual))));
  const ref = exampleProject();
  for (const type of ['activities',...Engine.types]) {
    const rows=input[type];
    // 扩展字段可缺省，旧版备份不需要补造到料记录。
    const keys=Object.keys(ref[type][0]).filter(k=>!['source','purpose','route','step','resource'].includes(k));
    require(new Set(rows.map(x=>x.id)).size===rows.length);
    for (const x of rows) {
      require(keys.every(k=>Object.hasOwn(x,k)) && validId(x.id) && validDay(x.due) && validRole(x.role) && input.gates.some(g=>g.id===x.gate));
      for (const k of keys) {
        if (typeof ref[type][0][k]==='number' && x[k]!==null) require(validNumber(x[k]));
      }
      if (type==='activities') require(validDay(x.start) && Object.hasOwn(lanes,x.lane) &&
        x.deps.every(id=>rows.some(a=>a.id===id)) && (!x.source || Engine.types.includes(x.source)));
      if (type==='material') require(!x.promise || validDay(x.promise));
      if (type==='batch') {
        if (x.route) require(Object.hasOwn(Workflow.routes,x.route));
        if (x.qualified!=null) require(validNumber(x.qualified) && x.qualified<=x.produced);
        if (x.parts) require(Array.isArray(x.parts) && x.parts.every(p=>p.code && p.qty>0));
      }
    }
  }
  for (const h of Object.values(input.handling)) require(validRole(h.role) && validDay(h.due));
  Dependencies.prepare(input);
  // 复用配置预览的可选指导书字段校验，包括参与角色、产出关系及各 TR 评审点。
  ProjectPlan.validateLinks(input);
}

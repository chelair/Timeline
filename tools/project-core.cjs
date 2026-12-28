// 本机服务和命令行只加载随程序发布的脚本，项目数据按 JSON 传入。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({ structuredClone, crypto: require('node:crypto') });
for (const name of ['dependencies', 'store', 'components', 'workflow', 'engine', 'milestones', 'activity-io', 'project-plan']) {
  const file = path.join(__dirname, '..', 'js', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
}

const core = vm.runInContext(
  `({
  demo: () => Dependencies.prepare(exampleProject(), '示例项目'),
  validate: validateProject,
  plan: ProjectPlan.export,
  signature: ProjectPlan.signature,
  catalog: ActivityIO.catalog,
  preview: ActivityIO.preview,
  reconcile: Engine.reconcile
})`,
  context
);

function preview(project, packet) {
  core.validate(project);
  const result = core.preview(project, packet);
  core.validate(result.project);
  core.reconcile(result.project);
  return result;
}
module.exports = { ...core, preview };

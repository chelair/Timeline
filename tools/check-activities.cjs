// 只读预检。通过浏览器使用的同一组脚本验证完整备份和增量。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const [backup, delta] = process.argv.slice(2);

function json(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

try {
  if (!backup || !delta) throw Error('用法：node tools/check-activities.cjs 完整备份.json 活动增量.json');
  const project = json(backup);
  if (!project.network) throw Error('请使用当前版本在项目设置中导出的完整备份。');
  const context = vm.createContext({ structuredClone, project, packet: json(delta) });
  for (const name of ['dependencies', 'store', 'components', 'workflow', 'engine', 'activity-io']) {
    const file = path.join(__dirname, '..', 'js', name + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  }
  const result = vm.runInContext(
    `
    validateProject(project);
    const {project:next,changes,skipped}=ActivityIO.preview(project,packet);
    validateProject(next);
    Engine.compute(next);
    ({changes,skipped});
  `,
    context
  );
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

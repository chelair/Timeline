// 只读预检。通过浏览器使用的同一组脚本验证完整备份和增量。
const fs = require('node:fs');
const core = require('./project-core.cjs');
const [backup, delta] = process.argv.slice(2);

function json(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

try {
  if (!backup || !delta) throw Error('用法：node tools/check-activities.cjs 完整备份.json 活动增量.json');
  const project = json(backup);
  if (!project.network) throw Error('请使用当前版本在项目设置中导出的完整备份。');
  const { changes, skipped } = core.preview(project, json(delta));
  console.log(JSON.stringify({ changes, skipped }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

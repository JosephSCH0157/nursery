import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const args=process.argv.slice(2);
assert(args.join(' ')==='--lineage baseline'||args.join(' ')==='--lineage baseline --scope recording-prefix',
 'Explicit baseline lineage required; only the separately labelled recording-prefix probe may narrow release scope');
const root=path.resolve(import.meta.dirname,'..');
const result=spawnSync('pwsh',['-NoProfile','-File',path.join(root,'scripts/certify-anvil-baseline.ps1'),'-Lineage','baseline',
 '-Scope',args.length===4?'recording-prefix':'release'],{cwd:root,stdio:'inherit',env:process.env});
if(result.error)throw result.error;
process.exitCode=result.status??1;

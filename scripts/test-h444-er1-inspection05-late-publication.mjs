import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./publish-h444-er1-inspection05-late-closure.ps1',import.meta.url),'utf8');
test('late metadata publisher has five fixed paired names and no caller-selected root',()=>{
 for(const name of ['autonomous-attempt-01-late-audit-plan-20261219.json','autonomous-attempt-01-late-audit-preflight-review-20261219.json','autonomous-attempt-01-late-audit-result-20261219.json','autonomous-attempt-01-independent-terminal-review.json','autonomous-attempt-01-terminal.json'])assert.ok(source.includes(name));
 assert.match(source,/\$request\.rows\)\.Count-eq 5/);assert.match(source,/\$row\.name-ceq \$names\[\$index\]\[1\]/);
 assert.doesNotMatch(source,/param\s*\(/i);
});
test('publisher only creates protected new files and preserves failures',()=>{
 assert.match(source,/FileMode\]::CreateNew/);assert.match(source,/SetAccessRuleProtection\(\$true,\$false\)/);assert.match(source,/FileOptions\]::WriteThrough/);assert.match(source,/Flush\(\$true\)/);
 assert.doesNotMatch(source,/(?:Remove-Item|Move-Item|Set-Acl|WriteAllBytes|File\]::(?:Delete|Move|Copy)|Invoke-Expression|Start-Process|Stop-Process)/i);
 assert.match(source,/partialNewMetadataPreserved=\$true/);assert.match(source,/deleted=\$false;overwritten=\$false/);
 assert.match(source,/\$rights\[\$sid\]=\[int64\]0;\$rights\['S-1-5-18'\]=\[int64\]0/);
});
test('publisher has a new bounded audit clock and requires explicitly late NoJob HOLD',()=>{
 assert.match(source,/TotalMinutes-le 30/);assert.match(source,/2026-12-21T02:23:21\.0365844Z/);assert.match(source,/UtcNow-lt \$expiresAt/);
 assert.match(source,/timeliness-ceq 'LATE'/);assert.match(source,/status-ceq 'HOLD'/);assert.match(source,/jobLaunched-eq \$false/);assert.match(source,/\$null-eq \$terminal\.jobZeroVerified/);
 assert.match(source,/\$terminal\.independentReviewSha256-ceq \$request\.rows\[3\]\.sha256/);
 assert.ok(source.indexOf('$baseItem=NoReparse $base')>source.indexOf('UtcNow-ge $notBefore'));
});

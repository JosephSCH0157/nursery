// Static source approval is immutable-by-binding, not a five-minute credential.
// Importing these guarded synthetic harnesses does not invoke their mains.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateStaticReviewTimestamp as inspector} from './test-h444-er1-inspector-native.mjs';
import {validateStaticReviewTimestamp as handoff} from './test-h444-er1-inspection-handoff-native.mjs';
import {validateStaticReviewTimestamp as observer} from './test-h444-er1-inspection-observer-native.mjs';
for(const [name,validate] of [['inspector',inspector],['handoff',handoff],['observer',observer]]){
 test(name+' accepts older actual static review without administrative expiry',()=>assert.equal(validate('2026-12-20T01:00:00Z',Date.parse('2026-12-20T02:00:00Z')),true));
 test(name+' refuses future or invalid review timestamps',()=>{assert.throws(()=>validate('2026-12-20T02:00:01Z',Date.parse('2026-12-20T02:00:00Z')));assert.throws(()=>validate('invalid',Date.now()));assert.throws(()=>validate({toString(){throw Error('must not coerce');}},Date.now()));});
}
test('live identity and slot evidence keep their original thirty-second freshness',()=>{const handoffSource=readFileSync(new URL('./lib/h444-er1-inspection-handoff.mjs',import.meta.url),'utf8'),nativeSource=readFileSync(new URL('./test-h444-er1-inspector-native.mjs',import.meta.url),'utf8');assert.match(handoffSource,/HANDOFF_FRESHNESS_MS=30000/);assert.match(nativeSource,/Date\.now\(\)-at<30000,'fresh_actual_slot_review_required'/);});

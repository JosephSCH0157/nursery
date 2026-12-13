import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('runtime build, Hammer and Tongs declare the same exact supported FFmpeg patch',()=>{
  const contract=JSON.parse(read('forge-ffmpeg/runtime-contract.json'));
  assert.equal(contract.version,'6.1.6');
  assert.match(contract.sourceSha256,/^[a-f0-9]{64}$/);
  assert.equal(contract.sourceUrl,`https://ffmpeg.org/releases/ffmpeg-${contract.version}.tar.xz`);
  for(const file of ['apps/hammer/src/editor/hammerBackgroundEffectAcceptance.ts','packages/tongs/src/server/hammer-render-authority.ts']){
    const declared=/ffmpeg_version:\s*["']([^"']+)/.exec(read(file))?.[1];
    assert.equal(declared,contract.version,file);
  }
  const build=read('forge-ffmpeg/build-runtime.sh'),docker=read('forge-ffmpeg/Dockerfile');
  assert.match(build,/sha256sum -c/);assert.match(build,/--verify source.tar.xz.asc source.tar.xz/);
  assert.match(build,/VALIDSIG/);assert.match(build,/releaseKeyFingerprint/);
  assert.doesNotMatch(docker,/install[^\n]*\bffmpeg\b/);
  assert.match(docker,/COPY --from=ffmpeg-build \/out\/bin\/ffmpeg \/out\/bin\/ffprobe \/usr\/bin\//);
});

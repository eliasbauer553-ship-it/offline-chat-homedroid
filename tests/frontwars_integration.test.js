const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
test('FrontWars verweist auf den echten OpenFrontIO-LAN-Dienst',()=>{
  const games=JSON.parse(fs.readFileSync(path.join(root,'public/games/games.json'),'utf8'));
  const frontwars=games.find(game=>game.id==='frontwars');
  assert.ok(frontwars);
  assert.equal(frontwars.lanService.port,9000);
  assert.equal(frontwars.lanService.protocol,'http');
  assert.equal(games.some(game=>game.id==='battlefront'),false);
  assert.ok(fs.existsSync(path.join(root,'frontwars','OpenFrontIO','LICENSE')));
  assert.match(fs.readFileSync(path.join(root,'frontwars','start-openfront-lan.sh'),'utf8'),/VITE_HOST=lan/);
  assert.match(fs.readFileSync(path.join(root,'frontwars','autostart.js'),'utf8'),/OPENFRONT_MASTER_PORT: PORTS\.master/);
  assert.match(fs.readFileSync(path.join(root,'frontwars','autostart.js'),'utf8'),/GIT_COMMIT: 'DEV'/);
  assert.match(fs.readFileSync(path.join(root,'index.js'),'utf8'),/frontwars\/autostart\.js/);
});

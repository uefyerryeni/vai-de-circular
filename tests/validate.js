const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ctx = { window: {}, console };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'app-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'vdc-core.js'), 'utf8'), ctx);

const data = ctx.VDC_DATA;
const core = ctx.VDC_CORE;

// 1. Integridade de rotas e paradas
for (const [routeId, route] of Object.entries(data.routes)) {
  assert.ok(data.lines[route.line], `Linha ausente em VDC_DATA.lines: ${route.line}`);
  assert.ok(data.schedule[route.terminal]?.[route.line]?.length > 0, `Tabela ausente para ${routeId}`);
  for (const [stopId, offset] of route.stops) {
    assert.ok(data.stops[stopId], `Parada desconhecida ${stopId} na rota ${routeId}`);
    assert.ok(Number.isFinite(offset) && offset >= 0, `Offset inválido em ${routeId}: ${offset}`);
  }
}

// 2. Bug da Via Direta corrigido: 06:35 D e 06:40 I devem ter scheduledOrigin = true
const weekday = '2026-10-14';
const viaToRei = core.candidates('via', 'rei', weekday, core.minutes('06:00'), 10);
const d0635 = viaToRei.find((x) => x.line === 'D' && core.hh(x.pass) === '06:35');
assert.ok(d0635, 'D às 06:35 na Via Direta deve existir');
assert.equal(d0635.scheduledOrigin, true, 'D às 06:35 saindo da Via Direta deve ser saída programada');

const viaPassages = core.passages('via', weekday, core.minutes('06:00'), 10);
const pD0635 = viaPassages.find((x) => x.line === 'D' && core.hh(x.pass) === '06:35');
const pI0640 = viaPassages.find((x) => x.line === 'I' && core.hh(x.pass) === '06:40');
assert.equal(pD0635?.scheduledOrigin, true, 'passages: D 06:35 na Via Direta deve ser programado');
assert.equal(pI0640?.scheduledOrigin, true, 'passages: I 06:40 na Via Direta deve ser programado');

// 3. Cobertura de 100% dos 380 pares (direto ou 1 conexão no RU)
const stops = Object.keys(data.stops);
let direct = 0, connected = 0, unreachable = 0;
for (const o of stops) {
  for (const d of stops) {
    if (o === d) continue;
    if (core.candidates(o, d, weekday, 0, 1).length > 0) {
      direct++;
    } else if (core.connections(o, d, weekday, 0, 1).length > 0) {
      connected++;
    } else {
      unreachable++;
    }
  }
}
assert.equal(direct + connected + unreachable, stops.length * (stops.length - 1));
assert.equal(unreachable, 0, 'Nenhum par origem-destino deve ficar sem opção direta ou via conexão');

// 4. Apelidos integrados
assert.match(core.stopLabel('gin', true), /Colégio Floca/);
assert.match(core.stopLabel('igre', true), /Santo Afonso/);
assert.equal(core.stopLabel('ru', true), 'Terminal RU');

// 5. Calendário (feriados, sábado, domingo e exceções)
assert.equal(core.service('2026-10-12').kind, 'holiday');
assert.equal(core.service('2026-10-10').kind, 'saturday');
assert.equal(core.service('2026-10-11').kind, 'sunday');
data.exceptions['2026-10-14'] = 'Recesso acadêmico';
assert.equal(core.service('2026-10-14').kind, 'holiday');
assert.equal(core.service('2026-10-14').detail, 'Recesso acadêmico');
delete data.exceptions['2026-10-14'];

// 6. Manifest válido e sem arquivos CSS legados
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
assert.ok(manifest.icons?.length >= 2);
for (const icon of manifest.icons) {
  assert.ok(fs.existsSync(path.join(root, icon.src)), `Ícone ausente: ${icon.src}`);
}
for (const legacy of ['styles.css', 'vdc-modules.css', 'vdc-future.css', 'vdc-simple.css']) {
  assert.equal(fs.existsSync(path.join(root, legacy)), false, `CSS legado não deveria existir: ${legacy}`);
}

console.log(`OK: ${direct} pares diretos, ${connected} pares via conexão no Terminal RU, 0 sem rota.`);

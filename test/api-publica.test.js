// La API pública (.d.ts alcanzables desde dist/index.d.ts) no debe exigir tipos
// de dependencias internas como node-forge: rompería la compilación de los consumidores.
const fs = require('fs');
const path = require('path');

function alcanzables(archivo, vistos = new Set()) {
  if (vistos.has(archivo)) return vistos;
  vistos.add(archivo);
  const texto = fs.readFileSync(archivo, 'utf8');
  for (const [, ruta] of texto.matchAll(/from ['"](\.[^'"]+)['"]/g)) {
    const base = path.resolve(path.dirname(archivo), ruta);
    const destino = [`${base}.d.ts`, `${base}/index.d.ts`].find((c) => fs.existsSync(c));
    if (destino) alcanzables(destino, vistos);
  }
  return vistos;
}

test('los tipos públicos no dependen de node-forge', () => {
  const archivos = [...alcanzables(path.resolve(__dirname, '../dist/index.d.ts'))];
  expect(archivos.length).toBeGreaterThan(10);
  const conForge = archivos.filter((a) => /node-forge/.test(fs.readFileSync(a, 'utf8')));
  expect(conForge).toEqual([]);
});

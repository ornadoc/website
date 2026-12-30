// site/install.sh and uninstall.sh, with a fake curl that serves a small release
// from a folder: nothing is downloaded, and only a temporary folder is written to.
// The real download, macOS and Windows are tested by .github/workflows/install.yml.
import { test } from 'node:test';
import assert from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const has = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`]).status === 0;
const shells = [['sh'], ...(has('dash') ? [['dash']] : []), ...(has('busybox') ? [['busybox', 'sh']] : [])];

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'orna-install-')), at = (...p) => join(root, ...p);
  for (const d of ['bin', 'release', 'home', 'tmp']) mkdirSync(at(d));
  const program = (file, text) => writeFileSync(file, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  program(at('bin', 'curl'), `cp "${at('release')}/\${2##*/}" "$4"`); // curl -fsSL URL -o FILE
  program(at('bin', 'uname'), 'if [ "$1" = -s ]; then echo "${OS:-Linux}"; else echo "${CPU:-x86_64}"; fi');
  const release = (version, { name = 'orna_linux_amd64.tar.gz', sum, run = `echo "orna ${version}"` } = {}) => {
    const folder = `orna_${version}_test`;
    mkdirSync(at(folder));
    program(at(folder, 'orna'), run);
    execFileSync('tar', ['-czf', at('release', name), '-C', root, folder]);
    const real = createHash('sha256').update(readFileSync(at('release', name))).digest('hex');
    writeFileSync(at('release', 'checksums.txt'), sum ?? `${'0'.repeat(64)}  orna_other.zip\n${real}  ${name}\n`);
  };
  const dir = at('home', 'my bin'), orna = join(dir, 'orna');
  const run = (shell, script, env = {}) => {
    const r = spawnSync(shell[0], [...shell.slice(1)], { input: readFileSync(resolve('site', script)), encoding: 'utf8',
      env: { PATH: `${at('bin')}:${process.env.PATH}`, HOME: at('home'), TMPDIR: at('tmp'), ORNA_INSTALL_DIR: dir, ...env } });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  return { at, release, run, dir, orna, version: () => execFileSync(orna, { encoding: 'utf8' }).trim(), end: () => rmSync(root, { recursive: true }) };
}

for (const shell of shells) {
  test(`${shell.join(' ')}: installs, updates and uninstalls orna`, () => {
    const s = setup();
    try {
      s.release('v1.0.0');
      let r = s.run(shell, 'install.sh');
      assert.strictEqual(r.status, 0, r.out);
      assert.match(r.out, /Installed orna v1\.0\.0 in /);
      assert.match(r.out, /not on your PATH[^]*export PATH=|another orna first/);
      assert.strictEqual(s.version(), 'orna v1.0.0');

      s.release('v1.1.0');
      r = s.run(shell, 'install.sh', { PATH: `${s.at('bin')}:${s.dir}:${process.env.PATH}`, ORNA_INSTALL_DIR: s.dir + '/' });
      assert.match(r.out, /Installed orna v1\.1\.0[^]*Try it: orna new/);
      assert.deepStrictEqual([s.version(), readdirSync(s.dir), readdirSync(s.at('tmp'))], ['orna v1.1.0', ['orna'], []], 'nothing else is left');

      mkdirSync(s.at('home', '.config', 'orna', 'plugins'), { recursive: true });
      r = s.run(shell, 'uninstall.sh');
      assert.strictEqual(r.status, 0, r.out);
      assert.ok(!existsSync(s.orna));
      assert.ok(existsSync(s.at('home', '.config', 'orna', 'plugins')), 'plugins stay');
      assert.match(r.out, /Your plugins[^]*rm -r "/);
      r = s.run(shell, 'uninstall.sh');
      assert.deepStrictEqual([r.status, /There is no orna in/.test(r.out)], [0, true], 'a second time is fine');
    } finally { s.end(); }
  });

  test(`${shell.join(' ')}: a download that is wrong leaves the installed orna alone`, () => {
    const s = setup();
    try {
      s.release('v1.0.0');
      s.run(shell, 'install.sh');
      const refused = (why, env) => {
        const r = s.run(shell, 'install.sh', env);
        assert.notStrictEqual(r.status, 0, r.out);
        assert.match(r.out, why);
        assert.deepStrictEqual([s.version(), readdirSync(s.dir), readdirSync(s.at('tmp'))], ['orna v1.0.0', ['orna'], []]);
      };
      s.release('v2.0.0', { sum: `${'0'.repeat(64)}  orna_linux_amd64.tar.gz\n` });
      refused(/checksum/);
      s.release('v2.0.1', { sum: '' });
      refused(/checksum/);
      s.release('v2.0.2', { run: 'exit 1' });
      refused(/does not run/);
      if (shell[0] === 'busybox') return; // it has its own uname, so it cannot be told it is another system
      refused(/could not download/, { CPU: 'aarch64' }); // the release has no such file
      refused(/riscv64/, { CPU: 'riscv64' });
      refused(/Linux and macOS/, { OS: 'MINGW64_NT' });
    } finally { s.end(); }
  });
}

test('each system gets its own download', () => {
  const s = setup();
  try {
    for (const [OS, CPU, name] of [['Linux', 'aarch64', 'linux_arm64'], ['Darwin', 'arm64', 'darwin_arm64'], ['Darwin', 'x86_64', 'darwin_amd64']]) {
      s.release(name, { name: `orna_${name}.tar.gz` });
      const r = s.run(['sh'], 'install.sh', { OS, CPU });
      assert.strictEqual(r.status, 0, r.out);
      assert.strictEqual(s.version(), `orna ${name}`);
    }
  } finally { s.end(); }
});

test('half a script does nothing', () => {
  for (const f of ['install.sh', 'uninstall.sh']) assert.match(readFileSync(resolve('site', f), 'utf8'), /\n}\n\nmain\n$/);
});

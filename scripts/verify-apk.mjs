#!/usr/bin/env node
// V4 APK 静态硬验收：签名指纹、版本递增、包名/SDK/权限、16KB zipalign + ELF LOAD 对齐、原生库未压缩存储
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ARTIFACTS = path.join(ROOT, 'artifacts');
fs.mkdirSync(ARTIFACTS, { recursive: true });

function localProp(key) {
  const p = path.join(ROOT, 'android', 'local.properties');
  if (!fs.existsSync(p)) return '';
  const line = fs.readFileSync(p, 'utf8').split(/\r?\n/).find(l => l.startsWith(key + '='));
  return line ? line.slice(key.length + 1).replace(/\\:/g, ':').replace(/\\\\/g, '\\').trim() : '';
}

const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || localProp('sdk.dir') || '/opt/android-sdk';
const btRoot = path.join(SDK, 'build-tools');
const btDirs = fs.existsSync(btRoot) ? fs.readdirSync(btRoot).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
const BT = path.join(btRoot, btDirs[btDirs.length - 1] || '36.0.0');
const ndkRoot = path.join(SDK, 'ndk');
const ndkDirs = fs.existsSync(ndkRoot) ? fs.readdirSync(ndkRoot).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
const READELF = path.join(ndkRoot, ndkDirs[ndkDirs.length - 1] || '30.0.16248370', 'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf');

const RELEASE_APK = process.argv[2] || path.join(ROOT, 'android/app/build/outputs/apk/release/app-release.apk');
const DEBUG_APK = process.argv[3] || path.join(ROOT, 'android/app/build/outputs/apk/debug/app-debug.apk');
const BASELINE_APK = process.env.V3_BASELINE_APK || path.resolve(ROOT, '../../v4-backup/正式基线_高数工作台_v3.0.apk');

function run(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function certInfo(apk) {
  const out = run(path.join(BT, 'apksigner'), ['verify', '--verbose', '--print-certs', apk]);
  const sha = out.match(/certificate SHA-256 digest:\s*([0-9a-fA-F]+)/)?.[1]?.toLowerCase() || '';
  const dn = out.match(/certificate DN:\s*(.+)/)?.[1]?.trim() || '';
  return {
    sha256: sha, dn,
    v1: /Verified using v1 scheme.*true/.test(out),
    v2: /Verified using v2 scheme.*true/.test(out),
    v3: /Verified using v3 scheme.*true/.test(out),
    raw: out
  };
}

function badging(apk) {
  const out = run(path.join(BT, 'aapt2'), ['dump', 'badging', apk]);
  const pkg = out.match(/package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/) || [];
  const sdk = out.match(/targetSdkVersion:\s*'?(\d+)'?/)?.[1] || '';
  const minSdk = out.match(/minSdkVersion:\s*'?(\d+)'?/)?.[1] || out.match(/sdkVersion:\s*'?(\d+)'?/)?.[1] || '';
  const perms = [...out.matchAll(/uses-permission: name='([^']+)'/g)].map(m => m[1]);
  return { name: pkg[1] || '', versionCode: Number(pkg[2] || 0), versionName: pkg[3] || '', targetSdk: sdk, minSdk, perms, raw: out };
}

function manifestXmlTree(apk) {
  return run(path.join(BT, 'aapt2'), ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apk]);
}

function checkNativeAlignment(apk) {
  // 用 Python 标准库 zipfile 精确读取压缩方式（STORED=0）并解压 .so 做 ELF 检查
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v4-so-check-'));
  try {
    const pyScript = `
import zipfile, json, sys, os
apk = sys.argv[1]; out = sys.argv[2]
res = []
with zipfile.ZipFile(apk) as z:
    for i in z.infolist():
        if i.filename.startswith('lib/') and i.filename.endswith('.so'):
            p = z.extract(i, out)
            res.append({'name': i.filename, 'compressType': i.compress_type, 'size': i.file_size, 'path': p})
print(json.dumps(res))
`;
    const entries = JSON.parse(execFileSync('python3', ['-c', pyScript, apk, tmp], { encoding: 'utf8' }));
    const libs = entries.map(e => {
      const elf = run(READELF, ['-lW', e.path]);
      const aligns = elf.split('\n').filter(l => /^\s*LOAD\b/.test(l)).map(l => parseInt(l.trim().split(/\s+/).pop(), 16));
      const minAlign = aligns.length ? Math.min(...aligns) : 0;
      return {
        name: e.name, abi: e.name.split('/')[1], size: e.size,
        stored: e.compressType === 0, loadAligns: aligns, minLoadAlign: minAlign,
        align16kOk: aligns.length > 0 && aligns.every(a => a % 16384 === 0),
        abi16kOk: e.compressType === 0 && aligns.length > 0 && aligns.every(a => a % 16384 === 0)
      };
    });
    return { count: libs.length, allOk: libs.length > 0 && libs.every(l => l.abi16kOk), libs };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const report = { sdk: SDK, buildTools: BT, baseline: null, release: {}, debug: {}, checks: [], pass: false };
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  if (!ok) console.error(`[FAIL] ${name}:`, typeof detail === 'string' ? detail : JSON.stringify(detail));
  else console.log(`[PASS] ${name}`);
}

try {
  if (fs.existsSync(BASELINE_APK)) {
    report.baseline = { path: BASELINE_APK, cert: certInfo(BASELINE_APK), badging: badging(BASELINE_APK) };
    check('v3.0 基线包可正常验签', Boolean(report.baseline.cert.sha256), report.baseline.cert.sha256);
  } else {
    check('找到 v3.0 正式基线包（用于证书对比）', false, BASELINE_APK);
  }

  check('release APK 存在', fs.existsSync(RELEASE_APK), RELEASE_APK);
  check('debug APK 存在', fs.existsSync(DEBUG_APK), DEBUG_APK);
  if (!report.baseline || !fs.existsSync(RELEASE_APK) || !fs.existsSync(DEBUG_APK)) throw new Error('缺少 APK 文件，终止静态验收');

  const relCert = certInfo(RELEASE_APK);
  const relBadging = badging(RELEASE_APK);
  const relXml = manifestXmlTree(RELEASE_APK);
  report.release = {
    path: RELEASE_APK, size: fs.statSync(RELEASE_APK).size,
    cert: { sha256: relCert.sha256, dn: relCert.dn, v1: relCert.v1, v2: relCert.v2, v3: relCert.v3 },
    badging: { name: relBadging.name, versionCode: relBadging.versionCode, versionName: relBadging.versionName, targetSdk: relBadging.targetSdk, minSdk: relBadging.minSdk, perms: relBadging.perms }
  };

  check('release 证书 SHA-256 与 v3.0 正式包完全一致（支持覆盖安装保留 localStorage）', relCert.sha256 === report.baseline.cert.sha256, `${relCert.sha256} vs ${report.baseline.cert.sha256}`);
  check('release 非 debug 证书签名', !/Android Debug/i.test(relCert.dn), relCert.dn);
  check('release 启用 v2 或 v3 签名方案', relCert.v2 || relCert.v3, { v1: relCert.v1, v2: relCert.v2, v3: relCert.v3 });
  check('release 包名为 com.vincent.mathworkbench', relBadging.name === 'com.vincent.mathworkbench', relBadging.name);
  check('release versionCode=40002 且大于 v3.0 与 rc.2', relBadging.versionCode === 40002 && relBadging.versionCode > report.baseline.badging.versionCode && relBadging.versionCode > 40001, { v4: relBadging.versionCode, v3: report.baseline.badging.versionCode });
  check('release versionName=4.0.0（正式版标识）', relBadging.versionName === '4.0.0', relBadging.versionName);
  check('release targetSdk=36 / minSdk=24', relBadging.targetSdk === '36' && relBadging.minSdk === '24', { target: relBadging.targetSdk, min: relBadging.minSdk });
  check('release 无危险权限（仅 INTERNET 与自身 signature 级动态接收器保护权限）', relBadging.perms.every(p => p === 'android.permission.INTERNET' || p === 'com.vincent.mathworkbench.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'), relBadging.perms);
  check('release usesCleartextTraffic=false 且 extractNativeLibs=false',
    (/usesCleartextTraffic[^\n]*=(value=)?(0x0|false)/.test(relXml)) &&
    (/extractNativeLibs[^\n]*=(value=)?(0x0|false)/.test(relXml)),
    relXml.split('\n').filter(l => /usesCleartextTraffic|extractNativeLibs/.test(l)));

  // zipalign -c -P 16 -v 4 返回非零即抛异常
  for (const [label, apk] of [['release', RELEASE_APK], ['debug', DEBUG_APK]]) {
    let zaOk = true, zaOut = '';
    try { zaOut = run(path.join(BT, 'zipalign'), ['-c', '-P', '16', '-v', '4', apk]); }
    catch (e) { zaOk = false; zaOut = String(e.stdout || '') + String(e.stderr || e.message); }
    report[label].zipalign16k = { ok: zaOk && !/FAILED/i.test(zaOut), tail: zaOut.trim().split('\n').slice(-3).join(' | ') };
    check(`${label} zipalign -P 16 页对齐校验通过`, report[label].zipalign16k.ok, report[label].zipalign16k.tail);
    const nat = checkNativeAlignment(apk);
    report[label].nativeAlignment = nat;
    check(`${label} 所有 ABI 的 .so 均为 STORED 且 LOAD 段 16KB 对齐`, nat.allOk, nat.libs.map(l => `${l.abi}:${l.loadAligns.map(a => a.toString(16)).join(',')}${l.stored ? ':STORED' : ':DEFLATE'}`));
  }

  const dbgBadging = badging(DEBUG_APK);
  report.debug.badging = { name: dbgBadging.name, versionCode: dbgBadging.versionCode, versionName: dbgBadging.versionName };
  check('debug 包使用 .debug 后缀，可与正式包共存', dbgBadging.name === 'com.vincent.mathworkbench.debug', dbgBadging.name);

  report.pass = report.checks.every(c => c.ok);
} catch (e) {
  report.error = String(e?.stack || e);
  report.pass = false;
}

fs.writeFileSync(path.join(ARTIFACTS, 'apk-static-report.json'), JSON.stringify(report, null, 2));
console.log(`\nAPK 静态验收结果：${report.pass ? '全部通过' : '存在失败项'} → artifacts/apk-static-report.json`);
process.exit(report.pass ? 0 : 1);

import { readFile, lstat, link, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPrivateTestPdfRenderer } from './private-renderer.mjs';
import { originalTemplates } from './original-templates.mjs';

const [exportFile, originalsDir, outputDir, approvalFile] = process.argv.slice(2);
if (![exportFile, originalsDir, outputDir, approvalFile].every(p => p && path.isAbsolute(p))) {
  throw new Error('Použití: node render-wix-order.mjs /soukrome/export.json /soukrome/originaly /soukrome/pdf /soukrome/schvaleni.json');
}
const output = await lstat(outputDir);
if (!output.isDirectory() || (output.mode & 0o077) !== 0) throw new Error('Výstupní adresář musí být soukromý (chmod 700).');
const records = JSON.parse(await readFile(exportFile, 'utf8'));
const approved = JSON.parse(await readFile(approvalFile, 'utf8'));
if (!Array.isArray(records) || records.length < 1 || records.length > 10) throw new Error('Chybí vydané poukazy.');
const approvals = Object.fromEntries(Object.entries(originalTemplates).map(([amount, template]) => {
  const signed = approved?.[amount];
  return [amount, { ...template, layout: { ...template.layout,
    visualApproved: signed?.sha256 === template.sha256 && signed.visualApproved === true,
    printApproved: signed?.sha256 === template.sha256 && signed.printApproved === true } }];
}));
const render = createPrivateTestPdfRenderer({ directory: originalsDir, approvedTemplates: approvals, markTestCopy: true });
const prague = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' });
for (const record of records) {
  if (record?.environment !== 'test' || !/^TEST-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(record.code) ||
      !Number.isSafeInteger(record.expiryMs) || record.expiryMs <= 0) throw new Error('Neplatný záznam ze sešitu TEST.');
  const parts = Object.fromEntries(prague.formatToParts(record.expiryMs).map(({ type, value }) => [type, value]));
  const pdf = await render({ ...record, voucherId: record.code, status: 'ISSUED',
    validUntil: [parts.year, parts.month, parts.day].join('-') });
  const tmp = await mkdtemp(path.join(outputDir, '.render-'));
  try {
    const target = path.join(outputDir, `TEST-NEPLATNY-${record.code}.pdf`);
    const source = path.join(tmp, 'voucher.pdf');
    await writeFile(source, pdf, { mode: 0o600 });
    try { await link(source, target); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const stat = await lstat(target);
      if (!stat.isFile() || !Buffer.from(pdf).equals(await readFile(target))) throw new Error('Výstup již existuje s jiným obsahem.');
    }
  } finally {
    await rm(tmp, { recursive: true });
  }
}
console.log(`Připraveno souborů: ${records.length}`);

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { migrationNames, stageTarget, buildStageSql } from '../scripts/studio-desk-neon-bootstrap.mjs';

test('staging bootstrap is available only for the exact named test project',()=>{
  assert.equal(stageTarget.name,'eyiyce-print-test');
  assert.equal(stageTarget.project,'wandering-smoke-18567984');
  assert.equal(stageTarget.branch,'br-round-firefly-bel8kkqc');
  assert.throws(()=>buildStageSql('eyiycestudios'),/staging target/i);
  assert.throws(()=>buildStageSql('production'),/staging target/i);
  assert.throws(()=>buildStageSql(),/staging target/i);
});

test('generator includes the exact migration bodies and full hashes in one guarded transaction',()=>{
  const sql=buildStageSql('eyiyce-print-test');
  const edge=sql.indexOf('CREATE TABLE IF NOT EXISTS');
  assert.ok(sql.indexOf('current_database()') < edge);
  assert.ok(sql.indexOf('print_network_test_writer') < edge);
  assert.ok(sql.indexOf('print_network.printer_submissions') < edge);
  assert.equal((sql.match(/^BEGIN;$/gm) || []).length,1);
  assert.equal((sql.match(/^COMMIT;$/gm) || []).length,1);
  assert.match(sql,/COMMIT;\s*$/);
  assert.equal(migrationNames.length,9);
  assert.deepEqual(migrationNames.map(x=>x.slice(0,3)),['002','003','004','005','006','007','008','009','010']);
  for (const name of migrationNames) {
    const bytes = readFileSync(new URL('../migrations/' + name,import.meta.url));
    const source=bytes.toString('utf8').replace(/\r\n/g,'\n');
    const body=source.replace(/^([\s\S]*?)^BEGIN;\s*\n/m,'$1').replace(/^COMMIT;\s*$/m,'').trimEnd();
    assert.ok(sql.includes(body));
    assert.ok(sql.includes(createHash('sha256').update(bytes).digest('hex')));
  }
});

test('bootstrap contains no credentials and states the narrow writer and finance grants',()=>{
  const sql=buildStageSql('eyiyce-print-test');
  assert.doesNotMatch(sql,/postgres(?:ql)?:\/\/|PASSWORD\s+'|GRANT ALL|GRANT (?:SELECT|INSERT) ON ALL|GRANT neon_superuser/i);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION studio_desk\.submit_project_enquiry\(uuid,jsonb,text,text,text\) TO eyiyce_desk_test_enquiry;/);
  assert.doesNotMatch(sql,/submit_project_enquiry\(uuid,jsonb,text,text,text\) TO eyiyce_desk_test_runtime;/);
  assert.match(sql,/GRANT INSERT \([^)]+recorded_by\), SELECT \(id,request_id\)\s+ON studio_desk\.finance_entries TO eyiyce_desk_test_runtime;/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION print_network\.submit_printer_application\(uuid,jsonb,jsonb,text,text\) TO print_network_test_writer;/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION studio_desk\.record_shop_metric\(text\) TO eyiyce_desk_test_shop;/);
  assert.doesNotMatch(sql,/record_shop_metric\(text\) TO eyiyce_desk_test_runtime;/);
  assert.match(sql,/studio_editorial\.export_queued_draft\(uuid,integer\)/);
  assert.match(sql,/has_any_column_privilege/);
});

test('affiliate module is explicit and allows only the two private RPCs',()=>{
  const base=buildStageSql('eyiyce-print-test');
  const enabled=buildStageSql('eyiyce-print-test',{includeAffiliate:true});
  assert.doesNotMatch(base,/affiliate_review_decisions|list_affiliate_reviews|save_affiliate_review/);
  assert.match(enabled,/011_studio_desk_affiliate_reviews\.sql/);
  assert.match(enabled,/studio_desk\.list_affiliate_reviews\(\),\s+studio_desk\.save_affiliate_review\(text,text,text\) TO eyiyce_desk_test_runtime;/);
  assert.doesNotMatch(enabled,/GRANT [^\n]* ON (?:TABLE )?studio_desk\.affiliate_review_decisions/);
});

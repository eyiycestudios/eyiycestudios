import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const stageTarget = Object.freeze({
  name:'eyiyce-print-test', project:'wandering-smoke-18567984', branch:'br-round-firefly-bel8kkqc', database:'neondb',
});
export const migrationNames = Object.freeze([
  '002_private_printer_applications.sql',
  '003_studio_desk_enquiries.sql',
  '004_studio_desk_finance.sql',
  '005_studio_desk_editorial.sql',
  '006_studio_desk_printer_review.sql',
  '007_studio_desk_staff.sql',
  '008_studio_desk_enquiry_read.sql',
  '009_studio_shop_metrics.sql',
  '010_studio_desk_editorial_export.sql',
]);
const deskRole = 'eyiyce_desk_test_runtime';
const inquiryRole = 'eyiyce_desk_test_enquiry';
const metricsRole = 'eyiyce_desk_test_shop';
const printerRole = 'print_network_test_writer';
const deskFunctions = [
  'studio_desk.active_staff_role(uuid,text)',
  'studio_desk.staff_list()',
  'studio_desk.staff_assign(uuid,uuid,text,text,boolean)',
  'studio_desk.staff_activity()',
  'studio_desk.list_project_enquiries()',
  'studio_desk.finance_apply_action(uuid,uuid,text,text,date,text,text)',
  'studio_editorial.ingest_draft(text,text,text,jsonb)',
  'studio_editorial.list_drafts(text,integer,uuid)',
  'studio_editorial.transition_draft(uuid,integer,text,text,text)',
  'studio_editorial.export_queued_draft(uuid,integer)',
  'print_network.studio_list_printer_reviews(text,integer,integer,boolean)',
  'print_network.studio_get_printer_review(uuid,boolean)',
  'print_network.studio_get_printer_review_photo(uuid,smallint)',
  'print_network.studio_update_printer_review(uuid,text,integer,text,jsonb,boolean)',
];
const affiliateMigration = '011_studio_desk_affiliate_reviews.sql';
const affiliateFunctions = ['studio_desk.list_affiliate_reviews()','studio_desk.save_affiliate_review(text,text,text)'];
const inquiryFunction = 'studio_desk.submit_project_enquiry(uuid,jsonb,text,text,text)';
const metricsFunction = 'studio_desk.record_shop_metric(text)';
const printerFunction = 'print_network.submit_printer_application(uuid,jsonb,jsonb,text,text)';
const financeInputs = ['request_id','kind','amount_fcfa','description','entry_date','counterparty','reference','recorded_by'];
const financeLookup = ['id','request_id'];
const argsSql = values => values.map(value=> "'" + value + "'").join(',');
const regProcedures = signatures => signatures.map(signature=> "'" + signature + "'::regprocedure::oid").join(',');

function readMigration(name) {
  const file = readFileSync(new URL('../migrations/' + name, import.meta.url));
  const source = file.toString('utf8').replace(/\r\n/g,'\n');
  if ((source.match(/^BEGIN;$/gm) || []).length !== 1 || !/^COMMIT;\s*$/m.test(source) ||
      (source.match(/^COMMIT;$/gm) || []).length !== 1 || !/\nCOMMIT;\s*$/.test(source)) {
    throw new Error('Unexpected transaction wrapper for ' + name);
  }
  const body = source.replace(/^BEGIN;\n/m,'').replace(/\nCOMMIT;\s*$/,'').trimEnd();
  return '-- Exact migration body: ' + name + ' | SHA256 of source file: ' + createHash('sha256').update(file).digest('hex') + '\n' + body;
}

export function buildStageSql(target,{includeAffiliate=false}={}) {
  if (target !== stageTarget.name) throw new Error('Specify the exact staging target: ' + stageTarget.name + '.');
  const enabledMigrations = includeAffiliate ? [...migrationNames,affiliateMigration] : migrationNames;
  const allowedDeskFunctions = includeAffiliate ? [...deskFunctions,...affiliateFunctions] : deskFunctions;
  const catalogGuard = [
    'DO $ey_stage$',
    'BEGIN',
    "  IF current_database() <> 'neondb' OR to_regclass('print_network.printer_submissions') IS NULL",
    "    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='" + printerRole + "' AND rolcanlogin)",
    '  THEN',
    "    RAISE EXCEPTION 'Wrong target: expected the existing eyiyce-print-test database and its test printer role.';",
    '  END IF;',
    "  IF NOT exists (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_roles r ON r.oid=c.relowner",
    "    WHERE c.oid='print_network.printer_submissions'::regclass AND (r.rolname=current_user OR pg_has_role(current_user,r.oid,'USAGE')))",
    "  THEN RAISE EXCEPTION 'Use the staging migration owner, not a Netlify login.';",
    '  END IF;',
    'END',
    '$ey_stage$;',
  ].join('\n');
  const roles = [
    'DO $ey_roles$',
    'DECLARE name text; bound_oid oid;',
    'BEGIN',
    "  FOREACH name IN ARRAY ARRAY['" + deskRole + "','" + inquiryRole + "','" + metricsRole + "'] LOOP",
    '    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=name) THEN',
    "      EXECUTE format('CREATE ROLE %I LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',name);",
    '    END IF;',
    '    SELECT oid INTO bound_oid FROM pg_catalog.pg_roles WHERE rolname=name AND rolcanlogin AND NOT (rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls);',
    '    IF bound_oid IS NULL OR EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=bound_oid)',
    '      OR EXISTS (SELECT 1 FROM pg_catalog.pg_database WHERE datdba=bound_oid)',
    '      OR EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspowner=bound_oid)',
    '      OR EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relowner=bound_oid)',
    '      OR EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE proowner=bound_oid)',
    '    THEN',
    "      RAISE EXCEPTION 'Unexpected rights for named runtime role %; stop and inspect in staging.',name;",
    '    END IF;',
    '  END LOOP;',
    'END',
    '$ey_roles$;',
  ].join('\n');
  const grants = [
    'GRANT CONNECT ON DATABASE neondb TO ' + deskRole + ',' + inquiryRole + ',' + metricsRole + ';',
    'GRANT USAGE ON SCHEMA studio_desk,studio_editorial,print_network TO ' + deskRole + ';',
    'GRANT EXECUTE ON FUNCTION ' + allowedDeskFunctions.join(',\n  ') + ' TO ' + deskRole + ';',
    'GRANT SELECT ON studio_desk.finance_ledger,studio_desk.shop_metric_daily TO ' + deskRole + ';',
    'GRANT INSERT (' + financeInputs.join(',') + '), SELECT (' + financeLookup.join(',') + ')',
    '  ON studio_desk.finance_entries TO ' + deskRole + ';',
    'GRANT USAGE ON SCHEMA studio_desk TO ' + inquiryRole + ';',
    'GRANT EXECUTE ON FUNCTION ' + inquiryFunction + ' TO ' + inquiryRole + ';',
    'GRANT USAGE ON SCHEMA studio_desk TO ' + metricsRole + ';',
    'GRANT EXECUTE ON FUNCTION ' + metricsFunction + ' TO ' + metricsRole + ';',
    'GRANT USAGE ON SCHEMA print_network TO ' + printerRole + ';',
    'GRANT EXECUTE ON FUNCTION ' + printerFunction + ' TO ' + printerRole + ';',
  ].join('\n');
  const validation = [
    'DO $ey_rights$',
    'DECLARE desk oid; inquiry oid; metrics oid; printer oid;',
    'BEGIN',
    "  SELECT oid INTO STRICT desk FROM pg_catalog.pg_roles WHERE rolname='" + deskRole + "';",
    "  SELECT oid INTO STRICT inquiry FROM pg_catalog.pg_roles WHERE rolname='" + inquiryRole + "';",
    "  SELECT oid INTO STRICT printer FROM pg_catalog.pg_roles WHERE rolname='" + printerRole + "';",
    "  SELECT oid INTO STRICT metrics FROM pg_catalog.pg_roles WHERE rolname='" + metricsRole + "';",
    "  IF has_schema_privilege(desk,'public','CREATE') OR has_schema_privilege(inquiry,'public','CREATE')",
    "    OR has_schema_privilege(metrics,'public','CREATE') OR has_schema_privilege(metrics,'print_network','USAGE') OR has_schema_privilege(metrics,'studio_editorial','USAGE')",
    "    OR has_database_privilege(desk,current_database(),'CREATE') OR has_database_privilege(inquiry,current_database(),'CREATE') OR has_database_privilege(metrics,current_database(),'CREATE')",
    "    OR has_schema_privilege(inquiry,'print_network','USAGE') OR has_schema_privilege(inquiry,'studio_editorial','USAGE')",
    "    OR EXISTS (SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname IN ('studio_desk','studio_editorial','print_network')",
    "      AND (has_schema_privilege(desk,n.oid,'CREATE') OR has_schema_privilege(inquiry,n.oid,'CREATE') OR has_schema_privilege(metrics,n.oid,'CREATE')))",
    "  THEN RAISE EXCEPTION 'Unexpected schema privileges for a staging runtime role.'; END IF;",
    "  IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace",
    "      WHERE n.nspname IN ('studio_desk','studio_editorial','print_network')",
    "        AND ((has_function_privilege(desk,p.oid,'EXECUTE') AND p.oid NOT IN (" + regProcedures(allowedDeskFunctions) + '))',
    "          OR (has_function_privilege(inquiry,p.oid,'EXECUTE') AND p.oid <> '" + inquiryFunction + "'::regprocedure::oid)",
    "          OR (has_function_privilege(metrics,p.oid,'EXECUTE') AND p.oid <> '" + metricsFunction + "'::regprocedure::oid)",
    "          OR (has_function_privilege(printer,p.oid,'EXECUTE') AND p.oid <> '" + printerFunction + "'::regprocedure::oid)))",
    "  THEN RAISE EXCEPTION 'Unexpected function privileges for Desk, enquiry, shop metrics or existing printer role.'; END IF;",
    "  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace",
    "      WHERE n.nspname IN ('studio_desk','studio_editorial','print_network') AND c.relkind IN ('r','p','v','m','f')",
    "        AND (has_any_column_privilege(inquiry,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')",
    "          OR has_table_privilege(inquiry,c.oid,'DELETE,TRUNCATE,TRIGGER')",
    "          OR has_any_column_privilege(metrics,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')",
    "          OR has_table_privilege(metrics,c.oid,'DELETE,TRUNCATE,TRIGGER')",
    "          OR (c.oid NOT IN ('studio_desk.finance_ledger'::regclass,'studio_desk.finance_entries'::regclass,'studio_desk.shop_metric_daily'::regclass)",
    "              AND has_any_column_privilege(desk,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))",
    "          OR has_table_privilege(desk,c.oid,'DELETE,TRUNCATE,TRIGGER')",
    "          OR (c.oid <> 'print_network.printer_submissions'::regclass AND",
    "              (has_any_column_privilege(printer,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')",
    "                OR has_table_privilege(printer,c.oid,'DELETE,TRUNCATE,TRIGGER')))))",
    "  THEN RAISE EXCEPTION 'Unexpected direct table privileges for a staging runtime role.'; END IF;",
    "  IF has_table_privilege(desk,'studio_desk.finance_entries','SELECT,INSERT,UPDATE,REFERENCES')",
    "     OR has_any_column_privilege(desk,'studio_desk.finance_ledger','INSERT,UPDATE,REFERENCES')",
    "     OR has_any_column_privilege(desk,'studio_desk.shop_metric_daily','INSERT,UPDATE,REFERENCES')",
    "     OR EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid='studio_desk.finance_entries'::regclass",
    "       AND a.attnum>0 AND NOT a.attisdropped AND ((a.attname NOT IN (" + argsSql(financeInputs) + ") AND has_column_privilege(desk,a.attrelid,a.attnum,'INSERT'))",
    "          OR (a.attname NOT IN (" + argsSql(financeLookup) + ") AND has_column_privilege(desk,a.attrelid,a.attnum,'SELECT'))",
    "          OR has_column_privilege(desk,a.attrelid,a.attnum,'UPDATE,REFERENCES')))",
    "  THEN RAISE EXCEPTION 'Unexpected extra finance privileges.'; END IF;",
    "  RAISE NOTICE 'Studio Desk staging migrations and least-privilege checks passed.';",
    'END',
    '$ey_rights$;',
  ].join('\n');
  return [
    '-- Eyiyce Studio Desk: STAGING ONLY; no credentials.',
    '-- Neon project ' + stageTarget.name + ' (' + stageTarget.project + '), branch ' + stageTarget.branch + '.',
    '-- Select this project and branch explicitly in the Neon Console before running.',
    'BEGIN;',
    catalogGuard,
    roles,
    ...enabledMigrations.map(readMigration),
    grants,
    validation,
    'COMMIT;',
    '',
  ].join('\n\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [flag,target,...options] = process.argv.slice(2);
    const includeAffiliate=options[0] === '--with-affiliate';
    if (includeAffiliate) options.shift();
    const [outputFlag,dest,...rest]=options;
    if (flag !== '--target' || rest.length || (outputFlag !== undefined && (outputFlag !== '--output' || !dest))) {
      throw new Error('Usage: node scripts/studio-desk-neon-bootstrap.mjs --target eyiyce-print-test [--with-affiliate] [--output PATH]');
    }
    const sql = buildStageSql(target,{includeAffiliate});
    if (dest) {
      if (!dest.toLowerCase().endsWith('.sql')) throw new Error('Output path must end in .sql.');
      writeFileSync(dest,sql,{flag:'wx',mode:0o600});
      console.log('Wrote credential-free staging SQL to ' + dest + '. No database was contacted.');
    } else process.stdout.write(sql);
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}

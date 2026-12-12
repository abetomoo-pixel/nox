// 【重大】29 行の画面の側の根拠（今の参照）を、根拠を書いた時の木から HEAD へ写す
const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const files = cp.execSync('git ls-files', { cwd: R, maxBuffer: 1 << 26 }).toString().split('\n');
const P = (b) => { const c = files.filter(f => f === b || f.endsWith('/' + b)); return c.length === 1 ? c[0] : (c.length ? c : null); };
const K2 = '2810e1fe', K3 = 'ed4eaf0b', K8 = 'fbf19e0c', K8e = '4cf2a1e6';
const T = [
  [6, K2, 'pricing-board.tsx', [1297]],
  [7, K2, 'pricing-board.tsx', [1448, 1458]],
  [9, '?', 'lib/nox/cast/pay-rule.ts', [42, 46]], [9, '?', 'plan-switch.ts', [27, 38]],
  [32, K8, 'pricing-board.tsx', [1373]], [32, K8, 'register-board.tsx', [1262]],
  [35, K2, 'lib/nox/payroll/view.ts', [94]], [35, K2, 'staff-work-panel.tsx', [275, 276, 295]], [35, K2, 'attendance-board.tsx', [255]], [35, K2, 'break-edit.tsx', [12]],
  [66, '?', 'plan-board.tsx', [110, 115]],
  [78, K8, 'components/nox/special-days-panel.tsx', [67]], [78, K8, 'app/(manage)/register/reservation-panel.tsx', [151, 284, 465]],
  [86, K8, 'lib/nox/auth/must-change.ts', [13, 18, 30]], [86, K8, 'app/api/line/session/route.ts', [26, 27]], [86, K8, 'lib/supabase/middleware.ts', [82]],
  [99, K8, 'lib/nox/shift/punch-mode.ts', [16]], [99, K8, 'lib/nox/store/ops-profile.ts', [26]],
  [108, K8, 'staff-work-panel.tsx', [310]],
  [134, K2, 'daily-pay-form.tsx', [102]], [134, K2, 'rules-0175/settings.ts', [17]],
  [140, '?', 'lib/nox/product-bulk.ts', [62, 63, 85]],
  [195, K8, 'app/(manage)/shift/shift-board.tsx', [494, 496, 513, 515, 2024, 2030, 2101]],
  [214, K8, 'app/(manage)/shift/shift-board.tsx', [1364, 1385, 1780, 1792]], [214, K8, 'lib/nox/shift/late.ts', [44]], [214, K8, 'lib/nox/shift/today-row.ts', [89, 91]],
  [237, K8, 'report-board.tsx', [678]],
  [238, K2, 'lib/nox/payroll/collect.ts', [518, 539]], [238, K2, 'report-board.tsx', [987, 1007]], [238, K2, 'receivable-switch.tsx', [4, 34]], [238, K2, 'lib/nox/store/receivable-switch.ts', [7, 10]],
  [249, '?', 'payment-tax-panel.tsx', [153, 154]],
  [261, K2, 'payroll-board.tsx', [1463]], [261, K2, 'payment-tax-panel.tsx', [101, 107, 112]],
  [270, '?', 'comp-sections.tsx', [210, 215, 1116, 1121, 1131]], [270, '?', 'lib/nox/payroll/collect.ts', [221, 240]], [270, '?', 'lib/nox/pay.ts', [900, 921, 922]], [270, '?', 'norm-proposal.ts', [56]], [270, '?', 'finalize/route.ts', [52, 63]],
  [276, K8, 'deduction-board.tsx', [59]], [276, K8, 'store-systems.ts', [115]], [276, K8, 'app/(manage)/shift/shift-board.tsx', [1235]], [276, K8, 'lib/nox/payroll/collect.ts', [258]],
  [319, K8, 'audit-board.tsx', [68, 76, 284, 550]], [319, K8, 'lib/nox/audit/alerts.ts', [6, 12, 29]],
  [336, K2, 'pricing-board.tsx', [1449, 1019]], [336, K2, 'plan-editor.tsx', [504]], [336, K2, 'comp-sections.tsx', [536]],
  [353, '?', 'app/terms/page.tsx', [7, 12, 18, 26]], [353, '?', 'lib/nox/terms.ts', [2, 8, 10]], [353, '?', 'components/nox/terms-accept-form.tsx', [31, 33, 38]], [353, '?', 'lib/nox/legal/privacy.ts', [5, 6]],
  [356, K8, 'components/ui/header-chips.tsx', [148]], [356, K8, 'components/nox/kiosk-person-guard.tsx', [53]], [356, K8, 'lib/nox/kiosk/person-login-client.ts', [9, 13]], [356, K8, 'lib/nox/kiosk/person-session.ts', [8]], [356, K8, 'app/(manage)/layout.tsx', [195, 200]],
  [373, K3, 'lib/nox/payroll/settlement-cycle.ts', [40]], [373, K3, 'daily-pay-form.tsx', [171]],
  [375, '?', 'app/api/line/push/route.ts', [23]],
  [114, 'c2ac28b1', 'app/api/auth/retire/route.ts', [119, 125]],
];
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
for (const [n, base, f, ls] of T) {
  if (only && !only.includes(n)) continue;
  const p = P(f); if (!p || Array.isArray(p)) { console.log(`#${n} ${f}：パスが決まらない ${p}`); continue; }
  const bases = base === '?' ? [K2, K8] : [base];
  for (const b of bases) {
    const out = cp.execSync(`node "${__dirname}/mapline.cjs" ${b} "${p}" ${ls.join(' ')}`, { cwd: R }).toString();
    console.log(`#${n} [${b}] ` + p + '\n' + out.trimEnd());
  }
}

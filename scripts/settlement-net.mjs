// Local-only normalized settlement calculation. No credentials, upload or estimated fees.
import fs from 'node:fs';
const path=process.argv[2];if(!path)throw Error('Usage: node scripts/settlement-net.mjs normalized-statement.json');
const x=JSON.parse(fs.readFileSync(path,'utf8'));
if(x.currency!=='USD'||typeof x.period!=='string'||!x.period.trim()||typeof x.statementReference!=='string'||!x.statementReference.trim())throw Error('Provide actual USD settlement evidence and period');
const keys=['collectedCents','refundedCents','taxRemittedCents','processorFeesCents','disputeLossCents','disputeFeesCents','payoutFxFeesCents','otherCostsCents'];
for(const k of keys)if(!Number.isSafeInteger(x[k])||x[k]<0)throw Error('Missing or invalid verified cents: '+k);
const deductions=keys.slice(1).reduce((n,k)=>n+x[k],0);if(!Number.isSafeInteger(deductions))throw Error('Amount overflow');
console.log(JSON.stringify({period:x.period,currency:x.currency,actualNetIncomeCents:x.collectedCents-deductions,note:'User-normalized settlement records only. All deductions must be disjoint; do not subtract tax, refunds or disputes twice. Includes supplied other costs, not independently audited.'},null,2));

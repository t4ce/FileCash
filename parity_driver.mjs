// Public domain — same license as TempleOS.

import {
  Hash,
  generate_random_256_bit_number,
  ZK_Prove,
  ZK_Verify,
  Blockchain,
  validate_transaction,
  mint_cash,
  split_cash,
  claim_cash,
} from './filecash.mjs';

const out = {};

// Deterministic black-box parity (no randomness involved).
out.hash_vector = [
  Hash('hello'),
  Hash('a', 100, 'b'),
  Hash(100, 'secret'),
  Hash('SHRED', 'secret123'),
  Hash('ZK_SEAL', 'old', 'tag', 'new1', 'new2'),
];

const old_file = { value: 100, secret: 'secret100', birth_receipt: 'x' };
const new_files = [
  { value: 30, secret: 's30', birth_receipt: 'x' },
  { value: 70, secret: 's70', birth_receipt: 'x' },
];
const shred_tag = Hash('SHRED', 'secret100');
const proof = ZK_Prove({ old_file, new_files, shred_tag });
out.zk_prove = proof;

const vault = new Set([Hash(100, 'secret100')]);
const new_fps = new_files.map((f) => Hash(f.value, f.secret));
out.zk_verify = {
  valid: ZK_Verify(proof, vault, shred_tag, new_fps),
  bad_vault: ZK_Verify(proof, new Set(), shred_tag, new_fps),
  bad_tag: ZK_Verify(proof, vault, 'wrong-tag', new_fps),
  bad_fps: ZK_Verify(proof, vault, shred_tag, [new_fps[1], new_fps[0]]),
  tampered: ZK_Verify({ ...proof, math_valid: false }, vault, shred_tag, new_fps),
};

// Randomness: compare shape and entropy, not the exact value.
out.random_formats = {
  random_a: generate_random_256_bit_number(),
  random_b: generate_random_256_bit_number(),
};

// Full stateful scenario: mint -> split -> split -> claim -> double-spend.
const cash_100 = mint_cash(100);
out.mint_shape = {
  value: cash_100.value,
  secret_len: cash_100.secret.length,
  birth_receipt_prefix: cash_100.birth_receipt.startsWith('vault:'),
};

const { send_file: cash_30, change_file: cash_70 } = split_cash(cash_100, 30);
const { send_file: cash_20, change_file: cash_50 } = split_cash(cash_70, 20);
const bob_safe_30 = claim_cash(cash_30);

let double_spend_blocked = false;
let double_spend_reason = '';
try {
  split_cash(cash_30, 10);
} catch (err) {
  double_spend_blocked = true;
  double_spend_reason = err.message;
}

out.scenario = {
  cash_100_value: cash_100.value,
  cash_30_value: cash_30.value,
  cash_70_value: cash_70.value,
  cash_20_value: cash_20.value,
  cash_50_value: cash_50.value,
  bob_safe_value: bob_safe_30.value,
  double_spend_blocked,
  double_spend_reason,
  vault_size: Blockchain.Vault.size,
  shredder_size: Blockchain.Shredder.size,
};

// Invalid-argument parity.
function attempt(fn) {
  try {
    fn();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

out.errors = {
  mint_zero: attempt(() => mint_cash(0)),
  mint_negative: attempt(() => mint_cash(-5)),
  split_zero: attempt(() => split_cash(cash_100, 0)),
  split_too_much: attempt(() => split_cash(cash_100, 101)),
  split_negative: attempt(() => split_cash(cash_100, -1)),
};

// Direct validator parity on a clean chain.
Blockchain.Vault.clear();
Blockchain.Shredder.clear();

const vold = { value: 50, secret: 'vsecret', birth_receipt: 'x' };
const vnf = [
  { value: 20, secret: 'n20', birth_receipt: 'x' },
  { value: 30, secret: 'n30', birth_receipt: 'x' },
];
const vtag = Hash('SHRED', 'vsecret');
const vfps = vnf.map((f) => Hash(f.value, f.secret));
const vproof = ZK_Prove({ old_file: vold, new_files: vnf, shred_tag: vtag });
Blockchain.Vault.add(Hash(50, 'vsecret'));

const v_ok = validate_transaction(vtag, vfps, vproof);
const v_double = validate_transaction(vtag, vfps, vproof);

const vtag2 = Hash('SHRED', 'vsecret2');
const vold2 = { ...vold, secret: 'vsecret2' };
const vproof2 = ZK_Prove({ old_file: vold2, new_files: vnf, shred_tag: vtag2 });
Blockchain.Vault.add(Hash(50, 'vsecret2'));
const v_bad = validate_transaction(vtag2, vfps, { ...vproof2, math_valid: false });

out.validate_parity = {
  v_ok,
  v_double_reason: v_double.reason,
  v_bad_reason: v_bad.reason,
  vault_size: Blockchain.Vault.size,
  shredder_size: Blockchain.Shredder.size,
};

console.log(JSON.stringify(out));

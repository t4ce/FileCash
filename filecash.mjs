// Public domain — same license as TempleOS.

/**
 * FileCash Reference Spec v1.0 (1-File Pure ESM)
 * Author: T4ce
 *
 * Run in Deno:    deno run filecash.mjs
 * Run in Browser: <script type="module" src="./filecash.mjs"></script>
 */

// ---------------------------------------------------------------------------
// 0. PINNED CRYPTO STACK (Audited, 0-dependency, immutable version pin)
// ---------------------------------------------------------------------------
import { sha256 } from 'https://cdn.jsdelivr.net/npm/@noble/hashes@2.5.1/sha2.js/+esm';
import { bytesToHex, utf8ToBytes } from 'https://cdn.jsdelivr.net/npm/@noble/hashes@2.5.1/utils.js/+esm';

// ---------------------------------------------------------------------------
// 1. CRYPTOGRAPHIC BLACK BOXES (Whitepaper Section 2)
// ---------------------------------------------------------------------------

/** One-way blender: returns a 64-char hex SHA-256 fingerprint */
export function Hash(...parts) {
  const payload = parts.map((p) => String(p)).join('|');
  return bytesToHex(sha256(utf8ToBytes(payload)));
}

/** Cryptographically secure 256-bit random secret (Web Crypto API) */
export function generate_random_256_bit_number() {
  const buf = new Uint8Array(32);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

/**
 * Magic Seal (Prover)
 * In production, replace this body with a SNARK/STARK prover (e.g. Noir/Halo2)
 * so `witness` never leaves the user's device. The API signature stays identical.
 */
export function ZK_Prove({ old_file, new_files, shred_tag }) {
  const old_fp = Hash(old_file.value, old_file.secret);
  const new_fps = new_files.map((f) => Hash(f.value, f.secret));
  const total_out = new_files.reduce((sum, f) => sum + f.value, 0);

  return {
    type: 'FILECASH_ZK_SPEC_V1',
    // Public statement + mock witness check (hidden in real ZK)
    old_fp,
    shred_tag,
    new_fps,
    math_valid: old_file.value === total_out && new_files.every((f) => f.value > 0),
    shred_valid: shred_tag === Hash('SHRED', old_file.secret),
    seal: Hash('ZK_SEAL', old_fp, shred_tag, ...new_fps),
  };
}

/**
 * Magic Seal (Verifier)
 * Checks the proof against the public Vault, Shredder tag, and new fingerprints.
 */
export function ZK_Verify(proof, vault, shred_tag, new_fingerprints) {
  if (!proof || proof.type !== 'FILECASH_ZK_SPEC_V1') return false;
  if (!vault.has(proof.old_fp)) return false;
  if (!proof.math_valid || !proof.shred_valid) return false;
  if (proof.shred_tag !== shred_tag) return false;
  if (proof.new_fps.join(',') !== new_fingerprints.join(',')) return false;

  const expected_seal = Hash('ZK_SEAL', proof.old_fp, shred_tag, ...new_fingerprints);
  return proof.seal === expected_seal;
}

// ---------------------------------------------------------------------------
// 2. THE TINY BLOCKCHAIN & 12-LINE VALIDATOR (Whitepaper Section 5)
// ---------------------------------------------------------------------------
export const Blockchain = {
  Vault: new Set(),     // Valid .cash fingerprints
  Shredder: new Set(),  // Dead .cash shred tags

  submit_transaction(shred_tag, new_fingerprints, proof) {
    const result = validate_transaction(shred_tag, new_fingerprints, proof);
    if (!result.ok) throw new Error(result.reason);
    return result;
  },
};

export function validate_transaction(shred_tag, new_fingerprints, proof) {
  // Rule 1: Has this cash file already been spent?
  if (Blockchain.Shredder.has(shred_tag)) {
    return { ok: false, reason: 'REJECT: Nice try. This file is already dead.' };
  }

  // Rule 2: Does the black-box math proof check out?
  if (!ZK_Verify(proof, Blockchain.Vault, shred_tag, new_fingerprints)) {
    return { ok: false, reason: 'REJECT: Fake file or bad math.' };
  }

  // Rule 3: Shred the old file, lock in the new ones
  Blockchain.Shredder.add(shred_tag);
  for (const fp of new_fingerprints) {
    Blockchain.Vault.add(fp);
  }

  return { ok: true, reason: 'ACCEPT' };
}

// ---------------------------------------------------------------------------
// 3. THE .CASH FILE FORMAT & 3 WHITEPAPER ACTIONS (Whitepaper Sections 3 & 4)
// ---------------------------------------------------------------------------

/** Helper to construct a serializable .cash file object */
function create_cash_file(value, secret) {
  const fp = Hash(value, secret);
  return {
    value,
    secret,
    birth_receipt: `vault:${fp.slice(0, 16)}...`,
  };
}

/** Action 1: Minting the Pile of Cash */
export function mint_cash(value) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error('Mint value must be a positive integer.');
  }
  const secret = generate_random_256_bit_number();
  const vault_fingerprint = Hash(value, secret);

  Blockchain.Vault.add(vault_fingerprint);

  return create_cash_file(value, secret);
}

/** Action 2: Splitting a File (Making Change) */
export function split_cash(old_file, amount_to_send) {
  const change_amount = old_file.value - amount_to_send;
  if (amount_to_send <= 0 || change_amount < 0) {
    throw new Error('Invalid split amount.');
  }

  // 1. Create the Shredder tag for the old file
  const shred_tag = Hash('SHRED', old_file.secret);

  // 2. Generate new cash files (omit change file if sending the full amount)
  const send_file = create_cash_file(amount_to_send, generate_random_256_bit_number());
  const change_file =
    change_amount > 0
      ? create_cash_file(change_amount, generate_random_256_bit_number())
      : null;

  const new_files = change_file ? [send_file, change_file] : [send_file];

  // 3. Create public fingerprints for the new files
  const new_fingerprints = new_files.map((f) => Hash(f.value, f.secret));

  // 4. Generate black-box proof
  const proof = ZK_Prove({ old_file, new_files, shred_tag });

  // 5. Submit to the tiny blockchain
  Blockchain.submit_transaction(shred_tag, new_fingerprints, proof);

  return { send_file, change_file };
}

/** Action 3: Receiving & Claiming (Stopping Copy-Paste) */
export function claim_cash(received_file) {
  // Shred the received file and mint a 1-to-1 replacement with a fresh secret
  const { send_file: fresh_file } = split_cash(received_file, received_file.value);
  return fresh_file;
}

// ---------------------------------------------------------------------------
// 4. LIVE VERIFICATION: MINT 100 -> SPLIT -> CLAIM -> DOUBLE-SPEND TEST
// ---------------------------------------------------------------------------
export function run_demo() {
  console.log('=== FileCash 1-to-1 Spec Verification ===\n');

  // Step 1: Mint 100 money cash
  const cash_100 = mint_cash(100);
  console.log('1. MINTED 100_money.cash:', JSON.stringify(cash_100));

  // Step 2: Split 100 into 30 (for Bob) and 70 (Alice's change)
  const { send_file: cash_30_for_bob, change_file: cash_70_alice } = split_cash(cash_100, 30);
  console.log('2. SPLIT 100 -> 30 (Bob) + 70 (Alice): OK');

  // Step 3: Split Alice's 70 into 20 and 50
  const { send_file: cash_20, change_file: cash_50 } = split_cash(cash_70_alice, 20);
  console.log(`3. SPLIT 70 -> ${cash_20.value} + ${cash_50.value}: OK`);

  // Step 4: Bob receives 30_money.cash and immediately claims it
  const bob_safe_30 = claim_cash(cash_30_for_bob);
  console.log('4. BOB CLAIMED 30_money.cash (Alice copy is now dead):', bob_safe_30.birth_receipt);

  // Step 5: Alice tries to double-spend her old copy of Bob's 30_money.cash
  console.log('5. ALICE ATTEMPTS DOUBLE-SPEND OF OLD 30_money.cash...');
  try {
    split_cash(cash_30_for_bob, 10);
  } catch (err) {
    console.log('   BLOCKED ->', err.message);
  }

  console.log('\n=== Final Blockchain State ===');
  console.log(`Vault size:    ${Blockchain.Vault.size} fingerprints`);
  console.log(`Shredder size: ${Blockchain.Shredder.size} dead notes`);
}

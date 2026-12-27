// Public domain — same license as TempleOS.

//! Rust implementation of the FileCash v1.0 reference spec.
//!
//! The reference is a 1-file pure ESM module (`filecash.mjs`). This crate
//! mirrors its public API so both implementations can be exercised side by
//! side for full behavioural parity.

use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fmt;
use std::sync::{LazyLock, Mutex};

// ---------------------------------------------------------------------------
// 1. CRYPTOGRAPHIC BLACK BOXES (Whitepaper Section 2)
// ---------------------------------------------------------------------------

/// One-way blender: returns a 64-char hex SHA-256 fingerprint.
///
/// Mirrors `Hash(...parts)` in the reference: each part is converted with
/// JavaScript's `String(...)` semantics and joined with `|`.
pub fn hash<T: ToString>(parts: &[T]) -> String {
    let payload = parts
        .iter()
        .map(|part| part.to_string())
        .collect::<Vec<_>>()
        .join("|");
    hex::encode(Sha256::digest(payload.as_bytes()))
}

/// Cryptographically secure 256-bit random secret, encoded as 64 hex chars.
pub fn generate_random_256_bit_number() -> String {
    let mut buf = [0u8; 32];
    let mut rng = OsRng;
    rng.fill_bytes(&mut buf);
    hex::encode(buf)
}

/// A serializable `.cash` file object.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CashFile {
    pub value: i64,
    pub secret: String,
    pub birth_receipt: String,
}

/// The Magic Seal proof returned by [`zk_prove`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ZkProof {
    #[serde(rename = "type")]
    pub proof_type: String,
    pub old_fp: String,
    pub shred_tag: String,
    pub new_fps: Vec<String>,
    pub math_valid: bool,
    pub shred_valid: bool,
    pub seal: String,
}

/// Result of the tiny blockchain validator.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TxResult {
    pub ok: bool,
    pub reason: String,
}

/// Error type matching the JavaScript `throw new Error(reason)` behaviour.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileCashError(pub String);

impl fmt::Display for FileCashError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for FileCashError {}

pub type Result<T> = std::result::Result<T, FileCashError>;

/// Helper to construct a serializable `.cash` file object.
fn create_cash_file(value: i64, secret: String) -> CashFile {
    let fp = hash(&[value.to_string(), secret.clone()]);
    CashFile {
        value,
        secret,
        birth_receipt: format!("vault:{}...", &fp[..16]),
    }
}

/// Magic Seal (Prover).
///
/// In production, replace this body with a SNARK/STARK prover (e.g. Noir/Halo2)
/// so `witness` never leaves the user's device. The API signature stays identical.
pub fn zk_prove(old_file: &CashFile, new_files: &[CashFile], shred_tag: &str) -> ZkProof {
    let old_fp = hash(&[old_file.value.to_string(), old_file.secret.clone()]);
    let new_fps: Vec<String> = new_files
        .iter()
        .map(|f| hash(&[f.value.to_string(), f.secret.clone()]))
        .collect();
    let total_out: i64 = new_files.iter().map(|f| f.value).sum();

    let mut seal_parts = vec!["ZK_SEAL".to_string(), old_fp.clone(), shred_tag.to_string()];
    seal_parts.extend(new_fps.iter().cloned());

    ZkProof {
        proof_type: "FILECASH_ZK_SPEC_V1".to_string(),
        old_fp,
        shred_tag: shred_tag.to_string(),
        new_fps,
        math_valid: old_file.value == total_out && new_files.iter().all(|f| f.value > 0),
        shred_valid: shred_tag == hash(&["SHRED", old_file.secret.as_str()]),
        seal: hash(&seal_parts),
    }
}

/// Magic Seal (Verifier).
pub fn zk_verify(
    proof: &ZkProof,
    vault: &HashSet<String>,
    shred_tag: &str,
    new_fingerprints: &[String],
) -> bool {
    if proof.proof_type != "FILECASH_ZK_SPEC_V1" {
        return false;
    }
    if !vault.contains(&proof.old_fp) {
        return false;
    }
    if !proof.math_valid || !proof.shred_valid {
        return false;
    }
    if proof.shred_tag != shred_tag {
        return false;
    }
    if proof.new_fps.join(",") != new_fingerprints.join(",") {
        return false;
    }

    let mut seal_parts = vec![
        "ZK_SEAL".to_string(),
        proof.old_fp.clone(),
        shred_tag.to_string(),
    ];
    seal_parts.extend(new_fingerprints.iter().cloned());
    proof.seal == hash(&seal_parts)
}

// ---------------------------------------------------------------------------
// 2. THE TINY BLOCKCHAIN & 12-LINE VALIDATOR (Whitepaper Section 5)
// ---------------------------------------------------------------------------

/// The public Vault and Shredder lists.
#[derive(Debug, Clone, Default)]
pub struct Blockchain {
    pub vault: HashSet<String>,
    pub shredder: HashSet<String>,
}

impl Blockchain {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn submit_transaction(
        &mut self,
        shred_tag: &str,
        new_fingerprints: &[String],
        proof: &ZkProof,
    ) -> Result<TxResult> {
        let result = self.validate_transaction(shred_tag, new_fingerprints, proof);
        if result.ok {
            Ok(result)
        } else {
            Err(FileCashError(result.reason))
        }
    }

    pub fn validate_transaction(
        &mut self,
        shred_tag: &str,
        new_fingerprints: &[String],
        proof: &ZkProof,
    ) -> TxResult {
        // Rule 1: Has this cash file already been spent?
        if self.shredder.contains(shred_tag) {
            return TxResult {
                ok: false,
                reason: "REJECT: Nice try. This file is already dead.".to_string(),
            };
        }

        // Rule 2: Does the black-box math proof check out?
        if !zk_verify(proof, &self.vault, shred_tag, new_fingerprints) {
            return TxResult {
                ok: false,
                reason: "REJECT: Fake file or bad math.".to_string(),
            };
        }

        // Rule 3: Shred the old file, lock in the new ones.
        self.shredder.insert(shred_tag.to_string());
        for fp in new_fingerprints {
            self.vault.insert(fp.clone());
        }

        TxResult {
            ok: true,
            reason: "ACCEPT".to_string(),
        }
    }
}

static BLOCKCHAIN: LazyLock<Mutex<Blockchain>> = LazyLock::new(|| Mutex::new(Blockchain::new()));

/// Clears the in-process global blockchain. Useful for tests and the demo.
pub fn reset_blockchain() {
    let mut chain = BLOCKCHAIN.lock().expect("blockchain mutex poisoned");
    chain.vault.clear();
    chain.shredder.clear();
}

/// Adds a cash file's public fingerprint back into the global Vault.
///
/// The reference chain is in-memory, so a fresh process starts with an empty
/// Vault. This rehydrates state from an existing `.cash` file before a split,
/// the local equivalent of the file already being a known valid note.
pub fn restore_cash_file(file: &CashFile) {
    let fp = hash(&[file.value.to_string(), file.secret.clone()]);
    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .vault
        .insert(fp);
}

pub fn vault_size() -> usize {
    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .vault
        .len()
}

pub fn shredder_size() -> usize {
    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .shredder
        .len()
}

pub fn submit_transaction(
    shred_tag: &str,
    new_fingerprints: &[String],
    proof: &ZkProof,
) -> Result<TxResult> {
    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .submit_transaction(shred_tag, new_fingerprints, proof)
}

// ---------------------------------------------------------------------------
// 3. THE .CASH FILE FORMAT & 3 WHITEPAPER ACTIONS (Whitepaper Sections 3 & 4)
// ---------------------------------------------------------------------------

/// Action 1: Minting the Pile of Cash.
pub fn mint_cash(value: i64) -> Result<CashFile> {
    if value <= 0 {
        return Err(FileCashError(
            "Mint value must be a positive integer.".to_string(),
        ));
    }

    let secret = generate_random_256_bit_number();
    let vault_fingerprint = hash(&[value.to_string(), secret.clone()]);

    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .vault
        .insert(vault_fingerprint);

    Ok(create_cash_file(value, secret))
}

/// The result of [`split_cash`]: the note to send plus optional change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SplitResult {
    pub send_file: CashFile,
    pub change_file: Option<CashFile>,
}

/// Action 2: Splitting a File (Making Change).
pub fn split_cash(old_file: &CashFile, amount_to_send: i64) -> Result<SplitResult> {
    let change_amount = old_file.value - amount_to_send;
    if amount_to_send <= 0 || change_amount < 0 {
        return Err(FileCashError("Invalid split amount.".to_string()));
    }

    // 1. Create the Shredder tag for the old file.
    let shred_tag = hash(&["SHRED", old_file.secret.as_str()]);

    // 2. Generate new cash files (omit change file if sending the full amount).
    let send_file = create_cash_file(amount_to_send, generate_random_256_bit_number());
    let change_file = if change_amount > 0 {
        Some(create_cash_file(
            change_amount,
            generate_random_256_bit_number(),
        ))
    } else {
        None
    };

    let mut new_files = vec![send_file.clone()];
    if let Some(change) = &change_file {
        new_files.push(change.clone());
    }

    // 3. Create public fingerprints for the new files.
    let new_fingerprints: Vec<String> = new_files
        .iter()
        .map(|f| hash(&[f.value.to_string(), f.secret.clone()]))
        .collect();

    // 4. Generate black-box proof.
    let proof = zk_prove(old_file, &new_files, &shred_tag);

    // 5. Submit to the tiny blockchain.
    BLOCKCHAIN
        .lock()
        .expect("blockchain mutex poisoned")
        .submit_transaction(&shred_tag, &new_fingerprints, &proof)?;

    Ok(SplitResult {
        send_file,
        change_file,
    })
}

/// Action 3: Receiving & Claiming (Stopping Copy-Paste).
pub fn claim_cash(received_file: &CashFile) -> Result<CashFile> {
    Ok(split_cash(received_file, received_file.value)?.send_file)
}

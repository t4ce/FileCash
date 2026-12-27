// Public domain — same license as TempleOS.

use filecash::{
    claim_cash, generate_random_256_bit_number, hash, mint_cash, reset_blockchain, shredder_size,
    split_cash, vault_size, zk_prove, zk_verify, Blockchain, CashFile, TxResult, ZkProof,
};
use serde_json::Value;
use std::collections::HashSet;
use std::process::Command;

fn h(parts: &[&str]) -> String {
    hash(parts)
}

fn hash_two(a: &str, b: &str) -> String {
    hash(&[a.to_string(), b.to_string()])
}

fn cash(value: i64, secret: &str) -> CashFile {
    CashFile {
        value,
        secret: secret.to_string(),
        birth_receipt: "x".to_string(),
    }
}

fn fingerprint(cash: &CashFile) -> String {
    hash_two(&cash.value.to_string(), &cash.secret)
}

fn run_js_driver() -> Value {
    let root = env!("CARGO_MANIFEST_DIR");
    let output = Command::new("node")
        .arg("--import")
        .arg("./node_loader.mjs")
        .arg("parity_driver.mjs")
        .current_dir(root)
        .output()
        .expect("failed to run `node parity_driver.mjs`; is Node.js installed?");

    assert!(
        output.status.success(),
        "JS parity driver failed:\nstdout: {}\nstderr: {}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );

    serde_json::from_slice(&output.stdout).expect("JS parity driver emitted invalid JSON")
}

#[test]
fn full_api_parity_with_javascript_reference() {
    let js = run_js_driver();

    // --- Hash ---------------------------------------------------------
    let js_hashes: Vec<String> = js["hash_vector"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_string())
        .collect();
    let rust_hashes = vec![
        h(&["hello"]),
        h(&["a", "100", "b"]),
        h(&["100", "secret"]),
        h(&["SHRED", "secret123"]),
        h(&["ZK_SEAL", "old", "tag", "new1", "new2"]),
    ];
    assert_eq!(rust_hashes, js_hashes);

    // --- ZK_Prove / ZK_Verify (deterministic) -------------------------
    let old_file = cash(100, "secret100");
    let new_files = vec![cash(30, "s30"), cash(70, "s70")];
    let shred_tag = h(&["SHRED", "secret100"]);
    let rust_proof = zk_prove(&old_file, &new_files, &shred_tag);
    let js_proof: ZkProof = serde_json::from_value(js["zk_prove"].clone()).unwrap();
    assert_eq!(rust_proof, js_proof);

    let vault: HashSet<String> = [hash_two("100", "secret100")].into_iter().collect();
    let fps: Vec<String> = new_files.iter().map(fingerprint).collect();
    assert_eq!(
        zk_verify(&rust_proof, &vault, &shred_tag, &fps),
        js["zk_verify"]["valid"].as_bool().unwrap()
    );
    assert_eq!(
        zk_verify(&rust_proof, &HashSet::new(), &shred_tag, &fps),
        js["zk_verify"]["bad_vault"].as_bool().unwrap()
    );
    assert_eq!(
        zk_verify(&rust_proof, &vault, "wrong-tag", &fps),
        js["zk_verify"]["bad_tag"].as_bool().unwrap()
    );
    let reversed_fps = vec![fps[1].clone(), fps[0].clone()];
    assert_eq!(
        zk_verify(&rust_proof, &vault, &shred_tag, &reversed_fps),
        js["zk_verify"]["bad_fps"].as_bool().unwrap()
    );
    let mut tampered = rust_proof.clone();
    tampered.math_valid = false;
    assert_eq!(
        zk_verify(&tampered, &vault, &shred_tag, &fps),
        js["zk_verify"]["tampered"].as_bool().unwrap()
    );

    // --- Randomness (shape + entropy, not exact bytes) -----------------
    let random_a = js["random_formats"]["random_a"].as_str().unwrap();
    let random_b = js["random_formats"]["random_b"].as_str().unwrap();
    for value in [random_a, random_b] {
        assert_eq!(value.len(), 64);
        assert!(value.chars().all(|c| c.is_ascii_hexdigit()));
    }
    assert_ne!(random_a, random_b);
    let rust_random = generate_random_256_bit_number();
    assert_eq!(rust_random.len(), 64);
    assert!(rust_random.chars().all(|c| c.is_ascii_hexdigit()));

    // --- Mint / Split / Claim / Double-spend scenario ------------------
    reset_blockchain();
    let cash_100 = mint_cash(100).unwrap();
    assert_eq!(
        cash_100.value,
        js["scenario"]["cash_100_value"].as_i64().unwrap()
    );
    assert_eq!(
        cash_100.secret.len(),
        js["mint_shape"]["secret_len"].as_u64().unwrap() as usize
    );
    assert_eq!(
        cash_100.birth_receipt.starts_with("vault:"),
        js["mint_shape"]["birth_receipt_prefix"].as_bool().unwrap()
    );

    let split1 = split_cash(&cash_100, 30).unwrap();
    let alice_70 = split1.change_file.as_ref().unwrap();
    assert_eq!(
        split1.send_file.value,
        js["scenario"]["cash_30_value"].as_i64().unwrap()
    );
    assert_eq!(
        alice_70.value,
        js["scenario"]["cash_70_value"].as_i64().unwrap()
    );

    let split2 = split_cash(alice_70, 20).unwrap();
    assert_eq!(
        split2.send_file.value,
        js["scenario"]["cash_20_value"].as_i64().unwrap()
    );
    assert_eq!(
        split2.change_file.as_ref().unwrap().value,
        js["scenario"]["cash_50_value"].as_i64().unwrap()
    );

    let bob_safe_30 = claim_cash(&split1.send_file).unwrap();
    assert_eq!(
        bob_safe_30.value,
        js["scenario"]["bob_safe_value"].as_i64().unwrap()
    );

    let double_spend = split_cash(&split1.send_file, 10).unwrap_err();
    assert_eq!(
        js["scenario"]["double_spend_blocked"].as_bool().unwrap(),
        true
    );
    assert_eq!(
        double_spend.0,
        js["scenario"]["double_spend_reason"].as_str().unwrap()
    );
    assert_eq!(
        vault_size(),
        js["scenario"]["vault_size"].as_u64().unwrap() as usize
    );
    assert_eq!(
        shredder_size(),
        js["scenario"]["shredder_size"].as_u64().unwrap() as usize
    );

    // --- Invalid-argument parity ---------------------------------------
    assert_eq!(
        mint_cash(0).unwrap_err().0,
        js["errors"]["mint_zero"]["error"].as_str().unwrap()
    );
    assert_eq!(
        mint_cash(-5).unwrap_err().0,
        js["errors"]["mint_negative"]["error"].as_str().unwrap()
    );
    assert_eq!(
        split_cash(&cash_100, 0).unwrap_err().0,
        js["errors"]["split_zero"]["error"].as_str().unwrap()
    );
    assert_eq!(
        split_cash(&cash_100, 101).unwrap_err().0,
        js["errors"]["split_too_much"]["error"].as_str().unwrap()
    );
    assert_eq!(
        split_cash(&cash_100, -1).unwrap_err().0,
        js["errors"]["split_negative"]["error"].as_str().unwrap()
    );

    // --- Direct validator parity ---------------------------------------
    let mut bc = Blockchain::new();
    let vold = cash(50, "vsecret");
    let vnf = vec![cash(20, "n20"), cash(30, "n30")];
    let vtag = h(&["SHRED", "vsecret"]);
    let vfps: Vec<String> = vnf.iter().map(fingerprint).collect();
    let vproof = zk_prove(&vold, &vnf, &vtag);
    bc.vault.insert(hash_two("50", "vsecret"));

    let v_ok = bc.validate_transaction(&vtag, &vfps, &vproof);
    let js_v_ok: TxResult = serde_json::from_value(js["validate_parity"]["v_ok"].clone()).unwrap();
    assert_eq!(v_ok, js_v_ok);

    let v_double = bc.validate_transaction(&vtag, &vfps, &vproof);
    assert_eq!(
        v_double.reason,
        js["validate_parity"]["v_double_reason"].as_str().unwrap()
    );

    let vold2 = cash(50, "vsecret2");
    let vtag2 = h(&["SHRED", "vsecret2"]);
    let vproof2 = zk_prove(&vold2, &vnf, &vtag2);
    let mut vproof2_bad = vproof2;
    vproof2_bad.math_valid = false;
    bc.vault.insert(hash_two("50", "vsecret2"));
    let v_bad = bc.validate_transaction(&vtag2, &vfps, &vproof2_bad);
    assert_eq!(
        v_bad.reason,
        js["validate_parity"]["v_bad_reason"].as_str().unwrap()
    );
    assert_eq!(
        bc.vault.len(),
        js["validate_parity"]["vault_size"].as_u64().unwrap() as usize
    );
    assert_eq!(
        bc.shredder.len(),
        js["validate_parity"]["shredder_size"].as_u64().unwrap() as usize
    );
}
